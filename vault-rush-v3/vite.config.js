import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 构建产物是一个自包含的 dist/index.html，双击即可玩，也可直接托管。
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 1e8, rollupOptions: { output: { comments: { legal: true } } } }, // 保留 three.js 的 MIT 版权声明
  server: { host: '127.0.0.1' },
});
