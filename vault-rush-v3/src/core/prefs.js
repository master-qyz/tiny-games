// 这台设备自己的偏好：语言、音量、画质、震动……单独一个键，不进存档、不进存档码、不上云。
// 不 import 任何东西：i18n.js 要在所有模块写 L() 之前就知道语言，所以它得最先跑完
export const PREF_KEY = 'vault-rush-prefs-v3';
export const DEF = { lang: '', music: .6, sfx: .9, quality: 'auto', fps: false, tier: null, flex: null, shake: 1, rumble: 1, fullRun: false, look: 1, tapHold: false, cap: 0, sharp: 1, win: 'full', padOff: '' };
let box = null; try { box = globalThis.desktop?.prefs || globalThis.localStorage || null; } catch { /* 沙箱里连碰一下都会抛错：只活在内存里 */ }
/** 第一次来：只读前两版的音量和画质，绝不写它们 */
const old = () => { for (const k of ['vault-rush-save-v2', 'vault-rush-save-v1']) try { const s = JSON.parse(box.getItem(k))?.settings; if (s) return { music: s.music, sfx: s.sfx, quality: s.quality }; } catch { /* 那一份坏了就看下一份 */ } return {}; };
const P = { ...DEF };
if (box) { let p = null; try { p = JSON.parse(box.getItem(PREF_KEY)); } catch { /* 坏了就当没有 */ } p ||= old(); for (const k in DEF) if (p[k] !== undefined && p[k] !== null) P[k] = p[k]; } // 只认表里有的名字：老存档缺哪项，哪项就用默认
export const prefs = P;
export const setPref = (k, v) => { P[k] = v; try { box?.setItem(PREF_KEY, JSON.stringify(P)); } catch { /* 存不下就只管这一次 */ } };
