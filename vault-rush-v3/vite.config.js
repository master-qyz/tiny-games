import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 两种产物：默认是一个自包含的 dist/index.html，双击就能玩，桌面版也用它；VR_WEB=1 是网页版，几 KB 的加载页先出来，游戏分块在后面下。
// 不依赖版本库。日期取 UTC，短码取本次参与构建的源文件内容。VR_REL 是第几次发布，写进版本号 1.0.N。
const web = !!process.env.VR_WEB, rel = +process.env.VR_REL || 0, hash = createHash('sha256');
for (const file of ['index.html', 'boot.js', ...readdirSync('src', { recursive: true }).filter(f => /\.(css|js)$/.test(f)).sort().map(f => 'src/' + f)]) hash.update(file).update(readFileSync(file));

/** 加载页：脚本原样写进页面。网页版再把“进标题要用的几块”列成清单，自动插的标签都拿掉，由加载脚本按进度放进来 */
const FIRST = ['src/street/index.js', 'src/audio/audio.js'], LATER = ['src/heist/heist.js', 'src/escape/escape.js'];
const bootPage = {
  name: 'boot-page', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    const js = readFileSync('boot.js', 'utf8'); html = html.replace('%VER%', rel ? 'v1.0.' + rel : '');
    let list = '';
    if (web && bundle) {
      const all = Object.values(bundle), entry = all.find((c) => c.isEntry), need = new Set(), css = new Set();
      const walk = (c) => { if (!c || need.has(c)) return; need.add(c); for (const s of c.viteMetadata?.importedCss || []) css.add(s); for (const n of c.imports) walk(bundle[n]); };
      const of = (f) => all.find((c) => c.type === 'chunk' && (c.moduleIds || Object.keys(c.modules || {})).some((m) => m.endsWith('/' + f))); for (const f of FIRST) if (!of(f)) throw Error('加载清单里找不到 ' + f);
      walk(entry); const main = [...css]; for (const f of FIRST) walk(of(f)); const have = new Set(need); for (const f of LATER) walk(of(f));
      const size = (n) => { const b = bundle[n]; return Buffer.byteLength(b.code ?? b.source); }, first = [...have].map((c) => c.fileName), styles = [...css].filter((n) => [...have].some((c) => c.viteMetadata?.importedCss?.has(n)));
      html = html.replace(/\s*<script type="module"[^>]*><\/script>/g, '').replace(/\s*<link rel="(stylesheet|modulepreload)"[^>]*href="\.\/assets[^>]*>/g, '');
      list = `<script>window.__LOAD=${JSON.stringify({ js: entry.fileName, css: main, files: [...first, ...styles].map((n) => [n, size(n)]), later: [...need].filter((c) => !have.has(c)).map((c) => c.fileName) })}</script>\n`;
    }
    return html.replace(/<script [^>]*data-boot[^>]*><\/script>/, () => list + '<script>' + js.replace(/^\s*\/\/.*\n/gm, '').replace(/<\/script/g, '<\\/script') + '</script>');
  } },
};
export default defineConfig({
  define: { __REL__: rel, __BUILD_ID__: JSON.stringify(new Date().toISOString().slice(0, 10) + ' · ' + hash.digest('hex').slice(0, 7)) },
  base: './',
  plugins: web ? [bootPage] : [bootPage, viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: web ? 4096 : 1e8, rollupOptions: { output: { comments: { legal: true } } } }, // 保留 three.js 的 MIT 版权声明
  server: { host: '127.0.0.1' },
});
