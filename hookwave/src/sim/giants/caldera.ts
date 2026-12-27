// Caldera：一座打鼾的火山。它憋了十二年的气，不敢吐，怕烫着山脚下的镇子。
// 一段「憋着」：跟着它的呼吸收放，海随之退开又涌回；憋得太满就从鳃缝里烫你一下。
// 二段「漏一小口」：三处喷口轮着来，海面先鼓、再喷，熔岩弹落下时顺着空当把船带出去。
// 三段「吐吧」：头抬起来，嘴里是一整座熔炉；收尾放手，吐出来的是暖风。
import { t as tr } from '../../i18n';
import { clamp, wrapPi } from '../../core/math';
import { bodyPoint, Course, ease, fwd, giantFight, headingTo, right, type Deal, type Gate, type Giant, type P3 } from './kit';

/** 解剖（局部米制，头朝 -z，y=0 为海面） */
export const RONGJI = {
  len: 1550, half: 118,
  /** 脊上的火口：主峰在中间 */
  craters: [{ x: 6, y: 214, z: 40, r: 34 }, { x: -10, y: 142, z: -190, r: 20 }, { x: 8, y: 150, z: 290, r: 22 }],
  /** 左侧水线上的喷口（二段的三处钓位） */
  vents: [{ x: -112, z: -130 }, { x: -124, z: 50 }, { x: -114, z: 230 }],
  /** 左鳃缝：五道，憋气时由里往外透红 */
  gills: { x: -86, z0: -470, dz: 21, n: 5, h: 62 },
  eye: { x: -62, y: 34, z: -556, r: 7 }, /** 颌关节与吻尖 */ jaw: { y: 14, z: -540 }, snout: -775,
} as const;
const P: P3 = { x: 0, y: 0, z: 0 }, Q: P3 = { x: 0, y: 0, z: 0 };
const local = (g: Giant, x: number, y: number, z: number, o = P) => bodyPoint(g.d, x, y, z, o);
const LANE = 11;
const paths = new WeakMap<Giant, Course>();
const p1: Deal[] = [{ id: 'gulp', w: 2.6, p: { cycles: 3, inT: 1.4, outT: 1.4, dur: 8.4 } }, { id: 'burnline', w: 1.2, cd: 12 }, { id: 'dive', w: 0.7, cd: 14 }, { id: 'pulse', w: 0.7, p: { n: 4, bpm: 66 }, cd: 14 }];
const p2: Deal[] = [{ id: 'burnline', w: 1.4 }, { id: 'sweep', w: 1, cd: 14 }, { id: 'deadweight', w: 0.9 }, { id: 'gulp', w: 0.9, p: { cycles: 2, inT: 1.2, outT: 1.2, dur: 4.8 } }];
const p3: Deal[] = [{ id: 'gulp', w: 2.2, p: { cycles: 4, inT: 1.05, outT: 1.05, dur: 8.4 }, then: ['burnline'] }, { id: 'wavewall', w: 1, cd: 16 }, { id: 'sweep', w: 0.9, p: { flip: 1, dur: 2.4 }, cd: 12 }, { id: 'headshake', w: 0.9 }, { id: 'burnline', w: 0.8 }];

/** 呼吸：吸气时海退，吐气时海涌回来；没出招时自己慢慢起伏 */
function breathe(g: Giant, dt: number, k = 1) { const d = g.d, m = g.move, on = m && m.tech === 'breath' && m.phase === 'act'; let to: number; if (on) { to = m.exhale ? -0.85 : 1; if (on && d.ex !== (m.exhale ? 1 : 0)) { d.ex = m.exhale ? 1 : 0; g.emit(m.exhale ? 'exhale' : 'inhale', d.press); } } else to = m && m.tech === 'breath' && m.phase === 'tell' ? -0.4 : 0.35 * Math.sin(g.t * 0.5) * k; d.breath = d.breath! + (to - d.breath!) * (1 - Math.exp(-(on ? 2.2 : 1) * dt)); }
/** 一次小喷发：海先鼓起来，再喷，再落石；带出一条活路 */
function erupt(g: Giant, vent: number) {
  const d = g.d; d.vent = vent; d.warn = 1; d.warnT = 2.6; g.emit('eruption_warn', vent); g.say(tr('Sea bulging. Steer!'), 3); g.cool = 9; const dir = g.rng.chance(0.5) ? 0 : Math.PI, ax = wrapPi(d.byaw! + dir); d.ax = ax;
  g.after(2.6, () => {
    d.warn = 0; d.erupt = 1; g.emit('eruption', vent); g.rock(2.5); g.s.obstacles.length = 0; const b = g.boat, gates: Gate[] = []; let yaw = ax, x = b.x, z = b.z; // 沿着侧腹跑，左右摆着躲
    for (let i = 0; i < 4; i++) { const off = (i % 2 ? 1 : -1) * g.rng.range(0.28, 0.46) * (dir ? -1 : 1) + (i ? 0 : 0.12 * (dir ? -1 : 1)); yaw = wrapPi(ax + off); const [fx, fz] = fwd(yaw), [rx, rz] = right(yaw); x += fx * (i ? 17 : 20); z += fz * (i ? 17 : 20); gates.push({ x, z, yaw, r: LANE }); for (const s of [-1, 1]) { const w = LANE + g.rng.range(4, 7); g.s.obstacles.push({ x: x + rx * s * w, z: z + rz * s * w, r: g.rng.range(2.6, 4.2), kind: 'lava' }); } }
    paths.set(g, new Course(gates)); g.play({ id: 'tow', p: { tell: 1.5, dur: 8.8, speed: 12, dense: 0, turnEvery: 1e6, align: 0.38 } }); g.emit('bomb', gates.length * 2);
  });
}
function lane(g: Giant): boolean { const c = paths.get(g); if (!c || !g.helm) return false; g.guide(c.aim(g.boat.x, g.boat.z)); c.step(g, (ok) => { g.emit('gate', ok ? 1 : 0); if (ok) g.chip(0.02, 'gate'); else { g.S.hurt(5, 'crash', ['lava']); g.sim.ctx.lineFx('heat', 0.35); g.rock(2); } }); return true; }

