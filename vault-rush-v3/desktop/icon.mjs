// 图标：从 tools/icon.svg 画出三个系统各自要的格式，放进 icon/（进版本库，换了图才要重跑一次）。
//   node icon.mjs        要有 playwright 和它的 Chromium，和 tools/ 里开浏览器的脚本一样
// 图标本身的样子归美术：换掉 tools/icon.svg 再跑一遍就行，这里只管切圆角、出尺寸、装进容器。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'icon'), svg = readFileSync(join(HERE, '../tools/icon.svg')).toString('base64');

const ICO = [16, 24, 32, 48, 64, 128, 256], ICNS = [['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]];
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
/** Windows 的 .ico：一张目录表，后面挨个放 png（Vista 以后都认） */
export function ico(list) {
  const head = Buffer.alloc(6 + list.length * 16); head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4); let at = head.length;
  list.forEach(([n, png], i) => { const o = 6 + i * 16; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(at, o + 12); at += png.length; });
  return Buffer.concat([head, ...list.map(([, png]) => png)]);
}
/** 苹果的 .icns：四个字母的名字 + 长度 + png，一块接一块 */
export function icns(list) { const body = Buffer.concat(list.flatMap(([id, png]) => [Buffer.from(id), u32(png.length + 8), png])); return Buffer.concat([Buffer.from('icns'), u32(body.length + 8), body]); }

const b = await chromium.launch(), page = await b.newPage();
/** gap：四周留的空，苹果的图标不占满格子 */
async function draw(n, gap = 0) {
  await page.setViewportSize({ width: n, height: n }); const w = n * (1 - gap * 2);
  await page.setContent(`<style>*{margin:0}body{background:transparent;overflow:hidden}img{display:block;margin:${n * gap}px;width:${w}px;height:${w}px;border-radius:${w * .2}px}</style><img src="data:image/svg+xml;base64,${svg}">`); await page.waitForFunction(() => document.images[0].complete);
  return page.screenshot({ omitBackground: true });
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'icon.png'), await draw(512));
const small = []; for (const n of ICO) small.push([n, await draw(n)]); writeFileSync(join(OUT, 'icon.ico'), ico(small));
const mac = []; for (const [id, n] of ICNS) mac.push([id, await draw(n, .1)]); writeFileSync(join(OUT, 'icon.icns'), icns(mac));
await b.close(); for (const f of ['icon.png', 'icon.ico', 'icon.icns']) console.log(f, Math.round(statSync(join(OUT, f)).size / 1024) + ' KB');
