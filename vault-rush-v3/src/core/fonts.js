// 网络字体：绝不阻塞启动。Google 字体连不上（或很慢）时先用系统字体开玩，晚到了再补上
const pre = document.getElementById('fonts-pre'); // index.html 里的 preload，地址只写在那里
export const fontState = { css: false }; // 样式表是否已经生效
/** 字体样式表到位时为 true，取不到为 false；网络悬着时一直不落定，等待方必须自己限时 */
export const fontCss = new Promise((ok) => {
  if (!pre) return ok(false); // 没有网络字体的页面（tools/gallery）
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = pre.href; l.onload = () => { fontState.css = true; ok(true); }; l.onerror = () => ok(false);
  document.head.append(l);
});
/** 最多等 ms 毫秒 */
export const fontCssIn = (ms) => Promise.race([fontCss, new Promise((r) => { setTimeout(r, ms, false); })]);
