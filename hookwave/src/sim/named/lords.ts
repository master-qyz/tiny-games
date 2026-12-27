// (Deluxe) 的规矩：三段，把原来的打法反过来。每位一份，互不相干。
//   Gulliver：从前它拖着你跑，现在你指哪它送到哪　　　Fog Machine：从前信弦不信眼，现在只认影子
//   Overdrive：从前它拉风箱你跟着，现在你拉它跟着　　Heavy Metal：从前你敲它的壳，现在它敲你的船
//   Kickdrum：从前一声一雷，现在前一声是虚的　　　　　　Mirrorball：从前它唱你和，现在你起音它学
//   Icebreaker：从前躲它，现在躲冰后头，冰越来越少　　Feedback：从前专挑你手生的，现在专用你拿手的
import { T as TT, t as tr } from '../../i18n';
import { clamp, damp, dampAngle, lerp, wrapPi } from '../../core/math';
import { TECH_INFO, type MoveId, type SpeciesId, type Tech } from '../../core/types';
import type { FightEvent, FightInput } from '../fight/api';
import { SPECIES_MAP } from '../../data/species';
import { HAND, type Named, type Rule } from './kit';

type V2 = [number, number];
interface P3 { x: number; y: number; z: number }
/** 左、上、右：三个方向最好认，手柄与触屏都指得准 */
const D3: V2[] = [[-1, 0], [0, 1], [1, 0]];
const tilt = (i: FightInput) => (i.lean[0] > 0.4 ? 1 : i.lean[0] < -0.4 ? -1 : 0);
const aims = (i: FightInput, d: V2, k = 0.8) => { const l = Math.hypot(i.lean[0], i.lean[1]); return l > 0.35 && (i.lean[0] * d[0] + i.lean[1] * d[1]) / (l * Math.hypot(d[0], d[1])) > k; };
const quiet = (i: FightInput) => !i.reel && !i.give && !i.strike;
/** 开演那一刻的朝向，定住了记号才不跟着镜头跑 */
const frame = (n: Named): V2 => [n.S.hx, n.S.hz];
/** 屏幕上的一处：u 往右、v 往远（米），从船算起 */
const spot = (n: Named, F: V2, u: number, v: number, y = 0.04): P3 => ({ x: n.boat.x + F[0] * v - F[1] * u, y, z: n.boat.z + F[1] * v + F[0] * u });
/** 直接带着鱼走 */
const lead = (n: Named, p: P3, k: number, dt: number) => { const f = n.fish, ox = f.x, oz = f.z; f.x = damp(f.x, p.x, k, dt); f.y = damp(f.y, p.y, k, dt); f.z = damp(f.z, p.z, k, dt); const dx = f.x - ox, dz = f.z - oz; if (dx * dx + dz * dz > 1e-5) f.yaw = dampAngle(f.yaw, Math.atan2(-dx, -dz), 4, dt); };
/** 这一段戏演着：它不另外出招，弦也受护 */
const hold = (n: Named) => { n.hush(1.4); n.safe(); };
const wipe = (n: Named) => { n.noMark('*'); n.noEcho('*'); n.st.gauges.length = 0; };

/** 照规矩做对了一回：回一口弦；前头接连的失手也消一回，慢弦多回一些 */
const well = (n: Named, v: number) => { const S = n.S; if (v >= 1) S.slips = Math.max(0, S.slips - 2); n.heal(v * (1 + (n.ease - 1) * 2)); };

interface Part { enter(n: Named, i: number): void; step(n: Named, dt: number, inp: FightInput): boolean | void; /** 破势打断了眼下这段戏 */ off?(n: Named): void; /** 每步在结算之后，翻白时也跑：跟着鱼的记号放这里 */ late?(n: Named, dt: number): void; strike?(n: Named): void; judged?(n: Named, e: Extract<FightEvent, { k: 'counter' }>): void }
const lord = (phases: number[], make: () => Part) => (): Rule => {
  const r = make(); let out = false, soft = false; return {
    /* 异相比名鱼长一倍多，慢弦的人段间多歇一口，失手也再轻些 */
    phases, phase(n, i) { wipe(n); if (n.ease > 1) { if (!soft) { soft = true; n.S.hurtK /= n.ease ** 1.2; } if (i) n.S.heal((n.ease - 1) * 75, 'named', true); } r.enter(n, i); }, after(n, dt) { if (n.s.broken?.spent) wipe(n); else r.late?.(n, dt); },
    step(n, dt, inp) { if (n.s.phase !== 'fight') { if (!out) { out = true; r.off?.(n); } return false; } out = false; if (n.ease > 1 && n.idle && n.S.dh < 3 + 0.32 * Math.min(30, n.fish.inst.len)) n.safe(); /* 大鱼贴着船就拉不近了，慢弦不为这个断 */ return r.step(n, dt, inp); },
    event(n, e) { if (e.k === 'strike' && n.s.phase === 'fight' && n.busy <= 0) r.strike?.(n); }, judged(n, e) { r.judged?.(n, e); n.hush(1.8 + (n.ease - 1) * 4.5); }, // 拆完一招，留一口气给规矩
  };
};

