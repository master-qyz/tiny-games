// 批量截图：node tools/shots.mjs <输出目录> '名|网址参数|快进秒数|机型' …   参数里可写 q=mid 等覆盖默认的 high
import { launch } from './drive.mjs';
const [out, ...jobs] = process.argv.slice(2);
for (const j of jobs) { const [name, params, fast, mobile] = j.split('|'); const g = await launch({ params: 'debug&noloop&fresh&' + (/q=/.test(params) ? '' : 'q=high&') + params, mobile: mobile || null, w: 1280, h: 720 });
  try { await g.page.evaluate((t) => { for (let i = 0; i < t * 30; i++) __vr.step(1 / 30); }, +fast || 1); await g.page.waitForTimeout(700); await g.shot(`${out}/${name}.png`); console.log(name, g.errors.length ? g.errors : 'ok', await g.page.evaluate(() => { const i = __vr.engine.renderer.info; return [__vr.engine.quality, i.programs.length, i.memory.textures]; })); } catch (e) { console.log(name, 'FAIL', e.message.slice(0, 160)); } await g.close(); }
