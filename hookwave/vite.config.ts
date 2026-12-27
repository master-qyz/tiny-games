import { readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 构建产物是一个自包含的 dist/index.html，双击即可玩，也可直接托管到 GitHub Pages。
// Worker 只能写成 import W from './x.worker?worker&inline'，配 iife 格式，file:// 下才起得来。
// npm run build:pages（--mode pages）多做两件只有公开网址才用得上的事：把 pages/ 里的图标、清单、分享封面、许可说明一起带上，并在 <head> 里引用它们。
const SITE = 'https://master-qyz.github.io/tiny-games/hookwave/', SAY = 'The sea is playing. Hook the beat. 鱼线是琴弦，每条鱼都有自己的节奏。免费的 3D 钓鱼冒险，电脑、平板、手机打开网页就能玩。';
const meta = (property: string, content: string) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const });
const link = (rel: string, href: string) => ({ tag: 'link', attrs: { rel, href }, injectTo: 'head' as const });
const forPages = { name: 'hookwave-pages', transformIndexHtml: () => [link('manifest', './manifest.webmanifest'), link('apple-touch-icon', './icon-180.png'), link('license', './licenses.txt'), link('canonical', SITE),
  meta('og:type', 'website'), meta('og:title', 'HOOKWAVE'), meta('og:description', SAY), meta('og:url', SITE), meta('og:image', SITE + 'cover.jpg'), meta('og:image:width', '1280'), meta('og:image:height', '720'),
  { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' as const }] };
const ALL = 'en zh ja ko es pt fr de ru';
/** Vite 把主脚本和大样式放进 <head>，内联之后 <body> 排在五兆之后：下载期间是白屏，分享抓取器也读不到 og 标签。挪回 </body> 前，载入画面随头几 KB 就出来。模块脚本本来就延后执行，次序不变 */
const late = { name: 'hookwave-late', transformIndexHtml: { order: 'post' as const, handler(html: string, ctx: { bundle?: unknown }) {
  if (!ctx.bundle) return html; const out: string[] = [], have = ['en', ...readdirSync('src/i18n/packs').map((f) => f.slice(0, -3)).filter((l) => l.length === 2)].join(' ');
  if (!html.includes(ALL)) throw new Error('index.html 里的语言清单改了名'); html = html.replace(ALL, have);
  const rest = html.replace(/[ \t]*<(?:script type="module"[^>]*\ssrc="[^"]*"[^>]*><\/script>|link rel="stylesheet"[^>]*>)\n?/g, (m) => { out.push(m.trim()); return ''; });
  if (!out.length) throw new Error('没找到主脚本，Vite 的输出格式变了'); return rest.replace('</body>', () => out.sort((a, b) => +a.startsWith('<script') - +b.startsWith('<script')).join('\n') + '\n</body>');
} } };
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'pages' ? 'pages' : false,
  plugins: [late, viteSingleFile({ removeViteModuleLoader: true }), ...(mode === 'pages' ? [forPages] : [])],
  build: { target: 'es2022', chunkSizeWarningLimit: 8000, assetsInlineLimit: 1e8, reportCompressedSize: false },
  worker: { format: 'iife' },
  server: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 60000 },
}));
