// 街上外壳的图标：七个页签、技能、收起箭头。除了 tab_kit、heat、fold、pin_lamp 都是第二版那一套，原样搬过来。画法规矩见 ui/icons.js 开头
export const ICONS = {
  tab_job: '<path d="M3 12 16 4l13 8v3H3z"/><path d="M6 17h4.500v8H6zM13.700 17h4.600v8h-4.600zM21.500 17H26v8h-4.500zM3 26h26v3.500H3z"/><circle class="b" cx="16" cy="10.500" r="2.200"/>',
  tab_gear: '<path class="s" d="M11 9V7.500a5 5 0 0 1 10 0V9" stroke-width="3.200"/><rect x="5" y="8.500" width="22" height="21" rx="6.500"/><path d="M2.500 17h3v9h-1a2 2 0 0 1-2-2zM26.500 17h3v7a2 2 0 0 1-2 2h-1z"/><rect class="b" x="9" y="18" width="14" height="7.500" rx="2.200"/><path class="sb" d="M11 13.500h10" stroke-width="2.200"/>',
  tab_skill: '<path d="m16 2 4.200 8.600 9.400 1.400-6.800 6.600 1.600 9.400-8.400-4.400L7.600 28l1.600-9.400L2.400 12l9.400-1.400z"/><path class="b" d="m16 9.500 1.900 4 4.300.6-3.100 3 .7 4.300-3.800-2z"/>',
  tab_street: '<path d="M5.500 3.500h21L30 12H2z"/><path class="b" d="M10 3.500h4L13 12H7zM18 3.500h4l3 8.500h-6z"/><path d="M2 12h28c0 5-6.500 5-7 1.500-.5 3.500-6.500 3.500-7 0-.5 3.500-6.500 3.500-7 0C8.500 17 2 17 2 12zM4 18h24v11H4z"/><path class="b" d="M7.500 19.500H15V29H7.500zM18 20h7v5.500h-7z"/>',
  tires: '<circle cx="16" cy="16" r="13.500"/><circle class="b" cx="16" cy="16" r="7"/><circle cx="16" cy="16" r="2.500"/><path class="sb" d="m16 2.500V6M16 26v3.500M2.500 16H6M26 16h3.500M6.500 6.500 9 9M23 23l2.500 2.500M6.500 25.500 9 23M23 9l2.500-2.500" stroke-width="2"/>',
  combo: '<path d="M4 6h11l-4 7h5L6 28l2-10H3z"/><path class="b" d="M17 6h11l-4 7h5L19 28l2-10h-5z"/>',
  calm: '<path d="M16 28C8 28 4 24 4 19c4-1 7 0 9 2-2-4-2-8 3-14 5 6 5 10 3 14 2-2 5-3 9-2 0 5-4 9-12 9z"/><path class="b" d="M16 26c-3-4-3-9 0-14 3 5 3 10 0 14z"/>',
  stall: '<path d="M7 3c3 0 4 3 4.500 6 0 2-2.500 2.500-2.500 4 2 5 5 8 10 10 1.500 0 2-2.500 4-2.500 3 .5 6 1.500 6 4.500 0 3-3 5-6 5C12 30 2 20 2 9c0-3 2-6 5-6z"/><path class="sb" d="M16 4c7 0 12 5 12 12M16 9.500c4 0 6.500 2.500 6.500 6.500" stroke-width="2.800"/>',
  luck: '<path d="M16 15c-7 1-11-2-10.500-6S12 4 16 9c4-5 10-4 10.500 0S23 16 16 15z"/><path class="b" d="M15.500 16.500c1 7-2 11-6 10.500S5 20.500 10 17c1.500-1 3.500-1.200 5.500-.5z"/><path d="M16.500 16.500c-1 7 2 11 6 10.500S27 20.500 22 17c-1.500-1-3.500-1.200-5.500-.5z"/><path class="s" d="M16 15c0 6 1 11 4 15" stroke-width="2.200"/>',
  drift: '<path class="s" d="M4 28c2-8 8-6 10-12S22 6 28 4" stroke-width="4"/><path class="sb" d="M12 29c2-7 7-6 9-11s4-6 8-8" stroke-width="3"/>',
  near: '<path d="M4 6c0-2 2-3 4.500-3S13 4 13 6v18c0 2-2 3-4.500 3S4 26 4 24z"/><path class="b" d="M19 9c0-2 2-3 4.500-3S28 7 28 9v18c0 2-2 3-4.500 3S19 29 19 27z"/><path d="M6 9h5v4H6zM21 12h5v4h-5z" class="k"/><path class="s" d="M16 6v3M16 14v3M16 22v3" stroke-width="2"/>',
  outlaw: '<path d="M16 2c-7 0-12 5-12 11 0 4 2 6 4 8v5h16v-5c2-2 4-4 4-8 0-6-5-11-12-11z"/><circle class="b" cx="11" cy="14" r="3.300"/><circle class="b" cx="21" cy="14" r="3.300"/><path class="b" d="m16 17 2 4h-4z"/><path d="M10 27h3v3h-3zM14.500 27h3v3h-3zM19 27h3v3h-3z"/>',
  insure: '<path d="M4 12h24v16H4z"/><path class="s" d="M10 12V9a6 6 0 0 1 12 0v3" stroke-width="3.500"/><circle class="b" cx="16" cy="19" r="2.700"/><path class="b" d="M14.800 20h2.400l.8 5h-4z"/>',
  intel: '<path d="M4 6h10l3 4h11v18H4z"/><path class="b" d="M8 14h16v3H8zM8 20h10v3H8z"/>',
  tab_kit: '<path d="M4 12c0-2 1-3 3-3h18c2 0 3 1 3 3v13c0 2.500-1.500 4-4 4H8c-2.500 0-4-1.500-4-4z"/><path class="s" d="M11 9V6.500A2.500 2.500 0 0 1 13.500 4h5A2.500 2.500 0 0 1 21 6.500V9" stroke-width="2.800"/><path class="b" d="M7.500 17H14v7.500H7.500zM18 17h6.500v7.500H18z"/><path class="sb" d="M4.500 13.500h23" stroke-width="1.800"/>',
  vest: '<path d="M10 4h4c0 3 4 3 4 0h4l7 6-3 6-3-1v14H9V15l-3 1-3-6z"/><path class="sb" d="M16 8v20" stroke-width="2"/><circle class="b" cx="19.500" cy="14" r="1.300"/><circle class="b" cx="19.500" cy="20" r="1.300"/>',
  heat: '<path d="M17 1.500c1 5 8 8 8 16.500 0 7-4 11.500-9.500 11.500S6 25 6 18.500c0-4 2-6.500 4-9 .5 2 1.500 3.500 3 4C12.500 8.500 14 4.500 17 1.500z"/><path class="b" d="M16.500 15c.5 3 4 4.500 4 8 0 2.800-2 4.500-4.700 4.500S11.500 25.500 11.500 23c0-2 1-3 2-4 .3 1 .8 1.500 1.500 1.700-.2-2 .3-4 1.500-5.700z"/>',
  fold: '<path class="s" d="m19 6-9 10 9 10" stroke-width="4.500"/>',
  pin_lamp: '<path d="M14.500 10h3v15h-3zM11 25h10v4H11z"/><path class="b" d="M11.500 2.500h9l2 8h-13z"/><path d="M3 24c0-3 2-4.500 4-4.500S10 21 10 23c2 0 3 1.500 3 3v3H2c0-2 0-4 1-5zM29 24c0-3-2-4.500-4-4.500S22 21 22 23c-2 0-3 1.500-3 3v3h11c0-2 0-4-1-5z"/>',
};
export const PLAIN = ['fold', 'drift'];
