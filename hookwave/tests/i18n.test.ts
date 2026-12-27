// 多语言地基：取词、复数、数据表替换、打包格式、抽取与译文检查。
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LANGS, P, T, TEXT_KEYS, english, guess, install, isText, list, localize, missing, settle, t } from '../src/i18n';
import { SEP, hash, unpack } from '../src/i18n/pack';
import { pseudo, pseudoDict } from '../src/i18n/pseudo';
import { TABLES } from '../src/i18n/tables';
import { checkOne, scanFile, type Entry } from '../tools/i18n';

afterEach(() => install('en', null));
const key = (k: string, o: Partial<Entry> = {}): Entry => ({ k, at: 'x.ts:1', ...o });

describe('取词', () => {
  it('英文直接出，截掉语境', () => { expect(t('Line|~hp')).toBe('Line'); expect(T`Damage +${12}%`).toBe('Damage +12%'); expect(P(1, '{0} link', '{0} links')).toBe('1 link'); expect(P(3, '{0} link', '{0} links')).toBe('3 links'); expect(t('{0} of {1}', 1, 2)).toBe('1 of 2'); });
  it('译文可以换参数次序，数字按语言写', () => { install('de', { 'Damage +{0}% to {1}': '{1}: +{0} % Schaden', 'Line|~hp': 'Schnur' }); settle(); expect(T`Damage +${1.5}% to ${'Bob'}`).toBe('Bob: +1,5 % Schaden'); expect(t('Line|~hp')).toBe('Schnur'); expect(t('{0}', '0.25')).toBe('0,25'); expect(t('{0}', 38000)).toBe('38.000'); expect(t('{0}', 4200)).toBe('4200'); });
  it('复数按语言的类别挑', () => {
    install('ru', { '{0} fish|{0} fish': '{0} рыба|{0} рыбы|{0} рыб' }); settle(); const f = (n: number) => P(n, '{0} fish', '{0} fish'); expect([1, 3, 5, 21, 111].map(f)).toEqual(['1 рыба', '3 рыбы', '5 рыб', '21 рыба', '111 рыб']);
    install('ja', { '{0} fish|{0} fish': '{0}匹' }); settle(); expect([1, 2].map(f)).toEqual(['1匹', '2匹']);
    install('fr', { '{0} clam|{0} clams': '{0} palourde|{0} palourdes' }); settle(); expect([0, 1, 2, 1e6].map((n) => P(n, '{0} clam', '{0} clams'))).toEqual(['0 palourde', '1 palourde', '2 palourdes', '1 000 000 palourdes'].map((s) => s.replace(/ (?=0)/g, '\u202f')));
  });
  it('缺译文时退回英文并记下来', () => { install('de', {}); settle(); expect(t('Not there yet|~x')).toBe('Not there yet'); expect([...missing]).toContain('Not there yet|~x'); });
  it('并列按语言', () => { expect(list(['A', 'B', 'C'], 'or')).toBe('A, B, or C'); install('de', {}); expect(list(['A', 'B', 'C'], 'or')).toBe('A, B oder C'); });
  it('按浏览器语言猜，只在有译文的里面挑', () => { expect(guess(['pt-BR', 'en'])).toBe('pt'); expect(guess(['sw', 'zh-Hant-TW'])).toBe('zh'); expect(guess(['zh-CN', 'de'], ['en', 'de'])).toBe('de'); expect(guess(['sw'])).toBe('en'); });
});

describe('按源文跑', () => { it('english() 里取到的是英文，出来以后照旧', () => { install('de', { 'Chill the fish': 'Kühle den Fisch' }); settle(); const f = () => t('Chill the fish'); expect(english(f)).toBe('Chill the fish'); expect(f()).toBe('Kühle den Fisch'); }); });

describe('数据表替换', () => {
  it('只动约定的字段；id、函数、数字原样；同一个对象只换一次', () => {
    const one = { id: 'rod', name: 'Old Rod', look: 'Fancy Look', n: 3, desc: () => 'x', lines: ['Hello there', 'ok'] }, data = { a: one, b: [one], m: new Map([['k', { text: 'Old Rod' }]]) };
    install('de', { 'Old Rod': 'Alte Rute', 'Hello there': 'Hallo', 'Alte Rute': 'FALSCH' }); localize(data); expect(one).toMatchObject({ id: 'rod', name: 'Alte Rute', look: 'Fancy Look', n: 3, lines: ['Hallo', 'ok'] }); expect(data.m.get('k')!.text).toBe('Alte Rute');
  });
  it('启动阶段拼的句子里嵌着的英文名也会换，而且整句不会被再查一遍', () => { install('de', { 'Shark': 'Hai', 'A {0} bites': 'Ein {0} beißt' }); const o = { text: T`A ${'Shark'} bites` }; localize(o); settle(); expect(o.text).toBe('Ein Hai beißt'); expect(missing.size).toBe(0); expect(T`A ${'Shark'} bites`).toBe('Ein Shark beißt'); });
  it('英文时只截掉语境', () => { const o = { name: 'Drop|~ultimate' }; localize(o); expect(o.name).toBe('Drop'); });
  it('平表用 * 全换', () => { install('de', { Dawn: 'Morgen' }); const o = { dawn: 'Dawn' }; localize(o, ['*']); expect(o.dawn).toBe('Morgen'); });
});

