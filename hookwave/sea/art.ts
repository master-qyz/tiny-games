// 界面用的插画：都在 art/ 里，打包时并进同一个文件。这里换成短网址，给样式表和标签共用一份，免得同一张图塞好几遍。
const RAW = import.meta.glob<string>('./art/*.webp', { eager: true, import: 'default' });
const short = (s: string) => { const m = /^data:([^;]+);base64,(.*)$/.exec(s); if (!m) return s; try { const b = atob(m[2]!), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([a], { type: m[1] })); } catch { return s; } };
export const ART: Readonly<Record<string, string | undefined>> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), short(v)]));
export const img = (k: string, c = '') => `<img src="${ART[k] ?? ''}" alt="" draggable="false"${c ? ` class="${c}"` : ''}>`;
/** 鱼的插画，头都朝右，颜色跟海里那条对得上：脾气＋花色（f-plain2）。那一档还没画的，先用这种脾气平时的样子 */
export const fishArt = (t: string, coat = 0) => (ART[`f-${t}${coat}`] ? `f-${t}${coat}` : `f-${t}`);
/** 样式表里用到的：挂成变量，别处写 var(--a-名字) */
const SKIN = ['dish', 'coil', 'hub', 'bar', 'float', 'buoy', 'knob', 'go', 'btn', 'btn-y', 'ribbon', 'tag', 'seg', 'seg-on', 'flag', 'head', 'sea-l', 'sea-r', 'port', 'paper', 'board', 'wave', 'rush'], held: HTMLImageElement[] = [];
/** 给界面的根挂上图；再把要突然冒出来的几张先解好码，免得头一回出现时闪一下白 */
export const dress = (root: HTMLElement) => { for (const k of SKIN) root.style.setProperty(`--a-${k}`, `url("${ART[k] ?? ''}")`); for (const k in ART) if (/^(board|f-|flag|wave|rush|head|btn|port|close|tag)/.test(k)) { const i = new Image(); i.src = ART[k]!; held.push(i); i.decode?.().catch(() => {}); } };
/** 游戏名。art/ 里放一张透明底的 logo.webp（约 760×300）就自动换成图 */
export const NAME_BIG = '钓穿星辰', NAME_TOP = '钓鱼佬';
export const logo = () => `<h1 id="logo">${ART.logo ? `<img src="${ART.logo}" alt="${NAME_TOP}${NAME_BIG}" draggable="false">` : `<small>${NAME_TOP}</small><b>${NAME_BIG}</b>`}</h1>`;
