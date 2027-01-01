// 装备（穿在猫身上）和货车（装在车上）。十二样，一小级一小级往上买，钱就是门槛，不按章锁。
//   max / price / eff   级数、每一级多少钱、每一级的属性 [没买, 1 级, …]，数字在 tune/eco.js 的 GROW 和 ECO.entry
//   at / look           买到第几级换一副样子、那副样子叫什么（“换新样”）。建模代码 art/van*.js、art/character*.js 认的就是级数本身
//   say(属性)           这一级是什么样，一句带数字的话。所有页面都从 game/eco.js 的 next() 拿它，不自己拼
//   more(前, 后)        这一级多了什么，给建议条和“比上一单”用
import { L } from '../i18n.js';
import { CASH, ECO, GROW, HAULING } from './tune/eco.js';

/** 沿用原来的定价档距，换到钱包后按第三位为 0 或 5 的价签取整，同一档仍同价 */
const digit = n => 10 ** Math.max(0, Math.floor(Math.log10(n || 1)) - 2);
export const priceTag = n => { const p = 5 * digit(n); return (ECO.tagDown.includes(n) ? Math.floor(n / p) : Math.round(n / p)) * p; };
export const round = n => priceTag(oldPrice(n / CASH) * CASH);
/** 委托奖金仍按原来的三位有效数字发，不能跟着店里的价签凑到 0 或 5。 */
export const roundPay = n => { const v = oldPrice(n / CASH) * CASH, p = digit(v); return Math.round(v / p) * p; };
function oldPrice(n) { if (!(n > 0)) return 0; const p = 10 ** (Math.floor(Math.log10(n)) - 1), x = n / p; return Math.round((x < 20 ? Math.round(x) : x < 50 ? Math.round(x / 2.5) * 2.5 : Math.round(x / 5) * 5) * p); }
/** 背包给人看的“格”：一格一捆钞票。属性表里的一大格 = 8 小格 */
export const BAG = 8;
/** 负重减速倍数 k 说成人话：抱着一摞金条走，比没升级时快几成 */
export const lug = (k) => (1 + HAULING.kg * HAULING.drag) / (1 + HAULING.kg * HAULING.drag * k) - 1;
const pct = (k) => Math.round(k * 100), P = (k) => `${pct(k)}%`, bag = (e) => Math.round(e.bagCap * BAG), base = (id, k) => GROW[id][k][0], up = (id, k, e) => e[k] / base(id, k) - 1;

