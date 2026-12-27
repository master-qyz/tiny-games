// Mossback：玩家停过船的那座岛站起来了。
// 一段「缠峰」：线绕在它的背棘上，顺着弧线绕出来才拉得动；二段「掀岛」：跟着心跳一抽一抽把整座岛抬起来；
// 三段「峰间水道」：它在动，船被拖着从一排排石峰中间穿过去，直到那只眼睛睁开。收尾：它第一次敢潜水。
import { t as tr } from '../../i18n';
import { clamp, wrapPi } from '../../core/math';
import { bodyPoint, Course, ease, headingTo, giantFight, type Deal, type Gate, type Giant, type P3 } from './kit';

/** 解剖（局部米制，头朝 -z，y=0 为安静时的海面）。画面与模拟共用 */
export const FUYU = {
  len: 600, half: 168,
  /** 左舷岸边的四座石峰（线缠在这上面），顺序自尾向头 */
  spines: [{ x: -168, z: 74, h: 62, r: 9 }, { x: -176, z: 18, h: 84, r: 11 }, { x: -172, z: -44, h: 74, r: 10 }, { x: -158, z: -98, h: 56, r: 9 }],
  /** 左前鳍、左后鳍：肩位与掀出水面时的鳍尖 */
  fins: [{ x: -128, z: -118, tx: -206, ty: 46, tz: -150 }, { x: -120, z: 112, tx: -200, ty: 34, tz: 140 }],
  /** 左眼：低头时在水下，三段末抬起来 */
  eye: { x: -34, y: 6, z: -276, r: 6.5 },
  /** 峰间水道：背脊左侧一条弯弯的水路（局部坐标，自尾向头），两侧是成对的石峰 */
  lane: [[-122, 196], [-140, 142], [-118, 90], [-138, 38], [-116, -14], [-134, -66], [-108, -116], [-120, -166], [-86, -214]] as [number, number][],
  laneHalf: 15,
} as const;
/** 水道两侧的石峰：每扇门左右各一座，画面照此摆 */
export const fuyuLane = (): { x: number; z: number; r: number; h: number; side: number }[] => {
  const out: { x: number; z: number; r: number; h: number; side: number }[] = [], L = FUYU.lane; for (let i = 1; i < L.length; i++) { const [x, z] = L[i]!, [px, pz] = L[i - 1]!, l = Math.hypot(x - px, z - pz), nx = -(z - pz) / l, nz = (x - px) / l; for (const s of [-1, 1]) out.push({ x: x + nx * s * (FUYU.laneHalf + 8), z: z + nz * s * (FUYU.laneHalf + 8), r: 7 + ((i * 7 + s) % 3), h: 34 + ((i * 13 + (s + 1) * 5) % 5) * 7, side: s }); } return out;
};
const P: P3 = { x: 0, y: 0, z: 0 }, Q: P3 = { x: 0, y: 0, z: 0 };
const local = (g: Giant, x: number, y: number, z: number, o = P) => bodyPoint(g.d, x, y, z, o);

const HEART: Deal = { id: 'pulse', w: 1.1, p: { n: 4, bpm: 44 * 1.6 } };
const p1: Deal[] = [{ id: 'wrap', w: 2.4, p: { n: 5, gap: 0.95 } }, HEART, { id: 'wallcling', w: 1, cd: 16 }, { id: 'sweep', w: 0.5, cd: 20 }];
const p2: Deal[] = [{ id: 'suction', w: 1.8, p: { n: 6, dur: 5.6 } }, { id: 'deadweight', w: 1 }, { ...HEART, w: 1.5 }];
const p3: Deal[] = [{ id: 'sounding', w: 1 }, { ...HEART, w: 1, p: { n: 6, bpm: 44 * 2 } }, { id: 'deadweight', w: 0.8 }, { id: 'wrap', w: 0.7, p: { n: 5, gap: 0.85 } }, { id: 'wavewall', w: 0.8, cd: 18 }];
/** 线还缠着几圈时拉得动几成 */
const GRIP = [1.45, 0.62, 0.45, 0.34];
const _course: WeakMap<Giant, { c: Course; obs: { x: number; z: number; r: number; lx: number; lz: number; hit?: boolean; kind: 'rock' }[] }> = new WeakMap();

