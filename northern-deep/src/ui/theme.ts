// 设计系统：色、字、缩放、设置。画布与样式表共用同一套色值（样式表里是同名变量）。
// 单位：全部尺寸用 rem，1rem = 10px × 界面缩放，由 applyScale() 写到 <html>；字号再乘 --fs（字号三档）。
import type { SchoolId } from '../core/types';
import type { Zone } from '../sim/fight/api';
import type { UiSettings } from './api';
import { clamp } from '../core/math';
import './theme.css';

export const C = {
  paper: '#f1f1ea', paper2: '#e3e5dc', ink: '#172125', ink2: '#43504f', ink3: '#6d7875',
  cin: '#c8361e', hot: '#ff6a47', sea: '#17707c', wave: '#7adfdc', gold: '#f2b838', pale: '#b7c6c6', qing: '#27b6b0',
};
/** 弦在五区里的颜色：松是褪色的灰，柔是素弦，正是海青，满是朱，崩是白热 */
export const ZONE: Record<Zone, { ch: string; col: string; name: string }> = {
  slack: { ch: '松', col: C.pale, name: '要脱钩了' }, loose: { ch: '柔', col: C.paper, name: '' }, sweet: { ch: '正', col: C.wave, name: '' },
  red: { ch: '满', col: C.hot, name: '伤弦' }, over: { ch: '崩', col: '#fff1dc', name: '快松手' },
};
export const SCHOOL: Record<SchoolId, { name: string; ch: string; col: string }> = {
  bengshan: { name: '崩山', ch: '崩', col: '#e2725b' }, liushui: { name: '流水', ch: '流', col: '#58b4d8' }, jinglei: { name: '惊雷', ch: '雷', col: '#b79cff' }, shuangtian: { name: '霜天', ch: '霜', col: '#a5dcf2' },
  bailin: { name: '百鳞', ch: '鳞', col: '#7fcf9a' }, chengfeng: { name: '乘风', ch: '风', col: '#a8d08d' }, tiangong: { name: '天工', ch: '工', col: '#d9b36a' }, zhiyin: { name: '知音', ch: '音', col: '#efa3bd' },
};
export const NOTES = ['宫', '商', '角', '徵', '羽'] as const;
export const NOTE_COL = ['#f2b838', '#7adfdc', '#a8d08d', '#ff8a63', '#c9d4ff'] as const;
export const BRUSH = '"ND Brush","ND Kai","Kaiti SC",STKaiti,KaiTi,serif', KAI = '"ND Kai","Kaiti SC",STKaiti,KaiTi,"PingFang SC","Microsoft YaHei",sans-serif';

const KEY = 'northern-deep.ui';
export const DEFAULTS: UiSettings = {
  vol: { master: 0.9, music: 0.7, sfx: 0.9, ambient: 0.8 }, quality: 'auto', slow: false, hold: false, calm: false, shake: true, shapes: false,
  font: 0, scale: 1, lefty: false, hints: 'half', latency: 0, mouseLean: false, haptic: true,
};
export function loadSettings(): UiSettings {
  const d: UiSettings = { ...DEFAULTS, vol: { ...DEFAULTS.vol }, calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches };
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<UiSettings>; return { ...d, ...s, vol: { ...d.vol, ...s.vol } }; } catch { return d; }
}
export function saveSettings(s: UiSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 隐私模式存不了，本次会话仍有效 */ } }

/** 视口信息：全部布局计算的唯一来源，尺寸变化时重算 */
export interface View { w: number; h: number; dpr: number; /** 1rem 的像素数 / 10 */ k: number; /** 矮屏（手机横屏） */ short: boolean; safe: { t: number; r: number; b: number; l: number } }
export function measure(root: HTMLElement, s: UiSettings): View {
  const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight, short = h < 500;
  const auto = short ? 1 : clamp(Math.min(w / 1280, h / 720), 1, 1.7), k = auto * s.scale;
  document.documentElement.style.fontSize = `${(10 * k).toFixed(3)}px`;
  root.style.setProperty('--fs', String([1, 1.13, 1.27][s.font]));
  root.classList.toggle('is-short', short); root.classList.toggle('is-calm', s.calm); root.classList.toggle('is-shapes', s.shapes); root.classList.toggle('is-lefty', s.lefty);
  const c = getComputedStyle(root), n = (p: string) => parseFloat(c.getPropertyValue(p)) || 0;
  return { w, h, dpr: Math.min(devicePixelRatio || 1, 2), k, short, safe: { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') } };
}
export const fontsReady = (): Promise<unknown> => Promise.all([document.fonts.load('40px "ND Brush"', '北冥有鱼'), document.fonts.load('16px "ND Kai"', '听弦')]).catch(() => 0);

/** 画布上的字与线都先垫一层墨，任何背景都读得清 */
export function inkText(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, w = 3, a = 0.62) {
  g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = `rgba(9,16,19,${a})`; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
}
export function inkLine(g: CanvasRenderingContext2D, p: Path2D, w: number, col: string, a = 0.5) {
  g.lineWidth = w + 3.2; g.strokeStyle = `rgba(9,16,19,${a})`; g.stroke(p); g.lineWidth = w; g.strokeStyle = col; g.stroke(p);
}
/** 画布按设备像素铺好，返回 css 像素坐标系的上下文 */
export function fit(c: HTMLCanvasElement, w: number, h: number, dpr: number): CanvasRenderingContext2D {
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = `${w}px`; c.style.height = `${h}px`;
  const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round'; return g;
}
