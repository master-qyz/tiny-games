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
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'pages' ? 'pages' : false,
  plugins: [viteSingleFile({ removeViteModuleLoader: true }), ...(mode === 'pages' ? [forPages] : [])],
  build: { target: 'es2022', chunkSizeWarningLimit: 8000, assetsInlineLimit: 1e8, reportCompressedSize: false },
  worker: { format: 'iife' },
  server: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 60000 },
}));
