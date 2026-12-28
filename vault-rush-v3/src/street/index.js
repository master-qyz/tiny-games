// 老街场景的门面：main.js 只认这里导出的 StreetScene，换成真的老街时只改这一行，main 不用动。
// 场景要有：static keep(engine) 离开时留不留在显存里 · enter({ mode:'title'|'home'|'free'|'garage', sum, run } 或 { show }) · update(dt, real) · exit() · dispose() · scene camera api
export { TempStreet as StreetScene } from './temp.js';
