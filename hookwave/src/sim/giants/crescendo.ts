// Crescendo：不钓它，与它同飞。没有线，没有输赢，掉下去一点，它就慢下来一点。
// 一段「追影」打舵跟住云上那片影子；二段「乘风」翅膀抬起时松帆、压下时收帆，一口一口往上攀；三段「同飞」并排飞过走过的每一片海。
// 船走在一圈大弧上：k 是走过的弧长，off 是左右偏移。画面按 d.alt / d.bank / d.pitch 摆船，按 d.sea / d.seaK 铺身下的海。
import { t as tr } from '../../i18n';
import type { ActiveMove, FightInput, FightModule } from '../fight/api';
import type { Sim } from '../fight/sim';
import { MOVE_MAP } from '../../data/moves';
import { clamp, wrapPi } from '../../core/math';
import { step, to } from './kit-b';

/** 圆弧航线：圆心、半径；身下依次掠过的八片海；三段的高度 */
export const PENG = { cx: 0, cz: -200, r: 1500, seas: ['sunny', 'stacks', 'ember', 'rustwater', 'voltage', 'neon', 'aurora', 'hush'] as const, alt: [14, 150, 620], len: 4400, seaT: 15 };
const NEED = [56, 62, PENG.seas.length * PENG.seaT]; // 每段要「跟得上」多少秒
/** 弧长 → 位置与切向 */
export const pengPath = (k: number, off = 0) => { const a = k / PENG.r, c = Math.cos(a), s = Math.sin(a), r = PENG.r + off; return { x: PENG.cx + c * r, z: PENG.cz - s * r, yaw: wrapPi(a) }; };

