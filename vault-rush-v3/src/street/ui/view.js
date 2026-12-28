// 面板开着时的街景镜头：总览不硬装整条街，窄窄一条里硬装就得退到雾里去，楼全没了。
// 放宽要跟着“算总览”走，不能只在量屏幕那一刻做：从收藏页、从某家店的近景切回总览，都不会再量一遍屏幕。
import { StreetCam } from '../cam.js';

/** 空白处 r 太窄时，中心不变，当它宽一些、高一些。W H 是整块屏幕 */
export const widen = (r, W, H) => { const k = W > H * 1.05, w = k ? Math.max(r.w, r.h * 1.7) : r.w, h = k ? r.h : Math.max(r.h, H * .62); return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }; };

export class ShellCam extends StreetCam {
  _pose(shot) { const r = this.rect; if (shot !== 'over' || !r) return super._pose(shot); this.rect = widen(r, this.W, this.H); try { return super._pose(shot); } finally { this.rect = r; } }
}
