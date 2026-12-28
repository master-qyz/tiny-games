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

/** 对讲机里这一句会和脚印说反（脚印正往侧窗指），换成不带方向的 */
const SAY = { '正门封死了！去守住侧窗！': '正门关上了，人还在里面！' };

export function dressHud(H) {
  const S = H.S, E = H.e, R = H.root; if (!document.getElementById('tc-css')) { const s = document.createElement('style'); s.id = 'tc-css'; s.textContent = css; document.head.append(s); }
  const pin = (cls, ic) => { const el = h('div.hh-edge.' + cls, { hidden: true }, h('i.hpt'), icon(ic), h('b')); el._pt = el.firstChild; return el; };
  E.clock.prepend((E.tcl = h('small.tc-cl', '铃响了 · 快撤')));
  E.stat.append((E.shd = h('div.tc-shd', { hidden: true }, icon('vest'), (E.shdT = h('span', '还能挡一下')))));
  R.append((E.tcw = pin('tcw', 'route')), (E.tcg = pin('tcg', 'siren')), (E.cue = h('div.tc-cue', { hidden: true })), (E.bang = h('div.tc-bang', { hidden: true }, h('b'))), (E.lines = h('div.tc-lines')), (E.close = h('div.tc-close', { hidden: true })));
  R.classList.add('tc', 'tc-nog'); H.tc = new StageHud(H);
  // 倒计时牌：铃一响就归追逐管，只换这一处写数字的入口
  const F = H.flip, set = F.set; F.set = (t, plus) => { if (!H.tc.clock(F)) set.call(F, t, plus); };
  const say = H.radio; H.radio = (t, sec) => say.call(H, SAY[t] || t, sec);
  const up = H.update; H.update = (dt) => { up.call(H, dt); H.tc.late(dt); };
}

