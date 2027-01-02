// 界面总管。主控只认它：每帧先 poll() 收手指，Game.tick 之后 place() 照着 show 摆。海上那套（hud）、手指（input）都归它管。
// 只往 show.spots 里写 k、p、done，别的一概只看不改。
import './ui.css';
import type { PerspectiveCamera } from 'three';
import { el } from '../dom';
import { Hud, type Box } from '../hud';
import { Input } from '../input';
import type { Game } from '../story/game';
import type { Hands, V3, Who } from '../story/types';
import { Faces } from './faces';
import { End, Start, Title, Turn, Veil } from './front';
import { Ink } from './ink';
import { Lead } from './lead';
import { Purse } from './purse';
import { project, Spots, type Dot } from './spots';
import { Talk } from './talk';

export interface Ties { /** 这个人的头在世界里哪儿；不在场就给 null。气泡跟着它走、也让开它 */ headOf(who: Who): V3 | null; /** 海面在这儿多高 */ seaAt(x: number, z: number): number; /** 有没有存档：头一屏要不要多一个「从头再来」 */ saved?: boolean }
/** 人的头有多大（米，半径），连帽子头发 */ const HEAD = 0.34;
const box = (): Box => ({ x0: 0, y0: 0, x1: 0, y1: 0 }), take = (b: Box, e: Element | null) => { const r = e?.getBoundingClientRect(); b.x0 = r?.left ?? 0; b.y0 = r?.top ?? 0; b.x1 = r?.right ?? 0; b.y1 = r?.bottom ?? 0; };
export class Ui {
  readonly input: Input; readonly hud: Hud; private r: HTMLElement; private ink: Ink; private faces: Faces; private purse: Purse; private talk: Talk; private spots: Spots; private lead: Lead; private start: Start; private end: End; private title: Title; private veil: Veil; private turn: Turn;
  /** 手指碰了屏幕（每一下都叫）：主控在这儿解开声音 */ onAny: (() => void) | null = null; /** 点了「出海」 */ onStart: (() => void) | null = null; /** 从头再来：头一屏、设置、收尾牌三处都走这儿。主控清掉存档、换一个新的 Game 再 use() */ onFresh: (() => void) | null = null; /** 收尾牌：接着在湾里随便钓 */ onStay: (() => void) | null = null; /** 罐子上的数字每跳一格 */ onTick: ((k: number) => void) | null = null;
  private hands: Hands = { x: 0, y: 0, reel: false, cancel: false, bail: false, dash: false, pull: undefined, look: 0, touch: false }; private begun = false; private shut = false; private frozen = false; private W = 0; private H = 0; private U = 1; private S = { t: 0, r: 0, b: 0, l: 0 }; private look = ''; private aboard = false; private p: Dot = { x: 0, y: 0, z: 0 }; private head = { x: 0, y: 0, r: 0 }; private keep: Box[] = []; private at = { faces: box(), purse: box(), gear: box(), none: box() };
  constructor(private root: HTMLElement, private g: Game, private o: Ties) {
    this.input = new Input(root); this.hud = new Hud(root, this.input); const r = (this.r = el(root, 'div', 'g'));
    this.ink = new Ink(root.querySelector<HTMLCanvasElement>('#ink')!, (x, z) => o.seaAt(x, z)); this.veil = new Veil(r); this.lead = new Lead(r); this.faces = new Faces(r); this.purse = new Purse(r); this.spots = new Spots(r); this.talk = new Talk(r); this.title = new Title(r);
    this.end = new End(r, () => this.onStay?.(), () => this.fresh()); this.start = new Start(r, () => this.begin(), () => { this.fresh(); this.begin(); this.born = 1; }); this.turn = new Turn(r); this.hud.corner = this.faces.e; this.hud.till = this.purse.e; this.hud.onReset = () => this.fresh(); this.purse.onTick = (k) => this.onTick?.(k);
    this.input.onAny = () => this.onAny?.(); window.addEventListener('keydown', (e) => { if (this.ready && /^(Space|Enter)$/.test(e.code) && !(e.target as Element).closest?.('button')) this.begin(); });
  }
  /** 画面好了，能点了：露出头一屏 */ private ready = false; open() { this.ready = true; if (!this.begun) this.start.show(true, !!this.o.saved); }
  /** 不等点，直接开始（机器人、跳段用） */ begin() { if (this.begun) return; this.begun = true; this.start.show(false); this.input.spend(); /* 点「出海」那一下不算按大键 */ this.hud.begin(); this.measure(); this.onStart?.(); }
  /** 开始了几秒：头一屏的海本来就亮着，第一格上来是全黑的，就四分之一秒里压下去再亮回来，别一下子黑掉 */ private born = 0;
  private fresh() { this.hud.forget(); this.onFresh?.(); }
  /** 换了一局：旧的那些一概不认 */ use(g: Game) { this.g = g; this.aboard = false; this.hud.reset(); this.input.front(); this.talk.reset(); this.purse.reset(); }
  /** 主控该不该让游戏停着：还没点「出海」、设置开着、正在转手机 */ get paused() { return !this.begun || this.hud.paused || this.turn.on; }

