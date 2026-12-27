/** 房间管理：每个房间一局 Game，自动存档到磁盘，空闲后卸载，可凭房间码重新载入。 */
import { cleanLook } from '../shared/avatar';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { WebSocket } from 'ws';
import { Flow, Quota } from './guard';
import { intake } from './intake';
import { Game, newSave } from '../sim/game';
import { validCmd } from '../sim/validate';
import type { Conn } from '../sim/ents';
import type { GameSave } from '../shared/types';
import type { RoomInfo } from '../shared/protocol';
import { DT, MAX_PLAYERS } from '../shared/constants';

/** base=开房时存档已有的游玩秒数，减去它才是在本服务器上玩过多久；priv=不在大厅列出，只能凭房间码进入 */
interface RoomFile { code: string; name: string; pw?: string; salt?: string; base?: number; priv?: boolean; save: GameSave }
interface Room extends Omit<RoomFile, 'save'> { game: Game; emptySince: number; acc: number; last: number; /** 正有几人在进门 */ busy: number; writing?: Promise<void>; again?: boolean; failed?: boolean; unloading?: boolean }
/** 盘上的一间房。lived=在本服务器上累计有人的秒数；at=最近一次写盘 */
interface Meta { name: string; locked: boolean; day: number; size: number; at: number; lived: number }
/** open=同时载入内存的房间；saved=盘上最多几间；disk=存档总字节；keep=多少毫秒没人来就回收（0=永远保留） */
export interface Limits { open: number; saved: number; disk: number; keep: number }
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', NO_LIMIT: Limits = { open: 40, saved: 1000, disk: 2e9, keep: 0 }, LOGIN = 30e3, GUESTS = 150;
const hashPw = (pw: string, salt: string) => createHash('sha256').update(salt + pw).digest('hex');
const str = (v: unknown, n: number, d = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : '') || d;