const T = {
  // —— 猫身上
  backpack: { name: L('大容量背包', 'Big Backpack'), group: 'carry', desc: L('一趟带走更多钞票和细软。', 'Carry more cash and small loot per trip.'),
    at: [1, 4, 8, 12], look: [L('帆布双肩包', 'Canvas Backpack'), L('登山大包', 'Hiking Pack'), L('钢架行囊', 'Steel-Frame Pack'), L('移动金库包', 'Walking Vault')],
    say: (e) => L(`背包 ${bag(e)} 格`, `Bag holds ${bag(e)}`), more: (a, b) => L(`一趟多装 ${bag(b) - bag(a)} 格`, `${bag(b) - bag(a)} more per trip`) },
  gloves: { name: L('防滑手套', 'Grip Gloves'), group: 'carry', desc: L('扫钞叠金快，撬锁准，撞上东西也少掉货。', 'Grab faster, pick locks better and spill less in a crash.'),
    at: [1, 4, 7, 10], look: [L('防滑工装手套', 'Grip Work Gloves'), L('加厚护指', 'Padded Fingers'), L('机械拳套', 'Mechanical Fists'), L('动力金拳', 'Power Fists')],
    say: (e) => L(`拿取速度 +${P(up('gloves', 'grabRate', e))}`, `Grab speed +${P(up('gloves', 'grabRate', e))}`), more: (a, b) => { const d = P(b.grabRate / a.grabRate - 1); return L(`拿东西再快 ${d}`, `Grab ${d} faster`); } },
  exo: { name: L('外骨骼护臂', 'Exo Arm Braces'), group: 'carry', desc: L('怀里能叠更高，抱重货也走得快。', 'Stack gold higher and walk faster with a load.'),
    at: [1, 4, 8, 12], look: [L('护臂支架', 'Brace Frame'), L('肩臂外骨骼', 'Shoulder Exoskeleton'), L('全身外骨骼', 'Full Exoskeleton'), L('黄金动力骨架', 'Golden Power Frame')],
    say: (e) => { const n = Math.round(e.stackMax), s = P(lug(e.loadSlow)); return L(`金条叠 ${n} 根，抱着走快 ${s}`, `Stack ${n} bars, carry speed +${s}`); },
    more: (a, b) => { const n = Math.round(b.stackMax - a.stackMax), s = P((1 + lug(b.loadSlow)) / (1 + lug(a.loadSlow)) - 1); return n ? L(`金条多叠 ${n} 根`, `Stack ${n} more bar${n > 1 ? 's' : ''}`) : L(`抱重货再快 ${s}`, `Carry ${s} faster`); } },
  shoes: { name: L('静音跑鞋', 'Quiet Runners'), group: 'carry', desc: L('跑得更快，更不容易累。', 'Run faster, tire slower.'),
    at: [1, 4, 8], look: [L('静音跑鞋', 'Quiet Runners'), L('气垫高帮靴', 'Air-Cushion High-Tops'), L('喷射跑靴', 'Jet Boots')],
    say: (e) => L(`移动速度 +${P(up('shoes', 'moveSpeed', e))}`, `Move speed +${P(up('shoes', 'moveSpeed', e))}`), more: (a, b) => { const d = P(b.moveSpeed / a.moveSpeed - 1); return L(`再跑快 ${d}`, `Run ${d} faster`); } },
  // —— 对付安保
  jammer: { name: L('信号干扰器', 'Jammer'), group: 'guard', desc: L('拖住安保公司的调度电话。', "Keeps the security company's phone busy."),
    at: [1, 4, 8], look: [L('耳机天线', 'Headset Antenna'), L('背负天线', 'Backpack Antenna'), L('旋转雷达', 'Spinning Radar')],
    say: (e) => L(`安保晚到 ${Math.round(e.timeBonus)} 秒`, `Security ${Math.round(e.timeBonus)}s later`), more: (a, b) => { const n = Math.round(b.timeBonus - a.timeBonus); return L(`安保再晚到 ${n} 秒`, `${n} more quiet second${n > 1 ? 's' : ''}`); } },
  flash: { name: L('闪光弹', 'Flashbang'), group: 'guard', desc: L('随身自带一颗，能震晕附近的保安。每升一级多带一颗。', 'Start with one flashbang to stun nearby guards. Each upgrade adds one more.'),
    at: [1, 3, 5], look: [L('胸挂闪光弹', 'Chest-Clip Flashbang'), L('弹链背带', 'Bandolier'), L('满挂弹带', 'Loaded Bandolier')],
    say: (e) => { const n = Math.round(e.flashN); return L(`每次带 ${n} 颗`, `Carry ${n} per job`); }, more: (a, b) => { const n = Math.round(b.flashN - a.flashN); return L(`多带 ${n} 颗`, `${n} more per job`); } },
  vest: { name: L('金蝉外套', 'Slip-Away Coat'), group: 'guard', desc: L('被抓住时脱掉外套就跑。', 'Grabbed? Leave them the coat and run.'),
    at: [1, 2, 3, 4], look: [L('防风夹克', 'Windbreaker'), L('皮质风衣', 'Leather Trench Coat'), L('铆钉战衣', 'Studded Jacket'), L('金蝉外套', 'Slip-Away Coat')],
    say: (e) => { const n = Math.round(e.hearts); return L(`能挣脱 ${n} 次`, `Break free ${n} times`); }, more: (a, b) => { const n = Math.round(b.hearts - a.hearts); return L(`多挣脱 ${n} 次`, `Break free ${n} more time${n > 1 ? 's' : ''}`); } },
  // —— 车上
  cargo: { name: L('加长车厢', 'Long Cargo Bay'), group: 'van', desc: L('装得多，才搬得多。', 'More room, more loot.'),
    at: [1, 4, 7, 10, 14], look: [L('车顶货架', 'Roof Rack'), L('侧挂货箱', 'Side Boxes'), L('高顶货厢', 'High-Roof Box'), L('双后桥六轮', 'Six-Wheel Rear'), L('重装运钞卡车', 'Armored Cash Truck')],
    say: (e) => { const n = Math.round(e.vanSlots); return L(`车位 ${n} 格`, `${n} van slots`); }, more: (a, b) => { const n = Math.round(b.vanSlots - a.vanSlots); return L(`多装 ${n} 格货`, `Room for ${n} more`); } },
  engine: { name: L('涡轮引擎', 'Turbo Engine'), group: 'van', desc: L('重车也能甩开警车。', 'Outrun the cops, even with a full van.'),
    at: [1, 3, 5, 8, 10], look: [L('镀铬排气', 'Chrome Exhaust'), L('车顶进气斗', 'Roof Scoop'), L('侧排双烟囱', 'Twin Side Stacks'), L('外露增压机头', 'Exposed Supercharger'), L('喷火双涡轮', 'Fire-Breathing Twin Turbo')],
    say: (e) => L(`极速 +${P(e.topSpeed - 1)}，满载只慢 ${P(e.loadPenalty)}`, `Top speed +${P(e.topSpeed - 1)}, full load -${P(e.loadPenalty)}`), more: (a, b) => { const d = P(b.topSpeed - a.topSpeed); return L(`极速再快 ${d}`, `Top speed +${d}`); } },
  armor: { name: L('防弹钢板', 'Armor'), group: 'van', desc: L('挨撞掉的货更少。', 'Lose less loot when you get hit.'),
    at: [1, 3, 5, 8, 10], look: [L('防撞杠', 'Bull Bar'), L('侧装甲板', 'Side Plates'), L('防弹窗栅', 'Window Grilles'), L('推土铲车头', 'Dozer Blade'), L('全身重甲', 'Full Plate')],
    say: (e) => { const n = Math.round(e.armorHP); return L(`车体耐久 ${n}`, `Van toughness ${n}`); }, more: (a, b) => { const d = P(b.armorHP / a.armorHP - 1); return L(`车再耐撞 ${d}`, `Van ${d} tougher`); } },
  tires: { name: L('防爆胎', 'Run-Flat Tires'), group: 'van', desc: L('转向更跟手，三级起不怕钉刺带。', 'Sharper steering. Spike-proof from level 3.'),
    at: [1, 3, 6], look: [L('加宽轮胎', 'Wide Tires'), L('越野大脚胎', 'Off-Road Tires'), L('装甲轮毂', 'Armored Wheels')],
    say: (e) => L(`操控 +${P(e.handling - 1)}`, `Handling +${P(e.handling - 1)}`) + (e.spikeProof ? L('，不怕钉刺带', ', spike-proof') : ''), more: (a, b) => (b.spikeProof && !a.spikeProof ? L('不再怕钉刺带', 'Spike strips stop hurting') : L(`转向再灵 ${P(b.handling - a.handling)}`, `Steering +${P(b.handling - a.handling)}`)) },
  nitro: { name: L('氮气加速', 'Nitro Boost'), group: 'van', desc: L('喷射加速，擦车会回充。', 'Longer boosts. Near misses refill it.'),
    at: [1, 3, 5, 8], look: [L('车侧氮气罐', 'Side Canister'), L('双喷口', 'Twin Nozzles'), L('火箭尾翼', 'Rocket Wing'), L('四联推进器', 'Quad Thrusters')],
    say: (e) => L(`氮气罐 ${P(e.nitroCap)}`, `Nitro tank ${P(e.nitroCap)}`), more: (a, b) => { const d = P(b.nitroCap / a.nitroCap - 1); return L(`氮气多 ${d}`, `${d} more nitro`); } },
};
/** 单子上分几组，按这个次序。group 是上面写的 */
export const GEAR_GROUPS = [{ id: 'carry', name: L('搬运', 'Hauling') }, { id: 'guard', name: L('对付安保', 'Security') }, { id: 'van', name: L('货车改装', 'Van Upgrades') }];

