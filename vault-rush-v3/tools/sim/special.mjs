// 三处机器的小模型：套娃保险柜、印钞机、吊车。量各种打法平均拿几口（一口 = 8 捆钞票，票面 80000）、值不值得去碰。数字全读 src/data/tune/special.js。
// 用法：node tools/sim/special.mjs [次数]        三处打法对照表，外加四处的 ECO.base 该是多少
//       node tools/sim/special.mjs --write       把算出来的四行写回 src/data/tune/eco.js（四处的地图、货量、底子改了才跑；跑完再跑 eco.test）
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ORDER, LISTS, CARGO } from '../../src/data/special.js';
import { DOLL, PRESS, CRANE } from '../../src/data/tune/special.js';
import { makeRng } from '../../src/game/deal.js';
import { make, solve, weight } from '../../src/game/portPuzzle.js';

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)];

// —— 套娃：第 k 层 k 道锁，每道有 slip 的机会拧错，错满三次他就醒；醒了已经开出来的还算你的，剩下的推不走
/** s 每次拧失手的机会；stop 开几层就停；push 最后把没开的整个推走 → { g 几口, wake 醒了没, t 几秒, k 开了几层 } */
export function one(s, stop, push, rnd) {
  const B = DOLL.out + DOLL.in, all = DOLL.pay.reduce((a, b) => a + b, 0); let wrong = 0, g = 0, t = 0, k = 0;
  for (; k < stop && wrong < DOLL.err; k++) { for (let c = 0; c < DOLL.locks[k] && wrong < DOLL.err; c++) { t += B; while (wrong < DOLL.err && rnd() < s) { wrong++; t += B; } } if (wrong < DOLL.err) { g += DOLL.pay[k]; t += DOLL.open; } }
  const wake = wrong >= DOLL.err, done = wake ? k - 1 : k; if (!wake && push) g += (all - DOLL.pay.slice(0, k).reduce((a, b) => a + b, 0)) * DOLL.push; return { g, wake, t, k: done };
}
// —— 印钞机：每 6 秒快一倍，按停多吐一摞（前两卷都停准了，最后一卷吐几倍），卡了以后喘着气印、钱只值三成。一块砖按 20 格车的价折成几口
const rate = (t) => Math.min(PRESS.cap, PRESS.base * 2 ** Math.floor(t / PRESS.every)), made = (t, cap = 99) => { let s = 0; for (let i = 0; i < t * 10; i++) s += Math.min(cap, rate(i / 10)) / 10; return s; };
const BITE = 80000, drum = (t, w) => PRESS.drum[t >= w.shrill ? 3 : t >= w.smoke ? 2 : t >= w.shake ? 1 : 0] * PRESS.brick;
/** 一晚三卷。when(第几卷, 预告) 说第几秒去按停 → { v 几口, jam 卡过没有 } */
export function presses(when, rnd) {
  const u = ([a, b]) => a + (b - a) * rnd(); let v = 0, jam = false, clean = 0;
  for (let r = 0; r < PRESS.rolls; r++) { if (jam) { v += made(PRESS.roll, PRESS.limp) * PRESS.junk; continue; } const J = u(PRESS.jam), w = { shake: J - u(PRESS.lead.shake), smoke: J - u(PRESS.lead.smoke), shrill: J - u(PRESS.lead.shrill) }, stop = when(r, w); if (stop < J) { const n = drum(stop, w); v += made(stop) + n * (r === PRESS.rolls - 1 && clean === r ? PRESS.last : 1); if (n) clean++; } else { v += made(J) + Math.max(0, PRESS.roll - J) * PRESS.limp * PRESS.junk; jam = true; } }
  return { v: (v / PRESS.brick) * (PRESS.price[0] / BITE), jam };
}
// —— 吊车：吊三只。看线索 use、敲几箱 knock；从剩下的可能里挑平均最值钱的三只
export function lifts({ use, knock }, first, rng) {
  const m = make(rng.pick(LISTS), first ? CRANE.clues.first : CRANE.clues.later, rng), known = {}, clues = use ? m.clues : []; let S = solve(m.list, clues, known);
  for (let k = 0; k < knock && S.length > 1; k++) { const left = [0, 1, 2, 3, 4, 5].filter((b) => !known[b + 1]), spread = (b) => { const n = {}; for (const a of S) n[weight(a[b])] = (n[weight(a[b])] || 0) + 1; return Math.max(...Object.values(n)); }, b = left.sort((x, y) => spread(x) - spread(y))[0]; known[b + 1] = weight(m.at[b]); S = solve(m.list, clues, known); }
  const val = [0, 1, 2, 3, 4, 5].map((b) => avg(S.map((a) => CARGO[a[b]].v))), pick = [0, 1, 2, 3, 4, 5].sort((x, y) => val[y] - val[x]).slice(0, CRANE.lifts); return { v: pick.reduce((a, b) => a + CARGO[m.at[b]].v, 0), knocks: Object.keys(known).length, sure: S.length === 1, best: m.at.map((id) => CARGO[id].v).sort((a, b) => b - a).slice(0, CRANE.lifts).reduce((a, b) => a + b, 0) };
}

