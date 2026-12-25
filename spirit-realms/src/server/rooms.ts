/** 房间管理：每个房间一局 Game，自动存档到磁盘，空闲后卸载，可凭房间码重新载入。 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { WebSocket } from 'ws';
import { Quota } from './guard';
import { Game, newSave } from '../sim/game';
import { validCmd } from '../sim/validate';
import { rekeyPlayer, repairSave } from '../sim/repair';
import type { Conn } from '../sim/ents';
import type { GameSave } from '../shared/types';
import type { RoomInfo } from '../shared/protocol';
import { DT, MAX_PLAYERS } from '../shared/constants';

interface RoomFile { code: string; name: string; pw?: string; salt?: string; save: GameSave }
interface Room { code: string; name: string; pw?: string; salt?: string; game: Game; emptySince: number; acc: number; last: number; /** 正有几人在进门 */ busy: number; writing?: Promise<void>; again?: boolean; failed?: boolean; unloading?: boolean }
/** 盘上的一间房。used=有人进过；at=最近一次写盘 */
interface Meta { name: string; locked: boolean; day: number; size: number; at: number; used: boolean }
/** open=同时载入内存的房间；saved=盘上最多几间；disk=存档总字节；keep=多少毫秒没人来就回收（0=永远保留） */
export interface Limits { open: number; saved: number; disk: number; keep: number }
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', NO_LIMIT: Limits = { open: 40, saved: 1000, disk: 2e9, keep: 0 }, LOGIN = 30e3;
const hashPw = (pw: string, salt: string) => createHash('sha256').update(salt + pw).digest('hex');
const str = (v: unknown, n: number, d = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : '') || d;