export const GEAR = Object.fromEntries(Object.entries(T).map(([id, t]) => { const { base: b, up: k, ...eff } = GROW[id], max = Object.values(eff)[0].length - 1; return [id, { id, ...t, max, eff, price: Array.from({ length: max }, (_, i) => ECO.entry[id]?.[i] ? priceTag(Math.min(ECO.limit[id]?.[i] ?? Infinity, ECO.entry[id][i] * ECO.priceK)) : round(b * k ** i * ECO.priceK)) }]; }));
export const GEAR_IDS = Object.keys(GEAR);
/** 哪几样长在车上，其余长在猫身上（装备页、货车页） */
export const ON_VAN = GEAR_IDS.filter((id) => GEAR[id].group === 'van');
/** 第 lv 级的属性 { bagCap: 3 }。lv 可以是小数：买下那一下数字从旧滚到新用 */
export const effAt = (id, lv) => { const e = GEAR[id].eff, i = Math.min(Math.max(lv, 0), GEAR[id].max), a = Math.floor(i), k = i - a; return Object.fromEntries(Object.entries(e).map(([n, v]) => [n, k && typeof v[a] === 'number' ? v[a] + (v[a + 1] - v[a]) * k : v[a]])); };

/** 全部小级从便宜到贵排一队，再按每章的预算（ECO.purse）切开：[{ id, lv 买成第几级, price, ch 普通人大约第几章买 }]。只给机器人、战书、调平衡用，不锁人 */
export const LADDER = (() => {
  const all = GEAR_IDS.flatMap((id) => GEAR[id].price.map((price, i) => ({ id, lv: i + 1, price, ch: 1 }))).sort((a, b) => a.price - b.price || a.lv - b.lv); let sum = 0, ch = 0, cut = ECO.purse[0]; const n = all.reduce((a, x) => a + x.price, 0) / ECO.purse.reduce((a, x) => a + x, 0);
  for (const x of all) { sum += x.price; while (ch < 5 && sum > cut * n) cut += ECO.purse[++ch]; x.ch = ch + 1; } return all;
})();
