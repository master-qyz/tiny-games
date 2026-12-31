// 断路追逐的局内界面：铃响后几秒、还能挡一下、指路大字、出口的标记、保安头顶的牌子、“扑上车”和“差一点”。
// 由追逐插件的 hud 钩子挂到 Hud 实例上：先照常更新，再补上追逐这一层。
import * as THREE from 'three';
import { h } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { icon } from '../../ui/icons.js';
import { L } from '../../i18n.js';
import { lower } from '../take.js';
import css from './chase.css?inline';

const V = new THREE.Vector3(), Q = { x: 0, y: 0, z: 0 };
const STILL = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const anim = (el, k, ms, easing = 'ease-out') => el.animate(k, { duration: STILL ? 1 : ms, easing });
const style = () => { if (document.getElementById('ck-css')) return; const s = document.createElement('style'); s.id = 'ck-css'; s.textContent = css; document.head.append(s); };

export class StageHud {
  constructor(H, R, C) {
    this.H = H; this.S = H.S; this.C = C; this.face = 0; this.cueT = 0; this.inn = false; this.shd = -1; this.p = { x: 0, z: 0 }; this.rb = 0; this.bm = 0; this.bf = 0; this.br = [0, 0, 0, 0]; this.lx = this.ly = -1; const E = H.e; style();
    const pin = (cls, ic) => { const el = h('div.hh-edge.' + cls, { hidden: true }, h('i.hpt'), icon(ic), h('b')); el._pt = el.firstChild; return el; };
    E.clock.prepend((E.ckl = h('small.ck-cl', L('铃响了 · 快撤', 'Alarm! Get out')))); E.stat.append((E.shd = h('div.ck-shd', { hidden: true }, icon('vest'), (E.shdT = h('span')))));
    R.append((E.ckw = pin('ckw', 'route')), (E.ckg = pin('ckg', 'siren')), (E.cue = h('div.ck-cue', { hidden: true })), (E.bang = h('div.ck-bang', { hidden: true }, h('b'))), (E.lines = h('div.ck-lines')), (E.close = h('div.ck-close', { hidden: true })));
    R.classList.add('ck-on'); this.avoid = [[E.cue, 1.6], [E.radio, 2.5], [E.clock, 1.5]];
    if (H.boxes) { H.avoid = this.avoid; H.afterMeasure = l => { this.rb = H.radioB || 0; this._head(l); }; }
    const F = H.flip, set = F.set; F.set = (t, plus) => { if (!this.clock(F)) set.call(F, t, plus); }; // 倒计时牌：抱着镇店货逃命时归追逐管，只换这一处写数字的入口
    const up = H.update; H.update = (dt) => { up.call(H, dt); this.late(dt); };
  }
  /** 铃响后几秒，精确到十分之一：秒数蹦得快，人才急。镇店货从容装上车、满一百秒，就交还给原来的钟（扑上去的停在那个数上）——钟还在照走，走完才加价涨星 */
  clock(F) {
    const C = this.C, s = C.item && (!C.home || C.leaped) && this.S.alarm ? C.since : -1, f = s < 0 || s >= 99.95 ? 0 : s < 10 ? 1 : 2, E = this.H.e;
    const turn = f !== this.face; if (turn) { this.face = f; E.clock.classList.toggle('ck-tm', f > 0); F.plus = F.fine = undefined; if (f) F.el.className = 'fcs num tenth' + (f === 2 ? ' ck-two' : ''); }
    if (!f) return false; const d = Math.floor(s * 10 + 1e-6); if (f === 2) F.a.set(String((d / 100) | 0), !turn); /* 十位刚露面时底下还是倒计时剩的数，翻过来会闪一下“40.0” */ F.b.set(String(((d / 10) | 0) % 10), false); F.t.set(String(d % 10), false); return true;
  }
  _head(l) { const b = this.H.body, x = (b[0] + b[2]) / 2; l.push([x - 84, b[1] - 58, x + 84, b[3] + 60, 0.8]); }
  late(dt) {
    const S = this.S, H = this.H, E = H.e, C = this.C; C.stage.lateTick(); const live = S.phase === 'play', run = live && S.alarm;
    // 盾：抱着镇店货看得到；铃响以后抱着画也算
    const o = S.player.held, sh = o?.kind === 'art' && (o.item === C.item || S.alarm) ? (C.shieldLeft > 0 ? 1 : 2) : 0; if (sh !== this.shd) { const was = this.shd; this.shd = sh; E.shd.hidden = !sh; if (sh) { E.shd.classList.toggle('used', sh === 2); E.shdT.textContent = sh === 2 ? L('挡过了', 'Used up') : L('还能挡一下', 'Can take a hit'); if (was === 1 && sh === 2) H.kick(E.shd, 'loss'); else H.kick(E.shd, 'pop'); } }
    if (this.cueT > 0 && (this.cueT -= dt) <= 0) { const a = anim(E.cue, [{ opacity: 1 }, { opacity: 0, translate: '-50% -12px' }], 220); a.onfinish = () => { if (this.cueT <= 0) E.cue.hidden = true; }; }
    if (!H.boxes && H._mt === 0.2) { // 刚量过一遍界面：大字条也要避开；对讲机那行加重，出口标记最爱往它上面压；人头顶留一条，飘字（“货替你挡了一下”）在那儿冒
      this.rb = E.radio.hidden ? 0 : boxOf(E.radio).bottom; for (const [el, k] of this.avoid) if (!el.hidden) { const r = boxOf(el); H.rects.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 6, k]); }
      this._head(H.rects);
    }
    if (C.leaped && !E.close.hidden) this._aim();
    const ck = H.ckB; if (!E.radio.hidden) H.ckB = Math.max(ck, this.rb + 40); this._marks(dt, run, C); H.ckB = ck; // 对讲机说话时标记整排往下让，手机上那一行窄，光靠左右躲不开
  }
  /**
   * 出口标记。绿标永远钉在脚印要走的那个出口上（还远就指脚印前面一段），守门的人站在那儿也一样：字、脚印、绿标得说同一件事。
   * 红标只挂在“守着、而且不该走”的那个出口，出口本身在画面里才挂：贴着画面边指过去的话，看着就像守在眼前这道门上。
   * 离它不到七米就收掉，那时候看保安本人。守在必经之路上的，用他头顶那个小牌子提醒。
   */
  _marks(dt, run, C) {
    const S = this.S, H = this.H, E = H.e, P = S.player, st = C.stage, inn = run && C.item && !C.home && !C.ways.outside(P.pos.x, P.pos.z); if (inn !== this.inn) { this.inn = inn; H.root.classList.toggle('ck-in', inn); }
    this._bang(run && !P.grab && C.phase !== 'leap', C, st.way);
    if (!inn || P.grab || C.phase === 'leap' || !st.paws.on || st.clock - st.hitT < 1.2) { /* 货刚替人挡了一下：这一秒让给那行字 */ if (!E.ckw.hidden) E.ckw.hidden = true; if (!E.ckg.hidden) E.ckg.hidden = true; return; }
    const X = st.exit, g = C.guarded, w = X[st.way], dg = g && X[g] && g !== st.way ? Math.hypot(X[g].x - P.pos.x, X[g].z - P.pos.z) : 99;
    if (dg < 17 && dg > 7 && this._shows(X[g])) this._pin(E.ckg, X[g].x, X[g].z, 3.7, L('有人守', 'Guarded'), dt); else E.ckg.hidden = true;
    const d = w ? Math.hypot(w.x - P.pos.x, w.z - P.pos.z) : 0;
    if (w && ((d < 7 && this.bm && w.win) || (d < 4 && S.interact.cur))) E.ckw.hidden = true; /* 人和保安都快到窗跟前了，窗上自己有绿牌子，再挂一个就把人和那一扑挡住了；到了门口、手边正有操作提示，也让给它 */ else if (w && d < 11) this._pin(E.ckw, w.x, w.z, 3.7, L('从这儿出去', 'Way out'), dt); else if (d > 7) { st.paws.ahead(9, this.p); this._pin(E.ckw, this.p.x, this.p.z, 2.2, L('走这边', 'This way'), dt); } else E.ckw.hidden = true;
  }
  /** 保安头顶的牌子：守在必经之路上的写“小心”，跟着他走；抡起手要扑了，换成一个大“！”，压在所有东西上面 */
  _bang(on, C, way) {
    const S = this.S, E = this.H.e, P = S.player.pos, el = E.bang; let b = null, hit = false, bd = 99;
    if (on && !C.canLeap) for (const g of S.guards.list) { /* 能扑车了就只留“扑上车”那一条提示，“！”会压在它上面 */ const d = Math.hypot(g.x - P.x, g.z - P.z), w = g.state === 'windup' || g.state === 'lunge'; if (w ? d > 8 : hit || !g.post || g.stun > 0 || g.state === 'enter' || d > (g.post === way ? 15 : 7)) continue; if (w && !hit) { hit = true; bd = 99; } if (d < bd) { bd = d; b = g; } }
    const m = !b ? 0 : hit ? 2 : 1; if (m !== this.bm) { this.bm = m; el.hidden = !m; el.className = 'ck-bang' + (m === 2 ? ' hit' : ''); if (m) this.H.txt(el.firstChild, m === 2 ? L('！', '!') : L('小心', 'Watch out')); if (m) this.H.kick(el.firstChild, m === 2 ? 'stamp' : 'pop'); }
    if (!m) return; const en = this.S.engine; en.project(V.set(b.x, 2.05, b.z), S.camera, Q); el.style.transform = `translate(${Q.x.toFixed(1)}px,${Q.y.toFixed(1)}px)`;
    const under = m === 1 && this.H.rects.some((r) => r[4] >= 1 && Q.x + 44 > r[0] && Q.x - 44 < r[2] && Q.y - 30 < r[3] && Q.y + 4 > r[1]); if (under !== this.bu) { this.bu = under; el.style.visibility = under ? 'hidden' : ''; } if (under) { this.br.fill(-99); return; } // 手机竖屏上他走到星级、钟那一排底下：“小心”让给界面，抡手的“！”照样压在最上面
    const r = this.br; r[0] = Q.x - 28; r[1] = Q.y - (m === 2 ? 66 : 30); r[2] = Q.x + 28; r[3] = Q.y + 4; this.H.placed.push(r); en.project(V.set(b.x, 0, b.z), S.camera, Q); this.bf = Q.y;
    if (m === 2) for (const f of S.ui.fx.children) if (f.textContent === L('！', '!')) f.style.visibility = 'hidden'; // 规则那边也飘了个“！”，两个叠着看不清，只留跟着人走的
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
    let t = this._free(X, Math.max(Q.y, 54)); const r = this.br; if (this.bm && X + 40 > r[0] && X - 40 < r[2] && t + 54 > r[1] && t - 30 < Math.max(r[3], this.bf)) { /* 人和牌子都算：只让牌子的话，标记正好盖在他身上 */ const up = r[1] - 58; t = up >= 54 && this._free(X, up) === up ? up : this.bf + 36; }
    const fresh = el.hidden || !el._own; el._own = true; el._y = fresh ? t : el._y + (t - el._y) * Math.min(1, dt * 14); if (el.hidden) { el.hidden = false; H.kick(el._pt, 'pop'); }
    el.style.transform = `translate(${X.toFixed(1)}px,${el._y.toFixed(1)}px)`; const b = (el._box ||= [0, 0, 0, 0]); b[0] = X - 31; b[1] = t - 31; b[2] = X + 31; b[3] = t + 47; H.placed.push(b); en.project(V.set(x, 0.8, z), cam, Q); const a = Math.atan2(Q.y - el._y, Q.x - X).toFixed(2); if (a !== el._a) { el._a = a; el._pt.style.transform = `rotate(${a - 0.7854}rad)`; } H.txt(el.lastChild, label);
  }
  /** 指路大字，secs 秒后自己收 */
  cue(cut, way, secs = 3.4) {
    const E = this.H.e, X = this.C.exits, a = cut && X[cut], b = way && X[way]; // cut 断了哪儿（没断是空的），way 该从哪个口出去。断的是楼里的门就只说跟着爪印：新路要拐好几个弯，一句话说不清
    E.cue.replaceChildren(icon(a ? 'lock' : 'route'), h('span', a ? L(`${a.name[0]}封死了，`, `${a.name[1]} sealed. `) : L('铃响了，', 'Alarm! '), h('em', b && (a?.out || !a) ? L(`走${b.name[0]}！`, `Take the ${lower(b.name[1])}!`) : L('跟着爪印走！', 'Follow the paw prints!')))); E.cue.classList.toggle('long', E.cue.textContent.length > 44); E.cue.hidden = false; this.S.ui.toasts.replaceChildren(); /* 手机上小条正好压在大字上 */ this.cueT = secs; this.H._mt = 0; // 马上重量一遍，标记好让开它
    anim(E.cue, [{ scale: 1.9, opacity: 0, rotate: '-4deg' }, { scale: 0.94, opacity: 1, rotate: '1deg', offset: 0.5 }, { scale: 1.04, rotate: '0deg', offset: 0.75 }, { scale: 1 }], 330);
  }
  /** “货替你挡了一下”正好冒在撞击上：抬高、晚一拍，先让人看见那一下 */
  lift() { const f = this.S.ui.fx.lastElementChild; if (!f) return; f.classList.add('ck-up'); const W = this.S.engine.w, x = parseFloat(f.style.left) || 0, fit = width => { const w = width * 0.62 + 6; f.style.left = Math.max(w, Math.min(W - w, x)) + 'px'; };
    if (this.H.boxes) { const ro = new ResizeObserver(([r]) => { ro.disconnect(); fit(r.contentRect.width); }); ro.observe(f); } else fit(f.offsetWidth); /* 手机上人靠边时别把头一个字切掉；0.62 是连弹大那一下也算进去 */ }
  /** 放射线的中心跟着车尾走，大字也永远待在车尾下面 */
  _aim() { const S = this.S, en = S.engine, r = S.van.root.position; en.project(V.set(S.van.at.x, 1.1, S.van.at.rear + (r.z - this.vz)), S.camera, Q); const x = Math.round((Q.x / en.w) * 100), y = Math.round((Q.y / en.h) * 100); if (x === this.lx && y === this.ly) return; this.lx = x; this.ly = y; const R = this.H.root.style; R.setProperty('--tx', x + '%'); R.setProperty('--ty', y + '%'); }
  /** 扑进车厢。near：差一点就被抓 */
  leap(near, bonus) {
    const E = this.H.e, el = E.close; this.vz = this.S.van.root.position.z; this.cueT = 0; E.cue.hidden = true; this.H.root.classList.add('ck-lp'); this.S.ui.toasts.replaceChildren(); /* 人都上车了，“增援到了！”别等大字收走又冒出来 */ el.className = 'ck-close' + (near ? '' : ' plain'); const b = h('b', near ? L('差一点！', 'So close!') : L('扑上车！', 'Made it!')), s = h('span', bonus ? L('镇店货', 'The Showpiece') : L('好险', 'Phew'), bonus ? h('em', '+5%') : ''); el.replaceChildren(b, s); el.hidden = false;
    anim(b, [{ scale: 3.2, rotate: '-24deg', opacity: 0 }, { scale: 0.86, rotate: '-3deg', opacity: 1, offset: 0.3 }, { scale: 1.12, rotate: '-7deg', offset: 0.5 }, { scale: 1, rotate: '-5deg' }], 460, 'cubic-bezier(.2, .8, .3, 1)');
    if (near) { const k = s.animate([{ scale: 0.2, opacity: 0, translate: '0 -26px' }, { scale: 1.25, opacity: 1, translate: '0 4px', offset: 0.6 }, { scale: 1, opacity: 1, translate: '0 0' }], { duration: STILL ? 1 : 380, delay: STILL ? 0 : 330, easing: 'ease-out', fill: 'backwards' }); k.id = 'plus'; if (!STILL) E.lines.animate([{ opacity: 0, scale: 1.4 }, { opacity: 0.85, scale: 1.05, offset: 0.15 }, { opacity: 0.5, scale: 1.12, offset: 0.7 }, { opacity: 0, scale: 1.3 }], { duration: 1150, easing: 'ease-out' }); }
    const out = el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.12 }], { duration: 260, delay: near ? 1500 : 780, easing: 'ease-in', fill: 'forwards' }); out.onfinish = () => { el.hidden = true; out.cancel(); };
  }
}