export const caldera = () => giantFight({
  id: 'caldera', stam: 1.22, slack: 5, hurt: 0.54,
  init(g) { const f = g.s.fish, b = g.boat, dir = headingTo(b.x, b.z, f.x, f.z), d = g.d; d.byaw = wrapPi(dir + Math.PI / 2); d.bx = b.x; d.bz = b.z; Object.assign(d, { press: 0.4, breath: 0, vent: 0, warn: 0, erupt: 0, jaw: 0, head: 0, hot: 0, ash: 0, leak: 0, wind: 0 }); seat(g, RONGJI.gills.x - 46, RONGJI.gills.z0 + 42); },
  phases: [
    { // ── 憋着 ──
      share: 0.27, force: 0.84, gap: [1.6, 2.5], parts: [{ id: 'gill1' }, { id: 'gill2' }],
      enter(g) { g.say(tr('In: Give. Out: Reel.'), 6); g.after(1.4, () => g.emit('inhale', g.d.press)); },
      step(g, dt) {
        const d = g.d, G = RONGJI.gills; breathe(g, dt); d.press = clamp(d.press! + 0.012 * dt); d.leak = Math.max(0, d.leak! - dt / 9); const z = G.z0 + G.dz * (g.pi ? 3.6 : 0.4); local(g, G.x - 6, 0, z); g.hook(P.x, 1.5 + 3 * d.breath!, P.z, dt, 1.6);
        local(g, G.x - 42 + 9 * d.breath!, 0, z + 6, Q); g.station(Q.x, Q.z, dt, 7, headingTo(g.boat.x, g.boat.z, P.x, P.z)); g.vul = 0.72 + 0.8 * Math.min(1, d.leak! * 2); // 刚漏过气，鳃是张开的
        if (d.press >= 1 && !g.move && g.busy <= 0) { d.press = 0.55; g.emit('burp'); g.play({ id: 'burnline', p: { tell: 1.2 } }); } g.deal(dt, p1);
      },
      judged(g, e) { const d = g.d; if (e.tech === 'breath') { d.press = clamp(d.press! + (e.grade === 'miss' ? 0.3 : e.grade === 'good' ? -0.18 : -0.34)); if (e.grade !== 'miss') { d.leak = e.grade === 'perfect' ? 1 : 0.7; g.emit('leak', d.press); g.say(tr('Leaking! Reel!'), 2.5); } } else if (e.grade === 'miss') d.press = clamp(d.press! + 0.12); },
      broke(g) { g.busy = 5; g.d.leak = 1; g.emit('burp'); g.rock(2); },
    },
    { // ── 漏一小口 ──
      share: 0.36, gap: [1.4, 2.2], parts: [{ id: 'vent1', r: 10 }, { id: 'vent2', r: 12 }, { id: 'vent3', r: 10 }],
      enter(g) { const d = g.d, v = RONGJI.vents[0]!; seat(g, v.x - 40, v.z + 10); d.press = 0.7; d.jaw = 0; d.next = 9; d.hot = 0.6; g.busy = 6; g.after(0.8, () => { d.erupt = 1; g.emit('eruption', 9); g.rock(3); }); g.say(tr('Watch for bulges!'), 6); },
      step(g, dt) {
        const d = g.d, v = RONGJI.vents[g.pi]!; breathe(g, dt, 0.6); if (d.warn! > 0) d.warn = Math.max(0.01, d.warn! - dt / 9); d.erupt = Math.max(0, d.erupt! - dt / 7); d.hot = clamp(d.hot! + dt * 0.02, 0, 1);
        const run = lane(g); if (run) { const c = paths.get(g)!, yaw = c.done ? g.boat.yaw : c.aim(g.boat.x, g.boat.z), [fx, fz] = fwd(yaw); g.hook(g.boat.x + fx * 24, 0.6, g.boat.z + fz * 24, dt, 2.4); }
        else { const flee = d.warn! > 0 || g.move?.tech === 'steer'; local(g, v.x - 3, 0, v.z); g.hook(P.x, 2 + 1.5 * d.breath!, P.z, dt, 1.4); local(g, v.x - 38, 0, v.z + 8, Q); if (flee) { Q.x = g.boat.x; Q.z = g.boat.z; } g.station(Q.x, Q.z, dt, 10, flee ? d.ax! : headingTo(g.boat.x, g.boat.z, P.x, P.z)); } // 要喷了：先把船头掉过去，顺着侧腹准备跑
        g.vul = d.erupt! > 0.15 ? 1.35 : 0.9; if ((d.next = d.next! - dt) <= 0 && !g.move && g.busy <= 0 && g.s.phase === 'fight') { d.next = 26; erupt(g, g.pi); } g.deal(dt, p2);
      },
      judged(g, e) { if (e.tech === 'steer') { g.s.obstacles.length = 0; paths.delete(g); if (e.grade !== 'miss') g.say(tr('Dodged it!'), 2); } else if (e.grade === 'miss') g.d.next = Math.min(g.d.next!, 8); },
      broke(g, i) { g.busy = 6; g.s.obstacles.length = 0; paths.delete(g); g.d.warn = 0; g.d.next = 10; g.d.erupt = 1; g.emit('eruption', i); g.rock(2.5); },
    },
    { // ── 吐吧 ──
      share: 0.35, force: 0.87, hurt: 0.885, gap: [1.2, 2], parts: [{ id: 'jaw', r: 16 }, { id: 'heart', hp: 0.85, r: 12 }],
      enter(g) { const d = g.d; d.press = 1; d.jaw = 0; d.head = 0; d.warn = 0; d.hot = 1; g.s.obstacles.length = 0; seat(g, -26, RONGJI.snout - 34, true); g.busy = 7.5; g.after(0.6, () => g.emit('surface')); g.after(2.6, () => { g.emit('roar'); g.rock(4); }); g.after(3.4, () => { d.erupt = 1; g.emit('eruption', 9); }); g.say(tr('Head up. Mouth glowing!'), 7); },
      step(g, dt) {
        const d = g.d; breathe(g, dt, 1); d.head = clamp(d.head! + dt / 6); d.erupt = Math.max(g.pi ? 0.35 : 0.15, d.erupt! - dt / 10); d.press = clamp(d.press! + 0.01 * dt, 0.3, 1); const open = 0.42 + 0.3 * Math.max(0, -d.breath!) + 0.22 * g.pi; d.jaw = d.jaw! + (open * ease(d.head!) - d.jaw!) * (1 - Math.exp(-1.6 * dt));
        local(g, -8, 0, RONGJI.snout + 6); g.hook(P.x, 5 + 3 * d.breath!, P.z, dt, 1.5); local(g, -26 - 8 * d.breath!, 0, RONGJI.snout - 34 - 6 * d.breath!, Q); g.station(Q.x, Q.z, dt, 8, headingTo(g.boat.x, g.boat.z, P.x, P.z)); g.vul = g.move && g.move.tech === 'breath' && g.move.exhale ? 1.5 : 0.95; g.deal(dt, p3);
      },
      judged(g, e) { if (e.tech === 'breath') { g.d.press = clamp(g.d.press! + (e.grade === 'miss' ? 0.2 : -0.2), 0.3, 1); g.emit(e.grade === 'miss' ? 'choke' : 'leak', g.d.press); } },
      broke(g, i) { if (i === 0) { g.busy = 6; g.d.erupt = 1; g.emit('eruption', 9); g.say(tr('One more breath!'), 5); g.rock(3); } },
    },
  ],
  release(g, dt, k) { const d = g.d; d.head = 1; d.jaw = d.jaw! + ((d.release! > 1 ? 1 : 0.45 + 0.4 * k) - d.jaw!) * (1 - Math.exp(-2 * dt)); d.breath = d.release! > 1 ? -1 : 1 - k * 0.3; d.press = 1 - k * 0.6; if (d.release! > 1) { d.wind = clamp(d.wind! + dt / 1.2); d.hot = 1 - 0.7 * d.wind; d.erupt = 0; } else d.erupt = 0.3 * (1 - k); local(g, -8, 0, RONGJI.snout + 6); g.hook(P.x, 6, P.z, dt, 1.5); local(g, -26, 0, RONGJI.snout - 34, Q); g.station(Q.x, Q.z, dt, 5); },
});
/** 挪动山，让船正好落在局部坐标 (x,z)：船不必瞬移，大的那个动。front 时船头转去面对吻尖 */
function seat(g: Giant, x: number, z: number, front = false) { const d = g.d, b = g.boat; if (front) d.byaw = wrapPi(g.s.viewYaw + Math.PI); d.bx = 0; d.bz = 0; local(g, x, 0, z, Q); d.bx = b.x - Q.x; d.bz = b.z - Q.z; d.cut = (d.cut ?? 0) + 1; if (g.phase) { const v = front ? local(g, -8, 0, RONGJI.snout + 6) : local(g, x + 40, 0, z); g.hook(v.x, 2, v.z, 0, 0); } }
