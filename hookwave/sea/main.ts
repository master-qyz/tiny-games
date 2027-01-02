// 样片：规则在 sim，这里只把它接到海、船、镜头、界面与声音上。
import * as THREE from 'three';
import { clamp, lerp, wrapPi } from '../src/core/math';
import { SHIPS } from '../src/data/ids';
import { Stage } from '../src/game/stage';
import { U } from '../src/render/shared';
import type { FrameInfo } from '../src/render/engine';
import type { SeaInput, SeaState, World } from './api';
import { SeaBot } from './bot';
import { SeaCam } from './cam';
import { Fx } from './fx';
import { Hud } from './hud';
import { Input } from './input';
import type { Look } from './look';
import { BAY, FACE, K, at } from './map';
import { Pace, auto, type Stat } from './pace';
import { SEA_ROD } from './rod';
import { SeaSet } from './set';
import { Sea } from './sim';
import { SeaSound } from './sound';
import { G as RULE } from './spec';
import { SeaView } from './view';
import './hud.css';
declare const __V__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, Q = new URLSearchParams(location.search), tick = () => new Promise<void>((r) => setTimeout(r));
/** 显卡断过之后重开一页：断得太勤就降画质，再断就不自己刷了 */
const Lost = {
  key: 'sea.lost',
  read(): { n: number; at: number } { const f = (t: string | null) => { try { const o = JSON.parse(t ?? '') as { n?: number; at?: number } | null; return o && typeof o.n === 'number' && typeof o.at === 'number' ? (o as { n: number; at: number }) : null; } catch { return null; } }; let t: string | null = null; try { t = sessionStorage.getItem(this.key); } catch { /* 读不了就看 window.name */ } return f(t) ?? f(window.name.startsWith(this.key) ? window.name.slice(this.key.length) : '') ?? { n: 0, at: 0 }; },
  write(v: object) { const t = JSON.stringify(v); try { sessionStorage.setItem(this.key, t); } catch { window.name = this.key + t; } },
};
interface Glided { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; t?: number }
interface Saved { steady?: boolean; mute?: boolean; look?: Look; tally?: SeaState['tally']; baits?: number; /** 音乐、音效各开多大 0..1 */ music?: number; fx?: number; /** 临时：受击外头那层音波选了哪种；上回打开时摇杆断过几回 */ wave?: number; cut?: string }
/** 设置与收获记在本机：下回再来，救过的小船还停在内湾，水道还是通的 */
const Save = { key: 'sea.save', read(): Saved { try { return (JSON.parse(localStorage.getItem(this.key) ?? '{}') as Saved | null) ?? {}; } catch { return {}; } }, write(v: Saved) { try { localStorage.setItem(this.key, JSON.stringify({ ...this.read(), ...v })); } catch { /* 存不了就只管这一回 */ } } };
/** 海上的路人至少离船这么远：他们会挡住要看的东西 */
const KEEP: Record<string, number> = { kite: 90, party: 80, sail: 70, /* 海豚黑黑的在水里窜，离近了会当成鱼影 */ dolphin: 85 }, IN = at(BAY.u, BAY.v);