  /** 收手指。paused 是主控自己要停（切到后台）。返回的是同一份对象，别存着 */
  poll(rdt: number, paused: boolean): Hands {
    const h = this.hands, I = this.input; this.frozen = this.turn.tick(); if (this.frozen) return h; // 转手机：手还按着就一直算按着，钟也不走
    const shut = paused || this.hud.paused || !this.begun; if (shut && !this.shut) { I.drop(); this.spots.drop(); } this.shut = shut; const o = I.poll(shut ? 0 : rdt); if (!this.begun && this.ready && I.kind === 'pad' && o.reel) this.begin(); if (shut) { h.x = h.y = 0; h.reel = h.cancel = h.bail = h.dash = h.touch = false; h.pull = undefined; h.look = o.look; return h; }
    h.x = o.x; h.y = o.y; h.reel = o.reel; h.cancel = o.cancel; h.bail = o.bail; h.dash = o.dash; h.pull = o.pull; h.look = o.look; h.touch = I.touched || this.spots.held; return h;
  }

  /** 照 show 摆一遍。在 Game.tick、镜头都走完以后叫 */
  place(rdt: number, cam: PerspectiveCamera, W: number, H: number) {
    const { g, hud, input, talk } = this, S = g.show, s = g.sea.s, h = S.hands, hold = this.shut || this.frozen; if (this.frozen) rdt = 0;
    if (!hold) { for (const e of g.sea.ev) hud.event(e, s); for (const c of g.cues) { if (c.k === 'cut') { talk.cut(); this.ink.cut(); } else if (c.k === 'coins') this.pay(c.n, c.of, cam, W, H); else if (c.k === 'pop' && c.what === 'goal') this.purse.nod(); } }
    // 手指那头要知道的：正蓄着力、正绷着、能不能撒手
    const c = s.cast; input.aiming = c.phase === 'charge'; input.fight = input.level = s.rope.tail === 'fish' && !!s.hooked; input.strain = s.tug.red; input.wide = !!s.soar || (!!s.crest && s.crest.t < 1); input.canBail = !S.hud || !h.key || h.any || (!!s.hooked && g.sea.fast === s.hooked) ? '' /* 头几分钟、写死的那几条：不给撒手 */ : s.rope.tail === 'bait' && c.phase !== 'fly' ? 'bait' : s.hooked && !s.soar && !(s.hooked.mood === 'flip' && s.hooked.dur > 0) ? 'fish' : ''; if (!hold && !input.aiming) input.idle(); input.all = h.any && h.stick !== 'on'; input.still = !S.hud || S.cam.mode !== 'sea';

    const look = `${S.hud ? '' : 'bare '}${h.stick === 'off' ? 'noleft ' : h.stick === 'dim' ? 'numb ' : ''}${h.key ? '' : 'nokey '}${h.bigKey ? 'big ' : ''}${h.wide ? 'wide ' : ''}${S.fade > 0.5 ? 'dark' : ''}`, d = S.actors.dongci; this.aboard = S.age === 'teen' && !!d && (this.aboard || S.hull !== 'none');
    let moved = look !== this.look || W !== this.W || H !== this.H; if (look !== this.look) this.dress(look); if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.ink.size(W, H); } if (this.begun) { moved = this.faces.show(S.faces.on, this.aboard, S.faces.lang, S.faces.dong) || moved; moved = this.purse.show(S.purse, g.coins, hud.carded) || moved; } if (moved) this.measure(); const U = this.U;
    hud.teach = S.hud && h.key ? S.teach.key : ''; hud.word = h.word; hud.cards = S.age === 'teen' && S.hud; hud.hints = S.hud && h.stick === 'on' && !S.mark && !S.silver.on && !S.spots.length; hud.frame(s, rdt, this.hands, cam, this.o.seaAt);

