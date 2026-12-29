// 手感样片：一片海、一条船、三种鱼。规则在 sim，这里只把它接到海、船、镜头、界面与声音上。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../src/core/math';
import { SHIPS } from '../src/data/ids';
import { Stage } from '../src/game/stage';
import { guess, Perf } from '../src/game/perf';
import { U } from '../src/render/shared';
import type { FrameInfo } from '../src/render/engine';
import type { QualityLevel } from '../src/core/types';
import type { RideInput, World } from './api';
import type { LandView } from '../src/render/land/index';
import { Bot } from './bot';
import { Coach } from './coach';
import { cue, cue0 } from './cue';
import { RideCam, type CamWorld, type Subject } from './cam';
import { Hud } from './hud';
import { Input } from './input';
import { Paint } from './paint';
import { Ride } from './sim';
import { Sound } from './sound';
import { RideView } from './view';
import './hud.css';
declare const __V__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, Q = new URLSearchParams(location.search), tick = () => new Promise<void>((r) => setTimeout(r));
const START = { x: 300, z: -60, yaw: 2.6 }, v3 = () => new THREE.Vector3();
/** 显卡断过之后重开一页：分数带过去，断得太勤就降画质，再断就不自己刷了。嵌在别人的框里、或无痕模式时 sessionStorage 会抛错，改记在 window.name 里，它重开一页也还在 */
const Lost = {
  key: 'ride.lost',
  read(): { n: number; at: number; tally?: object } { const f = (t: string | null) => { try { const o = JSON.parse(t ?? '') as { n?: number; at?: number } | null; return o && typeof o.n === 'number' && typeof o.at === 'number' ? (o as { n: number; at: number }) : null; } catch { return null; } }; let t: string | null = null; try { t = sessionStorage.getItem(this.key); } catch { /* 读不了就看 window.name */ } return f(t) ?? f(window.name.startsWith(this.key) ? window.name.slice(this.key.length) : '') ?? { n: 0, at: 0 }; },
  write(v: object) { const t = JSON.stringify(v); try { sessionStorage.setItem(this.key, t); } catch { window.name = this.key + t; } },
};
/** 稳镜头与静音记在本机：显卡断了重开一页、下回再来，都照旧。没选过稳镜头的，跟着系统的「减少动态效果」 */
const Prefs = { key: 'ride.set', read(): { steady: boolean; mute: boolean } { let o: { steady?: boolean; mute?: boolean } = {}; try { o = JSON.parse(localStorage.getItem(this.key) ?? '{}') as typeof o; } catch { /* 无痕模式读不了，就当头一回来 */ } return { steady: o?.steady ?? matchMedia('(prefers-reduced-motion: reduce)').matches, mute: !!o?.mute }; }, write(v: { steady?: boolean; mute?: boolean }) { try { localStorage.setItem(this.key, JSON.stringify({ ...JSON.parse(localStorage.getItem(this.key) ?? '{}') as object, ...v })); } catch { /* 存不了就只管这一回 */ } } };

/** 港口伸到水面上的那一片（木台、栈桥、舞台、系着的小船）圈成一个圆。规则只认水深与圆柱，不圈出来，船就会钻到台面底下去 */
interface Port { x: number; z: number; r: number }
/** 离这个圆再留几米才算浅水的边：镜头跟在船后六到九米，船贴着边走时它也不会退到台子里 */ const BERTH = 8;
/** 从港口模型量出来的，不写死：离水三掌以上、底下有水的顶点，求能罩住它们的最小的圆 */
function ports(land: LandView): Port[] {
  const out: Port[] = [], v = new THREE.Vector3(); land.group.updateMatrixWorld(true);
  for (const h of land.group.children) {
    if (h.name !== 'harbor' || !h.visible) continue; const seen = new Set<string>(), pts: [number, number][] = [];
    h.traverse((o) => { const p = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.getAttribute('position') : null; if (!p || (o as THREE.InstancedMesh).isInstancedMesh) return; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y < 0.3) continue; const k = `${Math.round(v.x)},${Math.round(v.z)}`; if (seen.has(k)) continue; seen.add(k); if (land.heightAt(v.x, v.z) < -0.3) pts.push([v.x, v.z]); } });
    if (!pts.length) continue; let x = 0, z = 0, r = 0; for (const q of pts) { x += q[0] / pts.length; z += q[1] / pts.length; }
    for (let i = 1; i < 240; i++) { let far = pts[0]!; r = 0; for (const q of pts) { const d = Math.hypot(q[0] - x, q[1] - z); if (d > r) { r = d; far = q; } } x += (far[0] - x) / (i + 1); z += (far[1] - z) / (i + 1); } // 每步朝最远的那个点挪一点，步子越来越小，收敛到最小的圆
    out.push({ x, z, r });
  }
  return out;
}
/** 海上的路人至少离船这么远。他们自己会转弯，可船快，躲不开；风筝比主角还大，最不能靠近 */
const KEEP: Record<string, number> = { kite: 78, party: 60, sail: 50, dolphin: 20 };

