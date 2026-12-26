// 试渲入口：node dev/audio.cli.mjs <参数同 audio.render.ts>。Vite 的 ?worker 导入在 Node 里不存在，这里打包时换成空壳。
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = resolve(root, `.shots/audio/bundle-${process.pid}/audio.render.ts.mjs`); mkdirSync(dirname(out), { recursive: true });
await build({ stdin: { contents: "import { main } from './audio.render.ts'; await main();", resolveDir: resolve(root, 'dev'), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', plugins: [{ name: 'w', setup(b) { b.onResolve({ filter: /\?worker/ }, () => ({ path: 'w', namespace: 'w' })); b.onLoad({ filter: /.*/, namespace: 'w' }, () => ({ contents: 'export default class { constructor() { throw 0 } }' })); } }] });
const r = spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit', cwd: root }); (await import('node:fs')).rmSync(dirname(out), { recursive: true, force: true }); process.exit(r.status ?? 1);
