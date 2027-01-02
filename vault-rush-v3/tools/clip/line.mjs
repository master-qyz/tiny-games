// 点名：几个人、几种姿势、几个方向，一格一张拼成大图，挑角色模型的毛病用。
//   node tools/clip/line.mjs --kinds=guard,swat --poses=stand,walk,sit [--yaws=.5,2.6] [--pitch=.15] [--old] [--near] [--out=文件] [--cell=240]
// 姿势：stand walk run scared sit stun cheer grab kick wave，别的名字当搬法（stack two shoulder push pull）。--old 换回老模型（新模型没默认打开时加 --new）
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import { mkdirSync, rmSync } from 'node:fs'; import { dirname, resolve } from 'node:path'; import { execFileSync } from 'node:child_process'; import { cli, ROOT } from '../drive.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), o = cli(), port = 8300 + process.pid % 1500, cacheDir = resolve(ROOT, 'node_modules/.vite-l' + port), out = resolve(o.out || ROOT + '/.shots/clip/line.jpg'), tmp = out + '.d', C = +(o.cell || 240); mkdirSync(tmp, { recursive: true });
const server = await createServer({ root: ROOT, logLevel: 'error', cacheDir, server: { port, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: C, height: Math.round(C * 1.15) } });
page.on('pageerror', (e) => console.log('报错', (e.stack || e.message).slice(0, 600)));
const list = (k, d) => String(o[k] || d).split(','), kinds = list('kinds', 'guard,swat,muscle,smith,hacker,driver,teller,clerk,granny,reader,courier,lady,tourist,wang'), poses = list('poses', 'stand,walk,scared,sit'), yaws = list('yaws', '.5').map(Number), files = [];
try {
  await page.goto(`http://127.0.0.1:${server.config.server.port}/tools/gallery.html?noloop&nobar&q=${o.q || 'high'}${o.old ? '&oldMates' : o.new ? '&newCast' : ''}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => globalThis.__ready, null, { timeout: 60000 });
  await page.evaluate(async () => { const { primeSkins } = await import('/src/art/castSkin.js'); globalThis.__make = (await import('/src/art/characters.js')).createCharacter; await primeSkins(); });
  for (const p of poses) for (const y of yaws) for (const k of kinds) {
    const n = await page.evaluate(({ k, p, y, pitch, near }) => {
      const ST = { stand: {}, walk: { speed: 2.2 }, run: { speed: 5.5 }, scared: { scared: true }, sit: { sit: true }, stun: { stun: true }, cheer: { action: 'cheer' }, grab: { action: 'grab' }, kick: { action: 'kick' }, wave: { action: 'wave' } }, c = __make({ kind: k, seed: 3 }), st = ST[p] || { carry: p, speed: 0 }; if (near) c.closeUp?.();
      for (let i = 0; i < 40 + (p === 'walk' ? 3 : p === 'run' ? 5 : 0); i++) c.animate(.05, st); c.root.rotation.y = y; __gal.SETS.one = () => [[k, c.root, 1]]; __gal.show('one', { yaw: 0, pitch, fov: 24, dist: 5.6, ty: .98, notags: true }); __gal.render(); return (c.mesh.geometry.userData.shade?.[0] || c.mesh.geometry.index.count) / 3;
    }, { k, p, y, pitch: +(o.pitch ?? .15), near: !!o.near }), f = `${tmp}/${String(files.length / 3).padStart(4, '0')}.png`; await page.screenshot({ path: f }); files.push('-label', `${k} ${p} ${n}`, f);
  }
  execFileSync('montage', [...files, '-tile', kinds.length + 'x', '-geometry', '+2+2', '-pointsize', '14', '-quality', '88', out]); console.log(out);
} catch (e) { console.log('出错', e.message.slice(0, 600)); }
await browser.close(); await server.close(); rmSync(cacheDir, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); process.exit(0);
