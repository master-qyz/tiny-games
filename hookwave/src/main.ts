import './i18n/boot'; // 必须最先：装词典
import './i18n/tables'; // 其次：换掉数据表里的字，然后才轮到用它们的模块
import { t } from './i18n';
import { Game } from './game/game';
import { createScreen } from './game/screen';
import type { QualityLevel } from './core/types';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, stage = $('game'), canvas = $<HTMLCanvasElement>('gl'), bootEl = $('boot'), bar = bootEl.querySelector<HTMLElement>('i')!, word = bootEl.querySelector<HTMLElement>('span')!;
const fail = (s: string) => { bootEl.classList.add('bad'); word.textContent = s; bootEl.querySelector('button')!.textContent = t('Reload'); };
const screen = createScreen({ stage, onchange: () => dispatchEvent(new Event('nd-screen')), onleave: () => { if (game.mode === 'cast' && !game.ui.modal) game.ui.open('pause'); } });
const P = new URLSearchParams(location.search);
const game = new Game(canvas, $('ui'), { set(k, s) { bar.style.transform = `scaleX(${k})`; if (s) word.textContent = `${s}…`; }, done() { bootEl.classList.add('gone'); setTimeout(() => bootEl.remove(), 1200); } });
Object.assign(globalThis as object, { __game: game, __screen: screen });
if (import.meta.env.MODE !== 'pages' && P.has('manual')) game.manual = true;
const q = P.get('q'), level = q && ['low', 'mid', 'high', 'ultra'].includes(q) ? (q as QualityLevel) : undefined;
game.start({ quality: level }).then(() => { (globalThis as { __ready?: boolean }).__ready = true; }, (e: unknown) => { console.error(e); fail(/webgl/i.test(String(e)) ? t("This browser can't do WebGL2. Try a newer one.") : t("That didn't start. Reload and try again.")); });