describe('tables.ts 没有漏掉带文字的数据表', async () => {
  const mods = import.meta.glob(['../src/data/**/*.ts', '../src/sim/**/*.ts', '../src/world/**/*.ts', '../src/core/**/*.ts']), kids = (x: object): [string, unknown][] => (x instanceof Map ? [...x].map(([k, v]) => [String(k), v]) : Object.entries(x));
  const reached = new Set<unknown>(), walk = (x: unknown, f: (o: object) => void, seen: Set<unknown>) => { if (!x || typeof x !== 'object' || seen.has(x) || x instanceof RegExp || x instanceof Set) return; seen.add(x); f(x); for (const [, v] of kids(x)) walk(v, f, seen); };
  for (const [, x] of TABLES) walk(x, () => {}, reached);
  /** 字段名不在 TEXT_KEYS 里、但长得像给人看的字；颜色、骆驼写法的标识不算 */
  const looks = (s: string) => /[\u4e00-\u9fff]|^[A-Z][a-z'’]+([ ,.!?]|$)|\p{L}{2,} \p{L}{2,}/u.test(s);
  /** 不给玩家看的：曲风是给音频的标签，归岛效果是写给开发者的说明 */
  const FINE = /\.genre$|home\.ts HOME_FX/;
  // 这几处是零件，由各自的 index.ts 抄一份拼起来用，零件本身不换也没关系，只要每句话都在成品里出现过
  const PART = /data\/(quests\/(ch|side)|souls\/(?!index))/, texts = new Set<string>(); for (const o of reached) if (o instanceof Map || typeof o === 'object') for (const [, v] of kids(o as object)) if (typeof v === 'string') texts.add(v);
  it.each(Object.keys(mods).map((f) => [f.replace('../', '')] as const))('%s', async (file) => {
    const m = (await mods[`../${file}`]!()) as Record<string, unknown>, bad: string[] = [];
    for (const [ex, v] of Object.entries(m)) walk(v, (o) => {
      if (reached.has(o)) return;
      for (const [k, s] of kids(o)) if (typeof s === 'string' && !(PART.test(file) && texts.has(s)) && (TEXT_KEYS.has(k) ? isText(s) : looks(s))) { const id = `${file.split('/').at(-1)} ${ex}.${k}`; if (!FINE.test(id)) bad.push(`${id}：${s.slice(0, 40)}`); }
    }, new Set());
    expect([...new Set(bad)].slice(0, 12), '加到 src/i18n/tables.ts 的 TABLES 里，或用 t() 包住').toEqual([]);
  });
});

describe('打包格式', () => {
  it('来回一致；没译的退回英文；两份对不上就整包不用', () => {
    const ks = ['Line|~hp', 'New Game', '{0} link|{0} links', 'Hold {reel}'], vs = ['Schnur', '', '{0} Glied|{0} Glieder', 'Halt {reel} – ja, „ß“ 中 한'], b = Buffer.alloc(ks.length * 4); ks.forEach((k, i) => b.writeUInt32LE(hash(k), i * 4));
    const z = (a: string[]) => deflateRawSync(a.join(SEP)).toString('base64'), d = unpack(b.toString('base64'), z(vs))!; expect(ks.map((k) => d.get(k))).toEqual(['Schnur', undefined, vs[2], vs[3]]); expect(d.get('Something else')).toBeUndefined(); expect(unpack(b.toString('base64'), z(vs.slice(1)))).toBeNull();
  });
});

describe('伪语言', () => {
  it('加长、加括号，占位符原样', () => { const s = pseudo('Hold {reel} for {0} seconds'); expect(s).toMatch(/^\[.*\{reel\}.*\{0\}.*\]$/); expect(s.length).toBeGreaterThan('Hold {reel} for {0} seconds'.length * 1.25); expect(pseudoDict.get('Line|~hp')).toBe(pseudo('Line')); expect(pseudoDict.get('{0} link|{0} links').split('|')).toHaveLength(2); expect(pseudo('REEL')).toMatch(/^\[RÉÉL[ЖßÑ]+\]$/); });
  it('装上以后界面与数据表都带括号', () => { install('xx', pseudoDict); const o = { name: 'Old Rod' }; localize(o); settle(); expect(o.name).toMatch(/^\[.+\]$/); expect(P(2, '{0} link', '{0} links')).toMatch(/^\[2 .+\]$/); });
});

describe('抽取', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hw-i18n-')), run = (src: string) => { const f = join(dir, 'a.ts'); writeFileSync(f, src); return scanFile(f); }, head = "import { P, T, t as tr } from '../i18n';\n"; afterEach(() => rmSync(join(dir, 'a.ts'), { force: true }));
  it('认得改名、三目、模板、复数与注释', () => {
    const s = run(`${head}const a = tr('Save'); /* tl: 动词 */\n// tl: 下一行都算\nconst b = [T\`Hi \${a}, \${b}!\`, P(3, '{0} fish', '{0} fishes')], c = tr(b ? 'On' : 'Off');\nconst t = (x: string) => x; t('not me'); tr({ a: 'Iron', b: 'Wood' }[k]);`);
    expect(s.calls.map((c) => c.v)).toEqual(['Save', 'Hi {0}, {1}!', '{0} fish|{0} fishes', 'On', 'Off', 'Iron', 'Wood']); expect(s.calls[0]!.note).toBe('动词'); expect(s.calls[1]!.note).toBe('下一行都算'); expect(s.calls[2]!.note).toBe('下一行都算'); expect(s.calls[3]!.note).toBe('下一行都算'); expect(s.bad).toEqual([]);
  });
  it('抓得住拼接、手写单复数、不是字面量的', () => { const s = run(`${head}const a = tr('Level') + ' ' + n, b = \`\${tr('Won')} by \${n}\`, c = tr(n === 1 ? 'fish' : 'fishes'), d = tr(x.name), ok = tr('Map') + ' · ' + tr('Bag'), html = \`<b class="x">\${tr('Bold')}</b>\`;`); expect(s.bad.map((b) => b.what)).toEqual(['concat', 'concat', 'plural', 'dynamic']); });
  it('整句接整句放行；拿名字做判断的点出来', () => { const s = run(`${head}const a = T\`Deals \${n} damage.\` + x3(tr('Then it naps.')), b = z.name.startsWith(s.name), c = /ice/.test(d.desc), ok = d.id.startsWith('x');`); expect(s.bad.map((b) => b.what)).toEqual(['logic', 'logic']); });
});

