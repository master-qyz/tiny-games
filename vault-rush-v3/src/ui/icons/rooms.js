// 探图的图标：备用钥匙、踢门；盖板上画的几样记号（耳朵、激光、保安、打呼噜、空房、脚印、放大镜）。画法规矩见 ui/icons.js 开头
export const ICONS = {
  rm_key: '<circle cx="9.500" cy="16" r="7.500"/><circle class="b" cx="9.500" cy="16" r="3.200"/><path d="M15 13.500h15v5h-2.500V23H24v-4.500h-2.500V22H18v-3.500h-3z"/>',
  rm_kick: '<path d="M17 2h12v28H17z"/><path class="b" d="M19.500 5h7v9h-7zM19.500 17h7v10h-7z"/><path d="M1 13.500l3.500-3L10 15l5-1.500 1.500 4.500-7.500 3-3.500-2.500L4 23l-3-1.500z"/><path class="s" d="M12 7l2 3M12 27l2-3" stroke-width="2.200"/>',
  rm_ear: '<path d="M17 2c6.500 0 10.500 4.500 10.500 10.500 0 5.500-4 7-5.500 10.500-1.200 2.800-2 7-6.500 7-3.500 0-5.500-2.500-5.500-6V12.500C10 6.500 11.500 2 17 2z"/><path class="sb" d="M14.500 13c0-5.500 8-5 8-.5 0 3.500-4.500 3.800-4.500 8.500" stroke-width="2.600"/><path class="s" d="M4 8v15" stroke-width="2.600"/>',
  rm_laser: '<path d="M2 4h6v24H2zM24 4h6v24h-6z"/><path class="s" d="M8 9h16M8 16h16M8 23h16" stroke-width="2.400"/><path class="b" d="M3.800 7.500h2.400v3H3.800zM3.800 14.500h2.400v3H3.800zM3.800 21.500h2.400v3H3.800zM25.800 7.500h2.400v3h-2.400zM25.800 14.500h2.400v3h-2.400zM25.800 21.500h2.400v3h-2.400z"/>',
  rm_guard: '<path d="M16 2c6 0 11 2.500 11 6l-2 3H7L5 8c0-3.500 5-6 11-6z"/><circle cx="16" cy="16.500" r="7.500"/><path d="M4 31c0-5 5-7.500 12-7.500S28 26 28 31z"/><path class="b" d="M8 12h16l-1.500 2.500h-13zM16 4.500l1.300 2.200h-2.600zM11.500 17.500h3v1.600h-3zM17.500 17.500h3v1.600h-3z"/>',
  rm_zzz: '<path d="M3 13h12v3l-7 8.500h7V28H2.500v-3l7-8.500H3zM18 4h11.500v3L23 14h6.500v3.500H17.500v-3L24 7.500h-6z"/>',
  rm_empty: '<path class="s" d="M6 8h20v18H6z" stroke-width="2.800" stroke-dasharray="4 4"/><path class="s" d="M11.500 12.500l9 9M20.500 12.500l-9 9" stroke-width="2.800"/>',
  rm_foot: '<path d="M11 1c4 0 6 3 6 7.500S14.500 17 11 17 5 13 5 8.500 7 1 11 1zM11 19c3 0 5 1.500 5 5s-2 6-5 6-5-2.500-5-6 2-5 5-5z"/>',
  rm_loupe: '<circle cx="13" cy="13" r="11"/><circle class="b" cx="13" cy="13" r="7.200"/><path d="M21 18l9 9-3.500 3.500-9-9z"/><path class="s" d="M9 13a4 4 0 0 1 4-4" stroke-width="2"/>',
};
/** 平面剪影，不画明暗面 */
export const PLAIN = ['rm_foot', 'rm_empty', 'rm_zzz'];