/** Gulliver：它叼着船头游，竿指哪它去哪。门是村里的桩子；叼紧了要放一把；到门口顿一下，告诉它到了 */
const huanyuan = lord([0.34, 0.32, 0.34], () => {
  const V = [6, 7, 8], GAP = [27, 28, 26], BEND = 0.016, W = 3.8; interface Gate { s: number; u: number; k: number; bell: boolean }
  let on = false, c = 0, u = 0, ds = 13, v = 4, gates: Gate[] = [], no = 0, show = 16, jaw = -1, eased = 0, bite = 5, told = 0;
  /** 航线是一段大弧：往前 s 米、偏右 lat 米的地方 */
  const path = (n: Named, s: number, lat: number, y = 0): P3 => { const a = BEND * s, f = Math.sin(a) / BEND + lat * Math.sin(a), r = (Math.cos(a) - 1) / BEND + lat * Math.cos(a), fx = -Math.sin(c), fz = -Math.cos(c); return { x: n.boat.x + fx * f - fz * r, y, z: n.boat.z + fz * f + fx * r }; };
  const drop = (n: Named, g: Gate) => { gates = gates.filter((x) => x !== g); n.noMark(`g${g.k}.*`); }, late = (g: Gate) => (g.s - ds) / v;
  const clear = (n: Named) => { on = false; jaw = -1; gates = []; n.noMark('g*'); n.noMark('jaw'); n.noGauge('jaw'); };
  return {
    enter(n, i) { clear(n); show = 16; bite = 6; n.vul = 0.3; n.gauge('way', tr('Route'), 'bar', 0, 1); n.say([tr('You steer!'), tr('Too tight? Give!'), tr('Big ring? Strike!')][i]!, 4.5); },
    off: clear,
    step(n, dt, inp) {
      const S = n.S, f = n.fish, i = n.phase; n.gauge('way', tr('Route'), 'bar', 1 - n.partLeft, 1); if (S.run) { if (on) clear(n); return false; }
      if (!on) { on = true; u = 0; ds = S.dh; v = Math.hypot(S.bvx, S.bvz); c = Math.atan2(-S.hx, -S.hz) - (BEND * ds) / 2; }
      const g = S.setup.depthAt, a = path(n, 40, 0), shy = g ? g(a.x, a.z) < 4 : false; v = damp(v, shy ? 2.5 : V[i]!, 0.9, dt); ds = damp(ds, 13, 1.2, dt); c = wrapPi(c + (BEND * v + (shy ? 0.3 : 0)) * dt); // 前头水浅就慢下来多拐一点
      S.helm = true; S.bvx = -Math.sin(c) * v; S.bvz = -Math.cos(c) * v; S.byr = clamp(wrapPi(c - n.boat.yaw) * 2, -0.9, 0.9) + BEND * v; u = clamp(u + (inp.lean[0] * 7.5 + 0.8 * Math.sin(n.t * 0.9)) * dt, -11, 11);
      const p = path(n, ds, u, damp(f.y, -4.4, 1.6, dt)); f.x = p.x; f.y = p.y; f.z = p.z; f.yaw = dampAngle(f.yaw, c + BEND * ds - inp.lean[0] * 0.4, 5, dt); S.b.anim = 'swim'; S.b.pull = 0.45 + 0.05 * Math.sin(n.t * 1.3);
      if (n.busy <= 0) show -= dt; let last = gates.length ? gates[gates.length - 1]!.s : 30; while (last < 66 && show > 0) { last += GAP[i]!; const was = gates.length ? gates[gates.length - 1]!.u : u, far = n.rng.range(4, 9.5), d = was > 1.5 ? -1 : was < -1.5 ? 1 : n.rng.chance(0.5) ? 1 : -1; no++; gates.push({ s: last, u: clamp(was + d * far, -8.5, 8.5), k: no, bell: i === 2 && no % 3 === 0 }); }
      if (show <= 0 && !gates.length && jaw < 0) { show = n.rng.range(15, 20); if (n.idle && n.play(i === 2 ? 'ram' : 'headshake')) { clear(n); return false; } }
      for (const q of [...gates]) {
        q.s -= v * dt; const near = q === gates[0], al = clamp((74 - q.s) / 14) * (near ? 0.95 : 0.5), hue = q.bell ? 'green' : 'gold'; for (const [j, w] of [[0, -W], [1, W]] as const) n.mark(`g${q.k}.${j}`, { kind: 'post', ...path(n, q.s, q.u + w), r: (q.bell ? 5.5 : 4) + (near ? 1.4 : 0), a: al, hue }); // 桩要高过它的背
        n.mark(`g${q.k}.m`, q.bell ? { kind: 'ring', ...path(n, q.s, q.u, 0.05), r: W, a: al, hue, v: clamp(1 - late(q) / 4) } : { kind: 'lamp', ...path(n, q.s, q.u, near ? 4.6 : 3), r: near ? 1 : 0.6, a: al, hue });
        if (q.bell ? late(q) < -0.42 * n.ease : q.s <= ds) { const ok = !q.bell && Math.abs(u - q.u) < W + (n.ease - 1) * 3; drop(n, q); if (n.busy > 0) continue; if (ok) { n.chip([0.0205, 0.0165, 0.018][i]!); well(n, 1.2); n.jin(2); n.fx('gold.ring', 0.6); } else { n.punish(q.bell ? 0.7 : 0.55); S.rollV += u > q.u ? 1.6 : -1.6; n.fx('wood.burst', 0.8); n.say(q.bell ? tr('Overshot!') : tr('Scraped a post!')); } }
      }
      const q = gates[0]; if (i > 0 && jaw < 0 && n.busy <= 0 && !(q?.bell && late(q) < 3) && (bite -= dt) <= 0) { jaw = eased = 0; n.say(tr('Too tight! Give!')); n.fx('wood.ring', 1); }
      if (jaw >= 0) { jaw += dt; n.safe(); S.b.pull += 0.42 * Math.min(1, jaw / 0.9); if (inp.give) eased += dt; const lim = 2.3 * n.ease, end = eased > 0.6 ? 1 : jaw > lim ? -1 : 0; n.gauge('jaw', tr('Bite'), 'bar', 1 - jaw / lim, 1, { warn: true }); n.mark('jaw', { kind: 'ring', x: n.boat.x, y: 0.05, z: n.boat.z, r: 4.2, a: 0.8, hue: 'red', v: clamp(1 - jaw / lim) }); if (end) { jaw = -1; bite = n.rng.range(6.5, 9.5) * (i === 2 ? 1.5 : 1); n.noMark('jaw'); n.noGauge('jaw'); if (end > 0) { n.chip(0.02); well(n, 2.5); n.say(n.rng.pick([tr('It says sorry.'), tr('A bit looser.')])); } else { n.punish(1); n.say(tr('Crunch!')); n.fx('wood.shatter', 1); } } }
      if (q) n.st.coach = { k: `g${q.k}${jaw >= 0 ? 'j' : ''}`, lean: [clamp((q.u - u) / 1.6, -1, 1), 0], keep: [0.45, 0.62], ...(jaw >= 0 ? { hand: 'give' as const } : {}), ...(q.bell ? { at: n.s.t + late(q), win: 0.3 } : {}) }; else if (jaw >= 0) n.st.coach = { k: 'jaw' + no, hand: 'give' };
      return true;
    },
    strike(n) {
      const q = gates.find((x) => x.bell); if (!q || Math.abs(late(q)) > 0.42 * n.ease) return; drop(n, q); if (Math.abs(u - q.u) > W + 1.2) { n.punish(0.7); n.say(tr('Missed the ring!')); return; }
      told++; n.chip(0.048); well(n, 4); n.jin(8); n.posture(14); n.slow(0.5, 0.3); n.fx('gold.ring', 1.6); n.say([tr("We're here!"), tr("It's pretending."), tr("No, really. We're here!"), tr('One more block?'), tr('Thanks! Go home!'), tr("It's not leaving.")][(told - 1) % 6]!);
    },
  };
});

