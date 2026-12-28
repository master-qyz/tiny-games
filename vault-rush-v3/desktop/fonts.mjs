// 字体跟着包走：桌面版一个外网请求都不发，所以把原字体裁成“游戏里真用到的字”，放进 game/fonts/。
//   node fonts.mjs                 裁进 app/game/fonts/（pack.mjs 会自己叫，平时不用单独跑）
// 每次打包都从刚打好的 index.html 里重新扫一遍字（注释已经去掉了，剩下的就是会上屏的），加了新字不会缺。
// 另外垫上国标一级 3755 个常用字：玩家起名字、贴存档码时会打出别的字，Linux 上没有中文字体就是一片方框。
// 原字体全是 OFL 许可，可以随包发，许可证在 licenses/。来源钉死在一次提交上，下载后对校验和，第二次起用 .cache/ 里的。
import subsetFont from 'subset-font';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), CACHE = join(HERE, '.cache/fonts');
const FROM = 'https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/';
/** han：连中文一起裁；axes：可变字体只留用得到的那一段粗细 */
export const FONTS = [
  { family: 'ZCOOL QingKe HuangYou', weight: '400', src: 'zcoolqingkehuangyou/ZCOOLQingKeHuangYou-Regular.ttf', out: 'zcool-huangyou', han: true, sha: '54f0c0df4308cd74cd0f2fd3494ae054dbc4a1fd6fa7d71f4807eb4cdd8b4136' },
  { family: 'Noto Sans SC', weight: '400 900', src: 'notosanssc/NotoSansSC[wght].ttf', out: 'noto-sans-sc', han: true, axes: { wght: { min: 400, max: 900 } }, sha: 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da' },
  { family: 'Lilita One', weight: '400', src: 'lilitaone/LilitaOne-Regular.ttf', out: 'lilita-one', sha: 'f5b641c45c69d772ee4eda687bc9fda411d5cad6b0b45371491da4580cbc8d59' },
  { family: 'Barlow Condensed', weight: '600', src: 'barlowcondensed/BarlowCondensed-SemiBold.ttf', out: 'barlow-c-600', sha: '7b619d14bc2327509a9ef32b0890f709626f7ecc9ff61191c2a4314c5499d2d9' },
  { family: 'Barlow Condensed', weight: '700', src: 'barlowcondensed/BarlowCondensed-Bold.ttf', out: 'barlow-c-700', sha: 'e476562ec9c1e16cf16475895b511f08c804f438cc9a9f80a44ea50a0eeb5b65' },
  { family: 'Barlow Condensed', weight: '800', src: 'barlowcondensed/BarlowCondensed-ExtraBold.ttf', out: 'barlow-c-800', sha: '724c9c25952d5f4a2d87185d9767aa006144c5f0d944dc05bf7d5d603551c260' },
  { family: 'Barlow Semi Condensed', weight: '500', src: 'barlowsemicondensed/BarlowSemiCondensed-Medium.ttf', out: 'barlow-sc-500', sha: '4998b693a190b76f2b11315844345a8546c1e2e6a320905507a9eed04edf8b48' },
  { family: 'Barlow Semi Condensed', weight: '700', src: 'barlowsemicondensed/BarlowSemiCondensed-Bold.ttf', out: 'barlow-sc-700', sha: '5bd6757e459a110da81b44532f0f43058e2dab2401688abca84f2fdbde193cbb' },
];
/** 正文字体里没有的符号（手柄上的 ✕ 之类）从这里补。顶着正文的名字，只管那几个字 */
const PATCH = { family: 'Noto Sans SC', weight: '400 900', src: 'notosanssymbols2/NotoSansSymbols2-Regular.ttf', out: 'symbols', sha: '7d5fb73b7ca67a6798101741f5d280a3d016a56a197afcd4199dbb57b4b82a21' };

const LATIN = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + Array.from({ length: 96 }, (_, i) => String.fromCharCode(160 + i)).join('') + '’‘“”–—…·•×→←↑↓★☆€™';
const MARKS = '，。！？、；：「」『』（）《》〈〉【】—…·～％＋－＝／￥０１２３４５６７８９';
/** 国标一级字：按拼音排的 3755 个最常用的字，内码 B0A1–D7F9 */
export function common() { const b = []; for (let h = 0xb0; h <= 0xd7; h++) for (let l = 0xa1; l <= (h === 0xd7 ? 0xf9 : 0xfe); l++) b.push(h, l); return new TextDecoder('gbk').decode(Uint8Array.from(b)); }
/** 一段文本里用到的非英文字符，去重 */
export const used = (text) => [...new Set(text.match(/[^\x00-\xff]/gu) || [])].filter((c) => !/[\p{C}\p{Z}\p{M}]/u.test(c));

/** 一个 ttf 里有哪些字：读 cmap 表（只认 4 和 12 两种格式，常见字体都是） */
export function glyphs(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), has = new Set(); let at = 0;
  for (let i = 0; i < v.getUint16(4); i++) if (v.getUint32(12 + i * 16) === 0x636d6170) at = v.getUint32(20 + i * 16);
  for (let i = 0; i < v.getUint16(at + 2); i++) {
    const t = at + v.getUint32(at + 8 + i * 8), f = v.getUint16(t);
    if (f === 12) for (let g = 0; g < v.getUint32(t + 12); g++) { const o = t + 16 + g * 12; for (let c = v.getUint32(o); c <= v.getUint32(o + 4); c++) has.add(c); }
    if (f === 4) for (let n = v.getUint16(t + 6) / 2, s = 0; s < n; s++) { const b = v.getUint16(t + 14 + s * 2), a = v.getUint16(t + 16 + n * 2 + s * 2); for (let c = a; c <= b && c < 0xffff; c++) has.add(c); }
  } return has;
}
async function fetched({ src, sha }) {
  const p = join(CACHE, src.split('/')[1]), good = (b) => createHash('sha256').update(b).digest('hex') === sha; if (existsSync(p)) { const b = readFileSync(p); if (good(b)) return b; }
  const r = await fetch(FROM + src.replace('[', '%5B').replace(']', '%5D')); if (!r.ok) throw new Error(`字体下载失败 ${r.status}：${src}（要走代理的机器前面加 NODE_USE_ENV_PROXY=1）`);
  const b = Buffer.from(await r.arrayBuffer()); if (!good(b)) throw new Error(`字体对不上校验和：${src}`); mkdirSync(CACHE, { recursive: true }); writeFileSync(p, b); return b;
}
const face = (f, only = '') => `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:normal;font-display:block;src:url(${f.out}.woff2) format('woff2')${only && ';unicode-range:' + [...only].map((c) => 'U+' + c.codePointAt(0).toString(16)).join(',')}}`;
/** patch：要从符号字体里补的那几个字 */
export const css = (patch = '') => ['/* fonts.mjs 生成。文件就在旁边，不用等，所以 block */', ...FONTS.map((f) => face(f)), ...(patch ? [face(PATCH, patch)] : [])].join('\n') + '\n';

