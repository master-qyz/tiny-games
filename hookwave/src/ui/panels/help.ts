// 手法与规则手册：十六手、弦的分区、八派、连钓、键位。只讲「看见什么、手上做什么」，数字放在后面。
import type { SchoolId, Tech } from '../../core/types';
import { SCHOOLS, TECH_INFO } from '../../core/types';
import { CHAINS } from '../../data/chains';
import { MOVES } from '../../data/moves';
import { RES } from '../../data/schools/_kit';
import { registry } from '../../sim/build';
import { chainMul } from '../../sim/progress/economy';
import { cls, h, num, svg } from '../dom';
import { btn } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { TechDemo } from '../hud-demo';
import { icon } from '../icons';
import { type Kid, presetOf, schoolInk, refocus } from './shared';
import './help.css';

/** 化解做到哪里、完美多做了什么。与 DESIGN §2.3 的判定表同一套标准 */
const HOW: Record<Tech, [string, string]> = {
  oppose: ['反着它的头压竿，压住大半程', '全程压住，同时收线把弦留在正区'], give: ['它冲的时候多半在放线', '冲势尽的那一下，往反侧倾着顿'], bow: ['出水那一刻压低竿，别收', '落水的瞬间顿一下'], hoist: ['抬竿加收线，别让它到底', '它刚往下扎就顶住'],
  pluck: ['弦绷紧再顿，跟着上一下的节拍', '三下全中，像推秋千'], pump: ['抬竿时不收，落竿时收', '每次落竿都收满'], unwind: ['反着它转的方向画够圈', '一秒一圈，不快不慢不倒转'], still: ['它发动前松开一切', '字还没出就已经松了手'],
  rhythm: ['听它唱一遍，跟着顿一遍，中一半', '五下中四下以上'], tune: ['把弦的张力停进那一圈里', '进了圈就不再出来'], track: ['竿指向哪个，哪个的弦波就变；指住真的半秒', '第一下就指对'], chase: ['一路收线，别让弦松', '到船边四米时松手，侧倾'],
  breath: ['吸时放，呼时收，对上大半', '几乎每一口都对上'], arc: ['沿着线缠住的弧，一点一点扫过去', '每一点都扫得利落'], steer: ['驾船，让船头对着它游的方向', '几乎全程对正，趁机收线'], doubt: ['别信字，看它的身子往哪儿去', '识破它，还抢在前面动手'],
};
const KEYS: [string, [string, string, string][]][] = [
  ['搏鱼', [['左键 / J', '收线', '轮柄往下'], ['右键 / K', '放线', '轮柄往上'], ['W A S D', '倾竿', '摇杆'], ['空格', '顿竿', '「顿」键'], ['什么都不按', '静', '也算一个动作'], ['Q E R F', '四个技能', '轮柄外侧的弧'], ['X', '绝技', '弧上最大那枚'], ['长按 C', '留作活饵', '鱼翻白时才亮']]],
  ['行船', [['W S', '进退', '「帆」杆'], ['A D', '转舵', '摇杆'], ['拖动 滚轮', '看四周', '空处拖、两指捏'], ['F H N', '互动、靠港', '屏上的提示'], ['X', '停船', ''], ['V', '分水镜', '看水面以下'], ['M B J G', '海图 行囊 事项 图鉴', ''], ['P', '拍张照', ''], ['Esc', '暂停', '']]],
  ['翻册子', [['↑ ↓ ← →', '挪动', ''], ['回车', '按下', ''], ['Q E', '换页签', ''], ['Esc', '合上', '左上的箭头']]],
  ['手柄', [['右扳机', '收线、往前开', ''], ['左扳机', '放线、往后退', ''], ['左杆', '倾竿、掌舵', ''], ['A', '抛竿、顿竿、确认', ''], ['X Y B 左肩', '四个技能', ''], ['右肩', '绝技', ''], ['十字上', '留作活饵', ''], ['X Y', '行船时互动', ''], ['B', '停船、返回', ''], ['右杆', '看四周，按下是分水镜', ''], ['菜单键', '暂停', '']]],
];

