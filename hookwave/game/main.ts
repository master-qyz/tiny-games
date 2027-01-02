// 正式游戏的主程序：开机、每帧把分镜机（story/）往下推一步，再叫岸、浪、船、鱼、东西、人、镜头、界面、声音照着演。
// 戏写在 story/，规则在 sea1.ts，这里只管接线、存档、显卡断了重开、问新版。
import * as THREE from 'three';
import { clamp, lerp, wrapPi } from '../src/core/math';
import { SHIPS } from '../src/data/ids';
import { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { U } from '../src/render/shared';
import type { SeaInput } from './api';
import { Audio1 } from './audio';
import { turned } from './bot';
import { FishesView } from './fishes';
import { Fx } from './fx';
import { HullView } from './hull';
import type { Look } from './look';
import { FACE, K } from './map';
import { Pace, auto } from './pace';
import { SEA_ROD } from './rod';
import { Shots } from './shots';
import { G as RULE } from './spec';
import { BEATS } from './story/beats';
import { Game, fresh } from './story/game';
import { HandBot, type Skill } from './story/hand';
import { linger } from './story/part2';
import type { Hands, Saved, V3, Who } from './story/types';
import { Things } from './things';
import { Ui } from './ui/ui';
import { Cast } from './who/cast';
import { Shore } from './world/shore';
import { Sea } from './world/waves';
import './hud.css';
declare const __V__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, Q = new URLSearchParams(location.search), tick = () => new Promise<void>((r) => setTimeout(r));
/** 显卡断过之后重开一页：断得太勤就降画质，再断就不自己刷了 */
const Lost = {
  key: 'game.lost',
  read(): { n: number; at: number } { const f = (t: string | null) => { try { const o = JSON.parse(t ?? '') as { n?: number; at?: number } | null; return o && typeof o.n === 'number' && typeof o.at === 'number' ? (o as { n: number; at: number }) : null; } catch { return null; } }; let t: string | null = null; try { t = sessionStorage.getItem(this.key); } catch { /* 读不了就看 window.name */ } return f(t) ?? f(window.name.startsWith(this.key) ? window.name.slice(this.key.length) : '') ?? { n: 0, at: 0 }; },
  write(v: object) { const t = JSON.stringify(v); try { sessionStorage.setItem(this.key, t); } catch { window.name = this.key + t; } },
};
interface Glided { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; t?: number }
interface Prefs { steady?: boolean; mute?: boolean; look?: Look; /** 音乐、音效各开多大 0..1 */ music?: number; fx?: number; /** 临时：上回打开时摇杆断过几回 */ cut?: string }
/** 存在本机的两份：设置、走到哪一格。跟手感样片分开，谁也不认谁的 */
const box = <T extends object>(key: string) => ({ read(): Partial<T> { try { return (JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T> | null) ?? {}; } catch { return {}; } }, write(v: Partial<T>) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 存不了就只管这一回 */ } } });
const PREFS = box<Prefs>('game.set'), STORY = box<Saved>('game.save'), pref = (v: Prefs) => PREFS.write({ ...PREFS.read(), ...v });
/** 存的东西认不认得：缺胳膊少腿的当没有 */
const sound = (v: Partial<Saved>): Saved | null => { const z = fresh(BEATS[0]!.id); return v.v === 1 && typeof v.at === 'string' && BEATS.some((b) => b.id === v.at) && Number.isFinite(v.coins) && Array.isArray(v.hold) ? { ...z, ...v, gear: { ...z.gear, ...v.gear } } as Saved : null; };
/** 海上的路人至少离船这么远：他们会挡住要看的东西 */
const KEEP: Record<string, number> = { kite: 90, party: 80, sail: 70, /* 海豚黑黑的在水里窜，离近了会当成鱼影 */ dolphin: 85 };

