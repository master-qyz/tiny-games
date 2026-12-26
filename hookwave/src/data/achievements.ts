// 成就：记的是「有意思的一次」，不是「重复了多少遍」。catch 类在每竿结算时判，其余在任何状态变化后判。
import type { EnvState, RegionId, Species } from '../core/types';
import type { FightResult, FishInstance } from '../sim/fight/api';
import type { Save } from '../sim/progress/api';
import { CHAINS } from './chains';
import { HOME } from './home';
import { AGAIN, NAMED, NAMED_REGIONS, namedIn } from './named';
import { REGION_LIST } from './regions';
export interface AchCatch { r: FightResult; f: FishInstance; sp: Species; region: RegionId; zone?: string; env: EnvState; landed: boolean; gear: number }
export interface AchEnv { s: Save; n: (k: string) => number; /** 该鱼种精通 0..5 */ rank: (sp: string) => number; sp: (id: string) => Species | undefined }
export interface AchDef { id: string; name: string; desc: string; hide?: boolean; /** 立起这面旗之前，单子上不列它 */ after?: string; pearl?: number; caught?: (c: AchCatch, e: AchEnv) => boolean; state?: (e: AchEnv) => boolean }
const K = (id: string, name: string, desc: string, caught: AchDef['caught'], pearl?: number, hide?: boolean): AchDef => ({ id, name, desc, caught, pearl, hide });
const S = (id: string, name: string, desc: string, state: AchDef['state'], pearl?: number, hide?: boolean): AchDef => ({ id, name, desc, state, pearl, hide });
const N = (id: string, name: string, desc: string, state: AchDef['state'], pearl?: number): AchDef => ({ id, name, desc, state, pearl, after: 'named_open' });
const dexN = (e: AchEnv) => Object.values(e.s.dex).filter((d) => d.n > 0).length;
const land = (f: (c: AchCatch, e: AchEnv) => boolean) => (c: AchCatch, e: AchEnv) => c.landed && f(c, e);
const quality = (c: AchCatch) => c.r.links[c.r.links.length - 1]?.quality ?? c.r.quality;
const techDone = (c: AchCatch, t: string) => { const x = c.r.techs[t as keyof typeof c.r.techs]; return x ? x.perfect + x.good : 0; };

