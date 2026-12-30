// 口袋这一块的图标：23 件道具、5 个伙计（用自己的 id）、八派圆章 sch_*、突发 ev_*、委托 jb_*、平常夜 ls_plain、今晚有老物件 rl_any、改名 kp_pen、房间牌上的货 crown art safe gem cat atm relic。画法和约定见 base.js 头上
const wheel = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}"/><circle class="b" cx="${x}" cy="${y}" r="${(r * .4).toFixed(1)}"/>`;
/** 一张脸：耳朵画在前面，眼睛、鼻子一样 */
const face = (ears, extra = '', eyes = '<circle class="b" cx="12" cy="17" r="2"/><circle class="b" cx="20" cy="17" r="2"/>') => `${ears}<ellipse cx="16" cy="19" rx="11" ry="10"/>${extra}${eyes}<path class="b" d="M14 21.500h4l-2 2.500z"/>`;
/** 蒙着布的一件东西：今晚有老物件 */
const BUNDLE = '<path d="M6 12c0-3 3-4 5-4 0-5 10-5 10 0 2 0 5 1 5 4l3 17H3z"/><path class="s" d="M10 8c-3-3-1-6 2-5M22 8c3-3 1-6-2-5" stroke-width="2.200"/><path class="b" d="M12.500 15.500c0-5 8-5 8 0 0 3-3.200 3-3.200 5.500h-2.800c0-4 2.800-3.700 2.800-5.700 0-1.500-2-1.500-2 .2zM14.300 22.500h3.200v3.200h-3.200z"/>';
export const ICONS = {
  // —— 重
  jack: '<path class="s" d="M4 4h5l3 17"/><path d="M11 19h18v5H11z"/><path class="b" d="M16 7h11v10H16z"/><path class="s" d="M16 7h11v10H16z" stroke-width="2.400"/><path class="s" d="M21.500 9.500v5" stroke-width="2"/>' + wheel(13, 26.5) + wheel(26, 26.5),
  trailer: '<path class="s" d="M1.500 21H8" stroke-width="3.500"/><path d="M7 9h23v14H7z"/><path class="sb" d="M12 12.500v7M18.500 12.500v7M25 12.500v7" stroke-width="2"/><path d="M5 5h13v3H5z"/>' + wheel(14, 25.5, 4) + wheel(23.5, 25.5, 4),
  twin: '<path d="M3 3h26v5H3z"/><circle cx="9.500" cy="10" r="6"/><circle cx="22.500" cy="10" r="6"/><circle class="b" cx="9.500" cy="10" r="2.300"/><circle class="b" cx="22.500" cy="10" r="2.300"/><path class="s" d="M9.500 16v6a3.500 3.500 0 1 1-3.500 3.500M22.500 16v6a3.500 3.500 0 1 0 3.500 3.500" stroke-width="2.800"/>',
  // —— 无色
  vacuum: '<path class="s" d="M12 10C12 2 27 1 27 10v13" stroke-width="3.400"/><path d="M22 22h9l1 7h-9z"/><rect x="2" y="9" width="17" height="17" rx="7"/><circle class="b" cx="10.500" cy="16" r="4"/><path class="sb" d="M5.500 22.500h10" stroke-width="2"/>' + wheel(6, 27, 2.6) + wheel(15, 27, 2.6),
  // —— 飞
  wok: '<path d="M5 9h22c0 8-4 11-11 11S5 17 5 9Z"/><ellipse class="b" cx="16" cy="8" rx="11" ry="4"/><path class="s" d="M5 9C0 6 0 15 6 14M27 9c5-3 5 6-1 5M12 21l9-1-10 4 10-1-9 4M7 29h18" stroke-width="2.4"/>',
  mitts: '<path d="M9 3h9a6 6 0 0 1 6 6v3c3-3 7-1.500 6 1.500-.8 3-4 6.500-6 7.500H8L6 9a5 5 0 0 1 3-6z"/><path class="b" d="M8 21.500h16V29H8z"/><path class="s" d="M8 21.500h16V29H8z" stroke-width="2"/><path class="sb" d="M10.500 7.500l8 8M18.500 7.500l-8 8" stroke-width="2"/>',
  score: '<path d="M2 5h28v18H2z"/><path class="b" d="M5 8h10v12H5zM17 8h10v12H17z"/><path class="s" d="M8 11h4v3.200H8.500M12 14.200V17H8M20 11h4v6h-4z" stroke-width="2"/><path d="M7 23h3v6H7zM22 23h3v6h-3z"/>',
  tramp: '<path class="s" d="M4 18l-1 10M28 18l1 10M11 20l-1.500 8M21 20l1.500 8" stroke-width="2.600"/><ellipse cx="16" cy="17" rx="15" ry="5"/><ellipse class="b" cx="16" cy="16.500" rx="10" ry="2.600"/><circle cx="16" cy="6.500" r="4"/><path class="s" d="M9 9.500 7 6.500M23 9.500l2-3" stroke-width="2.200"/>',
  // —— 高
  tray: '<path d="M10 2h12v5H10zM8 8h16v5H8zM10 14h12v5H10z"/><path class="sb" d="M12.500 4.500h7M11 10.500h10M12.500 16.500h7" stroke-width="1.600"/><path d="M2 21h28v4H2zM5 25h4v5H5zM23 25h4v5h-4z"/>',
  strap: '<rect x="4" y="7" width="24" height="21" rx="2.500"/><path class="sb" d="M4 9l24 17M28 9 4 26" stroke-width="3"/><circle class="b" cx="16" cy="17.500" r="4"/><circle cx="16" cy="17.500" r="2"/><path class="s" d="M9 7c0-6 14-6 14 0" stroke-width="2.600"/>',
  skates: '<path d="M8 3h10v8l8 3.500c2.500 1 3 3 3 5.500H8z"/><path class="b" d="M10 7h6v2.500h-6z"/><path d="M6 21h24v3H6z"/>' + wheel(9.500, 27, 3) + wheel(17.500, 27, 3) + wheel(25.500, 27, 3),
  // —— 响
  hammer: '<path d="m12.500 13 4-4 13 14.500-4.500 4.500z"/><path class="b" d="m15 14.500 2.500-2.500 3 3.300-2.500 2.500z"/><path d="M2 11 13 1.500l7 7L9 18.500z"/><path class="sb" d="m5.500 11 5.500 5.500" stroke-width="2"/>',
  horn: '<path d="M3 12h6L24 4v23L9 19H3z"/><path class="b" d="M9 12h3v7H9z"/><path d="M8 19h5l2 9h-5z"/><path class="s" d="M27.500 11c1.800 2.500 1.800 6.500 0 9" stroke-width="2.800"/>',
  dyna: '<path d="M4 11h6v18H4zM12 9h6v20h-6zM20 11h6v18h-6z"/><path class="b" d="M3 16h24v6H3z"/><circle cx="15" cy="19" r="4.500"/><path class="sb" d="M15 16.500V19l2 1.300" stroke-width="1.600"/><path class="s" d="M15 9c0-5 5-6 8-4" stroke-width="2"/><path d="m27 1 .9 2.300 2.400.8-2.400.9L27 7.300 26.100 5l-2.400-.9 2.400-.8z"/>',
  // —— 险
  cape: '<path class="s" d="M3 4h26" stroke-width="3.600"/><path d="M6 6h20c-1 6 2 10 4 14-3-1-4 2-6 6-2-3-4-3-6 1-1.500-4-4-4-6-1-1-4-3-5-6-4 1-5 2-9 0-16z"/><path class="sb" d="M12 9c1 5 0 9-1 13M20 9c-.5 5 0 9 2 12" stroke-width="2"/>',
  ticker: '<path class="s" d="M16 9V6M12.500 3.500h7" stroke-width="3"/><path class="s" d="M20 5c5-3 9-1 10 3" stroke-width="2"/><circle cx="16" cy="19" r="11"/><circle class="b" cx="16" cy="19" r="7.600"/><path class="s" d="M16 14v5l3.500 2.500" stroke-width="2.400"/>',
  hoodie: '<path d="M10 4c3-3 9-3 12 0l3 3 6 8-4.500 4L24 16v13H8V16l-2.500 3L1 15l6-8z"/><path class="b" d="M11.500 7.500c2-3 7-3 9 0-.5 4-2.500 6-4.500 6s-4-2-4.500-6z"/><path class="sb" d="M14 14v5M18 14v5" stroke-width="1.800"/><path class="b" d="M11 21.500h10l1 5H10z"/>',
  // —— 静
  paws: '<ellipse cx="16" cy="21.500" rx="8.500" ry="7.500"/><ellipse cx="5.500" cy="14" rx="3.300" ry="4.300"/><ellipse cx="12" cy="7" rx="3.400" ry="4.600"/><ellipse cx="20" cy="7" rx="3.400" ry="4.600"/><ellipse cx="26.500" cy="14" rx="3.300" ry="4.300"/><path class="b" d="M16 17c2 2.200 4.500 2.700 4.500 5.300S18 26 16 25s-4.500-.4-4.500-2.700S14 19.200 16 17z"/>',
  steth: '<path class="s" d="M7 3v7a6 6 0 0 0 12 0V3M13 16v5a6 6 0 0 0 12 0v-3" stroke-width="3.200"/><path d="M4.500 1.500h5v4h-5zM16.500 1.500h5v4h-5z"/><circle cx="25" cy="14.500" r="5"/><circle class="b" cx="25" cy="14.500" r="2.200"/>',
  uniform: '<path d="M4 7l8-4 4 5 4-5 8 4v22H4z"/><path class="b" d="m12 4 4 5 4-5 1.500 3L18 29h-4L10.500 7z"/><path d="m16 12-4.500-3v6zM16 12l4.500-3v6z"/><circle cx="16" cy="19" r="1.300"/><circle cx="16" cy="24" r="1.300"/>',
  // —— 精
  roadster: '<path d="M1 18c1-3 4-4 8-4.500L14 9h2l-1.500 4.500H22c5 .4 8.500 2 9 6V24H1z"/><path class="b" d="M3 18.500h4v2H3zM12 15.500h7v2.500h-7z"/><path class="s" d="m14.500 13 2.500-6" stroke-width="2"/>' + wheel(8, 24, 4.2) + wheel(24, 24, 4.2),
  loupe: '<path class="s" d="m20 20 8.500 8.500" stroke-width="5"/><circle cx="13" cy="13" r="11"/><circle class="b" cx="13" cy="13" r="7.600"/><path d="M9.500 9.500h7l2.500 3-6 6.500-6-6.500z"/><path class="sb" d="M7.500 12.500h11M11 12.500l2 5 2-5" stroke-width="1.200"/>',
  // —— 人
  whistle: '<path d="M2 11h17a9 9 0 1 1-9.500 9.500V17H2z"/><circle class="b" cx="19" cy="20" r="4.200"/><circle cx="19" cy="20" r="1.700"/><path class="b" d="M4.500 13h5v2h-5z"/><path class="s" d="M15 6.500V2.500M20.500 6.500l2-4M25.500 9l3.500-3" stroke-width="2.400"/>',
  // —— 伙计
  rabbit: face('<path d="M8 14C5 7 6 1 8.500 1S13 6 13.500 11zM24 14c3-7 2-13-.5-13S19 6 18.500 11z"/><path class="b" d="M8.700 4c1 1 2 4 2 6.500L9 11C8 8 7.900 5.500 8.700 4zM23.300 4c-1 1-2 4-2 6.500l1.700.5c1-3 1.100-5.500.3-7z"/>', '<path class="b" d="M14.200 25h3.600v3h-3.600z"/>'),
  bear: face('<circle cx="7" cy="10" r="5"/><circle cx="25" cy="10" r="5"/><circle class="b" cx="7" cy="10" r="2"/><circle class="b" cx="25" cy="10" r="2"/>', '<ellipse class="b" cx="16" cy="23.500" rx="5.500" ry="4"/>', '<circle class="b" cx="11.500" cy="16.500" r="1.900"/><circle class="b" cx="20.500" cy="16.500" r="1.900"/><path d="M13.700 21.500h4.600L16 24.300z"/>'),
  raccoon: face('<path d="M4 4l9 6-8 7zM28 4l-9 6 8 7z"/>', '<path class="b" d="M5.500 17c2-4 7-4 10.500-1 3.500-3 8.500-3 10.500 1-1 4-7 5-10.500 2-3.500 3-9.500 2-10.500-2z"/>', '<circle cx="11.500" cy="17" r="2.300"/><circle cx="20.500" cy="17" r="2.300"/>'),
  hacker: face('<path d="M5 14C5 6 10 3 16 3s11 3 11 11l-4-2H9z"/><path d="M2 14h4v9H2zM26 14h4v9h-4z"/><path class="s" d="M4 15C4 5 28 5 28 15" stroke-width="2.400"/>', '', '<path class="b" d="M7.500 14h7.500v5.500H7.500zM17 14h7.500v5.500H17z"/><path class="s" d="M15 16h2" stroke-width="1.800"/><path class="s" d="m9.500 17.800 3-2M19 17.800l3-2" stroke-width="1.500"/>'),
  driver: face('<path d="M4 15C4 7 9 3 16 3s12 4 12 12H4z"/><path d="M4 13h26v3.500H4z"/><path class="b" d="M13 5.500h6v5h-6z"/>', '', '<path class="b" d="M7 17.500h8v3.500l-3 1.500-4-1zM17 17.500h8l-1 4-4 1-3-1.500z"/>'),
  // —— 八派圆章
  sch_fly: '<path class="s" d="M4 12c4-8 13-10 19-4" stroke-width="2.400" stroke-dasharray="2 4.500"/><circle cx="25" cy="10" r="4"/><path d="M4 17h24v4H4z"/><path class="s" d="m7 21 3 8h12l3-8M12.500 21l2 8M19.500 21l-2 8M8.500 25h15" stroke-width="1.900"/>',
  sch_high: '<path d="M11 2h10v5H11zM9 8h14v5H9zM11 14h10v5H11zM7 20h18v5H7z"/><path class="sb" d="M13.500 4.500h5M12 10.500h8M13.500 16.500h5M10 22.500h12" stroke-width="1.500"/><path d="M3 26.500h26V30H3z"/>',
  sch_loud: '<path d="m16 1 3.500 7L27 4.500 24.500 12l6.500 3-6 4 3.500 7-7.500-1.500L18 31l-4.500-6.500L6 28l1.500-7.500L1 17l6.500-3L4 6.500l8 2z"/><path class="b" d="M14 9.500h4.500l-1 7h-2.500zM14.200 18.500h4v3.800h-4z"/>',
  sch_risk: '<path d="M7 11C2 10 1 5 2.500 1.500 5 6 9 6.500 12 7.500h8c3-1 7-1.500 9.500-6C31 5 30 10 25 11l-2 9-4 9h-6l-4-9z"/><circle class="b" cx="12" cy="14.500" r="1.700"/><circle class="b" cx="20" cy="14.500" r="1.700"/><path class="sb" d="M13 25.500c0-3 6-3 6 0" stroke-width="2"/>',
  sch_hush: '<path d="M4 2l8 6h8l8-6v15c0 8-5 13-12 13S4 25 4 17z"/><path class="sb" d="M8 16c1.500 2 4 2 5.500 0M18.500 16c1.500 2 4 2 5.500 0" stroke-width="2.200"/><path class="b" d="M14.500 20.500h3L16 22.500z"/><path class="sb" d="M16 23v3" stroke-width="2.200"/>',
  sch_fine: '<path d="M8 3h16l7 9-15 18L1 12z"/><path class="sb" d="M2.500 12h27M8.500 3.500 11 12l5 17 5-17 2.500-8.500M11 12l5-8.500 5 8.500" stroke-width="1.700"/>',
  sch_heavy: '<path d="M11 6a5 5 0 1 1 10 0c0 1.200-.4 2.200-1 3h4.500L30 29H2L7.500 9H12c-.6-.8-1-1.800-1-3z"/><circle class="b" cx="16" cy="6" r="2"/><path class="b" d="M10 14h3v4h6v-4h3v11h-3v-4h-6v4h-3z"/>',
  sch_crew: '<path d="M7 8h18v2H7z"/><path d="M9 8a7 7 0 0 1 14 0z"/><circle cx="16" cy="12.500" r="5"/><path d="M6 30c0-7 4-11 10-11s10 4 10 11z"/><circle cx="4.500" cy="17" r="3.500"/><circle cx="27.500" cy="17" r="3.500"/><path class="sb" d="M12 23h8M16 19.500V28" stroke-width="2"/>',
  // —— 突发
  ev_rain: '<path d="M8 18a6 6 0 0 1 0-12 8 8 0 0 1 15-1 6.500 6.500 0 0 1 1 13z"/><path class="s" d="m9 21-2 6M16 21l-2 6M23 21l-2 6" stroke-width="2.800"/>',
  ev_market: '<path d="M3 4h26l1.500 9h-29z"/><path class="b" d="M9 4h4.500v9H8zM18.500 4H23l1 9h-5.500z"/><path class="s" d="M5 13v16M27 13v16" stroke-width="2.600"/><path d="M5 20h22v5H5z"/><circle class="b" cx="16" cy="17" r="2.500"/>',
  ev_roadwork: '<path d="M13.500 2h5l6 23h-17z"/><path class="b" d="m12 9 8 .1 1.200 4.900H10.800zM9.500 18.500h13l1 3.500h-15z"/><path d="M3 25h26v4.500H3z"/>',
  ev_blackout: '<path d="M16 2a9.500 9.500 0 0 0-5.500 17.200V22h11v-2.800A9.500 9.500 0 0 0 16 2z"/><path d="M11.500 23.500h9V26h-9zM13 27h6v2.500h-6z"/><path class="sb" d="M4 5l24 22" stroke-width="5.500"/><path class="s" d="M3 4l26 24" stroke-width="2.800"/>',
  ev_sprinkler: '<path d="M2 2h28v4H2zM13.500 6h5v4h-5zM9 10h14v3.500H9z"/><path class="s" d="M10 17 5 27M16 17v11M22 17l5 10M13 18l-2 6M19 18l2 6" stroke-width="2.500" stroke-dasharray="3 3.600"/>',
  ev_armored: '<path d="M2 7h18v17H2z"/><path d="M21 11h5l5 6v7H21z"/><path class="b" d="M23 13h2.500l3 4H23z"/><path class="b" d="M11 10c1.500 1 3 1.400 4.500 1.500 0 4-1.500 7-4.500 9-3-2-4.500-5-4.500-9 1.500-.1 3-.5 4.500-1.500z"/>' + wheel(8, 25, 3.600) + wheel(25, 25, 3.600),
  // —— 委托
  jb_forty: '<path d="M13 1h6v4h-6zM25 5l3 3-2.500 2.500-3-3z"/><circle cx="16" cy="18" r="12"/><circle class="b" cx="16" cy="18" r="8.500"/><path d="M16 18V9.500A8.500 8.500 0 0 1 24.500 18z"/><path class="s" d="M16 18l5-5" stroke-width="2.200"/>',
  jb_encore: '<path d="M16 2a2.500 2.500 0 0 1 2.500 2.500c4 1 6 4 6 9V20l3 3.500H4.500l3-3.500v-6.500c0-5 2-8 6-9A2.500 2.500 0 0 1 16 2zM12.500 25h7a3.500 3.500 0 0 1-7 0z"/><path class="b" d="M14.500 9h3v4h4v3h-4v4h-3v-4h-4v-3h4z"/>',
  jb_silent: '<path d="M16 2c6 0 9.500 4 9.500 9.500 0 5-3.500 6.500-5 9.500-1.300 2.700-1 8-5.500 8-3.500 0-5-2.500-5-5.500V11.500C10 6 11 2 16 2z"/><path class="sb" d="M14 12.500c0-5 7.500-4.500 7.500-.5 0 3.500-4 3.500-4 8" stroke-width="2.600"/><path class="s" d="M3 8v14" stroke-width="3"/>',
  jb_twotrips: '<path class="s" d="M5 12c0-8 16-10 21-2M27 20c0 8-16 10-21 2" stroke-width="3.400"/><path d="M29.500 4v9h-9zM2.500 28v-9h9z"/><path class="s" d="M13.500 12.500c.5-2.500 5.500-2.300 5.500.7 0 2.500-5.500 3.800-5.500 6.800H19" stroke-width="2.800"/>',
  jb_twelve: '<path d="M2 9 16 2l14 7v15l-14 7-14-7z"/><path class="sb" d="M3 9.500 16 16l13-6.500M16 16v14" stroke-width="2"/><path class="b" d="M6 15.500l2.500 1.200v7L6 22.500zM20 19.700l5.500-2.700v2.500l-5.500 2.700zM20 24l5.500-2.700v2.500L20 26.500z"/>',
  // —— 别的
  ls_plain: '<path d="M21 3a13 13 0 1 0 8 19A11 11 0 0 1 21 3z"/><path class="b" d="m25 6 1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z"/><path d="m27 13.500.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z"/>',
  rl_any: BUNDLE,
  // —— 房间牌：盖板上、黑客翻开的那两张上画的货（data/rooms.js 的 ICON 点名的；钞票、金条、钱袋、保管箱、钞票垛在 base.js）
  crown: '<path d="M3 9l7 6 6-11 6 11 7-6-3 14H6zM6 25h20v4H6z"/><circle cx="3.500" cy="8" r="2"/><circle cx="28.500" cy="8" r="2"/><circle class="b" cx="16" cy="18.500" r="2.200"/><circle class="b" cx="10" cy="19.500" r="1.400"/><circle class="b" cx="22" cy="19.500" r="1.400"/>',
  art: '<path class="s" d="M10 8l6-5 6 5" stroke-width="2.200"/><path d="M3 8h26v21H3z"/><path class="b" d="M7 12h18v13H7z"/><circle cx="20.500" cy="15.500" r="1.900"/><path d="M7 25l6-8 4 5 3-3 5 6z"/>',
  safe: '<path d="M3 3h26v23H3zM5 26h5v3H5zM22 26h5v3h-5z"/><path class="b" d="M6.500 6.500h19v16h-19z"/><path d="M8.500 8.500h15v12h-15z"/><circle class="b" cx="17.500" cy="14.500" r="4"/><path class="s" d="M17.500 11.800v5.400M14.800 14.500h5.400" stroke-width="1.800"/><path class="b" d="M10 11h1.800v7H10z"/>',
  gem: '<path d="M4 9h24v20H4z"/><path class="b" d="M7 12h18v14H7z"/><path d="M11.500 15h9l3 3.600L16 25l-7.500-6.400z"/><path class="s" d="M4 6.500h24" stroke-width="2.400"/><path class="b" d="M13.800 18.400h4.400L16 22.500z"/>',
  cat: '<path d="M10 3l3.200 3h5.600L22 3l1 7c0 2.800-1.800 4.600-4 5.300 3.600 1.500 5 4.700 5 8.700H8c0-4 1.400-7.200 5-8.700-2.200-.7-4-2.500-4-5.300zM5 25h22v4H5z"/><path class="b" d="M12 9.200h2.600v1.800H12zM17.400 9.200H20v1.800h-2.600zM14.800 17.500h2.400V22h-2.400z"/>',
  atm: '<path d="M5 2h22v28H5z"/><path class="b" d="M8.500 5.500h15v8h-15zM8.500 16h15v2.600h-15z"/><path d="M11 16.800h10V23H11z"/><circle class="b" cx="16" cy="21" r="1.300"/><path class="b" d="M9 25h3v2H9zM14.500 25h3v2h-3zM20 25h3v2h-3z"/><path class="s" d="M11.500 9.500h9" stroke-width="2"/>',
  relic: BUNDLE,
  kp_pen: '<path d="M4 28l2-8L21 5l6 6-15 15z"/><path d="m22.500 3.500 1.500-1.500 6 6-1.500 1.500z"/><path class="sb" d="m8 21 3.500 3.500" stroke-width="1.800"/>',
};
