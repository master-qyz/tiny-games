// 手感样片：一片海、一条船、三种鱼。规则在 sim，这里只把它接到海、船、镜头、界面与声音上。
import * as THREE from 'three';
import { clamp, smooth } from '../src/core/math';
import { SHIPS } from '../src/data/ids';
import { Stage } from '../src/game/stage';
import { guess, Perf } from '../src/game/perf';
import { U } from '../src/render/shared';
import type { FrameInfo } from '../src/render/engine';
import type { QualityLevel } from '../src/core/types';
import type { RideInput, World } from './api';
import { Bot } from './bot';
import { RideCam, type CamWorld, type Subject } from './cam';
import { Hud } from './hud';
import { Input } from './input';
import { Paint } from './paint';
import { Ride } from './sim';
import { Sound } from './sound';
import { RideView } from './view';
import './hud.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, Q = new URLSearchParams(location.search), tick = () => new Promise<void>((r) => setTimeout(r));
const START = { x: 300, z: -60, yaw: 2.6 }, v3 = () => new THREE.Vector3();
/** 显卡断过之后重开一页：分数带过去，断得太勤就降画质，再断就不自己刷了 */
const Lost = { key: 'ride.lost', read(): { n: number; at: number; tally?: object } { try { return JSON.parse(sessionStorage.getItem(this.key) ?? '') as { n: number; at: number }; } catch { return { n: 0, at: 0 }; } }, write(v: object) { try { sessionStorage.setItem(this.key, JSON.stringify(v)); } catch { /* 无痕模式存不了，分数就不带了 */ } } };
class Play {
  st!: Stage; ride!: Ride; view!: RideView; cam = new RideCam(); hud!: Hud; paint!: Paint; input!: Input; sound = new Sound(); perf!: Perf; bot: Bot | null = null; live = false; /** 由脚本推帧 */ manual = Q.has('manual'); now = 0; rdt = 0; world!: World;
  private last = 0; private lost = false; private asp = 0; private sub: Subject = { boat: v3(), head: v3(), tip: v3(), bow: v3(), stern: v3(), port: v3(), star: v3(), fish: false, body: v3(), nose: v3(), tail: v3(), tight: false, aux: v3(), auxR: 0, auxK: 0 }; private inp: RideInput = { steer: 0, hold: false }; private eye!: CamWorld;
  async start(set: (k: number) => void) {
    const canvas = $<HTMLCanvasElement>('gl'), touch = matchMedia('(pointer: coarse)').matches, past = Lost.read(), q = (Q.get('q') ?? (past.n > 1 && Date.now() - past.at < 3e5 ? 'low' : null)) as QualityLevel | null; await tick(); const st = (this.st = new Stage(canvas, q && ['low', 'mid', 'high', 'ultra'].includes(q) ? q : guess(touch))); this.perf = new Perf(st.engine); this.perf.auto = !q; this.perf.aim(touch); this.perf.onLevel = () => st.warm(); set(0.1); await tick();
    this.input = new Input($('game')); this.hud = new Hud($('game'), this.input); this.paint = new Paint($<HTMLCanvasElement>('ink')); 
    let sw = 0, sh = 0, sr = 0; const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = devicePixelRatio || 1; if (w < 2 || h < 2 || (w === sw && h === sh && r === sr)) return; sw = w; sh = h; sr = r; st.engine.resize(w, h); this.paint.resize(w, h, r); if (this.asp && Math.abs(Math.log(w / h / this.asp)) > 0.3) { this.cam.snap(); st.engine.cut(); } this.asp = w / h; }; // 横竖一转，机位重新摆好再画，不从旧的慢慢挪过去
    size(); addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); new ResizeObserver(size).observe(canvas);
    await st.load('sunny', { ch2: 1, ch3: 1 }, 7, { day: 1, time: Number(Q.get('t') ?? 10) }, (k) => set(0.1 + 0.75 * k)); st.setShip(SHIPS.skiff!, { rod: 'bamboo', reel: 'wood', line: 'silk' }, {}); st.fighting = true;
    this.world = { radius: st.region.radius, depth: (x, z) => -st.land.heightAt(x, z), collide: (x, z, r) => st.land.collide(x, z, r) }; this.eye = { sea: st.seaAt, ground: (x, z) => st.land.heightAt(x, z), rock: (x, z, r) => st.land.collide(x, z, r) }; this.reset(Number(Q.get('seed') ?? (Date.now() % 1e6) + 1)); this.view = new RideView(st); this.view.warm(); st.warm(); set(0.95); await tick();
    this.hud.onSteady = (v) => { this.cam.steady = v; }; this.hud.onMute = (v) => this.sound.mute(v); this.input.onAny = () => { this.sound.unlock(); if (this.ready) this.hud.begin(); }; this.hud.onStart = () => { this.live = true; }; this.sound.mute(false);
    st.engine.addPre(-1000, (f) => this.frame(f)); st.sky.settle(); for (let i = 0; i < 3; i++) { this.step(1 / 30); await tick(); } this.ready = true; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drop(); }); if (past.tally && Date.now() - past.at < 3e5) { Object.assign(this.ride.s.tally, past.tally); Lost.write({ n: past.n, at: past.at }); }
    const back = () => { this.last = performance.now(); this.perf.rest(2); }; document.addEventListener('visibilitychange', () => { if (!document.hidden) back(); }); addEventListener('pageshow', back); requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }
  ready = false;
  /** 显卡被系统收走了：存下分数，重开这一页 */
  private drop() {
    if (this.lost) return; this.lost = true; const o = Lost.read(), n = Date.now() - o.at < 3e5 ? o.n + 1 : 1, over = n > 3; Lost.write({ n, at: Date.now(), tally: this.ride.s.tally }); const d = document.createElement('div'); d.id = 'boot'; d.innerHTML = `<span>${over ? '画面老是断，关掉别的页面，再点一下重来' : '画面断了一下，马上回来'}</span>`; $('game').append(d); if (over) d.addEventListener('pointerdown', () => location.reload()); else setTimeout(() => location.reload(), 700);
  }
  reset(seed: number) { const deep = (x: number, z: number) => this.world.depth(x, z); let p = START; for (let i = 0; i < 40 && deep(p.x, p.z) < 6; i++) p = { ...p, x: p.x * 0.96 + 6, z: p.z * 0.96 }; this.ride = new Ride(this.world, seed, p); this.cam.snap(); if (this.ready) this.st.engine.cut();
    for (const x of [this.view, this.hud, this.paint, this.sound] as unknown[]) (x as { reset?: () => void } | undefined)?.reset?.(); /* 上一局的字、线、串着的鱼都收掉 */ }
  private loop = (ms: number) => { requestAnimationFrame(this.loop); const d = ms - this.last; this.last = ms; if (this.manual || this.lost || document.hidden) return; this.step(clamp(d / 1000, 0.001, 0.1)); this.perf.frame(d); }; // 一帧顶多走十分之一秒：再慢的机器也只是变慢，不会瞬移
  /** 推进一帧，脚本也用它。inp 省略时读键鼠或机器人 */
  step(rdt: number, inp?: RideInput) {
    this.rdt = rdt; this.now += rdt; const real = this.input.poll(); { const o = inp ?? (!this.live ? null : this.bot ? this.bot.play(this.ride.s, rdt, this.now) : real); this.inp.steer = o ? o.steer * this.cam.steer() : 0; this.inp.hold = !!o?.hold; if (o && (o.hold || Math.abs(o.steer) > 0.5) && !this.bot) this.cam.hurry(); } // 镜头还绕在船前时左右是反的，先不听方向
    const dt = this.ride.tick(rdt, this.inp), s = this.ride.s; for (const e of this.ride.ev) { this.view?.event(e, s); this.hud.event(e, s); this.sound.event(e, s); this.cam.event(e, s); this.shake(e.k, s.fish?.draw ?? 1); }
    this.st.engine.render(dt); this.paint.frame({ s, cam: this.st.engine.camera, sea: this.st.seaAt, tip: this.st.tip, mouth: this.view.mouth, body: this.view.body, draw: s.fish?.draw ?? 1, rdt, steady: this.cam.steady }); this.hud.frame(s, rdt); this.sound.frame(s, this.st.env.s);
  }
  private shake(k: string, size: number) { const v = ({ ram: 0.9, over: 0.7, slam: 0.45 + size * 0.03, wave: 1, catch: 0.45, toss: 0.5, bump: 0.4, steal: 0.7, land: 0.2, boost: 0.3, whip: 0.25, win: 0.2 } as Record<string, number>)[k]; if (v) this.cam.kick(v); }
  private frame(f: FrameInfo) {
    const st = this.st, s = this.ride.s, b = s.boat, e = st.env.s, b4 = this.sound.a.bands?.(); if (b4) U.uBeat.value.set(b4[0], b4[1], b4[2], b4[3]); st.world(e, f, this.rdt); this.view.place(s, f); st.crew(f); st.boat.head(this.sub.head); this.subject();
    this.cam.apply(st.engine.camera, s, this.sub, this.eye, this.rdt); st.fx.setUnit(clamp(s.fish?.draw ?? 1.5, 0.8, 6)); st.fx.update(f); const c = st.engine.camera, d = V.set(0, 0, -1).applyQuaternion(c.quaternion); const far = Math.max(0, c.position.distanceTo(this.sub.boat) - 8); st.engine.setShadowFocus(b.x + d.x * (10 - far * 0.5), 2, b.z + d.z * (10 - far * 0.5), 34 + far);
  }
  /** 告诉镜头：船、人、竿、鱼在哪儿，还有哪个次要的点也想照顾到 */
  private subject() {
    const s = this.ride.s, p = this.sub, st = this.st, b = s.boat, f = s.fish, v = this.view, m = st.boat.marks, a = s.air, c = s.cast; p.boat.set(b.x, st.pose.y - b.hop, b.z); p.bow.copy(m.bow); p.stern.copy(m.stern); p.port.copy(m.portMid); p.star.copy(m.starMid); p.tip.copy(st.tip); p.tight = s.line.mode === 'tight'; p.fish = !!f; if (f) { p.body.copy(v.body); p.nose.copy(v.nose); p.tail.copy(v.tail); } p.auxR = p.auxK = 0;
    if (s.phase === 'air' && a?.steal?.go) { const q = a.steal; p.aux.set(q.x, st.seaAt(q.x, q.z) + q.y, q.z); p.auxR = q.draw / 2; p.auxK = 1; } else if (s.phase === 'air' && a && !a.over) { p.aux.set(a.lx, st.seaAt(a.lx, a.lz), a.lz); p.auxK = smooth(0.25, 0.55, a.t / a.dur); }
    else if (s.phase === 'cast') { p.aux.set(c.x, 0.5, c.z); p.auxK = 1; } else if (s.phase === 'cruise' && c.lock >= 0) { const q = s.shades[c.lock]!; p.aux.set(q.x, st.seaAt(q.x, q.z) + 0.8, q.z); p.auxK = 1; }
  }
}
const V = new THREE.Vector3(), play = new Play(), boot = $('boot'), bar = boot.querySelector<HTMLElement>('i')!;
if (Q.has('bot')) { play.bot = new Bot({ react: 0.25, slip: 0.08 }); }
Object.assign(globalThis as object, { __ride: play, __Bot: Bot });
play.start((k) => { bar.style.transform = `scaleX(${k})`; }).then(() => { boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); (globalThis as { __ready?: boolean }).__ready = true; if (play.bot) play.hud.begin(); }, (e: unknown) => { console.error(e); boot.classList.add('bad'); boot.querySelector('span')!.textContent = /webgl/i.test(String(e)) ? '这个浏览器开不了 WebGL2，换个新一点的试试' : '没能开起来，刷新再试一次'; });
