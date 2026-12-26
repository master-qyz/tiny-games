// 驭：它跑，船也跟着跑。船头对准它的航向就是在骑浪；歪着就是被拖着打横。
import { clamp, damp, wrapPi } from '../../../core/math';
import { SHIPS } from '../../../data/ids';
import type { Obstacle } from '../api';
import { bump, ease, type Handler, type Run } from '../kit';
import type { Sim } from '../sim';
const TURN = 1.5; // 满舵转速 rad/s，按船的稳性加成
/** 本场船体半宽：船模数据没传进来，按稳性估 */
const BEAM = Math.min(...Object.values(SHIPS).map((s) => s.beam)) + 0.4;
export const steer: Handler = {
  tech: 'steer', safe: true,
  setup(S, r) { r.side = S.rng.chance(0.5) ? 1 : -1; r.hd = Math.atan2(-S.hx, -S.hz); if (r.p.wave) { r.hd = wrapPi(S.state.boat.yaw + r.side * -S.rng.range(1.1, 1.7)); r.m.hitAt = r.m.dur * 0.86; } r.m.heading = r.hd; r.d0 = clamp(S.dh, 9, 26); },
  tell(S, r, dt) { const b = S.b; b.pull = r.p.speed ? 0.55 * ease(r.m.t / r.m.tell) + 0.25 : 0.3; b.fo = 3; b.fl = 0; b.turn = 5; b.lat = 0; b.vert = (-1.6 - S.state.fish.y) * 0.7; if (r.p.speed && r.m.t > r.m.tell * 0.6) { b.pull = 0.75; b.drag = 0.12; } void dt; },
  prep: (S, r) => { const l = S.inp.lean[0], e = wrapPi(S.state.boat.yaw - r.hd); return Math.abs(l) >= 0.4 && Math.sign(l) === Math.sign(e || 1); },
  begin(S, r) { const s = S.state; r.t0 = (r.p.turnEvery ?? 1.9) * 0.55; r.acc = Math.hypot(S.bvx, S.bvz); r.m.window = r.p.align ?? 0.31; r.d0 = clamp(S.dh, 9, 26); r.y0 = 0; if (r.p.dense && !S.setup.obstacles) rocks(S, r, 34); void s; },
  act(S, r, dt) {
    const { m, p } = r, b = S.b, s = S.state, bt = s.boat, tol = (p.align ?? 0.31) * clamp(r.w, 0.8, 1.5), rud = S.inp.lean[0]; S.helm = true; bt.steer = damp(bt.steer, rud, 10, dt);
    const turn = TURN * Math.min(1.5, Math.sqrt(S.st.tow)) * (1 + 0.15 * (S.st.boat - 1)); let err: number;
    if (p.wave) { // 推浪：把船头转到浪来的方向
      S.byr = damp(S.byr, -bt.steer * turn, 7, dt); err = Math.abs(wrapPi(bt.yaw - r.hd)); const q = clamp(m.t / m.hitAt!); S.bvx *= 0.98; S.bvz *= 0.98; b.pull = 0.36 + 0.1 * bump(q * 2); b.lat = 0; r.ok = err <= tol * 2 || q < 0.8; m.progress = clamp(1 - err / 1.4); if (m.t < m.hitAt!) return 0;
      S.fx('water.ring', 2.2); S.rollV += (err > tol ? 4 : 0.8) * r.side; S.vibK = 1; return err <= tol ? 'perfect' : err <= tol * 2 ? 'good' : 'miss';
    }
    const swirl = !!p.swirl, spd = (p.speed ?? 9) * ease(m.t / 1.1) * (0.8 + 0.2 * (S.st.reel ? 1 : 1)) * S.slow, v0 = spd * (m.t > m.dur - 0.9 ? 0.45 + 0.55 * ((m.dur - m.t) / 0.9) : 1);
    if (swirl) { r.hd = wrapPi(r.hd + r.side * 0.46 * dt); if (m.t >= r.t0) { r.t0 = m.t + S.rng.range(1.6, 2.6); if (S.rng.chance(0.45)) r.side = -r.side as 1 | -1; } } // 漩涡：该对的方向一直在转
    else if (m.t >= r.t0 && m.t < m.dur - 0.7) { r.t0 = m.t + (p.turnEvery ?? 1.9) * S.rng.range(0.85, 1.2); let best = 0, bs = -1e9; for (let i = 0; i < 6; i++) { const a = S.rng.range(0.45, 0.95) * (i % 2 ? 1 : -1), q = clear(S, r, r.hd + a) + S.rng.range(0, 6); if (q > bs) { bs = q; best = a; } } r.s = r.hd; r.hd = wrapPi(r.hd + best); S.vibK = 0.8; if (p.dense && !S.setup.obstacles) rocks(S, r, 46); }
    m.heading = r.hd; // 鱼先拐，船由你来跟；不打舵，船头只会慢慢被线扯过去
    const beta = Math.atan2(-S.hx, -S.hz), drift = wrapPi(beta - bt.yaw) * 0.32 * (swirl ? 0 : 1) + (swirl ? -r.side * 0.18 : 0); S.byr = damp(S.byr, -bt.steer * turn + drift, 7, dt);
    err = Math.abs(wrapPi(bt.yaw - r.hd)); const al = err <= tol; r.sweetT += dt; if (al || m.t < 0.35) r.okT += dt; r.ok = al || m.t < 0.35;
    b.kx = -Math.sin(r.hd) * v0; b.kz = -Math.cos(r.hd) * v0; b.agil = 2.6; b.turn = 3.4; b.vert = (-1.4 - s.fish.y) * 0.9;
    const base = 0.56 + 0.08 * Math.sin(m.t * 2.3), over = clamp((err - tol) / 0.9), lr = S.inp.reel ? 0.14 : S.inp.give ? -0.2 : 0; b.cmd = clamp((base + over * 0.32) * Math.min(1.25, Math.sqrt(S.force)) + lr * (al ? 0.6 : 1.4), 0.08, 1.35);
    // 船速：对得正就顺着浪滑，歪了就被横着拽，鱼距越拉越长
    const want = v0 * (1 - 0.35 * over) + clamp((S.dh - r.d0) * 0.7, -v0 * 0.6, 6); r.acc = damp(r.acc, Math.max(0, S.anchorT > 0 ? want * 0.25 : want), 2.2, dt); const dirx = -Math.sin(bt.yaw) * 0.6 + S.hx * 0.4, dirz = -Math.cos(bt.yaw) * 0.6 + S.hz * 0.4, dn = Math.max(0.2, Math.hypot(dirx, dirz));
    const kv = 1 - Math.exp(-5 * dt); S.bvx += ((dirx / dn) * r.acc - S.bvx) * kv; S.bvz += ((dirz / dn) * r.acc - S.bvz) * kv; r.d0 = clamp(r.d0 + (over * 5 - (al && S.inp.reel ? 1.6 : 0)) * dt, 7, Math.max(12, s.line.max * 0.7));
    if (al && S.inp.reel && m.t > 0.4) { r.y0 += dt; if (r.y0 >= 0.5) { r.y0 = 0; S.damage(0.42, 'surf', { tags: ['tow'] }); } }
    m.progress = r.okT / Math.max(0.1, r.sweetT); crash(S, r); if (m.t < m.dur) return 0; const q = r.okT / r.sweetT; return q >= 0.75 ? 'perfect' : q >= 0.5 ? 'good' : 'miss';
  },
};
/** 这个航向前方有多空：避开浅水与礁石 */
function clear(S: Sim, r: Run, hd: number): number {
  const f = S.state.fish, dx = -Math.sin(hd), dz = -Math.cos(hd), v = r.p.speed ?? 9; let q = 0; const g = S.setup.depthAt; if (g) for (const k of [1.2, 2.4, 4]) { const d = g(f.x + dx * v * k, f.z + dz * v * k); q -= d < 3 ? 60 / k : d < 6 ? 12 / k : 0; }
  for (const o of S.state.obstacles) { const ox = o.x - f.x, oz = o.z - f.z, a = ox * dx + oz * dz; if (a > 0 && a < v * 4 && Math.abs(ox * dz - oz * dx) < o.r + 5) q -= 15; } return q;
}
/** 没有真礁石时，在它要去的方向两侧冒出几块浮礁：跟着它的航向走就碰不着 */
function rocks(S: Sim, r: Run, ahead: number) {
  const s = S.state, a = s.obstacles, dx = -Math.sin(r.hd), dz = -Math.cos(r.hd), n = Math.round(1 + (r.p.dense ?? 1)); for (let i = 0; i < n; i++) { const w = (i % 2 ? 1 : -1) * S.rng.range(9, 17), d = ahead + S.rng.range(0, 22), x = s.fish.x + dx * d - dz * w, z = s.fish.z + dz * d + dx * w, g = S.setup.depthAt; if (g && g(x, z) < 1.5) continue; a.push({ x, z, r: S.rng.range(1.6, 3.8), kind: s.region === 'shuangmen' ? 'ice' : s.region === 'chijiao' ? 'lava' : s.region === 'chenzhou' ? 'wreck' : 'reef' }); }
  while (a.length > 14) a.shift();
}
export function crash(S: Sim, r: Run | null) {
  const s = S.state, bt = s.boat; for (const o of s.obstacles) { if (o.hit) continue; const dx = bt.x - o.x, dz = bt.z - o.z, R = o.r + BEAM, d2 = dx * dx + dz * dz; if (d2 > R * R) continue; const v = Math.hypot(S.bvx, S.bvz); if (v < 1.5) continue; o.hit = true; const d = Math.max(0.1, Math.sqrt(d2)); S.bvx = (dx / d) * v * 0.45; S.bvz = (dz / d) * v * 0.45; if (r) r.acc *= 0.4; bump_(S, o, v); }
}
function bump_(S: Sim, o: Obstacle, v: number) { S.rs.crashes++; S.rollV += 3; S.vibK = 1; S.emit({ k: 'crash', who: 'boat', obstacle: o.kind, v }); S.hurt(Math.min(16, 5 + v * 0.8) / Math.max(0.6, S.st.boat), 'crash', [o.kind]); S.ctxs.fire1('crash', { who: 'boat', kind: o.kind, v }); S.time(0.4, 0.25); }