/** Fog Machine：没有雾了。三团亮光认影子；把它带进云影里歇着；它跳起来，影子先落 */
const tianqing = lord([0.33, 0.33, 0.34], () => {
  let e = -1, q = 2.6, no = 0, F: V2 = [0, -1], L = 18, slot = [0, 1, 2], aim = -1, acc = 0; let th = 0, cr = 0, cv = 1.2, turn = 3, dull = 0, wait = 0, mv = 7; let hop = 0, a = 1, b = 0, done = false, flew = 0;
  const place = (n: Named, s: number, y: number) => spot(n, F, (s - 1) * 10, L + (s === 1 ? 6 : 0), y), start = (n: Named) => { e = 0; no++; F = frame(n); L = clamp(n.S.dh, 15, 21); };
  const off = (n: Named) => { e = -1; q = Math.max(q, 3); n.noMark('*'); n.noEcho('*'); };
  /** 一段：哪团亮光底下有影子 */
  const seek = (n: Named, dt: number, inp: FightInput) => {
    if (e < 0) { if (n.idle && (q -= dt) <= 0) { start(n); slot = n.rng.shuffle([0, 1, 2]); aim = -1; acc = 0; n.say(no < 3 ? tr('Spot the shadow!') : tr('Find the shadow!')); n.fx('gold.burst', 0.7); } return false; }
    hold(n); e += dt; const T = 1.1, lim = 2.7 * n.ease, open = e > T, real = slot[0]!; lead(n, place(n, real, -7), 3.4, dt); n.S.b.pull = 0.42;
    for (let s = 0; s < 3; s++) { const p = place(n, s, -1.1); n.echo('g' + s, { len: n.fish.inst.len * 0.5, ...p, yaw: Math.atan2(-F[0], -F[1]) + 1.3, a: 0.9 * clamp(e / 0.7), tint: 'glow', speed: 0.6 }); n.mark('r' + s, { kind: 'ring', x: p.x, y: 0.05, z: p.z, r: 5, a: open ? 0.6 : 0.2, hue: 'white', v: open ? clamp(1 - (e - T) / lim) : 1 }); }
    const p = place(n, real, 0.03); n.mark('sh', { kind: 'disc', ...p, r: 4.2, a: 0.85 * clamp((e - 0.4) * 2), hue: 'ink' });
    if (open) { n.st.coach = { k: 'f' + no, lean: D3[real]!, keep: [0.45, 0.65] }; const k = D3.findIndex((d) => aims(inp, d)); if (k !== aim) { aim = k; acc = 0; } if (k >= 0) acc += dt; }
    if (acc >= 0.55 || e > T + lim) { if (acc >= 0.55 && aim === real) { n.chip(0.05); n.posture(16); n.jin(9); well(n, 4); n.fx('gold.ring', 1.2); n.say(n.rng.pick([tr('There you are!'), tr('Found you!'), tr('Hi there.')])); } else { n.punish(1); n.say(aim >= 0 && acc >= 0.55 ? tr('No shadow there!') : tr('Too slow!')); n.fx('gold.burst', 1.2); } off(n); q = n.rng.range(4.2, 6); }
    return true;
  };
  /** 二段：云影在水上走，把它带进去。它晒得发蒙，自己找不着 */
  const shade = (n: Named, dt: number, inp: FightInput) => {
    const S = n.S, D = Math.max(6, S.dh), at = Math.atan2(-S.hx, -S.hz); if (cr <= 0 && (wait -= dt) <= 0) { no++; const s = n.rng.chance(0.5) ? 1 : -1; cr = 7.5; th = at - (s * 9) / D; cv = -s * n.rng.range(0.6, 1.2); turn = n.rng.range(3, 5); n.say(no < 3 ? tr('Into the shade!') : tr('Another cloud!')); }
    if (cr > 0) { if ((turn -= dt) <= 0) { turn = n.rng.range(2.6, 4.4); cv = -Math.sign(cv) * n.rng.range(0.9, 2); } th -= (cv * dt) / D; const du = wrapPi(at - th) * D, inside = Math.abs(du) < cr * 0.8 + 0.8 * n.ease; cr -= (inside ? 0.42 : 0.2) * dt; const p = spot(n, [-Math.sin(th), -Math.cos(th)], 0, D, 0.03); n.mark('sh', { kind: 'disc', ...p, r: Math.max(0.5, cr), a: 0.8, hue: 'ink' }); n.mark('edge', { kind: 'ring', ...p, r: Math.max(0.5, cr), a: inside ? 0.8 : 0.4, hue: inside ? 'blue' : 'white' });
      if (!S.run) n.st.coach = { k: `c${no}.${Math.floor(n.t / 2.6)}`, lean: [clamp(du / 2.2, -1, 1), 0], keep: [0.45, 0.66] }; n.vul = inside ? 1.15 : 0.15; if (inside) { dull = Math.max(0, dull - dt * 2); n.chip(0.0068 * dt, 'shade'); well(n, 0.6 * dt); } else if (!S.run) dull += dt; if (cr < 2.6) { cr = 0; wait = 1.1; n.noMark('sh'); n.noMark('edge'); } } else { n.vul = 0.15; }
    n.gauge('dull', tr('Sunburn'), 'bar', clamp(dull / (5 * n.ease)), 1, { warn: dull > 3 }); if (dull > 5 * n.ease) { dull = 0; n.punish(0.9); n.say(tr('Too much sun!')); n.fx('gold.burst', 1.2); }
    if (S.run || n.busy > 0) return false; if ((mv -= dt) <= 0) { mv = n.rng.range(6.5, 9); if (n.play(n.rng.pick<MoveId>(['wrap', 'deadweight', 'cut', 'wallcling']))) return false; }
    const f = n.fish; S.b.lat = inp.lean[0] * 5.6 + 1.2 * Math.sin(n.t * 0.8); S.b.pull = 0.46 + 0.05 * Math.sin(n.t * 1.7); S.b.vert = clamp((-2.4 - f.y) * 0.8, -1.5, 1.5); S.b.agil = 3; return true;
  };
  /** 三段：跃起之前，影子已经在落点等着了 */
  const leaps = (n: Named, dt: number) => {
    if (e < 0) { if (n.idle && (q -= dt) <= 0) { start(n); hop = 0; a = 1; b = n.rng.pick([0, 2]); done = false; flew = 0; n.say(no < 3 ? tr('Follow the shadow!') : tr('Jumping again!')); } return false; }
    hold(n); e += dt; const f = n.fish, tell = hop ? 0.8 : 1.4, air = 1.2, W = 0.38 * n.ease, tt = tell + air - e, A = place(n, a, 0), B = place(n, b, 0); n.S.b.pull = 0.36;
    if (e < tell) { lead(n, { ...A, y: lerp(-4, -0.4, e / tell) }, 5, dt); if (e > tell * 0.5) n.S.b.anim = 'rise'; } else if (tt > 0) { if (!flew) { flew = 1; n.sim.emit({ k: 'jump', size: 3.4 }); n.sim.emit({ k: 'splash', size: 3, x: f.x, z: f.z }); } const x = (e - tell) / air; f.x = lerp(A.x, B.x, x); f.z = lerp(A.z, B.z, x); f.y = 26 * x * (1 - x); f.yaw = dampAngle(f.yaw, Math.atan2(-(B.x - A.x), -(B.z - A.z)), 6, dt); n.S.b.anim = 'leap'; n.S.b.pull = 0.22; } else { if (flew < 2) { flew = 2; n.sim.emit({ k: 'splash', size: 4, x: B.x, z: B.z }); } lead(n, { ...B, y: -3 }, 5, dt); }
    n.mark('sh', { kind: 'disc', ...B, y: 0.03, r: 4.4, a: 0.85 * clamp(e / 0.4), hue: 'ink' }); n.mark('ring', { kind: 'ring', ...B, y: 0.05, r: 5.4, a: done ? 0.2 : 0.9, hue: tt < W ? 'gold' : 'white', v: clamp(tt / (tell + air)) }); if (!done) n.st.coach = { k: `h${no}.${hop}`, lean: D3[b]!, keep: [0.35, 0.6], at: n.s.t + tt, win: 0.3 };
    if (tt < -W || (done && tt < -0.2)) { if (!done) { n.punish(0.8); n.say(tr('Too late!')); } hop++; a = b; b = n.rng.pick([0, 1, 2].filter((x) => x !== a)); e = 0; done = false; flew = 0; if (hop >= 3) { off(n); q = n.rng.range(5, 7); } }
    return true;
  };
  return {
    enter(n, i) { e = -1; q = 3; no = 0; cr = 0; wait = 1.4; dull = 0; mv = 9; n.vul = i === 1 ? 0.15 : 0.55; n.say([tr('No fog today!'), tr('Find it shade!'), tr('Watch the water!')][i]!, 4.2); }, off,
    step: (n, dt, inp) => (n.phase === 0 ? seek(n, dt, inp) : n.phase === 1 ? shade(n, dt, inp) : leaps(n, dt)),
    strike(n) { if (n.phase !== 2 || e < 0 || done) return; const tt = (hop ? 0.8 : 1.4) + 1.2 - e; if (tt > 0.38 * n.ease) return; done = true; if (aims(n.S.inp, D3[b]!, 0.75)) { n.chip(0.032); n.posture(12); n.jin(6); well(n, 2.5); n.fx('ink.ring', 1.4); n.slow(0.5, 0.25); if (hop === 2) n.say(tr('Perfect landing!')); } else { n.punish(0.8); n.say(tr('Wrong shadow!')); } },
  };
});