export const mossback = () => giantFight({
  id: 'mossback', stam: 1.25, slack: 5.5, hurt: 1.32,
  init(g) { // 岛在钩子那一侧，左舷对着船；头在画面左边
    const f = g.s.fish, b = g.boat, dir = headingTo(b.x, b.z, f.x, f.z), D = 206; g.d.byaw = wrapPi(dir + Math.PI / 2); g.d.bx = b.x - Math.sin(dir) * D; g.d.bz = b.z - Math.cos(dir) * D; g.d.by = 0; g.d.wrap = 2; g.d.lift = 0; g.d.eye = 0; g.d.lane = 0; g.d.spd = 0; g.d.dive = 0; g.d.up = 0;
  },
  phases: [
    { // ── 缠峰 ──
      share: 0.27, gap: [1.7, 2.7], parts: [{ id: 'spine1', r: 9 }, { id: 'spine2', r: 11 }, { id: 'spine3', r: 10 }],
      enter(g) { g.d.wrap = 3; g.d.lift = 0; g.d.free = 0; g.say(tr('Line stuck! Follow the curve!'), 6); g.after(1.2, () => g.emit('chain')); g.after(2, () => g.emit('birds')); },
      step(g, dt) {
        const s = FUYU.spines[g.pi]!, d = g.d; d.spd = 1.1 * ease(g.t / 9); glide(g, dt); local(g, s.x - 2, 0, s.z); g.hook(P.x, 3 + 1.2 * Math.sin(g.t * 0.7), P.z, dt, 1.6);
        local(g, s.x - 32, 0, s.z + 7, Q); g.station(Q.x, Q.z, dt, 9, headingTo(g.boat.x, g.boat.z, P.x, P.z));
        d.free = Math.max(0, d.free! - dt); if (d.wrap! <= 0 && d.free <= 0 && !g.move) { d.wrap = 2; g.emit('wrap', 2); g.say(tr('Stuck again!'), 3); } g.vul = GRIP[Math.round(d.wrap!)]!; g.S.drive.pull += 0.05 * d.wrap!; g.deal(dt, p1);
      },
      judged(g, e) { const d = g.d; if (e.tech === 'arc') { if (e.grade === 'miss') { if (d.free! <= 0) { d.wrap = Math.min(3, d.wrap! + 1); g.emit('wrap', d.wrap); } } else if (d.wrap! > 0) { d.wrap = Math.max(0, d.wrap! - (e.grade === 'perfect' ? 2 : 1)); g.emit('unwrap', d.wrap); if (d.wrap <= 0) { d.free = 13; g.say(tr('Loose! Reel!'), 4); g.emit('free'); } } } if (e.tech === 'rhythm' && e.grade !== 'miss') { g.emit('heart'); if (d.wrap! <= 0) d.free = d.free! + 3; } },
      broke(g) { g.d.wrap = 2; g.d.free = 0; g.busy = 6; g.rock(1.5); g.emit('move'); },
    },
    { // ── 掀岛 ──
      share: 0.34, gap: [1.5, 2.4], parts: [{ id: 'fin1', r: 14 }, { id: 'fin2', r: 14 }],
      enter(g) { g.d.lift = 0.05; g.d.wrap = 0; g.busy = 6.5; g.after(1, () => { g.emit('snap_chain'); g.rock(2); }); g.after(2.2, () => { g.d.lift = 0.5; g.emit('surface'); g.emit('falls'); }); g.say(tr('Up, down. Lift it!'), 7); },
      step(g, dt) {
        const f = FUYU.fins[g.pi]!, d = g.d; d.up = d.up! + (ease(d.lift!) - d.up!) * (1 - Math.exp(-0.9 * dt)); const L = d.up; d.spd = 0.7; glide(g, dt); d.by = 24 * L + 0.8 * Math.sin(g.t * 0.6); d.broll = -0.035 * L; d.bpitch = 0.01 * Math.sin(g.t * 0.35) + 0.015 * L; // 左舷先抬，慢而重
        d.fin = L; const q = 0.12 + 0.88 * L; local(g, f.x + (f.tx - f.x) * (0.55 + 0.45 * q) + 14, 0, f.z + (f.tz - f.z) * q); const y = 2 + f.ty * 0.42 * L + Math.sin(g.t * 0.9) * 1.5; g.hook(P.x, y, P.z, dt, 1.4);
        local(g, f.x - 104, 0, f.z + (g.pi ? 4 : -14), Q); g.station(Q.x, Q.z, dt, 11, headingTo(g.boat.x, g.boat.z, P.x, P.z)); d.lift = clamp(d.lift! - (g.busy > 0 ? 0 : 0.006) * dt, 0.03, 1); g.vul = 0.5 + 0.95 * d.lift; d.hold = Math.max(0, (d.hold ?? 0) - dt);
        if (d.lift >= 0.98 && !g.move && d.hold! <= 0 && g.busy <= 0) { d.slam = 1; g.emit('slam_warn'); g.play({ id: 'wavewall', p: { tell: 1.7 } }); d.hold = 30; } g.deal(dt, p2);
      },
      judged(g, e) { const d = g.d, k = e.grade === 'perfect' ? 0.26 : e.grade === 'good' ? 0.16 : -0.16; if (d.slam && e.move === 'wavewall') { d.slam = 0; d.lift = e.grade === 'miss' ? 0.2 : 0.62; g.emit('slam'); g.rock(e.grade === 'miss' ? 5 : 2); d.hold = 0; return; } const was = d.lift!; d.lift = clamp(was + (e.tech === 'pump' ? k : k * 0.6), 0.03, 1); g.emit(k > 0 ? 'lift' : 'sink', d.lift); if (was < 0.55 && d.lift >= 0.55) { g.emit('falls'); g.say(tr('The island is up!'), 4); } },
      broke(g) { g.d.slam = 0; g.busy = 7; g.d.lift = 0.45; g.emit('slam'); g.rock(4); g.after(1.5, () => g.emit('move')); },
    },
    { // ── 峰间水道，然后是那只眼睛 ──
      share: 0.39, gap: [1.3, 2.1], parts: [{ id: 'lane', hp: 1.15, r: 15 }, { id: 'eye', hp: 1, r: 8 }],
      enter(g) {
        const d = g.d; d.lift = 0; d.fin = 0; d.lane = 0; d.eye = 0; d.wrap = 0; d.broll = 0; d.bpitch = 0; d.spd = 0; d.by = -0.8; const L = FUYU.lane, gates: Gate[] = []; for (let i = 1; i < L.length; i++) gates.push({ x: 0, z: 0, yaw: 0, r: FUYU.laneHalf });
        const obs = fuyuLane().map((o) => ({ x: 0, z: 0, r: o.r, lx: o.x, lz: o.z, kind: 'rock' as const })); _course.set(g, { c: new Course(gates), obs }); g.s.obstacles.push(...obs); put(g); // 从尾巴那头进去
        d.byaw = g.boat.yaw; d.bx = d.bz = 0; local(g, L[0]![0] + 4, 0, L[0]![1] + 34, Q); d.bx = g.boat.x - Q.x; d.bz = g.boat.z - Q.z; g.s.viewYaw = d.byaw; local(g, L[1]![0], 0, L[1]![1], P); g.hook(P.x, 2, P.z, 0, 0); g.busy = 7; g.say(tr('Steer through the gaps!'), 8); g.after(0.4, () => g.emit('surface')); g.after(3.2, () => g.emit('roar'));
      },
      step(g, dt) {
        const d = g.d, K = _course.get(g)!, c = K.c, b = g.boat; d.by = -0.8 + 0.7 * Math.sin(g.t * 0.5); d.broll = 0.03 * Math.sin(g.t * 0.31); put(g);
        if (g.pi === 0) { // 一次拖行穿两三扇门；没走完就继续拖，走完了在头后面等着打完
          const yaw = c.aim(b.x, b.z); d.lane = c.i; c.step(g, (ok, i) => { g.emit('gate', ok ? 1 : 0); if (ok) g.chip(0.055, 'gate'); else { g.S.hurt(6, 'crash', ['rock']); g.rock(2.5); } if (i >= FUYU.lane.length - 2) g.emit('lane_end'); });
          const hx = b.x - Math.sin(yaw) * 26, hz = b.z - Math.cos(yaw) * 26; g.hook(hx, 1.2 + Math.sin(g.t) * 0.6, hz, dt, 2.2); if (!g.guide(yaw) && !g.helm) { local(g, ...lanePt(c.i, -0.42), Q); g.station(Q.x, Q.z, dt, 5, yaw); }
          g.vul = c.done || g.left > 0.12 ? 1 : 0.1; // 水道没走完，这一处就不会先断
          if (!c.done && !g.move && g.busy <= 0 && (g.cool <= 0.6)) { if (g.play({ id: 'tow', p: { speed: 9.5, dense: 0, dur: 9, turnEvery: 1e6, align: 0.36 } })) return; } g.deal(dt, p3);
        } else { d.eye = clamp(d.eye! + dt / 4); const e = FUYU.eye, up = ease(d.eye) * 15; d.head = ease(d.eye); local(g, e.x - 3, e.y + up, e.z, P); g.hook(P.x, P.y, P.z, dt, 1.5); local(g, e.x - 40, 0, e.z + 6, Q); g.station(Q.x, Q.z, dt, 10, headingTo(b.x, b.z, P.x, P.z)); g.vul = 1.05; g.deal(dt, p3); }
      },
      judged(g, e) { if (e.tech === 'rhythm' && e.grade !== 'miss') g.emit('heart'); },
      broke(g, i) { if (i === 0) { g.s.obstacles.length = 0; g.busy = 7.5; g.after(1.6, () => { g.emit('eye'); g.say(tr("It's looking at you."), 5); }); } },
    },
  ],
  release(g, dt, k) { // 慢慢地，把头放进水里：背上有人家，它不敢潜
    const d = g.d, e = FUYU.eye; d.dive = k; d.eye = 1 - 0.35 * k; d.head = 1 - 0.3 * ease(k); d.by = -0.8 - 0.6 * ease(k); d.bpitch = -0.018 * ease(k); local(g, e.x - 3, e.y + 15 * d.head, e.z, P); g.hook(P.x, P.y, P.z, dt, 1.5); if (d.release! > 1) { d.spd = Math.min(13, d.spd! + 4 * dt); glide(g, dt); return; } local(g, e.x - 40, 0, e.z + 6, Q); g.station(Q.x, Q.z, dt, 6); // 松了：它驮着村子游开，灯还亮着，人还在背上
  },
});
/** 整座岛慢慢往前挪：船觉不出来，看石峰才知道 */
function glide(g: Giant, dt: number) { const d = g.d; d.bx = d.bx! - Math.sin(d.byaw!) * d.spd! * dt; d.bz = d.bz! - Math.cos(d.byaw!) * d.spd! * dt; }
/** 水道与石峰随身体摆好 */
function put(g: Giant) { const K = _course.get(g)!, L = FUYU.lane; for (let i = 1; i < L.length; i++) { const [x, z] = L[i]!, [px, pz] = L[i - 1]!, q = K.c.gates[i - 1]!; local(g, x, 0, z, Q); q.x = Q.x; q.z = Q.z; q.yaw = wrapPi(g.d.byaw! + headingTo(px, pz, x, z)); } for (const o of K.obs) { local(g, o.lx, 0, o.lz, Q); o.x = Q.x; o.z = Q.z; } }
/** 第 i 扇门前后的等候点 */
function lanePt(i: number, k: number): [number, number, number] { const L = FUYU.lane, a = L[Math.min(i, L.length - 1)]!, b = L[Math.min(i + 1, L.length - 1)]!; return [a[0] + (b[0] - a[0]) * (1 + k), 0, a[1] + (b[1] - a[1]) * (1 + k)]; }
