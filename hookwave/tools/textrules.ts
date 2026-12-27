// 英文源文的规矩（docs/BIBLE.md §1 §6 §8）：长度、禁词、套话、标点。tools/i18n.ts check 与 tests/text.test.ts 共用。
export const CJK = /[\u3000-\u303f\u3040-\u30ff\u4e00-\u9fff\uff00-\uffef]/;
export interface Issue { rule: 'long' | 'word' | 'stock' | 'emoji' | 'mark' | 'space' | 'dash'; why: string }
interface Key { k: string; p?: string; at: string }
/** 真实的名字里带了禁词，整个名字放行 */
export const REAL = ['dragonet', 'dragonfish', 'sea dragon', 'seadragon', 'dragon moray', 'lanternfish', 'lantern shark', 'lanternshark', 'silky shark', 'jade perch', 'bamboo shark', 'sea angel', 'torpedo ray', 'fire poker'];
/** 题材禁词。左边是正则片段（整词，不分大小写），右边说明 */
const WORDS: [string, string][] = [
  ['dao|daoist|tao|taoist|sages?|jade|ink[- ]wash|lanterns?|silk|silken|bamboo|dragons?|koi|samurai|ninjas?|kung ?fu|wuxia|sensei|sifu|zen|qi|yin|yang|pagodas?|calligraphy|scrolls|guqin|zither|lotus|plum blossoms?|jianghu|mandarin|emperors?|immortals?|celestials?|ancients|incense|teahouses?|teapots?|tea', '旧题材，或只属于一种民族文化'],
  ['blood|bloody|bleeds?|bleeding|bled|kill|kills|killed|killer|killing|corpses?|slay|slaughter|murder|suicide|gore', '不流血、不死（换词表 §6.1）'],
  ['harpoons?|cannons?|guns?|rifles?|swords?|bullets?|bombs?|grenades?|torpedo(?:es)?|weapons?', '没有武器；cannon 只有 Plunger Cannon，mine 叫 Airhorn Buoy'],
  ['beers?|wine|rum|whisk(?:e)?y|vodka|booze|drunk|drunken|sake|champagne|casino|poker|gambl(?:e|es|ing)', '不沾酒与赌'],
  ['pray|prayers?|prays|temples?|shrines?|gods?|goddess|altar|angels?|devils?|demons?|heaven|hell|holy|church|totems?', '不用宗教符号'],
  ['lunatics?|cripples?|crippled|insane|retarded|midget|fatso|gyps(?:y|ies)', '不拿人开玩笑'],
];
const ALLOW = /Plunger Cannons?|\bthe cannon\b|^Swords$/g;
const word = WORDS.map(([w, why]) => ({ re: new RegExp(`(?<![\\p{L}'’-])(?:${w})(?![\\p{L}])`, 'giu'), why }));
const STOCK: [RegExp, string][] = [
  [/\b(it|this|that)(['’]s| is) not (just |only |merely )?(a |an |the )?[^.!?]{2,40}[,;—–-] ?(it|this|that)(['’]s| is)\b/i, "It's not X, it's Y"], [/\bisn['’]t (just|only|merely) [^.!?]{2,40}[,;.—–-] ?(it|this|that)(['’]s| is)\b/i, "isn't just X, it's Y"], [/\bnot just [^.!?]{2,40}[,;] but\b/i, 'not just X, but Y'],
  [/\b(a )?testament to\b/i, 'testament to'], [/\bwhispers? of\b/i, 'whispers of'], [/\btapestry\b/i, 'tapestry'], [/\bsymphony of\b/i, 'symphony of'], [/\bdance of\b/i, 'dance of'], [/\bdelve\b/i, 'delve'], [/\bunleash(es|ed)?\b/i, 'unleash'], [/\bembark(s|ed)? on\b/i, 'embark on'], [/\bin the heart of\b/i, 'in the heart of'], [/\bechoes of\b/i, 'echoes of'], [/\bdepths of\b/i, 'depths of'], [/\blittle did\b/i, 'little did'], [/\bnestled\b/i, 'nestled'], [/\bbeckons?\b/i, 'beckons'], [/\betched\b/i, 'etched'],
];
/** 看着像说明的字段；故事与对白另算 */
const DESC = new Set(['desc', 'tip', 'hint', 'blurb', 'effect', 'tactic', 'lore', 'gain', 'cost', 'note', 'answer', 'fear', 'joke', 'from', 'motto', 'clue', 'rule']);
/** 英文字数上限：对白每句 ≤90，说明 ≤110（BIBLE §1），0 为不限。要放宽先看界面摆不摆得下 */
export function limitOf(e: Key): number {
  const p = e.p; if (!p) return 0; const seg = p.split('.'), top = seg[0]!, f = seg.filter((x) => !/^\d+$/.test(x)).at(-1)!;
  if (top === 'encounters' || top === 'events' || top === 'trinkets') return f === 'text' ? 160 : 60; if (seg.includes('choices')) return 60; if (top === 'dialogs' || top === 'npcs' && f !== 'title' && f !== 'name') return 90;
  if (top === 'quests' || top === 'finds') return f === 'name' ? 40 : seg.includes('steps') && !seg.includes('lines') ? 110 : 90; if (top === 'voices') return 90;
  if (top === 'species' || top === 'named' || top === 'again') return f === 'tactic' || f === 'lore' ? 230 : f === 'name' ? 40 : 110; // 图鉴整页只放一条鱼，比物品说明宽裕
  return DESC.has(f) ? 110 : f === 'name' ? 40 : 0;
}
/** 占位符按两三个字符算 */
const len = (s: string) => s.replace(/\{\d+\}/g, '00').replace(/\{[a-z]+\}/g, '  ').length;
/** 查一条英文源文；还没重写的中文条目不查，由 cjk 那条测试管 */
export function lint(e: Key & { n?: 1 }): Issue[] {
  const out: Issue[] = [], bare = e.k.replace(/\|~.*$/s, ''), max = limitOf(e); if (CJK.test(bare)) return out;
  for (const s of e.n ? bare.split('|') : [bare]) {
    if (max && len(s) > max) out.push({ rule: 'long', why: `${len(s)} > ${max}` });
    let x = s.replace(ALLOW, ''); for (const r of REAL) x = x.replace(new RegExp(r, 'gi'), '');
    for (const { re, why } of word) for (const m of x.matchAll(re)) out.push({ rule: 'word', why: `${m[0]}：${why}` });
    for (const [re, why] of STOCK) if (re.test(s)) out.push({ rule: 'stock', why });
    if (/\p{Extended_Pictographic}/u.test(s.replace(/[©®™↔↕]/g, ''))) out.push({ rule: 'emoji', why: '不用表情符号' });
    if (/[，。！？；：、「」『』（）【】《》]/.test(s)) out.push({ rule: 'mark', why: '中文标点' }); if (/\.{3}|\s[.,!?;:](\s|$)|,,|\.\.(?!\.)/.test(s)) out.push({ rule: 'mark', why: '省略号写 …，标点前不空格' });
    if (/ {2}/.test(s)) out.push({ rule: 'space', why: '连续空格' }); if (/^ | $/.test(s) && s.trim().length > 1) out.push({ rule: 'space', why: '首尾有空格，多半是拿来拼接的碎片' });
    if ((s.match(/—|--/g) ?? []).length > 1) out.push({ rule: 'dash', why: '破折号堆砌' });
  }
  return out;
}
