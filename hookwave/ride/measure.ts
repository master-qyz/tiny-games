// 不开画面，跑很多局，量「船停没停、一条鱼多久、每种招赢几成、蠢办法行不行」。npx tsx ride/measure.ts [局数] [海，全部写 all] [谁，如 高手普通人]
import { Bot, type BotOpts } from './bot';
import { Ride } from './sim';
import type { ActId, FishId, World } from './api';

/** 圆岛：越往外越深 */
const isle = (x: number, z: number, r: number) => (px: number, pz: number) => (Math.hypot(px - x, pz - z) - r) * 0.55;
/** 长条沙洲 */
const bar = (ax: number, az: number, bx: number, bz: number, r: number) => (px: number, pz: number) => { const dx = bx - ax, dz = bz - az, u = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz))); return (Math.hypot(px - ax - dx * u, pz - az - dz * u) - r) * 0.4; };
const sea = (radius: number, deep: number, land: ((x: number, z: number) => number)[], rocks: [number, number, number][] = []): World => ({
  radius, depth: (x, z) => { let d = deep; for (const f of land) d = Math.min(d, f(x, z)); return d; },
  collide: (x, z, r) => { let ox = 0, oz = 0, hit = false; for (const [cx, cz, cr] of rocks) { const dx = x + ox - cx, dz = z + oz - cz, d = Math.hypot(dx, dz) || 1e-3, p = cr + r - d; if (p > 0) { ox += (dx / d) * p; oz += (dz / d) * p; hit = true; } } return hit ? { x: ox, z: oz } : null; },
});
/** 几种海：开阔、群岛窄水道、长沙洲、礁石阵、浅滩、贴着海域边 */
export const SEAS: Record<string, { w: World; at: { x: number; z: number; yaw: number } }> = {
  开阔: { w: sea(420, 14, [isle(90, -60, 26), isle(-140, 80, 34)]), at: { x: 0, z: 0, yaw: 0 } },
  群岛: { w: sea(320, 12, [isle(60, -40, 30), isle(-55, -70, 34), isle(10, -150, 36), isle(-120, 40, 40), isle(110, 70, 32), isle(0, 110, 34), isle(170, -120, 40), isle(-190, -90, 36)]), at: { x: 0, z: 10, yaw: 0 } },
  沙洲: { w: sea(360, 10, [bar(-200, -40, 30, -60, 14), bar(80, -160, 90, 120, 16), bar(-160, 90, 40, 80, 12)]), at: { x: 0, z: 0, yaw: 1 } },
  礁石: { w: sea(380, 12, [isle(-200, 0, 40)], Array.from({ length: 60 }, (_, i) => { const a = i * 2.39996, r = 34 + 42 * Math.sqrt(i); return [Math.cos(a) * r, Math.sin(a) * r, 3 + (i % 4)]; })), at: { x: 0, z: 0, yaw: 0.4 } },
  浅滩: { w: sea(300, 3.4, [isle(70, 40, 24), isle(-80, -50, 24)]), at: { x: 0, z: 0, yaw: 2 } },
  边上: { w: sea(130, 14, [isle(0, 0, 40)]), at: { x: 105, z: 0, yaw: 0 } },
};
export const BOTS = {
  高手: { react: 0.18, slip: 0.03 }, 普通人: { react: 0.32, slip: 0.2 }, 新手: { react: 0.5, slip: 0.45 },
  只按住: { react: 0.2, slip: 0, dumb: 'hold' }, 不按: { react: 0.2, slip: 0, dumb: 'none' }, 乱按: { react: 0.2, slip: 0, dumb: 'mash' }, 压反: { react: 0.2, slip: 0, dumb: 'wrong' },
} satisfies Record<string, BotOpts>;

