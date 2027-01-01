// 现在该干什么：永远只有一个主目标，做完自动换下一个。老街顶上那条“下一步”、街坊脚边的箭头都读它。纯函数，只看存档。
// 一条接一条：干第一单 → 买第一件装备 → 用掉技能点 → 修第一家店 → 再修几处 → 跑完这家银行的规矩 → 大活 → 去下一家 → … → 零号金库 → 回家 → 点灯 → 把街修满
import { L } from '../i18n.js';
import { ECO, STORY } from '../data/tune.js';
import { GEAR, GEAR_IDS, ON_VAN } from '../data/gear.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { LAMPS, LAMP_TEN, lampText } from '../data/lamps.js';
import { banks, placeOf } from '../data/places.js';
import { PLAZA, PLAZA_BUY, SHOPS, SHOP_IDS } from '../data/street.js';
import { ready } from '../data/ready.js';
import { advise } from './advise.js';
import { canBuy, cheapSite, price } from './eco.js';
import { detour, newRoom, variety } from './night.js';
import { points, spent } from './level.js';
import { queue, shopLv, sites } from './progress.js';
import { bigReady, blocked, chapterOf, lampOrder, lampsLeft } from './story.js';

/** 'gear:cargo' 在哪一页：gear 装备 | van 货车 | skill 技能 | street 老街。job = 今晚去哪 */
export const pageOf = (key) => { const [kind, id] = String(key || '').split(':'); return kind === 'gear' ? (ON_VAN.includes(id) ? 'van' : 'gear') : kind === 'tal' ? 'skill' : kind === 'shop' || kind === 'plaza' ? 'street' : 'job'; };
const go = (key, page = pageOf(key)) => ({ page, key }), job = (place = null) => ({ page: 'job', key: place });
const nameOf = (key) => { const [kind, id] = key.split(':'); return (kind === 'shop' ? SHOPS[id] : kind === 'plaza' ? PLAZA[id] : GEAR[id]).name; };
/** 攒钱做某样：钱够了进度就是满的 */
const saving = (d, key) => { const need = price(d, key); return { have: Math.min(d.cash, need), need, unit: 'cash' }; };
/** 钱够了就别再说“攒钱”，直接叫人去修 */
const rich = (d, key) => canBuy(d, key).ok;

