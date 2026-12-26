// 具名食物链。以「谁吃了谁、吃出了什么形状」命名；条件尽量写成形状而不是点名，鱼种怎么增减都成立。
// 环数一律按鱼的条数算（两条鱼 = 两环）。同一条链可以同时应验好几个名字。
import type { EnvState, RegionId, Species } from '../core/types';
import type { FightResult, FishInstance } from '../sim/fight/api';
export interface ChainEnv { f: FishInstance[]; sp: Species[]; n: number; region: RegionId; env: EnvState; r: FightResult }
export interface ChainName { id: string; name: string; poem: string; /** 图鉴里的线索 */ hint: string; test(c: ChainEnv): boolean; /** 报酬：相当于几分钟的钓鱼所得，另加珍珠 */ min: number; pearl?: number; /** 只看链形、不看战况，离线工具可查可行性 */ shape?: true }
const C = (id: string, name: string, poem: string, hint: string, test: ChainName['test'], min: number, pearl?: number, shape = true): ChainName => ({ id, name, poem, hint, test, min, pearl, ...(shape ? { shape: true as const } : {}) });
const last = (c: ChainEnv) => c.sp[c.n - 1]!, first = (c: ChainEnv) => c.sp[0]!;
const rising = (c: ChainEnv) => c.f.every((x, i) => !i || x.tier > c.f[i - 1]!.tier);
const distinct = <T>(a: T[]) => new Set(a).size;
/** 有一口：吃的那条满足 p，被吃的满足 q */
const bite = (c: ChainEnv, p: (s: Species, f: FishInstance, prey: FishInstance) => boolean) => c.sp.some((s, i) => i > 0 && p(s, c.f[i]!, c.f[i - 1]!));
const lord = (id: string) => (c: ChainEnv) => c.n >= 2 && last(c).id === id;

