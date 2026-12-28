// 全街一张招牌图集：招牌、卷帘门、告示、海报都画在这一张上，边画边算 uv。字体晚到了就把用到它的那几格重画；换级、换头版只传动过的那一格。
import * as THREE from 'three';
import { FONT, fontCss, fontsFor, fontState } from '../core/fonts.js';
import { Z } from '../i18n.js';

let said = null; // 正在画的这一格写了哪些字
/** 以米为单位写字（画布已经缩放到米）。maxW 放不下就缩小 */
export function text(g, s, x, y, maxW, size, color, { stroke = null, sw = 0, sp = 0, font = FONT.display, weight = 400, align = 'center' } = {}) {
  said?.push(s); g.save(); g.translate(x, y); const K = 100; g.scale(1 / K, 1 / K); g.textAlign = align; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = sp * K + 'px';
  const set = (px) => { g.font = `${weight} ${px}px ${font}`; }; set(size * K); const m = g.measureText(s).width - sp * K; if (m > maxW * K) set((size * K * maxW * K) / m);
  g.lineJoin = 'round'; const dx = align === 'center' ? (sp * K) / 2 : 0; if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw * K; g.strokeText(s, dx, 0); } g.fillStyle = color; g.fillText(s, dx, 0); g.restore();
}
/** 竖着写：中文一字一格，英文整行转过来 */
export function vtext(g, s, x, y0, y1, size, color, o) {
  if (/[^\x00-\x7f]/.test(s)) return [...s].forEach((c, i) => text(g, c, x, y0 + ((y1 - y0) * (i + 0.5)) / s.length, size * 1.2, size, color, o));
  g.save(); g.translate(x, (y0 + y1) / 2); g.rotate(Math.PI / 2); text(g, s, 0, 0.02, y1 - y0, size, color, o); g.restore();
}
/** 几行字居中排在 (x, y) 周围，lh 行高 */
export const lines = (g, list, x, y, maxW, size, color, lh = 1.12, o) => list.forEach((s, i) => text(g, s, x, y + (i - (list.length - 1) / 2) * size * lh, maxW, size, color, o));

export class Atlas {
  constructor(renderer, w = 2048, h = 2048, ppm = 84) {
    this.r = renderer; this.w = w; this.h = h; this.ppm = ppm; this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.g = this.c.getContext('2d'); this.x = 4; this.y = 4; this.row = 0; this.memo = new Map(); this.dirty = new Set(); this.late = new Set(); this.up = false;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.tex.userData.shared = true;
    fontCss.then((on) => on && !this.gone && this.refont());
  }
  /** 占一格并画上：key 名字，wm hm 多少米，draw(g, 宽, 高) 用米画，k 清晰倍数。画过的直接给 [左, 上, 右, 下]；谁用谁拿着，块拆掉时 free */
  put(key, wm, hm, draw, k = 1) {
    const old = this.memo.get(key); if (old) { old.use++; return old.uv; } const p = 4, w = Math.ceil(wm * this.ppm * k), h = Math.ceil(hm * this.ppm * k);
    if (this.x + w + p > this.w) { this.x = 4; this.y += this.row + p; this.row = 0; }
    if (this.y + h > this.h) { // 放不下了：找一格没人用、又装得下的，挑最小的那个顶掉
      let q = null; for (const e of this.memo.values()) if (!e.use && e.W >= w && e.H >= h && (!q || e.W * e.H < q.W * q.H)) q = e; if (!q) { console.warn('老街图集满了', key); return [0, 1, 0.001, 0.999]; }
      this.memo.delete(q.key); this.dirty.delete(q); this.late.delete(q); return this._cell(key, q.x, q.y, w, h, wm, hm, draw, q.W, q.H);
    }
    const x = this.x, y = this.y; this.x += w + p; this.row = Math.max(this.row, h); return this._cell(key, x, y, w, h, wm, hm, draw, w, h);
  }
  _cell(key, x, y, w, h, wm, hm, draw, W, H) { const e = { key, x, y, w, h, W, H, wm, hm, draw, use: 1, uv: [(x + 1) / this.w, 1 - (y + 1) / this.h, (x + w - 1) / this.w, 1 - (y + h - 1) / this.h] }; this.memo.set(key, e); this.paint(e); return e.uv; }
  /** 一块拆掉了：它用过的格子各少一个人用。画面留着，下次还要就省得重画 */
  free(keys) { for (const k of keys) { const e = this.memo.get(k); if (e && e.use) e.use--; } }
  paint(e) {
    const g = this.g; g.save(); g.translate(e.x, e.y); g.beginPath(); g.rect(-2, -2, e.w + 4, e.h + 4); g.clip(); g.scale(e.w / e.wm, e.h / e.hm); g.clearRect(0, 0, e.wm, e.hm); said = []; try { e.draw(g, e.wm, e.hm); } finally { e.text = said.join(''); said = null; } g.restore(); this.dirty.add(e);
    if (e.text && (!fontState.css || !document.fonts?.check('40px ' + FONT.face, e.text))) this.late.add(e);
  }
  /** 换掉一格的内容（头版、橱窗、车名） */
  redraw(key, draw) { const e = this.memo.get(key); if (!e) return; if (draw) e.draw = draw; this.paint(e); this.flush(); }
  /** 字体到了：把当时没赶上的重画。最多等 ms 毫秒 */
  async refont(ms = 9000) { if (!this.late.size) return; const list = [...this.late]; await fontsFor([...list.map((e) => e.text), Z('金')], ms); if (this.gone) return; for (const e of list) { this.late.delete(e); this.paint(e); } this.flush(); }
  /** 动过的格子传给显卡：第一次、或者动了很多格，整张传；平时一格一格传 */
  flush() {
    if (!this.dirty.size) return; if (!this.up || this.dirty.size > 8) { this.tex.needsUpdate = true; this.up = true; this.dirty.clear(); return; }
    for (const e of this.dirty) { const w = e.w + 4, h = e.h + 4, c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(this.c, e.x - 2, e.y - 2, w, h, 0, 0, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.r.copyTextureToTexture(t, this.tex, null, new THREE.Vector2(e.x - 2, this.h - (e.y - 2) - h)); t.dispose(); }
    this.dirty.clear();
  }
  dispose() { this.gone = true; this.tex.dispose(); this.memo.clear(); }
}