export const crescendo = (): FightModule => {
  let k = 0, off = 0, vo = 0, yaw = 0, ph = 1, got = 0, want = 0, t = 0, v = 17, turnT = 0, mv: ActiveMove | null = null, mt = 0, warm = 0, away = 0, sea = -1, wing = 0, fin = -1, busy = 6, up = false, sayT = 0; const d: Record<string, number> = {};
  const say = (S: Sim, s: string, sec = 4) => { S.state.giant!.say = s; sayT = sec; };
  const emit = (S: Sim, what: string, n?: number) => S.emit(n === undefined ? { k: 'giant', id: 'crescendo', what } : { k: 'giant', id: 'crescendo', what, v: n });
  const begin = (S: Sim, id: 'tow' | 'gulp', name: string, answer: string) => { const tech = id === 'tow' ? 'steer' : 'breath', m: ActiveMove = { id, def: { ...MOVE_MAP.get(id)!, name, answer }, tech, shown: tech, phase: 'act', t: 0, tell: 0, dur: 1e4, reveal: 0, window: 0.35, progress: 0 }; if (tech === 'breath') { m.exhale = false; m.beats = [{ at: 0 }, { at: 2.6 }]; } S.state.move = mv = m; mt = 0; };
  const enter = (S: Sim, n: number) => { const s = S.state; ph = n; got = 0; warm = 0; busy = n === 1 ? 6 : 7; s.giant!.phase = n; delete s.move; mv = null; s.fish.stage = n as 1 | 2 | 3; emit(S, 'phase', n); if (n === 1) say(S, tr('Follow the shadow!'), 6); if (n === 2) { emit(S, 'lift'); say(S, tr('Up: Give. Down: Reel.'), 7); } if (n === 3) { emit(S, 'beside'); say(S, tr('Side by side now.'), 6); } };
  return {
    id: 'giant:crescendo', exhausted: () => true,
    init(sim) { const S = sim as Sim, s = S.state; s.giant = { id: 'crescendo', phase: 1, t: 0, parts: {}, d }; s.fish.hooked = true; (S as { setup: Sim['setup'] }).setup = { ...S.setup, depthAt: undefined, obstacles: undefined, predators: undefined }; Object.assign(d, { noline: 1, alt: PENG.alt[0], bank: 0, pitch: 0, gap: 1, wing: 0, flap: 0, sea: -1, seaK: 0, look: 0, k: 0, off: 0 }); const p0 = pengPath(0); yaw = p0.yaw; const p = clamp(Math.round(S.setup.resume?.phase ?? 1), 1, 3); if (p > 1) d.alt = PENG.alt[p - 2]! + 10; enter(S, p); },
    drive(sim, dt, inp: FightInput) { // 没有弦：张力只是手感，永远断不了
      const S = sim as Sim, b = S.b; S.helm = true; S.prot = true; S.ai.grace = 1; S.bvx = S.bvz = S.byr = 0; b.cmd = clamp(0.5 + (inp.reel ? 0.16 : inp.give ? -0.2 : 0), 0.2, 0.8); b.kx = b.kz = 0; void dt; return true;
    },
    tick(sim, dt, inp) {
      const S = sim as Sim, s = S.state, f = s.fish; if (s.phase === 'done') return; if (s.phase === 'broken') S.breakEnd(); t += dt; busy = Math.max(0, busy - dt); if ((sayT -= dt) <= 0) delete s.giant!.say;
      s.line.hp = s.line.hpMax; s.line.hook = 0; f.posture = f.postureMax;
      // 船：舵给横向速度，船头跟着偏；影子（或它的翼下、身侧）慢慢左右挪
      const path = pengPath(k, off), rud = inp.lean[0]; vo = to(vo, rud * (ph === 1 ? 11 : 9), 1.6, dt); off = clamp(off + vo * dt, -90, 90); if (ph === 2 && Math.abs(rud) < 0.12) off += (want - off) * 0.22 * dt; /* 翼下的风自己会把船托过去 */ if ((turnT -= dt) <= 0) { turnT = S.rng.range(4, 7.5); want = clamp(want + S.rng.range(9, 26) * (S.rng.chance(0.5) ? 1 : -1), -55, 55); }
      const amp = ph === 3 ? 0.55 : 1, err = off - want * amp, near = Math.abs(err), tol = ph === 1 ? 9 : 11, ok = near < tol; yaw = path.yaw - Math.atan2(vo, v) * 0.8;
      const V = [17, 21, 26][ph - 1]!; v = to(v, V * (fin >= 0 ? 0.8 : 1), 0.4, dt); k += v * dt; const p = pengPath(k, off);
      s.boat.x = p.x; s.boat.z = p.z; s.boat.yaw = yaw; s.boat.speed = v; s.boat.steer = rud; s.boat.towed = true; s.boat.roll = to(s.boat.roll, -vo * 0.022, 3, dt); d.bank = s.boat.roll;
      // 该收该放：翅膀一起一落 5.2 秒，一二段慢慢合上同一个拍子
      const cyc = [6.4, 5.2, 7.6][ph - 1]!; wing = (wing + dt / cyc) % 1; const down = wing >= 0.5; d.wing = wing; d.flap = Math.sin(wing * Math.PI * 2); if (down && !up) { emit(S, 'wing'); if (ph === 2) S.vibK = 0.6; } up = down;
      // 跟得上就攒进度。落后了不扣，它会等你
      if (busy <= 0 && fin < 0) {
        if (!mv || (mt += dt) > 7.5) { if (ph === 2) { if (!mv || !down) begin(S, 'gulp', tr('Wing Beats'), tr('Up: Give. Down: Reel.')); } else begin(S, 'tow', ph === 1 ? tr('Shadow Chase') : tr('Side by Side'), ph === 1 ? tr('Stay in the shadow.') : tr('Not too close!')); }
        const m = mv!; m.t += dt; s.move = m; if (m.tech === 'breath') { m.exhale = down; m.beats![1]!.at = m.t; } m.heading = wrapPi(yaw + clamp(err * 0.035, -0.7, 0.7)); // 舵 = 船头 - 该去的航向，和拖舟一个规矩
        const hand = ph === 2 ? (down ? inp.reel : inp.give || !inp.reel) : ph === 1 ? inp.reel || !inp.give : true, q = ph === 2 ? (hand ? 1 : 0.2) * (ok ? 1 : 0.65) : ok && hand ? 1 : 0.3; warm = to(warm, q, 1.4, dt); got += dt * warm; m.progress = clamp(got / NEED[ph - 1]!); S.gainJin(dt * warm);
        if (ok) { away = 0; } else if ((away += dt) > 9) { away = -8; emit(S, 'wait'); say(S, tr("It's waiting for you."), 4); }
        d.near = warm; if (got >= NEED[ph - 1]!) { if (ph < 3) enter(S, ph + 1); else { fin = 0; delete s.move; mv = null; emit(S, 'look'); say(S, tr('It looks back.'), 6); } }
      }
      const A = PENG.alt, prog = clamp(got / NEED[ph - 1]!), goal = ph === 1 ? A[0]! + 10 * prog : ph === 2 ? A[0]! + 10 + (A[1]! - A[0]!) * prog : A[1]! + 10 + (A[2]! - A[1]!) * clamp(prog * 6); d.pitch = to(d.pitch!, clamp((goal - d.alt!) * 0.02, -0.12, 0.2) + (ph === 2 && down ? 0.05 : 0), 1.2, dt); d.alt = to(d.alt!, goal, 0.35, dt); d.gap = to(d.gap!, clamp(near / 40), 0.8, dt); d.k = k; d.off = off; d.want = want * amp;
      if (ph === 3 && fin < 0) { const u = got / PENG.seaT, i = Math.min(PENG.seas.length - 1, Math.floor(u)); d.seaK = u - i; if (i !== sea && busy <= 0) { sea = i; d.sea = i; emit(S, 'sea', i); } }
      if (fin >= 0) { const was = fin; fin += dt; d.look = step(d.look!, 1, 0.25, dt); d.fin = fin; if (was < 6 && fin >= 6) emit(S, 'fold'); if (was < 11 && fin >= 11) emit(S, 'smoke'); if (fin >= 15) { sim.end('released'); return; } }
      // 「鱼」是影子里那一点，在船前头，只给界面与镜头认方向
      const q = pengPath(k + 34, want * amp); f.x = q.x; f.y = 0; f.z = q.z; f.yaw = q.yaw; f.vx = f.vy = f.vz = 0; S.dh = Math.hypot(f.x - s.boat.x, f.z - s.boat.z); s.line.dist = S.dh; s.viewYaw = wrapPi(s.viewYaw + wrapPi(path.yaw - s.viewYaw) * (1 - Math.exp(-2 * dt)));
      f.stamina = f.staminaMax * clamp(1 - (ph - 1 + prog) / 3, 0.001, 1);
    },
  };
};
