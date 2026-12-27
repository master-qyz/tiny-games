// 断路追逐的局内界面：铃响后几秒、还能挡一下、指路大字、两个出口的标记、“扑上车”和“差一点”。
// 挂在正式版 Hud 的实例上（hud.js 只在 if (TRIAL) 里叫 dressHud 一声）：先照常更新，再补上追逐这一层。
import * as THREE from 'three';
import { h } from '../core/util.js';
import { boxOf } from '../core/screen.js';
import { icon } from '../ui/icons.js';
import css from './stage.css?inline';

const V = /* @__PURE__ */ new THREE.Vector3(), Q = { x: 0, y: 0, z: 0 };
const STILL = () => !!matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const anim = (el, k, ms, easing = 'ease-out') => el.animate(k, { duration: STILL() ? 1 : ms, easing });
/** 大字条的话：断了哪里 → 图标、文字 */
const CUE = { front: ['lock', '正门封死了，', '走侧窗！'], vault: ['lock', '圆门封死了，', '走左边小门！'], open: ['route', '侧窗开了，', '那边没人守！'] };

export function dressHud(H) {
  const S = H.S, E = H.e, R = H.root; if (!document.getElementById('tc-css')) { const s = document.createElement('style'); s.id = 'tc-css'; s.textContent = css; document.head.append(s); }
  const pin = (cls, ic) => { const el = h('div.hh-edge.' + cls, { hidden: true }, h('i.hpt'), icon(ic), h('b')); el._pt = el.firstChild; return el; };
  E.clock.prepend((E.tcl = h('small.tc-cl', '铃响了 · 快撤')));
  E.stat.append((E.shd = h('div.tc-shd', { hidden: true }, icon('vest'), (E.shdT = h('span', '还能挡一下')))));
  R.append((E.tcw = pin('tcw', 'route')), (E.tcg = pin('tcg', 'siren')), (E.cue = h('div.tc-cue', { hidden: true })), (E.lines = h('div.tc-lines')), (E.close = h('div.tc-close', { hidden: true })));
  R.classList.add('tc', 'tc-nog'); H.tc = new StageHud(H);
  // 倒计时牌：铃一响就归追逐管，只换这一处写数字的入口
  const F = H.flip, set = F.set; F.set = (t, plus) => { if (!H.tc.clock(F)) set.call(F, t, plus); };
  const up = H.update; H.update = (dt) => { up.call(H, dt); H.tc.late(dt); };
}