class Play {
  st!: Stage; ride!: Ride; view!: RideView; cam = new RideCam(); hud!: Hud; paint!: Paint; input!: Input; sound = new Sound(); perf!: Perf; bot: Bot | null = null; live = false; /** 由脚本推帧 */ manual = Q.has('manual'); now = 0; rdt = 0; world!: World;
  private job = cue0(); private last = 0; private lost = false; private asp = 0; private sub: Subject = { boat: v3(), head: v3(), tip: v3(), bow: v3(), stern: v3(), port: v3(), star: v3(), fish: false, body: v3(), nose: v3(), tail: v3(), tight: false, aux: v3(), auxR: 0, auxK: 0, ring: 0, extra: [], extraN: 0 }; private inp: RideInput = { steer: 0, hold: false }; private eye!: CamWorld;
  /** 返回假：载入途中显卡就断了，已经在重开，别再往下走 */
  async start(set: (k: number) => void): Promise<boolean> {
    const canvas = $<HTMLCanvasElement>('gl'); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drop(); }); // 载入时最吃内存，手机多半就断在这会儿，所以一拿到画布就盯着
    const touch = matchMedia('(pointer: coarse)').matches, past = Lost.read(), q = (Q.get('q') ?? (past.n > 1 && Date.now() - past.at < 3e5 ? 'low' : null)) as QualityLevel | null; await tick(); const st = (this.st = new Stage(canvas, q && ['low', 'mid', 'high', 'ultra'].includes(q) ? q : guess(touch))); this.perf = new Perf(st.engine); this.perf.auto = !q; this.perf.aim(touch); this.perf.onLevel = () => st.warm(); this.perf.quiet = () => (this.idle() ? 2 : 0); set(0.1); await tick(); if (this.lost) return false;
    this.input = new Input($('game')); this.hud = new Hud($('game'), this.input); if (!Q.has('bot') || Q.has('coach')) this.hud.coach = new Coach(); this.paint = new Paint($<HTMLCanvasElement>('ink')); 
    let sw = 0, sh = 0, sr = 0; const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = devicePixelRatio || 1; if (w < 2 || h < 2 || (w === sw && h === sh && r === sr)) return; sw = w; sh = h; sr = r; st.engine.resize(w, h); this.paint.resize(w, h, r); if (this.asp && Math.abs(Math.log(w / h / this.asp)) > 0.3) { this.cam.snap(); st.engine.cut(); } this.asp = w / h; }; // 横竖一转，机位重新摆好再画，不从旧的慢慢挪过去
    size(); addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); new ResizeObserver(size).observe(canvas);
    await st.load('sunny', { ch2: 1, ch3: 1 }, 7, { day: 1, time: Number(Q.get('t') ?? 10) }, (k) => set(0.1 + 0.75 * k)); st.setShip(SHIPS.skiff!, { rod: 'bamboo', reel: 'wood', line: 'silk' }, {}); st.fighting = true; if (this.lost) return false;
    // 港口那两块当成浅水：鱼、船、落点、鱼影就都自己绕开。镜头那边把它当成高出水面的台子，避障与抬高都认得
    const ps = (this.ports = ports(st.land)), dock = (x: number, z: number) => { let d = 1e9; for (const p of ps) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r); return d; };
    this.world = { radius: st.region.radius, depth: (x, z) => Math.min(-st.land.heightAt(x, z), (dock(x, z) - BERTH) * 0.5), collide: (x, z, r) => st.land.collide(x, z, r) };
    this.eye = { sea: st.seaAt, ground: (x, z) => Math.max(st.land.heightAt(x, z), 5 - Math.max(0, dock(x, z))), rock: (x, z, r) => (dock(x, z) < r ? { x: 0, z: 0 } : st.land.collide(x, z, r)) }; this.reset(Number(Q.get('seed') ?? (Date.now() % 1e6) + 1)); this.view = new RideView(st); this.view.warm(); st.warm(); set(0.95); await tick(); if (this.lost) return false;
    const pref = Prefs.read(); this.cam.steady = pref.steady; this.sound.mute(pref.mute); this.knobs(pref); /* 先摆好开关再接线，跟着系统来的那一下就不会被当成玩家自己选的记下来 */ this.hud.onSteady = (v) => { this.cam.steady = v; Prefs.write({ steady: v }); }; this.hud.onMute = (v) => { this.sound.mute(v); Prefs.write({ mute: v }); }; this.input.onAny = () => { this.sound.unlock(); if (this.ready) this.hud.begin(); }; this.hud.onStart = () => { this.live = true; };
    st.engine.addPre(-1000, (f) => this.frame(f)); st.sky.settle(); for (let i = 0; i < 3; i++) { this.step(1 / 30); await tick(); if (this.lost) return false; } this.ready = true; if (past.tally && Date.now() - past.at < 3e5) { Object.assign(this.ride.s.tally, past.tally); Lost.write({ n: past.n, at: past.at }); }
    const back = () => { this.last = performance.now(); this.perf.rest(2); void this.fresh(); }; void this.fresh(); document.addEventListener('visibilitychange', () => { if (document.hidden) this.away = Date.now(); else back(); }); addEventListener('pageshow', back); requestAnimationFrame((t) => { this.last = t; this.loop(t); }); return true;
  }
  ready = false; /** 港口那几块，量具也看 */ ports: Port[] = [];
  /** 换画质要重编着色器，会卡一下：没开始，或者巡航着、手没按着、眼前没有鱼，才换 */
  private idle() { const s = this.ride?.s, b = s?.boat; return !this.live || !s || (s.phase === 'cruise' && s.pt > 0.6 && !this.inp.hold && s.cast.lock < 0 && !s.shades.some((q) => Math.hypot(q.x - b!.x, q.z - b!.z) < 34)); }
  /** 平板切回标签页时常常原样恢复旧页面，新版上线了他也看不见。停在开始页、或离开了一分钟以上刚回来时问一声版本号，变了就重开，分数带过去；玩着的时候绝不动它。每一版只重开一次 */
  private away = 0;
  private async fresh() {
    const at = performance.now(), long = Date.now() - this.away > 6e4; if (this.manual) return;
    try { const r = await fetch('./v.txt', { cache: 'no-store', signal: AbortSignal.timeout(4000) }), v = r.ok ? (await r.text()).trim() : ''; if (!/^\d{4}-\d{4}$/.test(v) || v === __V__ || sessionStorage.getItem('ride.v') === v || (this.live && !(this.away && long && performance.now() - at < 4000 && this.idle()))) return; sessionStorage.setItem('ride.v', v); Lost.write({ n: 0, at: Date.now(), tally: this.ride.s.tally }); location.reload(); } catch { /* 问不到就算了 */ }
  }
  /** 菜单里两个开关的样子跟上记下来的设置。开关只有点得动这一个口子，就替人点一下 */
  private knobs(v: { steady: boolean; mute: boolean }) { for (const e of this.hud.root.querySelectorAll<HTMLElement>('[role=switch]')) { const on = /稳镜头/.test(e.textContent ?? '') ? v.steady : /静音/.test(e.textContent ?? '') ? v.mute : null; if (on !== null && (e.getAttribute('aria-checked') === 'true') !== on) e.click(); } }
  get down() { return this.lost; }
  /** 显卡被系统收走了：存下分数，重开这一页 */
  private drop() {
    if (this.lost) return; this.lost = true; const o = Lost.read(), n = Date.now() - o.at < 3e5 ? o.n + 1 : 1, over = n > 3; Lost.write({ n, at: Date.now(), tally: this.ready ? this.ride.s.tally : o.tally }); const say = over ? '画面老是断，关掉别的页面，再点一下重来' : '画面断了一下，马上回来'; let d = document.getElementById('boot'); if (d && !this.ready) { d.classList.add('bad'); d.querySelector('span')!.textContent = say; } /* 还在载入：遮罩原样留着，只换那句话 */ else { d?.remove(); d = document.createElement('div'); d.id = 'boot'; d.innerHTML = `<span>${say}</span>`; $('game').append(d); } if (over) d.addEventListener('pointerdown', () => location.reload()); else setTimeout(() => location.reload(), 700);
  }
  reset(seed: number) { const deep = (x: number, z: number) => this.world.depth(x, z); let p = START; for (let i = 0; i < 40 && deep(p.x, p.z) < 6; i++) p = { ...p, x: p.x * 0.96 + 6, z: p.z * 0.96 }; this.ride = new Ride(this.world, seed, p); this.cam.snap(); if (this.ready) this.st.engine.cut();
    for (const x of [this.view, this.hud, this.paint, this.sound] as unknown[]) (x as { reset?: () => void } | undefined)?.reset?.(); /* 上一局的字、线、串着的鱼都收掉 */ }
  private loop = (ms: number) => { requestAnimationFrame(this.loop); const d = ms - this.last; this.last = ms; if (this.manual || this.lost || document.hidden) return; this.step(clamp(d / 1000, 0.001, 0.1)); this.perf.frame(d); }; // 一帧顶多走十分之一秒：再慢的机器也只是变慢，不会瞬移
  /** 推进一帧，脚本也用它。inp 省略时读键鼠或机器人 */
  step(rdt: number, inp?: RideInput) {
    this.rdt = rdt; this.now += rdt; const real = this.input.poll(); { const o = inp ?? (!this.live ? null : this.bot ? this.bot.play(this.ride.s, rdt, this.now) : real); this.inp.steer = o ? o.steer : 0; this.inp.hold = !!o?.hold; this.inp.cancel = !!o?.cancel; if (o && o !== real) { real.steer = o.steer; real.hold = o.hold; } /* 机器人与脚本按的键也写回输入：键帽、「按住」那几样照着亮，截图才和真人看到的一样 */ if (o && (o.hold || Math.abs(o.steer) > 0.5) && !this.bot) this.cam.hurry(); }
    const dt = this.ride.tick(rdt * (this.live && this.hud.coach ? this.hud.coach.tick(this.ride.s, cue(this.ride.s, this.inp, this.job), rdt) : 1), this.inp), s = this.ride.s; for (const e of this.ride.ev) { this.view?.event(e, s); this.hud.event(e, s); this.sound.event(e, s); this.cam.event(e, s); this.shake(e.k, s.fish?.draw ?? 1); }
    this.st.engine.render(dt); this.paint.frame({ s, cam: this.st.engine.camera, sea: this.st.seaAt, tip: this.st.tip, mouth: this.view.mouth, body: this.view.body, draw: s.fish?.draw ?? 1, rdt, steady: this.cam.steady, head: this.sub.head, pose: this.st.pose }); this.hud.frame(s, rdt); this.sound.frame(s, this.st.env.s);
  }
  private shake(k: string, size: number) { const v = ({ ram: 0.9, over: 0.7, slam: 0.45 + size * 0.03, wave: 1, catch: 0.45, toss: 0.5, bump: 0.4, steal: 0.7, land: 0.2, boost: 0.3, whip: 0.25, win: 0.2 } as Record<string, number>)[k]; if (v) this.cam.kick(v); }
  private frame(f: FrameInfo) {
    const st = this.st, s = this.ride.s, b = s.boat, e = st.env.s, b4 = this.sound.a.bands?.(); if (b4) U.uBeat.value.set(b4[0], b4[1], b4[2], b4[3]); this.shoo(b.x, b.z, f.dt); st.world(e, f, this.rdt); this.view.place(s, f); st.crew(f); st.boat.head(this.sub.head); this.subject();
    this.cam.touch = this.input.kind === 'touch'; this.cam.apply(st.engine.camera, s, this.sub, this.eye, this.rdt); st.fx.setUnit(clamp(s.fish?.draw ?? 1.5, 0.8, 6)); st.fx.update(f); const c = st.engine.camera, d = V.set(0, 0, -1).applyQuaternion(c.quaternion); const far = Math.max(0, c.position.distanceTo(this.sub.boat) - 8); st.engine.setShadowFocus(b.x + d.x * (10 - far * 0.5), 2, b.z + d.z * (10 - far * 0.5), 34 + far);
  }
  /** 把靠近的路人沿着船到他的方向往外赶。前头是岸就挪到船的另一边去 */
  private shoo(x: number, z: number, dt: number) {
    (this.st.fx.ambient as unknown as { tFly: number }).tFly = 9; /* 成群的飞鱼红翅膀直挺挺的，像玩具飞机，又正好从要盯的鱼跟前过：这儿不放 */ const acts = (this.st.fx.ambient as unknown as { acts: { k: string; x: number; z: number }[] }).acts; for (const a of acts) { const r = KEEP[a.k]; if (!r) continue; const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz); if (d >= r || d < 0.01) continue; const q = d < r * 0.8 ? r : lerp(d, r, 1 - Math.exp(-4 * dt)), nx = x + (dx / d) * q, nz = z + (dz / d) * q; if (this.world.depth(nx, nz) > 1) { a.x = nx; a.z = nz; } else { a.x = x - (dx / d) * r * 1.4; a.z = z - (dz / d) * r * 1.4; } }
  }
  /** 告诉镜头：船、人、竿、鱼在哪儿，还有哪个次要的点也想照顾到 */
  private subject() {
    const s = this.ride.s, p = this.sub, st = this.st, b = s.boat, f = s.fish, v = this.view, m = st.boat.marks, a = s.air, c = s.cast; p.boat.set(b.x, st.pose.y - b.hop, b.z); p.bow.copy(m.bow); p.stern.copy(m.stern); p.port.copy(m.portMid); p.star.copy(m.starMid); p.tip.copy(st.tip); p.tight = s.line.mode === 'tight'; p.fish = !!f; if (f) { p.body.copy(v.body); p.nose.copy(v.nose); p.tail.copy(v.tail); } p.extra = v.extra; p.extraN = f ? v.extraN : 0; p.auxR = p.auxK = p.ring = 0;
    if (s.phase === 'air' && a?.steal?.go) { const q = a.steal; p.aux.set(q.x, st.seaAt(q.x, q.z) + q.y, q.z); p.auxR = q.draw / 2; p.auxK = 1; } else if (s.phase === 'caught' && a?.steal?.go) { const q = a.steal; p.aux.set(q.x, st.seaAt(q.x, q.z) + q.y, q.z); p.auxR = q.draw / 2; p.auxK = smooth(0, 0.3, s.pt) * smooth(-1.5, 0.5, q.y); /* 虎口夺食：扑了个空的大家伙也拍进来，它扎回水里就不管了 */ } else if (s.phase === 'air' && a && !a.over) { p.aux.set(a.lx, st.seaAt(a.lx, a.lz), a.lz); p.auxK = smooth(0.25, 0.55, a.t / a.dur); p.ring = a.r; }
    else if (s.phase === 'cast') { p.aux.set(c.x, 0.5, c.z); p.auxK = 1; } else if (s.phase === 'cruise' && c.lock >= 0) { const q = s.shades[c.lock]!; p.aux.set(q.x, st.seaAt(q.x, q.z) + 0.8, q.z); p.auxK = 1; }
  }
}
const V = new THREE.Vector3(), play = new Play(), boot = $('boot'), bar = boot.querySelector<HTMLElement>('i')!;
if (Q.has('bot')) { play.bot = new Bot({ react: 0.25, slip: 0.08 }); }
Object.assign(globalThis as object, { __ride: play, __Bot: Bot });
play.start((k) => { bar.style.transform = `scaleX(${k})`; }).then((ok) => { if (!ok) return; boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); (globalThis as { __ready?: boolean }).__ready = true; if (play.bot) play.hud.begin(); }, (e: unknown) => { if (play.down) return; /* 显卡断了，后面的报错都是它带出来的，那边已经在重开 */ console.error(e); boot.classList.add('bad'); boot.querySelector('span')!.textContent = /webgl/i.test(String(e)) ? '这个浏览器开不了 WebGL2，换个新一点的试试' : '没能开起来，刷新再试一次'; });