class StageHud {
  constructor(H) { this.H = H; this.S = H.S; this.face = 0; this.cueT = 0; this.big = false; this.nog = true; this.inn = false; this.shd = -1; this.p = { x: 0, z: 0 }; this.rb = 0; this.bm = 0; this.bf = 0; this.br = [0, 0, 0, 0]; this.lx = this.ly = -1; this.avoid = [[H.e.cue, 1.6], [H.e.radio, 2.5], [H.e.clock, 1.5]]; }
  get C() { return this.S.chase; }
  /** 铃响后几秒，精确到十分之一：秒数蹦得快，人才急。满一百秒就交还给原来的钟 */
  clock(F) {
    const C = this.C, s = C?.stage.mode && this.S.alarm ? C.since : -1, f = s < 0 || s >= 99.95 ? 0 : s < 10 ? 1 : 2, E = this.H.e;
    const turn = f !== this.face; if (turn) { this.face = f; E.clock.classList.toggle('tc-on', f > 0); F.plus = F.fine = undefined; if (f) F.el.className = 'fcs num tenth' + (f === 2 ? ' tc-two' : ''); }
    if (!f) return false; const d = Math.floor(s * 10 + 1e-6); if (f === 2) F.a.set(String((d / 100) | 0), !turn); /* 十位刚露面时底下还是倒计时剩的数，翻过来会闪一下“40.0” */ F.b.set(String(((d / 10) | 0) % 10), false); F.t.set(String(d % 10), false); return true;
  }
  late(dt) {
    const S = this.S, H = this.H, E = H.e, C = this.C; if (!C) return; C.stage.lateTick(); const live = S.phase === 'play', run = live && !!C.stage.mode && S.alarm;
    const nog = !(S.greed() > 1.001); if (nog !== this.nog) { this.nog = nog; H.root.classList.toggle('tc-nog', nog); }
    // 盾：抱着镇店货才看得到
    const it = S.player.held?.item, sh = it && (it.trophy || it.type === 'trophy') ? (C.shieldLeft > 0 ? 1 : 2) : 0; if (sh !== this.shd) { const was = this.shd; this.shd = sh; E.shd.hidden = !sh; if (sh) { E.shd.classList.toggle('used', sh === 2); E.shdT.textContent = sh === 2 ? '挡过了' : '还能挡一下'; if (was === 1 && sh === 2) H.kick(E.shd, 'loss'); else H.kick(E.shd, 'pop'); } }
    if (this.cueT > 0 && (this.cueT -= dt) <= 0) { const a = anim(E.cue, [{ opacity: 1 }, { opacity: 0, translate: '-50% -12px' }], 220); a.onfinish = () => { if (this.cueT <= 0) E.cue.hidden = true; }; }
    if (H._mt === 0.2) { // 刚量过一遍界面：大字条也要避开；对讲机那行加重，出口标记最爱往它上面压；人头顶留一条，飘字（“货替你挡了一下”）在那儿冒
      this.rb = E.radio.hidden ? 0 : boxOf(E.radio).bottom; for (const [el, k] of this.avoid) if (!el.hidden) { const r = boxOf(el); H.rects.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 6, k]); }
      const b = H.body, x = (b[0] + b[2]) / 2; H.rects.push([x - 84, b[1] - 58, x + 84, b[3] + 60, 0.8]);
    }
    if (C.leaped && !E.close.hidden) this._aim();
    const ck = H.ckB; if (!E.radio.hidden) H.ckB = Math.max(ck, this.rb + 40); this._marks(dt, run, C); H.ckB = ck; this._key(C, live); // 对讲机说话时标记整排往下让，手机上那一行窄，光靠左右躲不开
  }
  /**
   * 出口标记。绿标永远钉在脚印要走的那个出口上（还远就指脚印前面一段），守门的人站在那儿也一样：字、脚印、绿标得说同一件事。
   * 红标只挂在“守着、而且不该走”的那个出口，出口本身在画面里才挂：贴着画面边指过去的话，看着就像守在眼前这道门上。
   * 离它不到七米就收掉，那时候看保安本人。守在必经之路上的，用他头顶那个小牌子提醒。
   */
  _marks(dt, run, C) {
    const S = this.S, H = this.H, E = H.e, P = S.player, z0 = S.grid.front.z, st = C.stage, inn = run && C.t > 0 && P.pos.z > z0 + 0.4; if (inn !== this.inn) { this.inn = inn; H.root.classList.toggle('tc-in', inn); }
    this._bang(run && !P.grab && C.phase !== 'leap', C, st.way);
    if (!inn || P.grab || C.phase === 'leap' || !st.paws.on || st.clock - st.hitT < 1.2) { /* 货刚替人挡了一下：这一秒让给那行字 */ E.tcw.hidden = E.tcg.hidden = true; return; }
    const X = st.exit, g = C.guarded, w = X[st.way], dg = g && X[g] && g !== st.way ? Math.hypot(X[g].x - P.pos.x, X[g].z - P.pos.z) : 99;
    if (dg < 17 && dg > 7 && this._shows(X[g])) this._pin(E.tcg, X[g].x, X[g].z, 3.7, '有人守', dt); else E.tcg.hidden = true;
    const d = w ? Math.hypot(w.x - P.pos.x, w.z - P.pos.z) : 0;
    if (w && d < 7 && this.bm) E.tcw.hidden = true; /* 人和保安都快到窗跟前了，窗上自己有绿牌子，再挂一个就把人和那一扑挡住了 */ else if (w && d < 11) this._pin(E.tcw, w.x, w.z, 3.7, '从这儿出去', dt); else if (d > 7) { st.paws.ahead(9, this.p); this._pin(E.tcw, this.p.x, this.p.z, 2.2, '走这边', dt); } else E.tcw.hidden = true;
  }
  /** 保安头顶的牌子：守在必经之路上的写“小心”，跟着他走；抡起手要扑了，换成一个大“！”，压在所有东西上面 */
  _bang(on, C, way) {
    const S = this.S, E = this.H.e, P = S.player.pos, el = E.bang; let b = null, hit = false, bd = 99;
    if (on && !C.canLeap) for (const g of S.guards.list) { /* 能扑车了就只留“扑上车”那一条提示，“！”会压在它上面 */ const d = Math.hypot(g.x - P.x, g.z - P.z), w = g.state === 'windup' || g.state === 'lunge'; if (w ? d > 8 : hit || !g.post || g.stun > 0 || g.state === 'enter' || d > (g.post === way ? 15 : 7)) continue; if (w && !hit) { hit = true; bd = 99; } if (d < bd) { bd = d; b = g; } }
    const m = !b ? 0 : hit ? 2 : 1; if (m !== this.bm) { this.bm = m; el.hidden = !m; el.className = 'tc-bang' + (m === 2 ? ' hit' : ''); if (m) this.H.kick(el.firstChild, m === 2 ? 'stamp' : 'pop'); }
    if (!m) return; const en = this.S.engine; en.project(V.set(b.x, 2.05, b.z), S.camera, Q); el.style.transform = `translate(${Q.x.toFixed(1)}px,${Q.y.toFixed(1)}px)`; const r = this.br; r[0] = Q.x - 28; r[1] = Q.y - (m === 2 ? 66 : 30); r[2] = Q.x + 28; r[3] = Q.y + 4; this.H.placed.push(r); en.project(V.set(b.x, 0, b.z), S.camera, Q); this.bf = Q.y;
    if (m === 2) for (const f of S.ui.fx.children) if (f.textContent === '！') f.style.visibility = 'hidden'; // 规则那边也飘了个“！”，两个叠着看不清，只留跟着人走的
  }
  _shows(p) { const en = this.S.engine; en.project(V.set(p.x, 1, p.z), this.S.camera, Q); return Q.z < 1 && Q.x > 40 && Q.x < en.w - 40 && Q.y > 60 && Q.y < en.h - 150; }
  /** 这一竖条上，y 往下数第一个不压界面的高度 */
  _free(x, y) {
    const R = this.H.rects, h = this.S.engine.h * 0.5; for (let n = 0; n < 5; n++) { let m = 0; for (const r of R) if (r[4] >= 1 && r[3] < h && x + 40 > r[0] && x - 40 < r[2] && y - 28 < r[3] && y + 54 > r[1]) m = Math.max(m, r[3] + 31); if (!m) break; y = m; } return y;
  }
  /**
   * 钉在出口上的标记：永远待在出口正上方那一竖条里，碰到界面往下让，碰到保安头顶的牌子先往上让，上面没地方才落到他脚下。
   * 左右不许动——正式版的让位算法会左右挪，窄屏上挪半步就指到隔壁那扇门上去了。出口在画面外才借用它，贴着边指方向
   */
  _pin(el, x, z, y, label, dt) {
    const H = this.H, en = this.S.engine, cam = this.S.camera; en.project(V.set(x, y, z), cam, Q); const X = Q.x;
    if (Q.z > 1 || X < 40 || X > en.w - 40 || Q.y < -60 || Q.y > en.h - 150) { if (el._own) { el._own = false; el._a = null; el.hidden = true; } H._edge(el, x, z, y, label, el.lastChild, dt, true); return; }
    let t = this._free(X, Math.max(Q.y, 54)); const r = this.br; if (this.bm && X + 40 > r[0] && X - 40 < r[2] && t + 54 > r[1] && t - 30 < r[3]) { const up = r[1] - 58; t = up >= 54 && this._free(X, up) === up ? up : this.bf + 36; }
    const fresh = el.hidden || !el._own; el._own = true; el._y = fresh ? t : el._y + (t - el._y) * Math.min(1, dt * 14); if (el.hidden) { el.hidden = false; H.kick(el._pt, 'pop'); }
    el.style.transform = `translate(${X.toFixed(1)}px,${el._y.toFixed(1)}px)`; const b = (el._box ||= [0, 0, 0, 0]); b[0] = X - 31; b[1] = t - 31; b[2] = X + 31; b[3] = t + 47; H.placed.push(b); en.project(V.set(x, 0.8, z), cam, Q); const a = Math.atan2(Q.y - el._y, Q.x - X).toFixed(2); if (a !== el._a) { el._a = a; el._pt.style.transform = `rotate(${a - 0.7854}rad)`; } H.txt(el.lastChild, label);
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
  /** “货替你挡了一下”正好冒在撞击上：抬高、晚一拍，先让人看见那一下 */
  lift() { const f = this.S.ui.fx.lastElementChild; if (!f) return; f.classList.add('tc-up'); const w = f.offsetWidth * 0.62 + 6, W = this.S.engine.w, x = parseFloat(f.style.left) || 0; f.style.left = Math.max(w, Math.min(W - w, x)) + 'px'; /* 手机上人靠边时别把头一个字切掉；0.62 是连弹大那一下也算进去 */ }
  /** 放射线的中心跟着车尾走，大字也永远待在车尾下面 */
  _aim() { const S = this.S, en = S.engine, r = S.van.root.position; en.project(V.set(S.van.at.x, 1.1, S.van.at.rear + (r.z - this.vz)), S.camera, Q); const x = Math.round((Q.x / en.w) * 100), y = Math.round((Q.y / en.h) * 100); if (x === this.lx && y === this.ly) return; this.lx = x; this.ly = y; const R = this.H.root.style; R.setProperty('--tx', x + '%'); R.setProperty('--ty', y + '%'); }
  /** 扑进车厢。near：差一点就被抓 */
  leap(near, bonus) {
    const E = this.H.e, el = E.close; this.vz = this.S.van.root.position.z; this.cueT = 0; E.cue.hidden = true; this.S.ui.toasts.replaceChildren(); /* 人都上车了，“增援到了！”别等大字收走又冒出来 */ el.className = 'tc-close' + (near ? '' : ' plain'); const b = h('b', near ? '差一点！' : '扑上车！'), s = h('span', bonus ? '镇店货' : '好险', bonus ? h('em', '+5%') : ''); el.replaceChildren(b, s); el.hidden = false;
    anim(b, [{ scale: 3.2, rotate: '-24deg', opacity: 0 }, { scale: 0.86, rotate: '-3deg', opacity: 1, offset: 0.3 }, { scale: 1.12, rotate: '-7deg', offset: 0.5 }, { scale: 1, rotate: '-5deg' }], 460, 'cubic-bezier(.2, .8, .3, 1)');
    if (near) { const k = s.animate([{ scale: 0.2, opacity: 0, translate: '0 -26px' }, { scale: 1.25, opacity: 1, translate: '0 4px', offset: 0.6 }, { scale: 1, opacity: 1, translate: '0 0' }], { duration: STILL() ? 1 : 380, delay: STILL() ? 0 : 330, easing: 'ease-out', fill: 'backwards' }); k.id = 'plus'; if (!STILL()) E.lines.animate([{ opacity: 0, scale: 1.4 }, { opacity: 0.85, scale: 1.05, offset: 0.15 }, { opacity: 0.5, scale: 1.12, offset: 0.7 }, { opacity: 0, scale: 1.3 }], { duration: 1150, easing: 'ease-out' }); }
    const out = el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.12 }], { duration: 260, delay: near ? 1500 : 780, easing: 'ease-in', fill: 'forwards' }); out.onfinish = () => { el.hidden = true; out.cancel(); };
  }
}
