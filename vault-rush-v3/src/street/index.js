// 老街场景的门面：main.js 只认这里导出的 StreetScene。
// 场景要有：static keep(engine) 离开时留不留在显存里 · enter({ mode:'title'|'home'|'free'|'garage', sum, show }) · update(dt, real) · exit() · dispose() · scene camera api
export { StreetScene } from './scene.js';