class StageHud {
  constructor(H) { this.H = H; this.S = H.S; this.face = 0; this.cueT = 0; this.big = false; this.nog = true; this.inn = false; this.shd = -1; this.p = { x: 0, z: 0 }; this.rb = 0; this.avoid = [[H.e.cue, 1.6], [H.e.radio, 2.5], [H.e.clock, 1.5]]; }
  get C() { return this.S.chase; }
  /** 铃响后几秒，精确到十分之一：秒数蹦得快，人才急。满一百秒就交还给原来的钟 */
  clock(F) {
    const C = this.C, s = C?.stage.mode && this.S.alarm ? C.since : -1, f = s < 0 || s >= 99.95 ? 0 : s < 10 ? 1 : 2, E = this.H.e;
    if (f !== this.face) { this.face = f; E.clock.classList.toggle('tc-on', f > 0); F.plus = F.fine = undefined; if (f) F.el.className = 'fcs num tenth' + (f === 2 ? ' tc-two' : ''); }
    if (!f) return false; const d = Math.floor(s * 10 + 1e-6); if (f === 2) F.a.set(String((d / 100) | 0)); F.b.set(String(((d / 10) | 0) % 10), false); F.t.set(String(d % 10), false); return true;
  }
  late(dt) {
    const S = this.S, H = this.H, E = H.e, C = this.C; if (!C) return; const live = S.phase === 'play', run = live && !!C.stage.mode && S.alarm;
    const nog = !(S.greed() > 1.001); if (nog !== this.nog) { this.nog = nog; H.root.classList.toggle('tc-nog', nog); }
    // 盾：抱着镇店货才看得到
    const it = S.player.held?.item, sh = it && (it.trophy || it.type === 'trophy') ? (C.shieldLeft > 0 ? 1 : 2) : 0; if (sh !== this.shd) { const was = this.shd; this.shd = sh; E.shd.hidden = !sh; if (sh) { E.shd.classList.toggle('used', sh === 2); E.shdT.textContent = sh === 2 ? '挡过了' : '还能挡一下'; if (was === 1 && sh === 2) H.kick(E.shd, 'loss'); else H.kick(E.shd, 'pop'); } }
    if (this.cueT > 0 && (this.cueT -= dt) <= 0) { const a = anim(E.cue, [{ opacity: 1 }, { opacity: 0, translate: '-50% -12px' }], 220); a.onfinish = () => { if (this.cueT <= 0) E.cue.hidden = true; }; }
    if (H._mt === 0.2) { // 刚量过一遍界面：大字条也要避开；对讲机那行加重，出口标记最爱往它上面压；人头顶留一条，飘字（“货替你挡了一下”）在那儿冒
      this.rb = E.radio.hidden ? 0 : boxOf(E.radio).bottom; for (const [el, k] of this.avoid) if (!el.hidden) { const r = boxOf(el); H.rects.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 6, k]); }
      const b = H.body, x = (b[0] + b[2]) / 2; H.rects.push([x - 84, b[1] - 58, x + 84, b[3] + 60, 0.8]);
    }
    const ck = H.ckB; if (!E.radio.hidden) H.ckB = Math.max(ck, this.rb + 40); this._marks(dt, run, C); H.ckB = ck; this._key(C, live); // 对讲机说话时标记整排往下让，手机上那一行窄，光靠左右躲不开
  }
  /** 出口标记。红标等人离那个出口十七米内才亮：再远它只能贴在画面边上，看着像守在眼前这道闸门上。脚印要走的那个出口还远时，绿标指脚印前面一段路，红标亮了就让给红标，两个挤在一起反而看不懂（窗在墙那头，直指过去会把人带进死角） */
  _marks(dt, run, C) {
    const S = this.S, H = this.H, E = H.e, P = S.player, z0 = S.grid.front.z, inn = run && C.t > 0 && P.pos.z > z0 + 0.4; if (inn !== this.inn) { this.inn = inn; H.root.classList.toggle('tc-in', inn); }
    if (!inn || P.grab || C.phase === 'leap') { E.tcw.hidden = E.tcg.hidden = true; return; }
    const X = C.stage.exit, g = C.guarded, paws = C.stage.paws; if (g && X[g] && paws.on && Math.hypot(X[g].x - P.pos.x, X[g].z - P.pos.z) < 17) this._pin(E.tcg, X[g].x, X[g].z, 3.7, '有人守', dt); else E.tcg.hidden = true;
    if (!paws.on) { E.tcw.hidden = true; return; } const w = X.window, d = Math.hypot(w.x - P.pos.x, w.z - P.pos.z);
    if (g !== 'window' && d < 11) this._pin(E.tcw, w.x, w.z, 3.7, '走这边', dt); else if (d > 7 && (g !== 'window' || E.tcg.hidden)) { paws.ahead(9, this.p); H._edge(E.tcw, this.p.x, this.p.z, 0.3, '走这边', E.tcw.lastChild, dt); } else E.tcw.hidden = true;
  }
  /** 出口在画面顶上露不全时，标记竖直往下挪，尖角仍指着出口。正式版的算法会连左右一起往画面中间收，红标就收到脚印上去了 */
  _pin(el, x, z, y, label, dt) {
    const H = this.H, en = this.S.engine, cam = this.S.camera, top = Math.max(H.lay === 'p' ? 152 : H.lay === 's' ? 92 : 128, H.ckB + 30, H.ban ? H.ban + 40 : 0) - 28; let py = y, pz = z, n = 0;
    en.project(V.set(x, py, pz), cam, Q); while (Q.y < top && n++ < 40) { if (py > 0.6) py = Math.max(0.5, py - 0.6); else pz += 0.4; en.project(V.set(x, py, pz), cam, Q); }
    const qx = Q.x, qy = Q.y, was = el._a; H._edge(el, x, pz, py, label, el.lastChild, dt, true); if (el._a !== was) el._b = null;
    if (pz === z || qx < 40 || qx > en.w - 40) { if (el._b) { el._a = null; el._b = null; } return; }
    en.project(V.set(x, 1, z), cam, Q); const b = Math.atan2(Q.y - qy, Q.x - qx).toFixed(2); if (b !== el._b) { el._b = b; el._pt.style.transform = `rotate(${b - 0.7854}rad)`; }
  }
  /** 大键：能扑的时候写“扑上车”。规则那边给的是“上车”（好借它的面包车图标），这里只换字，不动按键自己记的状态，免得每帧来回改 */
  _key(C, live) {
    const el = this.S.input.tb.action, on = live && C.canLeap && el._t === '上车'; if (on === this.big) return; this.big = on; el.classList.toggle('tc-leap', on); if (on) el.children[2].textContent = '扑上车'; else if (el._t) el.children[2].textContent = el._t.split('\n')[0];
  }
  /** 指路大字，secs 秒后自己收 */
  cue(k, secs = 3.4) {
    const E = this.H.e, c = CUE[k]; if (!c) return; E.cue.replaceChildren(icon(c[0]), h('span', c[1], h('em', c[2]))); E.cue.hidden = false; this.cueT = secs; this.H._mt = 0; // 马上重量一遍，标记好让开它
    anim(E.cue, [{ scale: 1.9, opacity: 0, rotate: '-4deg' }, { scale: 0.94, opacity: 1, rotate: '1deg', offset: 0.5 }, { scale: 1.04, rotate: '0deg', offset: 0.75 }, { scale: 1 }], 330);
  }
  /** 扑进车厢。near：差一点就被抓 */
  leap(near, bonus) {
    const E = this.H.e, el = E.close; this.cueT = 0; E.cue.hidden = true; el.className = 'tc-close' + (near ? '' : ' plain'); const b = h('b', near ? '差一点！' : '扑上车！'), s = h('span', bonus ? '镇店货' : '好险', bonus ? h('em', '+5%') : ''); el.replaceChildren(b, s); el.hidden = false;
    anim(b, [{ scale: 3.2, rotate: '-24deg', opacity: 0 }, { scale: 0.86, rotate: '-3deg', opacity: 1, offset: 0.3 }, { scale: 1.12, rotate: '-7deg', offset: 0.5 }, { scale: 1, rotate: '-5deg' }], 460, 'cubic-bezier(.2, .8, .3, 1)');
    if (near) { const k = s.animate([{ scale: 0.2, opacity: 0, translate: '0 -26px' }, { scale: 1.25, opacity: 1, translate: '0 4px', offset: 0.6 }, { scale: 1, opacity: 1, translate: '0 0' }], { duration: STILL() ? 1 : 380, delay: STILL() ? 0 : 330, easing: 'ease-out', fill: 'backwards' }); k.id = 'plus'; if (!STILL()) E.lines.animate([{ opacity: 0, scale: 1.4 }, { opacity: 0.85, scale: 1.05, offset: 0.15 }, { opacity: 0.5, scale: 1.12, offset: 0.7 }, { opacity: 0, scale: 1.3 }], { duration: 1150, easing: 'ease-out' }); }
    const out = el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.12 }], { duration: 260, delay: near ? 1500 : 780, easing: 'ease-in', fill: 'forwards' }); out.onfinish = () => { el.hidden = true; out.cancel(); };
  }
}
