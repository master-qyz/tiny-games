// 多语言。英文写在源码里就是源文，也是词典的键（gettext 式）；译文在 ./packs/<lang>.ts，按需解压载入。
// 换语言 = 存设置后重新载入页面，所以只在启动时把数据表里的文字换一遍，之后各处直接读 .name / .text 即可。
//   界面与动态句子： T`Damage +${n}%`  → 键 "Damage +{0}%"，译文里 {0} 可以换位置
//   固定句子：       t('New Game')
//   带数量：         P(n, '{0} link', '{0} links') → 键 "{0} link|{0} links"，译文按该语言的复数类别用 | 分开
//   一词多义：       t('Line|~hp') → 键带语境，显示时截掉 |~ 之后；单个词的系统用语都要带语境
//   文字里的小图标： {reel} {give} {lean} {strike} {off} {line} {guard} {stam} {hype} {clam} {pearl}，原样留在译文里，由界面 rich() 换成图标
// 词典在 ./boot.ts 里同步装好，且 main.ts 第一行就引入它，所以模块顶层的常量表里也可以直接写 t('…')。
export type Lang = 'en' | 'zh' | 'ja' | 'ko' | 'es' | 'pt' | 'fr' | 'de' | 'ru';
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' }, { id: 'zh', name: '简体中文' }, { id: 'ja', name: '日本語' }, { id: 'ko', name: '한국어' }, { id: 'es', name: 'Español' },
  { id: 'pt', name: 'Português' }, { id: 'fr', name: 'Français' }, { id: 'de', name: 'Deutsch' }, { id: 'ru', name: 'Русский' },
];
let cur: Lang = 'en', dict: ReadonlyMap<string, string> | null = null, rules: Intl.PluralRules | null = null;
/** 缺译文时记下来，供 tools/i18n.ts 与测试检查 */ export const missing = new Set<string>();
export const lang = () => cur;
const bare = (k: string) => { const i = k.indexOf('|~'); return i < 0 ? k : k.slice(0, i); };
const look = (k: string): string => { if (!dict || !k) return bare(k); const v = dict.get(k); if (v === undefined) { missing.add(k); return bare(k); } return v; };
const fill = (s: string, a: readonly unknown[]) => (a.length ? s.replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? '')) : s);
export const t = (s: string, ...a: unknown[]): string => fill(look(s), a);
export const T = (s: TemplateStringsArray, ...a: unknown[]): string => fill(look(s.reduce((x, y, i) => `${x}{${i - 1}}${y}`)), a);
export function P(n: number, one: string, other: string, ...a: unknown[]): string {
  const v = look(`${one}|${other}`), f = v.split('|'), all = [n, ...a]; if (!dict || cur === 'en') return fill(n === 1 ? one : other, all);
  const cat = (rules ??= new Intl.PluralRules(cur)).select(n), order = [...new Intl.PluralRules(cur).resolvedOptions().pluralCategories].sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y)); return fill(f[Math.min(f.length - 1, Math.max(0, order.indexOf(cat)))] ?? other, all);
}
const RANK = ['zero', 'one', 'two', 'few', 'many', 'other'];
/** 数据表里装着给玩家看的文字的字段。新增这类字段就加到这里，提取工具与替换都以它为准 */
export const TEXT_KEYS: ReadonlySet<string> = new Set(['name', 'text', 'desc', 'epithet', 'lore', 'tactic', 'title', 'sub', 'verse', 'hint', 'blurb', 'tip', 'motto', 'quote', 'note', 'poem', 'idle', 'lines', 'say', 'hello', 'clue', 'rule', 'meet', 'after', 'page', 'label', 'by_', 'look_', 'lead', 'ask', 'yes', 'no', 'out', 'tag', 'ench', 'effect']);
/** 把一棵数据树里的文字换成当前语言。只动 TEXT_KEYS 里的字符串与字符串数组，别的原样；英文时只截掉语境 */
export function localize(root: unknown, seen = new Set<unknown>()): void {
  if (!root || typeof root !== 'object' || seen.has(root)) return; seen.add(root);
  if (root instanceof Map) { for (const v of root.values()) localize(v, seen); return; }
  if (Array.isArray(root)) { for (const v of root) localize(v, seen); return; }
  const o = root as Record<string, unknown>;
  for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { if (TEXT_KEYS.has(k)) { const w = look(v); if (w !== v) o[k] = w; } } else if (Array.isArray(v) && TEXT_KEYS.has(k) && v.every((x) => typeof x === 'string')) { if (dict) o[k] = v.map((x) => look(x as string)); } else if (v && typeof v === 'object') localize(v, seen); }
}
export function install(l: Lang, d: Record<string, string> | null): void { cur = l; dict = l === 'en' || !d ? null : new Map(Object.entries(d)); rules = null; missing.clear(); }
/** 浏览器语言 → 支持的语言 */
export const guess = (list: readonly string[]): Lang => { for (const x of list) { const k = x.toLowerCase().slice(0, 2); const f = LANGS.find((l) => l.id === k); if (f) return f.id; } return 'en'; };
