// 界面用的插画：都在 art/ 里，打包时并进同一个文件。这里换成短网址，给样式表和标签共用一份，免得同一张图塞好几遍。
import mark from './art/logo-zh.svg?raw';
// 样片里图鉴、脾气、花色、横幅那些画正式游戏不用，不打进包里（文件留着，省得两边对不上号）
const RAW = import.meta.glob<string>(['./art/*.webp', '!./art/logo*.webp', '!./art/f-{plain,double,feint,dive,skip}*.webp', '!./art/f-{huge,big,high1,high2,high3}.webp', '!./art/{boot,go,ribbon,tag,flag,wave,rush,s-high,s-plain,i-dex,i-fin,i-trick,i-skiff,i-leap}.webp'], { eager: true, import: 'default' });
const short = (s: string) => { const m = /^data:([^;]+);base64,(.*)$/.exec(s); if (!m) return s; try { const b = atob(m[2]!), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([a], { type: m[1] })); } catch { return s; } };
export const ART: Readonly<Record<string, string | undefined>> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), short(v)]));
export const img = (k: string, c = '') => `<img src="${ART[k] ?? ''}" alt="" draggable="false"${c ? ` class="${c}"` : ''}>`;
/** 样式表里用到的：挂成变量，别处写 var(--a-名字) */
const SKIN = ['dish', 'coil', 'hub', 'bar', 'float', 'whirl', 'fleck', 'buoy', 'knob', 'btn', 'btn-y', 'seg', 'seg-on', 'head', 'sea-l', 'sea-r', 'port', 'paper', 'board'], held: HTMLImageElement[] = [];
/** 给界面的根挂上图；再把要突然冒出来的几张先解好码，免得头一回出现时闪一下白 */
export const dress = (root: HTMLElement) => { for (const k of SKIN) root.style.setProperty(`--a-${k}`, `url("${ART[k] ?? ''}")`); for (const k in ART) if (/^(board|f-|whirl|fleck|head|btn|port|close|alang|dongci)/.test(k)) { const i = new Image(); i.src = ART[k]!; held.push(i); i.decode?.().catch(() => {}); } };
/** 游戏名。标志是会动的矢量图：字随浪微微起伏，水线一直往前流；系统开了「减弱动态效果」它自己就停。art/ 里另有英文版（logo-en.svg）和静态图（logo.webp），留着做宣传图、别的语言 */
export const NAME = '乘舟钓浪';
export const logo = () => `<h1 id="logo" aria-label="${NAME}">${mark}</h1>`;
