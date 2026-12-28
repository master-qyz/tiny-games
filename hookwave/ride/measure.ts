// 不开画面，跑很多局，量「船停没停、一条鱼多久、蠢办法行不行」。node --import tsx ride/measure.ts [局数]
import { Bot, type BotOpts } from './bot';
import { Ride } from './sim';
import type { ActId, World } from './api';

const sea: World = { radius: 420, depth: (x, z) => Math.min(14, Math.hypot(x - 90, z + 60) - 26, Math.hypot(x + 140, z - 80) - 34), collide: () => null };
const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1]! : NaN; }, pct = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) * p)]! : NaN; };
function run(o: BotOpts, secs: number, seed: number) {
  const g = new Ride(sea, seed), bot = new Bot({ ...o, seed }), r = { speed: [] as number[], stop: 0, fight: 0, dur: {} as Record<string, number[]>, air: [] as number[], win: {} as Record<string, number>, miss: {} as Record<string, number>, over: 0, snap: 0, ram: 0, whip: 0, caught: {} as Record<string, number>, grade: {} as Record<string, number>, steal: 0, full: 0, toss: 0, bounce: 0, find: [] as number[], bump: 0, wide: 0, bad: '', at: '' };
  let now = 0, t0 = 0, lastAct: ActId = 'swim', c0 = 0; const dt = 1 / 60;
  while (now < secs) {
    const s = g.s, inp = bot.play(s, dt, now); g.tick(dt, inp); now += dt; const f = s.fish;
    if (['hook', 'fight', 'dizzy', 'air'].includes(s.phase)) { r.speed.push(s.boat.speed); r.fight += dt; if (s.boat.speed < 3) r.stop += dt; }
    if (f && (s.phase === 'fight' || s.phase === 'dizzy')) { const d = Math.hypot(f.x - s.boat.x, f.z - s.boat.z); if (d > r.wide) { r.wide = d; r.at = `${s.phase}/${f.act}/${f.phase}`; } }
    for (const k of [s.boat.x, s.boat.z, s.boat.yaw, s.boat.speed, f?.x ?? 0, f?.y ?? 0, f?.stamina ?? 0, s.line.heat, s.ref]) if (!Number.isFinite(k) && !r.bad) r.bad = `${s.phase}/${f?.act}/${f?.phase} @${now.toFixed(1)}`;
    for (const e of g.ev) {
      if (e.k === 'bite') { t0 = now; if (s.chain === 1) r.find.push(now - c0); } if (e.k === 'dizzy') (r.dur[f!.id] ??= []).push(now - t0); if (e.k === 'act') lastAct = e.id; if (e.k === 'win') r.win[e.id] = (r.win[e.id] ?? 0) + 1; if (e.k === 'miss') r.miss[e.id] = (r.miss[e.id] ?? 0) + 1;
      if (e.k === 'over') r.over++; if (e.k === 'snap') r.snap++; if (e.k === 'ram') r.ram++; if (e.k === 'whip') r.whip++; if (e.k === 'toss') { r.toss++; if (e.full) r.full++; r.air.push(s.air!.dur); } if (e.k === 'steal') r.steal++; if (e.k === 'bounce') r.bounce++; if (e.k === 'bump') r.bump++;
      if (e.k === 'catch') { r.caught[e.id] = (r.caught[e.id] ?? 0) + 1; r.grade[e.grade] = (r.grade[e.grade] ?? 0) + 1; } if (e.k === 'done') c0 = now;
    }
  }
  void lastAct; return { ...r, tally: g.s.tally };
}
const N = Number(process.argv[2] ?? 6), secs = 420;
for (const [name, o] of Object.entries<BotOpts>({ 高手: { react: 0.18, slip: 0.03 }, 普通人: { react: 0.32, slip: 0.2 }, 新手: { react: 0.5, slip: 0.45 }, 只按住: { react: 0.2, slip: 0, dumb: 'hold' }, 不按: { react: 0.2, slip: 0, dumb: 'none' }, 乱按: { react: 0.2, slip: 0, dumb: 'mash' }, 压反: { react: 0.2, slip: 0, dumb: 'wrong' } })) {
  const rs = Array.from({ length: N }, (_, i) => run(o, secs, i * 13 + 1)), all = <T>(f: (r: (typeof rs)[0]) => T[]) => rs.flatMap(f), sum = (f: (r: (typeof rs)[0]) => number) => rs.reduce((a, r) => a + f(r), 0), rec = (f: (r: (typeof rs)[0]) => Record<string, number>) => { const m: Record<string, number> = {}; for (const r of rs) for (const [k, v] of Object.entries(f(r))) m[k] = (m[k] ?? 0) + v; return JSON.stringify(m).replace(/"/g, ''); };
  const sp = all((r) => r.speed), D = (id: string) => { const a = all((r) => r.dur[id] ?? []); return a.length ? `${id} ${med(a).toFixed(0)}s(${pct(a, 0.1).toFixed(0)}~${pct(a, 0.9).toFixed(0)})x${a.length}` : ''; };
  console.log(`\n【${name}】船速 中位${med(sp).toFixed(1)} p5=${pct(sp, 0.05).toFixed(1)} p95=${pct(sp, 0.95).toFixed(1)} 慢于3米/秒 ${sum((r) => r.stop).toFixed(1)}s/${sum((r) => r.fight).toFixed(0)}s  找鱼 ${med(all((r) => r.find)).toFixed(1)}s  最远 ${rs.map((r) => r.wide.toFixed(0) + r.at).sort().at(-1)}`);
  console.log(`  拉扯 ${D('sardine')} ${D('mahi')} ${D('whaleshark')}  滞空 ${pct(all((r) => r.air), 0).toFixed(1)}~${pct(all((r) => r.air), 1).toFixed(1)}  接住 ${rec((r) => r.caught)} ${rec((r) => r.grade)}`);
  console.log(`  赢 ${rec((r) => r.win)} 输 ${rec((r) => r.miss)}  掀船${sum((r) => r.over)} 跑鱼${sum((r) => r.snap)} 撞飞${sum((r) => r.ram)} 抡${sum((r) => r.whip)} 满甩${sum((r) => r.full)}/${sum((r) => r.toss)} 抢${sum((r) => r.steal)} 弹${sum((r) => r.bounce)} 蹭岸${sum((r) => r.bump)} ${rs.map((r) => r.bad).filter(Boolean).join(' ')}`);
}