/** Overdrive：你一收一放就是拉风箱，磨出来的热够它暖着。风来了替它挡，烟囱喷了就去借火 */
const lengzao = lord([0.33, 0.33, 0.34], () => {
  let F = 0.42, force = 0, hand = 0, st = 0, beat = 0, sw = 1, no = 0, chill = 0; let g = -1, gq = 6, gs = 1; let e = -1, vq = 4, lane = 1, cnt = 1, vno = 0, done = false, base: V2 = [0, -1], L = 16;
  const off = (n: Named) => { e = -1; g = -1; vq = Math.max(vq, 3); n.noMark('v*'); n.noMark('w*'); }, vent = (n: Named, s: number) => spot(n, base, (s - 1) * 9, L + (s === 1 ? 5 : 0), 0.05);
  return {
    enter(n, i) { force ||= n.S.forceB; n.S.forceB = force * 0.82; F = Math.max(F, 0.4); g = -1; e = -1; gq = 5; vq = 4; chill = 0; n.say([tr('Reel, Give, repeat!'), tr('Block the wind!'), tr('Borrow some fire!')][i]!, 4.6); }, off,
    step(n, dt, inp) {
      const S = n.S, f = n.fish, i = n.phase; n.vul = F < 0.16 ? 0.08 : F < 0.42 ? 0.45 : 1.1; n.gauge('fire', tr('Fire'), 'bar', F, 1, { warn: F < 0.25 || F > 0.94 });
      n.mark('fire', { kind: 'disc', x: f.x, y: 0.03, z: f.z, r: 2 + 5 * F, a: 0.2 + 0.6 * F, hue: F < 0.25 ? 'ink' : 'red' }); n.mark('bel', { kind: 'ring', x: f.x, y: 0.05, z: f.z, r: 4.5 + 2.6 * (hand > 0 ? 1 - clamp(st) : clamp(st)), a: 0.55, hue: 'gold' }); if (S.run) { if (e >= 0 || g >= 0) off(n); return false; }
      // 风箱：换一次手算一口气，太碎不算，憋久了也不算
      const h = inp.reel ? 1 : inp.give ? -1 : 0; if (h && h !== hand) { if (hand && st >= 0.42 && st <= 2.1) { F = Math.min(1, F + 0.135); n.chip(0.0035, 'bellows'); if (hand > 0) n.fx('fire.ring', 0.4 + F * 0.5); } hand = h; st = 0; } st += dt; F = Math.max(0, F - (0.058 + (st > 2.4 ? 0.05 : 0)) * dt); if ((beat += dt) > 1.02) { beat = 0; sw = -sw; no++; }
      n.gauge('bel', tr('Bellows'), 'turn', (hand > 0) === st < 0.9 ? 0 : 1, 2, { chars: [HAND.reel, HAND.give] }); if (F > 0.96) { S.state.line.heat = Math.max(S.state.line.heat, 0.22); if (st < dt * 2) n.say(tr('Too hot! Rest!')); }
      chill = Math.max(0, chill - dt); if (F < 0.05 && chill <= 0 && n.busy <= 0) { chill = 6; F = 0.24; n.punish(0.9); n.mend(0.015); n.say(tr('It went out!')); n.fx('ice.burst', 0.8); }
      const T = n.line.tension; n.st.coach = F > 0.86 ? { k: 'hot' + Math.floor(n.t), keep: [0.45, 0.66] } : { k: 'b' + no, hand: T > 0.86 ? 'give' : T < 0.14 || sw > 0 ? 'reel' : 'give' };
      // 冷风
      if (i === 1) { if (g < 0) { if (n.idle && (gq -= dt) <= 0) { g = 0; gs = n.rng.chance(0.5) ? 1 : -1; n.say(gs > 0 ? tr('Wind, right side!') : tr('Wind, left side!')); n.fx('wind.beam', 1); } } else { hold(n); g += dt; const w = 3.4, on = g > 0.8, ok = tilt(inp) === gs; for (let k = 0; k < 3; k++) { const x = ((g * 0.55 + k / 3) % 1) * 16; n.mark('w' + k, { kind: 'gust', x: f.x - S.hz * gs * (16 - x) - S.hx * (k * 3 - 3), y: 0.6, z: f.z + S.hx * gs * (16 - x) - S.hz * (k * 3 - 3), r: 5, yaw: Math.atan2(-S.hz * gs, S.hx * gs), a: ok ? 0.35 : 0.9, hue: 'blue' }); }
        n.st.coach.lean = [gs, 0]; n.st.coach.k += 'w'; if (on) { if (ok) { n.chip(0.0085 * dt, 'lee'); well(n, 0.9 * dt); } else F = Math.max(0, F - (0.2 / n.ease) * dt); } if (g > w) { g = -1; gq = n.rng.range(4.5, 6.5); n.noMark('w*'); if (F > 0.4) n.say(tr('Blocked it!')); } } }
      // 借火
      if (i === 2) { if (e < 0) { if (n.idle && (vq -= dt) <= 0) { e = 0; vno++; cnt = n.rng.int(2, 3); lane = n.rng.int(0, 2); done = false; base = frame(n); L = clamp(S.dh, 13, 18); } else return false; }
        hold(n); e += dt; const lead0 = 1.55, W = 0.36 * n.ease, tt = lead0 - e; for (let s = 0; s < 3; s++) n.mark('v' + s, { kind: 'post', ...vent(n, s), r: 2.4, a: 0.8, hue: s === lane ? 'red' : 'ink' }); n.mark('vr', { kind: 'ring', ...vent(n, lane), r: 3.6, a: done ? 0.2 : 0.95, hue: tt < W ? 'gold' : 'red', v: clamp(tt / lead0) });
        if (tt <= 0 && tt > -dt) n.fx('fire.beam', 1.4, vent(n, lane)); if (tt <= 0) n.mark('vb', { kind: 'beam', ...vent(n, lane), r: 1.6, a: clamp(1 + tt * 1.6), hue: 'red', v: 1 }); if (!done) n.st.coach = { k: `v${vno}.${cnt}`, lean: D3[lane]!, keep: [0.45, 0.65], at: n.s.t + tt, win: 0.3 };
        if (tt < -W - 0.1) { if (!done) { F = Math.max(0, F - 0.1); n.punish(0.75); n.say(tr('Face full of ash.')); } e = 0; done = false; n.noMark('vb'); const was = lane; lane = n.rng.pick([0, 1, 2].filter((x) => x !== was)); if (--cnt <= 0) { off(n); vq = n.rng.range(4.5, 6.5); } }
        S.b.lat = inp.lean[0] * 3; S.b.pull = 0.45; S.b.vert = clamp((-2 - f.y) * 0.8, -1.5, 1.5); return true; }
      return false;
    },
    judged(n) { n.hush(3.4 * n.ease); }, // 招与招之间，得够拉几下风箱
    strike(n) { if (n.phase !== 2 || e < 0 || done || 1.55 - e > 0.36 * n.ease) return; done = true; if (aims(n.S.inp, D3[lane]!, 0.75)) { F = Math.min(0.95, F + 0.24); n.chip(0.034); n.posture(10); n.jin(6); well(n, 3); n.fx('fire.burst', 1.2); n.say(n.rng.pick([tr('Got some!'), tr('A bit warmer.'), tr('Ate a spark.')])); } else { n.punish(0.75); n.say(tr('Wrong chimney!')); } },
  };
});

/** Heavy Metal：小小一只，套着两层新船。掰钉子，不许敲；壳卸完了，轮到它来敲你的船：有人吗 */
const xinke = lord([0.34, 0.32, 0.34], () => {
  const HULL = [44, 27], GAP = 0.56; let ang = 0, spin = 1, held = 0, e = -1, q = 3, no = 0, sore = 0, pops = 0, force = 0; let ask = 2, cnt = 0, lastK = 0, base: V2 = [0, -1], sd = 1;
  const off = (n: Named) => { e = -1; held = 0; q = Math.max(q, 2.6); n.noMark('n*'); n.noMark('k*'); n.noGauge('knock'); }, start = () => 0.7 + ask * GAP + 0.1; // 它问完，轮到你答
  return {
    enter(n, i) { e = -1; held = 0; q = 3.2; no = pops = 0; force ||= n.S.forceB; n.S.forceB = force * [1.08, 0.95, 0.82][i]!; n.vul = [0.36, 0.36, 0.75][i]!; n.guard = [0.6, 0.75, 1][i]!; n.say([tr('A brand-new ship!'), tr('Another ship inside!'), tr('It likes yours!')][i]!, 4.4); if (i) n.fx('wood.shatter', 2); }, off,
    late(n) { const f = n.fish, h = HULL[n.phase]; if (!h) return; n.echo('hull', { sp: 'heavymetal', len: h, x: f.x, y: f.y, z: f.z, yaw: f.yaw, roll: f.roll, a: 1, speed: 0.5 }); n.gauge('hull', n.phase ? tr('Small ship') : tr('Big ship'), 'bar', n.partLeft, 1); },
    step(n, dt, inp) {
      const i = n.phase, f = n.fish; sore = Math.max(0, sore - dt); if (n.S.run) { if (e >= 0) off(n); return false; }
      if (i < 2) n.st.coach = { k: `wet${i}.${no}`, quiet: true }; // 漆没干：头两段从头到尾别敲
      if (e < 0) { if (!n.idle || (q -= dt) > 0) return false; e = held = cnt = lastK = 0; no++; spin = n.rng.chance(0.5) ? 1 : -1; if (i < 2) { const was = ang; do ang = n.rng.int(0, 4) * (Math.PI / 4); while (Math.abs(ang - was) < 0.1); n.say(no < 3 ? (i ? tr('Follow that nail!') : tr('Loose nail! Lean!')) : tr('Another loose one!')); } else { ask = no < 3 ? no + 1 : n.rng.int(2, 4); base = frame(n); sd = spin; n.say(TT`${ask} knocks! Anyone?`, 4.4); } }
      hold(n); e += dt; if (i < 2) {
        if (i) ang += spin * 0.95 * dt; const d: V2 = [Math.cos(ang), Math.sin(ang)], R = HULL[i]! * 0.2, [rx, rz] = n.right, need = i ? 1.8 : 1.05, lim = (i ? 5.6 : 3.5) * n.ease, on = aims(inp, d, i ? 0.7 : 0.8) && n.line.tension > 0.56 - (n.ease - 1) * 0.15; held = on ? held + dt : Math.max(0, held - dt * 0.4);
        const p = { x: f.x + rx * d[0] * R, y: 1.2 + (d[1] + 0.3) * R * 0.45, z: f.z + rz * d[0] * R }; n.mark('n.p', { kind: 'post', ...p, r: 1.8 + clamp(held / need) * 1.6, a: 0.95, hue: 'gold' }); n.mark('n.r', { kind: 'ring', ...p, r: 2.4, a: 0.8, hue: on ? 'gold' : 'white', v: clamp(held / need) }); n.st.coach = { k: `n${no}.${Math.floor(e / 1.9)}`, lean: d, keep: [0.68, 0.84], quiet: true };
        if (held >= need) { pops++; n.chip(i ? 0.06 : 0.056); n.posture(12); n.jin(8); well(n, 3); n.fx('iron.burst', 1.2, p); n.fx('wood.burst', 1.4); n.say([tr('Bang! One plank.'), tr('Another plank!'), tr("It's covering up."), tr("It's wobbling!"), tr('Nearly off!')][(pops - 1) % 5]!); off(n); q = n.rng.range(3.6, 5); } else if (e > lim) { n.punish(0.9); n.say(tr('Pushed right back.')); off(n); q = n.rng.range(3.4, 4.6); } return false;
      }
      const T0 = start(), end = T0 + (ask * 0.62 + 1) * n.ease; lead(n, spot(n, base, sd * 3.2, 9, -1), 3, dt); n.S.b.pull = 0.42; n.S.b.anim = e < T0 ? 'cling' : 'swim';
      for (let k = 0; k < ask; k++) { const at = 0.7 + k * GAP, on = e >= at; if (on && e - dt < at) { n.fx('wood.ring', 1, spot(n, base, sd * 1.6, 2)); n.S.vibK = 1; } n.mark('k' + k, { kind: 'glyph', ...spot(n, base, (k - (ask - 1) / 2) * 2.4, 5, 3), r: 1, a: on ? 0.95 : 0, hue: k < cnt ? 'gold' : 'white', ch: k < cnt ? tr('HERE') : tr('KNOCK') }); if (on && e - at < 0.5) n.mark('k.r', { kind: 'ring', ...spot(n, base, sd * 1.4, 1.5), r: 1 + (e - at) * 6, a: 0.9 - (e - at) * 1.8, hue: 'white' }); }
      n.gauge('knock', tr('Answer'), 'pips', Math.min(cnt, ask), ask, { warn: cnt > ask }); const t0 = T0 + 0.3, j = Math.max(0, Math.ceil((e - t0 - 0.08) / GAP)); n.st.coach = j < ask ? { k: `k${no}.${j}`, lean: [0, 0], keep: [0.45, 0.65], at: n.s.t + t0 + j * GAP - e, win: 0.12 } : { k: `kq${no}`, lean: [0, 0], keep: [0.45, 0.65], quiet: true };
      if (e > end || (cnt >= ask && e - lastK > 0.65)) { const bad = Math.abs(cnt - ask); if (!bad) { n.chip(0.056); n.posture(20); n.jin(10); well(n, 5); f.open = 1.8; n.fx('gold.ring', 1.3); n.say(n.rng.pick([tr("Somebody's home!"), tr('Hello!'), tr('Right number!')])); } else if (bad === 1) { n.chip(0.022); n.say(tr('One off. Recount!')); } else { n.punish(1); n.say(cnt ? tr('Wrong number!') : tr('Nobody home? Crunch.')); n.fx('wood.shatter', 1); } off(n); q = n.rng.range(4.2, 5.8); }
      return true;
    },
    strike(n) { if (n.S.run) return; if (n.phase === 2) { if (e >= start() - 0.05) { cnt++; lastK = e; n.fx('wood.ring', 0.8, spot(n, base, 0, 1)); } return; } if (sore <= 0) { sore = 3; held = 0; n.punish(0.4); n.say(tr('Wet paint!')); n.fx('wood.ring', 1); } },
  };
});

