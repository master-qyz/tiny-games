// 样片单独打包成一个自包含的 dist-ride/index.html，不碰正式版的构建。npm run build:ride
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const root = resolve(import.meta.dirname, '..');
/** 主脚本挪到 </body> 前：几兆的脚本下载时先看到载入画面 */
const late = { name: 'ride-late', transformIndexHtml: { order: 'post' as const, handler(html: string, ctx: { bundle?: unknown }) { if (!ctx.bundle) return html; const out: string[] = [], rest = html.replace(/[ \t]*<(?:script type="module"[^>]*\ssrc="[^"]*"[^>]*><\/script>|link rel="stylesheet"[^>]*>)\n?/g, (m) => { out.push(m.trim()); return ''; }); if (!out.length) throw new Error('没找到主脚本'); return rest.replace('</body>', () => out.sort((a, b) => +a.startsWith('<script') - +b.startsWith('<script')).join('\n') + '\n</body>'); } } };
export default defineConfig({ define: { __V__: JSON.stringify(new Date().toISOString().slice(5, 16).replace(/\D/g, '').replace(/^(\d{4})/, '$1-')) }, root: resolve(root, 'ride'), base: './', publicDir: false, plugins: [late, viteSingleFile({ removeViteModuleLoader: true })], build: { outDir: resolve(root, 'dist-ride'), emptyOutDir: true, target: 'safari16', chunkSizeWarningLimit: 8000, assetsInlineLimit: 1e8, reportCompressedSize: false }, worker: { format: 'iife' } });
