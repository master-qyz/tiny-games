import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 构建产物是一个自包含的 dist/index.html，双击即可玩，也可直接托管到 GitHub Pages。
// Worker 只能写成 import W from './x.worker?worker&inline'，配 iife 格式，file:// 下才起得来。
export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2022', chunkSizeWarningLimit: 8000, assetsInlineLimit: 1e8, reportCompressedSize: false },
  worker: { format: 'iife' },
  server: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 60000 },
});