/** Kickdrum：前一声虚，后一声才是雷。后来虚实看脚的颜色；再后来它学走路，你陪它走 */
const liangzhi = lord([0.33, 0.33, 0.34], () => {
  interface Stomp { at: number; foot: -1 | 1 | 0; kind: 'fake' | 'real' | 'step'; acc: number; out?: boolean }
  let L: Stomp[] = [], e = -1, q = 3, no = 0, good = 0; const off = (n: Named) => { e = -1; L = []; q = Math.max(q, 3); n.noMark('*'); };
  const toe = (n: Named, s: number): P3 => { const f = n.fish, [rx, rz] = n.right; return { x: f.x + rx * s * 5 - n.S.hx * 5, y: 0.05, z: f.z + rz * s * 5 - n.S.hz * 5 }; };
  return {
    enter(n, i) { e = -1; L = []; q = 3; no = 0; n.vul = 0.55; n.say([tr("First boom's fake!"), tr('Blue means boom!'), tr('Follow its fins!')][i]!, 4.6); }, off,
    step(n, dt, inp) {
      const i = n.phase, S = n.S, f = n.fish; if (S.run) { if (e >= 0) off(n); return false; }
      if (e < 0) { if (!n.idle || (q -= dt) > 0) return false; e = 0; no++; good = 0; L = []; let t = 1.5; const add = (foot: Stomp['foot'], kind: Stomp['kind'], gap: number) => { L.push({ at: t, foot, kind, acc: 0 }); t += gap; }, s0 = n.rng.chance(0.5) ? 1 : -1;
        if (i === 0) for (let k = 0; k < 2; k++) { add(-1, 'fake', 1.3); add(1, 'real', 1.6); } else if (i === 1) { const w = n.rng.shuffle<Stomp['kind']>(['real', 'fake', n.rng.pick(['real', 'fake']), n.rng.pick(['real', 'fake'])]); w.forEach((k, j) => add(j % 2 ? s0 : (-s0 as -1 | 1), k, 1.25)); } else { const m = Math.min(7, 3 + no), g = Math.max(0.98, 1.24 - no * 0.04); for (let k = 0; k < m; k++) add(k % 2 ? s0 : (-s0 as -1 | 1), 'step', g); t += 0.3; add(0, 'real', 1); }
        if (no === 1) n.say([tr('Blue? Hands off!'), tr("Watch. Don't listen!"), tr('Left fin? Left!')][i]!); }
      hold(n); e += dt; S.b.pull = 0.44; S.b.vert = clamp((-1.8 - f.y) * 0.8, -1.5, 1.5); S.b.lat = 0; S.b.anim = 'swim'; const up = [0, 0], col: ('white' | 'blue')[] = ['white', 'white']; let last = 0;
      L.forEach((x, j) => {
        const tt = x.at - e, lift = tt > 0 ? clamp((0.85 - tt) / 0.5) : 0, both = x.foot === 0; for (const s of [-1, 1] as const) if (both || x.foot === s) { const k = s < 0 ? 0 : 1; if (lift > up[k]!) { up[k] = lift; col[k] = x.kind === 'real' ? 'blue' : 'white'; } }
        if (tt <= 0 && tt > -dt) { S.vibK = 1; n.fx(x.kind === 'real' ? 'thunder.burst' : 'water.ring', x.kind === 'real' ? 1.5 : 0.8, toe(n, x.foot)); } if (tt <= 0 && tt > -0.75) { n.mark('r' + j, { kind: 'ring', ...toe(n, x.foot), r: 1.5 - tt * 17, a: 0.9 + tt * 1.2, hue: x.kind === 'real' ? 'blue' : 'white' }); if (x.kind !== 'step') S.b.anim = 'slam'; } else if (tt < 0) n.noMark('r' + j);
        if (x.kind === 'step' && Math.abs(tt) < 0.9) { if (tt > 0) S.b.lat = x.foot * 2.4; n.mark('s' + j, { kind: 'ring', ...toe(n, x.foot), r: 2.8, a: x.out ? 0.15 : 0.9, hue: Math.abs(tt) < 0.33 * n.ease ? 'gold' : 'white', v: clamp(tt / 0.9) }); } else n.noMark('s' + j);
        last = x.at; if (x.out) return; const next = L.find((y) => !y.out) === x;
        if (x.kind === 'real') { if (tt < 0.02 && !quiet(inp)) x.acc += dt; if (next && tt < 0.62) n.st.coach = { k: `r${no}.${j}`, hand: 'free' }; if (x.acc > 0.13 * n.ease) { x.out = true; n.punish(1.05); n.say([tr('Real! Hands off!'), tr('That was blue!'), tr('Both? Hands off!')][i]!); n.fx('thunder.shatter', 1); } else if (tt < -0.42) { x.out = true; n.chip([0.024, 0.026, 0.02][i]!); well(n, 2.5); n.jin(4); f.open = Math.max(f.open ?? 0, 1.1); if (i === 2) { const m = L.length - 1; if (good >= m * 0.75) { n.chip(0.034); n.posture(22); n.say(n.rng.pick([tr('Nice walking!'), tr('Checking its fins.'), tr('One more lap!')])); } } } }
        else if (x.kind === 'fake') { if (tt < 0.6 && inp.reel) x.acc += dt; if (next && tt < 0.95) n.st.coach = { k: `f${no}.${j}`, hand: 'reel' }; if (tt < -0.05) { x.out = true; if (x.acc > 0.22) { n.chip(0.013); n.posture(6); } else if (j < 2) n.say(tr('Fake. Reel!'), 2); } }
        else { if (next && tt < 0.95) n.st.coach = { k: `s${no}.${j}`, lean: [x.foot, 0], keep: [0.42, 0.62], at: n.s.t + tt, win: 0.28 }; if (tt < -0.33 * n.ease) { x.out = true; n.punish(0.36); n.say(tr('Missed a step.')); } }
      });
      for (const k of [0, 1]) n.mark('f' + k, { kind: 'post', ...toe(n, k ? 1 : -1), r: 0.9 + 3 * up[k]!, a: 0.95, hue: up[k]! > 0 ? col[k]! : 'ink' }); if (e > last + 0.8) { off(n); q = n.rng.range(4, 5.6); } return true;
    },
    strike(n) { if (n.phase !== 2 || e < 0) return; const x = L.find((y) => y.kind === 'step' && !y.out && Math.abs(y.at - e) < 0.33 * n.ease); if (!x) return; x.out = true; if (tilt(n.S.inp) === x.foot) { good++; n.chip(0.0125); n.jin(3); well(n, 0.8); n.fx('gold.ring', 0.7, toe(n, x.foot)); } else { n.punish(0.36); n.say(tr('Wrong fin!')); } },
  };
});

