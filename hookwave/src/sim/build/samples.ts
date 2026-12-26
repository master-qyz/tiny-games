// 标准方案：机器人、平衡表、时长模拟与「推荐加点」按钮共用。
import type { SchoolId, SpeciesId, Tier, GearSlot } from '../../core/types';
import type { CompanionInst } from '../fight/api';
import type { BuildInput, Preset } from './api';
import { pointsAt } from '../../data/ids';
import { GEAR } from '../../data/gear';
import { SPECIES } from '../../data/species';
import { SOULS } from '../../data/souls';
import { bondId } from '../../data/bonds';
import { NODES } from './registry';
import { bondRank, defaultPreset, learnReason, nodeCost, schoolPoints, slotsAt, validatePreset } from './preset';

/** 加点次序：[节点, 目标等级]。主动技 3 甲 4 乙。前面的先学，学不了就先跳过 */
type Step = readonly [string, number];
interface Plan { steps: Step[]; /** 上场次序，靠前的优先 */ act: string[]; second: SchoolId; gear: Record<GearSlot, string[]> }
export const PLANS: Record<SchoolId, Plan> = {
  heavy: { second: 'volt', act: ['bs.pishan', 'bs.juding', 'bs.hanyue', 'bs.buzhou'], gear: { rod: ['atlasscale', 'bigrib', 'keel', 'moltencore', 'coralbranch'], reel: ['sunchaser', 'moonwheel', 'slipstream', 'songbird'], line: ['basscord', 'copperwire', 'fireproof', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'anchorhook', 'vampirefang'] },
    steps: [['bs.pishan', 1], ['bs.yingkang', 1], ['bs.qianjun', 1], ['bs.juding', 1], ['bs.laojian', 2], ['bs.heart', 1], ['bs.yingkang', 2], ['bs.pishan', 3], ['bs.hanyue', 1], ['bs.bashan', 1], ['bs.pofu', 2], ['bs.beishui', 1], ['bs.odile', 2], ['bs.qianjun', 2], ['bs.juding', 3], ['bs.juechu', 1], ['bs.bashan', 2], ['bs.buzhou', 1], ['bs.qiaoshan', 2], ['bs.beishui', 2], ['bs.buzhou', 4], ['bs.hanyue', 4], ['bs.jieli', 2], ['bs.juechu', 2], ['bs.tiesuo', 3]] },
  flow: { second: 'frost', act: ['ls.chaoxin', 'ls.yinchao', 'ls.suhui', 'ls.haina'], gear: { rod: ['atlasscale', 'bigrib', 'keel', 'fishbone', 'coralbranch'], reel: ['sunchaser', 'moonwheel', 'thunderdrum', 'songbird', 'waterwheel'], line: ['fiberoptic', 'spidersilk', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'anchorhook'] },
    steps: [['ls.chaoxin', 1], ['ls.yirang', 1], ['ls.yinchao', 1], ['ls.xuchao', 1], ['ls.shuidi', 1], ['ls.rou', 1], ['ls.heart', 1], ['ls.chaoxin', 3], ['ls.yirang', 2], ['ls.suhui', 1], ['ls.tianshang', 1], ['ls.huitou', 2], ['ls.houlang', 2], ['ls.xuchao', 2], ['ls.yinchao', 3], ['ls.shuidi', 2], ['ls.runwu', 1], ['ls.tianshang', 2], ['ls.haina', 1], ['ls.rou', 2], ['ls.yuanliu', 2], ['ls.suhui', 3], ['ls.haina', 3], ['ls.runwu', 2], ['ls.yiyi', 2], ['ls.choudao', 3]] },
  volt: { second: 'frost', act: ['jl.pili', 'jl.jingzhe', 'jl.yinlei', 'jl.leiting'], gear: { rod: ['meteor', 'lightningrod', 'redfeather', 'coralbranch'], reel: ['sunchaser', 'moonwheel', 'thunderdrum', 'songbird'], line: ['icethread', 'fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'straightpin'] },
    steps: [['jl.jingzhe', 1], ['jl.qiangxian', 1], ['jl.pili', 1], ['jl.xudian', 1], ['jl.jianwei', 1], ['jl.heart', 1], ['jl.qiangxian', 2], ['jl.pili', 3], ['jl.xudian', 2], ['jl.dianguang', 1], ['jl.leichi', 1], ['jl.ganying', 1], ['jl.yinlei', 1], ['jl.jingzhe', 3], ['jl.jianwei', 2], ['jl.dianche', 2], ['jl.yudian', 2], ['jl.leichi', 2], ['jl.cuiku', 1], ['jl.leiting', 1], ['jl.ganying', 2], ['jl.yinlei', 4], ['jl.leiting', 3], ['jl.cuiku', 2], ['jl.yunqi', 2], ['jl.tingjin', 2], ['jl.dianguang', 3]] },
  frost: { second: 'remix', act: ['st.suiyu', 'st.hanchao', 'st.bingfeng', 'st.xuanbing'], gear: { rod: ['atlasscale', 'icicle', 'moonbeam', 'keel', 'coralbranch'], reel: ['sunchaser', 'moonwheel', 'slipstream', 'songbird'], line: ['icethread', 'fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'anchorhook'] },
    steps: [['st.hanchao', 1], ['st.fengzhao', 1], ['st.hanqi', 1], ['st.suiyu', 1], ['st.ningzhi', 1], ['st.heart', 1], ['st.hanqi', 2], ['st.suiyu', 2], ['st.ningzhi', 2], ['st.guanghan', 1], ['st.suibing', 2], ['st.hanchao', 2], ['st.lixue', 1], ['st.bingjia', 1], ['st.suiyu', 3], ['st.bingfeng', 1], ['st.buhua', 2], ['st.guanghan', 2], ['st.xuanbing', 1], ['st.lixue', 2], ['st.hanchao', 3], ['st.xuanbing', 3], ['st.fengzhao', 2], ['st.shuangjiang', 2], ['st.bingjia', 2], ['st.bingfeng', 3], ['st.lengyan', 2], ['st.dudiao', 3]] },
  crew: { second: 'volt', act: ['bl.haoling', 'bl.yinling', 'bl.guojiang', 'bl.yuli'], gear: { rod: ['atlasscale', 'bigrib', 'keel', 'fishbone', 'coralbranch'], reel: ['sunchaser', 'astrolabe', 'moonwheel', 'slipstream', 'songbird'], line: ['icethread', 'fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'triplehook', 'vampirefang'] },
    steps: [['bl.haoling', 1], ['bl.xunyang', 1], ['bl.daishou', 1], ['bl.tongchou', 1], ['bl.xunyang', 2], ['bl.heart', 1], ['bl.tongchou', 2], ['bl.haoling', 2], ['bl.yinling', 1], ['bl.wanyu', 1], ['bl.zage', 2], ['bl.yuguan', 2], ['bl.haoling', 3], ['bl.guojiang', 1], ['bl.touyu', 1], ['bl.xuexing', 1], ['bl.yinling', 4], ['bl.wanyu', 2], ['bl.daishou', 2], ['bl.guojiang', 3], ['bl.xuexing', 2], ['bl.touyu', 2], ['bl.yuli', 1], ['bl.fanbu', 2], ['bl.longroad', 2], ['bl.yuli', 3]] },
  drift: { second: 'flow', act: ['cf.pobang', 'cf.jiefeng', 'cf.paomao', 'cf.updraft'], gear: { rod: ['atlasscale', 'bigrib', 'keel', 'fishbone', 'coralbranch'], reel: ['sunchaser', 'astrolabe', 'slipstream', 'songbird'], line: ['fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'anchorhook'] },
    steps: [['cf.jiefeng', 1], ['cf.yichuan', 1], ['cf.zhangfan', 1], ['cf.paomao', 1], ['cf.zuofeng', 1], ['cf.jiezhuang', 1], ['cf.heart', 1], ['cf.zhangfan', 2], ['cf.zuofeng', 2], ['cf.wanli', 1], ['cf.pobang', 1], ['cf.pobang', 4], ['cf.fengtou', 2], ['cf.qingping', 2], ['cf.jiefeng', 3], ['cf.updraft', 1], ['cf.wanli', 2], ['cf.liezi', 2], ['cf.paomao', 3], ['cf.updraft', 4], ['cf.jiezhuang', 2], ['cf.shunshou', 1], ['cf.wenduo', 1], ['cf.yichuan', 2], ['cf.qiangshang', 4], ['cf.shunshou', 2], ['cf.wenduo', 2]]},
  rig: { second: 'crew', act: ['tg.yupao', 'tg.futong', 'tg.shuilei', 'tg.zilun'], gear: { rod: ['atlasscale', 'bigrib', 'keel', 'fishbone', 'coralbranch'], reel: ['sunchaser', 'moonwheel', 'slipstream', 'songbird'], line: ['fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'anchorhook'] },
    steps: [['tg.yupao', 1], ['tg.yingzhao', 1], ['tg.beiliao', 1], ['tg.futong', 1], ['tg.shangyou', 1], ['tg.heart', 1], ['tg.beiliao', 2], ['tg.yupao', 3], ['tg.futong', 2], ['tg.shuilei', 1], ['tg.yanshi', 1], ['tg.shangyou', 2], ['tg.qianji', 2], ['tg.lianhuan', 1], ['tg.shuilei', 3], ['tg.jiangxin', 2], ['tg.zilun', 1], ['tg.yanshi', 2], ['tg.huishou', 2], ['tg.futong', 4], ['tg.zilun', 4], ['tg.lianhuan', 2], ['tg.chazhen', 2], ['tg.yingzhao', 2], ['tg.tiejia', 2], ['tg.diting', 3]] },
  remix: { second: 'frost', act: ['zy.tiaozhen', 'zy.raoliang', 'zy.shimian', 'zy.fanyin'], gear: { rod: ['encore', 'meteor', 'moonbeam', 'redfeather', 'coralbranch'], reel: ['sunchaser', 'astrolabe', 'moonwheel', 'songbird'], line: ['fiberoptic', 'sharkbraid', 'nanasline'], hook: ['titanhook', 'earworm', 'crescent', 'straightpin'] },
    steps: [['zy.tiaozhen', 1], ['zy.yiqu', 1], ['zy.zhifa', 1], ['zy.shimian', 1], ['zy.quburikou', 1], ['zy.heart', 1], ['zy.zhifa', 2], ['zy.fanyin', 1], ['zy.heming', 2], ['zy.juexiang', 1], ['zy.raoliang', 1], ['zy.xianwai', 2], ['zy.sandie', 2], ['zy.yiqu', 2], ['zy.shimian', 2], ['zy.tiaozhen', 3], ['zy.quburikou', 2], ['zy.juexiang', 2], ['zy.raoliang', 3], ['zy.fanyin', 3], ['zy.miyin', 1], ['zy.yiyin', 1], ['zy.shimian', 4], ['zy.zhengyin', 2], ['zy.yiyin', 2], ['zy.miyin', 2], ['zy.mimi', 4]] },
};
/** 按次序把点数花掉 */
export function spendPlan(nodes: Record<string, number>, steps: readonly Step[], points: number, total: number): number {
  for (let left = points; ; ) {
    let did = false; if (left <= 0) return 0;
    for (const [id, to] of steps) {
      const now = nodes[id] ?? 0; if (nodeCost(now) >= nodeCost(to) || learnReason(nodes, id, total)) continue;
      const nx = nodeCost(now) + 1; nodes[id] = nx === 3 && NODES.get(id)!.kind === 'active' ? to : nx; left--; did = true; break;
    }
    if (!did) return left;
  }
}
/** 等级对应的装备阶与已击败海主数，跟着主线节奏走 */
const CURVE: [number, number][] = [[1, 1], [4, 2], [8, 3], [14, 4], [22, 5], [30, 6], [38, 7], [46, 8], [53, 9], [59, 10]];
export function gearAt(level: number): number { let a = CURVE[0]!; for (const b of CURVE) { if (b[0] > level) return a[1] + ((level - a[0]) / (b[0] - a[0])) * (b[1] - a[1]); a = b; } return a[1]; }
export const levelFor = (gear: number) => { for (let l = 1; l <= 60; l++) if (gearAt(l) >= gear - 1e-6) return l; return 60; };
export const lordsAt = (level: number) => [8, 15, 23, 31, 39, 47, 54, 60].filter((x) => level >= x).length;

function pickGear(plan: Plan, level: number) {
  const g = Math.floor(gearAt(level) + 0.25), gear = {} as Preset['gear'], forge: Record<string, Tier> = {}, plus: Record<string, number> = {};
  for (const s of ['rod', 'reel', 'line', 'hook'] as const) {
    // 心仪的器性够得着就用它并重斫上来，否则买当前阶的白板
    const fav = level >= 8 ? plan.gear[s].map((id) => GEAR.find((x) => x.id === id)!).find((x) => x.tier <= g && (x.rarity < 5 || level >= 57 || x.grow || (x.id === 'encore' && level >= 30))) : undefined;
    const best = fav ?? GEAR.filter((x) => x.slot === s && x.tier <= g && (x.rarity <= 2 || x.grow)).sort((a, b) => b.tier - a.tier || b.rarity - a.rarity)[0]!;
    gear[s] = best.id; if (best.tier < g && best.rarity >= 3) forge[best.id] = g as Tier; plus[best.id] = Math.min(10, Math.round(level / 9));
  }
  return { gear, forge, plus };
}
/** 某派在该等级的标准方案：主修一派，点数有余再入第二派取共鸣 */
export function samplePreset(school: SchoolId, level: number): Preset {
  const plan = PLANS[school], p = defaultPreset(), total = pointsAt(level, lordsAt(level)), cap = slotsAt(level), left = spendPlan(p.nodes, plan.steps, total, total);
  let act = plan.act.slice(); if (left > 0) { const q = PLANS[plan.second]; spendPlan(p.nodes, q.steps, left, total); act = [...act.slice(0, 3), ...q.act, act[3]!]; }
  p.name = `${school}·${level}`; const have = act.filter((id) => p.nodes[id]); for (const id in p.nodes) if (NODES.get(id)!.kind === 'active' && !have.includes(id)) have.push(id);
  p.actives = Array.from({ length: 4 }, (_, i) => (i < cap.actives ? (have[i] ?? null) : null));
  const h = Object.keys(p.nodes).filter((id) => NODES.get(id)!.kind === 'heart'), u = Object.keys(p.nodes).filter((id) => NODES.get(id)!.kind === 'ult'); p.hearts = [cap.hearts > 0 ? (h[0] ?? null) : null, cap.hearts > 1 ? (h[1] ?? null) : null]; p.ult = cap.ult ? (u[0] ?? null) : null;
  const b = bondId(school, plan.second); p.bond = cap.bond && bondRank(b, schoolPoints(p.nodes)) ? b : null; p.gear = pickGear(plan, level).gear;
  return validatePreset(p, level, { lords: lordsAt(level) }).preset;
}
const MATES: SpeciesId[] = ['mahi', 'sardine', 'grouper'];
/** 该等级能凑到的魄：先挑本派用得上的，再补通用的；同一触发只取一枚，免得堆成一类 */
export function soulsFor(school: SchoolId, level: number): (SpeciesId | null)[] {
  const n = slotsAt(level).souls, g = Math.max(1, Math.floor(gearAt(level))), seen = new Set<string>(), out: SpeciesId[] = [], all = Object.entries(SOULS).map(([id, d]) => ({ id: id as SpeciesId, d, t: SPECIES.find((s) => s.id === id)?.tier ?? 99 })).filter((x) => x.t <= Math.min(8, g));
  for (const want of [school, 'any', null]) for (const x of all.filter((y) => want === null || y.d.sig?.for === want).sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1))) { if (out.length >= n || (want === school && out.length >= Math.ceil(n * 0.6))) break; const k = x.d.sig?.on ?? x.id; if (seen.has(k) || out.includes(x.id)) continue; seen.add(k); out.push(x.id); }
  return Array.from({ length: 6 }, (_, i) => out[i] ?? null);
}
/** 带齐淬炼、重斫、鱼魄、役鱼的完整输入，可直接喂给 compileLoadout。百鳞带满役鱼，其他派带一条；souls 传 false 不带魄 */
export function sampleBuild(school: SchoolId, level: number, o: { souls?: SpeciesId[] | false; companions?: boolean } = {}): BuildInput {
  const preset = samplePreset(school, level), { plus, forge } = pickGear(PLANS[school], level), cap = slotsAt(level), n = o.companions === false ? 0 : school === 'crew' ? cap.companions : Math.min(1, cap.companions);
  const pool = school === 'crew' ? MATES : ['sardine']; const companions: CompanionInst[] = pool.slice(0, n).flatMap((id, i) => { const s = SPECIES.find((x) => x.id === id); return s ? [{ uid: `mate${i}`, sp: s.id, clan: s.clan, tier: s.tier, lv: Math.max(1, Math.round(level / 4)) }] : []; });
  preset.companions = [0, 1, 2].map((i) => companions[i]?.uid ?? null); preset.souls = o.souls === false ? preset.souls : o.souls ? Array.from({ length: 6 }, (_, i) => (i < cap.souls ? (o.souls as SpeciesId[])[i] ?? null : null)) : soulsFor(school, level);
  const rank = level >= 50 ? 3 : level >= 22 ? 2 : 1; return { preset, level, plus, forge, soulRank: () => rank, companions };
}
