import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// mode=single：打成一个独立 HTML（单机试玩版）；默认：常规多文件构建，由 Node 服务器托管
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile({ removeViteModuleLoader: true })] : [],
  define: { __SINGLE__: JSON.stringify(mode === 'single') },
  build: { target: 'es2022', outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0, reportCompressedSize: false },
  worker: { format: 'es' as const },
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true }, '/api': 'http://localhost:8787' } },
}));
