import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// mode=single：打成一个独立 HTML（单机试玩版）；默认：常规多文件构建，由 Node 服务器托管
export default defineConfig(({ mode }) => ({
  base: './',
  // 单文件版没有随身的清单与图标
  plugins: mode === 'single' ? [viteSingleFile({ removeViteModuleLoader: true }), { name: 'no-manifest', transformIndexHtml: { order: 'pre', handler: (h: string) => h.replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n/g, '') } }] : [], publicDir: mode === 'single' ? false as const : 'public',
  define: { __SINGLE__: JSON.stringify(mode === 'single') },
  // 样式按支持 :has 的浏览器来压：目标再低，压缩器会把含 :has 的并列选择器包进 :is()，权重被抬高，盖掉各页自己的布局
  build: { target: 'es2022', cssTarget: ['chrome111', 'edge111', 'safari16.4', 'firefox121'], outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0, reportCompressedSize: false },
  // 单文件版常被放进没有 allow-same-origin 的沙盒：那里 blob 模块脚本会被跨源规则挡下，经典脚本才起得来
  worker: { format: mode === 'single' ? 'iife' as const : 'es' as const },
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true }, '/api': 'http://localhost:8787' } },
}));