export class Rooms {
  private rooms = new Map<string, Room>(); private loading = new Map<string, Promise<Room | null>>(); private timer: NodeJS.Timeout; private meta = new Map<string, Meta>(); private ready: Promise<void>;
  private said = new Map<string, number>(); private wrong = new Quota(12, 600e3); private sweep: NodeJS.Timeout;
  /** idle=空房多少毫秒后卸载 */
  constructor(private dir: string, private cheats: boolean, private idle = 120e3, private lim: Limits = NO_LIMIT) {
    this.ready = (async () => { await mkdir(dir, { recursive: true }); for (const f of await readdir(dir)) if (/^[A-Z0-9]{5}\.json$/.test(f)) try { const p = join(dir, f), t = await readFile(p, 'utf8'), r = JSON.parse(t) as RoomFile; if (r.code !== f.slice(0, 5)) throw 0; this.note(r, Buffer.byteLength(t), (await stat(p)).mtimeMs); } catch { console.warn('跳过损坏的房间存档', f); } else if (f.endsWith('.json.tmp')) await rm(join(dir, f), { force: true }); await this.tidy(); })();
    this.ready.catch(e => console.error('存档目录不可用', e)); this.sweep = setInterval(() => void this.tidy(), 3600e3); this.sweep.unref();
    this.timer = setInterval(() => this.step(), 1000 * DT / 2);
  }
  private note(r: { code: string; name: string; pw?: string; save: GameSave }, size: number, at = Date.now()) { this.meta.set(r.code, { name: r.name, locked: !!r.pw, day: r.save.day, size, at, used: Object.keys(r.save.players).length > 0 }); }
  /** 回收盘上的房间：开了却从没人进过的隔天清掉（急需腾地方时只等十分钟），设了保留期的到期清掉。正在内存里的不动 */
  private async tidy(hard = false) {
    const now = Date.now(); for (const [code, m] of [...this.meta]) { const idle = now - m.at; if (this.rooms.has(code) || this.loading.has(code) || !(m.used ? this.lim.keep > 0 && idle > this.lim.keep : idle > (hard ? 600e3 : 864e5))) continue;
      this.meta.delete(code); await rm(join(this.dir, code + '.json'), { force: true }).catch(e => console.error('回收房间失败', code, e)); console.log(`回收房间 ${code}（${m.used ? '久未有人来' : '从未有人进入'}）`); }
  }
  private get crowded() { let b = 0; for (const m of this.meta.values()) b += m.size; return this.meta.size >= this.lim.saved || b >= this.lim.disk; }
  /** 内存里的房间到上限时，先请走空着最久的一间（它已经存好盘） */
  private makeRoom(): boolean { if (this.rooms.size + this.loading.size < this.lim.open) return true; const r = [...this.rooms.values()].filter(r => !r.game.online && !r.unloading && !r.busy).sort((a, b) => a.emptySince - b.emptySince)[0]; if (!r) return false; this.unload(r, true); return true; }
  async list(): Promise<RoomInfo[]> {
    await this.ready; const out: RoomInfo[] = [...this.rooms.values()].map(r => ({ code: r.code, name: r.name, players: r.game.online, max: MAX_PLAYERS, locked: !!r.pw, day: r.game.save.day }));
    for (const [code, m] of this.meta) if (!this.rooms.has(code)) out.push({ code, name: m.name, players: 0, max: MAX_PLAYERS, locked: m.locked, day: m.day });
    return out.sort((a, b) => b.players - a.players).slice(0, 100);
  }
  async create(b: Record<string, unknown>): Promise<{ code: string } | { error: string }> {
    await this.ready; if (this.crowded) { await this.tidy(true); if (this.crowded) return { error: '服务器存档已满' }; } if (!this.makeRoom()) return { error: '服务器房间已满' };
    let code = ''; do code = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (this.rooms.has(code) || this.meta.has(code));
    const name = str(b.name, 20, '灵师小队'), pw = str(b.password, 32), salt = randomBytes(8).toString('hex'), diff = b.difficulty === 1 || b.difficulty === 3 ? b.difficulty : 2;
    let save = newSave(code, name, typeof b.seed === 'number' && Number.isFinite(b.seed) ? Math.floor(Math.abs(b.seed)) % 2147483647 : randomInt(1, 2147483647), diff); save.created = Date.now();
    if (b.save && typeof b.save === 'object') { // 以单机存档开房：原存档玩家归房主所有
      const s = b.save as GameSave; if (s.v !== 1 || !s.players || !Array.isArray(s.worlds)) return { error: '存档格式不正确' };
      save = repairSave({ ...structuredClone(s), id: code, name }); const own = Object.keys(save.players)[0], token = str(b.token, 64); if (own && token) { save.players = { [own]: save.players[own] }; rekeyPlayer(save, own, pidOf(token)); }
    }
    if (b.pvp === true) save.rules.pvp = true;
    let r: Room; try { r = this.open({ code, name, pw: pw ? hashPw(pw, salt) : undefined, salt, save }); } catch (e) { console.error(e); return { error: '存档无法载入' }; }
    await this.write(r); return { code };
  }
  private open(f: RoomFile): Room {
    const r: Room = { code: f.code, name: f.name, pw: f.pw, salt: f.salt, emptySince: Date.now(), acc: 0, last: performance.now(), busy: 0, game: null as never };
    r.game = new Game(f.save, { solo: false, cheats: this.cheats, warm: true, onSave: () => void this.write(r) }); this.rooms.set(f.code, r); this.note(f, this.meta.get(f.code)?.size ?? 0); return r;
  }
  private async get(code: string): Promise<Room | 'full' | null> {
    await this.ready; const r = this.rooms.get(code); if (r) return r; if (!this.meta.has(code)) return null;
    let p = this.loading.get(code); if (!p) { if (!this.makeRoom()) return 'full'; p = (async () => { try { return this.open(JSON.parse(await readFile(join(this.dir, code + '.json'), 'utf8'))); } catch (e) { console.error('载入房间失败', code, e); return null; } finally { this.loading.delete(code); } })(); this.loading.set(code, p); } return p;
  }
  private write(r: Room): Promise<void> { // 串行写入 + 原子替换
    if (r.writing) { r.again = true; return r.writing; }
    const go = async () => { do { r.again = false; const f = join(this.dir, r.code + '.json'), t = JSON.stringify({ code: r.code, name: r.name, pw: r.pw, salt: r.salt, save: r.game.save } satisfies RoomFile); await writeFile(f + '.tmp', t); await rename(f + '.tmp', f); this.note({ ...r, save: r.game.save }, Buffer.byteLength(t)); } while (r.again); r.failed = false; };
    return r.writing = go().catch(e => { r.failed = true; console.error('存档失败', e); }).finally(() => { r.writing = undefined; });
  }
  private step() {
    const now = performance.now();
    for (const r of this.rooms.values()) {
      if (!r.game.online) { r.last = now; if (Date.now() - r.emptySince > this.idle && !r.unloading) this.unload(r); continue; }
      r.emptySince = Date.now(); r.acc = Math.min(r.acc + (now - r.last) / 1000, DT * 5); r.last = now;
      while (r.acc >= DT) { r.acc -= DT; try { r.game.tick(); } catch (e) { this.complain(r, e); } }
    }
    // 每拍匀出一小片时间预生成地形：集结中的秘境优先，其次是已解锁而未打开的世界
    const on = [...this.rooms.values()].filter(r => r.game.online); if (!on.some(r => r.game.urgent && r.game.warm(10))) on.some(r => r.game.warm(4));
  }
  /** 写完盘才真正卸载：期间有人回来则继续用内存里的这一局，不会读到旧档；写盘失败则留在内存，稍后再试 */
  private unload(r: Room, now = false) {
    r.unloading = true; r.game.saveNow();
    void (r.writing ?? Promise.resolve()).then(() => { r.unloading = false; if (r.failed) r.emptySince = Date.now(); else if (!r.game.online && !r.busy && (now || Date.now() - r.emptySince > this.idle)) this.rooms.delete(r.code); });
  }
  /** 同一处错误每 10 秒最多记一次，免得每 tick 刷屏 */
  private complain(r: Room, e: unknown) { const k = r.code + String(e), n = Date.now(); if (n - (this.said.get(k) ?? 0) < 1e4) return; if (this.said.size > 200) this.said.clear(); this.said.set(k, n); console.error(`[room ${r.code}]`, e); }
  /** src=来源标识，口令试错按它累计，换条连接也不清零 */
  connect(ws: WebSocket, src = '') {
    let room: Room | null = null, joining = false, budget = 200, tries = 0; const id = randomBytes(8).toString('hex');
    const conn: Conn = { id, remote: true, send: ms => { if (ws.readyState === 1 && ws.bufferedAmount < 4e6) ws.send(JSON.stringify(ms)); else if (ws.bufferedAmount >= 4e6) ws.close(1013, '网络过慢'); }, close: why => ws.close(4000, (why ?? '').slice(0, 40)) };
    const refill = setInterval(() => { budget = Math.min(300, budget + 100); }, 1000); const door = setInterval(() => { if (!room && !joining) ws.close(4000, '许久没有进入房间'); }, LOGIN);
    const onMessage = async (raw: unknown) => {
      if (--budget < 0) { if (budget < -400) ws.close(1008, '消息过于频繁'); return; }
      let c: unknown; try { c = JSON.parse(String(raw)); } catch { return; } if (!validCmd(c)) return;
      if (room) { room.game.handle(conn, c.c === 'join' ? { c: 'ping', t: 0 } : c); return; }
      if (c.c !== 'join' || joining) return; joining = true;
      try {
        const r = await this.get(str(c.room, 5).toUpperCase()); if (!r || r === 'full') { conn.send([{ m: 'kick', why: r ? '服务器房间已满' : '房间不存在' }]); return; }
        if (r.pw) { if (src && !this.wrong.has(src)) { conn.send([{ m: 'kick', why: '口令尝试过多' }]); ws.close(1008, '尝试过多'); return; } const a = Buffer.from(hashPw(str(c.password, 32), r.salt ?? '')), b = Buffer.from(r.pw); if (a.length !== b.length || !timingSafeEqual(a, b)) { if (src) this.wrong.take(src); conn.send([{ m: 'kick', why: '密码错误' }]); if (++tries > 5) ws.close(1008, '尝试过多'); return; } }
        const pid = pidOf(c.pid); r.emptySince = Date.now(); r.busy++; try { while (ws.readyState === 1 && !r.game.warmFor(pid, 8)) await new Promise(ok => setImmediate(ok));   // 首次载入世界要数百毫秒：分片做，不耽误其他房间
        if (ws.readyState !== 1) return; if (!this.rooms.has(r.code)) this.rooms.set(r.code, r);
        r.game.handle(conn, { c: 'join', name: str(c.name, 12, '无名灵师'), pid, look: c.look }); if ([...r.game.players.values()].some(p => p.conn === conn)) { room = r; clearInterval(door); } } finally { r.busy--; }
      } finally { joining = false; }
    };
    ws.on('message', raw => { onMessage(raw).catch(e => console.error('[ws]', e)); });
    ws.on('close', () => {   // 最后一人离开即刻存盘：空房不再推进，此后随时停机都不丢进度
      clearInterval(refill); clearInterval(door); const r = room; room = null; if (r) try { r.game.drop(conn); if (!r.game.online) r.game.saveNow(); } catch (e) { console.error('[ws]', e); }
    });
  }
  async shutdown() { clearInterval(this.timer); clearInterval(this.sweep); for (const r of this.rooms.values()) { r.game.saveNow(); await r.writing; } }
}
/** 客户端令牌不外泄：对外 pid 为其哈希 */
const pidOf = (token: string) => createHash('sha256').update('sr:' + token).digest('hex').slice(0, 16);
