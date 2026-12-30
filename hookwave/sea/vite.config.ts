// 样片单独打包成一个自包含的 dist-sea/index.html，不碰正式版，也不碰上一个样片。npm run build:sea
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const root = resolve(import.meta.dirname, '..');
/** 主脚本挪到 </body> 前：几兆的脚本下载时先看到载入画面 */
const late = { name: 'sea-late', transformIndexHtml: { order: 'post' as const, handler(html: string, ctx: { bundle?: unknown }) { if (!ctx.bundle) return html; const out: string[] = [], rest = html.replace(/[ \t]*<(?:script type="module"[^>]*\ssrc="[^"]*"[^>]*><\/script>|link rel="stylesheet"[^>]*>)\n?/g, (m) => { out.push(m.trim()); return ''; }); if (!out.length) throw new Error('没找到主脚本'); return rest.replace('</body>', () => out.sort((a, b) => +a.startsWith('<script') - +b.startsWith('<script')).join('\n') + '\n</body>'); } } };
const V = new Date().toISOString().slice(5, 16).replace(/\D/g, '').replace(/^(\d{4})/, '$1-');
/** 版本号另放一个小文件：开着的旧页面靠它知道有没有新版 */
const stamp = (v: string) => ({ name: 'sea-stamp', generateBundle(this: { emitFile(f: { type: 'asset'; fileName: string; source: string }): string }) { this.emitFile({ type: 'asset', fileName: 'v.txt', source: v }); } });
export default defineConfig({ define: { __V__: JSON.stringify(V) }, root: resolve(root, 'sea'), base: './', publicDir: false, plugins: [late, stamp(V), viteSingleFile({ removeViteModuleLoader: true })], build: { outDir: resolve(root, 'dist-sea'), emptyOutDir: true, target: 'safari16', chunkSizeWarningLimit: 8000, assetsInlineLimit: 1e8, reportCompressedSize: false }, worker: { format: 'iife' } });