export const CHAINS: ChainName[] = [
  C('lianshou', '一来一往', '投我以沙丁，报之以大鱼。', '接出第一条两环链', (c) => c.n >= 2, 6),
  C('boda', '以小博大', '本钱两寸，利息两米。', '有一口跨了两阶以上', (c) => bite(c, (_, f, p) => f.tier - p.tier >= 2), 8),
  C('huangque', '黄雀在后', '每个张嘴的，背后都有另一张嘴。', '三环，一环比一环大', (c) => c.n >= 3 && rising(c), 12),
  C('bubu', '步步高升', '台阶是活的，每一级都会咬人。', '四环，一环比一环大', (c) => c.n >= 4 && rising(c), 20, 1),
  C('wushi', '五世其昌', '沙丁生鲭，鲭生黄鳍，黄鳍生鲨，鲨生吞舟。生得不太情愿。', '从一条沙丁开始，五环以上，止于吞舟', (c) => c.n >= 5 && first(c).id === 'sardine' && last(c).id === 'gulliver', 40, 3),
  C('tongshi', '同室操戈', '一家人，不说两家话，直接动嘴。', '一条鱼吃了自己的同种', (c) => bite(c, (s, _, p) => s.id === p.sp), 12),
  C('yimai', '一脉相承', '祖传的手艺，祖传的胃口。', '三环同族', (c) => c.n >= 3 && distinct(c.sp.map((s) => s.clan)) === 1, 15),
  C('sihai', '四海一家', '四个族坐一桌，菜也是自家人。', '一条链里有四个不同的族', (c) => distinct(c.sp.map((s) => s.clan)) >= 4, 20, 1),
  C('liuhe', '六合同春', '东南西北上下，都来了，都没走成。', '一条链里有六个不同的族', (c) => distinct(c.sp.map((s) => s.clan)) >= 6, 60, 5),
  C('yubang', '鹬蚌相争', '壳里的那位以为自己很安全。', '有鱼咬开了甲壳', (c) => c.sp.some((s, i) => i < c.n - 1 && s.clan === 'shell'), 10),
  C('jinmo', '近墨者黑', '跟着它混过的鱼，脸色都不太好看。', '有墨客咬了钩上的鱼', (c) => bite(c, (s) => s.clan === 'ink'), 10),
  C('qikai', '旗开得胜', '一杆枪，正中靶心。', '有旗枪咬了钩上的鱼', (c) => bite(c, (s) => s.clan === 'bill'), 12),
  C('shetun', '人心不足', '蛇吞象。吞到一半开始后悔。', '鳗吃下了一条不比自己低阶的鱼', (c) => bite(c, (s, f, p) => s.clan === 'eel' && p.tier >= f.tier), 14),
  C('yidian', '夜雨对床', '两条深渊里的鱼挨着点灯，像在写信。', '链上有两条深渊族', (c) => c.sp.filter((s) => s.clan === 'abyss').length >= 2, 18, 1),
  C('jingtun', '鲸吞', '张嘴，闭嘴，下一位。', '有鲸来吃了钩上的鱼', (c) => bite(c, (s) => s.clan === 'whale'), 25, 1),
  C('longzi', '龙生九子', '长得都不像，脾气倒是随了。', '三环以上，且止于古种', (c) => c.n >= 3 && last(c).clan === 'ancient', 20, 1),
  C('youling', '子不语', '先生不肯说。但先生搬了家。', '链上有灵族', (c) => c.n >= 2 && c.sp.some((s) => s.clan === 'spirit'), 18, 1),
  C('luanshi', '以卵击石', '石头至今没想明白自己是怎么上岸的。', '从一阶小鱼开始，止于八阶以上', (c) => first(c).tier === 1 && last(c).tier >= 8, 45, 3),
  C('daqi', '大器晚成', '前三位都很有耐心。', '前三环不过四阶，最后一环七阶以上', (c) => c.n >= 4 && c.f.slice(0, 3).every((f) => f.tier <= 4) && last(c).tier >= 7, 40, 2),
  C('qixing', '七星连珠', '弦上挂着一整条食物链，它们互相都不太想认识。', '七环', (c) => c.n >= 7, 80, 6),
  C('liushun', '六六大顺', '第六条上来的时候，第一条已经是传说了。', '六环', (c) => c.n >= 6, 50, 3),
  C('jinyu', '金玉满堂', '有金的吃了金的，或者被吃了，心疼。', '链上有一条金鳞', (c) => c.n >= 2 && c.f.some((f) => f.gold), 30, 2),
  C('shuangxi', '双喜临门', '两位大人物，一前一后，一上一下。', '链上有两条巨物', (c) => c.f.filter((f) => f.big).length >= 2, 35, 2),
  C('yuanjia', '冤家路窄', '它认得你。你也认得它嘴边那枚钩。', '链上有一条老相识', (c) => c.n >= 2 && c.f.some((f) => f.scar), 25, 1),
  C('xinu', '喜怒哀乐', '三种脾气挤在一根弦上，弦很为难。', '链上有三种不同的脾气', (c) => distinct(c.f.map((f) => f.mood).filter(Boolean)) >= 3, 25, 1),
  // 以下看战况
  C('yechang', '夜长梦多', '越等，影子越大。', '夜里接出四环', (c) => c.n >= 4 && c.env.slot === 'night', 22, 1, false),
  C('leiting', '雷霆万钧', '天上一声，弦上一声，肚子里一声。', '风暴里接出三环', (c) => c.n >= 3 && c.env.weather === 'storm', 22, 1, false),
  C('wuzhong', '雾里看花', '看不清是谁吃了谁，但数目对得上。', '大雾里接出三环', (c) => c.n >= 3 && c.env.weather === 'mist', 18, 1, false),
  C('yiqi', '一气呵成', '从头到尾没有一个错字。', '三环，一次不失手', (c) => c.n >= 3 && c.r.misses === 0, 30, 2, false),
  C('kuaidao', '快刀乱麻', '鱼还没来得及互相介绍。', '三环，两分半钟之内收竿', (c) => c.n >= 3 && c.r.time <= 150, 25, 1, false),
  C('xuanyi', '命悬一线', '那根弦后来被供起来了。', '三环以上，弦韧曾只剩一成', (c) => c.n >= 3 && c.r.minLineHp <= c.r.end.hpMax * 0.1, 25, 1, false),
  C('sushou', '素手', '五个动作，没用第六个。', '三环，一个技能也不放', (c) => c.n >= 3 && !Object.values(c.r.casts).some((v) => v > 0), 25, 1, false),
  // 海主：各有一个名字
  C('l_gulliver', '网漏吞舟', '网是漏的，弦不是。', '以活饵请出青螺湾的主人', lord('gulliver'), 15, 1),
  C('l_fogmachine', '云开见山', '雾散了，散在它的鳞上。', '以活饵请出千屿的主人', lord('fogmachine'), 15, 1),
  C('l_overdrive', '炉火纯青', '上钩的时候，饵已经熟了。', '以活饵请出赤礁的主人', lord('overdrive'), 15, 1),
  C('l_heavymetal', '借尸还魂', '船没沉完，换了一位船长。', '以活饵请出沉舟海的主人', lord('heavymetal'), 15, 1),
  C('l_kickdrum', '一鸣惊人', '打雷和打嗝，它分得不太清。', '以活饵请出雷泽的主人', lord('kickdrum'), 15, 1),
  C('l_mirrorball', '海上生明月', '天涯共此时，除了被吃的那位。', '以活饵请出琉璃夜海的主人', lord('mirrorball'), 15, 1),
  C('l_icebreaker', '心有灵犀', '它一低头，海就结了冰。', '以活饵请出霜门的主人', lord('icebreaker'), 15, 1),
  C('l_feedback', '无名之辈', '问它名字，它反问你的。', '以活饵请出北冥的主人', lord('feedback'), 20, 2),
];
export const CHAIN_MAP: Map<string, ChainName> = new Map(CHAINS.map((c) => [c.id, c]));
/** 在给定鱼种表里能否凑出（只查链形类）。内容作者改完食性后跑一遍 tests/progress.data */
export function feasibleChain(def: ChainName, all: Species[], tries: (sp: Species) => FishInstance): boolean {
  if (!def.shape) return true;
  const eats = (p: Species, q: Species) => !!p.eats?.some((e) => e === q.clan || e === q.id) && (p.tier >= 9 || (p.tier - q.tier >= 0 && p.tier - q.tier <= 2)) && p.regions.some((r) => q.regions.includes(r));
  const next = new Map(all.map((q) => [q.id, all.filter((p) => eats(p, q))]));
  const mk = (path: Species[], v: number): ChainEnv => ({ sp: path, n: path.length, f: path.map((s, i) => ({ ...tries(s), gold: v === 1, big: v === 2, scar: v === 3 ? 1 : 0, mood: v === 4 ? (['lie', 'ao', 'jing'] as const)[i % 3] : undefined })), region: path[0]!.regions[0]!, env: {} as EnvState, r: {} as FightResult });
  let seen = 0; const key = new Set<string>();
  const walk = (path: Species[], reg: RegionId[]): boolean => {
    if (++seen > 200000) return false;
    for (let v = 0; v < 5; v++) if (def.test(mk(path, v))) return true;
    if (path.length >= 8) return false;
    for (const p of next.get(path[path.length - 1]!.id) ?? []) {
      const r = reg.filter((x) => p.regions.includes(x)); if (!r.length) continue;
      const k = path.length + ':' + p.id + ':' + distinct([...path, p].map((s) => s.clan)) + ':' + path[0]!.id; if (path.length > 2 && key.has(k)) continue; key.add(k);
      if (walk([...path, p], r)) return true;
    }
    return false;
  };
  return all.some((s) => walk([s], s.regions));
}
