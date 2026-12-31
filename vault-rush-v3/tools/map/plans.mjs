// 逐张跑原有的体检、铁锤、猫头门、档位、断路和搬货估算。只在这个进程里临时换表。
import { MAPS, BANKS, auditBank, truckSpot, deal } from './audit.mjs';
import { auditCracks, shortcut } from './cracks.mjs';
import { auditTiers } from './tiers.mjs';
import { auditCat } from './catdoors.mjs';
import { TIERS } from '../../src/data/spots.js';
import { sheet, listPlans } from '../../src/game/layout.js';
import { haul, units, engine } from '../sim/haul.mjs';
import { fairGear } from '../../src/game/eco.js';
const n = +(process.argv[3] || 60), selected = new RegExp(process.argv[2] || ''), E = await engine();
for (const id of BANKS) for (const key of listPlans(id)) if (selected.test(key)) {
  const old = MAPS[id], tiers = TIERS[id], raw = MAPS[id] = sheet(key);
  TIERS[id] = raw.tiers;
  const a = auditBank(id, n, (seed) => sheet(key, seed)), c = auditCracks(id, n), errors = [...a.bad, ...c.flatMap((q) => q.bad), ...auditTiers(id).bad, ...truckSpot(id).bad, ...auditCat(id, Math.min(n, 12)).bad];
  const s = [];
  if (n >= 6) for (const cut of raw.cracks) {
    let best = 0; for (let i = 0; i < Math.min(n, 10) && best < 6; i++) best = Math.max(best, shortcut(id, cut, i)?.save || 0);
    s.push(+best.toFixed(1)); if (best < 6) errors.push(cut.id + ' 砸墙少绕不足六米');
  }
  const scores = [], miss = new Set();
  for (let i = 0; i < Math.min(n, 24); i++) {
    const seed = 5 + i * 17, map = sheet(key, seed), hand = deal.build(id, { seed, map });
    const G = new E.Grid(deal.compose(map, hand)), [items] = await units(id, 1, { G, P: E.planLevel(G, E.FURN) }); scores.push(haul(id, items, fairGear(BANKS.indexOf(id) + 1)).value);
    for (const t of items) if (t.d == null) miss.add(t.nook || t.type);
  }
  if (miss.size) errors.push('货没法上车');
  console.log(key, a.lane.toFixed(2), a.empty.toFixed(2), s.join(','), Math.round(scores.reduce((a,b) => a+b)/scores.length), [...miss].join(','), errors.length, errors.slice(0, 14).join('；'));
  if (errors.length) process.exitCode = 1;
  MAPS[id] = old; TIERS[id] = tiers;
}