/** Mirrorball：你起个音稳住，它就学会一个；学会了便唱旧相识的调子；末了把月亮一颗颗抛给你接 */
const kaikou = lord([0.34, 0.32, 0.34], () => {
  const C = [0.3, 0.42, 0.54, 0.66, 0.78], PAST: [SpeciesId, MoveId, number][] = [['gulliver', 'ram', 18], ['fogmachine', 'leap', 20], ['overdrive', 'gulp', 18], ['heavymetal', 'suction', 20], ['kickdrum', 'drum', 22], ['harpfish', 'chord', 6]];
  let lit: boolean[] = [], hum = 0.4, pick = -1, cur = -1, acc = 0, open = 0, mv = 9, late = 0, laps = 0; let e = -1, q = 3, no = 0, order: number[] = [], who = -1, sung = 0, F: V2 = [0, -1], M: { at: number; lane: number; out?: boolean }[] = [], got = 0;
  const off = (n: Named) => { e = -1; who = -1; q = Math.max(q, 2.6); n.noEcho('*'); n.noMark('*'); }, cup = (n: Named, l: number, y = 0.05) => spot(n, F, (l - 1) * 5.5, l === 1 ? 8 : 5, y), sing = (n: Named, j: number) => n.sim.emit({ k: 'sing', i: j, note: Math.round(((C[j]! * 24 - 12) / 12) * 5) });
  const five = (n: Named, on: (j: number) => boolean, hot: number, k: number) => { const f = n.fish, [rx, rz] = n.right; for (let j = 0; j < 5; j++) { const o = (j - 2) * 4.6, p = { x: f.x + rx * o, y: 3 + (2 - Math.abs(j - 2)) * 1.1, z: f.z + rz * o }; n.mark('m' + j, { kind: 'lamp', ...p, r: 1.1, a: on(j) ? 1 : j === hot ? 0.5 + 0.4 * k : 0.28, hue: on(j) ? 'gold' : 'white' }); if (j === hot && !on(j)) n.mark('mr', { kind: 'ring', ...p, r: 1.9, a: 0.85, hue: 'gold', v: clamp(k) }); } if (hot < 0 || on(hot)) n.noMark('mr'); };
  /** 一段：弦稳在哪个音上，哪个月亮就亮 */
  const teach = (n: Named, dt: number) => {
    if (open > 0) { open -= dt; n.vul = 1.4; n.S.b.anim = 'open'; if (open <= 0) { lit = []; pick = -1; n.vul = 0.42; n.say(laps === 1 ? tr('Hum that note!') : tr('It picks again!')); } five(n, () => true, -1, 0); return false; } if (n.S.run) return false;
    if ((mv -= dt) <= 0 && acc <= 0 && n.idle) { mv = n.rng.range(8, 11); if (n.play(n.rng.pick<MoveId>(['song', 'pulse', 'shock', 'sweep']))) return false; } const S = n.S, T = (hum = damp(hum, n.line.tension, 4.5, dt)); n.hush(1.4); n.safe(); n.plant(15); S.b.hold = true; S.b.even = true; S.b.rate = 0.34; S.b.anim = 'sing'; S.anchorT = Math.max(S.anchorT, 0.1);
    const tol = 0.056 * (1 + (n.ease - 1) * 0.12), j = C.findIndex((c) => Math.abs(T - c) < tol); if (j !== cur) { cur = j; acc *= 0.35; } if (laps && (pick < 0 || lit[pick])) { const u = [0, 1, 2, 3, 4].filter((k) => !lit[k]); pick = n.rng.pick(u.filter((k) => Math.abs(k - cur) > 1).length ? u.filter((k) => Math.abs(k - cur) > 1) : u); acc = late = 0; } if (j >= 0 && !lit[j] && (!laps || j === pick) && n.busy <= 0) acc += dt; late += dt; let t = -1; for (let k = 0; k < 5; k++) if (!lit[k] && (t < 0 || Math.abs(C[k]! - T) < Math.abs(C[t]! - T) - 0.03)) t = k; if (cur >= 0 && !lit[cur]) t = cur; if (laps) t = pick; n.st.coach = { k: `t${laps}.${t}.${Math.floor(late / 3)}`, lean: [0, 0], keep: [C[t]! - 0.1, C[t]! + 0.03] };
    if (acc >= 1.05) { lit[j] = true; acc = late = 0; sing(n, j); n.chip(laps ? 0.021 : 0.015); n.posture(7); n.jin(5); well(n, 2); const m = lit.filter(Boolean).length; n.fx('sound.ring', 0.8 + m * 0.1); n.say([tr('One note!'), tr('Two notes!'), tr('Three notes!'), tr('One to go!'), tr('It sings!')][m - 1]!); if (m === 5) { open = 4.5; laps++; n.posture(18); n.chip(0.022); n.fx('gold.ring', 2); } }
    n.gauge('tone', tr('Learned'), 'pips', lit.filter(Boolean).length, 5); five(n, (k) => !!lit[k], laps ? pick : cur, laps && cur !== pick ? 1 : acc / 1.05); if (late > 8.5 * n.ease) { late = 0; n.punish(0.9); n.say(tr("It's still waiting!")); } return true;
  };
  /** 二段：它把听过的调子都学给你听，学谁像谁 */
  const mimic = (n: Named, dt: number) => {
    n.hush(1.4); const f = n.fish; if (who >= 0) { const P = PAST[who]!, [rx, rz] = n.right, g = n.st.echoes.find((x) => x.k === 'g'); n.echo('g', { sp: P[0], len: P[2], x: f.x + rx * 7, y: f.y + 1, z: f.z + rz * 7, yaw: f.yaw, a: Math.min(0.75, (g?.a ?? 0) + dt), tint: 'ink', speed: 1 }); if (e >= 0 && (e += dt) > 1.1) { if (n.play(P[1])) e = -1; else if (e > 3) off(n); } return false; }
    if (n.idle && (q -= dt) <= 0) { if (!order.length) order = n.rng.shuffle(PAST.map((_, k) => k)); who = order.pop()!; e = 0; no++; { const w = SPECIES_MAP.get(PAST[who]![0])!.name; n.say(no === 1 ? TT`New song! By ${w}!` : TT`By ${w}!`); }; sing(n, no % 5); n.S.b.anim = 'open'; } return false;
  };
  /** 三段：从前它急着去接月亮，现在抛给你接 */
  const toss = (n: Named, dt: number, inp: FightInput) => {
    if (open > 0) { open -= dt; n.vul = open > 0 ? 1.5 : 0.5; } if (n.S.run) { if (e >= 0) off(n); return false; }
    if (e < 0) { if (!n.idle || (q -= dt) > 0) return false; e = 0; no++; got = 0; F = frame(n); M = []; let t = 2, was = -1; const m = Math.min(7, 4 + Math.floor(no / 2)); for (let k = 0; k < m; k++) { const lane = n.rng.pick([0, 1, 2].filter((x) => x !== was)); M.push({ at: t, lane }); was = lane; t += Math.max(0.92, 1.25 - no * 0.05); } n.say(no < 3 ? tr('Catch the moons!') : tr('Catch!')); }
    hold(n); e += dt; const f = n.fish; n.S.b.pull = 0.44; n.S.b.lat = 0; n.S.b.vert = clamp((-1.2 - f.y) * 0.8, -1.5, 1.5); n.S.b.anim = 'open'; const next = M.find((x) => !x.out);
    for (let l = 0; l < 3; l++) n.mark('c' + l, { kind: 'ring', ...cup(n, l), r: 2, a: next?.lane === l && next.at - e < 1.5 ? 0.95 : 0.25, hue: next?.lane === l ? 'gold' : 'white', v: next?.lane === l ? clamp((next.at - e) / 1.5) : 1 });
    M.forEach((x, k) => { const tt = x.at - e; if (x.out || tt > 1.5) return; const s = clamp(1 - tt / 1.5), p = cup(n, x.lane); n.mark('b' + k, { kind: 'lamp', x: lerp(f.x, p.x, s), y: 1.4 + 26 * s * (1 - s), z: lerp(f.z, p.z, s), r: 1, a: 1, hue: 'gold' }); if (x === next) n.st.coach = { k: `c${no}.${k}`, lean: D3[x.lane]!, keep: [0.45, 0.65] };
      const got1 = tt < 0.16 && aims(inp, D3[x.lane]!, 0.75); if (got1 || tt < -0.2 * n.ease) { x.out = true; n.noMark('b' + k); if (got1) { got++; sing(n, k % 5); n.chip(0.0125); n.jin(2); well(n, 0.8); n.fx('gold.ring', 0.7, p); } else { n.punish(0.42); n.say(tr('Splash. Dropped one.')); n.sim.emit({ k: 'splash', size: 0.8, x: p.x, z: p.z }); } } });
    if (!next) { if (got === M.length) { n.chip(0.026); n.posture(18); open = 3; n.say(tr('Caught them all!')); } off(n); q = n.rng.range(4.4, 6); } return true;
  };
  return {
    enter(n, i) { lit = []; open = acc = late = e = 0; e = who = cur = -1; q = i === 1 ? 2.6 : 3.4; no = sung = 0; mv = 12; n.vul = [0.42, 0.55, 0.5][i]!; n.say([tr('Hum a note!'), tr('Songs you know!'), tr('Too many moons!')][i]!, 4.8); if (i === 1) n.gauge('tune', tr('Songs'), 'pips', 0, 5); }, off,
    step: (n, dt, inp) => (n.phase === 0 ? teach(n, dt) : n.phase === 1 ? mimic(n, dt) : toss(n, dt, inp)),
    judged(n, ev) {
      if (n.phase !== 1 || who < 0) return; if (ev.grade === 'miss') { n.punish(0.35); n.say(tr('Both off-key.')); } else { sung++; n.chip(ev.grade === 'perfect' ? 0.042 : 0.026); well(n, 3); n.fx('sound.ring', 1); if (sung >= 5) { sung = 0; n.chip(0.03); n.posture(25); n.fish.open = 3; n.say(tr('Five for five!')); } n.gauge('tune', tr('Songs'), 'pips', sung, 5); }
      who = -1; e = -1; q = n.rng.range(1.8, 2.8); n.noEcho('g');
    },
  };
});