// —— 四处的 ECO.base：不碰机器搬得走多少 × 一般人的机器收益，搬运模型就是 haul.mjs 那一个
const GAIN = 1.12 * .93, HANDS = 48, MACH = { casino: 1.05, mansion: 1, mint: 1.15, port: 1.3 }; // 铃响后加价和路上掉的，同 haul.mjs；碰机器平均多赚几成
// 第 2、3 章的装备后来又改过（grow 那次），这四行表没跟着重写，玩家到手的钱早就是按旧表算的。照当时“表 ÷ 模型”差着的比例留着，加点位、改地图时到手的钱才不会平白少两成；哪天要校正，把数改成 1 再 --write
const KEEP = { casino: [1, .917, .941, 1, 1, 1], mansion: [1, .949, .805, 1, 1, 1], mint: [1, .966, .973, 1, 1, 1], port: [1, .927, .931, 1, 1, 1] };
async function bases() {
  const { units, haul, asSim } = await import('./haul.mjs'), { fairGear } = await import('../../src/game/eco.js'), { GEAR } = await import('../../src/data/gear.js'), { stock } = await import('../../src/data/special.js'), { MAPS, fillMap } = await import('../../src/data/maps/index.js'), NEW = await import('../../src/data/maps/special.js'), out = {};
  await units('corner', 1); const { FURN } = await import('../../src/heist/furn.js'); for (const k in NEW.NEW_FURN) FURN[k] ??= NEW.NEW_FURN[k]; for (const id of ORDER) MAPS[id] ??= fillMap(id, NEW.MAPS[id]); // 总表、家具表还没并进这四处时，只在这个进程里补上
  for (const id of ORDER) {
    const U = await units(id, HANDS); // 零碎每晚不一样，取几晚的平均
    out[id] = await asSim(id, () => [1, 2, 3, 4, 5, 6].map((ch, i) => { const g = fairGear(ch), slots = GEAR.cargo.eff.vanSlots[g.cargo], one = (l) => haul(id, l.map((u) => (u.nook ? u : { ...u, n: stock({ coin: 'coins' }[u.type] || u.type, u.n, slots) })), g).value; return Math.round((avg(U.map(one)) * GAIN * MACH[id] * KEEP[id][i]) / 100) * 100; }));
  } return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const N = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 20000), r = makeRng(3), show = (name, a, more = '') => console.log(`  ${name.padEnd(12, '　')} 均 ${avg(a).toFixed(1).padStart(5)} 口，差的时候 ${pct(a, .1).toFixed(1)}，好的时候 ${pct(a, .9).toFixed(1)}${more}`);
  console.log('套娃保险柜（行 = 每次拧失手几成）'); for (const s of [.05, .1, .2, .3]) for (const [name, stop, push] of [['直接推走', 0, true], ['开三层就走', 3, false], ['开三层再推', 3, true], ['五层全开', 5, false]]) { const R = Array.from({ length: N }, () => one(s, stop, push, r)); show(`${s * 100}% ${name}`, R.map((x) => x.g), `，醒 ${(avg(R.map((x) => +x.wake)) * 100).toFixed(0)}%，${avg(R.map((x) => x.t)).toFixed(0)} 秒`); }
  console.log('印钞机'); for (const [name, f] of [['从不去按停', () => 99], ['每卷 15 秒停', () => 15], ['一抖就停', (_, w) => w.shake + .6], ['冒烟就停', (_, w) => w.smoke + .6], ['变尖就停', (_, w) => w.shrill + .6], ['变尖再等两秒', (_, w) => w.shrill + 2.6], ['最后一卷不停', (k, w) => (k > 1 ? 99 : w.shrill + .6)]]) { const R = Array.from({ length: N }, () => presses(f, r)); show(name, R.map((x) => x.v), `，卡过 ${(avg(R.map((x) => +x.jam)) * 100).toFixed(0)}%`); }
  console.log('吊车（以后来，两条线索）'); for (const [name, o] of [['全蒙', { use: false, knock: 0 }], ['只看线索', { use: true, knock: 0 }], ['只敲三箱', { use: false, knock: 3 }], ['线索敲三箱', { use: true, knock: 3 }], ['线索敲六箱', { use: true, knock: 6 }]]) { const R = Array.from({ length: Math.ceil(N / 20) }, () => lifts(o, false, r)); show(name, R.map((x) => x.v), `，最好能拿 ${avg(R.map((x) => x.best)).toFixed(1)}，敲 ${avg(R.map((x) => x.knocks)).toFixed(1)} 下`); }
  const B = await bases(), file = new URL('../../src/data/tune/eco.js', import.meta.url); let src = readFileSync(file, 'utf8'); console.log('ECO.base 该是');
  for (const id in B) { const old = src.match(new RegExp(`\\n    ${id}:\\s*\\[([^\\]]*)\\]`))[1].split(',').map(Number); console.log(`  ${id.padEnd(8)} ${B[id].join(' ')}，和表上最多差 ${(Math.max(...B[id].map((v, i) => Math.abs(v / old[i] - 1))) * 100).toFixed(0)}%`); src = src.replace(new RegExp(`(\\n    ${id}:\\s*)\\[[^\\]]*\\]`), `$1[${B[id].join(', ')}]`); }
  if (process.argv.includes('--write')) { writeFileSync(file, src); console.log('已写回 src/data/tune/eco.js，接着跑 node --test tools/eco.test.mjs'); }
}
