// 沙盒里的样子：localStorage 一碰就抛错（平台把页面放进受限的 iframe 时如此）。照样能开、能存进内存、能玩，并且告诉玩家关掉就没了。
// 会给整页装一段初始化脚本，放在一串剧本的最后跑。
export default async ({ g, page, shot, step, ev, log, expect, until }) => {
  await page.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, k, { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); });
  await page.goto(page.url(), { waitUntil: 'commit' }); await page.waitForFunction(() => globalThis.__ready, null, { timeout: 180000 }); expect(await ev(() => { try { localStorage; return false; } catch { return true; } }), '存储确实不可用');
  await step(1); await shot('title', 4); await ev(() => document.querySelector('#ui [data-f="play"], #ui [data-f="new"]')?.click()); expect((await until(() => __game.mode === 'cast', 40)) >= 0, '没有存储也能开场');
  await step(2); log('存一次', await ev(() => { try { __game.save('event'); return [__game.halt, document.querySelectorAll('#ui .sys').length]; } catch (e) { return String(e); } })); await step(1); await shot('cast', 4); expect(await ev(() => !__game.halt), '存进内存不算写满'); log('错误', g.errors.length);
};
