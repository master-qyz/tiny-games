// 界面：HUD、标题、菜单、结算、图鉴。只操作 #ui，全部 DOM 由这里创建。
import {
  ITEMS, WEIGHT, HATS, COLORS, UPGRADES, UPGRADE_IDS, DYNAMITE, QUICK, TIER_NAME, FEVER_MULT, STYLE,
} from '../shared/constants.js';

// ───────────────────────── 图标（48×48 内联 SVG，全是静态字符串） ─────────────────────────
const K = '#1d1a16';
const ICONS = {
  // —— 宝贝 ——
  potato: `<path d="M8 27C6 16 15 8 26 10c11 2 17 11 14 20-3 9-14 13-22 10C12 38 9 34 8 27z" fill="#d79a55"/><path d="M12 31c4 6 13 8 20 4" stroke="#a86c31" fill="none"/><circle cx="19" cy="22" r="2.2" fill="${K}" stroke="none"/><circle cx="29" cy="22" r="2.2" fill="${K}" stroke="none"/><path d="M21 28q3 2.5 6 0" fill="none"/><path d="M33 16l1.500 1M14 17l1 1" stroke="#a86c31"/>`,
  duck: `<path d="M9 28c0 8 7 12 16 12s16-5 16-13c0-3-1-5-3-7-2 3-6 4-9 3" fill="#ffd21f"/><path d="M9 28c3 1 6 0 8-2" fill="none"/><circle cx="21" cy="17" r="10" fill="#ffd21f"/><path d="M12 17l-8 1.500c-1 3 3 5 9 3.500z" fill="#ff8a1f"/><circle cx="20" cy="14.500" r="2.200" fill="${K}" stroke="none"/><path d="M24 31c4 3 9 1 11-3" fill="none"/>`,
  radish: `<path d="M23 14C19 8 13 8 11 4c6-2 10 0 12 4 0-4 3-7 8-7 0 5-3 8-6 13z" fill="#4fc25a"/><path d="M11 22c0-7 6-10 13-10s13 3 13 10c0 9-8 14-13 23-5-9-13-14-13-23z" fill="#fff3f5"/><path d="M11 22c0-7 6-10 13-10s13 3 13 10c-6 4-20 4-26 0z" fill="#ff7f9d"/><circle cx="19" cy="22" r="3.400" fill="#fff"/><circle cx="29" cy="22" r="3.400" fill="#fff"/><circle cx="19" cy="22.500" r="1.200" fill="${K}" stroke="none"/><circle cx="29" cy="22.500" r="1.200" fill="${K}" stroke="none"/><ellipse cx="24" cy="31" rx="3" ry="4" fill="#8c1f35"/>`,
  melon: `<circle cx="24" cy="25" r="18" fill="#49b657"/><path d="M15 10c-5 9-5 21 0 30M24 7c-2 11-2 25 0 36M33 10c5 9 5 21 0 30" stroke="#1f7a38" stroke-width="4" fill="none"/><circle cx="24" cy="25" r="18" fill="none"/><path d="M24 7c0-3 2-4 5-4" fill="none"/>`,
  toilet: `<path d="M8 6h13v18H8z" fill="#fff"/><path d="M6 23h35c1 9-6 14-12 15v5H14v-6C9 34 6 29 6 23z" fill="#fff"/><path d="M18 23c2 5 18 5 21 0" fill="#9ddcff"/><path d="M6 23h35" fill="none"/><path d="M12 11h4" fill="none"/>`,
  slime: `<path d="M5 38C5 20 14 9 24 9s19 11 19 29c0 4-4 3-7 1-3 3-6 3-8 0-3 3-6 3-9 0-3 3-6 2-8 0-3 2-6 2-6-1z" fill="#66e07a"/><path d="M13 21c1-4 4-6 7-7" stroke="#d6ffdc" fill="none"/><circle cx="18" cy="26" r="2.600" fill="${K}" stroke="none"/><circle cx="31" cy="26" r="2.600" fill="${K}" stroke="none"/><path d="M21 31q3.500 3 7 0" fill="none"/>`,
  vase: `<path d="M18 5h12l-2 8c9 4 12 10 11 17-1 6-5 10-8 13H17c-3-3-7-7-8-13-1-7 2-13 11-17z" fill="#fdfdff"/><path d="M10 25c4-3 7 3 10 0s5 3 8 0 6 3 10 0" stroke="#2f62d9" fill="none"/><path d="M12 35h24M18 12h12" stroke="#2f62d9" fill="none"/><circle cx="24" cy="30" r="2" fill="#2f62d9" stroke="none"/><path d="M18 5h12l-2 8c9 4 12 10 11 17-1 6-5 10-8 13H17c-3-3-7-7-8-13-1-7 2-13 11-17z" fill="none"/>`,
  bomb: `<path d="M34 24l10-10v20z" fill="#6c7683"/><path d="M4 24c4-10 14-13 22-12 6 1 11 6 13 12-2 6-7 11-13 12C18 37 8 34 4 24z" fill="#8fa0ad"/><path d="M5 26c4 1 9 1 14-1-1 6-4 9-7 9-4-2-6-5-7-8z" fill="#fff"/><path d="M9 26l2 4 2-4 2 3 2-4" fill="none" stroke-width="2"/><circle cx="16" cy="18.500" r="3" fill="#fff" stroke-width="2.400"/><circle cx="15.500" cy="18.800" r="1.100" fill="${K}" stroke="none"/><path d="M27 13v22" stroke="#e2473a" stroke-width="4"/>`,
  tire: `<circle cx="24" cy="24" r="19" fill="#4a4a52"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.500 3.500M34 34l3.500 3.500M37.500 10.500L34 14M14 34l-3.500 3.500" stroke="#26262b" stroke-width="4"/><circle cx="24" cy="24" r="19" fill="none"/><circle cx="24" cy="24" r="9" fill="#d5d9df"/><circle cx="24" cy="24" r="3" fill="${K}" stroke="none"/>`,
  skull: `<path d="M5 25C5 13 14 7 25 8c11 0 18 7 18 14 0 4-3 6-6 7l-20 2v3l19 1c0 5-4 7-9 7H16C9 41 5 34 5 25z" fill="#f2e6cb"/><path d="M21 31l2 4 3-4 2 4 3-5 2 4 3-5" fill="#fff" stroke-width="2"/><circle cx="17" cy="20" r="4.500" fill="${K}" stroke="none"/><circle cx="18" cy="19" r="1.300" fill="#fff" stroke="none"/><path d="M37 16l2 2" fill="none"/>`,
  diamond: `<path d="M13 8h22l9 11-20 23L4 19z" fill="#5fd6ff"/><path d="M4 19h40M13 8l4 11 7 23 7-23 4-11M24 8l-7 11M24 8l7 11" fill="none" stroke-width="2.200"/><path d="M13 8l4 11H4z" fill="#d3f6ff"/>`,
  ufo: `<path d="M13 24c0-10 5-15 11-15s11 5 11 15z" fill="#bff2ff"/><circle cx="24" cy="18" r="4.500" fill="#7be06c" stroke-width="2.200"/><circle cx="22.500" cy="17.500" r="1" fill="${K}" stroke="none"/><circle cx="26" cy="17.500" r="1" fill="${K}" stroke="none"/><path d="M3 28c2-5 11-7 21-7s19 2 21 7c-2 6-11 8-21 8S5 34 3 28z" fill="#b8a4ff"/><circle cx="12" cy="28.500" r="2" fill="#ffd21f" stroke="none"/><circle cx="24" cy="31" r="2" fill="#ffd21f" stroke="none"/><circle cx="36" cy="28.500" r="2" fill="#ffd21f" stroke="none"/><path d="M15 40l-2 4M24 40v4M33 40l2 4" stroke="#ffd21f"/>`,
  mammoth: `<path d="M6 13l8-7h29v28l-8 8H6z" fill="#a9e7ff"/><path d="M6 13h29v29M35 13l8-7" fill="none"/><path d="M11 36V26c0-6 4-9 9-9s9 3 9 8v11h-5v-5h-7v5z" fill="#a5673f" stroke-width="2.400"/><path d="M26 25c5 0 6 5 3 8" fill="none" stroke="#fff" stroke-width="2.600"/><circle cx="23" cy="23" r="1.500" fill="${K}" stroke="none"/><path d="M10 17l3 3" stroke="#fff"/>`,
  mole: `<path d="M7 42V25C7 14 14 7 24 7s17 7 17 18v17z" fill="#8a6250"/><path d="M14 42c0-7 4-11 10-11s10 4 10 11z" fill="#c79c84"/><path d="M12 19l6 6m0-6l-6 6M30 19l6 6m0-6l-6 6" fill="none"/><ellipse cx="24" cy="28" rx="4.500" ry="3.500" fill="#ff8fa3"/><path d="M22 35h4v4h-4z" fill="#fff" stroke-width="2"/>`,
  gold: `<circle cx="24" cy="24" r="19" fill="#ffc21a"/><circle cx="24" cy="24" r="13.500" fill="none" stroke="#c77f00" stroke-width="2.400"/><path d="M24 14v20M17 19h14M18 25h12v8H18zM18 29h12" fill="none" stroke="#8a5200" stroke-width="2.600"/><path d="M10 17c1-3 3-5 5-6" stroke="#fff6cf"/>`,
  // —— 帽子 ——
  h_none: `<circle cx="24" cy="24" r="15" fill="none" stroke-dasharray="5 6"/><path d="M15 33l18-18"/>`,
  h_helmet: `<path d="M8 32c0-13 6-21 16-21s16 8 16 21z" fill="#ffb800"/><path d="M20 11c0-4 8-4 8 0v15h-8z" fill="#ffd866"/><path d="M4 32h40v5c0 1-1 2-2 2H6c-1 0-2-1-2-2z" fill="#ffb800"/>`,
  h_straw: `<path d="M14 29c0-11 3-17 10-17s10 6 10 17z" fill="#f2cf76"/><path d="M14 25h20v5H14z" fill="#e2473a"/><ellipse cx="24" cy="32" rx="21" ry="6" fill="#f2cf76"/><path d="M14 29c5 3 15 3 20 0" fill="none"/><path d="M8 32l5 2M40 32l-5 2" stroke="#b98a2b"/>`,
  h_chef: `<path d="M13 40V27C5 26 4 14 13 13c2-8 20-8 22 0 9 1 8 13 0 14v13z" fill="#fff"/><path d="M13 33h22M20 27v-5M28 27v-5" fill="none"/>`,
  h_crown: `<path d="M6 38L4 14l11 9 9-15 9 15 11-9-2 24z" fill="#ffcc2e"/><path d="M6 33h36" fill="none"/><circle cx="24" cy="26" r="3" fill="#ff4b4b" stroke-width="2.200"/><circle cx="13" cy="28" r="2" fill="#2fa8ff" stroke="none"/><circle cx="35" cy="28" r="2" fill="#2fa8ff" stroke="none"/>`,
  h_plunger: `<path d="M22 4h5v24h-5z" fill="#d79a55"/><path d="M8 42c0-10 6-16 16.500-16S41 32 41 42z" fill="#e2473a"/><path d="M6 42h37" fill="none"/><path d="M15 34c2-3 4-4 6-4" stroke="#ffb3aa" fill="none"/>`,
  h_cone: `<path d="M20 6h8l9 32H11z" fill="#ff7a2e"/><path d="M17.500 15h13l2.400 8H15.200z" fill="#fff"/><path d="M5 38h38v5H5z" fill="#ff7a2e"/>`,
  h_panda: `<circle cx="11" cy="13" r="6.500" fill="${K}"/><circle cx="37" cy="13" r="6.500" fill="${K}"/><path d="M6 27c0-11 8-17 18-17s18 6 18 17-8 15-18 15S6 38 6 27z" fill="#fff"/><ellipse cx="16.500" cy="25" rx="4.500" ry="5.500" fill="${K}" transform="rotate(25 16.500 25)"/><ellipse cx="31.500" cy="25" rx="4.500" ry="5.500" fill="${K}" transform="rotate(-25 31.500 25)"/><circle cx="17.500" cy="24" r="1.400" fill="#fff" stroke="none"/><circle cx="30.500" cy="24" r="1.400" fill="#fff" stroke="none"/><path d="M22 32h4l-2 2.500z" fill="${K}"/>`,
  h_wizard: `<path d="M12 34C16 24 17 12 29 4c-1 5 0 7 5 9-5 0-5 3-3 9l5 12z" fill="#7b5cff"/><ellipse cx="24" cy="36" rx="20" ry="6" fill="#7b5cff"/><path d="M12 33c6 4 18 4 24 0" fill="none"/><path d="M23 18l1.500 3 3.300.4-2.400 2.200.700 3.300-3.100-1.600-3 1.600.600-3.300-2.400-2.200 3.300-.400z" fill="#ffd21f" stroke="none"/>`,
  h_propeller: `<path d="M8 38c0-11 6-17 16-17s16 6 16 17z" fill="#ff5a4e"/><path d="M18 38c0-11 2-17 6-17s6 6 6 17z" fill="#ffd21f"/><path d="M5 38h38" fill="none"/><path d="M24 21v-8" fill="none"/><path d="M24 12C16 5 7 6 5 11c4 3 13 4 19 1zM24 12c8-7 17-6 19-1-4 3-13 4-19 1z" fill="#2fa8ff"/>`,
  h_hotpot: `<path d="M6 25h36c0 11-7 16-18 16S6 36 6 25z" fill="#c9a04a"/><path d="M6 25c0-4 8-7 18-7s18 3 18 7-8 6-18 6S6 29 6 25z" fill="#e2473a"/><circle cx="16" cy="24" r="3" fill="#fff3d0" stroke-width="2"/><circle cx="30" cy="25.500" r="3" fill="#ffb3a0" stroke-width="2"/><path d="M23 20c3 2 0 5 3 7" stroke="#4fc25a" fill="none"/><path d="M15 12c-3-3 2-4 0-8M25 11c-3-3 2-4 0-8M35 12c-3-3 2-4 0-8" stroke="#fff" fill="none"/><path d="M4 30h4M40 30h4"/>`,
  // —— 升级 / 道具 ——
  bucket: `<path d="M5 13h32l4 15c0 8-6 13-15 13C14 41 6 34 5 22z" fill="#ffb800"/><path d="M5 13h32l1 5H5z" fill="#ffd866"/><path d="M41 28l4 6-8 1zM35 37l3 7-8-3z" fill="#fff"/><circle cx="17" cy="27" r="3.500" fill="#fff" stroke-width="2.400"/><circle cx="28" cy="27" r="3.500" fill="#fff" stroke-width="2.400"/><circle cx="18" cy="27.500" r="1.300" fill="${K}" stroke="none"/><circle cx="29" cy="27.500" r="1.300" fill="${K}" stroke="none"/><path d="M14 13V8h12v5" fill="none"/>`,
  drill: `<path d="M12 5h24v9H12z" fill="#ff5a4e"/><path d="M11 14h26l-4 9H15z" fill="#c4ccd4"/><path d="M15 23h18l-3.500 9h-11z" fill="#e8edf2"/><path d="M18.500 32h11L24 45z" fill="#c4ccd4"/><path d="M13 19l21-3M17 28l15-3" stroke-width="2.200" fill="none"/>`,
  arm: `<path d="M8 41L18 18l19-9" fill="none" stroke-width="12"/><path d="M8 41L18 18l19-9" fill="none" stroke="#ffb800" stroke-width="6.500"/><path d="M13 37L30 19" fill="none" stroke-width="7"/><path d="M13 37L30 19" fill="none" stroke="#dfe6ec" stroke-width="2.600"/><circle cx="18" cy="18" r="4" fill="#fff"/><circle cx="38" cy="9" r="4.500" fill="#fff"/>`,
  engine: `<path d="M14 9h15v6H14z" fill="#ff5a4e"/><path d="M8 15h25v8h5v-4h6v18h-6v-4h-5v7H14l-6-6z" fill="#8fd0ff"/><path d="M3 20v13M8 27H3" fill="none"/><path d="M22 18l-5 9h5l-2 8 8-11h-5l3-6z" fill="#ffd21f" stroke-width="2.200"/>`,
  spring: `<path d="M11 41h26M11 7h26" stroke-width="7"/><path d="M11 41h26M11 7h26" stroke="#3ccf6d" stroke-width="2.600"/><path d="M14 12l20 6-20 6 20 6-20 6" fill="none" stroke-width="7"/><path d="M14 12l20 6-20 6 20 6-20 6" fill="none" stroke="#dfe6ec" stroke-width="2.600"/>`,
  dynamite: `<path d="M8 18h10v25H8zM30 18h10v25H30z" fill="#e2473a"/><path d="M18 15h12v28H18z" fill="#ff5a4e"/><path d="M6 25h36v8H6z" fill="#ffd866"/><path d="M24 15c0-6 5-3 8-8" fill="none"/><path d="M33 2l1.500 3.500L38 5l-2 3 2.500 2.500-3.700.300L33 14l-1.500-3.200-3.500-.300L30.500 8 28.500 5l3.500.500z" fill="#ffd21f" stroke-width="1.800"/>`,
  gacha: `<path d="M9 25h30l3 18H6z" fill="#ff5a4e"/><circle cx="24" cy="17" r="13" fill="#e8f8ff"/><circle cx="19" cy="20" r="4" fill="#ffd21f" stroke-width="2.200"/><circle cx="28" cy="21" r="4" fill="#3ccf6d" stroke-width="2.200"/><circle cx="24" cy="13" r="4" fill="#9a6bff" stroke-width="2.200"/><circle cx="24" cy="35" r="4.500" fill="#fff"/><path d="M24 32.500v5" stroke-width="2.400"/>`,
  coin: `<circle cx="24" cy="24" r="19" fill="#ffc21a"/><circle cx="24" cy="24" r="13.500" fill="#ffd866" stroke="#c77f00" stroke-width="2.200"/><path d="M17 14l7 9 7-9M24 23v13M18 25h12M18 30h12" fill="none" stroke-width="3.400"/>`,
  tip: `<path d="M10 16h28l-3 26H13z" fill="#e8f8ff"/><path d="M12 28h24l-2 14H14z" fill="#ffc21a" stroke-width="2.200"/><path d="M8 11h32v6H8z" fill="#ff8fa3"/><path d="M24 37c-4-3-5-5-3.500-6.500 1.300-1.200 2.800-.500 3.500.8.700-1.300 2.200-2 3.500-.8C29 32 28 34 24 37z" fill="#ff4b33" stroke="none"/>`,
  // —— 操作 / 菜单 ——
  shovel: `<path d="M31 4l13 13M37.500 10.500L22 26" fill="none" stroke-width="8"/><path d="M31 4l13 13M37.500 10.500L22 26" fill="none" stroke="#d79a55" stroke-width="3"/><path d="M15 19l14 14c-2 7-9 11-22 11C6 32 9 22 15 19z" fill="#dfe6ec"/><path d="M13 36l8-8" stroke-width="2.400"/>`,
  fling: `<path d="M5 38C8 18 20 9 34 14" fill="none" stroke-width="9"/><path d="M5 38C8 18 20 9 34 14" fill="none" stroke="#fff" stroke-width="3.600"/><path d="M31 5l13 11-15 7z" fill="#fff"/><circle cx="8" cy="39" r="5" fill="#ffd21f"/>`,
  jump: `<path d="M24 4l15 16h-8v11H17V20H9z" fill="#fff"/><path d="M10 37h28M14 44h20" stroke-width="5"/><path d="M10 37h28M14 44h20" stroke="#fff" stroke-width="1.600"/>`,
  horn: `<path d="M5 19h9l17-11v32L14 29H5z" fill="#ffd21f"/><path d="M12 29h8l2 12h-7z" fill="#ff5a4e"/><path d="M36 17c3 4 3 10 0 14M41 12c5 7 5 17 0 24" fill="none"/>`,
  chat: `<path d="M8 7h32c3 0 4 2 4 4v18c0 3-2 4-4 4H25l-11 10V33H8c-3 0-4-2-4-4V11c0-3 2-4 4-4z" fill="#fff"/><circle cx="15" cy="20" r="2.600" fill="${K}" stroke="none"/><circle cx="24" cy="20" r="2.600" fill="${K}" stroke="none"/><circle cx="33" cy="20" r="2.600" fill="${K}" stroke="none"/>`,
  book: `<path d="M24 12C18 7 10 7 4 9v30c6-2 14-2 20 3 6-5 14-5 20-3V9c-6-2-14-2-20 3z" fill="#fff"/><path d="M24 12v30M10 17c3-.500 6 0 8 1M10 25c3-.500 6 0 8 1M30 18c3-1 5-1.500 8-1M30 26c3-1 5-1.500 8-1" fill="none" stroke-width="2.600"/>`,
  pause: `<path d="M12 8h8v32h-8zM28 8h8v32h-8z" fill="#fff"/>`,
  close: `<path d="M12 12l24 24M36 12L12 36" stroke-width="7"/>`,
  copy: `<path d="M8 8h22v26H8z" fill="#fff"/><path d="M18 15h22v26H18z" fill="#fff"/><path d="M24 24h10M24 31h10" stroke-width="2.600"/>`,
  check: `<path d="M8 25l11 11L41 12" fill="none" stroke-width="8"/>`,
  dice: `<path d="M24 4l18 9v21l-18 10L6 34V13z" fill="#fff"/><path d="M6 13l18 10 18-10M24 23v21" fill="none"/><circle cx="24" cy="13" r="2.600" fill="${K}" stroke="none"/><circle cx="12" cy="24" r="2.200" fill="${K}" stroke="none"/><circle cx="18" cy="34" r="2.200" fill="${K}" stroke="none"/><circle cx="33" cy="29" r="2.400" fill="${K}" stroke="none"/>`,
  full: `<path d="M6 6h15v7h-8v8H6zM42 6v15h-7v-8h-8V6zM6 42V27h7v8h8v7zM42 42H27v-7h8v-8h7z" fill="#fff"/>`,
  unfull: `<path d="M21 21H6v-7h8V6h7zM27 21V6h7v8h8v7zM21 27v15h-7v-8H6v-7zM27 27h15v7h-8v8h-7z" fill="#fff"/>`,
  gear: `<path d="M20 4h8l1.500 6 4 2 6-2 4 7-4.500 4v5l4.500 4-4 7-6-2-4 2L28 44h-8l-1.500-6-4-2-6 2-4-7L9 27v-5l-4.500-4 4-7 6 2 4-2z" fill="#dfe6ec"/><circle cx="24" cy="24.500" r="6.500" fill="#fff"/>`,
  friends: `<path d="M3 37V20c0-4 2-6 6-6h12v23z" fill="#2fa8ff"/><path d="M19 41V20c0-5 3-7 7-7h12c4 0 7 2 7 7v21z" fill="#ffb800"/><circle cx="10.500" cy="22" r="4" fill="#fff" stroke-width="2.400"/><circle cx="11.500" cy="22.500" r="1.400" fill="${K}" stroke="none"/><circle cx="27" cy="23" r="4.800" fill="#fff" stroke-width="2.400"/><circle cx="37" cy="23" r="4.800" fill="#fff" stroke-width="2.400"/><circle cx="26" cy="24" r="1.700" fill="${K}" stroke="none"/><circle cx="36" cy="24" r="1.700" fill="${K}" stroke="none"/><path d="M28 33q4 3 8 0" fill="none"/>`,
  sos: `<circle cx="24" cy="24" r="19" fill="#fff"/><path d="M24 5v9M24 34v9M5 24h9M34 24h9" stroke="#ff4b33" stroke-width="9" stroke-linecap="butt"/><circle cx="24" cy="24" r="19" fill="none"/><circle cx="24" cy="24" r="8.500" fill="#fff"/>`,
  link: `<path d="M21 28l10-10" fill="none" stroke-width="5"/><path d="M23 15l6-6c4-4 10-3 12 0 3 3 3 8 0 11l-7 7M25 33l-6 6c-4 4-10 3-12 0-3-3-3-8 0-11l7-7" fill="none" stroke-width="5"/>`,
  home: `<path d="M4 25L24 6l20 19h-6v17H10V25z" fill="#fff"/><path d="M19 42V30h10v12" fill="#ffb800"/>`,
  lock: `<path d="M15 21v-6c0-12 18-12 18 0v6" fill="none" stroke-width="5"/><path d="M9 21h30v21H9z" fill="#dfe6ec"/><circle cx="24" cy="31" r="3" fill="${K}" stroke="none"/>`,
  trophy: `<path d="M13 7h22v12c0 8-5 12-11 12s-11-4-11-12z" fill="#ffcc2e"/><path d="M13 10H5c0 8 3 12 9 12M35 10h8c0 8-3 12-9 12" fill="none"/><path d="M24 31v6M14 42h20" stroke-width="5"/>`,
  alert: `<path d="M24 5l21 37H3z" fill="#ffd21f"/><path d="M24 18v11M24 35v1" stroke-width="5"/>`,
  info: `<circle cx="24" cy="24" r="19" fill="#fff"/><path d="M24 22v12M24 14v1" stroke-width="5"/>`,
  sad: `<circle cx="24" cy="24" r="19" fill="#fff"/><path d="M13 17l7 3M35 17l-7 3" /><path d="M16 35q8-8 16 0" fill="none"/>`,
  star: `<path d="M24 4l6 13 14 1.500-10.500 9.500 3 14L24 35l-12.500 7 3-14L4 18.500 18 17z" fill="#ffd21f"/>`,
  whale: `<path d="M5 30C5 18 14 13 25 14c6 0 10 3 13 7 1-4-1-7-4-9 5-1 7 1 8 3 1-2 3-3 5-2-1 5-3 7-5 9 0 10-7 18-19 18C12 40 5 37 5 30z" fill="#5a8fd6"/><path d="M6 32c6 3 16 3 22-1-2 6-5 9-9 9-7 0-12-3-13-8z" fill="#fff" stroke-width="2.200"/><circle cx="14" cy="25" r="1.900" fill="${K}" stroke="none"/><path d="M20 13c-1-4-5-4-6-7M20 13c1-4 5-4 6-7" stroke="#2fa8ff" fill="none"/>`,
};
ICONS.gtoilet = ICONS.toilet.replace(/#fff/g, '#ffcc2e').replace('#9ddcff', '#fff0b3');
ICONS.h_duck = ICONS.duck;

// 挖掘机小脸：每个玩家的头像，按车色上色
const FACE = `<path d="M7 36h34c3 0 5 2 5 4s-2 5-5 5H7c-3 0-5-2-5-5s2-4 5-4z" fill="#57504a"/><path data-c d="M9 36V15c0-5 3-8 8-8h14c5 0 8 3 8 8v21z"/><path d="M13 12h22" stroke="#fff" stroke-opacity=".55" fill="none"/><circle cx="17" cy="23" r="7" fill="#fff"/><circle cx="31" cy="23" r="7" fill="#fff"/><circle cx="18.500" cy="24" r="2.900" fill="${K}" stroke="none"/><circle cx="29.500" cy="24" r="2.900" fill="${K}" stroke="none"/>`;

const FROG = `<path d="M10 78C6 52 20 40 48 40s42 12 38 38c-2 12-16 16-38 16s-36-4-38-16z" fill="#5fbf4a"/><path d="M22 84c0-12 10-18 26-18s26 6 26 18c-6 7-14 9-26 9s-20-2-26-9z" fill="#d9f0a8" stroke-width="3"/><path d="M12 44c0-8 3-13 9-16-2-14 18-18 21-4h12c3-14 23-10 21 4 6 3 9 8 9 16 0 14-16 21-36 21S12 58 12 44z" fill="#6fd057"/><circle cx="31" cy="26" r="8.500" fill="#fff"/><circle cx="65" cy="26" r="8.500" fill="#fff"/><g class="frog-eye"><circle cx="32.500" cy="27.500" r="3.600" fill="${K}" stroke="none"/><circle cx="66.500" cy="27.500" r="3.600" fill="${K}" stroke="none"/></g><path d="M22 14h20l-2 7H25zM54 14h20l-3 7H56zM42 16h12" fill="${K}"/><path d="M27 16l4 3M59 16l4 3" stroke="#fff" stroke-width="2"/><path class="frog-shut" d="M20 46c14 9 42 9 56 0" fill="none"/><g class="frog-open"><path d="M19 43c14 5 44 5 58 0 0 13-13 19-29 19S19 56 19 43z" fill="#8c1f35"/><path d="M34 58c6-6 22-6 28 0-8 5-20 5-28 0z" fill="#ff8fa3" stroke="none"/></g><path d="M26 68c8 9 36 9 44 0" fill="none" stroke-width="8"/><path d="M26 68c8 9 36 9 44 0" fill="none" stroke="#ffc21a" stroke-width="3.400" stroke-dasharray="4 3"/><circle cx="48" cy="80" r="7.500" fill="#ffc21a" stroke-width="3"/>`;

// 痒痒值鲸鱼：身体当容器，粉色从肚子往上涨
const WHALE_BODY = 'M8 62C8 34 32 20 66 21c24 1 40 10 49 23 4-8 2-16-8-23 13-4 21 1 25 9 3-8 10-13 21-11-1 14-8 21-19 25 1 30-22 49-62 49C34 93 8 84 8 62z';
const GAUGE = `<defs><clipPath id="ui-whale"><path d="${WHALE_BODY}"/></clipPath></defs>
<path class="w-halo" d="${WHALE_BODY}" fill="none" stroke="#fff" stroke-width="11"/>
<path d="${WHALE_BODY}" fill="#9fc4ea"/>
<g clip-path="url(#ui-whale)" stroke="none"><g class="w-fill"><path class="w-wave" d="M-60 6q15-9 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V110H-60z" fill="#ff5f84"/></g>
<path d="M4 70c18 10 58 10 78-4 8 14 0 34-30 34S4 92 4 70z" fill="#fff" opacity=".5"/>
<path d="M24 80l4 12M36 82l2 11M48 82v11M60 80l-2 12" stroke="#1d1a16" stroke-width="2.200" opacity=".35"/>
<path d="M28 34c10-6 24-8 40-7" stroke="#fff" stroke-width="4" opacity=".6"/></g>
<path d="${WHALE_BODY}" fill="none" stroke-width="5"/>
<g class="w-calm"><circle cx="34" cy="54" r="4.500" fill="${K}" stroke="none"/><circle cx="35.500" cy="52.500" r="1.500" fill="#fff" stroke="none"/><path d="M14 66q8 7 18 5" fill="none" stroke-width="3.600"/></g>
<g class="w-itch"><path d="M28 49l9 5-9 5" fill="none" stroke-width="3.800"/><path d="M13 69q4-5 8 0t8 0" fill="none" stroke-width="3.400"/></g>
<g class="w-puff"><circle cx="34" cy="51" r="7.500" fill="#fff" stroke-width="3"/><circle cx="33" cy="51" r="2.400" fill="${K}" stroke="none"/><circle cx="17" cy="68" r="4" fill="#8c1f35" stroke-width="3"/><path d="M25 39l12-3" stroke-width="3.600"/></g>
<g class="w-joy"><path d="M28 56q6-9 12 0" fill="none" stroke-width="3.800"/><path d="M13 65q9 13 21 4z" fill="#8c1f35" stroke-width="3"/></g>`;

// ───────────────────────── 小工具 ─────────────────────────
const SVG_ATTR = 'fill="none" stroke="#1d1a16" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"';
const icoCache = new Map();
function makeSvg(key, inner, vb = '0 0 48 48') {
  let t = icoCache.get(key);
  if (!t) {
    const tp = document.createElement('template');
    tp.innerHTML = `<svg class="ico" viewBox="${vb}" ${SVG_ATTR}>${inner}</svg>`;   // 只有静态字符串会走到这里
    t = tp.content.firstChild;
    icoCache.set(key, t);
  }
  return t.cloneNode(true);
}
const hasIco = (n) => typeof n === 'string' && Object.hasOwn(ICONS, n);
const ico = (name) => { const n = hasIco(name) ? name : 'star'; return makeSvg(n, ICONS[n]); };

function hex(c) {
  if (typeof c === 'number' && Number.isFinite(c)) return '#' + (c & 0xffffff).toString(16).padStart(6, '0');
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c ?? ''));
  return m ? '#' + m[1] : '#ffb800';
}
function face(color) {
  const n = makeSvg('_face', FACE);
  n.querySelector('[data-c]').setAttribute('fill', hex(color));
  return n;
}
// 字符串子节点会变成文本节点，不会被当成 HTML
function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k != null && k !== false) e.append(k);
  return e;
}
function btn(cls, onClick, ...kids) {
  const b = h('button', cls, ...kids);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
function txt(node, t) { t = t == null ? '' : String(t); if (node._t !== t) { node._t = t; node.textContent = t; } }
function show(node, v) { v = !!v; if (node._s !== v) { node._s = v; node.hidden = !v; } }
function cls(node, name, v) { v = !!v; const k = '_c' + name; if (node[k] !== v) { node[k] = v; node.classList.toggle(name, v); } }
const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const num = (n) => { n = Math.round(+n || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
const yen = (n) => { n = Math.round(+n || 0); return (n < 0 ? '-¥' : '¥') + num(Math.abs(n)); };
const money = (v) => (typeof v === 'number' ? yen(v) : v == null ? '' : String(v));
const times = (m) => '×' + (Math.round((+m || 0) * 10) / 10);
function kg(v) {
  v = +v || 0;
  if (v >= 10000) return (v / 1000).toFixed(0) + '吨';
  if (v >= 1000) return (v / 1000).toFixed(1) + '吨';
  return (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + 'kg';
}
const NAME2TYPE = Object.keys(ITEMS).map((t) => [ITEMS[t].name, t]).sort((a, b) => b[0].length - a[0].length);
// 名字可能带前缀（巨大的 / 闪光…），取包含的最长物品名
function typeOf(o) {
  if (o && ITEMS[o.type]) return o.type;
  const n = String((o && o.name) || '');
  for (const [k, t] of NAME2TYPE) if (n.includes(k)) return t;
  return null;
}
const NICKS = ['铲屎官', '坑王', '挖掘鸡', '土行孙', '铁臂阿铲', '包工头', '一铲定音', '刨根问底', '挖呀挖呀挖', '坑坑洼洼', '老铁铲', '野生挖掘机', '土味青年', '履带超人', '泥巴大王', '地心旅客'];
const pick = (a) => a[(Math.random() * a.length) | 0];
const RM = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
// 一次性动画；减少动态效果时只留透明度
function anim(node, frames, opt) {
  if (!node.animate) return null;
  if (RM.matches) {
    if (!frames.some((f) => 'opacity' in f)) return null;
    frames = frames.map((f) => ({ opacity: f.opacity ?? 1, ...(f.offset != null && { offset: f.offset }) }));
  }
  return node.animate(frames, opt);
}
const BOUNCE = 'cubic-bezier(.2,1.7,.4,1)';
const popIn = (n, from = 0.6, ms = 260) => anim(n, [{ transform: `scale(${from})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: ms, easing: BOUNCE });
const bump = (n, k = 1.16, ms = 260) => anim(n, [{ transform: 'scale(1)' }, { transform: `scale(${k})`, offset: 0.3 }, { transform: 'scale(1)' }], { duration: ms, easing: 'ease-out' });
const shakeX = (n) => anim(n, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 300 });
function leave(node, ms = 220) {
  if (node._leaving) return;
  node._leaving = true;
  const a = anim(node, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.92)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
  if (a) { a.onfinish = () => node.remove(); a.oncancel = () => node.remove(); } else node.remove();
}

// 数字滚动：只在有动画时才跑 rAF
const rolls = new Map();
let rollRaf = 0;
function rollFrame(now) {
  for (const [node, r] of rolls) {
    const k = clamp01((now - r.t0) / r.ms), e = 1 - (1 - k) ** 3;
    r.cur = r.from + (r.to - r.from) * e;
    txt(node, r.fmt(k >= 1 ? r.to : r.cur));
    if (k >= 1 || !node.isConnected) rolls.delete(node);
  }
  rollRaf = rolls.size ? requestAnimationFrame(rollFrame) : 0;
}
function roll(node, from, to, fmt, ms = 520) {
  const old = rolls.get(node);
  if (document.hidden || RM.matches || from === to) { rolls.delete(node); txt(node, fmt(to)); return; }
  rolls.set(node, { from: old ? old.cur : from, to, cur: old ? old.cur : from, fmt, ms, t0: performance.now() });
  if (!rollRaf) rollRaf = requestAnimationFrame(rollFrame);
}

const KEY_TEXT = { SPACE: '空格', TAB: 'Tab', ENTER: 'Enter', ESC: 'Esc', SHIFT: 'Shift', CTRL: 'Ctrl' };
// 触屏时把键帽换成对应按钮的图标
const KEY_TOUCH = { LMB: 'shovel', RMB: 'fling', SPACE: 'jump', Q: 'horn', E: 'dynamite', TAB: 'book', ENTER: 'chat', ESC: 'pause', R: 'sos' };
const MOUSE = (side) => `<path d="M12 18C12 8 17 4 24 4s12 4 12 14v12c0 9-5 14-12 14s-12-5-12-14z" fill="#fff"/><path d="${side === 'l' ? 'M12 20c0-11 4-16 12-16v16z' : side === 'r' ? 'M36 20C36 9 32 4 24 4v16z' : 'M21 10h6v10h-6z'}" fill="#ff4b33"/><path d="M12 20h24M24 4v16" fill="none"/>`;
const STICK = `<circle cx="24" cy="24" r="19" fill="#fff" fill-opacity=".5"/><circle cx="24" cy="24" r="8" fill="#fff"/><path d="M24 9v-1M24 40v-1M9 24H8M40 24h-1" stroke-width="4"/>`;
function keycap(k, touch) {
  const u = String(k).toUpperCase();
  if (touch) {
    if ('WASD'.includes(u)) return h('span', 'key tkey', makeSvg('_stick', STICK));
    if (KEY_TOUCH[u]) return h('span', 'key tkey', ico(KEY_TOUCH[u]));
  }
  if (u === 'LMB' || u === 'RMB' || u === 'MMB' || u === 'WHEEL') {
    const s = u === 'LMB' ? 'l' : u === 'RMB' ? 'r' : 'm';
    return h('span', 'mouse', makeSvg('_m' + s, MOUSE(s)));
  }
  return h('span', 'key', KEY_TEXT[u] || (u.length > 1 ? String(k) : u));
}

const BEST_MULT = STYLE.cap * FEVER_MULT;
const HOT = ['', '不错', '漂亮！', '太秀了！', '离谱！！', '神仙操作！', '炸穿地球！'];
const hotWord = (m) => HOT[m >= 8 ? 6 : m >= 6.5 ? 5 : m >= 5 ? 4 : m >= 3 ? 3 : m >= 2 ? 2 : 1];

// ═════════════════════════ createUI ═════════════════════════
export function createUI(handlers = {}) {
  const on = (name, ...a) => { const f = handlers && handlers[name]; return typeof f === 'function' ? f(...a) : undefined; };
  let root = document.getElementById('ui');
  if (!root) { root = h('div'); root.id = 'ui'; document.body.append(root); }
  root.textContent = '';
  root.dataset.mode = 'none';

  let mode = 'none', titleOn = false, touchOn = false, touchCb = null;

  // 点完按钮不留焦点，否则按空格跳会再点一次
  root.addEventListener('pointerdown', (e) => { if (!e.target.closest('input') && !titleOn) e.preventDefault(); });
  root.addEventListener('mousedown', (e) => { if (!e.target.closest('input') && !titleOn) e.preventDefault(); });
  root.addEventListener('click', () => { const a = document.activeElement; if (!titleOn && a && a.tagName === 'BUTTON' && root.contains(a)) a.blur(); });
  root.addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  // 打字时不让游戏收到按键（keyup 照常冒泡，避免按键卡住）
  root.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });

  // ───────── 设置（存本地） ─────────
  const settings = { master: 0.8, music: 0.5, sfx: 0.9, sens: 1, invert: false, quality: 'high' };
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) settings.quality = 'mid';   // 手机默认标准画质
  try { Object.assign(settings, JSON.parse(localStorage.getItem('htd.settings') || '{}')); } catch { /* 忽略坏数据 */ }
  let settingsSent = false;
  function pushSettings(save) {
    if (save) try { localStorage.setItem('htd.settings', JSON.stringify(settings)); } catch { /* 隐私模式 */ }
    on('onSettings', { ...settings });
  }

  // ───────── HUD 骨架 ─────────
  const hud = h('div', 'hud');
  const colL = h('div', 'col-l'), mid = h('div', 'mid'), colR = h('div', 'col-r'), foot = h('div', 'foot');
  const labelLayer = h('div', 'labels');

  // 钱包
  const moneyNum = h('b', 'w-num', '¥0'), moneyDelta = h('div', 'w-deltas');
  const wallet = h('div', 'wallet', ico('coin'), moneyNum, moneyDelta);
  const tipNum1 = h('b', '', '0'), tipChip = h('div', 'tipchip', ico('tip'), tipNum1);
  const walletRow = h('div', 'wallet-row', wallet, tipChip);
  // 升级等级
  const ups = h('div', 'ups'), upEls = {};
  for (const id of UPGRADE_IDS) {
    const pips = UPGRADES[id].cost.map(() => h('i'));
    const e = h('div', 'up', ico(id), h('span', 'pips', ...pips));
    e.title = UPGRADES[id].name;
    ups.append(e);
    upEls[id] = { e, pips, lv: -1 };
  }
  // 触屏系统按钮
  const sys = h('div', 'sys',
    btn('sysb', () => tap('pause'), ico('pause')),
    btn('sysb', () => tap('codex'), ico('book')),
    btn('sysb', () => openChat(), ico('chat')));
  sys.children[0].setAttribute('aria-label', '菜单');
  sys.children[1].setAttribute('aria-label', '图鉴');
  sys.children[2].setAttribute('aria-label', '聊天');
  const reportSlot = h('div', 'report-slot'), toasts = h('div', 'toasts');
  colL.append(walletRow, ups, sys);

  // 目标 + 合同
  const chapEl = h('span', 'g-chap'), goalText = h('span', 'g-text');
  const goalFill = h('div', 'g-fill'), goalNum = h('div', 'g-num');
  const goalBar = h('div', 'g-bar', goalFill, goalNum);
  const goal = h('div', 'goal', h('div', 'g-head', chapEl, goalText), goalBar);
  const dealText = h('span', 'd-text'), dealProgFill = h('i'), dealProg = h('span', 'd-prog', dealProgFill), dealProgT = h('span', 'd-progt'), dealPay = h('b', 'd-pay');
  const deal = h('div', 'deal', h('span', 'd-tag', '合同'), dealText, dealProg, dealProgT, dealPay);
  const bannerSlot = h('div', 'banner-slot'), sales = h('div', 'sales');
  const craveIco = h('span', 'd-ico'), craveText = h('span', 'd-text'), craveFill = h('i'), cravePay = h('b', 'd-pay');
  const craveEl = h('div', 'deal crave', h('span', 'd-tag', '点菜'), craveIco, craveText, h('span', 'd-prog', craveFill), cravePay);
  mid.append(goal, craveEl, deal, bannerSlot, sales);
  deal.hidden = craveEl.hidden = true;

  // 痒痒值鲸鱼
  const gSvg = makeSvg('_gauge', GAUGE, '-6 4 168 100');
  gSvg.classList.add('g-whale');
  const wFill = gSvg.querySelector('.w-fill');
  const gBig = h('div', 'g-big'), gLabel = h('span', 'g-label', '痒痒值'), gPct = h('b', 'g-pct', '0%');
  const gauge = h('div', 'gauge', h('div', 'g-wrap', gSvg, gBig), h('div', 'g-cap', gLabel, gPct));
  gauge.dataset.phase = 'dig';
  gauge.dataset.mood = 'calm';
  const feedEl = h('div', 'feed');
  colR.append(gauge, feedEl);

  // 准星 + 雷达
  const cross = makeSvg('_cross', `
    <circle class="c-track" cx="50" cy="50" r="34" stroke="#1d1a16" stroke-opacity=".55" stroke-width="10"/>
    <circle class="c-ring" cx="50" cy="50" r="34" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" stroke-width="6" stroke-linecap="butt" transform="rotate(-90 50 50)"/>
    <g class="c-dig"><path class="o" d="M36 40v14c0 8 6 12 14 12s14-4 14-12V40"/><path class="i" d="M36 40v14c0 8 6 12 14 12s14-4 14-12V40"/><circle class="d" cx="50" cy="50" r="4"/></g>
    <g class="c-item"><path class="o" d="M34 42v-8h8M58 34h8v8M66 58v8h-8M42 66h-8v-8"/><path class="i" d="M34 42v-8h8M58 34h8v8M66 58v8h-8M42 66h-8v-8"/><circle class="d" cx="50" cy="50" r="5"/></g>
    <g class="c-player"><path class="o" d="M34 42v-8h8M58 34h8v8M66 58v8h-8M42 66h-8v-8"/><path class="i" d="M34 42v-8h8M58 34h8v8M66 58v8h-8M42 66h-8v-8"/><circle cx="44.500" cy="50" r="5" fill="#fff" stroke-width="2.600"/><circle cx="55.500" cy="50" r="5" fill="#fff" stroke-width="2.600"/><circle cx="45" cy="50.500" r="1.800" fill="#1d1a16" stroke="none"/><circle cx="55" cy="50.500" r="1.800" fill="#1d1a16" stroke="none"/></g>
    <g class="c-far"><circle class="d" cx="50" cy="50" r="3.500"/></g>
    <g class="c-rope"><path class="o" d="M50 34v18c0 12-16 12-16 1M50 34a4 4 0 1 0 0-.1M34 53l-4 5M34 53l6 3"/><path class="i" d="M50 34v18c0 12-16 12-16 1M50 34a4 4 0 1 0 0-.1"/></g>`, '0 0 100 100');
  cross.classList.add('cross');
  cross.dataset.kind = 'none';
  const cRing = cross.querySelector('.c-ring');
  const needle = makeSvg('_needle', '<circle cx="24" cy="24" r="20.500" fill="#1d1a16" stroke="#fff" stroke-width="3"/><g class="n-rot"><path d="M24 6.500l10.500 24L24 25.500 13.500 30.500z" stroke="none" fill="currentColor"/></g><circle class="n-dot" cx="24" cy="24" r="11" fill="currentColor" stroke="none"/>');
  const nRot = needle.querySelector('.n-rot');
  const radarText = h('span', 'r-text'), radarDist = h('b', 'r-dist');
  const radarDial = h('div', 'r-dial', needle);
  const radar = h('div', 'radar', radarDial, h('div', 'r-cap', radarText, radarDist));
  radar.hidden = true;
  const aim = h('div', 'aim', radar, cross);
  let beepAnim = null;

  // 底部：状态、提示、对话、商店、铲斗
  const alertText = h('b', ''), alertPips = [h('i'), h('i'), h('i')];
  const alertKeys = h('span', 'a-keys'), alertSub = h('span', 'a-sub', '连按'), alertTail = h('span', 'a-sub', '挣脱');
  const alertEl = h('div', 'alert', alertText, h('span', 'a-row', alertSub, alertKeys, alertTail, h('span', 'a-pips', ...alertPips)));
  const hintKeys = h('span', 'h-keys'), hintText = h('span', 'h-text');
  const hintEl = h('div', 'hint', hintKeys, hintText);
  const speechEl = h('div', 'speech'), spAvatar = h('div', 's-ava'), spWho = h('div', 's-who'), spText = h('div', 's-text');
  speechEl.append(spAvatar, h('div', 's-body', spWho, spText));
  const shopEl = h('div', 'shop'), shopRow = h('div', 'shop-row');
  shopEl.append(shopRow);
  const soilSvg = makeSvg('_soil', `<defs><clipPath id="ui-soil"><path d="M5 9h36l3 17c0 10-7 15-17 15S6 36 5 25z"/></clipPath></defs><path d="M5 9h36l3 17c0 10-7 15-17 15S6 36 5 25z" fill="#4a423a" stroke="none"/><g clip-path="url(#ui-soil)" stroke="none"><g class="soil-fill"><path d="M-4 4q6-7 12 0t12 0 12 0 12 0 12 0v50H-4z" fill="#9a6136"/><circle cx="14" cy="14" r="2.500" fill="#7a4926"/><circle cx="28" cy="20" r="3" fill="#7a4926"/><circle cx="20" cy="30" r="2.500" fill="#7a4926"/><circle cx="36" cy="12" r="2" fill="#7a4926"/></g></g><path d="M12 40l-2 5M21 42v5M31 41l2 5" stroke="#e9e2d2" stroke-width="4.500"/><path d="M5 9h36l3 17c0 10-7 15-17 15S6 36 5 25z" fill="none" stroke="#ffb800" stroke-width="3.600"/>`);
  const soilFill = soilSvg.querySelector('.soil-fill');
  const soilPct = h('span', 'b-pct', '0%');
  const cells = h('div', 'cells'), slotNum = h('span', 'b-slots', '0/3');
  const bucketEl = h('div', 'bucket', h('div', 'b-soil', soilSvg, soilPct), cells, slotNum);
  for (const e of [alertEl, hintEl, speechEl, shopEl]) e.hidden = true;
  foot.append(alertEl, hintEl, speechEl, shopEl, bucketEl);

  // 右下：小费 + 炸药
  const tipNum2 = h('b', '', '0'), dynPips = [];
  for (let i = 0; i < DYNAMITE.max; i++) dynPips.push(h('span', 'dyn', ico('dynamite')));
  const dynBox = h('div', 'dynbox', h('span', 'key', 'E'), h('span', 'dyns', ...dynPips));
  const tipBox = h('div', 'tipbox', ico('tip'), h('span', 't-lab', '小费'), tipNum2);
  const bag = h('div', 'bag', tipBox, dynBox);
  const legend = h('div', 'legend');
  for (const [k, t] of [['Tab', '图鉴'], ['Enter', '聊天'], ['Esc', '菜单']]) legend.append(h('span', '', h('span', 'key', k), t));
  const legFull = h('span', '', h('span', 'key', 'O'), '全屏'); legFull.hidden = true; legend.append(legFull);

  // 聊天
  const chatInput = h('input', 'c-input');
  chatInput.maxLength = 40; chatInput.placeholder = '说点什么…'; chatInput.autocomplete = 'off'; chatInput.enterKeyHint = 'send';
  chatInput.setAttribute('aria-label', '聊天内容');
  const quickBtns = QUICK.map((q, i) => btn('c-quick', () => { on('onQuick', i); closeChat(); }, q));
  const chatEl = h('div', 'chatbox', h('div', 'c-row', ico('chat'), chatInput, btn('c-send', () => sendChat(), '发送')), h('div', 'c-quicks', ...quickBtns), h('div', 'c-tip', h('span', 'key', '↑'), h('span', 'key', '↓'), '选快捷语　', h('span', 'key', 'Enter'), '发送　', h('span', 'key', 'Esc'), '关闭'));
  chatEl.hidden = true;

  // 震撼层
  const megaSvg = makeSvg('_mega', `<g class="m-num"><text x="500" y="330" font-size="330" stroke="${K}" stroke-width="78" fill="${K}"/><text x="500" y="346" font-size="330" stroke="${K}" stroke-width="78" fill="${K}"/><text x="500" y="330" font-size="330" stroke="#fff" stroke-width="48" fill="#fff"/><text x="500" y="330" font-size="330" stroke="#ff4b33" stroke-width="8" fill="#ff4b33"/></g>
    <g class="m-word"><text x="500" y="500" font-size="128" stroke="${K}" stroke-width="40" fill="${K}"/><text x="500" y="512" font-size="128" stroke="${K}" stroke-width="40" fill="${K}"/><text x="500" y="500" font-size="128" stroke="#ffc21a" stroke-width="5" fill="#ffc21a"/></g>`, '0 0 1000 560');
  const megaNum = megaSvg.querySelector('.m-num'), megaWord = megaSvg.querySelector('.m-word');
  const mega = h('div', 'mega', h('div', 'm-rays'), h('div', 'm-box', megaSvg));
  mega.hidden = true;

  hud.append(aim, colL, colR, mid, foot, bag, legend, chatEl);
  const touchLayer = h('div', 'touch');
  touchLayer.hidden = true;
  hud.append(touchLayer);

  // ───────── 自适应：竖屏时侧栏内容并进中间一列 ─────────
  const mqTall = matchMedia('(max-width: 900px) and (orientation: portrait)');
  const titleToasts = h('div', 'title-toasts');
  function relayout() {
    if (titleOn) titleToasts.append(toasts);
    else if (mqTall.matches) mid.insertBefore(toasts, bannerSlot);
    else colL.append(reportSlot, toasts);
    if (mqTall.matches) mid.append(reportSlot);
    else if (titleOn) colL.append(reportSlot);
  }
  mqTall.addEventListener('change', relayout);

  // ───────── 聊天 ─────────
  let quickSel = -1, lastChat = 0;
  function setPublic(v) { chatInput.readOnly = !!v; chatInput.placeholder = v ? '公共工地只能发快捷语' : '说点什么…'; }
  function selQuick(i) { quickSel = i; quickBtns.forEach((b, j) => b.classList.toggle('sel', j === i)); }
  function openChat() {
    if (mode !== 'play' || titleOn) return;
    if (chatEl.hidden) { chatInput.value = ''; selQuick(-1); chatEl.hidden = false; root.dataset.chat = ''; popIn(chatEl, 0.9, 160); }
    chatInput.focus({ preventScroll: true });
  }
  function closeChat() {
    if (chatEl.hidden) return;
    chatEl.hidden = true; delete root.dataset.chat;
    lastChat = performance.now();
    chatInput.blur();
  }
  function sendChat() {
    const t = chatInput.value.trim();
    if (t) on('onChat', t); else if (quickSel >= 0) on('onQuick', quickSel);
    closeChat();
  }
  chatInput.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;       // 输入法还没上屏
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = QUICK.length, d = e.key === 'ArrowDown' ? 1 : -1;
      selQuick(quickSel < 0 ? (d > 0 ? 0 : n - 1) : (quickSel + d + n) % n);
    } else if (e.key === 'Tab') e.preventDefault();
  });
  chatInput.addEventListener('input', () => { if (chatInput.value) selQuick(-1); });
  chatInput.addEventListener('blur', () => closeChat());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.isComposing || e.defaultPrevented) return;
    if (!endingEl.hidden) { if (endReady) closeEnding(); return; }
    if (mode !== 'play' || titleOn || !codexEl.hidden || performance.now() - lastChat < 120) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'BUTTON')) return;
    e.preventDefault();
    openChat();
  });

  // ───────── setHud ─────────
  const H = { goalKey: null, peak: 0, carrySig: null, max: -1, used: -1, money: null, phase: 'dig' };
  function setMoney(v) {
    v = Math.round(+v || 0);
    if (v === H.money) return;
    const old = H.money;
    H.money = v;
    if (old == null) { moneyNum._v = v; txt(moneyNum, yen(v)); return; }
    roll(moneyNum, old, v, yen, 600);
    bump(wallet, v > old ? 1.1 : 0.94, 320);
    const d = h('span', v > old ? 'gain' : 'loss', (v > old ? '+' : '-') + yen(Math.abs(v - old)));
    if (moneyDelta.childElementCount > 2) moneyDelta.firstChild.remove();
    moneyDelta.append(d);
    const a = anim(d, [{ transform: 'translateY(.4rem)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.15 }, { transform: 'none', opacity: 1, offset: 0.75 }, { transform: 'translateY(-.5rem)', opacity: 0 }], { duration: 1500 });
    if (a) a.onfinish = () => d.remove(); else setTimeout(() => d.remove(), 1500);
  }
  function setGoal(s) {
    if (s.chapterTitle !== undefined) H.chap = s.chapterTitle || '';
    if (s.gate !== undefined) H.gate = +s.gate || 0;
    if (s.goal !== undefined) H.goal = s.goal || '';
    const kind = s.phase === undefined ? H.gkind || 'money' : s.phase === 'boss' ? 'boss' : s.phase === 'hook' ? 'hook' : 'money';
    H.gkind = kind;
    const key = H.chap + '|' + H.gate + '|' + kind;
    if (key !== H.goalKey) {
      if (H.goalKey !== null) bump(goal, 1.08, 420);
      H.goalKey = key; H.peak = 0; H.bar = -1;
      txt(chapEl, H.chap); show(chapEl, H.chap);
      cls(goal, 'nobar', !(H.gate > 0));
    }
    if (H.goal !== H.goalShown) {
      H.goalShown = H.goal;
      txt(goalText, String(H.goal || '').replace(/¥?\{gate\}/g, yen(H.gate)));
    }
    if (H.gate > 0) {
      const raw = +(s.earned ?? H.earned) || 0, e = kind === 'money' ? Math.max(H.peak, raw) : raw;      // 收入只进不退
      H.earned = H.peak = e;
      if (H.bar !== e) {
        const grew = H.bar >= 0 && e > H.bar;
        H.bar = e;
        const f = clamp01(e / H.gate);
        goalFill.style.transform = `translateX(${((f - 1) * 100).toFixed(2)}%)`;
        txt(goalNum, kind === 'hook' ? Math.round(f * 100) + '%' : kind === 'boss' ? num(e) + ' / ' + num(H.gate) : yen(e) + ' / ' + yen(H.gate));
        cls(goal, 'done', f >= 1);
        if (grew) bump(goalNum, 1.18, 300);
      }
    }
  }
  function setDeal(c) {
    show(deal, c);
    if (!c) { H.deal = null; return; }
    const t = String(c.text || '');
    if (H.deal !== t) { H.deal = t; txt(dealText, t); anim(deal, [{ transform: 'translateY(-.8rem) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: BOUNCE }); }
    txt(dealPay, c.pay == null ? '' : typeof c.pay === 'number' ? '+' + yen(c.pay) : c.pay);
    const p = c.prog, isN = typeof p === 'number' && Number.isFinite(p);
    show(dealProg, isN);
    show(dealProgT, typeof p === 'string' && p);
    if (isN) { const q = Math.round(clamp01(p) * 50) / 50; if (H.dealP !== q) { H.dealP = q; dealProgFill.style.transform = `scaleX(${q})`; } }
    else if (typeof p === 'string') txt(dealProgT, p);
  }
  function setCrave(c) {
    show(craveEl, c);
    if (!c) { H.crave = null; return; }
    if (H.crave !== c.type) { H.crave = c.type; txt(craveText, c.text); txt(cravePay, '×' + c.mult); craveIco.textContent = ''; const i = ITEMS[c.type] && ico(c.type); if (i) craveIco.append(i); anim(craveEl, [{ transform: 'translateY(-.8rem) rotate(2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: BOUNCE }); }
    craveFill.style.transform = `scaleX(${clamp01(c.prog).toFixed(2)})`;
  }
  const PHASE_LABEL = { dig: '痒痒值', inhale: '要打喷嚏了！', fever: '全场 ×' + FEVER_MULT, boss: '地鼠王来袭', hook: '一起拔钩子', finale: '它不疼了', sky: '飞起来了' };
  function setGauge(s) {
    if (s.phase !== undefined && s.phase !== H.phase) {
      H.phase = s.phase || 'dig';
      gauge.dataset.phase = H.phase;
      txt(gLabel, PHASE_LABEL[H.phase] || PHASE_LABEL.dig);
      H.sec = null; H.itch = -1;
      bump(gauge, 1.18, 380);
    }
    if (s.itch !== undefined) H.itchV = clamp01(+s.itch);
    const counting = H.phase === 'inhale' || H.phase === 'fever';
    const it = H.phase === 'inhale' ? 1 : H.phase === 'fever' || H.phase === 'sky' || H.phase === 'finale' ? 0 : H.itchV || 0;
    const p = Math.round(it * 100);
    if (p !== H.itch) {
      H.itch = p;
      wFill.style.transform = `translateY(${(96 - it * 84).toFixed(1)}px)`;
      txt(gPct, p + '%');
      gauge.dataset.lv = p >= 85 ? 3 : p >= 60 ? 2 : p >= 30 ? 1 : 0;
    }
    const mood = H.phase === 'inhale' ? 'puff' : H.phase === 'fever' || H.phase === 'sky' || H.phase === 'finale' ? 'joy' : p >= 60 ? 'itch' : 'calm';
    if (gauge.dataset.mood !== mood) gauge.dataset.mood = mood;
    if (s.phaseTime !== undefined) H.pt = +s.phaseTime || 0;
    if (counting) {
      const sec = Math.max(0, Math.ceil(H.pt || 0));
      if (sec !== H.sec) {
        H.sec = sec;
        txt(gBig, sec);
        cls(gauge, 'last', sec <= 5);
        bump(gBig, sec <= 5 ? 1.5 : 1.22, 320);
      }
    }
  }
  function setUps(u) {
    for (const id of UPGRADE_IDS) {
      const o = upEls[id], lv = Math.max(0, u[id] | 0);
      if (o.lv === lv) continue;
      const grew = o.lv >= 0 && lv > o.lv;
      o.lv = lv;
      o.pips.forEach((e, i) => e.classList.toggle('on', i < lv));
      o.e.classList.toggle('off', lv === 0);
      if (grew) bump(o.e, 1.6, 420);
    }
  }
  let carryN = 0;
  function setBucket(s) {
    if (s.soil !== undefined) {
      const p = Math.round(clamp01(+s.soil) * 100);
      if (p !== H.soil) {
        H.soil = p;
        soilFill.style.transform = `translateY(${(41 - p * 0.35).toFixed(1)}px)`;
        txt(soilPct, p >= 100 ? '满' : p + '%');
        cls(bucketEl, 'soilfull', p >= 100);
      }
    }
    if (s.slots) { H.usedN = Math.max(0, s.slots.used | 0); H.maxN = Math.max(1, s.slots.max | 0); }
    if (s.carry !== undefined) H.carry = Array.isArray(s.carry) ? s.carry : [];
    if (s.slots === undefined && s.carry === undefined) return;
    const list = H.carry || [], max = H.maxN || 3;
    let sig = max + '/' + (H.usedN | 0);
    for (const c of list) if (c) sig += '|' + c.name + ':' + c.value + ':' + c.weight;
    if (sig === H.carrySig) return;
    H.carrySig = sig;
    cells.textContent = '';
    let used = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      const t = typeOf(c), w = WEIGHT[c.weight] || WEIGHT[t && ITEMS[t].w] || WEIGHT.L;
      const span = Math.max(1, Math.min(w.size, max - used, 3));
      if (max - used <= 0) break;
      used += span;
      const e = h('div', 'cell full s' + span, t ? ico(t) : ico('star'), h('span', 'c-name', c.name || ''), h('b', 'c-val', money(c.value)));
      e.style.gridColumn = 'span ' + span;
      cells.append(e);
      if (i >= carryN) popIn(e, 0.4, 320);
    }
    carryN = list.length;
    // 没有明细但占了格子的，用灰格补上
    for (let i = used; i < max; i++) cells.append(h('div', i < (H.usedN | 0) ? 'cell busy' : 'cell'));
    cells.style.setProperty('--n', max);
    const u = Math.max(used, H.usedN | 0);
    txt(slotNum, u + '/' + max);
    cls(bucketEl, 'slotfull', u >= max);
  }
  function setAlert(s) {
    if (s.held !== undefined) H.held = !!s.held;
    if (s.buried !== undefined) H.buried = !!s.buried;
    if (s.wriggle !== undefined) H.wrig = Math.max(0, Math.min(3, Math.floor(+s.wriggle || 0)));
    if (s.wriggleKeys) H.wkeys = s.wriggleKeys;
    const st = H.held ? 'held' : H.buried ? 'buried' : '';
    if (st !== H.alert) {
      H.alert = st;
      show(alertEl, st);
      if (st) {
        alertEl.dataset.kind = st;
        txt(alertText, st === 'held' ? '你被铲起来了！' : '你被活埋了！');
        txt(alertTail, st === 'held' ? '挣脱' : '钻出来');
        renderKeys(alertKeys, H.wkeys || [st === 'held' ? 'Q' : 'Space']);
        popIn(alertEl);
      }
    }
    if (st && H.wrig !== H.wrigShown) {
      if (H.wrig > (H.wrigShown || 0)) shakeX(alertEl);
      H.wrigShown = H.wrig;
      alertPips.forEach((e, i) => e.classList.toggle('on', i < H.wrig));
    }
    if (!st) H.wrigShown = -1;
  }
  function setBag(s) {
    if (s.tips !== undefined) {
      const v = Math.round(+s.tips || 0);
      if (v !== H.tips) {
        if (H.tips != null && v > H.tips) { bump(tipBox, 1.14); bump(tipChip, 1.14); }
        H.tips = v; txt(tipNum1, yen(v)); txt(tipNum2, yen(v));
      }
    }
    if (s.dynamite !== undefined) {
      const v = Math.max(0, s.dynamite | 0);
      if (v !== H.dyn) {
        H.dyn = v;
        dynPips.forEach((e, i) => e.classList.toggle('on', i < v));
        cls(dynBox, 'none', !v);
        if (dynBadge) { txt(dynBadge, v); cls(dynBadge.parentNode, 'none', !v); }
      }
    }
  }
  let dynBadge = null;
  function setHud(s) {
    if (!s) return;
    if (s.money !== undefined) setMoney(s.money);
    setGoal(s);
    if (s.contract !== undefined) setDeal(s.contract);
    if (s.crave !== undefined) setCrave(s.crave);
    setGauge(s);
    if (s.upgrades) setUps(s.upgrades);
    setBucket(s);
    setBag(s);
    setAlert(s);
  }

  // ───────── 雷达 / 准星 ─────────
  const R = { ang: null, turn: 0, k: -1, d: -1 };
  function setRadar(o) {
    if (!o) { if (!radar.hidden) { radar.hidden = true; if (beepAnim) beepAnim.pause(); } return; }
    if (radar.hidden) {
      radar.hidden = false; R.ang = null;
      if (!beepAnim && radarDial.animate) beepAnim = radarDial.animate(RM.matches ? [{ opacity: 1 }, { opacity: 0.55 }] : [{ transform: 'scale(1.2)' }, { transform: 'scale(1)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 1000, iterations: Infinity });
      if (beepAnim) beepAnim.play();
    }
    const dist = Math.max(0, +o.dist || 0), ang = +o.ang || 0;
    // 展开角度，避免过 ±π 时指针倒转一圈
    if (R.ang === null || Math.abs(ang - R.ang) > 0.01) {
      let d = R.ang === null ? 0 : ang - R.ang;
      d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      R.turn = R.ang === null ? ang : R.turn + d;
      R.ang = ang;
      nRot.style.transform = `rotate(${R.turn.toFixed(3)}rad)`;
    }
    const k = Math.round(clamp01(1 - (dist - 1.5) / 20) * 20) / 20;
    if (k !== R.k) {
      R.k = k;
      radar.style.color = k < 0.5 ? `hsl(${195 - k * 2 * 147} 100% ${72 - k * 24}%)` : `hsl(${48 - (k - 0.5) * 2 * 42} 100% 60%)`;
      if (beepAnim) beepAnim.playbackRate = 0.7 + k * k * 4.3;
    }
    const near = dist < 2.2;
    cls(radar, 'near', near);
    txt(radarText, near ? '就在脚下！' : o.label || TIER_NAME[o.tier] || '有东西');
    const dd = near ? -1 : Math.round(dist);
    if (dd !== R.d) { R.d = dd; txt(radarDist, near ? '' : dd + 'm'); }
  }
  let cKind = 'none', cCharge = 0;
  function setCrosshair(kind, charge) {
    kind = kind || 'none';
    if (kind !== cKind) { cKind = kind; cross.dataset.kind = kind; }
    const c = clamp01(+charge || 0);
    if (Math.abs(c - cCharge) > 0.004 || (c !== cCharge && (c === 0 || c === 1))) {
      cCharge = c;
      cRing.style.strokeDashoffset = (100 - c * 100).toFixed(1);
      cRing.style.stroke = `hsl(${48 - c * 44} 100% 55%)`;
      cls(cross, 'charging', c > 0);
      cls(cross, 'maxed', c >= 0.99);
    }
  }

  // ───────── 商店 ─────────
  const shopCards = new Map();
  function makeShopCard(id, i) {
    const o = { el: null, key: h('span', 'key', String(i + 1)), name: h('b', 's-name'), desc: h('span', 's-desc'), pips: h('span', 'pips'), cost: h('span', 's-cost'), costT: h('b'), costI: h('span', 's-ci'), n: -1 };
    o.cost.append(o.costI, o.costT);
    o.el = btn('s-card', () => {
      if (o.maxed) { shakeX(o.el); return; }
      if (o.el.classList.contains('poor')) shakeX(o.el); else bump(o.el, 0.92, 180);
      on('onBuy', id);
    }, o.key, h('span', 's-ico', hasIco(id) ? ico(id) : ico('star')), o.name, o.desc, o.pips, o.cost);
    return o;
  }
  function setShop(s) {
    const open = !!(s && s.near !== false && Array.isArray(s.items) && s.items.length);
    if (shopEl.hidden === open) {
      shopEl.hidden = !open;
      if (open) {
        root.dataset.shop = '';
        anim(shopEl, [{ transform: 'translateY(2rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      } else delete root.dataset.shop;
    }
    if (!open) return;
    const ids = s.items.map((it) => it.id).join();
    if (shopRow._ids !== ids) {
      shopRow._ids = ids;
      shopRow.textContent = '';
      shopCards.clear();
      s.items.forEach((it, i) => { const o = makeShopCard(it.id, i); shopCards.set(it.id, o); shopRow.append(o.el); });
    }
    for (const it of s.items) {
      const o = shopCards.get(it.id);
      if (!o) continue;
      const max = it.max | 0, lv = it.level | 0, maxed = max > 0 && lv >= max;
      if (o.lv !== undefined && lv > o.lv) bump(o.el, 1.12, 320);
      o.lv = lv; o.maxed = maxed;
      txt(o.name, it.name ?? UPGRADES[it.id]?.name ?? it.id);
      txt(o.desc, it.desc ?? '');
      if (o.n !== max) { o.n = max; o.pips.textContent = ''; for (let i = 0; i < Math.min(max, 5); i++) o.pips.append(h('i')); o.plv = -1; }
      if (o.plv !== lv) { o.plv = lv; [...o.pips.children].forEach((e, i) => e.classList.toggle('on', i < lv)); }
      const kind = maxed ? 'max' : it.id === 'gacha' ? 'tip' : 'coin';
      if (o.kind !== kind) { o.kind = kind; o.costI.textContent = ''; if (!maxed) o.costI.append(ico(kind)); }
      txt(o.costT, maxed ? (it.id === 'dynamite' ? '带满了' : '满级') : num(it.cost));
      cls(o.el, 'poor', !maxed && it.afford === false);
      cls(o.el, 'maxed', maxed);
    }
  }

  // ───────── 结算大字 ─────────
  let megaTimer = 0;
  function sale(s) {
    s = s || {};
    const base = +s.base || 0, mult = s.mult == null ? 1 : +s.mult || 0, total = s.total == null ? base * mult : +s.total || 0;
    const lv = mult >= 5 ? 4 : mult >= 3 ? 3 : mult >= 2 ? 2 : 1;
    // 旧的缩成一行，最多 3 条；小铲的单子一开始就是小条，不抢你的大字
    if (!s.small) for (const c of [...sales.children]) if (!c._leaving) c.classList.add('mini');
    const live = [...sales.children].filter((c) => !c._leaving);
    for (let i = 2; i < live.length; i++) live[i].remove();

    const t = typeOf(s);
    const head = h('div', 'sa-head', h('span', 'sa-by', s.mine ? '你' : String(s.by || '有人')), h('span', 'sa-verb', '卖出'), t ? ico(t) : null, h('span', 'sa-name', String(s.name || '宝贝')), h('span', 'sa-base', yen(base)));
    const tags = h('div', 'sa-tags');
    const addTag = (n, v, c) => tags.append(h('span', 'sa-tag ' + (c || ''), n, v ? h('b', '', typeof v === 'number' ? (v > 0 ? '+' : '') + Math.round(v * 10) / 10 : String(v)) : null));
    for (const g of s.tags || []) if (g) addTag(String(g.name ?? ''), g.val);
    if (s.shiny) addTag('闪光', '×3', 'shiny');
    if (s.fever) addTag('鲸喷狂欢', '×' + FEVER_MULT, 'fever');
    const multEl = h('b', 'sa-mult', times(mult)), totalEl = h('b', 'sa-total', yen(base));
    const card = h('div', `sale lv${lv}${s.mine ? ' mine' : ''}${s.shiny ? ' shiny' : ''}`, head, tags.childElementCount ? tags : null, h('div', 'sa-sum', mult !== 1 && multEl, totalEl, lv === 3 && h('span', 'sa-word', hotWord(mult))));
    card.style.setProperty('--k', Math.min(1, 12 / ((mult !== 1 ? times(mult).length : 0) + yen(total).length)).toFixed(3));
    const eng = (s.engineers || []).filter(Boolean);
    if (eng.length) {
      const e = h('div', 'sa-eng', h('span', 'sa-engt', '修路工程费'));
      for (const g of eng.slice(0, 4)) e.append(h('span', 'sa-engn', h('span', 'n', String(g.name ?? '')), h('b', '', '+' + yen(g.amt))));
      if (eng.length > 4) e.append(h('span', 'sa-engn', `等 ${eng.length} 人`));
      card.append(e);
    }
    if (s.small) { card.classList.add('mini'); txt(totalEl, yen(total)); sales.append(card); popIn(card, 0.7, 200); setTimeout(() => leave(card), 2200); return; }
    sales.prepend(card);

    popIn(card, 0.5, 260);
    let d = 120;
    for (const g of tags.children) { anim(g, [{ transform: 'scale(0) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: d, easing: BOUNCE, fill: 'backwards' }); d += 90; }
    if (mult !== 1) anim(multEl, [{ transform: `scale(${1.6 + lv * 0.6}) rotate(${-lv * 4}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: d, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
    setTimeout(() => { if (card.isConnected) { roll(totalEl, base, total, yen, 380 + lv * 90); bump(totalEl, 1.08 + lv * 0.05, 420); } }, RM.matches ? 0 : d + 120);
    if (lv === 4) setTimeout(() => boom(mult), RM.matches ? 0 : d);
    setTimeout(() => leave(card), 2300 + d + lv * 380 + eng.length * 120);
  }
  function boom(mult) {
    if (root.dataset.over) return;
    for (const t of megaNum.children) txt(t, times(mult));
    for (const t of megaWord.children) txt(t, hotWord(mult));
    mega.hidden = false;
    for (const a of mega.getAnimations ? mega.getAnimations({ subtree: true }) : []) if (!(typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation)) a.cancel();
    anim(mega, [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { duration: 1350, fill: 'forwards' });
    anim(megaNum, [{ transform: 'scale(3.4) rotate(-16deg)' }, { transform: 'scale(.92) rotate(-5deg)', offset: 0.16 }, { transform: 'scale(1.05) rotate(-5deg)', offset: 0.24 }, { transform: 'scale(1) rotate(-5deg)', offset: 0.72 }, { transform: 'scale(.5) translateY(-60%) rotate(0)' }], { duration: 1350, easing: 'ease-out', fill: 'forwards' });
    anim(megaWord, [{ transform: 'scale(0) rotate(8deg)' }, { transform: 'scale(0) rotate(8deg)', offset: 0.2 }, { transform: 'scale(1.2) rotate(3deg)', offset: 0.32 }, { transform: 'scale(1) rotate(3deg)', offset: 0.4 }, { transform: 'scale(1) rotate(3deg)' }], { duration: 1350, fill: 'forwards' });
    clearTimeout(megaTimer);
    megaTimer = setTimeout(() => { mega.hidden = true; }, 1360);
  }

  // ───────── 小提示 / 横幅 / 小消息 ─────────
  const TOAST_ICO = { info: 'info', good: 'check', bad: 'alert', story: 'whale' };
  function toast(text, o) {
    if (text == null || text === '') return;
    o = o || {};
    const kind = TOAST_ICO[o.kind] ? o.kind : 'info', t = String(text);
    for (const e of toasts.children) {
      if (e._leaving || e._text !== t) continue;             // 重复的合并计数
      e._n++; e._cnt.hidden = false; txt(e._cnt, '×' + e._n);
      bump(e, 1.08); clearTimeout(e._timer); e._timer = setTimeout(() => leave(e), 2600);
      return;
    }
    const alive = [...toasts.children].filter((e) => !e._leaving);
    if (alive.length >= 3) alive[0].remove();
    const cnt = h('b', 't-cnt'); cnt.hidden = true;
    const e = h('div', 'toast ' + kind, h('span', 't-ico', ico(hasIco(o.icon) ? o.icon : TOAST_ICO[kind])), h('span', 't-text', t), cnt);
    e._text = t; e._n = 1; e._cnt = cnt;
    toasts.append(e);
    anim(e, [{ transform: 'translateX(-1.5rem) rotate(-3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: BOUNCE });
    e._timer = setTimeout(() => leave(e), o.ms || Math.max(2600, 1400 + t.length * 110));
  }

  const bq = [];
  let bCur = null;
  function banner(title, sub, o) {
    bq.push([title, sub, o || {}]);
    if (bq.length > 3) bq.shift();
    if (!bCur) nextBanner();
    else if (performance.now() - bCur.t0 > 1200) endBanner();       // 有人排队就提前收
    else { clearTimeout(bCur.timer); bCur.timer = setTimeout(endBanner, 1200 - (performance.now() - bCur.t0)); }
  }
  function nextBanner() {
    const n = bq.shift();
    if (!n) return;
    const [title, sub, o] = n;
    const tone = { bad: 'alarm', alarm: 'alarm', alert: 'alarm', danger: 'alarm', fever: 'fever', good: 'good', story: 'story', info: 'info' }[o.tone] || 'chapter';
    const tEl = h('div', 'bn-title', String(title ?? '')), sEl = sub ? h('div', 'bn-sub', String(sub)) : null;
    const el = h('div', 'banner ' + tone, h('div', 'bn-in', tEl, sEl));
    bannerSlot.append(el);
    root.dataset.banner = '';
    anim(el, [{ transform: 'scaleY(0)', opacity: 0 }, { transform: 'scaleY(1.06)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-out' });
    anim(tEl, [{ transform: 'translateX(-40vw)' }, { transform: 'translateX(1vw)', offset: 0.7 }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.1,.8,.3,1)' });
    if (sEl) anim(sEl, [{ transform: 'translateX(40vw)' }, { transform: 'translateX(-1vw)', offset: 0.7 }, { transform: 'none' }], { duration: 540, easing: 'cubic-bezier(.1,.8,.3,1)' });
    bCur = { el, t0: performance.now(), timer: setTimeout(endBanner, bq.length ? 1200 : +o.ms || 2800) };
  }
  function endBanner() {
    if (!bCur) return;
    clearTimeout(bCur.timer);
    const { el } = bCur;
    bCur = null;
    const a = anim(el, [{ transform: 'none', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0 }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    const done = () => { el.remove(); if (!bCur) { delete root.dataset.banner; nextBanner(); } };
    if (a) a.onfinish = done; else done();
  }

  function feed(text) {
    if (text == null || text === '') return;
    const e = h('div', 'f-line', String(text));
    feedEl.append(e);
    const alive = [...feedEl.children].filter((c) => !c._leaving);
    if (alive.length > 5) alive[0].remove();
    anim(e, [{ transform: 'translateX(1.5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    setTimeout(() => leave(e, 400), 6000);
  }

  // ───────── 对话条 ─────────
  const SP = { q: [], busy: false, timer: 0, who: null };
  function speech(lines, o) {
    o = o || {};
    if (lines == null || (Array.isArray(lines) && !lines.length)) { stopSpeech(); return; }
    for (const l of Array.isArray(lines) ? lines : [lines]) if (l != null && l !== '') SP.q.push({ t: String(l), who: o.who || '蛤总', ms: +o.ms || 0 });
    if (SP.q.length > 12) SP.q.splice(0, SP.q.length - 12);
    if (!SP.busy) nextSpeech();
  }
  function stopSpeech() {
    clearTimeout(SP.timer); SP.q.length = 0; SP.busy = false; SP.who = null;
    speechEl.hidden = true; delete root.dataset.speech;
  }
  function avatar(who) {
    if (who.includes('蛤')) return makeSvg('_frog', FROG, '0 0 96 100');
    if (who.includes('小铲')) return face(0x3ccf6d);
    if (/鲸|岛/.test(who)) return ico('whale');
    if (who.includes('鼠')) return ico('mole');
    return h('b', '', [...who][0] || '?');
  }
  function nextSpeech() {
    const n = SP.q.shift();
    if (!n) {
      SP.busy = false; SP.who = null; delete root.dataset.speech;
      const a = anim(speechEl, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(1rem)' }], { duration: 180 });
      if (a) a.onfinish = () => { if (!SP.busy) speechEl.hidden = true; }; else speechEl.hidden = true;
      return;
    }
    SP.busy = true;
    if (SP.who !== n.who || speechEl.hidden) {
      SP.who = n.who;
      spAvatar.textContent = ''; spAvatar.append(avatar(n.who));
      txt(spWho, n.who);
      speechEl.hidden = false; root.dataset.speech = '';
      anim(speechEl, [{ transform: 'translateY(2rem) scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: BOUNCE });
    }
    const ch = [...n.t], per = RM.matches ? 0 : 34, t0 = performance.now();
    const hold = n.ms || 1300 + ch.length * 105;
    let i = 0;
    cls(speechEl, 'talk', true);
    clearTimeout(SP.timer);
    const type = () => {
      i = per ? Math.min(ch.length, 1 + Math.floor((performance.now() - t0) / per)) : ch.length;   // 按时间算，掉帧也不拖慢
      txt(spText, ch.slice(0, i).join(''));
      if (i < ch.length) SP.timer = setTimeout(type, 34);
      else {
        cls(speechEl, 'talk', false);
        // 后面排队多就说快点
        SP.timer = setTimeout(nextSpeech, Math.max(700, (hold - (performance.now() - t0)) * (SP.q.length > 5 ? 0.6 : 1)));
      }
    };
    type();
  }

  // ───────── 操作提示 ─────────
  let hintId = null, hintKeyList = [];
  function renderKeys(box, keys) {
    box.textContent = '';
    let last = '';
    for (const k of keys || []) {
      const u = String(k).toUpperCase();
      if (touchOn && 'WASD'.includes(u)) { if (last === 'stick') continue; last = 'stick'; } else last = u;
      box.append(keycap(k, touchOn));
    }
  }
  function hint(id, text, keys) {
    if (id == null) { hintId = null; show(hintEl, false); return; }
    const isNew = id !== hintId;
    txt(hintText, text ?? '');
    const sig = (keys || []).join();
    if (isNew || hintEl._k !== sig || hintEl._touch !== touchOn) { hintEl._k = sig; hintEl._touch = touchOn; hintKeyList = keys || []; renderKeys(hintKeys, hintKeyList); }
    hintId = id;
    show(hintEl, true);
    if (isNew) popIn(hintEl, 0.8);
  }

  // ───────── 施工报告 ─────────
  let reportTimer = 0;
  function report(o) {
    clearTimeout(reportTimer);
    reportSlot.textContent = '';
    if (!o) return;
    const rows = (o.rows || []).filter(Boolean);
    const dense = rows.length > 4 || innerHeight <= 520 || (mqTall.matches && innerHeight <= 740);   // 小屏一行一台
    const list = h('div', 'rp-rows' + (dense ? ' many' : ''));
    rows.forEach((r, i) => {
      const aw = h('div', 'rp-aw');
      for (const a of r.awards || []) aw.append(h('span', '', String(a)));
      const st = [];
      if (r.dug != null) st.push(`挖 ${num(r.dug)} 方`);
      if (typeof r.best === 'number' ? r.best > 1 : r.best) st.push(r.best <= BEST_MULT ? '最高 ' + times(r.best) : '最贵 ' + money(r.best));
      const e = h('div', 'rp-row', face(r.color), h('div', 'rp-main', h('div', 'rp-top', h('span', 'rp-name', String(r.name ?? '')), h('b', '', money(r.earned))), aw.childElementCount ? aw : null, st.length ? h('div', 'rp-st', st.join(' · ')) : null));
      list.append(e);
      anim(e, [{ transform: 'translateX(-2rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 200 + i * 110, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
    });
    if (rows.length > 4) list.append(h('div', 'rp-more', touchOn ? `共 ${rows.length} 台，图鉴里看全部` : `共 ${rows.length} 台，按 Tab 看全部`));
    const bar = h('i');
    const card = h('div', 'report', h('div', 'rp-head', ico('trophy'), h('b', '', '施工报告'), o.shift != null && h('span', 'rp-shift', `第 ${o.shift} 班`)), list, o.next ? h('div', 'rp-next', h('span', '', '下一班'), String(o.next)) : null, h('div', 'rp-time', bar));
    reportSlot.append(card);
    anim(card, [{ transform: 'translateX(-110%) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,1.25,.4,1)' });
    if (bar.animate) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 8000, fill: 'forwards' });
    reportTimer = setTimeout(() => leave(card, 300), 8000);
  }

  // ───────── 图鉴面板 ─────────
  const cxGrid = h('div', 'cx-grid'), cxDeals = h('div', 'cx-deals'), cxPlayers = h('div', 'cx-players'), cxCount = h('span', 'cx-count');
  const codexEl = h('div', 'overlay codex', h('div', 'cx-card',
    h('div', 'cx-head', ico('book'), h('b', '', '挖宝图鉴'), cxCount, h('span', 'cx-key', h('span', 'key', 'Tab'), '关闭'), btn('xbtn cx-x', () => { if (touchOn) tap('codex'); else { codex(false); on('onCodexClose'); } }, ico('close'))),
    h('div', 'cx-body', h('div', 'cx-left', cxGrid), h('div', 'cx-right', h('div', 'cx-h', '任务板'), cxDeals, h('div', 'cx-h', '施工队'), cxPlayers))));
  codexEl.hidden = true;
  codexEl.querySelector('.cx-x').setAttribute('aria-label', '关闭');
  function codex(open, d) {
    if (codexEl.hidden === !!open) {
      codexEl.hidden = !open;
      if (open) popIn(codexEl.firstChild, 0.92, 200);
    }
    if (!open || !d) return;
    if (d.entries) {
      let sig = '', found = 0;
      for (const e of d.entries) { sig += `${e.type},${e.found ? 1 : 0},${e.count | 0},${e.bestKg || 0},${e.bestMult || 0};`; if (e.found) found++; }
      if (cxGrid._sig !== sig) {
        cxGrid._sig = sig;
        txt(cxCount, `${found} / ${d.entries.length}`);
        cxGrid.textContent = '';
        for (const e of d.entries) {
          const it = ITEMS[e.type] || {};
          const c = h('div', 'cx-item' + (e.found ? ' found t' + (it.tier || 1) : ''), h('span', 'cx-ico', ico(ITEMS[e.type] ? e.type : 'star')), h('b', 'cx-name', e.found ? String(e.name ?? it.name ?? '') : '？？？'));
          if (e.found) {
            c.append(h('span', 'cx-desc', String(e.desc ?? it.desc ?? '')));
            const st = h('div', 'cx-st');
            if (e.bestKg) st.append(h('span', '', '最重 ' + kg(e.bestKg)));
            if (e.bestMult) st.append(h('span', 'hot', times(e.bestMult)));
            c.append(st);
            if (e.count > 0) c.append(h('span', 'cx-n', '卖出 ' + num(e.count)));
          } else c.append(h('span', 'cx-desc', it.tier ? `还没挖到 · ${(TIER_NAME[it.tier] || '特殊').replace('矿', '')}` : '还没挖到'));
          cxGrid.append(c);
        }
      }
    }
    if (d.contracts) {
      const sig = JSON.stringify(d.contracts);
      if (cxDeals._sig !== sig) {
        cxDeals._sig = sig;
        cxDeals.textContent = '';
        for (const c0 of d.contracts) {
          if (!c0) continue;
          const c = typeof c0 === 'string' ? { text: c0 } : c0;
          const p = typeof c.prog === 'number' ? Math.round(clamp01(c.prog) * 100) + '%' : c.prog || '';
          cxDeals.append(h('div', 'cx-deal' + (c.done ? ' done' : ''), h('span', 'cx-tick', c.done ? ico('check') : null), h('span', 'cx-dt', String(c.text ?? '')), p && !c.done ? h('span', 'cx-dp', String(p)) : null, c.pay != null ? h('b', 'd-pay', money(c.pay)) : null));
        }
        if (!cxDeals.childElementCount) cxDeals.append(h('div', 'cx-empty', '暂时没有合同，先随便挖挖'));
      }
    }
    if (d.players) {
      const sig = JSON.stringify(d.players);
      if (cxPlayers._sig !== sig) {
        cxPlayers._sig = sig;
        cxPlayers.textContent = '';
        for (const p of d.players) {
          if (!p) continue;
          const lag = +p.ping || 0;
          cxPlayers.append(h('div', 'cx-pl', face(p.color), h('span', 'cx-pn', String(p.name ?? '')), p.bot ? h('span', 'cx-bot', '学徒') : lag > 0 ? h('span', 'cx-ping ' + (lag > 200 ? 'p3' : lag > 100 ? 'p2' : 'p1'), Math.round(lag) + 'ms') : null, h('b', '', yen(p.earned))));
        }
      }
    }
  }

  // ───────── 剧情大字 / 结局 ─────────
  const revealBox = h('div', 'rv-text');
  const revealEl = h('div', 'reveal', revealBox);
  revealEl.hidden = true;
  let revealTimer = 0;
  function setOver(v) { if (v) root.dataset.over = v; else delete root.dataset.over; }
  function reveal(text) {
    clearTimeout(revealTimer);
    if (!text) { revealEl.hidden = true; if (root.dataset.over === 'reveal') setOver(''); return; }
    revealBox.textContent = '';
    let n = 0;
    const ls = String(text).split('\n');
    const long = Math.max(...ls.map((l) => [...l].length));
    revealBox.style.setProperty('--len', Math.max(6, long));
    for (const line of ls) {
      const l = h('div', 'rv-line');
      for (const c of line) { const sp = h('span', '', c === ' ' ? '\u00a0' : c); sp.style.animationDelay = 700 + n * 130 + 'ms'; l.append(sp); n++; }
      n += 4;
      revealBox.append(l);
    }
    revealEl.hidden = false;
    setOver('reveal');
    revealEl.getAnimations?.().forEach((a) => a.cancel());
    anim(revealEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    revealTimer = setTimeout(() => {
      const done = () => { revealEl.hidden = true; if (root.dataset.over === 'reveal') setOver(''); };
      const a = anim(revealEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 900 });
      if (a) a.onfinish = done; else done();
    }, 700 + n * 130 + 2400);
  }

  const endRows = h('div', 'en-rows'), endStats = h('div', 'en-stats');
  let endReady = false;
  const endBtn = btn('big en-go', () => closeEnding(), ico('whale'), h('span', '', '继续飞（无尽模式）'));
  const endingEl = h('div', 'overlay ending', h('div', 'en-card', h('div', 'en-title', '收工！'), h('div', 'en-sub', '这座岛终于不痒了'), endStats, endRows, endBtn));
  endingEl.hidden = true;
  const STAT_LABEL = { earned: '总收入', money: '总收入', dug: '总挖土量', time: '用时', sales: '卖出宝贝', sold: '卖出宝贝', best: '最贵一单', bestMult: '最高倍率', shifts: '班次', shift: '班次', bestName: '最贵一单出自', sneeze: '喷嚏次数', sneezes: '喷嚏次数', flings: '抛投次数', throws: '抛投次数', buried: '活埋次数', players: '施工人数', contracts: '完成合同' };
  function statList(st) {
    if (!st) return [];
    if (Array.isArray(st)) return st.filter(Boolean).map((x) => (Array.isArray(x) ? [x[0], x[1]] : typeof x === 'string' ? ['', x] : [x.label ?? x.name ?? '', x.value ?? x.val ?? '']));
    return Object.entries(st).filter(([, v]) => v != null && v !== '' && typeof v !== 'object').map(([k, v]) => {
      if (typeof v === 'number') {
        if (k === 'time') v = `${Math.floor(v / 60)} 分 ${Math.floor(v % 60)} 秒`;
        else if (k === 'dug') v = num(v) + ' 方';
        else if (k === 'bestMult') v = times(v);
        else if (/earned|money|^best$/.test(k)) v = yen(v);
        else v = num(v);
      }
      return [STAT_LABEL[k] || k, v];
    });
  }
  function ending(o) {
    if (!o) { closeEnding(true); return; }
    endStats.textContent = ''; endRows.textContent = '';
    for (const [k, v] of statList(o.stats).slice(0, 8)) endStats.append(h('div', 'en-stat', h('b', '', String(v)), h('span', '', String(k))));
    (o.rows || []).filter(Boolean).forEach((r, i) => {
      const aw = h('div', 'rp-aw');
      for (const a of r.awards || []) aw.append(h('span', '', String(a)));
      const e = h('div', 'en-row', face(r.color), h('div', 'rp-main', h('div', 'rp-top', h('span', 'rp-name', String(r.name ?? '')), h('b', '', money(r.earned))), aw.childElementCount ? aw : null));
      endRows.append(e);
      anim(e, [{ transform: 'translateY(1.5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 400, delay: 700 + i * 250, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
    });
    endRows.classList.toggle('many', endRows.childElementCount > 4);
    endingEl.hidden = false;
    setOver('ending');
    popIn(endingEl.firstChild, 0.8, 420);
    endReady = false;
    setTimeout(() => { endReady = true; }, 900);           // 防止按着键误关
  }
  function closeEnding(silent) {
    if (endingEl.hidden) return;
    endingEl.hidden = true;
    if (root.dataset.over === 'ending') setOver('');
    if (silent !== true) on('onResume');
  }

  // ───────── 设置 / 暂停 / 连接中 ─────────
  function slider(label, key, min, max, step, fmt) {
    const out = h('span', 'st-val', fmt(settings[key]));
    const i = h('input', 'st-range');
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = settings[key];
    i.setAttribute('aria-label', label);
    const paint = () => i.style.setProperty('--p', ((i.value - min) / (max - min)) * 100 + '%');
    paint();
    i.addEventListener('input', () => { settings[key] = +i.value; txt(out, fmt(settings[key])); paint(); pushSettings(true); });
    return h('label', 'st-row', h('span', 'st-lab', label), i, out);
  }
  const pct = (v) => Math.round(v * 100) + '%';
  const invBtn = btn('st-tog', () => { settings.invert = !settings.invert; paintSet(); pushSettings(true); }, h('i'));
  invBtn.setAttribute('role', 'switch'); invBtn.setAttribute('aria-label', '反转上下视角');
  const qBtns = [['low', '省电'], ['mid', '标准'], ['high', '精美']].map(([q, t]) => { const b = btn('', () => { settings.quality = q; paintSet(); pushSettings(true); }, t); b._q = q; return b; });
  function paintSet() { invBtn.classList.toggle('on', settings.invert); invBtn.setAttribute('aria-checked', settings.invert); qBtns.forEach((b) => b.classList.toggle('on', b._q === settings.quality)); }
  const setPanel = h('div', 'p-panel st',
    slider('总音量', 'master', 0, 1, 0.05, pct), slider('音乐', 'music', 0, 1, 0.05, pct), slider('音效', 'sfx', 0, 1, 0.05, pct),
    slider('灵敏度', 'sens', 0.2, 3, 0.1, (v) => '×' + (+v).toFixed(1)),
    h('div', 'st-row', h('span', 'st-lab', '反转上下'), invBtn),
    h('div', 'st-row', h('span', 'st-lab', '画质'), h('span', 'st-seg', ...qBtns)));
  paintSet();

  const invLink = h('input', 'p-link'); invLink.readOnly = true; invLink.setAttribute('aria-label', '邀请链接');
  invLink.addEventListener('focus', () => invLink.select());
  const copyT = h('span', '', '复制链接');
  const copyBtn = btn('mini-btn', async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(invLink.value); ok = true; } catch {
      invLink.focus(); invLink.select();
      try { ok = document.execCommand('copy'); } catch { /* 只能手动复制 */ }
    }
    txt(copyT, ok ? '复制好了！' : '请手动复制'); bump(copyBtn, 1.08);
    setTimeout(() => txt(copyT, '复制链接'), 1800);
  }, ico('copy'), copyT);
  const invCode = h('div', 'p-code'), invOn = h('div', '', h('div', 'p-note', '把链接发给朋友，点开就能进工地'), invCode, invLink, copyBtn), invOff = h('div', 'p-note', '现在是单人工地。回到标题点「和朋友一起挖」，就能叫人来帮倒忙。');
  const invPanel = h('div', 'p-panel', invOn, invOff);
  const pauseNote = h('div', 'p-title', '停工休息');
  let pTab = null;
  function pauseTab(t) {
    pTab = pTab === t ? null : t;
    show(setPanel, pTab === 'set'); show(invPanel, pTab === 'inv');
    pSet.classList.toggle('sel', pTab === 'set'); pInv.classList.toggle('sel', pTab === 'inv');
    pauseEl.classList.toggle('open', !!pTab);
  }
  const pSet = btn('p-btn', () => pauseTab('set'), ico('gear'), '设置'), pInv = btn('p-btn', () => pauseTab('inv'), ico('friends'), '邀请朋友');
  const fullT = h('span', '', '全屏'), pFull = btn('p-btn', () => on('onFullscreen'), ico('full'), fullT, h('span', 'key', 'O'));
  const pBtns = h('div', 'p-btns',
    btn('p-btn go', () => on('onResume'), ico('shovel'), '继续挖'),
    btn('p-btn', () => { on('onRescue'); on('onResume'); }, ico('sos'), '救我！卡住了', h('span', 'key', 'R')),
    pInv, pSet, pFull,
    btn('p-btn', () => on('onQuit'), ico('home'), '回标题'));
  const pauseEl = h('div', 'overlay pause', h('div', 'p-card', h('div', 'p-head', pauseNote, btn('xbtn', () => closeSettings(), ico('close'))), h('div', 'p-body', pBtns, setPanel, invPanel)));
  pauseEl.querySelector('.xbtn').setAttribute('aria-label', '关闭');
  pauseEl.hidden = true; setPanel.hidden = true; invPanel.hidden = true; setPanel._s = invPanel._s = false;
  function setInvite(t) {
    let url = '';
    try {
      const u = new URL(location.href);
      if (t === '') url = '';
      else if (/^https?:\/\//i.test(t || '')) url = t;
      else if (t) { u.search = '?room=' + encodeURIComponent(t); u.hash = ''; url = u.href; } else if (/[?#&]room=/.test(u.href)) url = u.href;
    } catch { /* 非常规地址 */ }
    invOn.hidden = !url; invOff.hidden = !!url;
    if (!url) return;
    invLink.value = url;
    const m = /[?#&]room=([^&#]+)/.exec(url);
    let code = m ? m[1] : '';
    try { code = decodeURIComponent(code); } catch { /* 保持原样 */ }
    invCode.textContent = '';
    if (code) invCode.append(h('span', '', '房间号'), h('b', '', code));
    show(invCode, code);
  }
  function openSettings() { pauseEl.classList.add('only'); pTab = null; pauseTab('set'); txt(pauseNote, '设置'); pauseEl.hidden = false; popIn(pauseEl.firstChild, 0.9, 200); }
  function closeSettings() { if (pauseEl.classList.contains('only')) { pauseEl.hidden = true; pauseEl.classList.remove('only'); } else on('onResume'); }

  const connText = h('b', '', '正在连接工地…');
  const connEl = h('div', 'overlay conn', h('div', 'conn-card', h('div', 'conn-wheel', ico('tire')), connText, btn('mini-btn', () => on('onQuit'), '算了')));
  connEl.hidden = true;

  function setMode(m, text) {
    mode = m || 'none';
    root.dataset.mode = mode;
    if (mode === 'play') hideTitle();
    const p = mode === 'pause';
    if (p) {
      pauseEl.classList.remove('only');
      txt(pauseNote, '停工休息');
      setInvite(text);
      if (pauseEl.hidden) { pTab = 'x'; pauseTab('x'); popIn(pauseEl.firstChild, 0.88, 200); }
    }
    pauseEl.hidden = !p;
    if (mode === 'connecting') { txt(connText, text || '正在连接工地…'); if (connEl.hidden) popIn(connEl.firstChild, 0.9, 200); }
    connEl.hidden = mode !== 'connecting';
    if (mode !== 'play') closeChat();
    if (mode !== 'play' && touchOn) releaseTouch();
  }

  // ───────── 标题 ─────────
  const prof = { name: '', color: COLORS[0], hat: 'none' };
  const T = { hasSave: false, online: true, room: '', hats: ['none'] };
  const getProf = () => {
    const n = nameIn.value.trim().slice(0, 12);
    if (!n) nameIn.value = pick(NICKS);
    prof.name = n || nameIn.value;
    return { name: prof.name, color: prof.color, hat: prof.hat };
  };
  const profChanged = () => { prof.name = nameIn.value.trim(); on('onProfile', { ...prof }); };

  // Logo：SVG 文字（圆角粗描边），大眼睛跟着鼠标，铲斗吊着招牌
  const L1 = [['挖', 92, 172, -6], ['掘', 252, 164, 2], ['机', 414, 176, 5]], L2 = [['哪', 104, 292, -4], ['家', 212, 288, 2], ['强', 322, 290, -2]];
  const layer = (list, size, attr, dy = 0) => list.map(([c, x, y, r]) => `<text transform="translate(${x} ${y + dy}) rotate(${r})" font-size="${size}" ${attr}>${c}</text>`).join('');
  const inkA = `fill="${K}" stroke="${K}"`;
  const logoSvg = makeSvg('_logo', `<defs>
    <linearGradient id="ui-lg1" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="#ffdc5e"/><stop offset=".62" stop-color="#ffbe14"/><stop offset="1" stop-color="#ffa600"/></linearGradient>
    <linearGradient id="ui-lg2" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="#fff"/><stop offset="1" stop-color="#ffe9b8"/></linearGradient></defs>
    <g class="lg-arm"><path d="M452 172C458 116 478 66 528 40" stroke-width="46"/><path d="M452 172C458 116 478 66 528 40" stroke="#ffb800" stroke-width="29"/><path d="M461 160C468 118 486 78 520 54" stroke="#ffe08a" stroke-width="5"/>
      <path d="M526 38L590 78" stroke-width="38"/><path d="M526 38L590 78" stroke="#ffb800" stroke-width="22"/><circle cx="528" cy="40" r="15" fill="#fff" stroke-width="8"/><circle cx="528" cy="40" r="3.500" fill="${K}"/>
      <g class="lg-swing"><path d="M560 128L532 178M614 122L632 178" stroke-width="5"/><g transform="rotate(3 582 196)"><rect x="498" y="176" width="168" height="44" rx="9" ${inkA} stroke-width="7"/><rect x="503" y="181" width="158" height="34" rx="6" stroke="#ffb800" stroke-width="3"/><text x="582" y="206" font-size="22.500" letter-spacing="1.500" fill="#ffcf45" stroke="none" style="font-family:Arial,Helvetica,sans-serif">HOW TO DIG</text></g></g>
      <path d="M560 74l60-12 13 42c2 24-16 37-39 36-22-2-36-18-34-40z" fill="#ffb800" stroke-width="9"/><path d="M560 74l60-12 4 14-63 13z" fill="#ffdc7a" stroke-width="7"/><path d="M566 128l-11 18 20-6zM586 138l-2 20 18-12zM608 134l7 18 9-22z" fill="#fff" stroke-width="6"/></g>
    ${layer(L1, 152, inkA + ' stroke-width="40"')}${layer(L1, 152, inkA + ' stroke-width="40"', 13)}${layer(L2, 104, inkA + ' stroke-width="34"')}${layer(L2, 104, inkA + ' stroke-width="34"', 11)}
    ${layer(L1, 152, 'fill="#d97f00" stroke="#d97f00" stroke-width="7"', 8)}${layer(L1, 152, 'fill="url(#ui-lg1)" stroke="url(#ui-lg1)" stroke-width="6"')}
    ${layer(L2, 104, 'fill="#cdb884" stroke="#cdb884" stroke-width="2"', 6)}${layer(L2, 104, 'fill="url(#ui-lg2)" stroke="#fff" stroke-width="1.500"')}
    <g class="lg-eye"><circle cx="222" cy="22" r="29" fill="#fff" stroke-width="10"/><g class="lg-pu"><circle cx="222" cy="22" r="12.500" ${inkA}/><circle cx="227" cy="17" r="4" fill="#fff" stroke="none"/></g></g>
    <g class="lg-eye"><circle cx="282" cy="22" r="29" fill="#fff" stroke-width="10"/><g class="lg-pu"><circle cx="282" cy="22" r="12.500" ${inkA}/><circle cx="287" cy="17" r="4" fill="#fff" stroke="none"/></g></g>`, '-2 -16 684 348');
  const eyes = [...logoSvg.querySelectorAll('.lg-pu')];
  const logo = h('h1', 'logo', logoSvg);
  logo.setAttribute('aria-label', '挖掘机哪家强 How to Dig');

  const goT = h('b', '', '开挖'), goSub = h('span', 'big-sub');
  const goBtn = btn('big', () => { if (T.room && T.online) join(T.room); else on('onSolo', { ...getProf(), cont: T.hasSave }); }, h('span', 'big-ico', ico('shovel')), h('span', 'big-t', goT, goSub));
  const restartBtn = btn('restart', () => {
    if (!restartBtn._arm) {
      restartBtn._arm = true; txt(restartBtn, '真的要重开？存档会清空，再点一次确认'); restartBtn.classList.add('sure');
      restartBtn._tm = setTimeout(resetRestart, 3500);
      return;
    }
    resetRestart();
    const pr = getProf();
    T.hasSave = false;
    on('onNewGame', pr);
    on('onSolo', { ...pr, cont: false });
  }, '重新开始');
  function resetRestart() { clearTimeout(restartBtn._tm); restartBtn._arm = false; restartBtn.classList.remove('sure'); txt(restartBtn, '重新开始'); }

  const frT = h('b', '', '和朋友一起挖');
  const frBtn = btn('second', () => {
    if (T.room && T.online) { on('onSolo', { ...getProf(), cont: T.hasSave }); return; }
    toggleFriends();
  }, ico('friends'), frT);
  const codeIn = h('input', 't-in'); codeIn.placeholder = '房间号'; codeIn.autocomplete = 'off'; codeIn.spellcheck = false; codeIn.setAttribute('autocapitalize', 'characters'); codeIn.setAttribute('aria-label', '房间号'); codeIn.enterKeyHint = 'go';
  const codeVal = () => { const v = codeIn.value.trim(), m = /room=([^&#\s]+)/i.exec(v); return (m ? m[1] : v).replace(/[^0-9a-z_-]/gi, '').slice(0, 12).toUpperCase(); };
  const join = (code) => on('onJoinRoom', code, getProf());
  const tryJoin = () => { const c = codeVal(); if (c) join(c); else { shakeX(codeIn); codeIn.focus(); } };
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) tryJoin(); });
  codeIn.addEventListener('input', () => { if (/room=/i.test(codeIn.value)) codeIn.value = codeVal(); });
  const matchText = h('span', '', '随机组队'), matchBtn = btn('mini-btn', () => on('onMatch', getProf()), ico('horn'), matchText);
  const frOn = h('div', 'fr-on', btn('mini-btn yel', () => on('onCreateRoom', getProf()), ico('home'), '开一个新工地'), matchBtn, h('div', 'fr-or', '或者加入朋友的工地'), h('div', 'fr-join', codeIn, btn('mini-btn', tryJoin, '加入')));
  const offT = h('b', '', '联机需要先开服务器'), offHow = h('span', '', '在游戏目录运行 ', h('code', '', 'npm start'), '，用它给出的网址打开游戏，再把链接发给朋友。最多 8 台挖掘机一起挖。'), frOff = h('div', 'fr-off', offT, offHow);
  const frPanel = h('div', 'fr-panel', frOn, frOff);
  frPanel.hidden = true;
  function toggleFriends(v) {
    frPanel.hidden = v === undefined ? !frPanel.hidden : !v;
    frBtn.classList.toggle('sel', !frPanel.hidden); titleEl.classList.toggle('friends', !frPanel.hidden);
    if (!frPanel.hidden) anim(frPanel, [{ transform: 'translateY(-.6rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  }

  const nameIn = h('input', 't-in t-name'); nameIn.maxLength = 12; nameIn.placeholder = '给挖掘机起个名'; nameIn.autocomplete = 'off'; nameIn.spellcheck = false; nameIn.setAttribute('aria-label', '名字'); nameIn.enterKeyHint = 'done';
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) nameIn.blur(); });
  nameIn.addEventListener('change', profChanged);
  const diceBtn = btn('sqb', () => { let n; do n = pick(NICKS); while (n === nameIn.value); nameIn.value = n; anim(diceBtn.firstChild, [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 380, easing: 'ease-out' }); profChanged(); }, ico('dice'));
  diceBtn.setAttribute('aria-label', '随机名字');
  const profFace = h('span', 'pf-face'), hatName = h('span', 'pf-hatn'), profHat = h('span', 'pf-hat');
  const moreBtn = btn('pf-more', () => { const v = profEl.classList.toggle('open'); txt(moreBtn, v ? '好了' : '换装'); titleEl.classList.toggle('dress', v); }, '换装');
  const colorBtns = COLORS.map((c, i) => { const b = btn('sw', () => { prof.color = c; paintProf(); profChanged(); bump(profFace, 1.15); }); b.style.setProperty('--c', hex(c)); b.setAttribute('aria-label', '颜色 ' + (i + 1)); return b; });
  const hatBtns = Object.keys(HATS).map((id) => {
    const b = btn('hatb', () => {
      if (b.classList.contains('locked')) { shakeX(b); txt(hatName, '去商店扭蛋能抽到'); return; }
      prof.hat = id; paintProf(); on('onHat', id); profChanged(); bump(profHat, 1.3);
    }, ico('h_' + id));
    b._id = id; b.title = HATS[id].name; b.setAttribute('aria-label', HATS[id].name);
    return b;
  });
  const profEl = h('div', 'pf',
    h('div', 'pf-top', h('span', 'pf-ava', profFace, profHat), nameIn, diceBtn, moreBtn),
    h('div', 'pf-more-box', h('div', 'pf-colors', ...colorBtns), h('div', 'pf-lab', '帽子', hatName), h('div', 'pf-hats', ...hatBtns)));
  function paintProf() {
    profFace.textContent = ''; profFace.append(face(prof.color));
    profHat.textContent = ''; if (prof.hat !== 'none' && hasIco('h_' + prof.hat)) profHat.append(ico('h_' + prof.hat));
    colorBtns.forEach((b, i) => b.classList.toggle('on', COLORS[i] === prof.color));
    hatBtns.forEach((b) => { b.classList.toggle('on', b._id === prof.hat); b.classList.toggle('locked', !T.hats.includes(b._id)); });
    txt(hatName, HATS[prof.hat]?.name || '');
  }

  const keyRow = (ks, t) => h('span', 'kr', ...ks.map((k) => keycap(k, false)), h('span', '', t));
  const keysPc = h('div', 'ks pc', keyRow(['W', 'A', 'S', 'D'], '开车'), keyRow(['LMB'], '挖 / 铲起来'), keyRow(['RMB'], '按住蓄力，松开抛'), keyRow(['Space'], '撑臂跳'), keyRow(['Q'], '喇叭'), keyRow(['E'], '炸药'), keyRow(['Enter'], '聊天'), keyRow(['Tab'], '图鉴'));
  const keysTouch = h('div', 'ks tc', h('span', 'kr', makeSvg('_stick', STICK), h('span', '', '左边摇杆开车')), h('span', 'kr', ico('shovel'), h('span', '', '右边滑动转镜头，按钮挖和抛')));
  const gearBtn = btn('sqb t-gear', openSettings, ico('gear'));
  gearBtn.setAttribute('aria-label', '设置');
  const fullBtn = btn('sqb t-gear t-full', () => on('onFullscreen'), ico('full'));
  function setFullscreen(s) {   // 浏览器不支持（iPhone、嵌在别的网页里）就不显示
    fullBtn.hidden = pFull.hidden = legFull.hidden = !s.can; const t = s.on ? '退出全屏' : '全屏'; txt(fullT, t); fullBtn.setAttribute('aria-label', t); fullBtn.title = t;
    for (const b of [fullBtn, pFull]) b.querySelector('.ico').replaceWith(ico(s.on ? 'unfull' : 'full'));
  }
  const titleEl = h('div', 'title', h('div', 't-main', logo, h('div', 't-btns', goBtn, restartBtn, frBtn, frPanel)), profEl, h('div', 't-keys', keysPc, keysTouch), fullBtn, gearBtn, titleToasts);
  titleEl.hidden = true;

  let eyeRaf = 0, ex = 0, ey = 0;
  window.addEventListener('pointermove', (e) => {
    if (!titleOn) return;
    ex = e.clientX; ey = e.clientY;
    if (!eyeRaf) eyeRaf = requestAnimationFrame(() => {
      eyeRaf = 0;
      for (const p of eyes) {
        const b = p.parentNode.getBoundingClientRect(), dx = ex - b.left - b.width / 2, dy = ey - b.top - b.height / 2, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 60) * 11;
        p.style.transform = `translate(${(dx / d * k).toFixed(1)}px,${(dy / d * k).toFixed(1)}px)`;
      }
    });
  }, { passive: true });

  function resetPlay() {
    H.goalKey = null; H.peak = 0; H.money = null; H.earned = 0; H.tips = null; H.goalShown = null; H.carrySig = null; carryN = 0;
    sales.textContent = ''; toasts.textContent = ''; feedEl.textContent = ''; reportSlot.textContent = ''; moneyDelta.textContent = '';
    clearTimeout(reportTimer);
    bq.length = 0; if (bCur) { clearTimeout(bCur.timer); bCur.el.remove(); bCur = null; } delete root.dataset.banner;
    stopSpeech(); hint(null); setShop(null); setRadar(null); setCrosshair('none', 0); setAlert({ held: false, buried: false });
    codex(false); reveal(null); ending(null); mega.hidden = true;
    for (const id of [...labels.keys()]) floatLabel(id, null);
  }
  function showTitle(o) {
    o = o || {};
    const fresh = !titleOn;
    if (fresh) {
      resetPlay();
      titleOn = true;
      root.dataset.title = '';
      titleEl.hidden = false; toggleFriends(false); resetRestart(); profEl.classList.remove('open'); titleEl.classList.remove('dress'); txt(moreBtn, '换装');
      relayout();
      anim(logo, [{ transform: 'translateY(-3rem) rotate(-8deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,1.5,.4,1)' });
    }
    if (mode !== 'none') setMode('none');
    if (o.hasSave !== undefined) T.hasSave = !!o.hasSave;
    if (o.online !== undefined) T.online = !!o.online;
    if (o.roomFromUrl !== undefined) T.room = o.roomFromUrl ? String(o.roomFromUrl) : '';
    if (Array.isArray(o.hats)) T.hats = o.hats.includes('none') ? o.hats : ['none', ...o.hats];
    if (o.profile) {
      if (o.profile.name && document.activeElement !== nameIn) nameIn.value = String(o.profile.name).slice(0, 12);
      if (o.profile.color != null) { const c = parseInt(hex(o.profile.color).slice(1), 16); prof.color = c; }
      if (o.profile.hat) prof.hat = HATS[o.profile.hat] ? o.profile.hat : 'none';
    }
    if (!nameIn.value) nameIn.value = pick(NICKS);
    prof.name = nameIn.value;
    const viaRoom = T.room && T.online;
    txt(goT, viaRoom ? '加入工地' : T.hasSave ? '继续开挖' : '开挖');
    txt(goSub, viaRoom ? '房间 ' + T.room : T.hasSave ? o.saveText ?? goSub._t ?? '' : '一个人也能挖，自带学徒小铲');
    txt(frT, viaRoom ? '先自己挖' : '和朋友一起挖');
    restartBtn.hidden = !T.hasSave || !!viaRoom;
    frOn.hidden = !T.online; frOff.hidden = T.online;
    txt(offT, o.seeking ? '正在连接联机服务器……' : '联机需要先开服务器'); offHow.hidden = !!o.seeking;
    txt(matchText, o.lobby > 0 ? `随机组队（${o.lobby} 人在挖）` : '随机组队');
    if (T.room && !T.online) { T.auto = true; toggleFriends(true); } else if (T.auto) { T.auto = false; toggleFriends(false); }   // 探测到服务器后收起说明
    if (T.room) codeIn.value = T.room;
    paintProf();
    if (!settingsSent) { settingsSent = true; pushSettings(false); }
  }
  function hideTitle() {
    if (!titleOn) return;
    titleOn = false;
    delete root.dataset.title;
    titleEl.hidden = true;
    if (pauseEl.classList.contains('only')) { pauseEl.hidden = true; pauseEl.classList.remove('only'); }
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    relayout();
  }

  // ───────── 浮动标签（每帧调用） ─────────
  const labels = new Map(), pool = [];
  function floatLabel(id, x, y, text, c) {
    let L = labels.get(id);
    if (x == null || x !== x) {
      if (L) { labels.delete(id); L.el.style.display = 'none'; if (pool.length < 32) pool.push(L); else L.el.remove(); }
      return;
    }
    if (!L) {
      L = pool.pop();
      if (!L) { const i = h('span'); L = { el: h('div', 'lb', i), in: i, x: 0, y: 0, text: null, cls: null }; labelLayer.append(L.el); }
      L.x = NaN; L.text = L.cls = null;
      L.el.style.display = '';
      labels.set(id, L);
    }
    if (c !== undefined && c !== L.cls) { L.cls = c; L.in.className = c || 'name'; L.el.className = 'lb lb-' + (c || 'name'); L.text = null; }
    if (text !== undefined && text !== L.text) {
      const first = L.text === null;
      L.text = text;
      L.in.textContent = text == null ? '' : text;
      if (L.cls === 'mult') {
        const m = parseFloat(String(text).replace(/[^\d.]/g, '')) || 1;
        L.in.dataset.m = m >= 5 ? 3 : m >= 3 ? 2 : m >= 2 ? 1 : 0;
        bump(L.in, first ? 1.5 : 1.28, 200);
      } else if (first && L.cls !== 'name') popIn(L.in, 0.5, 200);
    }
    x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;
    if (x !== L.x || y !== L.y) { L.x = x; L.y = y; L.el.style.transform = `translate3d(${x}px,${y}px,0)`; }
  }

  // ───────── 触屏 ─────────
  const held = new Map();
  let stickPid = null, stickRect = null;
  const tap = (name) => { if (touchCb) { touchCb(name, true); touchCb(name, false); } };
  function releaseTouch() {
    for (const [n, b] of held) { b.classList.remove('down'); b._pid = null; if (touchCb) touchCb(n, false); }
    held.clear();
    endStick();
  }
  function tbtn(name, icon, label, extra) {
    const b = h('div', 'tb tb-' + name, ico(icon), h('span', '', label), extra);
    b.setAttribute('role', 'button'); b.setAttribute('aria-label', label);
    const up = (e) => {
      if (b._pid == null || e.pointerId !== b._pid) return;
      b._pid = null; held.delete(name); b.classList.remove('down');
      if (touchCb) touchCb(name, false);
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (b._pid != null) return;
      b._pid = e.pointerId;
      try { b.setPointerCapture(e.pointerId); } catch { /* 合成事件没有指针 */ }
      b._x = e.clientX; b._y = e.clientY; b._drag = false;
      held.set(name, b); b.classList.add('down');
      if (touchCb) touchCb(name, true);
    });
    // 按着「挖」「抛」拖动 = 转镜头瞄准，不用换手指
    if (name === 'dig' || name === 'fling') b.addEventListener('pointermove', (e) => {
      if (e.pointerId !== b._pid || !touchCb) return;
      const dx = e.clientX - b._x, dy = e.clientY - b._y;
      if (!b._drag && Math.hypot(dx, dy) < 7) return;
      if (b._drag) touchCb('look', { dx, dy });
      b._drag = true; b._x = e.clientX; b._y = e.clientY;
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    return b;
  }
  const knob = h('div', 'knob'), stick = h('div', 'stick', h('div', 'stick-base', knob));
  function moveStick(e) {
    const r = stickRect.width / 2;
    let x = (e.clientX - stickRect.left - r) / (r * 0.72), y = (e.clientY - stickRect.top - r) / (r * 0.72);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    knob.style.transform = `translate(${(x * 70).toFixed(0)}%,${(y * 70).toFixed(0)}%)`;
    if (l < 0.14) x = y = 0;
    if (touchCb) touchCb('stick', { x, y });              // 屏幕坐标：右 +x，下 +y
  }
  function endStick() {
    if (stickPid === null) return;
    stickPid = null; knob.style.transform = ''; stick.classList.remove('down');
    if (touchCb) touchCb('stick', { x: 0, y: 0 });
  }
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (stickPid !== null) return;
    stickPid = e.pointerId; stickRect = stick.firstChild.getBoundingClientRect(); stick.classList.add('down');
    try { stick.setPointerCapture(e.pointerId); } catch { /* 同上 */ }
    moveStick(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickPid) moveStick(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, (e) => { if (e.pointerId === stickPid) endStick(); });
  function touch(enabled, cb) {
    if (cb) touchCb = cb;
    enabled = !!enabled;
    if (enabled && !touchLayer.childElementCount) {
      dynBadge = h('b', 'tb-n', String(H.dyn ?? 0));
      touchLayer.append(stick, h('div', 'tbs',
        tbtn('dig', 'shovel', '挖'), tbtn('fling', 'fling', '抛'), tbtn('jump', 'jump', '跳'), tbtn('honk', 'horn', '喇叭'), tbtn('dynamite', 'dynamite', '炸药', dynBadge)));
      cls(dynBadge.parentNode, 'none', !(H.dyn > 0));
    }
    if (enabled === touchOn) return;
    if (!enabled) releaseTouch();
    touchOn = enabled;
    touchLayer.hidden = !enabled;
    if (enabled) root.dataset.touch = ''; else delete root.dataset.touch;
    if (hintId != null) renderKeys(hintKeys, hintKeyList);
    if (H.alert) { H.alert = null; setAlert({}); }
  }
  window.addEventListener('blur', () => { if (touchOn) releaseTouch(); });

  root.append(labelLayer, hud, mega, codexEl, revealEl, endingEl, titleEl, pauseEl, connEl);
  relayout();
  setBucket({ slots: { used: 0, max: 3 }, carry: [], soil: 0 });
  setUps({}); setBag({ tips: 0, dynamite: 0 }); setGauge({ itch: 0 }); setAlert({}); H.tips = null;
  paintProf();

  return {
    showTitle, hideTitle, setMode, setHud, setRadar, setCrosshair, setShop, sale, toast, banner, speech, hint, report, codex, reveal, ending, feed, floatLabel, touch,
    // 契约之外的补充
    openChat, closeChat, setPublic, setFullscreen, root,
    get typing() { const a = document.activeElement; return !!a && a.tagName === 'INPUT' && root.contains(a); },
    get settings() { return { ...settings }; },
    setQuality(q) { settings.quality = q; paintSet(); },   // 自动降画质后让面板显示实情（不存盘）
  };
}
