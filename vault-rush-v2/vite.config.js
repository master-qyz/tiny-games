import { rmSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const TRIAL = process.env.VITE_TRIAL || ''; // 小试玩开关，见 src/trial/flag.js；平时是空

/**
 * 开关关着时：构建前先把正式文件里 import src/trial 的那几行去掉，TRIAL 直接写成 false，剩下的 if (false) 由压缩器删。
 * 光靠压缩器不够：按需加载的模块（heist、settings）只要 import 过 flag.js，成品里就会多出它的空壳和一次初始化调用，和线上不是逐字节相同
 */
const trialOff = {
  name: 'trial-off', apply: 'build', enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/(?!trial\/)[^?]*\.js$/.test(id) || !/\/trial\//.test(code)) return null;
    return { code: code.replace(/^import\s[^;]*?\sfrom\s+'[./]+\/trial\/[^']+';?/gm, '').replace(/\bTRIAL\b/g, 'false'), map: null };
  },
};

/** 开关打开时：只改生成的网页，不动 index.html 本身。隐藏地址，不让搜索引擎收，也不能让主屏幕把它认成 V2 */
let trialOut = '';
const trialPage = {
  name: 'trial-page', enforce: 'pre',
  transformIndexHtml: { order: 'pre', handler(html) {
    const swap = (from, to) => { if (!from.test(html)) throw new Error(`小试玩网页：index.html 里找不到 ${from}`); html = html.replace(from, to); }; // 正式版的页头改过就当场报错，免得悄悄漏掉
    swap(/<title>.*<\/title>/, '<title>金库快搬 · 追逐小试玩</title>\n<meta name="robots" content="noindex">');
    swap(/<meta name="claude:search".*>\n/, '');
    swap(/<link rel="manifest".*>\n/, '');
    swap(/(<meta name="description" content=")[^"]*/, '$1金库快搬的一个小试玩：只有一家银行，只试拿到镇店货以后的那段追逐。');
    swap(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, '$1追逐小试玩');
    return html;
  } },
  /** 两份应用清单写的都是 V2 的名字和地址，这里用不上，别带到隐藏地址去；图标留着，主屏幕要用 */
  configResolved(c) {
    trialOut = c.command === 'build' ? resolve(c.root, c.build.outDir) : '';
    if (basename(trialOut) === 'vault-rush-v2') throw new Error('小试玩开关 VITE_TRIAL 开着，不能往正式版的目录里构建：那会把线上的 V2 整个换掉。要发小试玩用 npm run build:chase');
  },
  closeBundle() { if (trialOut) for (const f of ['manifest.webmanifest', 'home.webmanifest', 'icon-512.png']) rmSync(resolve(trialOut, f), { force: true }); },
};

// 构建产物是一个自包含的 dist/index.html，双击即可玩，也可直接托管。
export default defineConfig({
  base: './',
  define: { __TRIAL__: JSON.stringify(TRIAL) },
  plugins: [viteSingleFile(), TRIAL === 'chase' ? trialPage : trialOff],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 1e8, rollupOptions: { output: { comments: { legal: true } } } }, // 保留 three.js 的 MIT 版权声明
  server: { host: '127.0.0.1' },
});
