// 设计系统：色、字、缩放、断点、设置。画布与样式表共用同一套色值（样式表里是同名变量）。
// 单位：全部尺寸用 rem，1rem = 10px × 界面缩放，由 measure() 写到 <html>；字号再乘 --fs（字号三档）。
import type { RegionId, SchoolId } from '../core/types';
import type { Zone } from '../sim/fight/api';
import type { UiSettings } from './api';
import { clamp } from '../core/math';
import { REGIONS } from '../data/regions';
import { t } from '../i18n';
import './theme.css';

/** 画布用的色。色弱模式会就地改 volt / coral / aqua，所以每次画的时候现读，不要存到常量里 */
export const C = {
  ink: '#071427', ink2: '#0e2240', ink3: '#1b3559', foam: '#f5fbff', mute: '#9db4cc', coral: '#ff4d5e', sun: '#ffc933', aqua: '#1fe0d2', volt: '#d4ff3a', grape: '#7c5cff', slack: '#8fa3bd', live: '#3df0e0',
  // 下面是旧名，只为没重写完的 HUD 能编译；新代码不要用
  paper: '#f5fbff', paper2: '#d5e3f0', cin: '#ff4d5e', hot: '#ff4d5e', sea: '#1fe0d2', wave: '#1fe0d2', gold: '#ffc933', pale: '#8fa3bd', mackerel: '#1fe0d2',
};
const NORMAL = { coral: '#ff4d5e', aqua: '#1fe0d2', volt: '#d4ff3a' }, SHAPES = { coral: '#ff7a00', aqua: '#2f9bff', volt: '#ffffff' };
/** 弦在五区里的颜色与名字。形状与声音见 docs/UI.md §1 */
export const ZONE: Record<Zone, { ch: string; readonly col: string; name: string }> = {
  slack: { ch: '', col: C.slack, name: t('Slack|~tension') }, loose: { ch: '', col: C.foam, name: t('Easy|~tension') }, sweet: { ch: '', get col() { return C.aqua; }, name: t('Sweet|~tension') },
  red: { ch: '', get col() { return C.coral; }, name: t('Red|~tension') }, over: { ch: '', col: '#ffffff', name: t('Snap|~tension') },
};
export const SCHOOL: Record<SchoolId, { name: string; ch: string; col: string }> = {
  heavy: { name: t('Heavy|~style'), ch: '', col: '#ff7a2f' }, flow: { name: t('Flow|~style'), ch: '', col: '#3d9bff' }, volt: { name: t('Volt|~style'), ch: '', col: '#d4ff3a' }, frost: { name: t('Frost|~style'), ch: '', col: '#a8edff' },
  crew: { name: t('Crew|~style'), ch: '', col: '#2fd980' }, drift: { name: t('Drift|~style'), ch: '', col: '#ff7fce' }, rig: { name: t('Rig|~style'), ch: '', col: '#ffbe4a' }, remix: { name: t('Remix|~style'), ch: '', col: '#b08fff' },
};
/** 五个动作，次序同 sim 的 Note：收 放 倾 顿 静。glyph 是 rich() 里的占位名 */
export const ACTS = [
  { id: 'reel', name: t('REEL|~action'), col: '#ffc933' }, { id: 'give', name: t('GIVE|~action'), col: '#1fe0d2' }, { id: 'lean', name: t('LEAN|~action'), col: '#d4ff3a' }, { id: 'strike', name: t('STRIKE|~action'), col: '#ff8a63' }, { id: 'off', name: t('HANDS OFF|~action'), col: '#b79bff' },
] as const;
export const NOTES = ACTS.map((a) => a.name), NOTE_COL = ACTS.map((a) => a.col);
/** 画布的 font 只认具体字体名，所以在这里再写一份；中日韩交给系统最粗的字 */
const SYS = '"PingFang SC","Hiragino Sans","Apple SD Gothic Neo","Microsoft YaHei UI","Malgun Gothic","Noto Sans CJK SC",system-ui,sans-serif';
export const F = { hero: `"HW Logo","HW Logo P","Arial Black",${SYS}`, title: `"HW Head","HW Head P","Arial Narrow",${SYS}`, body: `"HW Body","HW Body P",${SYS}` };
export const BRUSH = F.title, KAI = F.body; // 旧名

const KEY = 'hookwave.ui';
export const DEFAULTS: UiSettings = {
  vol: { master: 0.9, music: 0.7, sfx: 0.9, ambient: 0.8 }, quality: 'auto', slow: false, hold: false, calm: false, shake: true, shapes: false,
  font: 0, scale: 1, lefty: false, hints: 'half', latency: 0, mouseLean: false, haptic: true, flashes: 'full', units: 'metric',
};
const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
export function loadSettings(): UiSettings {
  const calm = media('(prefers-reduced-motion: reduce)'), us = typeof navigator !== 'undefined' && /^en-US/i.test(navigator.language) && /^en/i.test(document.documentElement.lang); // 选了别的语言就用公制，哪怕浏览器是美式英文
  const d: UiSettings = { ...DEFAULTS, vol: { ...DEFAULTS.vol }, calm, flashes: calm ? 'soft' : 'full', units: us ? 'imperial' : 'metric' };
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<UiSettings>; return { ...d, ...s, vol: { ...d.vol, ...s.vol } }; } catch { return d; }
}
export function saveSettings(s: UiSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 隐私模式存不了，本次会话仍有效 */ } }

