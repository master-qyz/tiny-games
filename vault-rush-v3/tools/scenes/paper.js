// 头版、街坊演上一单、每日小变化各多花多少：三档的街。每日小变化拿 day2 和 day11 比，街坊演的那几段拿 paper.room（同一个镜头、没人演）比。写法见 base.js
// 报纸本身是一张贴在页面上的 canvas，不多画；多的是布告栏特写。照片只在拍的那一帧画，不算平时的次数（时间看 tools/story/news.mjs）
const scene = async ({ day = 0, react = null, at = 2, shot = null }) => {
  const V = globalThis.__vr, { dress, demo } = await import('/tools/pages/street.js'); await dress((d) => { demo(d); d.street.tier = 3; d.street.visit = day - 1; Object.assign(d.street.shops, { noodle: 3, tea: 3, grocer: 2, barber: 2, laundry: 1, gallery: 1 }); d.street.build = []; return d; });
  const S = V.cur; S.close(); if (react) { const { default: reacts } = await import('/src/street/show/reacts.js'); S.runner.push(reacts({ reacts: [react] })); for (let i = 0; i < at * 30; i++) { V.step(1 / 30); await new Promise((ok) => setTimeout(ok, 0)); } } else { S.cam.to(shot || 'over', 0); V.fast(1); }
};
export default [
  ...[2, 4, 10, 11].map((day) => ({ id: `paper.day${day}`, kind: 'street', run: scene, arg: { day } })),
  { id: 'paper.board', kind: 'street', run: scene, arg: { day: 3, shot: 'board' } },
  { id: 'paper.room', kind: 'street', run: scene, arg: { day: 5, shot: { yaw: .75, pitch: .26, fov: 32, look: [-3.1, 1.5, 1.2], w: 6.4, h: 4.4 } } },
  { id: 'paper.fell', kind: 'street', run: scene, arg: { day: 5, react: 'fell', at: 3.6 } }, { id: 'paper.quiet', kind: 'street', run: scene, arg: { day: 5, react: 'quiet', at: 1.4 } }, { id: 'paper.rich', kind: 'street', run: scene, arg: { day: 5, react: 'rich', at: 2.3 } },
];