/** 修街：再修几处。工地占满了就去干活，回来揭幕 */
function mend(d, text, reward, have, need) {
  const q = queue(d), at = cheapSite(d), n = Math.max(1, need - have); if (q.list.length && (!q.free || !at || q.list.length >= n)) return { id: 'open', text: L(`干一单，回来${nameOf(`${q.list[0].k}:${q.list[0].id}`)}就开张`, `Do a job. ${nameOf(`${q.list[0].k}:${q.list[0].id}`)} opens when you get back`), have: 0, need: 1, go: job(), reward: L('新店揭幕', 'A grand opening') };
  return { id: 'street', text, have, need, go: go(at || 'shop:tea', 'street'), reward };
}
/** skip = 'skill'：不提技能点（手指正指着“出发”的时候）。→ { id, text 一句话, have, need 进度, unit 'n' 个数 | 'cash' 钱, go:{ page, key } 按“去看看”去哪, reward 做完有什么 } */
export function goal(d, skip = '') {
  const g = pick(d, skip), c = g.go.page === 'job' && detour(d);
  // 储备库连劫回来还差最后一单，或换家也没新规矩，顺手给广场添件摆设。揭幕不挡大活，也不多跑一趟。
  const last = g.id === 'case' && g.need === 1 && d.street.snap?.kind === 'chain' && d.street.snap.place === g.go.key;
  if (d.story.ch === 6 && !d.street.build.length && (last || c?.kind === 'bank' && variety(d, c) < STORY.variety.lesson)) {
    const at = PLAZA_BUY.map((id) => 'plaza:' + id).filter((key) => rich(d, key)).sort((a, b) => price(d, a) - price(d, b))[0];
    if (at) return { id: 'plaza', unit: 'n', text: L(`给老街添个${nameOf(at)}，回来揭幕`, `Add ${nameOf(at)}. See it when you get back`), have: 0, need: 1, go: go(at), reward: g.text };
  }
  if (c && c.kind !== 'big') {
    const name = placeOf(c.place).name, text = c.bounty ? L(`去${name}看看委托`, `Check the bounty at ${name}`) : c.shadow ? L(`去${name}找老物件`, `Hunt for a keepsake at ${name}`) : newRoom(d, c) ? L(`去${name}探探新房间`, `Scout a new room at ${name}`) : L(`换个地方，去${name}`, `Try ${name} tonight`);
    return { id: g.id === 'open' ? 'open' : 'detour', unit: 'n', text, have: 0, need: 1, go: job(c.place), reward: g.id === 'big' || g.id === 'open' ? g.text : L('原来的活还在', 'Your usual job is still there') };
  }
  return { unit: 'n', ...g, have: Math.min(g.have, g.need) };
}
function pick(d, skip) {
  const s = d.story, ch = Math.min(s.ch, 7), best = (kind) => advise(d, kind)[0], bought = GEAR_IDS.reduce((a, id) => a + d.gear[id], 0), pts = points(d), shops = SHOP_IDS.filter((id) => id !== 'garage' && id !== 'noodle' && (shopLv(d, id) || d.street.build.some((b) => b.id === id))).length;
  if (s.ended) { const left = lampsLeft(d); if (left.length) return after(d, left); }
  if (!d.stat.runs) return { id: 'first', text: L('去信用社干第一单', 'Pull your first job at the credit union'), have: 0, need: 1, go: job('corner'), reward: L('回来就有钱买装备', 'Come back with money for gear') };
  if (!bought) { const b = best('gear'); return { id: 'gear', text: L('买第一件装备', 'Buy your first gear'), have: 0, need: 1, go: go(b.key), reward: L(`推荐${GEAR[b.key.slice(5)].name}，${b.gain}`, `Try ${GEAR[b.key.slice(5)].name}: ${b.gain}`) }; }
  if (d.stat.runs >= ECO.skillAt && pts && !spent(d) && skip !== 'skill') { const b = best('tal'); return { id: 'skill', text: L(`升级了，有 ${pts} 点技能点可以用`, `You leveled up. ${pts} skill points to spend`), have: 0, need: 1, go: go(b?.key || 'tal:apprais'), reward: b?.gain || '' }; }
  const repair = SHOP_IDS.find((id) => d.street.returned[id] && d.street.shops[id] < (id === 'garage' ? 2 : 1));
  if (repair && !d.street.build.some((x) => x.id === repair)) { const at = 'shop:' + repair; return { id:'shop', text: (rich(d,at) ? L('修好','Repair ') : L('攒钱修','Save for ')) + nameOf(at), ...saving(d,at), go:go(at), reward:L('大家伙归你了','Keep the gadget') }; }
  if (s.ended || s.ch > 7) return full(d);
  const big = bigReady(d), b = blocked(d), now = chapterOf(d), at = banks().find((p) => p.chapter === ch), been = at && d.places[at.id]?.runs > 0, open = at && (ch === 1 || ready('place', at.id));
  if (big) return { id: 'big', text: L(`今晚有大活：${L(...BIGJOBS[big].name)}`, `Big job tonight: ${L(...BIGJOBS[big].name)}`), have: 0, need: 1, go: job(BIGJOBS[big].place), reward: L('金猫又多一件，还开新银行', 'Another piece of the cat, and a new bank') };
  if (ch < 7 && !open) return full(d); // 下一家还没做好：先把街修满
  // 储备库开张时先拿照片钱开工，和第一趟搬货同时办完，避免最后几晚连着等交货。
  if (ch < 7 && !been && !(ch === 6 && b?.street && rich(d,cheapSite(d)))) return { id: 'bank', text: L(`去新银行看看：${at.name}`, `Hit the new bank: ${at.name}`), have: 0, need: 1, go: job(at.id), reward: L('货更值钱', 'Better loot') };
  if (b?.garage) return { id: 'garage', text: rich(d, 'shop:garage') ? L('钱够了，把快搬公司翻新到二级', 'You can afford garage level 2') : L('攒钱把快搬公司翻新到二级', 'Save up for garage level 2'), ...saving(d, 'shop:garage'), go: go('shop:garage'), reward: L('拖得动金猫了', 'Strong enough to tow the cat') };
  if (b?.street && (ch === 1 || !cheapSite(d) && !d.street.build.length)) return { id:'search', text:d.street.loan ? L('试试借来的大家伙','Try your borrowed gadget') : L('去银行找街坊丢的东西','Find the missing keepsakes'), have:0, need:1, go:job(at.id), reward:L(...now.say) };
  if (b?.street) return mend(d, L(`再修 ${b.street} 处，开大活`, `Fix ${b.street} more spot${b.street > 1 ? 's' : ''} to unlock the big job`), L('有人带图纸来', 'Somebody brings blueprints'), sites(d), now.need);
  if (ch === 7) return !b ? { id: 'cat', text: L('都齐了，去接金猫回家', "All set. Let's bring the cat home"), have: 0, need: 1, go: job('zero'), reward: L('金猫回家', 'The cat comes home') } : { id: 'prep', text: L(`还有 ${b.beats} 样要准备`, `${b.beats} thing${b.beats > 1 ? 's' : ''} left to prepare`), have: 0, need: b.beats, go: job('zero'), reward: L('去零号金库', 'On to Vault Zero') };
  if (b?.beats) return { id: 'case', text: L(`再去${at.name}干 ${b.beats} 单，开大活`, `${b.beats} more job${b.beats > 1 ? 's' : ''} at ${at.name} to unlock the big job`), have: 0, need: b.beats, go: job(at.id), reward: L('有人带图纸来', 'Somebody brings blueprints') };
  return full(d);
}
const ALL = SHOP_IDS.length * 3 + Object.keys(PLAZA).filter((id) => !PLAZA[id].later).length;
/** 街一共能修到几处：全部内容都开了就是 40；后面几章还没做好的时候，只算现在真能修的，不报一个到不了的数 */
function whole(d) {
  if (SHOP_IDS.every((id) => ready('shop', id)) && PLAZA_BUY.every((id) => ready('plaza', id))) return ALL; const ch = d.story.ch;
  return sites(d) + SHOP_IDS.reduce((a, id) => a + (ready('shop', id) ? Math.max(0, (SHOPS[id].two <= ch ? 2 : SHOPS[id].open <= ch ? 1 : 0) - shopLv(d, id)) : 0), 0) + PLAZA_BUY.filter((id) => ready('plaza', id) && PLAZA[id].ch <= ch && !d.street.plaza[id]).length;
}
/** 主线没有下一步了：街修满 → 装备升满 → 随便干 */
function full(d) {
  const n = sites(d), at = cheapSite(d), all = whole(d); if (n < all && (at || d.street.build.length)) return mend(d, L(`把老街修满 ${all} 处`, `Fix up all ${all} spots on the street`), L('每样都多赚一点', 'Every one pays a little more'), n, all);
  const lv = GEAR_IDS.reduce((a, id) => a + d.gear[id], 0), max = GEAR_IDS.reduce((a, id) => a + GEAR[id].max, 0), b = advise(d, 'gear')[0]; if (b) return { id: 'max', text: L('把装备和货车升满', 'Max out your gear and van'), have: lv, need: max, go: go(b.key), reward: b.gain };
  return { id: 'free', text: L('再干一票', 'One more job'), have: 0, need: 1, go: job(), reward: L('刷新最好成绩', 'Beat your best haul') };
}
/** 结局以后：先把灯会那十盏点齐，再说印钞厂、吞金港后加的那两盏 */
function after(d, left) {
  const id = lampOrder(d).find((k) => left.includes(k)), l = LAMPS[id], place = placeOf(l.place).name, want = lampText(id, d.story.lampDim[id]), need = l.extra ? Object.values(LAMPS).filter((x) => x.extra).length : LAMP_TEN.length;
  const have = Object.keys(d.lamps).filter((k) => LAMPS[k] && !!LAMPS[k].extra === !!l.extra).length;
  const text = l.extra ? L(`额外灯 · ${l.name}　${place}，${want}`, `Extra · ${l.name} at ${place} · ${want}`) : L(`十盏灯 · ${l.name}　${place}，${want}`, `${l.name} at ${place} · ${want}`);
  return { id: 'lamps', text, have, need, go: { page: 'lamps', key: id }, reward: l.extra ? L('不计入十盏', 'Outside the ten') : L('十盏全亮拿金色帽兜', 'Light all ten for the Golden Hood') };
}
