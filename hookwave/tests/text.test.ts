// 玩家看得见的字：没有中文、没有旧题材的词、不超长、标点规矩、不拼接、字体里都有。规矩本身写在 tools/textrules.ts，来源 docs/BIBLE.md §1 §6 §8。
// 内容还在分头重写：tests/cjk-pending.json 是暂缓清单（文件 → 还剩几处中文），只减不增，重写完一个文件跑一次 npx tsx tools/cjk.ts --shrink 划掉。最终要删成 {}。
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { files, scan, SKIP } from '../tools/cjk';
import { bare, checkOne, collect, type Entry, type Work } from '../tools/i18n';
import { CJK, lint, type Issue } from '../tools/textrules';
import { LANGS } from '../src/i18n';

const PENDING = JSON.parse(readFileSync('tests/cjk-pending.json', 'utf8')) as Record<string, number>;
let all!: Awaited<ReturnType<typeof collect>>, issues!: (Issue & { e: Entry })[];
beforeAll(async () => { all = await collect(); issues = all.entries.flatMap((e) => lint(e).map((i) => ({ ...i, e }))); });
const show = (a: (Issue & { e: Entry })[]) => a.slice(0, 15).map((i) => `${i.e.at} ${i.why}「${i.e.k.slice(0, 70)}」`);

describe('没有中文', () => {
  it('src 与 index.html 里的字符串', () => { const over = [...files('src'), 'index.html'].filter((f) => !SKIP.test(f)).map((f) => ({ f, h: scan(f) })).filter(({ f, h }) => h.length > (PENDING[f] ?? 0)).map(({ f, h }) => `${f} 有 ${h.length} 处，清单只许 ${PENDING[f] ?? 0} 处：${h.slice(0, 3).map((x) => `:${x.line} ${x.text.trim().slice(0, 30)}`).join('  ')}`); expect(over).toEqual([]); });
  it('暂缓清单里的文件都还在', () => expect(Object.keys(PENDING).filter((f) => !existsSync(f))).toEqual([]));
});

describe('英文源文', () => {
  it('没有旧题材、见血、武器、酒赌、宗教的词', () => expect(show(issues.filter((i) => i.rule === 'word'))).toEqual([]));
  it('没有套话', () => expect(show(issues.filter((i) => i.rule === 'stock'))).toEqual([]));
  it('没有表情符号、中文标点、连续空格、成堆的破折号', () => expect(show(issues.filter((i) => ['emoji', 'mark', 'space', 'dash'].includes(i.rule)))).toEqual([]));
  it('不超长：对白 90，说明 110，其余见 limitOf', () => expect(show(issues.filter((i) => i.rule === 'long'))).toEqual([]));
  it('三种字体里都有这些字', () => {
    const cover = Object.entries(JSON.parse(readFileSync('src/assets/fonts/cover.json', 'utf8')) as Record<string, string>).map(([face, s]) => [face, s.split(',').map((r) => r.trim().replace('U+', '').split('-').map((x) => parseInt(x, 16)))] as const);
    const chars = new Map<string, string>(); for (const e of all.entries) if (!CJK.test(e.k)) for (const c of e.k) if (c > ' ' && !chars.has(c)) chars.set(c, e.at);
    const lost = [...chars].flatMap(([c, at]) => cover.filter(([face, r]) => face !== 'logo' && !r.some(([a, b]) => c.codePointAt(0)! >= a! && c.codePointAt(0)! <= (b ?? a!))).map(([face]) => `${face} 没有「${c}」 ${at}`)); expect(lost, '加到 tools/fonts.py 的 SYM 里重跑，或换个写法').toEqual([]);
  });
});

describe('对话长短', () => {
  it('一次对话最多 7 句，不管怎么选（条件都不满足时）', async () => {
    const { DIALOGS } = await import('../src/data/dialogs'), { QUESTS } = await import('../src/data/quests'), { afterLine, nextLine } = await import('../src/data/quests/text'); type L = import('../src/data/quests/types').Line[];
    const longest = (a: L, from: number, left: number): number => { const i = nextLine(a, from, {}); if (i < 0 || !left) return 0; const c = a[i]!.choices; return 1 + (c ? Math.max(...c.map((_, k) => longest(a, afterLine(a, i, k), left - 1))) : longest(a, afterLine(a, i), left - 1)); };
    const talks: [string, L | undefined][] = [...Object.entries(DIALOGS), ...QUESTS.flatMap((q): [string, L | undefined][] => [[`${q.id}.intro`, q.intro], [`${q.id}.outro`, q.outro], ...q.steps.map((x, i): [string, L | undefined] => [`${q.id}.${i}`, x.lines])])];
    expect(talks.filter(([, a]) => a?.length && !a.some((l) => CJK.test(l.text))).map(([id, a]) => [id, longest(a!, 0, 40)] as const).filter(([, n]) => n > 7)).toEqual([]);
  });
});

describe('写法', () => {
  const at = (w: string) => all.bad.filter((b) => b.what === w).map((b) => `${b.at} ${b.text}`);
  it('不拼接句子碎片', () => expect(at('concat')).toEqual([]));
  it('不手写单复数', () => expect(at('plural')).toEqual([]));
  it('t() 里都是抽得出来的字面量', () => expect(at('dynamic')).toEqual([]));
  it('数据表里的句子不在运行时用模板拼（拼的用 T`…${n}…`，否则每个数字都要译一遍）', () => expect(all.entries.filter((e) => e.at[0] === '(' && !CJK.test(e.k)).slice(0, 15).map((e) => `${e.p} ${e.k.slice(0, 60)}`)).toEqual([]));
  it('界面与玩法里的英文都走了词典', () => expect(bare(all.scans, new Set(all.entries.map((e) => e.k))).map((b) => `${b.at} ${b.text}`), '用 t() / T`` 包住；确实不用翻的写进 tools/i18n.ts 的 FINE').toEqual([]));
});

describe('译文', () => {
  const have = LANGS.map((l) => l.id).filter((l) => existsSync(`i18n/src/${l}.json`));
  it.skipIf(!have.length).each(have.length ? have : ['de'] as const)('%s 没有硬伤', (l) => { const w = JSON.parse(readFileSync(`i18n/src/${l}.json`, 'utf8')) as Work; expect(all.entries.filter((e) => w.strings[e.k]).flatMap((e) => checkOne(l, e, w.strings[e.k]!).filter((r) => r[0] === '!').map((r) => `${r} ${e.k.slice(0, 60)} → ${w.strings[e.k]!.slice(0, 60)}`)).slice(0, 15)).toEqual([]); });
});
