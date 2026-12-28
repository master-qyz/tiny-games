// 页面登记（公共的几页）。谁写页面谁在 tools/pages/ 下加一个自己的文件，工具启动时读整个目录：
//   export default [{ id: 'kit.panel', kind: 'modal', open: async () => { … } }]
//   id    全表不重；按“块.页”起名
//   kind  'page' 整页　'modal' 弹窗（查：手柄 B 能关）　'hud' 行动中的按钮（只查大小，不查焦点）
//   open  在页面里执行的函数，会被转成文字送进去，所以不能用到外面的变量；模块用绝对路径 import('/src/…') 拿。
//         开始时已经站在干净的老街上，没有弹窗。可以还一个函数，换下一页之前叫它收拾
// 用它的：btn-scan（按钮大小、间距、溢出）、focus-scan（方向键走得到）、zh-live（英文下漏的中文）、run --only=shots（截图）
export default [
  { id: 'core.settings', kind: 'modal', open: async () => { (await import('/src/ui/settings.js')).openSettings(__vr.ctx); } },
  { id: 'core.save', kind: 'modal', open: async () => { (await import('/src/ui/settings.js')).openSettings(__vr.ctx); [...document.querySelectorAll('.settings .row-btns button')][0].click(); } },
  { id: 'core.erase', kind: 'modal', open: async () => { (await import('/src/ui/settings.js')).openSettings(__vr.ctx); [...document.querySelectorAll('.settings .row-btns button')][1].click(); } },
  { id: 'core.pause', kind: 'modal', open: async () => { const V = __vr, off = (await import('/src/ui/settings.js')).openPause(V.ctx, { onresume: () => {}, onquit: () => {} }); return () => off(); } },
  { id: 'core.leave', kind: 'modal', open: async () => { const V = __vr, off = (await import('/src/ui/settings.js')).openPause(V.ctx, { onresume: () => {}, onquit: () => {} }); [...document.querySelectorAll('.modal.pause .modal-btns button')][2].click(); return () => off(); } },
  { id: 'core.name', kind: 'modal', open: async () => {
    const { nameInput } = await import('/src/ui/nameInput.js'), { L } = await import('/src/i18n.js');
    __vr.ui.modal({ title: L('给它起个名字', 'Name It'), cls: 'settings', body: nameInput({ value: L('小金', 'Goldie'), pool: [['阿福', 'Lucky'], ['铁柱', 'Rusty'], ['慢慢来', 'No Rush']] }), buttons: [{ text: L('就叫这个', 'Keep It') }] });
  } },
  { id: 'core.code', kind: 'modal', open: async () => {
    const { codeInput } = await import('/src/ui/nameInput.js'), { L } = await import('/src/i18n.js'), box = codeInput({ len: 8, alphabet: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' }); let off = null; const nav = box.nav(() => off());
    off = __vr.ui.modal({ title: L('输入短码', 'Enter a Code'), cls: 'settings', body: box, ...nav, buttons: [{ text: L('好了', 'Done') }] });
  } },
];
