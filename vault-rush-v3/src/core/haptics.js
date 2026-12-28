// 震动：挂在音效名上。音效响一下，手柄（或安卓手机）跟着震一下，静音时照样震；玩法代码不用到处写调用。
// 新音效谁加谁在自己的 sfx*.js 里补一行 HAPTIC，不补就不震。界面音（click hover tab open close）不震
import { prefs } from './prefs.js';
import { RUMBLE } from '../data/tune/input.js';
import { focus } from './focus.js';
import { HAPTIC as KIT } from '../audio/sfxKit.js';
import { HAPTIC as STREET } from '../audio/sfxStreet.js';
import { HAPTIC as SPECIAL } from '../audio/sfxSpecial.js';
import { HAPTIC as STORY } from '../audio/sfxStory.js';
import { HAPTIC as RELIC } from '../audio/sfxRelic.js';

let STAGE = {}; try { STAGE = import.meta.glob(['../heist/chase/stageSound.js'], { eager: true, import: 'HAPTIC' }); } catch { /* node 里没有 glob */ } // 追逐的声音自带一份，合进来以后才有这个文件
/** 音效名 → [重马达 0–1, 轻马达 0–1, 毫秒] */
export const TABLE = {
  // 轻点
  pickup: [0, .18, 30], cash: [0, .18, 30], gold: [.12, .25, 45], sack: [.25, .2, 60], lockspin: [0, .12, 18], board: [.3, .2, 90],
  // 确认
  unload: [.15, .3, 50], lockopen: [.1, .45, 90], unlock: [.1, .45, 90], hoop: [.2, .6, 120], stamp: [.35, .2, 70], stepdone: [.35, .2, 70],
  // 出错
  lockfail: [.35, .1, 110], deny: [.35, .1, 110], goldwobble: [.12, .12, 60], goldfall: [.6, .5, 220],
  // 撞击
  bump: [.3, .1, 70], kick: [.7, .3, 130], doorbang: [.7, .3, 130], hit: [.8, .5, 180], slap: [.8, .5, 180], grabbed: [.8, .5, 180], smash: [.4, .7, 160], glass: [.4, .7, 160], drill: [.15, .3, 40], cut: [.15, .3, 40],
  // 大事
  alarm: [.5, .5, 350], explode: [1, .8, 420], crash: [.9, .4, 260], ram: [1, .5, 320], spike: [.6, .6, 250], heartbeat: [.35, 0, 80], nitro: [.3, .5, 300], nearmiss: [0, .4, 60], bust: [.8, .3, 500],
  // 道具
  hammer: [.9, .5, 260], catchpaw: [.4, .3, 110], boing: [.3, .2, 90], cablecut: [.5, .4, 150], airhorn: [.1, .5, 180], capeflap: [.15, .3, 60], bungee: [.15, .3, 60], stampseal: [.35, .2, 70], whistle1: [0, .3, 50],
  ...KIT, ...STREET, ...SPECIAL, ...STORY, ...RELIC, ...Object.assign({}, ...Object.values(STAGE)),
};
/** 没有对应音效的地方直接叫手感名。rumble 每 90 毫秒叫一次就连成一片 */
export const FEEL = { tap: [0, .2, 30], tick: [0, .12, 18], pop: [.2, .6, 120], big: [.8, .7, 420], thud: [.6, .15, 110], rumble: [.25, 0, 100] };
const LOOP = { drill: 90, cutting: 90, winch: 160 }, HUM = { drill: TABLE.drill, cutting: TABLE.cut, winch: [.1, .1, 60] }; // 钻、割、绞盘是循环音：响着的时候按这个节奏补

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, droid = /android/i.test(globalThis.navigator?.userAgent || '');
const last = new Map(), now = () => performance.now(); let input = null, till = 0, force = 0;
/** 'off' | 'weak' | 'full'。存的是 0、0.5、1（没动过）、2（自己挑的强）：系统里要求“少动”的人，没动过就按弱算 */
export const level = () => { const r = prefs.rumble; return !r ? 'off' : r === 2 || (r === 1 && !calm) ? 'full' : 'weak'; };
const power = () => ({ off: 0, weak: RUMBLE.weak, full: 1 })[level()];
/** 有东西可震的设备才在设置里出现这一项 */
export const canRumble = () => !!input?.pad?.on || (droid && !!navigator.vibrate);

function buzz(key, [hard, soft, ms], vol = 1) {
  const p = power(), t = now(); if (!p || !input || (last.get(key) ?? -1e9) > t - RUMBLE.gap) return; last.set(key, t);
  const a = Math.min(1, hard * vol) * p, b = Math.min(1, soft * vol) * p, w = Math.max(a, b);
  if (input.device === 'pad') { const m = input.pad.motor(); if (!m || (t < till && w < force)) return; till = t + ms; force = w; m.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b })?.catch?.(() => {}); } // 同时只留最强的一个
  else if (droid && input.device === 'touch' && hard >= RUMBLE.big) try { navigator.vibrate?.(Math.round(ms * a)); } catch { /* 有的浏览器要先点过一下 */ }
}
/** 音效响的时候 audio 叫它；表里没有的名字不震 */
export const fire = (name, vol = 1) => { const v = TABLE[name]; if (v && vol > 0) buzz(name, v, Math.min(1.2, vol)); };
export const feel = (name, vol = 1) => { const v = FEEL[name]; if (v) buzz('~' + name, v, vol); };
/** 循环音每帧叫一次 */
export const hum = (name, level) => { const gap = LOOP[name]; if (gap && level > .05 && now() - (last.get(name) ?? -1e9) >= gap) buzz(name, HUM[name], .5 + level * .5); };
export const stop = () => { till = 0; input?.pad?.motor()?.reset?.()?.catch?.(() => {}); };
/** input 自己会来登记；main 建好 audio 以后叫一次 bind({ audio })。audio 自己会叫 onplay 就用它的；还不会就在外面包一层 */
export function bind({ input: i, audio }) {
  if (i) input = i; if (!audio) return; focus.bind({ sound: (n) => audio.play(n === 'tick' ? 'tick' : 'hover', { vol: .7 }) });
  if ('onplay' in audio) { audio.onplay = fire; return; }
  if (audio._felt || !audio.constructor?.prototype?.play) return; audio._felt = true; const { play, loop } = audio;
  audio.play = function (n, o) { fire(n, o?.vol); return play.call(this, n, o); }; audio.loop = function (n, l, o) { hum(n, l); return loop.call(this, n, l, o); };
}
export const haptics = { bind, fire, feel, hum, stop, canRumble, level };