/** Icebreaker：它撞哪边，就躲到哪边的冰后头，冰用一块少一块；末了脚下也裂了，一块一块跳过去 */
const kaichun = lord([0.34, 0.33, 0.33], () => {
  let ice = [3, 3], yaw = NaN, e = -1, q = 3, no = 0, side = 1, bend = -1, okAt = -9, tight = 0, grow = 0, F: V2 = [0, -1]; let hop = 0, lane = 1, acc = 0, fly = -1, vx = 0, vz = 0, fell = 0;
  const off = (n: Named) => { e = -1; fly = -1; q = Math.max(q, 3); n.noMark('l*'); n.noMark('h*'); }, k = (s: number) => (s < 0 ? 0 : 1), reach = (n: Named) => n.fish.inst.len * 0.5;
  const crack = (n: Named, s: number, why?: string) => { if (ice[k(s)]! <= 0) return; ice[k(s)]!--; n.fx('ice.shatter', 1.2, spot(n, [-Math.sin(yaw), -Math.cos(yaw)], s * (5.5 + ice[k(s)]! * 3.4), 5)); if (why) n.say(why); };
  return {
    enter(n, i) { e = fly = -1; q = 3.4; no = 0; tight = 0; ice = i === 0 ? [3, 3] : [2, 2]; n.vul = 0.55; n.say([tr('Hide behind ice!'), tr('Tight? Ice cracks!'), tr('Ice gone. Hop!')][i]!, 4.6); }, off,
    late(n, dt) {
      const s = n.S, t = Math.atan2(-s.hx, -s.hz); yaw = Number.isNaN(yaw) ? t : dampAngle(yaw, t, 1.2, dt); n.gauge('horn', tr('Horn'), 'bar', 0.12 + 0.88 * n.left, 1); if (n.phase === 2) return; const G: V2 = [-Math.sin(yaw), -Math.cos(yaw)];
      for (const q0 of [-1, 1]) for (let j = 0; j < 3; j++) { const id = `i${q0}.${j}`; if (j < ice[k(q0)]!) n.mark(id, { kind: 'disc', ...spot(n, G, q0 * (5.5 + j * 3.4), 4.5 + j * 2), r: 1.9 - n.phase * 0.25, a: 0.95, hue: 'white' }); else n.noMark(id); } n.gauge('il', tr('Left ice'), 'pips', ice[0]!, 3, { warn: !ice[0] }); n.gauge('ir', tr('Right ice'), 'pips', ice[1]!, 3, { warn: !ice[1] });
    },
    step(n, dt, inp) {
      const S = n.S, i = n.phase, f = n.fish; if (S.run) { if (e >= 0) off(n); return false; }
      if (i === 2) {
        if (e < 0) { if (!n.idle || (q -= dt) > 0) return false; e = acc = hop = fell = 0; fly = -1; no++; F = frame(n); lane = n.rng.int(0, 2); n.say(no < 3 ? tr('Hop to white!') : tr('Cracking! Hop!')); }
        hold(n); const m = 6, lim = Math.max(1.15, 1.95 - hop * 0.1 - no * 0.04) * n.ease, d = D3[lane]!; e += dt; lead(n, spot(n, F, 9 * Math.sin(n.t * 0.7), reach(n) + 9, -2.5), 2.5, dt); S.b.pull = 0.44;
        if (fly >= 0) { S.helm = true; S.bvx = vx; S.bvz = vz; if ((fly += dt) > 0.42) { fly = -1; e = acc = 0; S.bvx *= 0.2; S.bvz *= 0.2; hop++; lane = n.rng.pick([0, 1, 2].filter((x) => x !== lane || hop % 3 === 0)); if (hop >= m) { if (fell === 0) { n.chip(0.03); f.open = 2.6; n.say(tr('Dry feet! Perfect!')); } else if (fell < 3) f.open = 1.6; n.posture(18); off(n); q = n.rng.range(4.6, 6.2); } } return true; }
        n.mark('h.on', { kind: 'ring', x: n.boat.x, y: 0.06, z: n.boat.z, r: 3.4, a: 0.9, hue: e / lim > 0.6 ? 'red' : 'white', v: clamp(1 - e / lim) }); n.mark('h.to', { kind: 'disc', ...spot(n, F, d[0] * 5.6, d[1] * 6 + (d[1] ? 0 : 2)), r: 2.3, a: 0.95 * clamp(e * 6), hue: 'white' }); n.st.coach = { k: `h${no}.${hop}`, lean: d, keep: [0.45, 0.65] }; if (e > 0.12 && aims(inp, d, 0.8)) acc += dt; else acc = 0;
        const ok = acc > 0.18; if (ok || e > lim) { fly = 0; const p = spot(n, F, d[0] * 4.6, d[1] * 5 + (d[1] ? 0 : 1)); vx = (p.x - n.boat.x) / 0.42; vz = (p.z - n.boat.z) / 0.42; n.fx('ice.shatter', 1, { x: n.boat.x, y: 0, z: n.boat.z }); n.noMark('h.on'); if (ok) { n.chip(0.0135); n.jin(2); well(n, 1); } else { fell++; n.punish(0.7); n.say(tr('Splash. Still freezing.')); n.sim.emit({ k: 'splash', size: 1.6, x: n.boat.x, z: n.boat.z }); } } return true;
      }
      if (i === 1) { tight = n.line.tension > 0.8 ? tight + dt : Math.max(0, tight - dt); if (tight > 1.1 * n.ease) { tight = -1.5; const s = ice[0]! > ice[1]! ? -1 : 1; crack(n, s, tr('Too tight. Crack!')); } } if (!ice[0] && !ice[1] && (grow += dt) > 4) { grow = 0; ice = [1, 1]; n.say(tr('Two more floes!')); }
      if (e < 0) { if (!n.idle || (q -= dt) > 0) return false; e = 0; no++; F = frame(n); side = n.rng.chance(0.5) ? 1 : -1; bend = i === 1 && (no === 2 || n.rng.chance(0.55)) ? 1.15 : -1; okAt = -9; n.S.b.anim = 'charge'; n.say(ice[k(side)] ? (side > 0 ? tr('From the right!') : tr('From the left!')) : side > 0 ? tr('No ice! Left!') : tr('No ice! Right!'), 2.6); n.fx('ice.ring', 1); }
      hold(n); e += dt; if (bend > 0 && e > bend) { e -= 0.95; bend = -1; side = -side; n.say(ice[k(side)] ? tr('It turned!') : tr('Turned! No ice!'), 2.4); } const T = 2.25, rush = clamp((e - 1.5) / 0.75), has = ice[k(side)]! > 0, need = has ? side : -side, len = reach(n);
      lead(n, spot(n, F, side * lerp(13, 5, rush), len + lerp(20, 4, rush * rush), -1.6), rush > 0 ? 9 : 2.6, dt); f.yaw = dampAngle(f.yaw, Math.atan2(F[0], F[1]), 5, dt); S.b.anim = 'charge'; S.b.pull = 0.4; const h = spot(n, F, side * 5, 5, 0.1); n.mark('l.a', { kind: 'line', x: f.x - F[0] * len, y: 0.1, z: f.z - F[1] * len, r: 1.4, a: 0.9, hue: 'red', to: h }); n.mark('l.r', { kind: 'ring', ...h, r: 3, a: 0.95, hue: has ? 'gold' : 'red', v: clamp(1 - e / T) });
      if (tilt(inp) === need) okAt = e; if (e > 0.35) n.st.coach = { k: `i${no}.${side}`, lean: [need, 0], keep: [0.42, 0.62] };
      if (e >= T) { const ok = e - okAt < 0.2 * n.ease; if (ok && has) { crack(n, side); n.chip(0.05); n.posture(16); n.jin(8); well(n, 3); n.fx('ice.burst', 1.8, h); n.S.vibK = 1; n.say(n.rng.pick([tr('Bonk! Shorter horn.'), tr('Crunch! Shorter horn.'), tr('A bit shorter.')])); } else if (ok) { n.chip(0.024); well(n, 2); n.say(tr('Just missed!')); } else { crack(n, side); n.punish(1.15); S.rollV += side * 2.4; n.sim.emit({ k: 'crash', who: 'boat', obstacle: 'ice', v: 4 }); n.say(has ? tr('Wrong side!') : tr('No ice there!')); } off(n); q = n.rng.range(4.4, 6); }
      return true;
    },
  };
});