export class Rooms {
  private rooms = new Map<string, Room>(); private loading = new Map<string, Promise<Room | null>>(); private timer: NodeJS.Timeout; private meta = new Map<string, Meta>(); private ready: Promise<void>;
  private said = new Map<string, number>(); private wrong = new Quota(12, 600e3); private sweep: NodeJS.Timeout; private closing = false; /** 登记正在推进哪一间，供看门狗记录；空串=没有 */ mark: (code: string) => void = () => {};
  /** idle=空房多少毫秒后卸载 */
  constructor(private dir: string, private cheats: boolean, private idle = 120e3, private lim: Limits = NO_LIMIT) {
    this.ready = (async () => { await mkdir(dir, { recursive: true }); for (const f of await readdir(dir)) if (/^[A-Z0-9]{5}\.json$/.test(f)) try { const p = join(dir, f), t = await readFile(p, 'utf8'), r = JSON.parse(t) as RoomFile; if (r.code !== f.slice(0, 5)) throw 0; this.note(r, Buffer.byteLength(t), (await stat(p)).mtimeMs); } catch { console.warn('跳过损坏的房间存档', f); } else if (f.endsWith('.json.tmp')) await rm(join(dir, f), { force: true }); await this.tidy(); })();
    this.ready.catch(e => console.error('存档目录不可用', e)); this.sweep = setInterval(() => void this.tidy(), 3600e3); this.sweep.unref();
    this.timer = setInterval(() => this.step(), 1000 * DT / 2);
  }
  private note(r: RoomFile, size: number, at = Date.now()) { this.meta.set(r.code, { name: r.name, locked: !!r.pw, day: r.save.day, size, at, lived: Math.max(0, r.save.played - (r.base ?? 0)) }); }
  /** 回收盘上的房间：开了却从没人进过的隔天清掉，设了保留期的到期清掉。hard=存满了急需腾地方：没人进过的只等十分钟，再不够就从最久没人来的起，请走总共没玩满十分钟的。正在内存里的不动 */
  private async tidy(hard = false) {
    const now = Date.now(), free = (code: string) => !this.rooms.has(code) && !this.loading.has(code), out = async (code: string, why: string) => { this.meta.delete(code); await rm(join(this.dir, code + '.json'), { force: true }).catch(e => console.error('回收房间失败', code, e)); console.log(`回收房间 ${code}（${why}）`); };
    for (const [code, m] of [...this.meta]) { const idle = now - m.at; if (free(code) && (m.lived < 1 ? idle > (hard ? 600e3 : 864e5) : this.lim.keep > 0 && idle > this.lim.keep)) await out(code, m.lived < 1 ? '从未有人进入' : '久未有人来'); }
    if (hard) for (const [code, m] of [...this.meta].sort((a, b) => a[1].at - b[1].at)) { if (!this.crowded) return; if (free(code) && m.lived < 600 && now - m.at > 3600e3) await out(code, '存档已满，只短暂来过人'); }
  }
  private get crowded() { let b = 0; for (const m of this.meta.values()) b += m.size; return this.meta.size >= this.lim.saved || b >= this.lim.disk; }
  /** 内存里的房间到上限时，先请走空着最久的一间（它已经存好盘） */
  private makeRoom(): boolean { if (this.rooms.size + this.loading.size < this.lim.open) return true; const r = [...this.rooms.values()].filter(r => !r.game.online && !r.unloading && !r.busy).sort((a, b) => a.emptySince - b.emptySince)[0]; if (!r) return false; if (Date.now() - r.emptySince < 60e3) r.game.bus.emit('halt', {}); this.unload(r, true); return true; }
  /** 大厅只列出正有人在、且开房时选了公开的房间；其余的要报得出房间码才告诉（ask） */
  async list(ask: string[] = []): Promise<RoomInfo[]> {
    await this.ready; const info = (code: string): RoomInfo | undefined => { const m = this.meta.get(code), r = this.rooms.get(code); return m && { code, name: m.name, players: r?.game.online ?? 0, max: MAX_PLAYERS, locked: m.locked, day: r?.game.save.day ?? m.day }; };
    const open = [...this.rooms.values()].filter(r => !r.priv && r.game.online).sort((a, b) => b.game.online - a.game.online).slice(0, 100).map(r => r.code); return [...new Set([...open, ...ask.slice(0, 20)])].flatMap(c => info(c) ?? []);
  }
  async create(b: Record<string, unknown>): Promise<{ code: string } | { error: string }> {
    await this.ready; if (this.crowded) { await this.tidy(true); if (this.crowded) return { error: '服务器存档已满' }; } if (!this.makeRoom()) return { error: '服务器房间已满' };
    let code = ''; do code = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (this.rooms.has(code) || this.meta.has(code));
    const name = str(b.name, 20, '灵师小队'), pw = str(b.password, 32), salt = randomBytes(8).toString('hex'), diff = b.difficulty === 1 || b.difficulty === 3 ? b.difficulty : 2;
    let save = newSave(code, name, typeof b.seed === 'number' && Number.isFinite(b.seed) ? Math.floor(Math.abs(b.seed)) % 2147483647 : randomInt(1, 2147483647), diff); save.created = Date.now();
    if (b.save && typeof b.save === 'object') { // 以单机存档开房：原存档玩家归房主所有
      let s: GameSave | string; try { s = intake(b.save, pidOf(str(b.token, 64) || code)); } catch { s = '存档格式不正确'; } if (typeof s === 'string') return { error: s }; save = { ...s, id: code, name };
    }
    if (b.pvp === true) save.rules.pvp = true;
    let r: Room; try { r = this.open({ code, name, pw: pw ? hashPw(pw, salt) : undefined, salt, base: save.played, priv: b.listed === false || undefined, save }); } catch (e) { console.error(e); return { error: '存档无法载入' }; }
    await this.write(r); if (r.failed) { this.rooms.delete(code); this.meta.delete(code); for (const x of ['.json', '.json.tmp']) await rm(join(this.dir, code + x), { force: true }).catch(() => {}); return { error: '服务器暂时无法存盘' }; } return { code };
  }
  private open(f: RoomFile): Room {
    const r: Room = { code: f.code, name: f.name, pw: f.pw, salt: f.salt, base: f.base, priv: f.priv, emptySince: Date.now(), acc: 0, last: performance.now(), busy: 0, game: null as never };
    r.game = new Game(f.save, { solo: false, cheats: this.cheats, warm: true, onSave: () => void this.write(r) }); this.rooms.set(f.code, r); this.note(f, this.meta.get(f.code)?.size ?? 0); return r;
  }
  private async get(code: string): Promise<Room | 'full' | null> {
    await this.ready; const r = this.rooms.get(code); if (r) return r; if (!this.meta.has(code)) return null;
    let p = this.loading.get(code); if (!p) { if (!this.makeRoom()) return 'full'; p = (async () => { try { return this.open(JSON.parse(await readFile(join(this.dir, code + '.json'), 'utf8'))); } catch (e) { console.error('载入房间失败', code, e); return null; } finally { this.loading.delete(code); } })(); this.loading.set(code, p); } return p;
  }
  private write(r: Room): Promise<void> { // 串行写入 + 原子替换
    if (r.writing) { r.again = true; return r.writing; }
    const go = async () => { do { r.again = false; const f = join(this.dir, r.code + '.json'), t = JSON.stringify({ code: r.code, name: r.name, pw: r.pw, salt: r.salt, base: r.base, priv: r.priv, save: r.game.save } satisfies RoomFile); await writeFile(f + '.tmp', t); await rename(f + '.tmp', f); this.note({ ...r, save: r.game.save }, Buffer.byteLength(t)); } while (r.again); r.failed = false; };
    return r.writing = go().catch(e => { r.failed = true; console.error('存档失败', e); }).finally(() => { r.writing = undefined; });
  }
  private step() {
    const now = performance.now();
    for (const r of this.rooms.values()) {
      if (!r.game.online) { r.last = now; if (Date.now() - r.emptySince > this.idle && !r.unloading) this.unload(r); continue; }
      r.emptySince = Date.now(); r.acc = Math.min(r.acc + (now - r.last) / 1000, DT * 5); r.last = now;
      while (r.acc >= DT) { r.acc -= DT; this.mark(r.code); try { r.game.tick(); } catch (e) { this.complain(r, e); } }
    }
    this.mark('');
    // 每拍匀出一小片时间预生成地形：集结中的秘境优先，其次是已解锁而未打开的世界
    const on = [...this.rooms.values()].filter(r => r.game.online); if (!on.some(r => r.game.urgent && r.game.warm(10))) on.some(r => r.game.warm(4));
  }
  /** 写完盘才真正卸载：期间有人回来则继续用内存里的这一局，不会读到旧档；写盘失败则留在内存，稍后再试 */
  private unload(r: Room, now = false) {
    r.unloading = true; r.game.saveNow();
    void (r.writing ?? Promise.resolve()).then(() => { r.unloading = false; if (r.failed) r.emptySince = Date.now(); else if (!r.game.online && !r.busy && (now || Date.now() - r.emptySince > this.idle)) this.rooms.delete(r.code); });
  }
  /** 来过的人太多时，先抹掉只露过一面的；仍然太多就不再接新人 */
  private vacancy(r: Room) {
    const all = r.game.save.players, n = Object.keys(all).length; if (n < GUESTS) return true; let left = n;
    for (const k in all) { const s = all[k]; if (!r.game.players.has(k) && s.lv === 1 && !s.questsDone.length && !s.beasts.length) { delete all[k]; left--; } } return left < GUESTS;
  }
  /** 同一处错误每 10 秒最多记一次，免得每 tick 刷屏 */
  private complain(r: Room, e: unknown) { const k = r.code + String(e), n = Date.now(); if (n - (this.said.get(k) ?? 0) < 1e4) return; if (this.said.size > 200) this.said.clear(); this.said.set(k, n); console.error(`[room ${r.code}]`, e); }
  /** src=来源标识，口令试错按它累计，换条连接也不清零 */
  connect(ws: WebSocket, src = '') {
    let room: Room | null = null, joining = false, budget = 200, tries = 0; const id = randomBytes(8).toString('hex'), flow = new Flow(n => ws.ping(String(n))); ws.on('pong', d => flow.got(Number(String(d))));
    const conn: Conn = { id, remote: true, send: ms => { if (ws.readyState === 1 && ws.bufferedAmount < 4e6) { const s = JSON.stringify(ms); ws.send(s); flow.sent(s.length); } else if (ws.bufferedAmount >= 4e6) ws.close(1013, '网络过慢'); }, close: why => ws.close(4000, (why ?? '').slice(0, 40)), busy: () => flow.busy() };
    const refill = setInterval(() => { budget = Math.min(300, budget + 100); }, 1000); const door = setInterval(() => { if (!room && !joining) ws.close(4000, '许久没有进入房间'); }, LOGIN);
    const onMessage = async (raw: unknown) => {
      if (this.closing) return;
      if (--budget < 0) { if (budget < -400) ws.close(1008, '消息过于频繁'); return; }
      let c: unknown; try { c = JSON.parse(String(raw)); } catch { return; } if (!validCmd(c)) return;
      if (room) { this.mark(room.code); room.game.handle(conn, c.c === 'join' ? { c: 'ping', t: 0 } : c); this.mark(''); return; }
      if (c.c !== 'join' || joining) return; joining = true;
      try {
        const r = await this.get(str(c.room, 5).toUpperCase()); if (!r || r === 'full') { conn.send([{ m: 'kick', why: r ? '服务器房间已满' : '房间不存在' }]); return; }
        if (r.pw && !c.password) { conn.send([{ m: 'kick', why: '需要口令' }]); if (++tries > 5) ws.close(1008, '尝试过多'); return; }
        if (r.pw) { if (src && !this.wrong.has(src)) { conn.send([{ m: 'kick', why: '口令尝试过多' }]); ws.close(1008, '尝试过多'); return; } const a = Buffer.from(hashPw(str(c.password, 32), r.salt ?? '')), b = Buffer.from(r.pw); if (a.length !== b.length || !timingSafeEqual(a, b)) { if (src) this.wrong.take(src); conn.send([{ m: 'kick', why: '密码错误' }]); if (++tries > 5) ws.close(1008, '尝试过多'); return; } }
        const pid = pidOf(c.pid); if (!r.game.save.players[pid] && !this.vacancy(r)) { conn.send([{ m: 'kick', why: '来过这个房间的人太多' }]); return; } r.emptySince = Date.now(); r.busy++; try { while (ws.readyState === 1 && !r.game.warmFor(pid, 8)) await new Promise(ok => setImmediate(ok));   // 首次载入世界要数百毫秒：分片做，不耽误其他房间
        if (ws.readyState !== 1) return; if (!this.rooms.has(r.code)) this.rooms.set(r.code, r);
        this.mark(r.code); r.game.handle(conn, { c: 'join', name: str(c.name, 12, '无名灵师'), pid, look: cleanLook(c.av ? { ...c.look, av: c.av } : c.look) }); this.mark(''); if ([...r.game.players.values()].some(p => p.conn === conn)) { room = r; clearInterval(door); } } finally { r.busy--; }
      } finally { joining = false; }
    };
    ws.on('message', raw => { onMessage(raw).catch(e => console.error('[ws]', e)); });
    ws.on('close', () => {   // 最后一人离开即刻存盘：空房不再推进，此后随时停机都不丢进度
      clearInterval(refill); clearInterval(door); const r = room; room = null; if (r && !this.closing) try { r.game.drop(conn); if (!r.game.online) r.game.saveNow(); } catch (e) { console.error('[ws]', e); }
    });
  }
  /** 停机：先让各局收尾（秘境里的人记下收获），再逐间写完；此后的消息与断线都不再影响存档 */
  async shutdown() { if (this.closing) return; clearInterval(this.timer); clearInterval(this.sweep); this.closing = true; for (const r of this.rooms.values()) { try { r.game.bus.emit('halt', {}); } catch (e) { console.error('[halt]', r.code, e); } r.game.saveNow(); await r.writing; } }
}
/** 客户端令牌不外泄：对外 pid 为其哈希 */
const pidOf = (token: string) => createHash('sha256').update('sr:' + token).digest('hex').slice(0, 16);