/** 五档：phone 844×390 · small 960×540 · pad 1180×820 · desk 1440×900 · xl 1920×1080 */
export type Bp = 'phone' | 'small' | 'pad' | 'desk' | 'xl';
export const BPS: Bp[] = ['phone', 'small', 'pad', 'desk', 'xl'];
export const bpOf = (w: number, h: number): Bp => (h < 480 ? 'phone' : w < 1100 || h < 640 ? 'small' : w < 1320 ? 'pad' : w < 1760 ? 'desk' : 'xl');
/** 视口信息：全部布局计算的唯一来源，尺寸变化时重算 */
export interface View { w: number; h: number; dpr: number; /** 1rem 的像素数 / 10 */ k: number; /** 矮屏（手机横屏），等于 bp === 'phone' */ short: boolean; bp: Bp; safe: { t: number; r: number; b: number; l: number } }
export function measure(root: HTMLElement, s: UiSettings): View {
  const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight, bp = bpOf(w, h), short = bp === 'phone', html = document.documentElement;
  const auto = short ? clamp(w / 780, 0.88, 1.1) : clamp(Math.min(w / 1280, h / 720), 1, 1.7), k = auto * s.scale;
  html.style.fontSize = `${(10 * k).toFixed(3)}px`;
  root.style.setProperty('--fs', String([1, 1.13, 1.27][s.font]));
  for (const b of BPS) root.classList.toggle('bp-' + b, b === bp);
  root.classList.toggle('is-cjk', /^(zh|ja|ko)/.test(html.lang)); root.classList.toggle('is-short', short); root.classList.toggle('is-big', s.font > 1); root.classList.toggle('is-calm', s.calm); root.classList.toggle('is-shapes', s.shapes); root.classList.toggle('is-lefty', s.lefty);
  root.style.setProperty('--flash', s.flashes === 'full' ? '1' : s.flashes === 'soft' ? '.25' : '0'); // 界面里的闪白一律乘它
  Object.assign(C, s.shapes ? SHAPES : NORMAL); C.cin = C.hot = C.coral; C.sea = C.wave = C.mackerel = C.aqua;
  const c = getComputedStyle(root), n = (p: string) => parseFloat(c.getPropertyValue(p)) || 0;
  return { w, h, dpr: Math.min(devicePixelRatio || 1, 2), k, short, bp, safe: { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') } };
}

/** 每片海一个主色：弦、标题牌、焦点都用它。九个互相认得出，对墨底对比都 ≥4.5，也不撞 coral（主按钮、危险） */
const LIVE: Record<RegionId, 'shallow' | 'horizon' | 'a' | 'b'> = { sunny: 'shallow', stacks: 'shallow', ember: 'horizon', rustwater: 'a', voltage: 'a', neon: 'a', aurora: 'a', hush: 'b', skysea: 'b' };
export const seaCol = (r: RegionId) => REGIONS[r].pal[LIVE[r]];
export function setSea(root: HTMLElement, r: RegionId) {
  const p = REGIONS[r].pal, s = root.style; C.live = seaCol(r); s.setProperty('--live', C.live);
  for (const k of ['shallow', 'deep', 'zenith', 'horizon', 'a', 'b'] as const) s.setProperty('--sea-' + k, p[k]);
}
export const fontsReady = (): Promise<unknown> => Promise.all(['900 40px "HW Logo"', '900 40px "HW Head"', '800 24px "HW Head"', '500 16px "HW Body"', '700 16px "HW Body"'].map((f) => document.fonts.load(f, 'Hookwave'))).catch(() => 0);

/** 画布上的字与线都先垫一层墨，任何背景都读得清 */
export function inkText(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, w = 3.5, a = 0.85) {
  g.lineJoin = 'round'; g.lineWidth = w * 2; g.strokeStyle = `rgba(7,20,39,${a})`; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
}
export function inkLine(g: CanvasRenderingContext2D, p: Path2D, w: number, col: string, a = 0.85) {
  g.lineWidth = w + 7; g.strokeStyle = `rgba(7,20,39,${a})`; g.stroke(p); g.lineWidth = w; g.strokeStyle = col; g.stroke(p);
}
/** 画布按设备像素铺好，返回 css 像素坐标系的上下文 */
export function fit(c: HTMLCanvasElement, w: number, h: number, dpr: number): CanvasRenderingContext2D {
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = `${w}px`; c.style.height = `${h}px`;
  const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round'; return g;
}
