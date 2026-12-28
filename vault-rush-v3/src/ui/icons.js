// 图标库：全部为手写内联 SVG（32x32），双色块面风格。
// 约定：默认填充 currentColor；class b = 次色块(--i2)；s = 主色描边；sb = 次色描边。
// 受光面：每个图标都把自己再画一遍，只留右半边、压成半透明，等于光从左上来（颜色与深浅见 ui.css 的 .sh）。
import { h } from '../core/util.js';

const I = {
  // —— 标签页
  tab_job: '<path d="M3 12 16 4l13 8v3H3z"/><path d="M6 17h4.500v8H6zM13.700 17h4.600v8h-4.600zM21.500 17H26v8h-4.500zM3 26h26v3.500H3z"/><circle class="b" cx="16" cy="10.500" r="2.200"/>',
  tab_gear: '<path class="s" d="M11 9V7.500a5 5 0 0 1 10 0V9" stroke-width="3.200"/><rect x="5" y="8.500" width="22" height="21" rx="6.500"/><path d="M2.500 17h3v9h-1a2 2 0 0 1-2-2zM26.500 17h3v7a2 2 0 0 1-2 2h-1z"/><rect class="b" x="9" y="18" width="14" height="7.500" rx="2.200"/><path class="sb" d="M11 13.500h10" stroke-width="2.200"/>',
  tab_van: '<path d="M2 9.500A2.500 2.500 0 0 1 4.500 7H19a4 4 0 0 1 3.300 1.700l3.700 5.300 2.700 1.100A2.200 2.200 0 0 1 30 17.200V23H2z"/><path class="b" d="M19.500 9.800h.8l3.300 4.700h-4.100zM5 9.800h4.800v4.700H5zM12 9.800h4.800v4.700H12z"/><path class="sb" d="M3 18.500h26" stroke-width="1.800"/><circle cx="8.800" cy="24" r="4.300"/><circle cx="23.200" cy="24" r="4.300"/><circle class="b" cx="8.800" cy="24" r="1.700"/><circle class="b" cx="23.200" cy="24" r="1.700"/>',
  tab_skill: '<path d="m16 2 4.200 8.600 9.400 1.400-6.800 6.600 1.600 9.400-8.400-4.400L7.600 28l1.600-9.400L2.400 12l9.400-1.400z"/><path class="b" d="m16 9.500 1.900 4 4.300.6-3.100 3 .7 4.300-3.800-2z"/>',
  tab_crew: '<circle cx="11.500" cy="9.500" r="5.500"/><path d="M1.500 27.500c0-6.500 4.200-10.500 10-10.500s10 4 10 10.500z"/><path class="b" d="M22.500 6.500a4.700 4.700 0 1 1-3 8.400 8.600 8.600 0 0 0 .3-7.500 4.600 4.600 0 0 1 2.700-.9zM23 18c4.300 0 7.500 3.600 7.500 9.500h-6.700c0-4-1-6.800-3.200-9.100a8 8 0 0 1 2.400-.4z"/>',
  tab_biz: '<path d="M5.500 3.500h21L30 12H2z"/><path class="b" d="M10 3.500h4L13 12H7zM18 3.500h4l3 8.500h-6z"/><path d="M2 12h28c0 5-6.500 5-7 1.500-.5 3.500-6.500 3.500-7 0-.5 3.500-6.500 3.500-7 0C8.500 17 2 17 2 12zM4 18h24v11H4z"/><path class="b" d="M7.500 19.500H15V29H7.500zM18 20h7v5.500h-7z"/>',
  tab_trophy: '<path d="M8 4h16v8a8 8 0 0 1-16 0z"/><path class="s" d="M8 7H4c0 5 2 7 5 7M24 7h4c0 5-2 7-5 7"/><path d="M14 19h4v5h-4zM9 24h14v4H9z"/><path class="b" d="m16 7 1.200 2.500 2.700.4-2 1.900.5 2.700-2.400-1.300-2.400 1.300.5-2.700-2-1.900 2.700-.4z"/>',
  tab_legend: '<path d="M3.500 23.500 1.500 8.500l8 5.500L16 3l6.500 11 8-5.500-2 15z"/><path d="M4 25.500h24V29H4z"/><circle class="b" cx="16" cy="17.500" r="2.800"/><circle class="b" cx="8.300" cy="19.500" r="1.800"/><circle class="b" cx="23.700" cy="19.500" r="1.800"/><circle cx="16" cy="2.800" r="1.900"/><circle cx="1.900" cy="8" r="1.700"/><circle cx="30.100" cy="8" r="1.700"/>',
  // —— 装备
  backpack: '<path class="s" d="M11 9V8a5 5 0 0 1 10 0v1"/><rect x="6" y="8" width="20" height="21" rx="6"/><rect class="b" x="9.500" y="18" width="13" height="7.500" rx="2"/><path class="sb" d="M11 13h10"/>',
  gloves: '<path d="M8 18V9.500a2 2 0 0 1 4 0V14 5.500a2 2 0 0 1 4 0V13 6.500a2 2 0 0 1 4 0V14 10a2 2 0 0 1 4 0v9c0 2-.6 3.500-1.500 4.500H11.500L4.800 16.800c-1.500-2 1.200-3.900 3.200-1.800z"/><rect class="b" x="10.500" y="24.500" width="13" height="5" rx="1.600"/><path class="sb" d="M12 18.500h8" stroke-width="2"/>',
  exo: '<path d="M4 6h7l3 9-4 5H7z"/><path d="m13 18 13-6 3 5-13 9-5-4z"/><circle class="b" cx="11.500" cy="19.500" r="3.200"/><path class="sb" d="M7.500 9.500h3.500M23 15.500l1.600 2.700"/><rect class="b" x="25" y="5" width="4" height="5" rx="1"/>',
  harness: '<path class="s" d="M8 29V8.500A5.500 5.500 0 0 1 13.500 3h5A5.500 5.500 0 0 1 24 8.500V29" stroke-width="3.600"/><path class="s" d="M4.500 29h23" stroke-width="3.200"/><path class="b" d="M12.500 8h7l1.800 5.500H10.700zM12.500 15h7l1.800 5.500H10.700zM12.500 22h7l1.800 5.500H10.700z"/>',
  shoes: '<path d="M4 9c2 2 6 2 8 0l2-2 5 8 7 2c3 1 4 3 4 5H4z"/><path class="b" d="M4 23h26v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path class="sb" d="m15.500 13-3 1.800M18 16.500l-3 1.800" stroke-width="2"/>',
  foam: '<rect x="4" y="11" width="22" height="11" rx="2" transform="rotate(-28 15 16.500)"/><ellipse class="b" cx="25" cy="11.300" rx="3" ry="5.600" transform="rotate(-28 25 11.300)"/><path class="sb" d="m9.500 16 5 9.500M15 13l5 9.500" stroke-width="2"/>',
  pick: '<circle cx="11" cy="11" r="8"/><circle class="b" cx="11" cy="11" r="3"/><path class="s" d="m16.500 16.500 11 11M27 21l-3.500 3.500M23 17l-3.500 3.500" stroke-width="4"/>',
  cutter: '<path d="m16 3 7 6-7 9-7-9z"/><path class="b" d="M9 9h14l-7 9z"/><path d="M14 17h4l1.500 12h-7z"/><path class="sb" d="M13.800 22h4.400" stroke-width="2"/>',
  jack: '<path class="s" d="M3.500 4H9l3.500 17.500" stroke-width="3.600"/><path d="M9.500 21H29v4H10z"/><circle cx="12" cy="26.500" r="3.300"/><circle cx="26" cy="26.500" r="2.900"/><path class="b" d="M14 7h14v12H15.800z"/><path d="M19.500 7h3v12h-3z"/>',
  winch: '<path d="M10.500 1.500h11v6h-11z"/><path class="s" d="M16 7v7a6.800 6.800 0 1 1-6.600 8.500" stroke-width="4.600"/><path d="m3.500 23.500 5-7 5.500 6.500z"/><circle class="b" cx="16" cy="4.500" r="1.700"/><circle class="b" cx="16" cy="20.800" r="1.900"/>',
  drill: '<path d="M4 8h15a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-4l-2 10H7l1-10H4z"/><path class="b" d="M22 10h3v5h-3z"/><path class="s" d="M25 12.500h5"/><path class="sb" d="M8 12h7" stroke-width="2"/>',
  jammer: '<rect x="8" y="14" width="16" height="15" rx="3"/><path class="s" d="M12 14V8M20 14V5"/><path class="sb" d="M12 19h8M12 24h4" stroke-width="2"/><path class="s" d="M4 6c-1 2-1 4 0 6M28 4c1 2.500 1 5 0 8" stroke-width="2.500"/>',
  flash: '<rect x="11" y="12" width="11" height="17" rx="3"/><rect class="b" x="11" y="17" width="11" height="5"/><path d="M13 7h7v4h-7z"/><path class="s" d="M20 8c4 0 5 2 5 6" stroke-width="2.500"/><path d="m5 5 1.500 3.500L10 10l-3.500 1.500L5 15l-1.500-3.500L0 10l3.500-1.500z"/>',
  vest: '<path d="M10 4h4c0 3 4 3 4 0h4l7 6-3 6-3-1v14H9V15l-3 1-3-6z"/><path class="sb" d="M16 8v20" stroke-width="2"/><circle class="b" cx="19.500" cy="14" r="1.300"/><circle class="b" cx="19.500" cy="20" r="1.300"/>',
  // —— 车辆
  cargo: '<path d="M2 7h19v16H2z"/><path d="M22.500 12H26l4 5v6h-7.500z"/><path class="sb" d="M6 11v8M11 11v8M16 11v8" stroke-width="2"/><circle cx="8" cy="25" r="3.600"/><circle cx="25" cy="25" r="3.600"/><circle class="b" cx="8" cy="25" r="1.300"/><circle class="b" cx="25" cy="25" r="1.300"/>',
  engine: '<path d="M10 7h10v4h4v4h3v-3h3v12h-3v-3h-3v5H12l-4-4H5v3H2V13h3v3h3v-5h2z"/><path class="b" d="m17 13-5 6h4l-1 5 5-6.500h-4z"/>',
  armor: '<path d="M16 2c4 3 8 4 12 4 0 11-3 19-12 24C7 25 4 17 4 6c4 0 8-1 12-4z"/><path class="b" d="M16 7c2.500 1.800 5 2.600 7.700 3C23.200 17 21 21.700 16 25z"/>',
  tires: '<circle cx="16" cy="16" r="13.500"/><circle class="b" cx="16" cy="16" r="7"/><circle cx="16" cy="16" r="2.500"/><path class="sb" d="m16 2.500V6M16 26v3.500M2.500 16H6M26 16h3.500M6.500 6.500 9 9M23 23l2.500 2.500M6.500 25.500 9 23M23 9l2.500-2.500" stroke-width="2"/>',
  nitro: '<path d="M11 9h10a4 4 0 0 1 4 4v11a5 5 0 0 1-5 5h-8a5 5 0 0 1-5-5V13a4 4 0 0 1 4-4z"/><rect x="13" y="3" width="6" height="5" rx="1"/><path class="s" d="M19 5h5" /><path class="b" d="M16 13c4 4 4.500 6 4.500 8a4.500 4.500 0 0 1-9 0c0-1.500.5-2.500 1.500-3.500.3 1 .8 1.400 1.500 1.700-.3-2 .2-4 1.500-6.200z"/>',
  oil: '<path d="M5 8h13l9 5-1 3-6-2.500V28H5z"/><path class="b" d="M8.500 15c2.500 3 3.500 4.500 3.500 6a3.500 3.500 0 0 1-7 0" transform="translate(2.500 0)"/><path d="M28.500 18c1 1.700 1.700 2.900 1.700 4a1.900 1.900 0 0 1-3.800 0c0-1.100 1-2.300 2.100-4z"/><path class="s" d="M8 7.500V4.500h7v3" stroke-width="2.500"/>',
  // —— 团队
  runner: '<circle cx="19.500" cy="5.500" r="3.700"/><path class="s" d="m17 11-5 7 6 3-2 8M12 18l-7 3M17 11l6 4 5-2" stroke-width="4"/><path class="sb" d="M2 10h6M1 15h5" stroke-width="2.500"/>',
  muscle: '<path d="M4 22c0-9 3-16 8-18l5 3-2 5-3-1c0 3 0 4 1 5 2-2 5-3 8-2 5 1 8 4 8 8 0 4-4 7-10 7H9c-3 0-5-3-5-7z"/><path class="sb" d="M14 21c2-2 5-3 8-2" stroke-width="2.500"/>',
  smith: '<path d="M8 3.500h16l-1 16H9z"/><path class="b" d="M8.700 14.500h14.600l-.4 4.500H9.100z"/><path d="M1 18.500c8 4 22 4 30 0 0 5-6 8-15 8s-15-3-15-8z"/>',
  hacker: '<rect x="4" y="6" width="24" height="16" rx="2.500"/><path class="b" d="M7 9h18v10H7z"/><path class="s" d="m11 11.500 3 2.500-3 2.500M17 17h4" stroke-width="2.200"/><path d="M1 24h30l-2 4H3z"/>',
  driver: '<circle cx="16" cy="16" r="13.500"/><circle class="b" cx="16" cy="16" r="9.500"/><path d="M6 13c6-2 14-2 20 0l-1 4-5 1-1.500 8h-5L12 18l-5-1z"/><circle class="b" cx="16" cy="16.500" r="2"/>',
  // —— 天赋
  power: '<path d="M2 12h4v8H2zM26 12h4v8h-4zM7 8h5v16H7zM20 8h5v16h-5z"/><path class="b" d="M12 14h8v4h-8z"/>',
  combo: '<path d="M4 6h11l-4 7h5L6 28l2-10H3z"/><path class="b" d="M17 6h11l-4 7h5L19 28l2-10h-5z"/>',
  arm: '<circle cx="21" cy="9" r="6.500"/><path class="sb" d="M14.500 9h13M21 2.500v13" stroke-width="1.800"/><path class="s" d="M5 28c0-9 3-14 8-17" stroke-width="3.500" stroke-dasharray="1 5.500"/><path d="M12 24h18v4H12z"/>',
  apprais: '<path d="M16 7c7 0 12 5 14 9-2 4-7 9-14 9S4 20 2 16c2-4 7-9 14-9z"/><circle class="b" cx="16" cy="16" r="6"/><path d="m16 11.500 1.300 3 3.200.2-2.500 2 .9 3.100-2.900-1.700-2.900 1.700.9-3.100-2.500-2 3.200-.2z"/>',
  calm: '<path d="M16 28C8 28 4 24 4 19c4-1 7 0 9 2-2-4-2-8 3-14 5 6 5 10 3 14 2-2 5-3 9-2 0 5-4 9-12 9z"/><path class="b" d="M16 26c-3-4-3-9 0-14 3 5 3 10 0 14z"/>',
  stall: '<path d="M7 3c3 0 4 3 4.500 6 0 2-2.500 2.500-2.500 4 2 5 5 8 10 10 1.500 0 2-2.500 4-2.500 3 .5 6 1.500 6 4.500 0 3-3 5-6 5C12 30 2 20 2 9c0-3 2-6 5-6z"/><path class="sb" d="M16 4c7 0 12 5 12 12M16 9.500c4 0 6.500 2.500 6.500 6.500" stroke-width="2.800"/>',
  luck: '<path d="M16 15c-7 1-11-2-10.500-6S12 4 16 9c4-5 10-4 10.500 0S23 16 16 15z"/><path class="b" d="M15.500 16.500c1 7-2 11-6 10.500S5 20.500 10 17c1.500-1 3.500-1.200 5.500-.5z"/><path d="M16.500 16.500c-1 7 2 11 6 10.500S27 20.500 22 17c-1.500-1-3.500-1.200-5.500-.5z"/><path class="s" d="M16 15c0 6 1 11 4 15" stroke-width="2.200"/>',
  escape: '<path d="M3 3h15v5h-3V6H6v20h9v-2h3v5H3z"/><path class="b" d="M6 6h9v20H6z"/><path d="M14 13h8V8l9 8-9 8v-5h-8z"/>',
  drift: '<path class="s" d="M4 28c2-8 8-6 10-12S22 6 28 4" stroke-width="4"/><path class="sb" d="M12 29c2-7 7-6 9-11s4-6 8-8" stroke-width="3"/>',
  near: '<path d="M4 6c0-2 2-3 4.500-3S13 4 13 6v18c0 2-2 3-4.500 3S4 26 4 24z"/><path class="b" d="M19 9c0-2 2-3 4.500-3S28 7 28 9v18c0 2-2 3-4.500 3S19 29 19 27z"/><path d="M6 9h5v4H6zM21 12h5v4h-5z" class="k"/><path class="s" d="M16 6v3M16 14v3M16 22v3" stroke-width="2"/>',
  outlaw: '<path d="M16 2c-7 0-12 5-12 11 0 4 2 6 4 8v5h16v-5c2-2 4-4 4-8 0-6-5-11-12-11z"/><circle class="b" cx="11" cy="14" r="3.300"/><circle class="b" cx="21" cy="14" r="3.300"/><path class="b" d="m16 17 2 4h-4z"/><path d="M10 27h3v3h-3zM14.500 27h3v3h-3zM19 27h3v3h-3z"/>',
  insure: '<path d="M4 12h24v16H4z"/><path class="s" d="M10 12V9a6 6 0 0 1 12 0v3" stroke-width="3.500"/><circle class="b" cx="16" cy="19" r="2.700"/><path class="b" d="M14.800 20h2.400l.8 5h-4z"/>',
  // —— 生意
  laundry: '<rect x="5" y="3" width="22" height="26" rx="3"/><circle class="b" cx="16" cy="18" r="7.500"/><path d="M10 19c2-2 4 2 6 0s4-1 6-1a6 6 0 0 1-12 1z"/><path class="sb" d="M9 7h5M22 7h.5" stroke-width="2.600"/>',
  noodle: '<path d="M3 15h26c0 6-3 9-7 11v3H10v-3c-4-2-7-5-7-11z"/><path class="s" d="M9 13c0-3 2-3 2-6M15 13c0-3 2-3 2-6" stroke-width="2.500"/><path class="s" d="M20 13 28 3M23.500 13 30.500 5" stroke-width="2.200"/><path class="b" d="M7 18h18c-.5 1.500-1.200 2.700-2.200 3.500H9.200C8.200 20.700 7.500 19.500 7 18z"/>',
  carwash: '<path d="M8 17 11 10h10l3 7z"/><path d="M4 18a3 3 0 0 1 3-2h18a3 3 0 0 1 3 2v8h-4v3h-4v-3h-8v3H8v-3H4z"/><path class="b" d="M12 12.500h8l1.300 3.500H10.700z"/><circle class="b" cx="9" cy="21" r="1.800"/><circle class="b" cx="23" cy="21" r="1.800"/><path class="s" d="M8 2v3M16 2v4M24 2v3" stroke-width="2.600"/>',
  club: '<circle cx="16" cy="18" r="11"/><path class="s" d="M16 1v7" stroke-width="2.500"/><path class="sb" d="M5.500 15.500h21M5.500 21h21M16 7.500c-6 6-6 15 0 21M16 7.500c6 6 6 15 0 21" stroke-width="1.700"/><path d="m27 2 1 2.500 2.500 1L28 6.500 27 9l-1-2.500-2.500-1L26 4.500z"/>',
  gallery: '<path d="M3 5h26v22H3z"/><path class="b" d="M7 9h18v14H7z"/><path d="m7 23 6-8 4 5 3-3 5 6z"/><circle cx="20.500" cy="12.500" r="2"/>',
  island: '<path d="M4 25c3-5 21-5 24 0l1 3H3z"/><path class="s" d="M16 23c-1-5 0-9 3-12" stroke-width="3"/><path d="M19 11c-3-4-8-4-10-1 4-1 6 0 10 1zM19 11c0-5 4-8 9-6-4 1-6 3-9 6zM19 11c4-1 8 1 9 6-3-3-5-5-9-6zM19 11c-4 0-7 3-6 7 1-3 3-5 6-7z"/><path class="sb" d="M7 27.500h18" stroke-width="1.800"/>',
  // —— 传奇特权
  legend: '<path d="M6 3h20v26l-10-6-10 6z"/><path class="b" d="m16 7 2.100 4.300 4.700.7-3.400 3.300.8 4.700-4.200-2.200-4.200 2.200.8-4.700L9.200 12l4.700-.7z"/>',
  seed: '<path d="M3 13c0-5 5-8 13-8s13 3 13 8v2H3z"/><path d="M3 17h26v11H3z"/><path class="b" d="M13 13h6v9h-6z"/><circle cx="16" cy="18" r="1.500"/>',
  keep: '<path d="m2 11 7-4 7 3 7-3 7 4-4 11-4 1-6 5-6-5-4-1z"/><path class="sb" d="m10 13 6-2.500 7 7M13 22l2 2M17 20l3 3" stroke-width="2.200"/>',
  veteran: '<path d="M12 3h8l-2 9h-4z"/><circle cx="16" cy="20" r="9"/><path class="b" d="m16 14.500 1.700 3.500 3.800.5-2.800 2.700.7 3.800-3.400-1.800-3.400 1.800.7-3.800-2.800-2.700 3.800-.5z"/>',
  tycoon: '<path d="M9 6c0-2 3-3 7-3s7 1 7 3l-3 5h-8z"/><path d="M12 12h8c5 3 8 8 8 12 0 3-3 5-12 5S4 27 4 24c0-4 3-9 8-12z"/><path class="sb" d="M19 17c-1-1-6-1.500-6 1.200s6 1.600 6 4.300-5 2.300-6.500 1M16 14.500v12" stroke-width="2.200"/>',
  // —— 搬法 / 战利品
  bag: '<path d="M4 9h24v5H4zM4 15.500h24v5H4zM4 22h24v5H4z"/><path class="b" d="M13 9h6v5h-6zM13 15.500h6v5h-6zM13 22h6v5h-6z"/>',
  stack: '<path d="m13 4 9 0 2 6H11zM6 13h9l2 6H4zM18 13h9l2 6H17zM5 22h22l3 6H2z"/><path class="b" d="m14.500 5.500 6 0 .5 1.500h-7zM7.500 14.500h6l.5 1.500H7zM19.500 14.500h6l.5 1.500h-7zM6.500 23.500h19l.8 1.500H5.700z"/>',
  toss: '<path d="M12 3h8l2 4-3 3h-6l-3-3z"/><path d="M12 11h8c5 3 8 8 8 12 0 4-3 6-12 6S4 27 4 23c0-4 3-9 8-12z"/><path class="sb" d="M19.500 16.500c-1-1.500-7-2-7 1.200s7 1.600 7 4.600-6 2.500-7.500.7M16 13.500v13" stroke-width="2.300"/>',
  glass: '<path d="M4 9h24v14H4z" class="b"/><path class="s" d="M4 9h24v14H4z"/><path d="M3 24h26v5H3z"/><path d="m16 12 5 4-5 5-5-5z"/><path class="s" d="m24 3 2 3M28 4.500 26 9" stroke-width="2"/>',
  fragile: '<path d="M3 4h26v24H3z"/><path class="b" d="M7 8h18v16H7z"/><circle cx="16" cy="13.500" r="3"/><path d="M10 24c0-5 3-7 6-7s6 2 6 7z"/>',
  push: '<path d="M8 4h20v18H8z"/><path class="b" d="M15.500 4h5v18h-5z"/><path class="sb" d="M8 10h20M8 16h20" stroke-width="1.800"/><path class="s" d="M3 7v18h26"/><circle cx="9" cy="28" r="2.800"/><circle cx="25" cy="28" r="2.800"/>',
  statue: '<path d="M9 3l3 4h8l3-4 1 9c0 4-3 6-8 6s-8-2-8-6z"/><path class="b" d="M11.500 11.500h3v2h-3zM17.500 11.500h3v2h-3z"/><path d="M11 18h10l3 8H8zM5 26h22v4H5z"/>',
  bond: '<path d="M4 6h24v20H4z"/><path class="sb" d="M8 11h10M8 15h16M8 19h7" stroke-width="2"/><circle class="b" cx="22" cy="20.500" r="3"/>',
  watch: '<path d="M11 1h10l1 7H10zM10 24h12l-1 7H11z"/><circle cx="16" cy="16" r="9.500"/><circle class="b" cx="16" cy="16" r="6"/><path class="s" d="M16 12.500V16l2.800 1.800" stroke-width="2"/>',
  ledger: '<path d="M6 3h18a2 2 0 0 1 2 2v24H8a3 3 0 0 1-3-3V4a1 1 0 0 1 1-1z"/><path class="b" d="M11 8h11v6H11z"/><path class="sb" d="M8.500 3v22M8 26h18" stroke-width="1.600"/>',
  diamond: '<path d="M8 5h16l6 8-14 16L2 13z"/><path class="b" d="M11 13h10l-5 13zM8 5l3 8H2zM24 5l-3 8h9z"/>',
  cash: '<path d="M2 8h28v16H2z"/><circle class="b" cx="16" cy="16" r="4.800"/><path class="b" d="M5 11h3v2H5zM24 19h3v2h-3z"/>',
  gold: '<path d="M9 9h14l6 14H3z"/><path class="b" d="M11 11h10l1.300 3H9.700z"/>',
  box: '<path d="M3 4h26v24H3z"/><path class="sb" d="M3 12h26M3 20h26M16 4v24" stroke-width="1.800"/><circle class="b" cx="9.500" cy="8" r="1.500"/><circle class="b" cx="22.500" cy="8" r="1.500"/><circle class="b" cx="9.500" cy="16" r="1.500"/><circle class="b" cx="22.500" cy="16" r="1.500"/><circle class="b" cx="9.500" cy="24" r="1.500"/><circle class="b" cx="22.500" cy="24" r="1.500"/>',
  // —— 通用
  star: '<path d="m16 2.500 4.100 8.500 9.300 1.300-6.700 6.500 1.600 9.200L16 23.600 7.700 28l1.600-9.200-6.700-6.500 9.300-1.300z"/>',
  lock: '<path class="s" d="M10 14V10a6 6 0 0 1 12 0v4" stroke-width="3.500"/><rect x="6" y="14" width="20" height="15" rx="3"/><path class="b" d="M16 18a2 2 0 0 1 1 3.700V25h-2v-3.300a2 2 0 0 1 1-3.700z"/>',
  gear: '<path d="M13.500 2h5l.8 4 2.600 1.100L25.300 5l3.500 3.500-2.200 3.400 1.100 2.600 4 .8v5l-4 .8-1.100 2.600 2.200 3.400-3.500 3.500-3.400-2.200-2.600 1.100-.8 4h-5l-.8-4-2.600-1.100-3.400 2.200-3.500-3.500 2.200-3.400-1.100-2.600-4-.8v-5l4-.8 1.100-2.600L3.200 8.500 6.700 5l3.400 2.100L12.700 6z" transform="translate(0 -1.300)"/><circle class="b" cx="16" cy="16" r="5"/>',
  full: '<path class="s" d="M4.500 12V4.500H12M20 4.500h7.500V12M27.500 20v7.500H20M12 27.500H4.500V20" stroke-width="4.200"/>',
  share: '<path class="s" d="M11 13H7v15.500h18V13h-4M16 20.500V4M10.500 9.500 16 4l5.500 5.500" stroke-width="2.800"/>',
  unfull: '<path class="s" d="M12 4.500V12H4.500M27.500 12H20V4.500M20 27.500V20h7.500M4.500 20H12v7.500" stroke-width="4.200"/>',
  close: '<path class="s" d="m7 7 18 18M25 7 7 25" stroke-width="5"/>',
  plus: '<path class="s" d="M16 6v20M6 16h20" stroke-width="5"/>',
  minus: '<path class="s" d="M6 16h20" stroke-width="5"/>',
  check: '<path class="s" d="m5 17 7.500 7.500L27 8" stroke-width="5"/>',
  clock: '<circle cx="16" cy="17" r="12.500"/><circle class="b" cx="16" cy="17" r="8.500"/><path class="s" d="M16 11.500V17l4 2.500M12.500 2.500h7" stroke-width="2.800"/>',
  siren: '<path d="M8 23v-8a8 8 0 0 1 16 0v8z"/><path class="b" d="M13 20v-5a3 3 0 0 1 3-3v8z"/><path d="M5 24h22v5H5z"/><path class="s" d="M16 1.500V4M4 7l2 2M28 7l-2 2M1.500 16H4M28 16h2.500" stroke-width="2.500"/>',
  route: '<circle cx="7" cy="25" r="4"/><path d="M24 2a6 6 0 0 1 6 6c0 4-6 10-6 10s-6-6-6-10a6 6 0 0 1 6-6z"/><circle class="b" cx="24" cy="8" r="2.200"/><path class="s" d="M11 25h8c6 0 5-6 0-6h-4c-5 0-6-6 0-7" stroke-width="2.800" stroke-dasharray="4 3.500"/>',
  up: '<path d="M16 3 29 17h-7v12H10V17H3z"/>',
  arrow: '<path d="M18 5 30 16 18 27v-7H2v-8h16z"/>',
  play: '<path d="M7 3.500v25l22-12.500z"/>',
  pause: '<path d="M6 4h7v24H6zM19 4h7v24h-7z"/>',
  sound: '<path d="M3 11h6l8-7v24l-8-7H3z"/><path class="s" d="M21.500 11c2.500 3 2.500 7 0 10M25.500 7c4.500 5 4.500 13 0 18" stroke-width="2.800"/>',
  music: '<path d="M11 6 27 3v18.500a4.500 4.500 0 1 1-3-4.200V9.500L14 11.300v13.200a4.500 4.500 0 1 1-3-4.200z"/>',
  heart: '<path d="M16 29C6 21 2 16 2 11c0-7 9-9 14-2 5-7 14-5 14 2 0 5-4 10-14 18z"/>',
  target: '<circle class="s" cx="16" cy="16" r="11" stroke-width="3.500"/><circle cx="16" cy="16" r="4.500"/><path class="s" d="M16 1v6M16 25v6M1 16h6M25 16h6" stroke-width="3"/>',
  intel: '<path d="M4 6h10l3 4h11v18H4z"/><path class="b" d="M8 14h16v3H8zM8 20h10v3H8z"/>',
  medal: '<path class="b" d="M8 2h6l4 11h-6zM24 2h-6l-4 11h6z"/><circle cx="16" cy="20" r="9.500"/><circle class="b" cx="16" cy="20" r="5"/>',
  chart: '<path d="M4 18h6v10H4zM13 11h6v17h-6zM22 4h6v24h-6z"/>',
  moon: '<path d="M20 3a13.500 13.500 0 1 0 9 19C18 24 13 14 20 3z"/><path class="b" d="m25 5 1 2.500 2.500 1L26 9.500 25 12l-1-2.500-2.500-1L24 7.500z"/>',
  move: '<path d="m16 1 5 6h-3v6h6v-3l6 6-6 6v-3h-6v6h3l-5 6-5-6h3v-6H8v3l-6-6 6-6v3h6V7h-3z"/>',
};
// 同义映射
const ALIAS = { coin: 'toss', painting: 'fragile', pallet: 'push', jewel: 'diamond', trophy: 'tab_trophy', cam: 'apprais' };

const PLAIN = new Set(['full', 'unfull', 'close', 'plus', 'minus', 'check', 'arrow', 'play', 'pause', 'up', 'route', 'escape', 'chart', 'move', 'drift']); // 纯符号不要明暗面
// 全页共用的一个裁剪框（右半边，略斜）。放在 0 尺寸的 svg 里，不能 display:none，否则部分浏览器会失效
if (typeof document !== 'undefined' && document.body) document.body.append(h('div', { style: { position: 'absolute', width: '0', height: '0', overflow: 'hidden' }, 'aria-hidden': 'true', html: '<svg width="0" height="0"><clipPath id="ic-half"><path d="M17.500-4H40v40H14.500z"/></clipPath></svg>' }));

/** 图标节点。name 见上表；找不到时退回星形 */
export function icon(name, cls = '') {
  const key = I[name] ? name : ALIAS[name] || 'star';
  return h('span.ic' + (cls ? '.' + cls.split(' ').join('.') : ''), { 'aria-hidden': 'true', html: `<svg viewBox="0 0 32 32">${I[key]}${PLAIN.has(key) ? '' : `<g class="sh" clip-path="url(#ic-half)">${I[key]}</g>`}</svg>` });
}
export const iconNames = () => Object.keys(I);