class Play {
  st!: Stage; sea!: Sea; view!: SeaView; set!: SeaSet; fx!: Fx; cam = new SeaCam(); hud!: Hud; input!: Input; sound = new SeaSound(); pace!: Pace; bot: SeaBot | null = null; live = false; /** 由脚本推帧 */ manual = Q.has('manual'); rdt = 0; world!: World; ready = false; inp: SeaInput = { x: 0, y: 0, reel: false, cancel: false, dash: false, pull: undefined, look: 0 }; /** 面板刚才开着没有；平时的曝光 */ private shut = false; private expo = 0;
  private last = 0; private lost = false; private asp = 0; private away = 0; private saveT = 0;
  /** 返回假：载入途中显卡就断了，已经在重开，别再往下走 */
  async start(set: (k: number) => void): Promise<boolean> {
    const canvas = $<HTMLCanvasElement>('gl'); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drop(); });
    const touch = matchMedia('(pointer: coarse)').matches, past = Lost.read(), mine = Save.read(), ask = (Q.get('q') ?? (past.n > 1 && Date.now() - past.at < 3e5 ? 'low' : mine.look)) as Look | undefined, look: Look = ask && ['low', 'mid', 'high'].includes(ask) ? ask : 'auto'; await tick(); const st = (this.st = new Stage(canvas, look === 'auto' ? auto(touch) : look)); this.pace = new Pace(st.engine); this.pace.look = look; this.pace.onTier = () => { st.warm(); if (!this.ready) return; this.show = true; for (let i = 0; i < 2; i++) { st.engine.render(1e-3); this.encore(); } }; /* 走台那一帧什么都露着，紧跟着再画一帧正常的盖掉，屏上看不见 */ this.pace.quiet = () => this.idle(); this.pace.spray = (k) => { st.fx.kit.mulN = k; }; set(0.1); await tick(); if (this.lost) return false;
    this.input = new Input($('game')); this.hud = new Hud($('game'), this.input);
    let sw = 0, sh = 0, sr = 0; const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = devicePixelRatio || 1; if (w < 2 || h < 2 || (w === sw && h === sh && r === sr)) return; sw = w; sh = h; sr = r; st.engine.resize(w, h); if (this.asp && Math.abs(Math.log(w / h / this.asp)) > 0.3) { this.cam.snap(); st.engine.cut(); } this.asp = w / h; };
    size(); addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); new ResizeObserver(size).observe(canvas);
    { const g = st.engine.q, l = g.level; g.level = 'low'; try { await st.load('sunny', { ch2: 1, ch3: 1 }, 7, { day: 1, time: Number(Q.get('t') ?? 10) }, (k) => set(0.1 + 0.75 * k)); } finally { g.level = l; } } /* 岛和港口离得远，按低档建：省几十兆贴图、一半三角 */ st.setShip(SHIPS.skiff!, { rod: SEA_ROD, reel: 'wood', line: 'silk' }, {}); st.fighting = true; if (this.lost) return false;
    this.world = { depth: (x, z) => -st.land.heightAt(x, z) }; this.cam.floor = (x, z) => Math.max(st.seaAt(x, z) + 1.7, st.land.heightAt(x, z) + 2.2); this.fresh0(Number(Q.get('seed') ?? (Date.now() % 1e6) + 1), Q.has('new') ? {} : mine); this.fx = new Fx(st); this.set = new SeaSet(st, this.fx); this.view = new SeaView(st, this.fx); this.view.fishes.mate = this.set.skiff.grip; this.hud.rod = this.view.hull.rope.marks; this.view.warm(); st.warm(); this.stage(); set(0.95); await tick(); if (this.lost) return false;
    this.cam.steady = mine.steady ?? matchMedia('(prefers-reduced-motion: reduce)').matches; this.sound.mute(!!mine.mute); const music = mine.music ?? 1, fx = mine.fx ?? 1; this.sound.volume(music, fx); const set0 = { steady: this.cam.steady, mute: !!mine.mute, version: __V__, look, music, fx, wave: mine.wave ?? 1 }; this.view.fishes.wave = mine.wave ?? 1; this.input.past = mine.cut ?? ''; this.hud.settings(set0); Object.assign(this.hud, { onLook: (v: Look) => this.setLook(v), onWave: (v: number) => { this.view.fishes.wave = v; Save.write({ wave: v }); }, stat: () => this.look(), onVolume: (m: number, x: number) => { this.sound.volume(m, x); Save.write({ music: m, fx: x }); } }); /* 画质那一行：选了哪档、现在跑成什么样 */
    this.hud.onSteady = (v) => { this.cam.steady = v; Save.write({ steady: v }); }; this.hud.onMute = (v) => { this.sound.mute(v); Save.write({ mute: v }); }; this.hud.onReset = () => this.reset(); this.hud.onStart = () => { this.live = true; this.input.spend(); /* 点「出海」那一下不算按大键 */ }; this.input.onAny = () => { this.sound.unlock(); if (this.ready) this.hud.begin(); };
    st.engine.addPre(-1000, (f) => this.frame(f)); st.sky.settle(); for (let i = 0; i < 3; i++) { this.step(1 / 30); await tick(); if (this.lost) return false; } this.ready = true;
    const back = () => { this.last = performance.now(); this.pace.rest(2); void this.fresh(); }; void this.fresh(); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.away = Date.now(); this.keep(); const cut = this.input.trace(); if (cut && !this.manual) Save.write({ cut: cut.replace(/^上回打开：/, '') }); } else back(); }); addEventListener('pageshow', back); requestAnimationFrame((t) => { this.last = t; this.loop(t); }); return true;
  }
  /** 画过几帧了。外圈阴影只收不动的东西，可头几帧还没看出谁会动，船也被收了进去，在水上留下一团影子：等认清了再重画一回 */ private drawn = 0;
  private show = true;
  /** 开演前走一遍台：平时藏着的（水花、跳起来的鱼、大浪的水帘、断线的线头）都真画一帧。光编好着色器不够，平板要到真画的那一下才备管线、传贴图，头一次出现就顿 */
  private stage() {
    const sc = this.st.engine.scene, back: (() => void)[] = []; this.st.engine.addPre(-0.5, () => {
      if (!this.show) return; this.show = false; const land = this.st.land.group, all = (o: THREE.Object3D, f: (o: THREE.Object3D) => void) => { if (o === land) return; f(o); for (const c of o.children) all(c, f); }; /* 岛上的不算：远近几套模型本来就用不全 */ all(sc, (o) => { if (!o.visible) { o.visible = true; back.push(() => { o.visible = false; }); } const m = o as THREE.InstancedMesh, g = m.geometry as THREE.InstancedBufferGeometry | undefined; if (!g || !m.isMesh) return; if (m.frustumCulled) { m.frustumCulled = false; back.push(() => { m.frustumCulled = true; }); } if (g.isInstancedBufferGeometry && g.instanceCount < 1) { g.instanceCount = 1; back.push(() => { g.instanceCount = 0; }); } if (m.isInstancedMesh && m.count < 1) { m.count = 1; back.push(() => { m.count = 0; }); } });
    }); this.encore = () => { for (const f of back.splice(0)) f(); };
  }
  private encore: () => void = () => {};
  /** 换画质会卡一下：没开始，或者手没按着、绳上没东西的时候才换 */
  private idle() { const s = this.sea?.s; return !this.live || !s || (!this.input.turning && !s.hooked && !this.inp.reel && s.cast.phase === 'idle' && s.rope.tail !== 'skiff' && !s.held && !s.fish.some((f) => f.mood === 'keen' || f.mood === 'strike')); }
  /** 平板切回标签页时常常原样恢复旧页面，新版上线了他也看不见。停在开始页、或离开了一分钟以上刚回来时问一声版本号，变了就重开 */
  private async fresh() {
    const at = performance.now(), long = Date.now() - this.away > 6e4; if (this.manual) return;
    try { const r = await fetch('./v.txt', { cache: 'no-store', signal: AbortSignal.timeout(4000) }), v = r.ok ? (await r.text()).trim() : ''; if (!/^\d{4}-\d{4}/.test(v) || v === __V__ || sessionStorage.getItem('sea.v') === v || (this.live && !(this.away && long && performance.now() - at < 4000 && this.idle()))) return; sessionStorage.setItem('sea.v', v); this.keep(); location.reload(); } catch { /* 问不到就算了 */ }
  }
  private kept = '';
  private keep() { if (this.ready && !this.manual) this.write({ tally: this.sea.s.tally, baits: this.sea.s.baits }); }
  /** 没变就不写：存档是同步写盘，写着写着会顿 */
  private write(v: Saved) { const t = JSON.stringify(v); if (t === this.kept) return; this.kept = t; Save.write(v); }
  get down() { return this.lost; }
  /** 显卡被系统收走了：存下收获，重开这一页 */
  private drop() {
    if (this.lost) return; this.lost = true; this.keep(); const o = Lost.read(), n = Date.now() - o.at < 3e5 ? o.n + 1 : 1, over = n > 3; Lost.write({ n, at: Date.now() }); const say = over ? '画面老是断，关掉别的页面，再点一下重来' : '画面断了一下，马上回来'; let d = document.getElementById('boot'); if (d && !this.ready) { d.classList.add('bad'); d.querySelector('span')!.textContent = say; } else { d?.remove(); d = document.createElement('div'); d.id = 'boot'; d.innerHTML = `<span>${say}</span>`; $('game').append(d); } if (over) d.addEventListener('pointerdown', () => location.reload()); else setTimeout(() => location.reload(), 700);
  }
  /** 试玩：再来一条 */
  private fresh0(seed: number, m: Saved) { try { this.sea = new Sea(this.world, seed, m.tally ? { tally: m.tally } : {}); } catch { /* 存的东西坏了：收获从头记，别把整页卡死 */ m = {}; this.sea = new Sea(this.world, seed, {}); } if (m.tally) this.sea.s.baits = clamp(Math.floor(m.baits ?? 0), 0, 20); }
  /** 从头来过：收获清掉，小船又卡在水道里 */
  reset(seed = (Date.now() % 1e6) + 1) { if (!this.manual) Save.write({ tally: undefined, baits: undefined }); this.fresh0(seed, {}); this.input.front(); FACE.yaw = K; this.cam.snap(); if (this.ready) this.st.engine.cut(); this.view.reset(); this.set.reset(); this.hud.reset(); this.sound.reset(); }
  private loop = (ms: number) => { requestAnimationFrame(this.loop); const d = ms - this.last; this.last = ms; if (this.manual || this.lost || document.hidden) return; const dt = this.pace.beat(d); if (!dt) return; const t = performance.now(); this.step(clamp(dt, 0.001, 0.1)); this.pace.done(performance.now() - t); };
  /** 设置里选画质：立刻换，记下来 */
  setLook(v: Look) { this.pace.choose(v, matchMedia('(pointer: coarse)').matches); Save.write({ look: v }); this.st.engine.cut(); }
  /** 设置里那行读数 */
  look(): Stat { return this.pace.stat(); }
  /** 推进一帧，脚本也用它。inp 省略时读键鼠或机器人 */
  step(rdt: number, inp?: SeaInput) {
    this.rdt = rdt; const I = this.inp, robot = !inp && this.live && !!this.bot, real = this.input.poll(this.hud.paused || !this.live ? 0 : rdt), o = inp ?? (!this.live ? null : this.bot ? this.bot.play(this.sea.s) : real); I.x = o?.x ?? 0; I.y = o?.y ?? 0; I.reel = !!o?.reel; I.cancel = !!o?.cancel; I.bail = !!o?.bail; I.dash = !!o?.dash; I.pull = o?.pull; I.look = o?.look ?? this.input.look; FACE.yaw = K + I.look; /* 转到哪儿都写在这一处：规则换算摇杆，镜头、姿势、水花照它朝向 */
    if (robot && I.look) { const c = Math.cos(I.look), n = Math.sin(I.look), x = I.x; I.x = c * x + n * I.y; I.y = c * I.y - n * x; } /* 机器人只认原来的朝向，替它换过来 */
    const hold = this.hud.paused; /* 设置开着：海面停住，不推规则 */ if (hold && !this.shut) this.input.drop(); /* 蓄着力翻开面板：这一竿作废，合上时不会自己甩出去 */ this.shut = hold; const t0 = this.sea.s.t, dt = hold ? 1e-3 : this.sea.tick(rdt, this.inp), s = this.sea.s; if (!hold) this.spins(s.t - t0); if (!hold) for (const e of this.sea.ev) { this.view.event(e, s); this.set.event(e, s); this.hud.event(e, s); this.sound.event(e, s); if (e.k === 'soar' || e.k === 'loft') { this.cam.thrust(e.k === 'soar' ? 0.9 : 0.5); this.cam.kick(e.k === 'soar' ? 0.45 : 0.75); continue; } if (e.k === 'wrench') { this.cam.thrust(e.broke ? 1 : 0.5); this.cam.kick(e.broke ? 0.55 : 0.3); continue; } const k = e.k === 'set' ? 0.25 * e.grade : ({ ram: 0.85, flip: 0.45, catch: 0.35, land: 0.3, bump: 0.4, snap: 1, freed: 0.4, shove: 0.3, /* 大家伙进了下一段 */ stage: 0.55 } as Record<string, number>)[e.k]; if (k) this.cam.kick(k * ('v' in e ? 0.4 + 0.6 * e.v : 1)); }
    if (++this.drawn === 45) this.st.engine.cut(); this.glide(true); this.input.aiming = s.cast.phase === 'charge'; this.input.fight = !!s.hooked && s.rope.tail === 'fish'; this.input.wide = !!s.soar || (!!s.crest && s.crest.t < 1); this.input.canBail = s.rope.tail === 'bait' && s.cast.phase !== 'fly' ? 'bait' : s.hooked && !s.soar && !(s.hooked.mood === 'flip' && s.hooked.dur > 0) ? 'fish' : ''; if (!hold && !this.input.aiming) this.input.idle(); this.st.engine.render(dt); this.encore(); this.hud.lead = this.view.fishes.star; this.hud.frame(s, rdt, this.inp, this.st.engine.camera, this.st.seaAt); this.glide(false); this.hush(s, rdt, hold); if ((this.saveT += rdt) > 5) { this.saveT = 0; this.keep(); }
  }
  /** 海停住的时候，棘轮、蓄力的弦颤、水声也得停：给声音看一份「什么都没在动」的样子，只留音乐，好调音量 */
  private hush(s: SeaState, rdt: number, hold: boolean) {
    if (!hold) { this.sound.frame(s, rdt); return; } const r = s.rope, was = { rope: s.rope, tug: s.tug, cast: s.cast, boat: s.boat, hooked: s.hooked, fish: s.fish }; s.rope = { ...r, tail: r.tail === 'fish' ? 'none' : r.tail, reeling: false, tension: 0, fray: 0 }; s.tug = { ...s.tug, heat: 0, red: false, strain: 0, gain: 0, gold: false, edge: 0, drag: 0, crank: 0, slip: 0 }; s.cast = { ...s.cast, phase: 'idle', k: 0 }; s.boat = { ...s.boat, speed: 0, vx: 0, vz: 0, gas: 0, tow: 0, dash: 0, surf: 0, shoveX: 0, shoveZ: 0 }; s.hooked = null; s.fish = []; this.sound.frame(s, rdt); Object.assign(s, was);
  }
  /** 船和每条鱼此刻转得多快（弧度每秒）：规则只给朝向，这里照走过的那几格自己量。一帧里拧过半弧度的是换了一条、被撞飞，不算转弯。
   * 鱼被挑在半空时位置是照弧线摆的，规则里那份速度一格大一格小，不能拿来往前补：走得多快也自己量 */
  private turnW = new Float64Array(64); private yaw0 = new Float64Array(64); private was = new Float64Array(64 * 3); private went = new Float64Array(64 * 3);
  private spins(dt: number) { const s = this.sea.s, W = this.turnW, Y = this.yaw0; for (let i = 0; i <= s.fish.length && i < 64; i++) { const y = i ? s.fish[i - 1]!.yaw : s.boat.yaw, d = wrapPi(y - Y[i]!); if (dt > 1e-6) { W[i] = Math.abs(d) > 0.5 ? 0 : d / dt; Y[i] = y; const o = i ? s.fish[i - 1]! : s.boat, j = i * 3, A = this.was, G = this.went; G[j] = (o.x - A[j]!) / dt; G[j + 1] = (o.y - A[j + 1]!) / dt; G[j + 2] = (o.z - A[j + 2]!) / dt; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; } } }
  /** 规则按 1/120 秒一格走，屏幕的一帧却不是整格：慢动作里有几帧一格都没走到，平板的帧又长短不一。画之前照各自的速度和转速把那点零头补上，画完放回去：规则一点不受影响 */
  private glide(on: boolean) {
    const s = this.sea.s, k = this.sea.ahead, L = this.held0, B = this.back0; if (!on) { for (let i = 0; i < L.length; i++) { const o = L[i]!, j = i * 5; o.x = B[j]!; o.y = B[j + 1]!; o.z = B[j + 2]!; o.yaw = B[j + 3]!; if (o.t !== undefined) o.t = B[j + 4]!; } L.length = 0; return; } if (k < 1e-4 || this.hud.paused) return;
    this.lead(s.boat, s.boat.air, 0, k); if (s.rope.tail === 'bait') { const c = s.cast, q = s.bait, vy = q.vy; if (c.phase === 'fly') q.vy = this.climb(); this.lead(q, q.air, -1, k); q.vy = vy; } for (let i = 0; i < s.fish.length; i++) { const f = s.fish[i]!; if (f.mood !== 'gone') this.lead(f, f.mood === 'flip' || f.mood === 'leap', i + 1, k, (f.mood === 'flip' && f.dur > 0) || (!!s.ring?.lock && f === s.hooked) || (f === s.hooked && !!s.soar && s.soar.phase !== 'wait')); }
  }
  private lead(o: Glided, up: boolean, i: number, k: number, own = false) { const L = this.held0, B = this.back0, j = L.length * 5; if (j + 5 > B.length) return; L.push(o); B[j] = o.x; B[j + 1] = o.y; B[j + 2] = o.z; B[j + 3] = o.yaw; if (own && i < 64) { const G = this.went, g = i * 3; o.x += G[g]! * k; o.y += G[g + 1]! * k; o.z += G[g + 2]! * k; } else { o.x += o.vx * k; o.z += o.vz * k; if (up) o.y += o.vy * k; } if (i >= 0 && i < 64) o.yaw += this.turnW[i]! * k; if (o.t !== undefined) { B[j + 4] = o.t; if (up && !this.pinned(o)) o.t += k; } }
  /** 挑在最高点、钟停着的那一会儿（等花色亮全、它在乱甩）：别往前补，不然一前一后地抖 */
  private pinned(o: Glided) { const f = this.sea.s.hooked, i = this.sea.s.fish.indexOf(f!); return o === f && f.mood === 'flip' && f.dur > 0 && Math.abs(this.went[i * 3 + 4]!) < 1.2 && o.y > 4; }
  /** 饵在天上飞时规则直接给位置、不给竖直速度：照那道弧算出这一刻往上还是往下多快 */
  private climb() { const c = this.sea.s.cast, C = RULE.cast, T = lerp(C.fly[0], C.fly[1], clamp((c.far - C.near) / (C.far - C.near))); return (4 * (2.5 + c.far * 0.17) * (1 - 2 * c.t) - (this.sea.s.boat.y + 2.2)) / T; }
  private held0: Glided[] = []; private back0 = new Float64Array(5 * 80);
  private frame(f: FrameInfo) {
    const st = this.st, s = this.sea.s, b = s.boat, e = st.env.s, b4 = this.sound.bands(); if (b4) U.uBeat.value.set(b4[0]!, b4[1]!, b4[2]!, b4[3]!); this.shoo(b.x, b.z, f.dt); this.shoo(IN.x, IN.z, f.dt, 50); st.world(e, f, this.rdt); this.fx.begin(s, f); this.set.place(s, f); this.view.place(s, f); st.crew(f); this.fx.end(f); this.expo ||= st.engine.final.exposure; st.engine.final.exposure = this.expo * (1 - 0.34 * this.view.fishes.dusk); // 星辰亮出来那一小会儿天暗一暗
    this.input.level = s.rope.tail === 'fish'; this.cam.tilt = this.input.tilt; this.cam.apply(st.engine.camera, s, this.rdt, this.inp); st.fx.setUnit(clamp(s.hooked?.draw ?? 1.5, 0.8, 6)); st.fx.update(f); st.engine.setShadowFocus(b.x, 2, b.z, 46);
  }
  /** 把靠近的路人沿着船到他的方向往外赶，免得挡住 */
  private shoo(x: number, z: number, dt: number, most = 99) {
    const am = this.st.fx.ambient as unknown as { tFly: number; flocks: { h: number }[]; mesh: Map<string, THREE.Object3D> }; am.tFly = 9; for (const n of ['kite', 'dolphin']) { const k = am.mesh.get(n); if (k?.castShadow) { k.castShadow = false; this.st.engine.cut(); } } /* 他们的影子落在海上黑黑一条，外圈阴影又隔好久才重画、钉在原地不动，活像一条鱼 */ for (const q of am.flocks) if (q.h < 22) q.h += 16; /* 海鸥飞高些，别贴着镜头过去 */ const acts = (this.st.fx.ambient as unknown as { acts: { k: string; x: number; z: number }[] }).acts; for (const a of acts) { const r = Math.min(most, KEEP[a.k] ?? 0); if (!r) continue; const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz); if (d >= r || d < 0.01) continue; const q = d < r * 0.8 ? r : lerp(d, r, 1 - Math.exp(-4 * dt)), nx = x + (dx / d) * q, nz = z + (dz / d) * q; if (this.world.depth(nx, nz) > 1) { a.x = nx; a.z = nz; } else { a.x = x - (dx / d) * r * 1.4; a.z = z - (dz / d) * r * 1.4; } }
  }
}
const play = new Play(), boot = $('boot'), bar = boot.querySelector<HTMLElement>('i')!; void THREE;
if (Q.has('bot')) play.bot = new SeaBot({ lure: (Q.get('bot') || 'swing') as 'swing', fight: 'matador' });
Object.assign(globalThis as object, { __sea: play, __SeaBot: SeaBot });
play.start((k) => { bar.style.transform = `scaleX(${k})`; }).then((ok) => { if (!ok) return; boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); (globalThis as { __ready?: boolean }).__ready = true; if (play.bot) play.hud.begin(); }, (e: unknown) => { if (play.down) return; console.error(e); boot.classList.add('bad'); boot.querySelector('span')!.textContent = /webgl/i.test(String(e)) ? '这个浏览器开不了 WebGL2，换个新一点的试试' : '没能开起来，刷新再试一次'; });
