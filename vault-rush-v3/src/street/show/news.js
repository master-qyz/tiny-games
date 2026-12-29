// 头版那一段（四秒上下）：报纸转着飞到眼前，拍的就是刚打完的这一单；停一会儿自己飞去钉在布告栏上，不用点。点一下就直接钉上去。
// 默认导出 news(home) → 一段演出。排在结算后面第一个；只有拍新店、拍面馆的那两种等揭完幕再出。照片在 press.js 里搭，一帧搭一样；拍在画主画面之前，看不出来。
import '../ui/paper.css';
import * as THREE from 'three';
import { boxOf } from '../../core/screen.js';
import { easeInOut, h, lerp } from '../../core/util.js';
import { HEAD } from '../../data/headlines.js';
import { FIXED } from '../../data/town.js';
import { publish } from '../../game/news.js';
import { darkroom } from '../press.js';
import { PH, drawPaper, keep, readOut, small } from '../ui/paper.js';

const STILL = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, LATE = new Set(['site', 'noodle']), STAY = 3, FIRST = 2.4; // 停几秒：标题和下面那句念得完；头一回那期字少、前面演得多，短一点
/** 布告栏上那格的正中和上沿（世界坐标） */
const FRONT = (() => { const [x, z, y] = FIXED.board.at, c = Math.cos(y), s = Math.sin(y), at = (px, py, pz) => new THREE.Vector3(x + px * c + pz * s, py, z - px * s + pz * c); return { mid: at(-.47, 1.5, .06), top: at(-.47, 1.5 + 1.075 / 2, .06), side: at(-.47 + .43, 1.5, .06) }; })();
const back = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // 冲过一点再弹回来

export default function news(home) {
  const ed = home?.news; if (!ed) return null; let S = {}; const stay = home.first ? FIRST : STAY;
  /** 报纸这一刻在哪：px 离屏幕正中多远、sx sy 几倍大、r 转几圈 */
  const put = (px, py, sx, sy, r, dim) => { if (!S.c) return; S.c.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)}) rotate(${r.toFixed(3)}turn)`; S.el.style.setProperty('--k', dim.toFixed(3)); };
  /** 布告栏那格在屏幕上：离正中几像素、多大 */
  const spot = (cam, W, H) => { const f = (v) => { const p = v.clone().project(cam); return [p.x * W / 2, -p.y * H / 2]; }, m = f(FRONT.mid), t = f(FRONT.top), s = f(FRONT.side); return { x: m[0], y: m[1], h: Math.hypot(t[0] - m[0], t[1] - m[1]) * 2, w: Math.hypot(s[0] - m[0], s[1] - m[1]) * 2 }; };
  const pin = (x) => { if (!home.issue || home.issue === ed) publish(x.save(), ed); if (S.pinned) return; S.pinned = true; x.town?.paper?.(S.page || drawPaper(ed, S.photo || null, 1)); };
  return {
    id: 'news', pri: home.first || LATE.has(ed.shot || HEAD[ed.id]?.shot) ? 40 : 5, secs: stay + 1.6, items: [], live: STILL, // 减少动态效果：不转不飞，静静停够时间
    async run(x) {
      const host = globalThis.document?.querySelector('.st'), E = x.cam?.e; let done; S = { shot: new Promise((ok) => { done = ok; }) }; S.done = done; x.cam?.to('board', STILL ? 0 : .7); if (!host || !E) { pin(x); return; }
      S.it = darkroom({ engine: E, scene: x.scene, town: x.town, light: x.light, folk: x.folk }, ed); x.audio?.play('paperflip', { vol: .5 }); await x.on(S.shot, 2.5); await document.fonts?.ready; if (x.cut()) return;
      S.page = drawPaper(ed, S.photo || null, 1); S.c = drawPaper(ed, S.photo || null, Math.min(2, (globalThis.devicePixelRatio || 1) * 1.15), small(Math.min(innerWidth - 16, (innerHeight - 20) * .8))); S.c.setAttribute('role', 'img'); S.c.setAttribute('aria-label', readOut(ed)); S.el = h('div.np', { 'aria-live': 'polite' }, S.c); put(0, 0, .02, .02, -2, 0); host.append(S.el);
      if (STILL) put(0, 0, 1, 1, -.006, 1); else { x.audio?.play('whoosh', { vol: .8 }); await x.tween(.62, (k) => { const s = Math.max(.02, back(k)); put(0, (1 - k) * -60, s, s, lerp(-2.004, -.006, k), k); }, (k) => 1 - (1 - k) ** 3); x.audio?.play('stampdown', { vol: .7 }); }
      x.folk?.crowd('laugh', { where: [-6.6, 2.6], radius: 6, secs: 2, but: ['player'] }); if (STILL) return void (await x.on(new Promise((ok) => { S.go = ok; }), STAY + 1)); await x.wait(stay + (ed.also ? .7 : 0));
      const W = innerWidth, H = innerHeight, t = spot(x.camera, W, H), b = boxOf(S.c), k1 = t.h / (b.height || PH), kw = t.w / (b.width || 1); x.audio?.play('whoosh', { vol: .5, rate: 1.2 });
      await x.tween(.42, (k) => put(t.x * k, t.y * k - Math.sin(k * Math.PI) * H * .05, lerp(1, kw, k), lerp(1, k1, k), lerp(-.006, .003, k), 1 - k), easeInOut); pin(x); S.el.remove(); x.audio?.play('stampseal', { vol: .6 }); x.fx?.emit('dust', FRONT.mid, 6, { speed: 1, up: .5, size: .35 }); await x.wait(home.first ? .1 : .35);
    },
    /** 搭布景、拍照。这里在画主画面之前 */
    frame(dt, x) { if (!S.it || !S.done) return; const q = S.it.next(); if (!q.done) return; S.it = null; try { S.photo = keep(ed, q.value()); } catch (e) { console.warn('头版照片没拍成', e); } S.done(); S.done = null; },
    input(down) { if (down) S.go?.(); },
    settle(x) { pin(x); S.it?.return(); S.el?.remove(); S = { pinned: true }; },
  };
}