export const ACHIEVEMENTS: AchDef[] = [
  // ── 头几天 ──
  K('first', '零钱', '钓上第一条鱼。它值多少不重要', land(() => true)),
  K('snap1', '学费', '第一次断线。外婆说，她断过的线能绕岛三圈', (c) => c.r.outcome === 'snapped'),
  K('letgo', '不是它', '听出是谁之后，没有顿竿，放它走了', (c) => c.r.outcome === 'left'),
  K('early', '手比脑子快', '鱼还没咬，你先顿了', (c) => c.r.outcome === 'spooked', undefined, true),
  K('barehand', '五个动作', '不放任何技能，钓起一条不低于自己装备阶的鱼', land((c) => !Object.values(c.r.casts).some((v) => v > 0) && c.f.pow >= c.gear - 0.25)),
  K('perfect1', '一个字没错', '一场里拆招不下五次，全部完美', land((c) => c.r.perfects >= 5 && !c.r.goods && !c.r.misses), 1),
  K('nohurt', '琴还在匣里', '三阶以上的鱼，弦韧一点没掉', land((c) => c.f.tier >= 3 && c.r.minLineHp >= c.r.end.hpMax - 0.5)),
  K('brink', '差一口气', '三阶以上的鱼，弦韧剩不到百分之五时才起上来', land((c) => c.f.tier >= 3 && c.r.minLineHp <= c.r.end.hpMax * 0.05), 1),
  K('fast', '它还没热身', '五阶以上的鱼，四十秒内起鱼', land((c) => c.f.tier >= 5 && c.r.time <= 40)),
  K('long', '耗到太阳落山', '一场搏斗超过十分钟，最后赢的是你', land((c) => c.r.time >= 600)),
  // ── 手上的功夫 ──
  K('prophet', '未卜先知', '一场里做出六次先机', land((c) => c.r.earlies >= 6), 1),
  K('strings', '背下来了', '一场里三串连段全部拆完', land((c) => c.r.strings >= 3)),
  K('combo30', '行云', '连拆三十招不失手', (c) => c.r.maxCombo >= 30, 2),
  K('breaks', '翻来覆去', '一场里让同一条鱼翻白五次', land((c) => c.r.breaks >= 5)),
  K('onebreak', '一句话的事', '只破势一次就起鱼，对手不低于五阶', land((c) => c.f.tier >= 5 && c.r.breaks === 1)),
  K('nobreak', '讲道理', '不破势，硬是把五阶以上的鱼溜累了', land((c) => c.f.tier >= 5 && c.r.breaks === 0)),
  K('still', '木头人', '一场里静手化解四次', land((c) => techDone(c, 'still') >= 4)),
  K('rhythm', '一起唱', '一场里合拍完美三次', land((c) => (c.r.techs.rhythm?.perfect ?? 0) >= 3)),
  K('track', '信弦', '一场里辨真三次，每次都第一下就指对', land((c) => (c.r.techs.track?.perfect ?? 0) >= 3 && !(c.r.techs.track?.miss))),
  K('doubt', '不上当', '识破假字三次，还没被骗过一次', land((c) => techDone(c, 'doubt') >= 3 && !(c.r.techs.doubt?.miss))),
  K('steer', '骑浪的人', '被拖着跑了一路，船没磕一下', land((c) => techDone(c, 'steer') >= 2 && c.r.crashes === 0), 1),
  K('crash', '这艘船有自己的想法', '一场里撞了六次还是把鱼钓上来了', land((c) => c.r.crashes >= 6), undefined, true),
  K('songs', '开了一场独奏会', '一场里成曲八支', land((c) => c.r.songs >= 8)),
  S('alltech', '十六般手艺', '十六种手法都成功用过', (e) => Object.values(e.s.fam).filter((v) => (v ?? 0) > 0).length >= 16, 3),
  S('techmaster', '不用想', '任意一种手法成功三百次', (e) => Object.values(e.s.fam).some((v) => (v ?? 0) >= 300), 1),
  // ── 以小博大，以大欺小 ──
  K('giantkill', '蚂蚁和大象聊了聊', '钓起比自己装备高两阶的鱼', land((c) => c.f.pow >= c.gear + 2), 2),
  K('tiny', '尺寸问题', '钓上一条体长只到成体下限的七阶以上大鱼，它很尴尬', land((c) => c.f.tier >= 7 && c.f.len <= c.sp.len[0] * 1.05), undefined, true),
  K('big1', '它是不是又长了', '钓上第一条巨物', land((c) => !!c.f.big)),
  K('gold1', '一闪', '钓上第一条金鳞', land((c) => !!c.f.gold), 1),
  K('goldbig', '不合理', '一条既是巨物又是金鳞的鱼', land((c) => !!c.f.gold && !!c.f.big), 5, true),
  K('goldtiny', '最贵的零钱', '一条金色的沙丁', land((c) => !!c.f.gold && c.sp.id === 'sardine'), 1),
  K('m3', '比我长', '钓上一条超过三米的鱼', land((c) => c.f.len >= 3)),
  K('m10', '比船长', '钓上一条超过十米的鱼', land((c) => c.f.len >= 10), 1),
  K('m100', '比街长', '钓起一条超过一百米的', land((c) => c.f.len >= 100), 2),
  K('m1000', '不知其几千里', '钓起一条超过一千米的', land((c) => c.f.len >= 1000), 3),
  K('ton', '秤坏了', '钓上一条超过一吨的鱼。胖橘拒绝赔秤', land((c) => c.f.mass >= 1000)),
  // ── 脾气与交情 ──
  K('rival', '好久不见', '钓起一条老相识', land((c) => !!c.f.scar), 1),
  K('rival3', '不打不相识', '一条跑过三次的鱼，第四次见面', land((c) => (c.f.scar ?? 0) >= 3), 2),
  S('moods', '看脸色', '五种脾气的鱼都钓过', (e) => ['lie', 'jing', 'chen', 'ao', 'juan'].every((m) => e.n('mood:' + m) > 0)),
  K('juan', '它只是累了', '让一条「倦」的鱼跑掉了', (c) => !c.landed && c.f.mood === 'juan' && c.r.outcome !== 'left', undefined, true),
  S('free10', '相忘于江湖', '放生十条能卖钱的鱼', (e) => e.n('freed') >= 10, 1),
  S('haima2', '成双', '养了两条醉海马。它们每天早上跳舞', (e) => e.s.pond.filter((f) => f.sp === 'seahorse').length >= 2, 1, true),
  // ── 食物链 ──
  S('chain5', '取名的人', '应验五个链名', (e) => e.s.chains.length >= 5, 1),
  S('chain15', '说书先生', '应验十五个链名', (e) => e.s.chains.length >= 15, 2),
  S('chainall', '食物链的顶端是你', '链名录全部应验', (e) => e.s.chains.length >= CHAINS.length, 8),
  K('chainlose', '一网打尽，网没了', '接到四环以上时断线，满盘皆输', (c) => !c.landed && c.r.links.length >= 3, undefined, true),
  K('restraint', '见好就收', '三环时收手，每条品相都在八十以上', land((c) => c.r.links.length === 3 && c.r.links.every((l) => l.quality >= 80)), 1),
  // ── 天时地利 ──
  K('storm', '雷公的邻居', '风暴天钓起五阶以上的鱼', land((c) => c.env.weather === 'storm' && c.f.tier >= 5)),
  K('dawn', '比鸡早', '天亮前后，在鲸骨潮池钓上一条鱼', land((c) => c.zone === 'q7')),
  K('secrets', '不该在的时候在', '在秘境里钓上一条鱼', land((c) => REGION_LIST.some((g) => g.zones.some((z) => z.id === c.zone && z.secret))), 1),
  S('allsecret', '地图背面', '每片海藏着的秘境，一处不落都去过', (e) => REGION_LIST.flatMap((g) => g.zones.filter((z) => z.secret)).every((z) => e.s.flags['zone:' + z.id]), 4),
  K('mossback_before', '踩着它说它坏话', '在负屿还是一座岛的时候，在它旁边钓上一条鱼', land((c) => c.zone === 'y6'), undefined, true),
  S('bottle1', '有人写了信', '捞起一只漂流瓶', (e) => e.n('bottle') >= 1),
  S('bottle20', '海的收件人', '捞起二十只漂流瓶', (e) => e.n('bottle') >= 20, 2),
  S('north', '罗盘不想说话', '驶进北冥', (e) => e.s.unlocked.includes('hush') && !!e.s.flags['sea:hush'], 1),
  S('sky', '上面', '驶进天海', (e) => !!e.s.flags['sea:skysea'], 2),
  // ── 归岛与生意 ──
  S('sell1', '第一笔账', '把鱼卖给胖橘。它把秤砣换了一只', (e) => e.n('sold') >= 1),
  S('onebig', '这笔够吃一年', '单条鱼卖出一万文以上', (e) => (e.s.records['bestsale'] ?? 0) >= 10000, 1),
  S('broke', '两袖清风', '买完东西，口袋里正好不剩一文', (e) => e.n('spent') > 0 && e.s.coin === 0 && e.s.lv >= 5, 2, true),
  S('rich', '胖橘来借钱了', '身上有五十万文', (e) => e.s.coin >= 500000, 2),
  S('build1', '动土', '归岛盖起第一座建筑', (e) => Object.values(e.s.home).some((v) => v > 0)),
  S('build10', '像个家了', '十座建筑都立起来', (e) => HOME.every((h) => (e.s.home[h.id] ?? 0) >= 1), 2),
  S('buildmax', '安居', '十座建筑全部修到五级', (e) => HOME.every((h) => (e.s.home[h.id] ?? 0) >= 5), 10),
  S('nap', '看守失职', '晒场攒满了也没人来收', (e) => e.n('dryfull') > 0, undefined, true),
  S('tea8', '茶都喝过了', '八种茶都喝过一盏', (e) => e.n('teakinds') >= 8, 1),
  S('contract30', '岛上的老好人', '交付三十份委托', (e) => e.n('contracts') >= 30, 2),
  S('ship3', '换过三条船', '拥有三艘船。旺财号还停在原处', (e) => e.s.ships.length >= 3, 1),
  S('weightless', '泛若不系之舟', '得到那艘没有名字的船', (e) => e.s.ships.includes('weightless'), 3),
  S('temper10', '炉火', '把一件装备淬到 +10', (e) => Object.values(e.s.gear).some((g) => g.plus >= 10), 2),
  S('reforge', '老伙计', '把一件装备重斫三阶以上，舍不得换', (e) => e.n('forgemax') >= 3, 2),
  S('pond20', '它现在比我能打', '把一条役鱼养到二十级', (e) => e.s.pond.some((f) => f.lv >= 20), 2),
  // ── 图鉴 ──
  S('dex16', '翻开第一页', '认得十六种鱼', (e) => dexN(e) >= 16, 1),
  S('dex64', '半本书', '认得六十四种鱼', (e) => dexN(e) >= 64, 3),
  S('dex128', '子非鱼，安知我不知鱼', '认得一百二十八种鱼', (e) => dexN(e) >= 128, 8),
  S('soul1', '第一枚魄', '得到一枚鱼魄。它在掌心里游了一圈', (e) => Object.keys(e.s.dex).some((k) => e.rank(k) >= 3)),
  S('soul50', '满竿都是别人的本事', '得到五十枚鱼魄', (e) => Object.keys(e.s.dex).filter((k) => e.rank(k) >= 3).length >= 50, 4),
  S('rank5', '知己', '把一种七阶以上的鱼精通到顶', (e) => Object.keys(e.s.dex).some((k) => (e.sp(k)?.tier ?? 0) >= 7 && e.rank(k) >= 5), 2),
  S('friends', '一生之敌', '同一种鱼，从你手里跑掉过七次', (e) => Object.values(e.s.dex).some((d) => (d.lost ?? 0) >= 7), 1, true),
  // ── 尽头 ──
  S('expwin', '天涯归来', '走完一次天涯远航', (e) => e.s.expedition.wins >= 1, 1),
  S('exp10', '天涯若比邻', '走过第十重天阶', (e) => e.s.expedition.best >= 10, 4),
  S('exp20', '没有更远了', '走过第二十重天阶', (e) => e.s.expedition.best >= 20, 10),
  S('atlas', '化而为鸟', '把鲲唤醒', (e) => !!e.s.flags['giant_atlas'], 10),
  // ── 有名字的鱼 ──
  N('nm1', '有名有姓', '见过一条有名字的鱼。它也见过你了', (e) => NAMED.some((n) => e.s.flags[n.id]), 1),
  N('nm3', '一桌坐齐', '一片海里三条有名字的，都见过', (e) => NAMED_REGIONS.some((r) => namedIn(r).length > 0 && namedIn(r).every((n) => e.s.flags[n.id])), 2),
  N('nm9', '一照面就懂', '有九条，头一回照面就见成了', (e) => NAMED.filter((n) => e.s.flags[n.id] && e.s.named?.[n.id]?.tries === 1).length >= 9, 4),
  N('nm27', '名册写满了', '二十七条，一条不差', (e) => NAMED.length > 0 && NAMED.every((n) => e.s.flags[n.id]), 10),
  N('nmfriend', '老地方见', '同一条有名字的鱼，会过五回', (e) => NAMED.some((n) => (e.s.flags[n.id] ?? 0) >= 5), 2),
  N('nmhard', '它也佩服你', '同一条有名字的鱼，败给它五回，还是见成了', (e) => NAMED.some((n) => e.s.flags[n.id] && (e.s.named?.[n.id]?.tries ?? 0) - e.s.flags[n.id]! >= 5), 2),
  N('yx1', '别来无恙', '海主换了个样子回来，你认出来了', (e) => AGAIN.some((n) => e.s.flags[n.id]), 2),
  N('yx8', '八位都来过了', '八位海主，各见了第二回', (e) => AGAIN.length > 0 && AGAIN.every((n) => e.s.flags[n.id]), 8),
  N('later18', '后来呢', '十八件「后来」，都有了下文', (e) => e.s.done.filter((id) => id.startsWith('s12_')).length >= 18, 5),
  N('booklast', '最后一页', '庄先生把笔递给了你', (e) => !!e.s.flags['book_last'], 5),
  S('stay', '再抛一竿', '天海开了以后，回青螺湾钓一条沙丁', (e) => e.n('homeagain') > 0, 1, true),
];
export const ACH_MAP: Map<string, AchDef> = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