registerPanel('help', (c) => {
  const P = c.progress, calm = () => c.root.closest('.is-calm') !== null || !!document.querySelector('.is-calm'); let demo: TechDemo | null = null, pick: Tech = typeof c.arg === 'string' && c.arg in TECH_INFO ? (c.arg as Tech) : 'oppose'; c.title('手法与规矩', '忘了就来翻，不丢人');
  const T = Object.keys(TECH_INFO) as Tech[], taught = new Set(P.s.taught), fam = (t: Tech) => P.s.fam?.[t] ?? 0;

  function techs(): Kid {
    const box = h('div.hp-d'), txt = h('div.hp-t'), bs = new Map<Tech, HTMLElement>();
    const show = (t: Tech) => {
      pick = t; bs.forEach((b, k) => { cls(b, 'on', k === t); b.setAttribute('aria-pressed', String(k === t)); }); const i = TECH_INFO[t], [a, b] = HOW[t]; demo = new TechDemo(t, Math.max(150, Math.min(330, box.clientHeight || 300, box.clientWidth || 330)), calm()); box.replaceChildren(demo.el);
      txt.replaceChildren(h('h3.nmb', null, i.name, h('small', null, fam(t) ? `你接过 ${fam(t)} 回` : '还没遇到过')), h('p.hp-w', null, i.tip + '。'), h('dl', null, h('dt', null, '化解'), h('dd', null, a), h('dt.pf', null, '完美'), h('dd', null, b)), h('span.lab', null, '会逼你用这一手的'), h('div.hp-m', null, MOVES.filter((m) => m.tech === t).map((m) => h('span', { title: m.desc }, h('b', null, m.name), h('small', null, m.desc)))));
    };
    const list = h('div.hp-g', null, T.map((t) => { const b = h('button', { 'data-f': t, 'data-first': t === pick, class: taught.has(t) ? '' : 'un', onclick: () => show(t) }, h('b', null, TECH_INFO[t].ch), h('small', null, TECH_INFO[t].name)); bs.set(t, b); return b; }));
    requestAnimationFrame(() => { if (box.isConnected) show(pick); });
    return h('div.hp-k', null, h('div', null, list, h('p.dim', null, '圆圈合拢时动手。空心箭头是它要做的，实心箭头是你要做的。字出来之前就做对，叫先机，伤架势更狠。')), h('div.scroll', null, box, txt));
  }
  function line(): Kid {
    const st = P.loadout().stats, lo = st.sweetLo, hi = st.sweetHi, X = (t: number) => (t / 1.2) * 100, Z: [string, string, number, number, string, string][] = [['松', 'z0', 0, 0.15, '弦耷拉着', '超过半秒多，钩子就开始松脱'], ['柔', 'z1', 0.15, lo, '搭着劲', '鱼不怎么累，钩子慢慢吃稳'], ['正', 'z2', lo, hi, '弦在唱', '鱼一直在耗精力，你一直在攒劲。大半时间该待在这儿'], ['满', 'z3', hi, 1, '弦在叫', '鱼累得快一半，弦韧也在掉，品相跟着难看'], ['崩', 'z4', 1, 1.2, '弦要断了', '弦韧往下砸。松手，现在']];
    const now = presetOf(P.s);
    return h('div.hp-l', null, h('div.zb', null, Z.map(([n, k, a, b]) => h('div', { class: k, style: { left: `${X(a)}%`, width: `${X(b) - X(a)}%` } }, h('b', null, n))), h('i', { style: { left: `${X(1)}%` } }, h('small', null, '弦强'))), h('p.dim.r', null, `按「${now.name}」这身装备画的：正区 ${num(lo * 100)}% ~ ${num(hi * 100)}%`),
      h('div.zl', null, Z.map(([n, k, , , a, b]) => h('div', { class: k }, h('b', null, n), h('p', null, h('span', null, a), b)))),
      h('div.hp-3', null, ([['弦韧', '你的命', '掉光就断线。满区慢慢掉，崩区往下砸，失手挨一下重的。正区稳住三秒会自己回一点。'], ['脱钩', '另一条命', '弦松久了会涨，满了鱼就跑。绷住弦就往下退。'], ['精力', '鱼的命', '正区磨，技能砍。磨光了，拉到船边就能起。'], ['架势', '鱼的架子', '接对它的招就削。削光了它翻白几秒，伤害翻倍不止，这时抢拉、放技能，或者把它留作活饵。'], ['劲', '放技能用', '正区里慢慢攒，接对招大涨。'], ['品相', '卖相', '完美接招会涨，失手和死拽会掉。星数和价钱都看它。']] as const).map(([n, s, t]) => h('div', null, h('b', null, n, h('small', null, s)), h('p', null, t)))));
  }
  function schools(): Kid {
    return h('div.hp-s', null, SCHOOLS.map((s: SchoolId) => { const d = registry.schools.get(s)!, r = Object.values(RES).filter((x) => x.school === s), n = Object.entries(presetOf(P.s).nodes).filter(([k]) => k.startsWith(d.nodes[0]!.id.split('.')[0]! + '.')).reduce((a, [, v]) => a + v, 0); return h('button', { style: { '--c': schoolInk(s) }, 'data-f': s, onclick: () => c.ui.open('school', s) }, icon(s), h('div', null, h('b', null, d.name, n > 0 && h('small', null, `你投了 ${n} 点`)), h('em', null, d.motto), h('p', null, d.desc), r.length > 0 && h('p.dim', null, `它攒的叫　${r.map((x) => x.name).join('、')}`), d.fear && h('p.dim', null, `最怕　${d.fear}`))); }));
  }
  function chain(): Kid {
    const got = P.s.chains.length, N = [1, 2, 3, 4, 5];
    return h('div.cols.hp-lk', null, h('div.scroll', null, h('div.cn', null, N.map((n) => h('div', null, svg(`<svg viewBox="0 0 60 26" style="width:${3.4 + n * 1.5}rem"><path d="M2 13Q18 1 40 10L56 3Q52 13 56 23L40 16Q18 25 2 13Z"/></svg>`), h('b.n', null, `×${chainMul(n - 1).toFixed(2)}`), h('small', null, n === 1 ? '一条' : `${'〇一二三四五'[n]}环`)))), h('p.dim', null, '卖价和经验都按这个倍数算在最后上船的那条头上，被吃掉的几条只剩个零头。老拿同一种鱼接，倍数涨得慢。'),
      h('ol', null, ([['打到它翻白', '架势削光那几秒，鱼的精力也得掉到六成以下。'], ['长按留饵', '按住半秒多。它不上船，留在水里扑腾，你的弦韧回一点。'], ['看影子', '两三道大影子循声过来，旁边写着胜算：从容、相当、吃力、搏命、送死。倾竿能把活饵往想要的那道影子引。'], ['一口吞下，顿', '大鱼张嘴时顿竿，新的一环开始。弦韧和劲都带过去，但弦韧上限每环少一截。'], ['见好就收', '等影子的时候按住收线，现在就起鱼。一断线，整条链都没了，不过每一环照样记进图鉴。']] as const).map(([a, b]) => h('li', null, h('b', null, a), h('p', null, b))))),
      h('div.scroll', null, h('h3.nmb', null, '有名字的链', h('small', null, `应验 ${got} / ${CHAINS.length}`)), CHAINS.slice(0, 40).filter((x) => P.s.chains.includes(x.id)).slice(0, 5).map((x) => h('p.txt', null, h('b', null, x.name), `　${x.poem}`)), h('p.dim', null, '谁吃了谁、吃出了什么形状，老渔人都起过名字。头一回应验有赏。'), h('div.btns', null, btn('翻链名录', () => c.ui.open('dex', 'chain'), { id: 'chains', icon: 'book' })), h('p.note', { style: { marginTop: '2rem' } }, '有些鱼只吃活饵。死的它看都不看。')));
  }
  const keys = (): Kid => h('div.hp-y', null, KEYS.map(([t, l]) => h('div', { class: t === '手柄' ? 'pad' : '' }, h('span.lab', { style: { marginTop: '0' } }, t), l.map(([k, n, touch]) => h('div.ky', null, h('kbd', null, k), h('b', null, n), h('small', null, touch))))), h('p.dim', null, '右边一列是触屏上的位置。左手拿竿的，去设置里换边。'));
  const page: Record<string, () => Kid> = { tech: techs, line, school: schools, chain, keys }; let tab = 'tech'; const draw = () => { demo = null; const k = page[tab]!(); c.body.replaceChildren(...(Array.isArray(k) ? (k as Node[]) : [k as Node])); };
  c.tabs([{ id: 'tech', name: '十六手' }, { id: 'line', name: '弦' }, { id: 'school', name: '八派' }, { id: 'chain', name: '连钓' }, { id: 'keys', name: '键位' }], (id) => { tab = id; draw(); refocus(c); }, typeof c.arg === 'string' && c.arg in page ? c.arg : 'tech');
  return { size: 'full', refresh: draw, tick: (dt) => demo?.tick(dt) };
});