export const med = (a: number[]) => pct(a, 0.5);
export const pct = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) * p)]! : NaN; };
type Tab = Record<string, number>;
const add = (t: Tab, k: string, v = 1) => { t[k] = (t[k] ?? 0) + v; };
export interface Report {
  /** 拉扯与天上每帧的船速；半秒里真的挪了几米的最小值 */ speed: number[]; crawl: number; low: number; graze: number;
  /** 上钩到甩出去几秒、到跑掉几秒 */ dur: Record<FishId, number[]>; gone: number[]; find: number[]; air: number[];
  /** 头一条到手在第几秒；天上那段的真实秒数（慢动作算在内） */ firstAt: number; sky: Record<FishId, number[]>;
  tried: Tab; win: Tab; whip: Tab; caught: Tab; grade: Tab; n: Tab; /** 头一回落下就接住 */ first: [number, number];
  /** 相邻两招隔几秒：体力上半截、下半截 */ gapA: number[]; gapB: number[]; /** 同一招最多连几回 */ row: number; /** 每条鱼线最热到多少 */ heat: number[];
  /** 离岸太近、出海域、坏数、线的状态不对，出一次记一笔 */ bad: string[]; /** 每次甩上天有没有来抢 */ steals: { id: FishId; steal: boolean; sure: boolean }[]; chain: number; score: number; secs: number; wide: number; sweet: number; /** 满甩几回 */ full: number;
}
export function play(name: keyof typeof SEAS, o: BotOpts, secs: number, seed: number, fps = 60): Report {
  const { w, at } = SEAS[name]!, g = new Ride(w, seed, at), bot = new Bot({ ...o, seed }), s = g.s, dt = 1 / fps;
  const r: Report = { speed: [], crawl: 99, low: 99, graze: 99, dur: { sardine: [], mahi: [], mako: [], whaleshark: [] }, gone: [], find: [], air: [], firstAt: NaN, sky: { sardine: [], mahi: [], mako: [], whaleshark: [] }, tried: {}, win: {}, whip: {}, caught: {}, grade: {}, n: {}, first: [0, 0], gapA: [], gapB: [], row: 0, heat: [], bad: [], steals: [], chain: 0, score: 0, secs, wide: 0, sweet: 0, full: 0 };
  let now = 0, t0 = 0, c0 = 0, act: ActId = 'swim', prev: ActId = 'swim', row = 0, lastAct = -1, up = 0, heat = 0, bump = -9, odo = 0, half = 0; const err = (k: string) => { if (r.bad.length < 20) r.bad.push(`${name} ${seed} ${k} ${s.phase}/${s.fish?.act}/${s.fish?.phase} @${now.toFixed(1)}`); };
  while (now < secs) {
    const inp = bot.play(s, dt, now), bx = s.boat.x, bz = s.boat.z, t = s.t; g.tick(dt, inp); now += dt; const f = s.fish, b = s.boat, live = s.phase === 'hook' || s.phase === 'fight' || s.phase === 'dizzy' || s.phase === 'air';
    for (const e of g.ev) {
      add(r.n, e.k); if (e.k === 'bump') bump = s.t;
      if (e.k === 'bite') { t0 = s.t; heat = 0; row = 0; prev = 'swim'; lastAct = -1; if (s.chain === 1 ) r.find.push(s.t - c0); }
      else if (e.k === 'act') { act = e.id; add(r.tried, e.id); row = e.id === prev ? row + 1 : 1; prev = e.id; r.row = Math.max(r.row, row); if (lastAct >= 0) (f!.stamina > 0.5 ? r.gapA : r.gapB).push(s.t - lastAct); lastAct = s.t; }
      else if (e.k === 'win') add(r.win, e.id); else if (e.k === 'whip') { add(r.whip, act); if (e.sweet) r.sweet++; if (act === 'leap') add(r.win, 'leap'); }
      else if (e.k === 'toss') { up = now; if (e.full) r.full++; r.dur[e.id].push(s.t - t0); r.air.push(s.air!.dur); r.steals.push({ id: e.id, steal: !!s.air!.steal, sure: !!s.air!.steal?.sure }); r.heat.push(heat); if (e.id !== 'whaleshark' && !s.air!.steal?.sure) r.first[1]++; if (!s.air!.over && !(w.depth(s.air!.lx, s.air!.lz) > 1) || w.collide(s.air!.lx, s.air!.lz, 1)) err('落点不在水上'); }
      else if (e.k === 'snap' || e.k === 'spit') { r.gone.push(s.t - t0); c0 = s.t + 2.1; } else if (e.k === 'steal') { if (!r.steals.at(-1)?.sure) r.first[1]--; r.chain = Math.max(r.chain, e.chain); }
      else if (e.k === 'catch') { if (!(r.firstAt > 0)) r.firstAt = now; if (!s.air!.bounce) r.sky[e.id].push(now - up); add(r.caught, e.id); add(r.grade, e.grade); if (e.id !== 'whaleshark' && !s.air!.bounce) r.first[0]++; } else if (e.k === 'done') c0 = s.t;
    }
    if (live) { r.speed.push(b.speed); if (s.t > bump + 0.3) r.low = Math.min(r.low, b.speed); else r.graze = Math.min(r.graze, b.speed); heat = Math.max(heat, s.line.heat); if (f && s.phase !== 'air') r.wide = Math.max(r.wide, Math.hypot(f.x - b.x, f.z - b.z)); }
    odo += Math.hypot(b.x - bx, b.z - bz); half += s.t - t; if (half >= 0.5) { r.crawl = Math.min(r.crawl, odo / half); odo = half = 0; }
    if (!(w.depth(b.x, b.z) > 0.2)) err('船上岸'); if (w.collide(b.x, b.z, 0.9)) err('船进礁石'); if (Math.hypot(b.x, b.z) > w.radius) err('船出海域');
    if (f && s.phase !== 'air' && s.phase !== 'caught' && f.y < 0.5) { if (!(w.depth(f.x, f.z) > 0.2)) err('鱼上岸'); if (w.collide(f.x, f.z, 0.1)) err('鱼进礁石'); if (Math.hypot(f.x, f.z) > w.radius) err('鱼出海域'); }
    if ((s.phase === 'caught' || s.phase === 'cruise') && (s.line.mode === 'tight' || s.line.mode === 'loose')) err('线还挂着');
    if (!Number.isFinite(b.x + b.z + b.yaw + b.speed + b.drift + b.hop + s.line.heat + s.line.tension + s.ref + (s.air?.off ?? 0) + (f ? f.x + f.y + f.z + f.yaw + f.roll + f.pitch + f.stamina : 0))) err('坏数');
  }
  r.score = s.tally.score; return r;
}
/** 摆好一条没劲了的鱼，甩上天，看怎么去接：照箭头打、手不碰、反着打。lure 为真时水里有大鱼等着 */
export function drop(id: FishId, how: '照箭头' | '不碰' | '反着', react: number, seed: number, lure = false): { grade: string; bounce: number } {
  const { w, at } = SEAS['开阔']!, g = new Ride(w, seed, at), s = g.s, bot = new Bot({ react, slip: 0.05, seed }), guts = g as unknown as { bite(id: FishId, x: number, z: number, stamina: number): void; due: number; robbed: boolean };
  s.tally.fish = 3; guts.robbed = true; guts.due = lure ? 0 : 9; guts.bite(id, at.x, at.z - 10, 0.01);
  for (let now = 0; now < 60; now += 1 / 60) {
    const i = { ...bot.play(s, 1 / 60, now) }; if (s.phase === 'air') { if (how === '不碰') i.steer = 0; else if (how === '反着') i.steer = -(Math.sign(s.air!.off) || 1); } g.tick(1 / 60, i);
    for (const e of g.ev) if (e.k === 'steal') return { grade: '被抢', bounce: s.air?.bounce ?? 0 }; else if (e.k === 'catch') return { grade: e.grade, bounce: s.air!.bounce }; else if (e.k === 'snap' || e.k === 'spit') return { grade: '跑了', bounce: 0 };
  } return { grade: '没完', bounce: 0 };
}
const sum = (rs: Report[], f: (r: Report) => Tab) => { const m: Tab = {}; for (const r of rs) for (const [k, v] of Object.entries(f(r))) add(m, k, v); return m; };
if (process.argv[1]?.replace(/\\/g, '/').endsWith('ride/measure.ts')) {
  const N = Number(process.argv[2] ?? 6), only = process.argv[3], who = process.argv[4], fmt = (t: Tab) => Object.entries(t).map(([k, v]) => `${k}${v}`).join(' ');
  for (const [name, o] of Object.entries<BotOpts>(BOTS)) { if (who && !who.includes(name)) continue;
    const rs = Object.keys(SEAS).filter((k) => (only === 'all' || k === (only || '开阔'))).flatMap((k) => Array.from({ length: N }, (_, i) => play(k, o, 420, i * 13 + 1))), all = (f: (r: Report) => number[]) => rs.flatMap(f), sp = all((r) => r.speed), n = sum(rs, (r) => r.n), tried = sum(rs, (r) => r.tried), win = sum(rs, (r) => r.win), whip = sum(rs, (r) => r.whip);
    const D = (id: FishId) => { const a = all((r) => r.dur[id]); return a.length ? `${id} ${med(a).toFixed(1)}s(${pct(a, 0.1).toFixed(0)}~${pct(a, 0.9).toFixed(0)})x${a.length}` : ''; };
    console.log(`\n【${name}】船速 中位${med(sp).toFixed(1)} p5=${pct(sp, 0.05).toFixed(1)} p95=${pct(sp, 0.95).toFixed(1)} 最低${Math.min(...rs.map((r) => r.low)).toFixed(1)} 磕到时${Math.min(...rs.map((r) => r.graze)).toFixed(1)} 半秒最少挪${Math.min(...rs.map((r) => r.crawl)).toFixed(1)}米/秒 | 找鱼${med(all((r) => r.find)).toFixed(1)}s(${pct(all((r) => r.find), 0.1).toFixed(1)}~${pct(all((r) => r.find), 0.9).toFixed(1)}) 每局 ${(rs.reduce((a, r) => a + r.score, 0) / rs.length).toFixed(0)} 分 最远${Math.max(...rs.map((r) => r.wide)).toFixed(0)}`);
    console.log(`  上钩到甩 ${D('sardine')} ${D('mahi')} ${D('mako')} ${D('whaleshark')} | 跑掉${all((r) => r.gone).length} ${med(all((r) => r.gone)).toFixed(0)}s | 滞空 ${pct(all((r) => r.air), 0).toFixed(1)}~${pct(all((r) => r.air), 1).toFixed(1)} 接住 ${fmt(sum(rs, (r) => r.caught))} | ${fmt(sum(rs, (r) => r.grade))} | 头一下接住 ${((100 * rs.reduce((a, r) => a + r.first[0], 0)) / Math.max(1, rs.reduce((a, r) => a + r.first[1], 0))).toFixed(0)}%`);
    console.log(`  招 ${Object.keys(tried).map((k) => `${k} ${tried[k]}次赢${((100 * (win[k] ?? 0)) / tried[k]!).toFixed(0)}%甩${whip[k] ?? 0}`).join(' ')} | 间隔 前${med(all((r) => r.gapA)).toFixed(1)}s 后${med(all((r) => r.gapB)).toFixed(1)}s 连${Math.max(...rs.map((r) => r.row))}`);
    console.log(`  掀船${n.over ?? 0} 跑鱼${n.snap ?? 0} 吐钩${n.spit ?? 0} 撞飞${n.ram ?? 0} 抡${n.whip ?? 0}(正点${rs.reduce((a, r) => a + r.sweet, 0)}) 满甩${rs.reduce((a, r) => a + r.full, 0)}/${n.toss ?? 0} 来抢${rs.flatMap((r) => r.steals).filter((x) => x.steal).length} 抢走${n.steal ?? 0} 夺回${n.snatch ?? 0} 弹${n.bounce ?? 0} 蹭岸${n.bump ?? 0} 最热 中位${med(all((r) => r.heat)).toFixed(2)} p90=${pct(all((r) => r.heat), 0.9).toFixed(2)} ${rs.flatMap((r) => r.bad).slice(0, 4).join(' / ')}`);
    console.log(`  头一条到手 中位${med(all((r) => (r.firstAt > 0 ? [r.firstAt] : []))).toFixed(1)}s | 天上真实秒数 ${(['sardine', 'mahi', 'mako', 'whaleshark'] as const).map((id) => { const a = all((r) => r.sky[id]); return a.length ? `${id} ${med(a).toFixed(1)}~${Math.max(...a).toFixed(1)}` : ''; }).join(' ')}`);
  }
  if (!who) { console.log('\n【天上怎么接】鲯鳅，每种四十回：接得稳 / 头一下接住 / 被抢'); for (const [how, react] of [['照箭头', 0.2], ['照箭头', 0.35], ['照箭头', 0.5], ['不碰', 0.3], ['反着', 0.3]] as const) console.log(`  ${how} ${react}秒 ` + [false, true].map((lure) => { const a = Array.from({ length: 40 }, (_, i) => drop('mahi', how, react, i * 7 + 1, lure)), p = (f: (x: (typeof a)[0]) => boolean) => `${((100 * a.filter(f).length) / a.length).toFixed(0)}%`; return `${lure ? '有大鱼等着' : '没有'} ${p((x) => x.grade === 'perfect')} / ${p((x) => x.grade !== '被抢' && !x.bounce)} / ${p((x) => x.grade === '被抢')}`; }).join('  |  ')); }
}
