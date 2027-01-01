// 邀请函上的十二枚小插画，和老物件登记表的 id 对应。线条留粗一点，手机上也看得清。
import { h } from '../../core/util.js';

const A = {
  pot: '<path fill="none" d="M13 28H4q0 12 14 12M51 28h9q0 12-14 12"/><path fill="#c76b3a" d="M10 27h44q0 28-22 28T10 27"/><path fill="#ffd159" d="M10 25Q32 1 54 25Z"/><rect x="7" y="23" width="50" height="7" rx="3" fill="#ff9847"/><ellipse cx="32" cy="12" rx="6" ry="4"/><path stroke="#ffe999" d="M18 36q1 7 6 9"/>',
  parrot: '<path fill="#019493" d="M23 41 8 56l19-3 3-9"/><path fill="#ef5434" d="M46 31q0 21-22 17l-8-4 10-20C20 0 53 4 51 22Z"/><path fill="#ffbc35" d="M46 20q14-1 10 14l-12-7Z"/><path fill="#4bbb89" d="M29 25q20 10-16 17Z"/><circle fill="white" cx="40" cy="18" r="6"/><circle cx="42" cy="18" r="1"/>',
  cannon: '<path fill="#b62b20" d="m6 37 36-23 10 19-43 13Z"/><path fill="#ffbf32" d="m37 14 7-4 13 24-8 4ZM19 29l7-4 7 15-8 2Z"/><circle cx="26" cy="46" r="11" fill="#ffc044"/><circle cx="26" cy="46" r="4" fill="#a24721"/><path stroke="#d43419" d="m52 12 4-5m-1 12 6-1M30 13l-3-7"/>',
  chair: '<path fill="#a7bdc0" d="M27 33h10v14l13 5v4H15v-4l12-5Z"/><rect fill="#ff6345" x="16" y="29" width="37" height="11" rx="5"/><path fill="#cb3522" d="m15 35-6-25 11-2 6 24Z"/><path fill="none" d="M29 30v-9h17v9"/><path fill="none" stroke="#fdba35" d="M28 21h20"/>',
  fish: '<path fill="#b5e9ec" d="M14 11h36l-3 8c17 15 6 36-6 36H23C11 55-1 34 17 19Z"/><path stroke="#237b92" fill="none" d="M12 26q9 4 20 0t20 0"/><path fill="#ff671a" d="M24 36q9-13 21 0-11 15-21 4l-7 5V31Z"/><circle cx="38" cy="36" r="1"/><rect x="12" y="9" width="40" height="6" rx="3" fill="white"/>',
  wax: '<path fill="#ffd085" d="M19 23Q8 5 31 6t15 20l-3 9-12 5-11-6Z"/><path fill="#683027" d="M16 22Q10 4 34 5q18 0 14 15L35 12Z"/><path fill="#3a626a" d="M10 54q1-16 14-17l8 10 8-10q12 0 14 17Z"/><path d="M24 23h2m11 0h2"/><path fill="#663925" d="m32 28 9 3-5 2-4-2-4 2-6-2Z"/>',
  jukebox: '<path fill="#ee5032" d="M12 56V27C12 0 52 0 52 27v29Z"/><path fill="#ffcf4b" d="M19 54V27C19 9 45 9 45 27v27Z"/><circle fill="#267f82" cx="32" cy="26" r="8"/><path d="M13 34h38m-25 6v10m6-10v10m6-10v10"/><circle fill="white" cx="32" cy="26" r="2"/>',
  engine: '<path fill="#8ba7b2" d="M10 21h35v6h10V15h5v29H49v7H17v-8H7V32H3v-5h7Z"/><path fill="#ed612b" d="M15 14h28v9H15Z"/><circle fill="#f1bc4c" cx="29" cy="37" r="12"/><circle cx="29" cy="37" r="5"/><path d="M18 12V7m10 5V7m10 5V7"/>',
  piano: '<path fill="#653335" d="M8 11h48v27H8zm0 32h7v12H8zm41 0h7v12h-7Z"/><path fill="#f8c463" d="M5 9h54v6H5Z"/><path fill="white" d="M9 32h46l4 12H5Z"/><path d="M15 33v6m6-6v6m12-6v6m7-6v6m7-6v6M27 23h10"/>',
  tumbler: '<path fill="#ea4431" d="M16 21a16 16 0 0 1 32 0l6 21C54 62 10 62 10 42Z"/><ellipse fill="#ffe4a5" cx="32" cy="24" rx="15" ry="13"/><path d="M23 20l5 2m13-2-5 2m-12 5h2m12 0h2m-11 5 3-2 3 2"/><path stroke="#ffd450" d="M25 45h14m-7-4v9"/>',
  dragon: '<path fill="#ffbf25" d="m22 20-7-15 16 10 10-9-1 13 13 1-6 9 11 6-10 2 7 12-18-5Z"/><path fill="#29a477" d="M14 33 12 19l12 4 8-7 9 9-2 11 8 12H13Z"/><path fill="#ed3c29" d="M10 33h21v12H6zM8 50h28v5H8Z"/><circle fill="white" cx="25" cy="28" r="7"/><circle cx="22" cy="28" r="2"/>',
  goose: '<path fill="#fffef8" d="M21 33C18 23 10 9 24 7q13-2 10 12l-5 2 4 12 23-6q-1 31-30 26Q5 49 21 33Z"/><path fill="#ff993c" d="m19 16-13 4 3 5 12-2Z"/><circle cx="25" cy="14" r="1"/><path fill="none" d="M26 41q4 9 18-2"/>',
};
export const sketch = (id) => h('span', { 'aria-hidden':'true', html:`<svg viewBox="0 0 64 64" fill="#39211d" stroke="#39211d" stroke-linejoin="round" stroke-linecap="round" stroke-width="3">${A[id]}</svg>` });
