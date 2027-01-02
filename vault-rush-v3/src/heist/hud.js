import '../ui/coach.css';
// 金库 HUD。主次：翻牌倒计时 > 车上赃款 > 底部"还能拿多少"（手里 + 车厢）；星级、挣脱、悬赏只留字，不垫底板。
// 操作仪表：开锁转盘、水平仪（叠金）、力度条（抛袋）、按住进度（票签底色 + 触屏按键外圈）；体力画在角色身边，用到才出现。
// 插件挂东西：slot(哪儿) 拿容器，chip({ icon, text }) 做圆章，replaceClock(el, draw) 换掉翻牌钟，label 钩子换触屏按钮上的字。
import { PACE } from '../data/tune/quality.js';
import { boxOf } from '../core/screen.js';
import './heist.css';
import * as THREE from 'three';
import { h, clamp, money, damp } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { key, keyedText, MOUSECAP } from '../core/keys.js';
import { LOOT, METHODS } from '../data/loot.js';
import { BTN, TEXT, TOOL_KEYS } from '../data/kit.js';
import { BAG } from '../data/gear.js';
import { TIME, TIP } from '../data/tune/heist.js';
import { PRICE, KIT } from '../data/tune/kit.js';
import { nowK } from '../game/price.js';
import { L } from '../i18n.js';
import { move, number, wheel } from './hudMotion.js';
import { FlipClock } from './clock.js';
import { slotsOf } from './take.js';