    this.talk.clear(); this.spots.frame(S.spots, cam, W, H, U, rdt, talk.shy); this.lead.frame(S.teach.stick, S.hud && h.stick === 'on' && !input.stick && input.kind !== 'key', hud.hands[0]!, rdt); this.ink.frame(S.mark, S.ring, cam, U, rdt); this.say(rdt, cam, W, H, U); this.purse.tick(rdt); this.title.show(S.title); this.end.show(S.end); if (this.begun) this.born += rdt; this.veil.show(Math.min(S.fade, this.born * 4), S.flash);
  }
  /** 海上那套露哪几样：全是 #hud 上的类名，样式在 ui.css */
  private dress(look: string) { const r = this.root.querySelector('#hud')!.classList; for (const k of ['bare', 'noleft', 'numb', 'nokey', 'big', 'wide', 'dark']) r.toggle(k, look.includes(k)); this.look = look; this.input.remeasure(); }
  private measure() { const { W, H, at } = this; this.U = Math.min(1.25, Math.max(0.62, Math.min(W, H) * 0.00122)); this.hud.size(); const q = getComputedStyle(this.r), n = (k: string) => parseFloat(q.getPropertyValue(k)) || 0; this.S.t = n('padding-top'); this.S.r = n('padding-right'); this.S.b = n('padding-bottom'); this.S.l = n('padding-left'); take(at.faces, this.faces.e); take(at.purse, this.purse.e); take(at.gear, this.root.querySelector('#tools')); }
  /** 说话：先把不许盖的都报一遍，再挑地方 */
  private say(rdt: number, cam: PerspectiveCamera, W: number, H: number, U: number) {
    const { g, hud, talk, p, head, keep, at } = this, S = g.show, l = S.line, f = cam.projectionMatrix.elements[5]! * H * 0.5; if (!l) { talk.frame(null, rdt, null, W, H, U, this.S, keep, false); return; } if (S.hud) hud.avoid(g.sea.s, this.o.seaAt, talk.shy);
    for (const k in S.actors) { if (k === l.by) continue; const v = this.o.headOf(k as Who); if (v && project(cam, v[0], v[1], v[2], W, H, p)) talk.shy(p.x, p.y, (HEAD * f) / p.z + 8); }
    const m = S.mark ?? S.ring; if (m && project(cam, m.x, this.o.seaAt(m.x, m.z), m.z, W, H, p)) talk.shy(p.x, p.y, 74 * U); // 海面上那道白印、那个圈正叫他看着，别盖
    keep.length = 0; keep.push(at.gear); if (S.faces.on) keep.push(at.faces); if (S.purse.on) keep.push(at.purse); if (S.hud) { if (S.hands.stick !== 'off') keep.push(hud.hands[0]!); if (S.hands.key) keep.push(hud.hands[1]!); if (S.cam.mode === 'sea') keep.push(hud.ship); }
    const v = l.by ? this.o.headOf(l.by) : null; if (v) { if (project(cam, v[0], v[1], v[2], W, H, p)) { head.x = p.x; head.y = p.y; head.r = Math.min(H * 0.3, (HEAD * f) / p.z); } else { const e = cam.matrixWorld.elements; head.x = (v[0] - e[12]!) * e[0]! + (v[1] - e[13]!) * e[1]! + (v[2] - e[14]!) * e[2]! < 0 ? 0 : W; head.y = H * 0.4; head.r = 0; } /* 在镜头背后：只知道在哪边 */ } talk.frame(l, rdt, v && head, W, H, U, this.S, keep, g.sea.s.tug.red && S.teach.key === 'up');
  }
  /** 钱从秤上那一筐飞进罐子 */
  private pay(n: number, of: number, cam: PerspectiveCamera, W: number, H: number) { const q = this.g.show.props[`crate${of}` as 'crate1'] ?? this.g.show.props.scale, v = q?.on === 'world' ? q : null, b = v ? null : this.o.headOf('boss'), x = v?.x ?? b?.[0], p = this.p; if (x !== undefined && project(cam, x, v?.y ?? b![1], v?.z ?? b![2], W, H, p)) this.purse.pour(p.x, p.y, n); else this.purse.pour(W * 0.5, H * 0.6, n); }
}
