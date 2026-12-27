// 多语言。英文写在源码里就是源文，也是词典的键（gettext 式）；译文在 ./packs/<lang>.ts，按需解压载入。
// 换语言 = 存设置后重新载入页面（boot.ts 的 setLang），所以只在启动时把数据表里的文字换一遍，之后各处直接读 .name / .text 即可。
//   界面与动态句子： T`Damage +${n}%`  → 键 "Damage +{0}%"，译文里 {0} 可以换位置
//   固定句子：       t('New Game')
//   带数量：         P(n, '{0} link', '{0} links') → 键 "{0} link|{0} links"，译文按该语言的复数类别用 | 分开
//   一词多义：       t('Line|~hp') → 键带语境，显示时截掉 |~ 之后；单个词的系统用语都要带语境
//   并列：           list(names, 'or') → "A, B, or C"，别自己用逗号拼
//   文字里的小图标： {reel} {give} {lean} {strike} {off} {line} {guard} {stam} {hype} {clam} {pearl}，原样留在译文里，由界面 rich() 换成图标
//   给译者的话：     写在同一行或上一行的注释里，/* tl: … */，tools/i18n.ts 会带给译者
// 参数直接传数字即可：千分位与小数点按语言来；'0.25'、'+12.5%' 这样的字串也会换小数点。
// 词典在 ./boot.ts 里同步装好，且 main.ts 第一行就引入它，所以模块顶层的常量表里也可以直接写 t('…')。
export type Lang = 'en' | 'zh' | 'ja' | 'ko' | 'es' | 'pt' | 'fr' | 'de' | 'ru' | /** 伪语言，只在开发模式 ?lang=xx */ 'xx';
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' }, { id: 'zh', name: '简体中文' }, { id: 'ja', name: '日本語' }, { id: 'ko', name: '한국어' }, { id: 'es', name: 'Español' },
  { id: 'pt', name: 'Português' }, { id: 'fr', name: 'Français' }, { id: 'de', name: 'Deutsch' }, { id: 'ru', name: 'Русский' },
];
/** 写进 <html lang> 的标签，字体栈按它换 */ export const TAG: Record<Lang, string> = { en: 'en', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', es: 'es', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', ru: 'ru-RU', xx: 'en' };
export type Dict = { get(k: string): string | undefined };
let cur: Lang = 'en', tag = 'en', dict: Dict | null = null, rules = new Intl.PluralRules('en'), nf = new Intl.NumberFormat('en', { maximumFractionDigits: 3, useGrouping: 'min2' }), dot = '.';
/** 数据表还没换完：这时模块顶层拼的句子，里面嵌的名字还是英文，要顺手查一次；拼好的整句则不能再当键去查 */
let early = false; const made = new Set<string>();
/** 缺译文时记下来，供 tools/i18n.ts 与测试检查 */ export const missing = new Set<string>();
/** 工具用：查词典时把键与出处报出来，见 tools/i18n.ts */ export const probe: { on: ((key: string, path: string, owner: object | null) => void) | null } = { on: null };
export const lang = () => cur;
/** 交给 Intl 的语言标签，如 'en-GB'、'pt-BR' */ export const locale = () => tag;
const LETTER = /\p{L}/u, ID = /^[a-z0-9_.:@*!#/-]+$/;
/** 数据字段里的 id（全小写、没有空格）不是文字 */ export const isText = (s: string) => LETTER.test(s) && !ID.test(s);
const bare = (k: string) => { const i = k.indexOf('|~'); return i < 0 ? k : k.slice(0, i); };
const look = (k: string, path = '', owner: object | null = null): string => {
  if (!dict || !k || !LETTER.test(k)) return bare(k); probe.on?.(k, path, owner);
  const v = dict.get(k); if (v === undefined) { missing.add(k); return bare(k); } return v;
};
const show = (x: unknown): string => {
  if (typeof x === 'number') return Number.isFinite(x) ? nf.format(x) : String(x); const s = String(x ?? '');
  if (early && dict && isText(s) && !made.has(s)) return look(s); return dot !== '.' && /^[+\-−×]?\d+\.\d+%?$/.test(s) ? s.replace('.', dot) : s;
};
const fill = (s: string, a: readonly unknown[]) => (a.length ? s.replace(/\{(\d+)\}/g, (_, i) => show(a[+i])) : s);
const out = (s: string) => { if (early) made.add(s); return s; };
export const t = (s: string, ...a: unknown[]): string => out(fill(look(s), a));
const keyOf = new WeakMap<TemplateStringsArray, string>();
export const T = (s: TemplateStringsArray, ...a: unknown[]): string => { let k = keyOf.get(s); if (k === undefined) keyOf.set(s, (k = s.reduce((x, y, i) => `${x}{${i - 1}}${y}`))); return out(fill(look(k), a)); };
export function P(n: number, one: string, other: string, ...a: unknown[]): string {
  const all = [n, ...a], k = `${one}|${other}`, v = dict ? look(k) : k; if (v === k) return out(fill(n === 1 ? one : other, all));
  const f = v.split('|'), order = RANK.filter((c) => rules.resolvedOptions().pluralCategories.includes(c)); return out(fill(f[Math.min(f.length - 1, order.indexOf(rules.select(n)))]!, all));
}
export const RANK: Intl.LDMLPluralRule[] = ['zero', 'one', 'two', 'few', 'many', 'other'];
/** 不管当前什么语言，按英文源文跑一遍 f。给「从说明文字里认关键词」这类逻辑用：译文千变万化，只能认源文。数据表里的字启动后已经换掉，所以要在模块顶层就算好存起来，别等用到再算 */
export const english = <R>(f: () => R): R => { const d = dict; dict = null; try { return f(); } finally { dict = d; } };
/** 并列几个名字，按语言加逗号与「和 / 或」 */
export const list = (a: readonly string[], how: 'and' | 'or' = 'and'): string => new Intl.ListFormat(tag, { type: how === 'or' ? 'disjunction' : 'conjunction' }).format(a);
/** 数据表里装着给玩家看的文字的字段。新增这类字段就加到这里，提取工具与替换都以它为准 */
export const TEXT_KEYS: ReadonlySet<string> = new Set(['name', 'text', 'desc', 'epithet', 'lore', 'tactic', 'title', 'sub', 'verse', 'hint', 'blurb', 'tip', 'motto', 'quote', 'note', 'poem', 'idle', 'lines', 'say', 'hello', 'clue', 'rule', 'meet', 'after', 'page', 'label', 'by_', 'look_', 'lead', 'ask', 'yes', 'no', 'out', 'tag', 'ench', 'effect',
  'joke', 'gain', 'cost', 'act', 'answer', 'forms', 'fear', 'line', 'seal', 'group', 'from']);
/** 把一棵数据树里的文字换成当前语言。只动 TEXT_KEYS 里的字符串与字符串数组，别的原样；英文时只截掉语境。extra 是这张表额外要换的字段，'*' 表示全部 */
export function localize(root: unknown, extra: readonly string[] = [], path = '', seen = new Set<unknown>()): void {
  if (!root || typeof root !== 'object' || seen.has(root)) return; seen.add(root); const all = extra.includes('*'), is = (k: string) => all || TEXT_KEYS.has(k) || extra.includes(k);
  const swap = (v: string, k: string, o: object) => (isText(v) && !made.has(v) ? look(v, `${path}.${k}`, o) : v);
  if (root instanceof Map) { for (const [k, v] of root) localize(v, extra, `${path}.${String(k)}`, seen); return; }
  if (Array.isArray(root)) { root.forEach((v, i) => { if (typeof v === 'string') { if (all) root[i] = swap(v, String(i), root); } else localize(v, extra, `${path}.${(v as { id?: string } | null)?.id ?? i}`, seen); }); return; }
  const o = root as Record<string, unknown>;
  for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { if (is(k)) { const w = swap(v, k, o); if (w !== v) o[k] = w; } } else if (Array.isArray(v) && is(k) && v.length && v.every((x) => typeof x === 'string')) { if (seen.has(v)) continue; seen.add(v); v.forEach((x: string, i) => { const w = swap(x, `${k}.${i}`, o); if (w !== x) v[i] = w; }); } else if (v && typeof v === 'object') localize(v, extra, path ? `${path}.${k}` : k, seen); }
}
/** 装词典。d 可以是普通对象、Map，或任何带 get 的东西；locale 缺省按语言给 */
export function install(l: Lang, d: Record<string, string> | Dict | null, loc?: string): void {
  cur = l; tag = loc ?? TAG[l]; dict = l === 'en' || !d ? null : typeof (d as Dict).get === 'function' ? (d as Dict) : new Map(Object.entries(d as Record<string, string>)); early = !!dict; made.clear(); missing.clear();
  rules = new Intl.PluralRules(tag); nf = new Intl.NumberFormat(tag, { maximumFractionDigits: 3, useGrouping: 'min2' }); dot = nf.format(1.5)[1]!;
}
/** 数据表全部换完，之后传进句子的名字已经是译文，不再查 */
export const settle = () => { early = false; made.clear(); };
/** 浏览器语言 → 支持的语言。have 限定有译文的那几种 */
export const guess = (want: readonly string[], have: readonly Lang[] = LANGS.map((l) => l.id)): Lang => { for (const x of want) { const k = x.toLowerCase().split('-')[0]; const f = have.find((l) => l === k); if (f) return f; } return 'en'; };