// 距离和货款每秒变好几次。保留文字节点，免得每次增删孩子都要重查祖先上的 :has。
function write(el,v) {
  if(el._roll)return number(el,String(v));
  const node=el.firstChild;
  if (node?.nodeType===3 && !node.nextSibling && v!=='') node.data=v; else el.textContent=v;
}
function hide(el) { if (!el.hidden) el.hidden=true; }
const _v = new THREE.Vector3(), _p = {};
const n1 = (v) => String(+v.toFixed(1)); // 2 或 2.5：格数最多写一位小数
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
const arc = (r, a0, a1) => { const p = (a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`; };

/** 边缘指针让位时尝试的偏移 */
const OX = [0, -34, 34, -68, 68, -102, 102, -140, 140, -190, 190, -250, 250, -320, 320], OY = [0, 40, -40, 80, -80, 130, -134];
/** 矩形 r=[x0,y0,x1,y1] 与 (x,y,w,h) 的重叠面积 */
const over = (r, x, y, w, h) => Math.max(0, Math.min(r[2], x + w) - Math.max(r[0], x)) * Math.max(0, Math.min(r[3], y + h) - Math.max(r[1], y));

/** 一次性动效。用 WAAPI 播放，重播不必强制重排；只动 scale / translate / rotate。靠 transform 定位的元素（票签、转盘、指针）只能用 translate 类，缩放要放在内层 */
const STILL = !!matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const X = (...v) => v.map((x) => ({ translate: x + 'px 0' })), POP = 'cubic-bezier(.2, 1.7, .4, 1)';
const FX = {
  pop: [[{ scale: 1 }, { scale: 1.13, offset: 0.35 }, { scale: 1 }], 230], bump: [[{ scale: 1 }, { scale: 1.035, offset: 0.4 }, { scale: 1 }], 130],
  star: [[{ scale: 3.4, rotate: '80deg', opacity: 0 }, { scale: 0.85, rotate: '-6deg', opacity: 1, offset: 0.6 }, { scale: 1, rotate: '0deg' }], 520],
  beat: [[{ scale: 1 }, { scale: 1.1, offset: 0.22 }, { scale: 0.99, offset: 0.5 }, { scale: 1 }], 380],
  loss: [[{ scale: 1.2, rotate: '-4deg', filter: 'brightness(1.8) saturate(1.6)' }, { rotate: '3.5deg', offset: 0.3 }, { rotate: '-2deg', offset: 0.6 }, { scale: 1, rotate: '0deg', filter: 'none' }], 460],
  stamp: [[{ scale: 2.4, rotate: '-16deg', opacity: 0 }, { scale: 0.9, opacity: 1, offset: 0.55 }, { scale: 1.05, offset: 0.78 }, { scale: 1 }], 420],
  shake: [X(0, -7, 6, -4, 3, 0), 320], no: [X(0, -8, 7, -5, 3, 0), 300], rise: [[{ translate: '0 14px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 220, 'ease-out'],
  drop: [[{ translate: '0 -22px', rotate: '-1.2deg', opacity: 0 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], 340, POP], slide: [[{ translate: '60px 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], 320, 'cubic-bezier(.2, 1.2, .4, 1)'],
  dial: [[{ scale: 0.5, rotate: '-60deg', opacity: 0 }, { scale: 1, rotate: '0deg', opacity: 1 }], 280, POP], ok: [[{ scale: 1, opacity: 1 }, { scale: 1.32, opacity: 0 }], 220, 'ease-out'],
  hint: [[{ scale: 1 }, { scale: 1.34, offset: 0.16 }, { scale: 1, offset: 0.4 }, { scale: 1.34, offset: 0.62 }, { scale: 1 }], 900],
  hit: [[{ opacity: 1 }, { opacity: 0 }], 520, 'ease-out'], throb: [[{ opacity: 0.9 }, { opacity: 0.16 }], 900, 'ease-out'], ring: [[{ scale: 0.86, opacity: 1 }, { scale: 1.36, opacity: 0 }], 420, 'ease-out'],
};
const play = (el, name) => { const [k, duration, easing = 'ease-out'] = FX[name]; return el.animate(k, { duration: STILL ? 1 : duration, easing }); };

export class Hud {
  constructor(S) {
    this.S = S; this.c = {}; this._rt = 0; this.shown = 0; this.rects = []; this.body = [0, 0, 0, 0]; this._mt = 0; this.ban = this.ckB = 0; this._tipUp = false; this._tipT = this._gone = 0; this._force = -1; this._lt = 0; this.lb = {}; this._lbT = this._kT = 0; this.slots = {};
    const E = (this.e = {}), num = (name, ic, cls) => h('span.hh-it' + cls, icon(ic), (E[name] = h('b.num')));
    this.root = h('div.hh',
      h('div.hh-scrim'), (E.vig = h('div.hh-vig')), (E.hurt = h('div.hh-hurt')),
      (E.left = h('div.hh-left',
        (E.stars = h('div.hh-stars', { 'aria-label': L('通缉星级', 'Wanted level') }, [0, 1, 2, 3, 4].map(() => icon('star')))),
        (E.hearts = num('heartN', 'vest', '.he')), (E.flash = num('flashN', 'flash', '.fl')))),
      (E.clock = h('div.hh-clock', (E.cl = h('small', L('安保到达', 'Guards in'))), (this.flip = new FlipClock(S.engine.flexible)).el, (E.road = h('div.road', h('i.ln'), h('i.bnk', { html: BANK }), (E.car = h('div.tr', h('i.pc', { html: COP }))))), h('div.fuse', (E.fuse = h('i'))),
        (E.radio = h('div.hh-radio', { hidden: true }, icon('siren'), h('i.wv', h('i'), h('i'), h('i')), (E.radioT = h('span')))))),
      (E.greed = h('div.hh-greed', { hidden: true }, h('small', L('现在拿', 'Take now')), (E.gx = h('b.num')), (E.gn = h('i.num')))),
      (E.right = h('div.hh-right', h('small', L('车上货值', 'Cargo value')), (E.total = h('b.hh-total.num', '$0')))),
      (E.pause = h('button.hh-pause', { 'aria-label': L('暂停', 'Pause'), onclick: () => S.game.pause(true) }, icon('pause'))),
      (E.tut = h('div.hh-tut', { hidden: true })), (E.card = h('div.hh-card', { hidden: true })),
      (E.stat = h('div.hh-stat', (E.hold = h('div.hh-hold')),
        (E.load = h('div.hh-load', { title: L('车位', 'Van space') }, icon('tab_van'), (E.ldL = h('span')), (E.ldA = h('div.trk.cl', (E.ldG = h('i.g')), (E.ldF = h('i.f')), (E.ldR = h('i.r')), (E.ldT = h('i.t')))), (E.ldB = h('div.trk.cl.tw', { hidden: true }, (E.ldH = h('i.g')), (E.ldE = h('i.f')))), (E.ldN = h('b.num')))))),
      (E.sta = h('div.hh-sta', { title: L('体力（奔跑消耗）', 'Stamina (running uses it)'), html: '<svg viewBox="0 0 40 40"><circle class="t" cx="20" cy="20" r="15"/><circle class="v" cx="20" cy="20" r="15" pathLength="100"/></svg>' }, icon('shoes'))),
      (E.mash = h('div.hh-mash', { hidden: true, role: 'alert' })), (E.tip = h('div.hh-tip', { hidden: true })), (E.pick = h('i.hh-pick', { hidden: true })), (E.lock = h('div.hh-lock', { hidden: true })),
      (E.goal = h('div.hh-edge.aim', { hidden: true } /* 不叫 goal：老街“下一步”那条票就叫 .goal，重名的话它的样式会漏进银行，把提示条撑成半屏大黑框 */, h('i.hpt'), (E.goalI = h('span.gi')), (E.goalT = h('b.num')))),
      (E.arrow = h('div.hh-edge.van', { hidden: true }, h('i.hpt'), icon('tab_van'), (E.arrowT = h('b.num')))),
      (E.mark = h('div.hh-edge.mark', { hidden: true }, h('i.hpt'), icon('winch'), (E.markT = h('b')))),
      (E.keys = h('div.hh-keys')));
    E.staV = E.sta.querySelector('.v'); for (const k of ['goal', 'arrow', 'mark']) E[k]._pt = E[k].firstChild;
    if (S.van.roof) {
      E.load.classList.add('roof'); E.ldB.before(E.ldN, h('span.top', L('车顶','Roof'))); E.load.append(E.top = h('b.num.top'));
    } else if (S.run.sp || S.run.plan.big || S.run.plan.act || S.run.plan.mini || S.run.warOf || S.run.plan.lamp) this.onlyBay = L('只装车厢', 'Cargo bay only');
    S.ui.hud.append(this.root);
    if(S.engine.coarse){
      this._motion=()=>this.motion(!!S.engine.flexible);
      S.engine.onQuality.add(this._motion);this._motion();
    }
    // 票签换字只写内容，排版完成后再取边框尺寸。首次显示还没量到时用百分比对中。
    this.ticket = new ResizeObserver(([r]) => {
      const b = r.borderBoxSize?.[0] || r.borderBoxSize, w = b?.inlineSize ?? r.contentRect.width;
      if (w) { this._tw = Math.round(w); this._th = Math.round(b?.blockSize ?? r.contentRect.height); }
    });
    this.ticket.observe(E.tip);
    if (S.engine.coarse) {
      E.vig.hidden = E.hurt.hidden = true;
      // 新进场时观察器还没回话，先留出顶栏，免得第一笔飘字压住钟。
      this.ckB = S.ui.floatTop = PACE.clockSpace[S.cam.lay] || PACE.clockSpace.d;
      // 点击区域、倒计时和提示条用浏览器排好版后的坐标。屏幕缩放时按舞台的实际宽度换算。
      if (globalThis.IntersectionObserver) this.boxes = new IntersectionObserver(entries => {
        if (!this.root.isConnected) return;
        const l = [], n = S.ui.bannerEl; this.ban = 0; this.boxes.disconnect();
        for (const { target: el, boundingClientRect: r, rootBounds: b } of entries) {
          if (!b?.width || !r.width) continue;
          const q = S.engine.w / b.width, bottom = (r.bottom - b.top) * q;
          if (el === E.radio) this.radioB = bottom;
          if (el === E.clock) this.ckB = S.ui.floatTop = bottom;
          if (el === n) { this.ban = bottom; continue; }
          const [m,k] = this.pads.get(el) || [4,1];
          l.push([(r.left-b.left)*q-m, (r.top-b.top)*q-m, (r.right-b.left)*q+m, bottom+m, k]);
        }
        this.rects = l; this.afterMeasure?.(l);
      }, { root: S.engine.canvas.parentElement });
    }
    this._buildLock(); this._holdKey = null; this._keys();
  }
  // 局中换档、触屏加速回退时，当场把数字和进度环交还原画法。
  motion(on) {
    if(this.fast===on)return;
    if(this.fast==null && !on){this.fast=false;return;}
    const E=this.e,key=this.S.input.tb.action;
    if(this.fast!=null){
      const clock=new FlipClock(on);this.flip.el.replaceWith(clock.el);this.flip=clock;
      this._tk=null;this._holdKey=null;this.c.sq=this.c.lg=this.c.lh=this.c.load=null;
      for(const el of [E.ldG,E.ldH]){el._move=null;el.style.transform=el.style.clipPath='';}
      key._q=undefined;
    }
    this.fast=on;this.root.classList.toggle('smooth',on);
    for(const el of [E.total,E.arrowT,E.goalT,E.ldN,E.top])if(el){
      el._roll=on;
      if(!on && el._value!=null){
        el.textContent=el._value;el.removeAttribute('aria-label');
        el._shape=el._value=el._digits=el._left=el._frac=el._dot=null;
      }
    }
    if(on){
      this.stamina=E.sta._wheel ||= wheel(E.sta,E.staV);E.ldN._load=true;
      key._spin=key._wheel ||= wheel(key.firstChild,key._ring);
    }else this.stamina=key._spin=null;
    E.staV.style.display=key._ring.style.display=on?'none':'';
    key.firstChild.classList.toggle('sweep',on);
  }
  dispose() {
    if(this._motion)this.S.engine.onQuality.delete(this._motion);
    if(this.fast){
      const key=this.S.input.tb.action;key._spin=null;key.firstChild.classList.remove('sweep');key._ring.style.display='';key._q=undefined;
    }
    this.ticket.disconnect(); this.boxes?.disconnect(); clearTimeout(this._lt); this.S.ui.floatTop = 0; this.S.engine.hold.vignette = 0; this.root.remove(); }
  set(k, el, v) { if (this.c[k] === v) return false; this.c[k] = v; write(el,v); return true; }
  cls(k, el, name, on) { on = !!on; if (this.c[k] === on) return; this.c[k] = on; el.classList.toggle(name, on); }
  /** 横条长度：按 1/200 取整后才写样式 */
  bar(k, el, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.c[k] === v) return; this.c[k] = v; el.style.transform = `scaleX(${v})`; }
  /** 斜纹那一层：用裁的，不能压扁，不然纹路会糊 */
  clip(k, el, v) { v = Math.round(clamp(v, 0, 1) * 200) / 2; if (this.c[k] === v) return; this.c[k] = v; if(this.fast)move(el,`translateX(${v-100}%)`);else el.style.clipPath = `inset(0 ${100 - v}% 0 0)`; }
  /** 重放一次动效（名字见 FX） */
  kick(el, name) {
    // 装车事件和货款读数会在同一拍请求相同的弹动。后一段本来就盖住前一段，复用动画从头播。
    if(this.fast && el===this.e.total && name==='pop'){
      if(this.cashPop?.playState==='running'){this.cashPop.currentTime=0;return;}
      this.cashPop=play(el,name);
    }else if(FX[name])play(el,name);
  }

  _keys() {
    this.toolText = {}; const k = (n, t, mouse) => h('span', key(n, { mouse }), TOOL_KEYS.includes(n) ? (this.toolText[n] = document.createTextNode(t)) : t);
    this.e.keys.replaceChildren(k('move', L('移动', 'Move')), k('run', L('奔跑', 'Run')), k('action', L('动作', 'Use'), true), k('throw', L('抛 / 放下', 'Throw / drop'), true));
    const a = this.S.run.kit; for (const n of TOOL_KEYS) if (a[n]) this.e.keys.append(k(n,BTN[a[n]] || TEXT[a[n]].name));
    if (this.S.haz.flashes != null) this.e.keys.append(this.flashKey = k('flash',BTN.flash));
  }

  // ---------------------------------------------------------------- 给插件用的
  /** 挂自己的 DOM 的地方：tl 左上星级下面 | tr 右上赃款下面 | mid 底部状态条上面 | bl 左下按键说明上面 */
  slot(at) { let el = this.slots[at]; if (!el) this.root.append((el = this.slots[at] = h('div.hh-slot.' + at))); return el; }
  /** 一枚圆章：图标加几个字。返回 { el, set(text), on(亮不亮), kick(动效名) } */
  chip({ icon: ic, text = '', at = 'tl', cls = '' }) { const b = h('b.num'), el = h('span.hh-chip' + cls, icon(ic), b); this.txt(b, text); this.slot(at).append(el); return { el, set: (v) => this.txt(b, String(v)), on: (v) => { if (el.hidden === !!v) el.hidden = !v; }, kick: (n) => this.kick(el, n) }; }
  /** 整个换掉翻牌钟。draw(dt) 每帧叫，时间自己读 S.time */
  replaceClock(el, draw) { this.own = draw; this.e.clock.classList.add('own'); this.e.clock.prepend(el); }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, E = this.e, run = S.run, P = S.player, al = S.alarm; this.lay = S.cam.lay; this.cls('tch', this.root, 'tch', S.input.touch); this.cls('lk', this.root, 'lk', !!S.crack.lock);
    this._measure(dt); // 先读布局，再改字和样式，避免刚写完又强制排版
    // 倒计时
    const out = S.out, hot = !out && S.time <= 15 && S.clockTalk; this.cls('cr', E.clock, 'hot', hot && !al); this.cls('ca', E.clock, 'over', al); this.cls('co', E.clock, 'out', out); this.cls('cy', E.clock, 'sync', !!S.api?.kit?.slowClock && !al);
    if (this.own) this.own(dt); else {
      this.flip.set(out ? run.overT : S.time, out);
      this.set('cl', E.cl, al ? (out ? L('钟走完了', 'Clock ran out') : L('安保已到', 'Guards are here')) : this._seen ? L(`被拍到 时间 ×${TIME.seen}`, `On camera ×${TIME.seen}`) : hot ? L('快回车上', 'Back to the van') : S.api?.kit?.slowClock ? L('默契 · 钟走得慢', 'In sync · Slow clock') : L('安保到达', 'Guards in'));
      const sec = Math.ceil(S.time); if (!al && sec !== this._sec) { if (hot && this._sec !== undefined) { this.kick(E.clock, 'beat'); if (!STILL) { if (S.engine.coarse) S.engine.pulse('red', PACE.warn.beat); else this.kick(E.vig, 'throb'); } } this._sec = sec; }
    }
    // 到场前：巡逻车沿着小路往银行开，开到就是安保到；钟走完以后换成引信，走满一格涨一颗星
    if (!al) { const rd = Math.round((1 - clamp(S.time / run.time, 0, 1)) * 200) / 2; if (this.c.rd !== rd) { this.c.rd = rd; E.car.style.transform = `translateX(${rd}%)`; } }
    if (this._rt > 0 && (this._rt -= dt) <= 0) E.radio.hidden = true; if (this._rq && !this._narrow()) { this.radio(...this._rq); this._rq = null; }
    const fz = out ? Math.round(((run.overT % TIME.star) / TIME.star) * 100) : 0; if (this.c.fz !== fz) { this.c.fz = fz; E.fuse.style.transform = `translateX(${fz - 100}%)`; }
    if ((this._kT -= dt) <= 0) { this._kT = 0.2; this._now(); }
    // 星 / 命
    const n = S.stars(); if (this.c.st !== n) { const old = this.c.st ?? n; this.c.st = n; [...E.stars.children].forEach((s, i) => { s.classList.toggle('on', i < n); if (i >= old && i < n) this.kick(s, 'star'); }); }
    this.set('hn', E.heartN, String(P.hearts));
    const left = S.haz.flashes;
    if (this._flashes !== left) {
      this._flashes = left; E.flash.hidden = left == null;
      if (left != null) {
        this.set('fn', E.flashN, String(left)); this.flashKey.classList.toggle('spent', !left); E.flash.classList.toggle('spent', !left);
        S.input.setLabel('flash', BTN.flash + '\n' + left, 'flash'); S.input.setMood('flash', left ? '' : 'idle');
      }
    }
    // 车内总额
    this.shown = S.van.value; if (this.set('tv', E.total, money(this.shown,true)) && S.van.value !== this._tv) { if (S.van.value > (this._tv || 0)) this.kick(E.total, 'pop'); this._tv = S.van.value; }
    if ((this._lt0 = (this._lt0 || 0) - dt) <= 0) { this._lt0 = 0.1; this._load(P); }
    this.cls('kq', E.keys, 'quiet', S.t > 26); if (!E.radio.hidden && this._narrow()) E.radio.hidden = true;
    this._hold(P); this._stamina(P); this._tip(dt); this._edges(dt); this._edgeFx(dt);
  }
  /** 钟旁那枚“现在拿 ×1.4”：此刻从原位拿下来的货按几倍算。钟走完以后还写着几秒后再涨 */
  _now() {
    const S = this.S, E = this.e, k = nowK(S), show = Math.abs(k - 1) > 0.004; if (E.greed.hidden === show) E.greed.hidden = !show; if (!show) { this.c.gx = null; return; }
    if (this.set('gx', E.gx, '×' + n1(k))) { this.kick(E.greed, 'stamp'); this.kick(E.right, 'pop'); }
    const t = S.take.f.ticker, every = t ? PRICE.tickEvery : PRICE.greedEvery, n = Math.floor(S.run.overT / every), cap = t ? PRICE.tick0 + PRICE.tickStep * n >= PRICE.tickCap - 1e-6 : PRICE.greed0 + PRICE.greedStep * n >= PRICE.greedCap - 1e-6; this.set('gn', E.gn, !S.out ? '' : cap ? L('封顶', 'Max') : L(`${Math.ceil(every - (S.run.overT % every))}秒 ↑`, `${Math.ceil(every - (S.run.overT % every))}s ↑`));
  }
  /** 手里和背上一共占几格车位 */
  _mine(P) { const H = P.held; let n = P.bagSlots; if (!H) return n; if (H.bars) for (const b of H.bars) n += slotsOf(b.it); else if (Array.isArray(H.h)) for (const b of H.h) n += slotsOf(b.it); else if (H.item) n += LOOT[H.item.type].free ? 0 : slotsOf(H.item); else if (H.p) n += H.p.slots ?? LOOT[H.p.type].slots; else n += H.slots || 0; return n; }
  /** 车厢这一行：一格一个车位。实心 = 已装，斜纹 = 手里和背上的，红边 = 要换下来的旧货，金框 = 镇店货；拖斗单独一小段。合成一个字符串，变了才重画 */
  _load(P) {
    const E = this.e, V = this.S.van, W = V.trailer || V.roof, mine = this._mine(P), gem = this.S.run.cargo.find((c) => c.trophy)?.slots || 0, full = V.full > V.total - 1 / 16, s = `${V.used}|${V.cap}|${mine}|${gem}|${W ? W.used + '/' + W.cap : ''}`; if (this.c.load === s) return; this.c.load = s;
    const unit = V.total > 48 ? 4 : V.total > 24 ? 2 : 1, fit = Math.min(mine, V.cap - V.used), over = Math.max(0, mine - fit - (W ? W.cap - W.used : 0));
    if (this.c.lcap !== V.cap || this.c.tcap !== W?.cap) {
      this.c.lcap = V.cap; this.c.tcap = W?.cap; E.ldA.style.setProperty('--n', V.cap / unit); E.ldA.style.flexGrow = V.cap;
      if (W) { E.ldB.style.setProperty('--n', W.cap / unit); E.ldB.style.flexGrow = W.cap; }
    }
    this.bar('lf', E.ldF, V.used / V.cap); this.clip('lg', E.ldG, (V.used + fit) / V.cap);
    const o = Math.min(over, V.used); if (E.ldR.hidden === (o > 0)) E.ldR.hidden = !(o > 0); if (o > 0) { E.ldR.style.left = `${((V.used - o) / V.cap) * 100}%`; E.ldR.style.width = `${(o / V.cap) * 100}%`; } if (E.ldT.hidden === !!gem) E.ldT.hidden = !gem; if (gem) E.ldT.style.width = `${(gem / V.cap) * 100}%`;
    if (E.ldB.hidden === !!W) E.ldB.hidden = !W; if (W) { this.bar('le', E.ldE, W.used / W.cap); this.clip('lh', E.ldH, (W.used + Math.min(mine - fit, W.cap - W.used)) / W.cap); }
    if (V.roof) {
      this.cls('lu', E.load, 'full', full); this.set('ll',E.ldL,L('车厢','Cargo Bay')); this.set('ln',E.ldN, `${+V.used.toFixed(1)}/${V.cap}`);
      if (this.set('top',E.top,`${+W.used.toFixed(1)}/${W.cap}`) && W.used) this.kick(E.top,full ? 'shake' : 'pop'); return;
    }
    this.cls('lu', E.load, 'full', full); if (this.set('ll', E.ldL, full ? L('车满了，换贵的', 'Full. Trade up') : this.onlyBay || L('车位', 'Van space')) && full) this.kick(E.load, 'shake'); this.set('ln', E.ldN, V.label());
  }
  /** 体力环：跟在角色旁边，满了就淡出 */
  _stamina(P) {
    const E = this.e, sp = P.stamina / P.st.stamina, b = this.body, on = this.S.phase === 'play' && !P.grab && (sp < 0.985 || P.winded); this.cls('so', E.sta, 'on', on); if (!on) return;
    const q = Math.round(sp * 50) * 2; if (this.c.sq !== q) { this.c.sq = q; if(this.stamina)this.stamina(q);else E.staV.style.strokeDashoffset = 100 - q; } this.cls('sw', E.sta, 'low', P.winded || sp < 0.25);
    move(E.sta,`translate(${(b[2] + 4).toFixed(1)}px,${(b[1] + (b[3] - b[1]) * 0.3).toFixed(1)}px)`);
  }
  // ---------- 手持物状态 ----------
  _hold(P) {
    const E = this.e, H = P.held, kind = H ? H.kind : 'bag';
    if (kind !== this._holdKey) {
      this._holdKey = kind; const o = (this.o = {}), N = (t) => h('span', t), bar = (cls, ...k) => (o.trk = h('div.trk' + cls, (o.f = h('i.f')), ...k));
      const cells = (n) => o.trk.style.setProperty('--n', n > 24 ? n / 2 : n), name = H?.name || LOOT[H?.item?.type || H?.p?.type]?.name || '';
      const put = (...k) => { E.hold.className = 'hh-hold k-' + kind; E.hold.replaceChildren(...k); };
      if (kind === 'bag') { put(icon('backpack'), (o.n = h('b.num')), bar('.hpp'), (o.v = h('em.num'))); cells(P.bagCap);o.n._roll=o.v._roll=this.fast; }
      else if (H.counter) put(icon(H.icon), h('div.col', h('div.ln', N(name), (o.n = h('b.num')), (o.v = h('em.num'))), bar('.hpp.au')), h('span.hhint', key('throw'), H.counter.tip));
      else if (kind === 'stack') { put(h('div.lvl', h('i.z'), (o.nd = h('i.bb'))), h('div.col', h('div.ln', N(L('金条', 'Gold bar')), (o.n = h('b.num')), (o.v = h('em.num'))), bar('.hpp.au')), h('span.hhint', key('throw'), L('放下', 'Drop'))); cells(P.st.stackMax); }
      else if (kind === 'sack') put(icon('toss'), (o.t = N('')), bar('.pow'));
      else if (kind === 'hook') put(icon('winch'), N(L('走到金像旁，挂上钢索', 'Hook the cable to a statue')));
      else if (H.item && H.item.q !== undefined && !H.p) put(icon(kind === 'cart' ? 'push' : H.item.type === 'trophy' ? 'tab_trophy' : 'fragile'), h('div.col', h('div.ln', N(kind === 'relic' ? name : L('完好', 'Mint')), (o.n = h('b.num')), (o.v = h('em.num'))), bar('.art')));
      else if (H.p) put(icon('push'), h('div.col', h('div.ln', N(name), (o.v = h('em.num'))), bar('.spd')));
      else put(icon(H.icon || 'gloves'), N(name)); // 插件自己发明的手持物：写 H.icon、H.name
      this.kick(E.hold, 'rise');
    }
    const o = this.o, S = this.S, touch = S.input.touch; let ring = null, lock = false;
    const fill = (v) => { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (o.q !== v) { o.q = v; o.f.style.transform = `scaleX(${v})`; } }, z = (el, v) => { if (el._z !== v) el.dataset.z = el._z = v; };
    if (kind === 'bag') { const f = P.bagSlots / P.bagCap; if (this.txt(o.n, `${Math.round(P.bagSlots * BAG)}/${Math.round(P.bagCap * BAG)}`) || o.len !== P.bag.length) { o.len = P.bag.length; this.txt(o.v, P.bag.length ? money(P.bagValue(),true) : ''); z(E.hold, f >= 0.999 ? 'full' : ''); } fill(f); }
    else if (H.counter) { const c = H.counter; this.txt(o.n, c.cap ? L(`${c.slots}/${c.cap} 格`,touch ? `${c.slots}/${c.cap} slots` : `${c.slots}/${c.cap}`) : '×' + H.h.length); this.txt(o.v, c.value ? money(c.value,true) : ''); fill(c.fill); z(E.hold, c.warn ? 2 : c.cap && c.slots >= c.cap ? 'full' : 0); ring = c.charge || null; }
    else if (kind === 'stack') { // 水平仪：气泡往哪边跑，塔就往哪边倒
      if (this.txt(o.n, `${H.bars.length}/${P.st.stackMax}`)) { let v = 0; for (const b of H.bars) v += S.take.worth(b.it); this.txt(o.v, money(v,true)); } fill(H.bars.length / P.st.stackMax);
      const m = clamp(H.danger / 1.28, 0, 1), k = 19 / 1.28; o.nd.style.transform = `translate(${clamp(H.tx * k, -19, 19).toFixed(1)}px,${clamp(H.tz * k, -19, 19).toFixed(1)}px)`; z(E.hold, m > 0.66 ? 2 : m > 0.45 ? 1 : 0);
    }
    else if (kind === 'sack') { // 点一下就中；按住越蓄越猛，条子到顶那一下是金的
      const c = P.charge > 0 ? P.charge : 0, T = S.carry.toss; lock = T.view.shown && T.v.lock; this.txt(o.t, c ? (lock && T.gold ? L('就是现在！', 'Now!') : lock ? L('松手就中', 'Let go to score') : L('松手扔出去', 'Let go to throw')) : touch ? L('点「抛」就扔，拖着指方向', 'Tap Throw, drag to aim') : S.input.aimBy === 'mouse' ? L(`点${MOUSECAP.throw}就扔，按住更猛`, `${MOUSECAP.throw}, hold for power`) : keyedText(L('点 {throw} 就扔，按住更猛', 'Tap {throw}, hold for power'))); fill(c); z(E.hold, lock && c ? 'lock' : ''); if (c) ring = c;
    }
    else if (o.n && H.item) { const q = H.item.q; this.txt(o.n, `${Math.floor(q * 100)}%`); this.txt(o.v, LOOT[H.item.type].free ? '' : money(S.take.worth(H.item),true)); fill(q); z(E.hold, q >= 0.99 ? 0 : q > 0.7 ? 1 : 2); }
    else if (H.p) { const v = clamp(Math.abs(H.v) / (H.p.v || 4.6), 0, 1); this.txt(o.v, H.p.free ? '' : money(S.heavy.worth(H.p),true)); fill(v); z(E.hold, v > 0.62 ? 2 : 0); }
    if (P.charge > 0) { ring = P.charge; lock = S.carry.toss.v.lock; } else if (S.interact.alt?.prog > 0) ring = S.interact.alt.prog;
    S.input.setRing('throw', ring, lock ? 'lock' : ''); if (H && !this.lb.throw && !S.interact.alt) S.input.setMood('throw', lock ? 'hot' : '');
  }
  txt(el, v) { if (el._t === v) return false; el._t = v; write(el,v); return true; }
  // ---------- 提示票签 ----------
  _tip(dt) {
    const S = this.S, E = this.e, t = S.interact.cur, el = E.tip, P = S.player, H0 = P.held, I = S.input, A = S.interact.alt; this.tipR = null;
    const q = !t?.plug ? S.interact.offer : null, tap = q && t && !t.dim && (t.mode === 'dual' ? t.tap : t.mode === 'tap' ? t.verb : null); // 插件要“按住”：点按还有用的写两行，没用的只写按住那行
    const grab = S.phase === 'play' && P.grab;
    if (grab) {
      if (E.mash.hidden || this._touchMash !== I.touch) {
        this._touchMash = I.touch; E.mash.hidden = false;
        E.mash.replaceChildren(I.touch ? L('连点右下角的', 'Keep tapping') : L('连按', 'Keep pressing'), key('action', { ic: 'power' }), I.touch ? L('「挣脱」！', 'Wriggle free!') : L('甩开保安！', 'to wriggle free!'), (E.free = h('i')));
      }
      E.free.style.transform = `scaleX(${Math.min(1, grab.t / grab.dur)})`;
    } else if (!E.mash.hidden) E.mash.hidden = true;
    const show = !grab && t && !t.quiet && S.phase === 'play' && !(t.busy && !q && (P.speed > 1.2 && this._force < S.t)); // “手里占着”只在停下来或按了键时提示，路过不打扰
    if (S.phase === 'play' || S.phase === 'intro') this._labels(dt, t && !t.dim ? t : q ? this._offer(q, t) : null, H0);
    if (!show) { if (!el.hidden && (grab || S.phase !== 'play' || (this._gone += dt) > TIP.linger)) { el.hidden = E.pick.hidden = true; this._tk = null; } if (!el.hidden) this.tipR = this._tipR; return; } this._gone = 0; // 两样东西中间空一小步，票签留着别闪
    // 扫钞和叠金时只改剩余数。票签、按键和进度条不随每一捆重建。
    const count = t.sh && !q && !A && !t.dim && t.mode!=='dual' && t.sub;
    const k = t.verb + '|' + (count ? '#' : t.sub || '') + '|' + (t.tap || '') + '|' + t.val + (t.q || '') + t.mode + t.dim + I.touch + (t.busy ? H0?.kind : '') + '|' + (A?.verb || '') + '|' + (q?.verb || '');
    if (k !== this._tk) {
      const fresh = this._tt !== t, open = el.hidden; this._tk = k; this._tt = t; const touch = I.touch, press = (m) => (m === 'hold' ? L('按住', 'Hold') : L('点按', 'Tap')), kb = (m, b = 'action') => (touch && b === 'action' ? h('kbd.tch', press(m)) : key(b)), how = (m, b) => (touch && (b || 'action') === 'action' ? null : h('small.hhw', press(m)));
      const row = (m, txt, cls = '', b) => h('div.rw' + cls, kb(m, b), how(m, b), h('b', txt));
      this._count = count ? h('small',t.sub) : null;
      if(this._count && this.fast)number(this._count,t.sub);
      const main = q ? (tap ? [h('div.htwo', row('hold', q.verb), row('tap', tap, '.alt'))] : [h('div.kw', kb('hold'), how('hold')), h('div.htx', h('b', q.verb), h('small', q.sub || t.verb))])
        : t.dim ? [icon(t.busy ? { stack: 'stack', sack: 'toss', art: 'fragile', hook: 'winch' }[H0?.kind] || 'lock' : t.lockIc || 'lock'), h('div.htx', h('b', t.verb), t.sub ? h('small', t.sub) : null)]
        : t.mode === 'dual' ? [h('div.htwo', row('hold', t.verb), row('tap', t.tap, '.alt'))]
        : A ? [h('div.htwo', row(t.mode, t.verb), t.kind==='tramp' && t.sub ? h('small',t.sub) : null, row(A.sec ? 'hold' : 'tap', A.verb, '.alt', A.key || 'throw'))]
        : [h('div.kw', kb(t.mode), t.mode === 'hold' ? how('hold') : null), h('div.htx', h('b', t.verb), this._count || (t.sub ? h('small', t.sub) : null))];
      const val = t.val ? h('em.num', money(t.val,true)) : t.q ? h('em.num', t.q) : null;
      el.className = 'hh-tip' + (t.dim && !q ? ' dim' : '') + (val ? ' val' : ''); el.replaceChildren(h('div.tb', (this.ring = h('i.pg')), ...main), val ? h('div.sv', val) : ''); this._pg = -1;
      if (open) { this.kick(el, 'rise'); this._tipNew = true; } if (fresh) { E.goal._ct = E.arrow._ct = E.mark._ct = 0; /* 水滴这一帧就重挑位置 */ }
      if (open) el.hidden = false;
    } else if(this._count && this.fast)number(this._count,t.sub);
    else if (this._count && this._count.firstChild.data!==t.sub) this._count.firstChild.data=t.sub;
    const pg = Math.round(clamp(t.prog || 0, 0, 1) * 100); if (this._pg !== pg) { this._pg = pg; this.ring.style.transform = `scaleX(${pg / 100})`; }
    // 位置：跟人不跟目标，固定在脚下，换目标只换字、不挪窝。脚下压住别的面板才换到头顶，换过去就待着，等原来那边空够半秒再回来
    if (!this._tw) { const b = this.body; move(el,`translate(${(b[0]+b[2]) / 2}px,${b[3]+12}px) translateX(-50%)`); return; }
    const W = S.engine.w, H = S.engine.h, w = this._tw, hh = this._th, b = this.body, x = clamp((b[0] + b[2] - w) / 2, 8, W - w - 8), at = (up) => clamp(up ? b[1] - 10 - hh : b[3] + 12, 8, H - hh - 8);
    const hit = (up) => { let n = 0; const y = at(up); for (const r of this.rects) n += over(r, x, y, w, hh); return n > w * hh * TIP.cover; };
    if (this._tipNew) { this._tipUp = hit(false) && !hit(true); this._tipT = 0; } else if (this._tipUp ? !hit(false) : hit(false) && !hit(true)) { if ((this._tipT += dt) > TIP.stay) { this._tipUp = !this._tipUp; this._tipT = 0; } } else this._tipT = 0;
    const y = at(this._tipUp), k2 = this._tipNew ? 1 : 1 - Math.exp(-TIP.ease * dt); this._tipNew = false; this._tx = (this._tx ?? x) + (x - (this._tx ?? x)) * k2; this._ty = (this._ty ?? y) + (y - (this._ty ?? y)) * k2;
    if (t.plug) hide(E.pick); else { // 金色小箭头点在那件东西上头：字不跟着跑，靠它看出说的是哪件
      S.engine.project(_v.set(t.x, t.y, t.z), S.camera, _p); const q = E.pick.hidden ? 1 : 1 - Math.exp(-TIP.point * dt); this._px = (this._px ?? _p.x) + (_p.x - (this._px ?? _p.x)) * q; this._py = (this._py ?? _p.y) + (_p.y - (this._py ?? _p.y)) * q;
      move(E.pick,`translate(${this._px.toFixed(1)}px,${this._py.toFixed(1)}px)`); if (E.pick.hidden === (_p.z < 1)) E.pick.hidden = !(_p.z < 1);
    }
    move(el,`translate(${this._tx.toFixed(1)}px,${this._ty.toFixed(1)}px)`); if (el.hidden) el.hidden = false; this._tipR = this.tipR = [x - 4, y - 4, x + w + 4, y + hh + 4];
  }
  /** 灰着的目标被插件接过去按住：触屏按钮上写插件的字 */
  _offer(q, t) { const o = (this._q ||= { prog: 0 }); o.touch = q.touch || q.verb; o.ic = q.ic || t?.ic; return o; }
  /** 触屏按钮和按键栏上的字和图标。插件的 label 每 0.1 秒问一遍，没人要才用自己的 */
  _labels(dt, t, H) {
    const S = this.S, I = S.input, M = S.mods, lk = S.crack.lock, g = S.player.grab, A = S.interact.alt, drive = !!H?.drive;
    if ((this._lbT -= dt) <= 0) { this._lbT = 0.1; for (const n of ['action','throw']) this.lb[n] = lk || g ? null : M.first('label',n) || null;
      for (const n of TOOL_KEYS) { const id = S.run.kit[n]; this.lb[n] = !id || lk || g ? null : { text:BTN[id] || TEXT[id].name, ic:id, ...M.gadget(id,'label',n) };
        const text = this.toolText[n], next = this.lb[n]?.text; if (text && next && text.data !== next) text.data = next;
      }
    }
    const put = (n, b) => { I.setLabel(n, b.n === undefined ? b.text : `${b.text}\n${b.n}`, b.ic); I.setMood(n, b.busy ? 'idle' : 'hot'); }, { action: a, throw: b } = this.lb;
    if (a && !g) put('action', a);
    else { I.setLabel('action', lk ? L('撬！', 'Pick!') : g ? L('挣脱', 'wriggle free') : t ? t.touch : drive ? L('松手', 'Let go') : L('动作', 'Use'), lk ? 'pick' : g ? 'power' : t ? t.ic : 'gloves'); I.setMood('action', lk || g || (t && !(t.prog > 0)) ? 'hot' : t || drive ? '' : 'idle'); }
    I.setRing('action', g ? g.t / g.dur : t && t.prog > 0 ? t.prog : null);
    if (A) { I.setLabel('throw', A.touch || A.verb, A.ic || 'arm'); I.setMood('throw', 'hot'); } else if (b) put('throw', b); else if (!H || drive) I.setLabel('throw', null); else if (H.kind === 'sack') I.setLabel('throw', L('抛', 'Throw'), 'arm'); else I.setLabel('throw', L('放下', 'Drop'), 'down');
    for (const n of TOOL_KEYS) if (this.lb[n]) put(n,this.lb[n]); else I.setLabel(n,null);
  }
  nudge() { this._force = this.S.t + 1.4; this.kick(this.e.tip, 'no'); }
  /** 点了一下就松手：晃一晃票签，闪亮「按住」 */
  nudgeHold() { this.nudge(); for (const k of this.e.tip.querySelectorAll('.hhw, kbd.tch')) this.kick(k, 'hint'); this.S.audio.play('deny', { vol: 0.45 }); }
  // ---------- 避让 ----------
  /** 量一遍 HUD 各块和玩家占的屏幕位置，供气泡与指针避让 */
  _measure(dt) {
    const S = this.S, E = this.e, P = S.player, b = this.body, H = P.held, top = H?.kind === 'stack' ? Math.max(1.8, 1.3 + H.bars.length * 0.13) : Math.max(1.8, H?.counter?.top || 0);
    S.engine.project(_v.set(P.pos.x, 0, P.pos.z), S.camera, _p); const x = _p.x, y1 = _p.y; S.engine.project(_v.setY(top), S.camera, _p); const y0 = _p.y, w = 0.45 * (y1 - y0) * (1.8 / top); b[0] = x - w; b[1] = y0 - 2; b[2] = x + w; b[3] = y1 + 6;
    // 脚边有道具在动时，把它一起圈进人物的避让框。票签照常显示和接收按键。
    if (this.subject) {
      const q = this.subject; S.engine.project(_v.set(q.x,q.y,q.z),S.camera,_p);
      b[0] = Math.min(b[0],_p.x-2*w); b[1] = Math.min(b[1],_p.y-2*w); b[2] = Math.max(b[2],_p.x+2*w); b[3] = Math.max(b[3],_p.y+2*w);
    }
    if ((this._mt -= dt) > 0) return; this._mt = 0.2; const L = this.boxes ? null : (this.rects = []);
    if (this.boxes) { this.boxes.disconnect(); this.pads = new Map(); }
    const add = (el, m = 4, k = 1) => { if (el.hidden) return; if (this.boxes) { this.pads.set(el,[m,k]); this.boxes.observe(el); return; } const r = boxOf(el); if (r.width) L.push([r.left - m, r.top - m, r.right + m, r.bottom + m, k]); };
    for (const el of [E.clock, E.radio, E.greed, E.left, E.right, E.pause, E.stat, ...S.ui.toasts.children, ...(this.slots.mid?.children || [])]) add(el);
    add(E.tut, 4, 2.5); add(E.card, 4, 2.5); if (!this.boxes) add(E.lock, 6, 3); // 要读的字、要盯着看的转盘：指示牌（连同它底下那行距离）宁可挪远也别压上去
    if (S.input.touch) for (const n in S.input.tb) if (!S.input.tb[n].classList.contains('off')) add(S.input.tb[n], 2, 3);
    if (S.input.touch && S.input.base) add(S.input.base, 10, 1.5);
    if (this.boxes) for (const [el,k] of this.avoid || []) add(el,6,k);
    const n = S.ui.bannerEl;
    if (!this.boxes) { this.ckB = S.ui.floatTop = boxOf(E.clock).bottom || 0; this.ban = 0; }
    if (!n.hidden) { for (const c of n.children) if (!c.classList.contains('band')) add(c); if (this.boxes) add(n); else this.ban = boxOf(n).bottom; }
  }
  // ---------- 开锁：保险柜转盘 ----------
  _buildLock() {
    const o = (this.lk = {}), g = svg('svg', { viewBox: '-104 -104 208 208' });
    g.innerHTML = '<defs><linearGradient id="hhBr" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".34" stop-color="#e2a83a"/><stop offset=".62" stop-color="#8f5a12"/><stop offset="1" stop-color="#f0c05a"/></linearGradient><radialGradient id="hhFc" cy=".38"><stop offset="0" stop-color="#4a342b"/><stop offset=".72" stop-color="#2a1a15"/><stop offset="1" stop-color="#180c09"/></radialGradient></defs>';
    g.append(svg('circle', { r: 101, class: 'rim' }), svg('circle', { r: 101, class: 'rl' }), svg('circle', { r: 89, class: 'face' }));
    let tk = '', tl = ''; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.2832, big = i % 5 === 0, q = `M${(Math.sin(a) * 85).toFixed(1)} ${(-Math.cos(a) * 85).toFixed(1)}L${(Math.sin(a) * (big ? 78 : 81.5)).toFixed(1)} ${(-Math.cos(a) * (big ? 78 : 81.5)).toFixed(1)}`; big ? (tl += q) : (tk += q); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; tk += `M${(Math.sin(a) * 93).toFixed(1)} ${(-Math.cos(a) * 93).toFixed(1)}L${(Math.sin(a) * 98).toFixed(1)} ${(-Math.cos(a) * 98).toFixed(1)}`; } // 外圈滚花
    g.append(svg('path', { d: tk, class: 'tk' }), svg('path', { d: tl, class: 'tl' }), svg('circle', { r: 62, class: 'slot' }));
    o.zone = svg('path', { class: 'zone' }); o.core = svg('path', { class: 'core' }); g.append(o.zone, o.core);
    o.nd = h('i.nd', { html: '<svg viewBox="-104 -104 208 208"><path class="s" d="M-4 14 0-80 4 14z" transform="translate(2 4)"/><path d="M-4.500 16 0-80 0 16z"/><path class="d" d="M0-80 4.500 16H0z"/></svg>' });
    // 锁盘只提示撬锁。平时动作键在扫钞、搬货之间切换，不必重画藏着的锁盘。
    o.pins = h('div.hpins'); o.tip = h('span'); o.rp = h('i.rp'); o.face = h('div.fcx', g, o.nd, h('i.hcb'), o.pins, o.rp); this.e.lock.append(o.face, h('div.hcue', (o.key = key('action',{ic:'pick'})), o.tip));
  }
  lock(k, ok = false) {
    const el = this.e.lock, o = this.lk; if (!k) { if (ok) { this._done = true; const L = o.pins.lastChild; L?.classList.add('on'); this.kick(o.rp, 'ring'); this.kick(o.face, 'ok'); clearTimeout(this._lt); this._lt = setTimeout(() => { el.hidden = true; this._done = false; }, 205); } else el.hidden = true; return; }
    if (el.hidden || this._done) { clearTimeout(this._lt); this._done = false; el.hidden = false; this._mt = 0; this.kick(o.face, 'dial'); o.pins.replaceChildren(...Array.from({ length: k.pins }, () => h('i'))); const tc = this.S.input.touch; o.key.hidden = tc; this.txt(o.tip, tc ? L('指针进绿区就点「撬」', 'Tap Pick when the needle hits green') : L('指针进绿区时按下', 'Press when the needle hits green')); this._kz = null; this._kp = k.pin; }
    if (this._kp !== k.pin) { this._kp = k.pin; const p = o.pins.children[k.pin - 1]; if (p) { p.classList.add(k.core0 ? 'au' : 'on'); this.kick(p, 'star'); } el.dataset.r = k.core0 ? 'gold' : ''; this.kick(o.rp, 'ring'); }
    if (this._kz !== k.c) { this._kz = k.c; o.zone.setAttribute('d', arc(66, k.c - k.w / 2, k.c + k.w / 2)); o.core.setAttribute('d', arc(66, k.c - k.core / 2, k.c + k.core / 2)); [...o.pins.children].forEach((p, i) => { if (i < k.pin && !p.className) p.className = 'on'; }); }
    o.nd.style.transform = `rotate(${k.ang.toFixed(3)}rad)`;
    // 转盘连同下方提示整体摆放：竖屏放玩家脚下，矮横屏放旁边，桌面放头顶或侧面
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = S.cam.lay, tc = S.input.touch, sc = lay === 'd' ? 1 : H < 400 ? 0.8 : 0.88, hw = 104 * sc, hh = 126 * sc, right = Math.sin(k.b.yaw) > 0.3; S.engine.project(_v.copy(S.player.pos).setY(1.2), S.camera, _p); let x = _p.x, y = _p.y;
    if (lay === 'p') { x = tc ? W / 2 : x; y += 48 + hh; } else if (lay === 's') x += (hw + 38) * (right ? 1 : -1); else { y -= 190; if (W > 700 && k.b.yaw !== 0) x += right ? 190 : -190; }
    if (lay === 'd' && y < 85 + hh && x === _p.x) x += W - x > 420 ? 190 : -190; // 头顶放不下就挪到旁边，别盖住角色
    x = clamp(x, hw + 8, W - hw - (lay === 's' && tc ? 112 : 8)); y = clamp(y, (lay === 's' ? 64 : lay === 'p' ? 130 : 105) + hh, H - hh - (lay === 'p' && tc ? 150 : 8));
    // 开锁当帧就要让位。转盘在这里摆，直接用刚算出的矩形，无需等异步量到。
    if (this.boxes) this.lockBox = [x-hw-6,y-hh-6,x+hw+6,y+hh+6];
    move(el,`translate(${(x + Math.sin(k.shake * 40) * k.shake * 9).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(sc * (1 + k.hit * 0.06)).toFixed(3)})`); const f = k.flash > 0.05 ? 'bad' : k.hit > 0.05 ? (k.core0 ? 'gold' : 'good') : ''; if (el._f !== f) el.dataset.f = el._f = f;
  }
  // ---------- 屏幕边缘指针 ----------
  _edge(el, x, z, y, label, lt, dt, force = false) {
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = this.lay; S.engine.project(_v.set(x, y, z), S.camera, _p); const pad = 46, top = Math.max(PACE.clockSpace[lay] || PACE.clockSpace.d, this.ckB + 30, this.ban ? this.ban + 40 : 0), bot = S.input.touch && lay === 'p' ? 262 : lay === 's' ? 92 : 146;
    const inside = _p.x > pad && _p.x < W - pad && _p.y > top - 34 && _p.y < H - bot + 30 && _p.z < 1;
    if (inside && !force) { hide(el); return; }
    const cx = W / 2, cy = (top + H - bot) / 2; let dx = _p.x - cx, dy = _p.y - cy; if (_p.z > 1) { dx = -dx; dy = -dy; }
    const k = inside ? 1 : Math.min((W / 2 - pad) / Math.max(1, Math.abs(dx)), ((H - bot - top) / 2) / Math.max(1, Math.abs(dy)), 1), x0 = cx + dx * k, y0 = cy + dy * k;
    // 让位：在附近的候选位置里挑一个，不压 HUD、玩家、气泡和先摆好的指针，又离原位最近
    const fresh = el.hidden; if (fresh) { el._px = el._py = 0; el._ct = 0; }
    if ((el._ct -= dt) <= 0) {
      el._ct = 0.12; let bs = 1e9, bx = 0, by = 0;
      for (const oy of OY) for (const ox of OX) {
        const px = x0 + ox, py = y0 + oy; if (ox || oy) if (px < pad - 6 || px > W - pad + 6 || py < top - 30 || py > H - bot + 24) continue;
        let c = Math.hypot(ox, oy) + Math.hypot(ox - el._px, oy - el._py) * 0.35; if (c > bs) continue;
        const o = (r, k) => { c += over(r, px - 31, py - 31, 62, 78) * k; }; for (const r of this.placed) o(r, r === this.tipR ? 2 : 0.2); for (const r of this.rects) o(r, 0.06 * r[4]); if (this.lockBox && !this.e.lock.hidden) o(this.lockBox, 0.18); if (!inside) o(this.body, 0.3);
        if (c < bs) { bs = c; bx = ox; by = oy; }
      }
      el._px = bx; el._py = by;
    }
    const quick = el._cv ? 24 : 12; el._ox = fresh ? el._px : damp(el._ox, el._px, quick, dt); el._oy = fresh ? el._py : damp(el._oy, el._py, quick, dt); const qx = x0 + el._px, qy = y0 + el._py; this.placed.push([qx - 31, qy - 31, qx + 31, qy + 47]);
    const sx = x0 + el._ox, sy = y0 + el._oy; if (fresh) { el.hidden = false; this.kick(el._pt, 'pop'); } move(el,`translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`);
    const cv = !!this.tipR && over(this.tipR, sx - 31, sy - 31, 62, 78) > 60; if (el._cv !== cv) { el._cv = cv; el.style.opacity = cv ? 0 : ''; } // 正往旁边让、或者屏幕太小实在让不开：票签上的字要紧，箭头先不画，等它收了再露
    if (el === this.e.arrow && this.delivery) this.delivery.draw(sx, sy, W);
    const a = (inside ? 1.5708 : _p.z > 1 ? Math.atan2(dy, dx) : Math.atan2(_p.y - sy, _p.x - sx)).toFixed(2); if (el._a !== a) { el._a = a; el._pt.style.transform = `rotate(${a - 0.7854}rad)`; } this.txt(lt, label); // 水滴的尖角本来朝右下 45 度
  }
  // 找回道具沿用金色水滴，和车尾、钢索一起避让，走近即撤。
  find(at,ic,done) { this.guide={ x:at.x, z:at.z, ic, done, end:this.S.t+KIT.point }; }
  _edges(dt) {
    const S = this.S, v = S.van.at, P = S.player, p = P.pos, E = this.e, D = (x, z) => `${Math.round(Math.hypot(x - p.x, z - p.z))}m`;
    if (S.phase !== 'play' || P.grab) { hide(E.arrow); hide(E.mark); hide(E.goal); return; }
    this.placed = this.tipR ? [this.tipR] : [];
    // 引导目标优先：在画面外时给一个金色指针
    if (this.guide && (this.guide.end<=S.t || this.guide.done())) this.guide=null;
    const g = S.api.coach?.active ? S.tut.goal : this.guide || S.tut.goal, load = !!(P.held && !P.held.empty || P.bag.length);
    this.cls('finder',E.goal,'find',g && g===this.guide);
    if (g) { if (this.set('gi', E.goalI, g.ic)) E.goalI.replaceChildren(icon(g.ic)); this._edge(E.goal, g.x, g.z, 0.6, D(g.x, g.z), E.goalT, dt); } else hide(E.goal);
    // 面包车：手里有货指车尾，空手（或已经在车旁）指驾驶座
    if (this.delivery) this._edge(E.arrow, v.x, v.rear, S.van.mouth.y, D(v.x,v.rear), E.arrowT, dt);
    else if (g && g!==this.guide && (!load || g.ic === 'tab_van')) hide(E.arrow);
    else { const dr = v.door, seat = !load || Math.hypot(dr.x - p.x, dr.z - p.z) < 3.4, x = seat ? dr.x : v.x, z = seat ? dr.z : v.rear + 1.5; this._edge(E.arrow, x, z, 0, D(x, z), E.arrowT, dt); }
    const d = S.heavy.drag.find((q) => q.s.state === 'jam') || S.heavy.drag[0];
    if (d) this._edge(E.mark, d.s.x, d.s.z, 3, d.s.state === 'jam' ? L('卡住！踹它', 'Stuck! Kick it') : `${Math.round((d.done / d.len) * 100)}%`, E.markT, dt, true); else hide(E.mark);
    this.cls('mj', E.mark, 'jam', d?.s.state === 'jam');
  }
  /** 画面边缘的氛围：警报是左右交替的警灯，最后 15 秒随秒针收紧，被拍到泛黄 */
  _edgeFx() {
    const E = this.e, S = this.S, live = S.phase !== 'intro', m = S.alarm && live ? 'alarm' : this._seen ? 'cam' : S.phase === 'play' && S.time <= 15 && S.clockTalk ? 'hot' : ''; if (this.c.vg !== m) { this.c.vg = m; if (S.engine.coarse) S.engine.warning = m; else E.vig.dataset.m = m; }
    S.engine.hold.vignette = m === 'alarm' ? 0.12 : m === 'hot' ? 0.12 + (1 - S.time / 15) * 0.2 : 0;
  }
  // ---------- 事件反馈 ----------
  /** 手机上横幅和对讲机挤在同一行：横幅在，就等它走了再说 */
  _narrow() { const e = this.S.engine; return (e.w <= 760 || e.h <= 480) && !this.S.ui.bannerEl.hidden; }
  /** 对讲机插话：倒计时下面冒出一行，说完就收 */
  radio(text, sec = 3.2) { const E = this.e; if (this._narrow()) { this._rq = [text, sec]; return; } this.txt(E.radioT, text); E.radio.hidden = false; this._rt = sec; this.kick(E.radio, 'rise'); this.S.audio.play('radio', { vol: 0.7 }); }
  /** 「安保 N 秒后赶到」飞进倒计时，开始读秒 */
  armed() { this.kick(this.e.clock, 'loss'); this.S.engine.pulse('chroma', 0.4); }
  seen(on) { this._seen = on; this.cls('cs', this.e.clock, 'fast', on); }
  pop() { this.kick(this.e.hold, 'bump'); }
  flash() { this.kick(this.e.stat, 'shake'); }
  hurt() { if (this.S.engine.coarse) this.S.engine.pulse('red', PACE.warn.hit); else this.kick(this.e.hurt, 'hit'); this.S.engine.pulse('chroma', 0.9); this.S.engine.pulse('vignette', 0.6); }
  white() { this.S.engine.pulse('flash', 0.96); }
  /** 掉了几秒：钟抖一下。飘字由场景的 noise / hurry 管 */
  lost() { this.kick(this.e.clock, 'loss'); this.S.engine.pulse('chroma', 0.45); }
  onGrab() { this.hurt(); this.kick(this.e.hearts, 'star'); }
  alert(kind, text) { this.S.ui.toast(text, 'bad', 2400); }
  toastGood(t) { this.S.ui.toast(t, 'good', 2000); }
  // ---------- 引导 ----------
  /** 分步引导票签。step: {n,total,title,text} | null */
  tut(step, done = false) {
    const el = this.e.tut; if (!step) { el.hidden = true; return; }
    if (done) { el.classList.add('done'); this.kick(el.querySelector('.ck'), 'stamp'); return; }
    el.className = 'hh-tut'; const N = step.total || 6;
    el.replaceChildren(h('div.no', h('b.num', String(step.n)), h('small.num', '/' + N)), h('div.tx', h('b', step.title), h('span', step.text), h('div.dots', Array.from({ length: N }, (_, i) => h('i' + (i < step.n - 1 ? '.on' : i === step.n - 1 ? '.now' : ''))))), h('i.ck', icon('check'))); el.hidden = false; this.kick(el, 'drop');
  }
  /** 新搬法讲解卡。给 null 就收走 */
  card(method, ms = 7000) {
    const M = METHODS[method], el = this.e.card; if (!M) { if (!method) { el.hidden = true; this._cardT = 0; } return; } el.replaceChildren(h('div.no', icon(method)), h('div.tx', h('small', L('新手法', 'New move')), h('b', M.name), h('span', M.desc))); el.hidden = false; this.kick(el, S_W(this.S) ? 'drop' : 'slide'); this._cardT = ms / 1000;
  }
  tick(dt) { if (this._cardT > 0 && (this._cardT -= dt) <= 0) this.e.card.hidden = true; }
}
/** 小图：侧面的巡逻车、银行。画在「安保还有多远」那条路上 */
const COP = '<svg viewBox="0 0 44 24"><path class="gl" d="M14 7 18 2h11l5 5z"/><path class="bd" d="M3 19V12q0-3 4-3.500L12 8l4.500-6q.6-.8 1.700-.8h11.300q1 0 1.700.7L36 8l4 .8q2.500.5 2.500 3V19z"/><path class="wh" d="M12 9.500h20v6H12z"/><path class="wn" d="m15 8 3.700-4.800h4.300V8zM25 3.200h4L32.500 8H25z"/><circle class="ty" cx="12" cy="19" r="4"/><circle class="ty" cx="34" cy="19" r="4"/><circle class="hb" cx="12" cy="19" r="1.600"/><circle class="hb" cx="34" cy="19" r="1.600"/></svg><i class="lr"></i><i class="lb"></i>';
const BANK = '<svg viewBox="0 0 26 26"><path d="M13 1.500 25 8.500v2.500H1V8.500z"/><path d="M3.500 12h3.600v8H3.500zM11.200 12h3.600v8h-3.600zM18.900 12h3.600v8h-3.600zM1.500 21.200h23V24.500h-23z"/></svg>';
const S_W = (S) => S.engine.w <= 760 || S.engine.h <= 480; // 手机上卡片从上方落下，不从右侧滑入
