// 界面实测：面板以外的屏——航行、抛竿、搏鱼、字幕压着手法盘、起鱼卡、断线卡、对话。--do=hud，参数同 audit。
export async function hud(api, { size, kind, tag, note }) {
  const { ev, step, shot, calm, page, opt, expect, log } = api, wait = (n) => page.waitForTimeout(n), only = opt.p?.split(',');
  const look = async (name, img = true) => { if (only && !only.includes(name)) return; const o = await ev(() => __U.audit()); if (opt.shots && img) await shot(`${size}-hud-${name}${tag}`, 1); note('hud-' + name, o); };
  const hook = async (min) => { await ev((m) => { __game.autoplay = null; __H.fight(m); }, min); for (let i = 0; i < 40 && !(await ev(() => __game.angling.fighting)); i++) await step(0.5); await ev((k) => __U.kind(k), kind); };
  // 对话：找个人说话，有选项的停在选项上
  await ev(() => { __H.quiet(); __U.real = true; __game.enterHarbor('home', true); }); await step(0.8); await calm();
  const p = await ev(() => { const b = [...document.querySelectorAll('button.h-p:not(.no)')][1]; b?.click(); return b?.dataset.f; }); if (p) { await step(1.4); await wait(300); for (let i = 0; i < 6 && !(await ev(() => __H.all('.dlg .d-opt').length)); i++) { await page.keyboard.press('Enter'); await step(0.3); await wait(120); } await ev((k) => __U.kind(k), kind); await step(0.2); await look('talk'); await ev(() => __H.quiet()); await step(0.3); await calm(); }
  // 右上角的提示：一次一条；没读完就有人开口的收回去，说完从头再放
  if (!only || only.includes('notice')) {
    const on = () => ev(() => __H.all('.toasts .toast:not(.bye)').map((e) => e.dataset.t)); for (let i = 0, k = 0; i < 160 && k < 5; i++) { k = (await on()).length ? 0 : k + 1; await wait(250); } /* 上一轮攒下的先放完；两条之间有空当，连着五次没有才算完 */
    await ev(() => { __game.ui.toast('First notice, a line long enough to need a while.', 'gold'); __game.ui.toast('Second notice', 'info'); }); await wait(200); const a = await on(); expect(a.length === 1 && a[0].startsWith('First'), `${size} 提示一次一条 ${a}`);
    await ev(() => { void __game.ui.dialog([{ who: 'barnacle', text: 'Wavelength 111.1.' }]); }); await wait(150); const b = await on(); expect(!b.length, `${size} 有人说话时提示收回去 ${b}`); await ev(() => __H.quiet());
    let c = []; for (let i = 0; i < 12 && !c.length; i++) { await wait(200); c = await on(); } expect(c.length === 1 && c[0].startsWith('First'), `${size} 说完先放没读完的那条 ${c}`); let d = c; for (let i = 0; i < 60 && !d[0]?.startsWith('Second'); i++) { await wait(200); d = await on(); } expect(d.length === 1 && d[0].startsWith('Second'), `${size} 再放下一条 ${d}`); log(`${size} hud-notice 走完`);
  }
  // 剧情里最长的那几句，按界面现在的语言取
  await ev(() => { const P = __game.progress, l = [1, 2, 3, 4, 5].flatMap((c) => [1, 2, 3, 4, 5, 6].flatMap((n) => ['intro', '0', '1', '2', 'outro'].flatMap((k) => P.dialog(`m${c}_${n}:${k}`)))).filter((x) => x.who).sort((a, b) => b.text.length - a.text.length); if (l[0]) void __game.ui.dialog([l[0]]); }); await step(2.4); await wait(500); await step(1); expect(await ev(() => !!document.querySelector('.dlg.on')), `${size} 最长的一句说出来了`); await look('line'); await ev(() => __H.quiet()); await step(0.3);
  // 海上
  await ev(() => { const G = __game, z = G.st.region.zones[0]; G.harbor.leave(); G.sail.place(z.x, z.z, 0); G.toSail(true); }); await step(4, { dt: 0.1 }); await calm(); await ev((k) => __U.kind(k), kind); await step(0.4); await look('sail');
  await ev(() => __game.toCast()); await step(1); await calm(); await wait(400); /* 两张屏交叉淡入淡出按真时间走 */ await look('cast'); await api.cast(0.6); await step(2.2); await look('wait'); await ev(() => __game.angling.drop?.()); await calm();
  // 搏鱼：熟手打着，每隔一会儿量一次，把几次的毛病合起来
  await hook(5); await step(0.4); await ev((k) => __U.kind(k), kind); await api.pilot(1); const sum = {}; let shots = 0;
  for (let i = 0; i < 16; i++) { await step(0.8, { dt: 1 / 30 }); const s = await ev(() => ({ f: __game.angling.fighting && !__game.ui.modal, w: !!__H.all('.pr-w').find((e) => e.checkVisibility({ opacityProperty: true }) && e.textContent) })); if (!s.f) break; const o = await ev(() => __U.audit()); for (const [k, l] of Object.entries(o)) (sum[k] ??= new Set()), l.forEach((x) => sum[k].add(x)); if (opt.shots && s.w && shots < 2 && i % 3 === 1 && !only) { shots++; await shot(`${size}-hud-fight${shots}${tag}`, 1); } }
  note('hud-fight', Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, [...v].slice(0, 16)])));
  // 字幕与手法盘同时在
  if (await ev(() => __game.angling.fighting)) { await ev(() => { const l = [1, 2, 3, 4].flatMap((c) => [1, 2, 3, 4, 5].flatMap((n) => ['intro', '0', '1', 'outro'].flatMap((k) => __game.progress.dialog(`m${c}_${n}:${k}`)))).find((x) => x.who && x.text.length > 14 && x.text.length < 70); void __game.ui.subtitle([{ who: 'barnacle', text: l?.text ?? 'It runs, so let it run.' }], 9); }); for (let i = 0; i < 30; i++) { await step(0.2, { dt: 1 / 30 }); if (i > 3 && (await ev(() => !!__H.all('.pr-w').find((e) => e.checkVisibility({ opacityProperty: true }) && e.textContent)))) break; } await look('caption'); }
  // 打到上船；打不完就当它断了
  let got = false; await api.pilot(2); for (let i = 0; i < 50 && !got; i++) { await step(2, { dt: 1 / 20 }); await wait(30); got = await ev(() => __game.ui.modal); } await wait(400); await step(1.2); if (expect(got, `${size} 打完有卡片`)) await look('card'); await ev(() => __H.quiet()); await step(0.5); await calm();
  await ev(async () => { const G = __game, f = G.progress.s.hold[0]; if (f) void G.ui.loss({ outcome: 'snapped', fish: f, chain: [], events: [] }); }); await step(1.4); await wait(300); await look('loss'); await ev(() => __H.quiet());
  await ev(() => { __U.real = false; __game.autoplay = null; __game.angling.drop?.(); __H.quiet(); __game.enterHarbor('home', true); }); await step(0.6); await calm();
}
