// 老街外壳用的镜头，在 street/cam.js 上补两件事：
//   面板开着时的总览：不硬装整条街，窄窄一条里硬装就得退到雾里去，楼全没了。放宽要跟着“算总览”走，不能只在量屏幕那一刻做：从某家店的近景切回总览不会再量一遍屏幕。
//   竖着拿手机的近景：按宽度取景，上下许裁；离得最多 FAR 米，再要装得多就把镜头张大，不往后退（退了就进雾、就被牌坊和路牌挡住）；还是被挡就再凑近一步。
import * as THREE from 'three';
import { SHOTS } from '../../data/town.js';
import { StreetCam, hidden } from '../cam.js';

/** 近景从多远拍，由远到近挨个试；镜头最多张多大（度） */
const DIST = [20, 15, 14, 11, 8.5], WIDE = 68, IN = 9.2, /* 牌坊在这条线外头：镜头退到外面，柱子和路牌就挤进画面 */ _e = new THREE.Vector3(), _a = new THREE.Vector3();
/** 空白处 r 太窄时，中心不变，当它宽一些、高一些。W H 是整块屏幕 */
export const widen = (r, W, H) => { const k = W > H * 1.05, w = k ? Math.max(r.w, r.h * 1.7) : r.w, h = k ? r.h : Math.max(r.h, H * .62); return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }; };
/** 竖屏的一个近景改成什么样：[{ …机位, fov }]，由远到近 */
export function closer(shot, W, H, rect, max = DIST[0]) {
  const o = { ...shot, ...shot.tall }; delete o.tall; const half = Math.max(o.w * .94 / Math.max(40, rect.w), o.h * .5 / Math.max(40, rect.h)) * H / 2, far = half / Math.tan((o.fov * Math.PI) / 360); // 要装下上下各几米；照原来的镜头得退多远
  const out = [far, ...DIST].filter((d) => d <= Math.min(far, max)).map((d) => ({ ...o, w: .01, h: (half * 2 * Math.max(40, rect.h)) / H, fov: (Math.atan(half / d) * 360) / Math.PI })).filter((s) => s.fov <= WIDE); return out.length ? out : [{ ...o, w: .01, h: (half * 2 * Math.max(40, rect.h)) / H, fov: WIDE }];
}

export class ShellCam extends StreetCam {
  _pose(shot) {
    const r = this.rect, tall = this.H > this.W * 1.05; if (shot === 'over') { if (!r) return super._pose(shot); this.rect = widen(r, this.W, this.H); try { return super._pose(shot); } finally { this.rect = r; } }
    const s = typeof shot === 'string' ? SHOTS[shot] : shot; if (!tall || s.pos || s.fov < 20 || s === SHOTS.tonight) return super._pose(shot);
    const full = !r || r.h > this.H * .8, van = full && Math.hypot(s.look[0] + 4.2, s.look[2] - 7.2) < 1; // 整块屏幕都是街的时候，车放低一点，少露一片空地
    let best = null, low = 99; const more = this.tall?.() || []; for (const c of closer(van ? { ...s, pitch: s.pitch * .5, w: Math.min(s.w, 7.4) } : s, this.W, this.H, r || { w: this.W, h: this.H }, van ? 14 : undefined)) { const p = super._pose(c), n = hidden(this._eye(p, _e), _a.set(p.x, p.y, p.z), s.w * .3, more, Math.max(1, s.h * .3)) + (s.look[2] < IN - 2 ? Math.min(.9, Math.max(0, _e.z - IN) * .3) : 0); if (n < low - .2) { low = n; best = p; } if (n < .25) break; }
    if (full) best.oy -= this.H * (van ? .1 : .04); return best;
  }
}
