// 上架脚本的测试，不开浏览器：node --test desktop/steam/steam.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART } from './art.mjs';
import { SHOTS } from './scenes.mjs';
import { DEPOTS, check, fill } from './upload.mjs';
import { registry } from '../../tools/drive.mjs';

const TPL = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'app_build.vdf'), 'utf8');
/** 假装打好了一个 Linux 包 */
const packed = () => { const out = mkdtempSync(join(tmpdir(), 'steam-')), d = join(out, DEPOTS.linux.dir); mkdirSync(join(d, 'resources/licenses'), { recursive: true }); for (const f of ['flatbrokebandits', 'linux-launch.sh', 'resources/app.asar']) writeFileSync(join(d, f), 'x', { mode: 0o755 }); return [out, d]; };

test('上传前查得出毛病：没编号、没打包、没执行权限、想直接放正式分支', () => {
  const [out, d] = packed(); try {
    assert.equal(check({ app: '1234560', linux: '1234561' }, out).stop.length, 0); assert.ok(check({}, out).stop.length >= 2); assert.match(check({ app: '1234560', win: '1234562' }, out).stop.join(), /还没打包/);
    assert.match(check({ app: '1234560', linux: '1234561', branch: 'default' }, out).stop.join(), /正式分支/); assert.match(check({ app: '1234560', linux: '5', win: '5' }, out).stop.join(), /同一个/); assert.equal(check({ app: '1234560', linux: '1234561' }, out, 'Flat Broke Bandits').note.length, 1);
    if (process.platform !== 'win32') { chmodSync(join(d, 'linux-launch.sh'), 0o644); assert.match(check({ app: '1234560', linux: '1234561' }, out).stop.join(), /可执行/); }
    rmSync(join(d, 'resources/app.asar')); assert.match(check({ app: '1234560', linux: '1234561' }, out).stop.join(), /app\.asar/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
test('上传单：空都填上了，括号成对，默认是演习，说明里的引号弄不坏格式', () => {
  const t = fill(TPL, { app: '1234560', win: '1234561', linux: '1234562', desc: 'v1 "新"\n版' }, '/a b/out', 'C:\\x\\log'); assert.ok(!/[<>]/.test(t) && !/\\/.test(t)); assert.equal((t.match(/{/g) || []).length, (t.match(/}/g) || []).length); assert.equal((t.match(/"/g) || []).length % 2, 0);
  assert.match(t, /"Preview" "1"/); assert.match(t, /"SetLive" ""/); assert.match(fill(TPL, { app: '1', linux: '2', desc: '', real: true, branch: 'beta' }, '/o', '/l'), /"Preview" "0"[\s\S]*"SetLive" "beta"/); for (const k of ['win', 'linux']) assert.ok(t.includes(DEPOTS[k].dir)); assert.ok(!t.includes(DEPOTS.mac.dir));
});
test('商店图：名字不重，借用的画面和页面都登记过，封面尺寸和 Steam 要的一致', async () => {
  const has = (l) => new Set(l.map((x) => x.id)), S = has(await registry('scenes')), P = has(await registry('pages')); assert.equal(has(SHOTS).size, SHOTS.length); assert.ok(SHOTS.length >= 5, 'Steam 至少要五张');
  for (const s of SHOTS) { assert.equal([s.scene, s.page, s.run].filter(Boolean).length, 1, s.id); if (s.scene) assert.ok(S.has(s.scene), s.scene); if (s.page) assert.ok(P.has(s.page), s.page); assert.ok(s.what.length > 5); }
  const want = { main: [1232, 706], header: [920, 430], small: [462, 174], vertical: [748, 896], library: [600, 900], libhead: [920, 430], hero: [3840, 1240], page: [1438, 810], logo: [1280, 720] }; assert.deepEqual(Object.fromEntries(ART.map((a) => [a.id, [a.w, a.h]])), want);
  for (const a of ART) { assert.ok(!a.set || ART.sets[a.set], a.id); assert.equal(!a.logo, ['hero', 'page'].includes(a.id), a.id + '：横幅和背景不叠标志，别的都要有游戏名'); }
});