/** 哪种手法用哪一招来演 */
const SHOW: Partial<Record<Tech, MoveId>> = { oppose: 'cut', give: 'dash', bow: 'leap', hoist: 'dive', chase: 'charge', breath: 'headshake', arc: 'wrap', pluck: 'wallcling', unwind: 'roll', still: 'listen', rhythm: 'pulse', tune: 'song', track: 'blink', pump: 'suction' };
/** Feedback：你最拿手的三招就是它的名字。先一个个认，再由你点，最后一口气叫完 */
const youming = lord([0.32, 0.34, 0.34], () => {
  const DIR: V2[] = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let best: Tech[] = [], q = 3, idx = 0, cur = -1, pre = -1, done: boolean[] = [], aim = -1, acc = 0, idle = 0, no = 0, run = 0, called = 0, mine = true, force = 1;
  const ch = (j: number) => TECH_INFO[best[j]!].name, off = (n: Named) => { pre = -1; cur = -1; aim = -1; q = Math.max(q, 2.2); run = 0; n.noMark('c*'); };
  return {
    enter(n, i) {
      if (!best.length) { n.S.hurtK /= n.ease; force = n.S.forceB; /* 从头到尾都在拆招，慢弦再轻一层 */ const fam = n.S.setup.fam ?? {}; best = (Object.keys(SHOW) as Tech[]).map((t, j) => ({ t, v: (fam[t] ?? 0) - j * 1e-3 })).sort((a, b) => b.v - a.v).slice(0, 4).map((x) => x.t); } // 没有记录的，就按最常见的手法算
      q = 3.2; pre = cur = aim = -1; idx = no = run = idle = 0; done = [false, false, false, false]; n.vul = [0.42, 0.42, 0.5][i]!; n.say([tr('Your best moves!'), tr('Now you pick!'), TT`Its name: ${ch(0)}, ${ch(1)}, ${ch(2)}!`][i]!, 5); if (i !== 1) n.gauge('name', tr('Name'), 'seq', i ? 0 : 0, 3, { chars: [0, 1, 2].map(ch) });
    }, off,
    late(n) {
      const f = n.fish, [rx, rz] = n.right; if (n.phase === 1) { for (let j = 0; j < 4; j++) { const d = DIR[j]!, c = aim === j ? acc / 0.5 : 0; n.mark('g' + j, { kind: 'glyph', x: f.x + rx * d[0] * 8 + (d[1] < 0 ? -n.S.hx * 7 : 0), y: d[1] > 0 ? 8.5 : d[1] < 0 ? 0.8 : 4.4, z: f.z + rz * d[0] * 8 + (d[1] < 0 ? -n.S.hz * 7 : 0), r: 1.5 + c * 0.8, a: done[j] ? 0.15 : n.S.run ? 0.3 : 0.95, hue: done[j] ? 'ink' : j === cur ? 'red' : 'gold', ch: ch(j) }); } return; }
      for (let j = 0; j < 3; j++) { const o = (j - 1) * 3.6, on = n.phase === 2 ? j < run || (j === run && cur >= 0) : j === cur; n.mark('g' + j, { kind: 'glyph', x: f.x + rx * o, y: 5.2, z: f.z + rz * o, r: on ? 1.9 : 1.3, a: on ? 1 : done[j] ? 0.7 : 0.3, hue: done[j] || (n.phase === 2 && j < run) ? 'gold' : on ? 'red' : 'white', ch: ch(j) }); }
    },
    step(n, dt, inp) {
      n.hush(1.4); const i = n.phase; n.S.forceB = force * (n.S.run ? 1 : 1 / n.ease ** 1.2); if (n.S.run) return false; if (cur >= 0 && pre < 0) cur = -1;
      if (pre >= 0) { if ((pre += dt) > 0.7) { pre = -1; const c = cur; no++; if (!(i === 2 ? n.play(SHOW[best[0]!]!, undefined, [SHOW[best[1]!]!, SHOW[best[2]!]!]) : n.play(SHOW[best[c]!]!))) cur = -1; } return false; }
      if (!n.idle) return false; if (i === 1) { // 你点
        if ((q -= dt) > 0) return false; const j = DIR.findIndex((d, t) => !done[t] && aims(inp, d, 0.85)), w = Math.max(0, done.indexOf(false)); if (j !== aim) { aim = j; acc = 0; } if (j >= 0) acc += dt; idle += dt; n.st.coach = { k: `p${no}`, lean: DIR[w]!, keep: [0.45, 0.66] };
        if (acc >= 0.5) { cur = j; mine = true; aim = -1; acc = idle = 0; pre = 0.35; n.fx('ink.ring', 0.8); return false; } if (idle > 5.5 * n.ease) { idle = 0; q = 2; const a = w, b = [0, 1, 2, 3].find((t) => t !== a && !done[t]) ?? (a + 1) % 4; no++; cur = a; mine = false; n.punish(1.7); n.mend(0.012); n.say(tr('It picked first.')); n.play(SHOW[best[a]!]!, undefined, [SHOW[best[b]!]!]); } return false;
      }
      if ((q -= dt) > 0) return false; pre = 0; cur = i === 2 ? 0 : idx; run = 0; n.fx('ink.ring', 0.8); if (i === 0) n.say(no >= 3 ? TT`${ch(cur)} again!` : [TT`${ch(cur)}! From you!`, TT`${ch(cur)}! Your favorite.`, TT`${ch(cur)}! That too!`][idx]!, 2.4); else n.say(called ? tr('Say it again!') : tr('Say its name!'), 2); return false;
    },
    judged(n, ev) {
      if (cur < 0) return; const pf = ev.grade === 'perfect', bad = ev.grade === 'miss', i = n.phase; if (!bad) well(n, pf ? 2.5 : 1.2);
      if (i === 0) { if (!bad) { done[cur] = true; n.chip((pf ? 0.036 : 0.021) * n.ease); } n.say(bad ? tr('Better than yours!') : pf ? tr('Good teacher!') : tr('Close. Not quite.')); idx = (idx + 1) % 3; cur = -1; q = n.rng.range(1.4, 2.2) + (n.ease - 1) * 4; n.gauge('name', tr('Name'), 'seq', done.filter(Boolean).length, 3, { chars: [0, 1, 2].map(ch) }); }
      else if (i === 1) { if (!bad) { if (!mine) { cur = -1; q = 0.9; return; } done[cur] = true; n.chip((pf ? 0.036 : 0.022) * n.ease); if (done.every(Boolean)) { done = [false, false, false, false]; n.chip(0.03); n.posture(22); n.say(tr('All four! Again!')); } } cur = -1; q = 0.9; idle = 0; }
      else { if (bad) { run = 0; cur = -1; q = n.rng.range(2, 3); n.say(tr('Wrong name.')); } else { run++; n.chip((pf ? 0.017 : 0.011) * n.ease); if (run >= 3) { called++; run = 0; cur = -1; q = n.rng.range(3, 4); n.chip(0.055); n.posture(18); n.fish.open = 2.4; n.fx('gold.ring', 2); n.slow(0.4, 0.4); n.say([tr('It answered!'), tr('It answered again!'), tr('It heard you!'), tr('It said it!')][Math.min(3, called - 1)]!); } } n.gauge('name', tr('Name'), 'seq', run, 3, { chars: [0, 1, 2].map(ch) }); }
    },
  };
});

export const R_LORDS: Record<string, () => Rule> = { yx_gulliver: huanyuan, yx_fogmachine: tianqing, yx_overdrive: lengzao, yx_heavymetal: xinke, yx_kickdrum: liangzhi, yx_mirrorball: kaikou, yx_icebreaker: kaichun, yx_feedback: youming };
