// 成就：只给平台（Steam）用，游戏里没有成就页。条件全从存档和刚打完的这一单推，不另外数数。
//   feats(save, run)  现在达成了哪些 → [id]。纯函数，不改存档
//   earn(save, run)   同上，再把新的记进 save.seen['feat:<id>'] = 第几单 → 这次新达成的 [id]。结算后、结局后各叫一次，把返回的 id 逐个交给 platform.achieve
// 为什么要记：有一半只看得出“这一单做到了”，下一单就看不出来了；记下来以后，平台那边晚接上、换了机器，把记着的再报一遍就补齐了（报两遍没关系）。
// name、say 是填进平台后台的字；hide = 达成以前不给看，免得把故事说破。
import { L } from '../i18n.js';
import { COLS } from '../data/kit.js';
import { PART_IDS, RELIC_IDS } from '../data/street.js';
import { LAMPS, LAMP_IDS } from '../data/lamps.js';
import { sets, litLevel, sites } from './progress.js';

/** 成就里的几个目标数。不是平衡数字，改了等于改成就，上架以后不能动 */
const N = { tower: 15, swish: 10, jam: 6, layers: 5, sites: 40 };
const FEAT = 'feat:', SIGN = 'sign:', has = (run, type) => run.cargo.some((c) => c.type === type), job = (run, id) => run.ok && run.night.take && run.night.bounty === id && !!run.jobOk;
/** ok(存档, 刚打完的那一单 | null)。看 run 的那几条，run 不在就是没做到 */
const f = (id, name, say, ok, hide = false) => ({ id, name, say, ok, hide });
export const FEATS = [
  f('first',    L('开门第一单', 'House Call'),              L('第一次得手', 'Pull off your first job'),                                               (d) => d.stat.wins > 0),
  f('noodles',  L('先吃碗面', 'Noodles First'),            L('深夜面馆开张', 'Reopen Midnight Noodles'),                                             (d) => litLevel(d, 'noodle') > 0),
  f('dive',     L('差点没赶上', 'So Close!'),              L('扑上车尾，逃出银行', 'Escape by diving into the back of the van'),                     (d) => d.stat.leaps > 0),
  f('kick',     L('慢走不送', 'Mind the Door'),            L('踢上门，把保安关在外面', 'Kick a door shut in a guard\'s face'),                        (d, run) => run?.rooms.kicked > 0),
  f('coin',     L('第一件', 'One Down'),                   L('把开市金币带回老街', 'Bring the Opening-Day Coin home'),                               (d) => !!d.story.got.coin),
  f('casino',   L('虎口夺食', 'Out of the Tiger\'s Mouth'), L('带着金虎币离开吞金乐宫', 'Leave The Gulp with Tiger Coins in the van'),               (d, run) => !!run?.ok && run.place.id === 'casino' && has(run, 'token')),
  f('chew',     L('再嚼一次', 'One More Chew'),            L('让老虎再嚼一次，还中了', 'Ask a tiger to chew again, and win'),                        (d, run) => !!run?.tiger?.six),
  f('dolls',    L('让他睡', 'Let Him Sleep'),               L('把套娃保险柜开到最里层，董事长没醒', 'Open the Nesting Safe to the last one without waking the Chairman'), (d, run) => !!run?.mansion?.asleep && run.mansion.layer >= N.layers),
  f('troupe',   L('好戏开场', 'The Show Goes On'),         L('凑齐第一套老物件', 'Complete your first set of keepsakes'),                             (d) => sets(d).length > 0),
  f('twelve',   L('一件不少', 'All Twelve'),               L('十二件老物件都搬回家', 'Bring all twelve keepsakes home'),                             (d) => RELIC_IDS.every((id) => d.relics.home[id])),
  f('tower',    L('别喘气', 'Don\'t Breathe'),             L(`一次抱起 ${N.tower} 根金条，整晚没塌过`, `Carry ${N.tower} gold bars at once and never drop a stack`), (d, run) => !!run && !run.quit && run.bestStack >= N.tower && !run.stackFell),
  f('swish',    L('百发百中', 'Nothing But Net'),          L(`一单往车厢里投进 ${N.swish} 袋`, `Toss ${N.swish} sacks into the van in one job`),   (d, run) => !!run && !run.quit && run.hoops >= N.swish),
  f('never',    L('没来过', 'Never Here'),                 L('做成委托“不出一声大响”', 'Finish the job "Not a Peep"'),                               (d, run) => !!run && job(run, 'silent')),
  f('signs',    L('八派都会', 'Jack of All Crews'),        L('八派的大家伙都带过一次', 'Take a big gadget from every school on a job'),            (d, run) => COLS.every((c) => d.seen[SIGN + c] || lit(run).includes(c))),
  f('twotrips', L('两趟搬完', 'Two and Done'),             L('做成委托“就跑两趟”', 'Finish the job "Two Trips Only"'),                               (d, run) => !!run && job(run, 'twotrips')),
  f('jam',      L('交通堵塞', 'Traffic Jam'),              L(`一次撤离掀翻 ${N.jam} 辆警车`, `Wreck ${N.jam} police cars in one getaway`),          (d, run) => run?.wrecks >= N.jam),
  f('gulp',     L('灯全灭了', 'Lights Out'),               L('把金猫的六件都拿回来', 'Win back all six pieces of the golden cat'),                    (d) => PART_IDS.every((id) => d.story.got[id]), true),
  f('home',     L('欢迎回家', 'Welcome Home'),             L('把金猫接回老街', 'Bring the golden cat back to Old Street'),                             (d) => d.story.ended, true),
  f('street',   L('老街亮了', 'Every Light On'),           L(`老街 ${N.sites} 处全部修好`, `Fix all ${N.sites} spots on Old Street`),               (d) => sites(d) >= N.sites),
  f('lanterns', L('十盏灯', 'Ten Lanterns'),               L('灯会的十盏灯都点亮', 'Light all ten festival lanterns'),                               (d) => LAMP_IDS.every((id) => LAMPS[id].extra || d.lamps[id]), true),
];
export const FEAT_IDS = FEATS.map((x) => x.id);
/** 这一单带了哪几派的大家伙。中途退出的不算 */
const lit = (run) => (run && !run.quit ? run.kit.road || run.kit.signs : []);

/** 已经达成的，按上面的次序：以前记下的，加上现在看得出来的 */
export const feats = (save, lastRun = null) => FEATS.filter((x) => save.seen[FEAT + x.id] || x.ok(save, lastRun)).map((x) => x.id);
/** 记下来，返回这次新达成的。战书和零号金库三幕不结算，run 传空 */
export function earn(save, run = null) {
  const no = Math.max(1, save.stat.runs), out = feats(save, run).filter((id) => !save.seen[FEAT + id]);
  for (const id of out) save.seen[FEAT + id] = no; for (const c of lit(run)) save.seen[SIGN + c] ||= no; return out;
}
/** 存档里记着的，开机时再报给平台一遍 */
export const earned = (save) => FEAT_IDS.filter((id) => save.seen[FEAT + id]);
