import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 构建产物是一个自包含的 dist/index.html，双击即可玩，也可直接托管。
// 不依赖版本库。日期取 UTC，短码取本次参与构建的源文件内容。
const hash = createHash('sha256');
for (const file of ['index.html', ...readdirSync('src', { recursive: true }).filter(f => /\.(css|js)$/.test(f)).sort().map(f => 'src/' + f)]) hash.update(file).update(readFileSync(file));
export default defineConfig({
  define: { __REL__: +process.env.VR_REL || 0, __BUILD_ID__: JSON.stringify(new Date().toISOString().slice(0, 10) + ' · ' + hash.digest('hex').slice(0, 7)) },
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 1e8, rollupOptions: { output: { comments: { legal: true } } } }, // 保留 three.js 的 MIT 版权声明
  server: { host: '127.0.0.1' },
});