describe('译文检查', () => {
  const hard = (l: string, k: Entry, v: string) => checkOne(l, k, v).filter((x) => x[0] === '!');
  it('占位符与图标一个不能少，也不能多', () => { expect(hard('de', key('Hold {reel} for {0}s'), '{0} s lang {reel} halten')).toEqual([]); expect(hard('de', key('Hold {reel} for {0}s'), '{reel} halten')).toHaveLength(1); expect(hard('de', key('Hold {reel}'), '{ reel } halten')).not.toEqual([]); });
  it('复数的种数按语言', () => { const e = key('{0} link|{0} links', { n: 1 }); expect(hard('ru', e, '{0} звено|{0} звена|{0} звеньев')).toEqual([]); expect(hard('ru', e, '{0} звено|{0} звена')).toHaveLength(1); expect(hard('ja', e, '{0}連')).toEqual([]); expect(hard('ja', e, '{0}連|{0}連')).toHaveLength(1); expect(hard('de', e, 'ein Glied|{0} Glieder')).toEqual([]); });
  it('语境不进译文，不混别的文字', () => { expect(hard('de', key('Line|~hp'), 'Schnur')).toEqual([]); expect(hard('de', key('Line|~hp'), 'Schnur|~hp')).not.toEqual([]); expect(hard('es', key('Save'), 'Guardaр')).toHaveLength(1); expect(hard('zh', key('Save'), 'セーブ')).toHaveLength(1); });
  it('太长与没翻只提醒', () => { const r = checkOne('de', key('Reel in the line'), 'Eine unglaublich lange Übersetzung für einen kleinen Knopf'); expect(r).toHaveLength(1); expect(r[0]).toMatch(/^太长/); expect(checkOne('de', key('hold the line now'), 'hold the line now')).toEqual(['没有翻']); });
  it('术语对不上只提醒', () => { const T0 = { Stamina: { de: 'Puste' } }; expect(checkOne('de', key('Stamina is low'), 'Kaum noch Puste', T0)).toEqual([]); expect(checkOne('de', key('Stamina is low'), 'Kaum Ausdauer', T0)).toHaveLength(1); });
  it('每种语言都列得出名字', () => expect(new Set(LANGS.map((l) => l.id)).size).toBe(9));
});
