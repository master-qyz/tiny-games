/** 客户端状态：接收模拟层消息，维护实体插值与自身数据(signals，UI 直接订阅)。 */
import type { ArrayView } from '../shared/data/attach';
import { computed, signal, type Signal } from '@preact/signals';
import type { AnimName, EntView, FxEvent, MoveSnap, RealmResult, SMsg, SelfSections, Vitals } from '../shared/protocol';
import { ANIM_CODES } from '../shared/protocol';
import { DT } from '../shared/constants';
import type { ItemStack, WeatherId, WorldDef } from '../shared/types';
import { mustWorld } from '../shared/data';
import { stepTerrain, type Terrain } from '../shared/terrain';
import { ColliderSet, collidersFor, collidersForSolids } from '../shared/physics';
import { angDiff, lerp } from '../shared/math';

/** 客户端实体：v=最新视图；x,y,z,rot,anim=插值后的显示状态 */
export interface CEnt { id: number; v: EntView; x: number; y: number; z: number; rot: number; anim: AnimName; hpr: number; speed: number; buf: { t: number; x: number; y: number; z: number; rot: number }[]; born: number; rev: number }
export interface WorldInfo { key: string; def: WorldDef; seed: number; tier: number; terrain: Terrain; cols: ColliderSet; weather: WeatherId }
type Ev = {
  world: WorldInfo; add: CEnt; upd: CEnt; del: CEnt; fx: FxEvent; move: Extract<SMsg, { m: 'move' }>; impulse: Extract<SMsg, { m: 'impulse' }>; toast: Extract<SMsg, { m: 'toast' }>; loot: ItemStack[];
  open: Extract<SMsg, { m: 'open' }>; dialog: Extract<SMsg, { m: 'dialog' }>; realmEnd: RealmResult; discover: Extract<SMsg, { m: 'discover' }>; kick: string; welcome: Extract<SMsg, { m: 'welcome' }>; chat: Extract<SMsg, { m: 'chat' }>; seek: Extract<SMsg, { m: 'seek' }>;
};
const DELAY = 0.1, LATE = 0.04;
export class Store {
  partScreen = new Map<string, { x: number; y: number }>();
  palmScreen?: { x: number; y: number; air?: boolean };
  goalCrop?: string;
  yard?: { x: number; z: number };
  placeWhy?: { at: number; reason: string };
  arrays = signal<ArrayView[]>([]);
  carried = signal<number | undefined>(undefined);
  you = 0; info: WorldInfo | null = null; ents = new Map<number, CEnt>(); solo = true; saveName = '';
  /** 自身权威位置（由控制器每帧写入预测值） */
  me = { x: 0, y: 0, z: 0, rot: 0 };
  // ── UI signals ──
  world: Signal<WorldInfo | null> = signal(null);
  drumAt = signal<number | undefined>(undefined);
  vit: Signal<Vitals | null> = signal(null);
  /** 在附身试玩场里。角色状态每秒来二十次，界面只问在不在场时读这个，免得跟着重画 */ attaching = computed(() => !!this.vit.value?.attach);
  private lastTrial?: Vitals['attach'];
  trial = computed(() => {
    const a = this.vit.value?.attach;
    if (a && JSON.stringify(a) === JSON.stringify(this.lastTrial)) return this.lastTrial;
    return this.lastTrial = a;
  });
  tour = computed(() => this.vit.value?.attach?.tour);
  primed = computed(() => !!this.trial.value?.primed && !this.trial.value.flying);
  downed = computed(() => this.vit.value?.downed !== undefined);
  time = signal(0.3); day = signal(1); weather: Signal<WeatherId> = signal('clear');
  profile: Signal<SelfSections['profile'] | null> = signal(null);
  bag: Signal<SelfSections['bag']> = signal([]); hot: Signal<SelfSections['hot']> = signal([]);
  beasts: Signal<SelfSections['beasts']> = signal([]); presets: Signal<SelfSections['presets']> = signal([]);
  loadout: Signal<SelfSections['loadout'] | null> = signal(null);
  /** 此刻的面板与临时加成来源：料理、状态一变就更新 */ sheet: Signal<SelfSections['sheet'] | null> = signal(null);
  quests: Signal<SelfSections['quests']> = signal({ active: [], done: [] });
  codex: Signal<SelfSections['codex']> = signal({ species: {}, reactions: [], resonances: [] });
  ways: Signal<SelfSections['ways']> = signal({ world: '', lit: [] });
  progress: Signal<SelfSections['progress']> = signal({ tech: [], worlds: ['verdant'], offered: {}, bossKills: {} });
  realm: Signal<SelfSections['realm']> = signal(null);
  party: Signal<Extract<SMsg, { m: 'party' }>['p']> = signal([]);
  chat: Signal<{ from: string; text: string; sys?: boolean; at: number }[]> = signal([]);
  ping = signal(0); /** 联机时已有几秒收不到服务器消息，0=正常 */ quiet = signal(0);
  /** 当前选中的快捷栏格（-1=空手，左键用灵兵）：输入模块与 HUD 共同读写 */
  hotSel = signal(-1);
  /** 眼下目标要采的资源点 id 与原料（指引写入）：场景里给这些资源点添光圈，小地图画点 */
  want: { item: string; ids: readonly string[]; /** 同一件事里还缺的别的原料：走到跟前也标出来，先遇见草丛就先割草 */ also?: readonly string[] } | null = null;
  /** 最近一次自动保存的时间戳(ms) */
  savedAt = signal(0);
  private hs: { [K in keyof Ev]?: ((e: Ev[K]) => void)[] } = {};
  on<K extends keyof Ev>(k: K, f: (e: Ev[K]) => void): () => void { const l = (this.hs[k] ??= []) as ((e: Ev[K]) => void)[]; l.push(f); return () => { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); }; }
  emit<K extends keyof Ev>(k: K, e: Ev[K]) { for (const f of [...((this.hs[k] ?? []) as ((e: Ev[K]) => void)[])]) { try { f(e); } catch (x) { console.error(`[${k}]`, x); } } }
  now() { return performance.now() / 1000; }
  /** 主循环开启后，换世界时地形分帧生成：期间后续消息先存着，由 pump 每帧推进；关闭（测试、后台标签页）则当场做完 */
  slice = false; loading = signal(false); private held: { m: Extract<SMsg, { m: 'world' }>; rest: SMsg[] } | null = null;
  /** 服务器时刻 at 对应的本机时刻：位置按服务器节拍排开，别人和灵兽才走得匀。以到得快的包为准，晚到的只慢慢跟，但至多比到达早 LATE 秒，
   *  否则服务器跑慢、网络卡顿时缓冲见底，人会一停一蹿；卡完一齐到的包每拍追回一点，差得太多才直接对上 */
  private lag = 0; private at = 0;
  private sync(t: number) { const k = this.now() - t, d = k - this.lag; this.lag = d > 0 ? Math.max(this.lag + d * 0.02, k - LATE) : d < -0.25 ? k : this.lag + Math.max(d * 0.25, -0.03); this.at = t + this.lag; }
  recv(ms: SMsg[]) {
    this.at = this.now(); for (const m of ms) if (m.m === 'snap') this.sync(m.t);
    if (this.held) { this.held.rest.push(...ms); if (!this.slice || document.hidden) this.pump(Infinity); return; }
    for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m.m !== 'world') { this.one(m); continue; } const t = stepTerrain(mustWorld(m.def), m.seed, m.realm?.tier, this.slice && !document.hidden ? 0 : Infinity); if (t) this.enter(m, t); else { this.held = { m, rest: ms.slice(i + 1) }; this.loading.value = true; return; } }
  }
  /** 推进地形生成约 ms 毫秒，完成后进入新世界并补放积压消息 */
  pump(ms: number) { const h = this.held; if (!h) return; const t = stepTerrain(mustWorld(h.m.def), h.m.seed, h.m.realm?.tier, ms); if (!t) return; this.held = null; this.loading.value = false; this.enter(h.m, t); this.recv(h.rest); }
  /** 离开对局：丢弃未完成的切换 */
  drop() { this.arrays.value = []; this.goalCrop = undefined; this.placeWhy = undefined; this.carried.value = undefined; this.held = null; this.loading.value = false; this.quiet.value = 0; }
  private enter(m: Extract<SMsg, { m: 'world' }>, terrain: Terrain) {
    for (const e of this.ents.values()) this.emit('del', e); this.ents.clear(); this.carried.value = undefined;
    // world 先于试玩传送到达，院心以原出生平地取整后前移十米。
    this.yard = { x: Math.round(m.x), z: Math.round(m.z) - 10 };
    this.you = m.you; const def = mustWorld(m.def), cols = new ColliderSet(); cols.add(...collidersForSolids(terrain));
    this.info = { key: m.worldId, def, seed: m.seed, tier: m.realm?.tier ?? 0, terrain, cols, weather: m.weather }; this.me = { x: m.x, y: m.y, z: m.z, rot: this.me.rot };
    this.time.value = m.time; this.day.value = m.day; this.weather.value = m.weather; this.world.value = this.info; this.emit('world', this.info);
  }
  private one(m: SMsg) {
    switch (m.m) {
      case 'welcome': this.you = m.you; this.solo = m.solo; this.saveName = m.save.name; this.emit('welcome', m); break;
      case 'ents': {
        for (const v of m.add ?? []) { const old = this.ents.get(v.id); if (old) { this.ents.delete(v.id); this.emit('del', old); } const t = this.now(), at = this.at; const e: CEnt = { id: v.id, v, x: v.x, y: v.y, z: v.z, rot: v.rot, anim: 'idle', hpr: v.hpp ?? (v.maxHp ? (v.hp ?? 0) / v.maxHp : 1), speed: 0, buf: [{ t: at, x: v.x, y: v.y, z: v.z, rot: v.rot }], born: t, rev: 0 }; this.ents.set(v.id, e); this.collide(e); this.emit('add', e); }
        for (const v of m.upd ?? []) { const e = this.ents.get(v.id); if (!e) continue; if (e.v.carried !== undefined && v.carried === undefined) {
          // 静态建筑只在 upd 时放一次，不能等下一帧插值才落地。
          e.x = v.x; e.y = v.y; e.z = v.z; e.rot = v.rot; e.buf.length = 0;
        }
        e.v = v; e.rev++; if (v.maxHp) e.hpr = (v.hp ?? 0) / v.maxHp; else if (v.hpp !== undefined) e.hpr = v.hpp; this.push(e, v.x, v.y, v.z, v.rot); this.collide(e); this.emit('upd', e); }
        for (const id of m.del ?? []) { const e = this.ents.get(id); if (e) { if (this.carried.peek() === id) this.carried.value = undefined; this.ents.delete(id); this.info?.cols.remove(id); this.emit('del', e); } }
        break;
      }
      case 'snap': {
        const g = m.v.ultOn;
        if (g?.style !== 'beat' || g.beatTime !== undefined || this.now() - (this.drumAt.peek() ?? Infinity) > 1) this.drumAt.value = undefined;
        this.vit.value = m.v; if (Math.abs(this.time.value - m.time) > 5e-4) this.time.value = m.time; for (const u of m.u) this.move(u); break;
      }
      case 'array': {
        const a = m.a, list = this.arrays.peek();
        if (!list.some(b => a.item ? b.item === a.item : b.react === a.react)) this.arrays.value = [...list, a];
        break;
      }
      case 'fx': for (const e of m.e) this.emit('fx', e); break;
      case 'self': { const s = m.s; if (s.profile) this.profile.value = s.profile; if (s.bag) this.bag.value = [...s.bag]; if (s.hot) this.hot.value = [...s.hot]; if (s.beasts) this.beasts.value = [...s.beasts]; if (s.presets) this.presets.value = [...s.presets]; if (s.loadout) this.loadout.value = s.loadout; if (s.sheet) this.sheet.value = s.sheet; if (s.quests) this.quests.value = { ...s.quests }; if (s.codex) this.codex.value = { ...s.codex }; if (s.progress) this.progress.value = { ...s.progress }; if (s.ways) this.ways.value = s.ways; if (s.realm !== undefined) this.realm.value = s.realm; break; }
      case 'env': this.time.value = m.time; this.day.value = m.day; this.weather.value = m.weather; if (this.info) this.info.weather = m.weather; break;
      case 'move': this.emit('move', m); break; case 'impulse': this.emit('impulse', m); break;
      case 'toast': {
        const why = this.placeWhy;
        if (why && this.now() - why.at < 2 && m.text.includes('放不下')) {
          this.placeWhy = undefined;
          this.emit('toast', { ...m, text: why.reason + '，已放回原处', kind: 'bad' });
        } else this.emit('toast', m);
        break;
      } case 'loot': this.emit('loot', m.items); break; case 'open': this.emit('open', m); break; case 'dialog': this.emit('dialog', m); break;
      case 'chat': this.chat.value = [...this.chat.value.slice(-60), { from: m.from, text: m.text, sys: m.sys, at: Date.now() }]; this.emit('chat', m); break;
      case 'party': {
        const old = this.party.peek();
        for (const p of m.p) p.look ??= old.find(v => v.pid === p.pid)?.look;
        this.party.value = m.p; break;
      } case 'realmEnd': this.emit('realmEnd', m.r); break; case 'discover': this.emit('discover', m); break; case 'seek': this.emit('seek', m); break;
      case 'pong': this.ping.value = Math.round(performance.now() - m.t); break; case 'kick': this.emit('kick', m.why); break; case 'saved': this.savedAt.value = Date.now(); break;
    }
  }
  private collide(e: CEnt) {
    if (e.v.carried === this.you) this.carried.value = e.id;
    else if (this.carried.peek() === e.id) this.carried.value = undefined;
    this.info?.cols.set(e.id, e.v.carried === undefined ? collidersFor(e.v) : []);
  }
  private push(e: CEnt, x: number, y: number, z: number, rot: number) { const t = this.at, l = e.buf[e.buf.length - 1]; if (l && (l.t >= t || Math.hypot(l.x - x, l.z - z) > 14)) e.buf = []; else if (l && t - l.t > DT * 2.5) e.buf.push({ ...l, t: t - DT }); /* 静止时不来位置：起步从上一拍算起，不是一下子跳过去 */ e.buf.push({ t, x, y, z, rot }); if (e.buf.length > 12) e.buf.shift(); }
  private move(u: MoveSnap) { const e = this.ents.get(u[0]); if (!e) return; this.push(e, u[1], u[2], u[3], u[4]); e.anim = ANIM_CODES[u[5]] ?? 'idle'; e.hpr = u[6]; if (u[7] !== undefined && e.v.ultOn) e.v.ultOn.seg = u[7]; }
  /** 每帧推进插值 */
  interpolate(dt: number) {
    const t = this.now() - DELAY;
    for (const e of this.ents.values()) {
      if (e.id === this.you) { e.x = this.me.x; e.y = this.me.y; e.z = this.me.z; e.rot = this.me.rot; continue; }
      const b = e.buf; if (!b.length) continue; let i = b.length - 1; while (i > 0 && b[i].t > t) i--;
      const a = b[i], c = b[i + 1]; let x = a.x, y = a.y, z = a.z, r = a.rot;
      if (c) { const k = Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-3, Math.min(0.25, c.t - a.t) || 1e-3))); x = lerp(a.x, c.x, k); y = lerp(a.y, c.y, k); z = lerp(a.z, c.z, k); r = a.rot + angDiff(a.rot, c.rot) * k; }
      const sp = Math.hypot(x - e.x, z - e.z) / Math.max(dt, 1e-3); e.speed = lerp(e.speed, Math.min(sp, 30), Math.min(1, dt * 10)); e.x = x; e.y = y; e.z = z; e.rot = r;
    }
  }
}