/** 按 text 里的字裁好，写进 dir。返回 { kb, lost }：lost 是哪套字体里都没有的字，只能靠玩家机器上的字体 */
export async function build(text, dir, say = console.log) {
  const mine = used(text), zh = [...new Set([...LATIN, ...MARKS, ...mine, ...common()])].join(''), t0 = Date.now(); let kb = 0, body = null;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const cut = async (f, raw, chars) => { const r = await subsetFont(raw, chars, { targetFormat: 'woff2', variationAxes: f.axes }); writeFileSync(join(dir, f.out + '.woff2'), r); kb += r.length / 1024; };
  for (const f of FONTS) { const raw = await fetched(f); await cut(f, raw, f.han ? zh : LATIN); if (f.family === PATCH.family) body = glyphs(raw); }
  const miss = mine.filter((c) => !body.has(c.codePointAt(0))), sym = miss.length ? await fetched(PATCH) : null, have = sym && glyphs(sym), patch = miss.filter((c) => have.has(c.codePointAt(0))).join(''), lost = miss.filter((c) => !patch.includes(c));
  if (patch) await cut(PATCH, sym, patch); writeFileSync(join(dir, 'fonts.css'), css(patch));
  say(`字体：游戏里用到 ${mine.length} 个中文字和符号，连常用字共 ${zh.length} 个，裁完 ${Math.round(kb)} KB，用了 ${((Date.now() - t0) / 1000).toFixed(1)} 秒${patch ? `；${patch} 从符号字体里补` : ''}`); if (lost.length) say(`  哪套字体里都没有的：${lost.join(' ')}`);
  return { kb, lost };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) { const g = join(HERE, 'app/game'); await build(readFileSync(join(g, 'index.html'), 'utf8'), join(g, 'fonts')); }