class Play {
  st!: Stage; g!: Game; ui!: Ui; shots!: Shots; shore!: Shore; sea!: Sea; fx!: Fx; hull!: HullView; fishes!: FishesView; things!: Things; cast!: Cast; audio!: Audio1; pace!: Pace; bot: HandBot | null = null; /** 由脚本推帧 */ manual = Q.has('manual'); ready = false; rdt = 0; /** 跳着进来试的：不动他存着的进度 */ private trial = Q.has('at') || Q.has('bot');
  private last = 0; private lost = false; private asp = 0; private away = 0; private expo = 0; private man = { t: 0, dt: 0, frame: 0 } as FrameInfo; private inp: SeaInput = { x: 0, y: 0, reel: false }; private v = new THREE.Vector3();
  /** 返回假：载入途中显卡就断了，已经在重开，别再往下走 */
  async start(set: (k: number) => void): Promise<boolean> {
    const canvas = $<HTMLCanvasElement>('gl'); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drop(); }); const touch = matchMedia('(pointer: coarse)').matches, past = Lost.read(), mine = PREFS.read();
    const ask = (Q.get('q') ?? (past.n > 1 && Date.now() - past.at < 3e5 ? 'low' : mine.look)) as Look | undefined, look: Look = ask && ['low', 'mid', 'high'].includes(ask) ? ask : 'auto'; await tick(); const st = (this.st = new Stage(canvas, look === 'auto' ? auto(touch) : look)); this.pace = new Pace(st.engine); this.pace.look = look;
    this.pace.onTier = () => { st.warm(); if (!this.ready) return; this.show = true; for (let i = 0; i < 2; i++) { st.engine.render(1e-3); this.encore(); } }; /* 走台那一帧什么都露着，紧跟着再画一帧正常的盖掉，屏上看不见 */ this.pace.quiet = () => this.quiet(); this.pace.spray = (k) => { st.fx.kit.mulN = k; }; set(0.1); await tick(); if (this.lost) return false;
    let sw = 0, sh = 0, sr = 0; const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = devicePixelRatio || 1; if (w < 2 || h < 2 || (w === sw && h === sh && r === sr)) return; sw = w; sh = h; sr = r; st.engine.resize(w, h); if (this.asp && Math.abs(Math.log(w / h / this.asp)) > 0.3) { this.shots?.snap(); st.engine.cut(); } this.asp = w / h; };
    size(); addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); new ResizeObserver(size).observe(canvas);
    Shore.prep(); { const e = st.engine.q, l = e.level; e.level = 'low'; try { await st.load('sunny', { ch2: 1, ch3: 1 }, 7, { day: 1, time: 10 }, (k) => set(0.1 + 0.6 * k)); } finally { e.level = l; } } /* 岛离得远，按低档建：省几十兆贴图、一半三角 */ st.setShip(SHIPS.skiff!, { rod: SEA_ROD, reel: 'wood', line: 'silk' }, {}); st.fighting = true; if (this.lost) return false;
    const world = Shore.depthOf(st), kept = this.trial ? null : sound(STORY.read()), at = Q.get('at') ?? undefined, g = (this.g = new Game(world, BEATS, Number(Q.get('seed') ?? (Date.now() % 1e6) + 1), kept, at)); g.onSave = (s) => this.save(s);
    this.fx = new Fx(st); this.shore = new Shore(st, g); set(0.78); await tick(); this.sea = new Sea(st, g, this.fx); this.things = new Things(st, g); this.hull = new HullView(st, g, this.fx); this.hull.seat = (on) => this.things.frame(on); this.fishes = new FishesView(st, g, this.fx, this.hull); this.cast = new Cast(st, g, (on) => this.things.frame(on)); set(0.84); await tick();
    this.ui = new Ui($('game'), g, { headOf: (w) => this.head(w), seaAt: (x, z) => st.seaAt(x, z), saved: !!kept && kept.at !== BEATS[0]!.id }); this.audio = new Audio1(g); this.shots = new Shots(st, g, (on) => this.things.frame(on as 'me'), (x, z) => Math.max(st.seaAt(x, z), st.land.heightAt(x, z)));
    this.things.prep(); await this.cast.prep(); this.fishes.warm(); st.warm(); this.stage(); set(0.95); await tick(); if (this.lost) return false; this.settings(mine, look); this.wire(); this.entered = performance.now();
    st.engine.addPre(-1000, (f) => this.frame(f)); st.sky.settle(); for (let i = 0; i < 3; i++) { this.step(1 / 30); await tick(); if (this.lost) return false; } this.ready = true; this.ui.open();
    const back = () => { this.last = performance.now(); this.pace.rest(2); void this.ask(); }; void this.ask(); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.away = Date.now(); this.save(this.g.save); const cut = this.ui.input.trace(); if (cut && !this.manual) pref({ cut: cut.replace(/^上回打开：/, '') }); } else back(); }); addEventListener('pageshow', back); requestAnimationFrame((t) => { this.last = t; this.loop(t); }); return true;
  }
  private entered = 0; private bx = 0; private bz = 0;
  private settings(mine: Partial<Prefs>, look: Look) {
    const cam = this.shots.sea, { ui, audio } = this, H = ui.hud; cam.steady = mine.steady ?? matchMedia('(prefers-reduced-motion: reduce)').matches; audio.mute(!!mine.mute); const music = mine.music ?? 1, fx = mine.fx ?? 1; audio.volume(music, fx); ui.input.past = mine.cut ?? ''; H.settings({ steady: cam.steady, mute: !!mine.mute, version: __V__, look, music, fx });
    H.onLook = (v) => { this.pace.choose(v, matchMedia('(pointer: coarse)').matches); pref({ look: v }); this.st.engine.cut(); }; H.stat = () => this.pace.stat(); H.onVolume = (m, x) => { audio.volume(m, x); pref({ music: m, fx: x }); }; H.onSteady = (v) => { cam.steady = v; pref({ steady: v }); }; H.onMute = (v) => { audio.mute(v); pref({ mute: v }); };
  }
  private wire() { const { ui, audio } = this; ui.onAny = () => audio.unlock(); ui.onFresh = () => this.again(); ui.onStay = () => this.g.linger(linger(this.g)); }
  /** 从头再来：进度清掉，回到小时候 */
  private again() { this.trial = false; this.g.save = fresh(BEATS[0]!.id); this.g.goto(BEATS[0]!.id); this.save(this.g.save); this.ui.use(this.g); FACE.yaw = K; this.hull.reset(); this.fishes.reset(); this.shots.snap(); this.st.engine.cut(); }
  /** 谁的头在哪儿：气泡挂那儿 */
  private head(w: Who): V3 | null { const v = this.v; if (w === 'hero') { const c = this.hull.crew.head; v.set(c.x, c.y, c.z); } else if (!this.cast.head(w, v)) return null; const o = this.heads[w] ??= [0, 0, 0]; o[0] = v.x; o[1] = v.y; o[2] = v.z; return o; }
  private heads: Partial<Record<Who, V3>> = {};
  /** 画过几帧了。外圈阴影只收不动的东西，可头几帧还没看出谁会动，船也被收了进去，在水上留下一团影子：等认清了再重画一回 */ private drawn = 0;
  private show = true;
  /** 开演前走一遍台：平时藏着的（水花、跳起来的鱼、大浪的水帘、断线的线头）都真画一帧。光编好着色器不够，平板要到真画的那一下才备管线、传贴图，头一次出现就顿 */
  private stage() {
    const sc = this.st.engine.scene, back: (() => void)[] = []; this.st.engine.addPre(-0.5, () => {
      if (!this.show) return; this.show = false; const land = this.st.land.group, all = (o: THREE.Object3D, f: (o: THREE.Object3D) => void) => { if (o === land) return; f(o); for (const c of o.children) all(c, f); }; /* 岛上的不算：远近几套模型本来就用不全 */ all(sc, (o) => { if (!o.visible) { o.visible = true; back.push(() => { o.visible = false; }); } const m = o as THREE.InstancedMesh, g = m.geometry as THREE.InstancedBufferGeometry | undefined; if (!g || !m.isMesh) return; if (m.frustumCulled) { m.frustumCulled = false; back.push(() => { m.frustumCulled = true; }); } if (g.isInstancedBufferGeometry && g.instanceCount < 1) { g.instanceCount = 1; back.push(() => { g.instanceCount = 0; }); } if (m.isInstancedMesh && m.count < 1) { m.count = 1; back.push(() => { m.count = 0; }); } });
    }); this.encore = () => { for (const f of back.splice(0)) f(); };
  }
  private encore: () => void = () => {};
  /** 换画质会卡一下：手没按着、线上没东西的时候才换 */
  private quiet() { const s = this.g?.sea.s; return !this.ready || !s || (!this.ui.input.turning && !s.hooked && !this.g.hands.reel && s.cast.phase === 'idle' && !s.held && !s.fish.some((f) => f.mood === 'keen' || f.mood === 'strike')); }
  /** 平板切回标签页时常常原样恢复旧页面，新版上线了他也看不见。停在开始页、或离开了一分钟以上刚回来时问一声版本号，变了就重开 */
  private async ask() {
    const at = performance.now(), long = Date.now() - this.away > 6e4; if (this.manual) return;
    try { const r = await fetch('./v.txt', { cache: 'no-store', signal: AbortSignal.timeout(4000) }), v = r.ok ? (await r.text()).trim() : ''; if (!/^\d{4}-\d{4}/.test(v) || v === __V__ || sessionStorage.getItem('game.v') === v || (!this.ui.paused && !(this.away && long && performance.now() - at < 4000 && this.quiet()))) return; sessionStorage.setItem('game.v', v); this.save(this.g.save); location.reload(); } catch { /* 问不到就算了 */ }
  }
  private kept = '';
  /** 没变就不写：存档是同步写盘，写着写着会顿 */
  private save(s: Saved) { if (this.trial || this.manual) return; const t = JSON.stringify(s); if (t === this.kept) return; this.kept = t; STORY.write(s); }
  get down() { return this.lost; }
  /** 显卡被系统收走了：存下进度，重开这一页 */
  private drop() {
    if (this.lost) return; this.lost = true; if (this.g) this.save(this.g.save); const o = Lost.read(), n = Date.now() - o.at < 3e5 ? o.n + 1 : 1, over = n > 3; Lost.write({ n, at: Date.now() }); const say = over ? '画面老是断，关掉别的页面，再点一下重来' : '画面断了一下，马上回来'; let d = document.getElementById('boot'); if (d && !this.ready) { d.classList.add('bad'); d.querySelector('span')!.textContent = say; } else { d?.remove(); d = document.createElement('div'); d.id = 'boot'; d.innerHTML = `<span>${say}</span>`; $('game').append(d); } if (over) d.addEventListener('pointerdown', () => location.reload()); else setTimeout(() => location.reload(), 700);
  }
  private loop = (ms: number) => { requestAnimationFrame(this.loop); const d = ms - this.last; this.last = ms; if (this.manual || this.lost || document.hidden) return; const dt = this.pace.beat(d); if (!dt) return; const t = performance.now(); this.step(clamp(dt, 0.001, 0.1)); this.pace.done(performance.now() - t); };
  /** 推进一帧，脚本也用它。hands 省略时读手指或机器人；draw 为假只推规则不画（脚本快进用） */
  step(rdt: number, hands?: Hands, draw = true) {
    const { g, ui, st, audio } = this; this.rdt = rdt; const was = ui.input.adrift, real = ui.poll(rdt, false); if (!was && ui.input.adrift) audio.nudge(); const hold = ui.paused && !this.manual, raw: Hands = hands ?? (this.bot && !hold ? (turned(this.bot.play(g, rdt), g.veer) as Hands) : real), h: Hands = !this.bot && g.veer ? { ...raw, look: (raw.look ?? 0) + g.veer } : raw; FACE.yaw = K + (h.look ?? 0); /* 转到哪儿都写在这一处：规则换算摇杆，镜头、姿势、水花照它朝向 */
    const s = g.sea.s, t0 = s.t, dt = hold ? 1e-3 : g.tick(rdt, h); if (!hold) { this.spins(s.t - t0); for (const e of g.sea.ev) { this.hull.event(e); this.fishes.event(e); this.feel(e as { k: string; v?: number; grade?: number; broke?: boolean }); } for (const c of g.cues) if (c.k === 'quake') this.shots.kick(c.v); else if (c.k === 'cut') st.engine.cut(); { const b = s.boat, d = Math.hypot(b.x - this.bx, b.z - this.bz); if (d > 6 + b.speed * rdt * 2) this.hull.reset(); /* 换场、挪了地方：船后头那道白浪别从老地方拉过来 */ this.bx = b.x; this.bz = b.z; } } if (!draw) return;
    Object.assign(this.inp, { x: h.x, y: h.y, reel: h.reel, dash: h.dash, look: h.look, pull: h.pull }); if (++this.drawn === 45) st.engine.cut(); this.glide(!hold && !g.still); st.engine.render(hold ? 1e-3 : g.still ? rdt : dt); this.encore(); const e = st.engine.camera, c = st.engine.renderer.domElement; ui.place(rdt, e, c.clientWidth || innerWidth, c.clientHeight || innerHeight); this.glide(false); audio.frame(rdt, e, hold);
  }
  /** 海里出了事，镜头跟着一震、往前一送 */
  private feel(e: { k: string; v?: number; grade?: number; broke?: boolean }) {
    const C = this.shots.sea; if (e.k === 'soar' || e.k === 'loft') { C.thrust(e.k === 'soar' ? 0.9 : 0.5); this.shots.kick(e.k === 'soar' ? 0.45 : 0.75); return; } if (e.k === 'wrench') { C.thrust(e.broke ? 1 : 0.5); this.shots.kick(e.broke ? 0.55 : 0.3); return; }
    const k = e.k === 'set' ? 0.25 * (e.grade ?? 1) : ({ ram: 0.85, flip: 0.45, catch: 0.35, land: 0.3, bump: 0.4, snap: 1, shove: 0.3, /* 大家伙进了下一段 */ stage: 0.55 } as Record<string, number>)[e.k]; if (k) this.shots.kick(k * (e.v !== undefined ? 0.4 + 0.6 * e.v : 1));
  }
  /** 画面：次序见 README。先岸和浪，后头的东西才踩得准海面 */
  private frame(f: FrameInfo) {
    const { st, g } = this, s = g.sea.s, b = s.boat, b4 = this.audio.bands(); if (b4) U.uBeat.value.set(b4[0]!, b4[1]!, b4[2]!, b4[3]!); const m = this.man; m.t = f.t; m.frame = f.frame; m.camera = f.camera; m.dt = this.ui.paused && !this.manual ? 1e-3 : this.rdt; /* 人和岸上的东西按真时间走，海慢下来他们自己会慢 */
    this.shoo(b.x, b.z, f.dt); this.shore.place(m); st.world(st.env.s, f, this.rdt); this.fx.begin(s, f); this.sea.place(f); this.hull.place(f); this.fishes.place(f); this.hull.man(f, this.fishes); this.things.place(f); if (this.drawn > 1) this.cast.place(m); /* 头一帧竿还没摆出来，别人没法去抓 */ st.crew(f); this.fx.end(f);
    this.expo ||= st.engine.final.exposure; st.engine.final.exposure = this.expo * (1 - 0.34 * this.fishes.dusk); // 星辰亮出来那一小会儿天暗一暗
    this.shots.apply(st.engine.camera, this.rdt, this.inp, this.ui.input.tilt); st.fx.setUnit(clamp(s.hooked?.draw ?? 1.5, 0.8, 6)); st.fx.update(f); const c = g.show.cam; if (c.mode === 'sea') st.engine.setShadowFocus(b.x, 2, b.z, 46); else { const o = c.on === 'world' ? null : this.things.frame(c.on).elements; st.engine.setShadowFocus(c.at[0] + (o ? o[12]! : 0), 2, c.at[2] + (o ? o[14]! : 0), 34); }
  }

  // ───── 补帧：规则按 1/120 秒一格走，屏幕的一帧却不是整格，画之前照各自的速度和转速把零头补上，画完放回去 ─────
  /** 船和每条鱼此刻转得多快：规则只给朝向，这里照走过的那几格自己量。一帧里拧过半弧度的是换了一条、被撞飞，不算转弯。鱼被挑在半空时走得多快也自己量 */
  private turnW = new Float64Array(64); private yaw0 = new Float64Array(64); private was = new Float64Array(64 * 3); private went = new Float64Array(64 * 3);
  private spins(dt: number) { const s = this.g.sea.s, W = this.turnW, Y = this.yaw0; if (dt <= 1e-6) return; for (let i = 0; i <= s.fish.length && i < 64; i++) { const o = i ? s.fish[i - 1]! : s.boat, d = wrapPi(o.yaw - Y[i]!), j = i * 3, A = this.was, G = this.went; W[i] = Math.abs(d) > 0.5 ? 0 : d / dt; Y[i] = o.yaw; G[j] = (o.x - A[j]!) / dt; G[j + 1] = (o.y - A[j + 1]!) / dt; G[j + 2] = (o.z - A[j + 2]!) / dt; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; } }
  private glide(on: boolean) {
    const s = this.g.sea.s, k = this.g.sea.ahead, L = this.held0, B = this.back0; if (!on) { for (let i = 0; i < L.length; i++) { const o = L[i]!, j = i * 5; o.x = B[j]!; o.y = B[j + 1]!; o.z = B[j + 2]!; o.yaw = B[j + 3]!; if (o.t !== undefined) o.t = B[j + 4]!; } L.length = 0; return; } if (k < 1e-4) return;
    if (!this.g.sea.stand) this.lead(s.boat, s.boat.air, 0, k); if (s.rope.tail === 'bait') { const c = s.cast, q = s.bait, vy = q.vy; if (c.phase === 'fly') q.vy = this.climb(); this.lead(q, q.air, -1, k); q.vy = vy; } for (let i = 0; i < s.fish.length; i++) { const f = s.fish[i]!; if (f.mood !== 'gone' && f !== this.g.sea.puppet) this.lead(f, f.mood === 'flip' || f.mood === 'leap', i + 1, k, (f.mood === 'flip' && f.dur > 0) || (!!s.ring?.lock && f === s.hooked) || (f === s.hooked && !!s.soar && s.soar.phase !== 'wait')); }
  }
  private lead(o: Glided, up: boolean, i: number, k: number, own = false) { const L = this.held0, B = this.back0, j = L.length * 5; if (j + 5 > B.length) return; L.push(o); B[j] = o.x; B[j + 1] = o.y; B[j + 2] = o.z; B[j + 3] = o.yaw; if (own && i < 64) { const G = this.went, q = i * 3; o.x += G[q]! * k; o.y += G[q + 1]! * k; o.z += G[q + 2]! * k; } else { o.x += o.vx * k; o.z += o.vz * k; if (up) o.y += o.vy * k; } if (i >= 0 && i < 64) o.yaw += this.turnW[i]! * k; if (o.t !== undefined) { B[j + 4] = o.t; if (up && !this.pinned(o)) o.t += k; } }
  /** 挑在最高点、钟停着的那一会儿：别往前补，不然一前一后地抖 */
  private pinned(o: Glided) { const s = this.g.sea.s, f = s.hooked, i = s.fish.indexOf(f!); return o === f && f.mood === 'flip' && f.dur > 0 && Math.abs(this.went[i * 3 + 4]!) < 1.2 && o.y > 4; }
  /** 饵在天上飞时规则直接给位置、不给竖直速度：照那道弧算出这一刻往上还是往下多快 */
  private climb() { const c = this.g.sea.s.cast, C = RULE.cast, T = lerp(C.fly[0], C.fly[1], clamp((c.far - C.near) / (C.far - C.near))); return (4 * (2.5 + c.far * 0.17) * (1 - 2 * c.t) - (this.g.sea.s.boat.y + 2.2)) / T; }
  private held0: Glided[] = []; private back0 = new Float64Array(5 * 80);

  /** 把靠近的路人沿着船到他的方向往外赶，免得挡住 */
  private shoo(x: number, z: number, dt: number) {
    const am = this.st.fx.ambient as unknown as { tFly: number; flocks: { h: number }[]; mesh: Map<string, THREE.Object3D>; acts: { k: string; x: number; z: number }[] }; am.tFly = 9; for (const n of ['kite', 'dolphin']) { const k = am.mesh.get(n); if (k?.castShadow) { k.castShadow = false; this.st.engine.cut(); } } /* 他们的影子落在海上黑黑一条，活像一条鱼 */ for (const q of am.flocks) if (q.h < 22) q.h += 16; /* 海鸥飞高些，别贴着镜头过去 */
    for (const a of am.acts) { const r = KEEP[a.k] ?? 0; if (!r) continue; const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz); if (d >= r || d < 0.01) continue; const q = d < r * 0.8 ? r : lerp(d, r, 1 - Math.exp(-4 * dt)), nx = x + (dx / d) * q, nz = z + (dz / d) * q; if (this.g.world.depth(nx, nz) > 1) { a.x = nx; a.z = nz; } else { a.x = x - (dx / d) * r * 1.4; a.z = z - (dz / d) * r * 1.4; } }
  }
}
const play = new Play(), boot = $('boot'), bar = boot.querySelector<HTMLElement>('i')!;
if (Q.has('bot')) play.bot = new HandBot((Q.get('bot') || 'mid') as Skill, Number(Q.get('seed') ?? 1));
Object.assign(globalThis as object, { __game: play });
play.start((k) => { bar.style.transform = `scaleX(${k})`; }).then((ok) => { if (!ok) return; boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); (globalThis as { __ready?: boolean }).__ready = true; if (play.bot || play.manual || Q.has('at')) play.ui.begin(); }, (e: unknown) => { if (play.down) return; console.error(e); boot.classList.add('bad'); boot.querySelector('span')!.textContent = /webgl/i.test(String(e)) ? '这个浏览器开不了 WebGL2，换个新一点的试试' : '没能开起来，刷新再试一次'; });
