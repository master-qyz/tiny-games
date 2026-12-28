// 键盘、鼠标、手柄、触屏：方向一条轴，加一个大键，随时换着用。触屏左半边哪里按下哪里就是摇杆，右半边整片都是大键。
// 只有一只手拿鼠标时，按住往左右拖也能压船。最怕的是「按键卡住」：失焦、切走、来电、指头滑出屏幕，一律当作全松开；
// 但那不是玩家松的手，要告诉规则一声（cancel），不然正蓄着力切个窗口鱼就被甩出去了。
// 大键每次按下松开都排进队里，一帧取一个：帧率再低，两帧之间「松开又按下」也不会丢。
import { clamp } from '../src/core/math';
import type { RideInput } from './api';

/** 有的宿主页不许用手柄，一读就抛错：当作没有手柄 */
const pads = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } }, focus = () => { try { window.focus(); } catch { /* 要不到就算了，鼠标触屏照样能玩 */ } };

export class Input {
  readonly out: RideInput = { steer: 0, hold: false, cancel: false }; /** 最近用的是哪一种 */ kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key'; /** 大键最近是用鼠标按的 */ mouse = false; /** 方向用的是箭头键 */ arrows = false;
  /** 触屏摇杆画在哪；null 为没按。fixed 是直接按在屏幕大箭头上的，摇杆的图不用挪过去 */ stick: { x: number; y: number; dx: number; fixed?: boolean } | null = null; /** 此刻屏幕上那几枚大箭头占的地方（中心、半宽、半高）和方向：按在上面就是往那边推 */ way: { x: number; y: number; w: number; h: number; dir: number } | null = null; onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); /** 鼠标、正管着方向的那根指头是哪个指针，没按着是 null。编号不能拿来比大小：iPad、iPhone 给的常常是负数 */ private click: number | null = null; private left: number | null = null;
  /** 左半边搁着的每一根：起点、现在在哪 */ private lefts = new Map<number, { x0: number; x: number; y: number }>(); /** 右半边搁着的每一根：是不是落在大键上、贴不贴屏幕边（多半是手掌）、什么时候按的 */ private rights = new Map<number, { key: boolean; edge: boolean; t: number }>();
  /** 右手此刻算不算按着。看的是「按下」「抬起」这两下，不是认死哪一根：手掌一直搁着，拇指一抬照样算松手 */ private grip = false; private drag = { x: 0, dx: 0 }; private steered = -1e9; private padWas = false; private wait = false;
  /** 大键此刻按没按、还没报给规则的那几次变化、刚才是不是被迫松的手 */ private down = false; private edges: boolean[] = []; private cancel = false; /** 鼠标是在按钮上按下去的，拖到海面上也不算 */ private onUi = false;
  /** 左手刚按下的那一刻：没拖动就抬起来，是冲着鱼点的，也算按了一下大键 */ private poke = { t: 0, x: 0, y: 0, ok: false }; /** 右边那个大键他自己按过没有。没按过的人，一根指头按住左边（按住那条鱼）不动，也当他在拉；按过了就各管各的 */ private handy = false; private press = false;
  /** 每个手柄的摇杆平时停在哪儿：旧手柄会漂，只有明显离开了那儿才算有人在推 */ private rest = new Map<number, number>();
  constructor(el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void) => window.addEventListener(k, f), ui = (e: Event) => (e.target as HTMLElement | null)?.closest?.('button,[data-ui]');
    on('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (ui(e) && /^(Space|Enter|Tab)$/.test(e.code)) || e.code === 'Tab' || e.code === 'Escape') return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); this.keys.add(e.code); this.mark(); if (e.repeat) return;
      if (/^(Key[AD]|Arrow(Left|Right))$/.test(e.code)) { const a = e.code[0] === 'A'; this.steered = performance.now(); if (a !== this.arrows) { this.arrows = a; this.onKind?.(); } } this.use('key', e.code === 'Space' ? false : this.mouse);
    });
    // 按着 Cmd 时别的键抬起来不报，一并清掉
    on('keyup', (e) => { if (/^(Meta|Control|Alt)/.test(e.key)) this.keys.clear(); else this.keys.delete(e.code); this.mark(); });
    const drop = () => this.drop(); on('blur', drop); on('pagehide', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); }); document.addEventListener('freeze', drop);
    // 不设它，浏览器会把拖动当成滚屏抢走
    el.style.touchAction = 'none';
    // 苹果的「点一下再按住」会冒出选字用的放大镜，只有在 touchstart 上拦才拦得住；按钮要放行，不然点不动
    el.addEventListener('touchstart', (e) => { if (!ui(e)) e.preventDefault(); }, { passive: false });
    // 苹果电脑上 Ctrl 加点击也是右键，之后左键抬起来不一定报，只好当它松了；别的时候左键还按着就不许动它
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!(e.buttons & 1) || e.ctrlKey) { this.click = null; this.mark(); } }); for (const k of ['gesturestart', 'dblclick', 'selectstart', 'dragstart']) document.addEventListener(k, (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if ((this.onUi = !!ui(e))) return; e.preventDefault(); focus(); const m = e.pointerType === 'mouse', waited = this.wait; if (m && e.button !== 0) return; this.use(m ? 'key' : 'touch', m); try { el.setPointerCapture(e.pointerId); } catch { /* 指头已经抬起 */ } if (waited) this.wait = false; // 点开始的那根还搁着没抬，又按了一下：这一下是真的
      if (m) { this.click = e.pointerId; this.drag.x = e.clientX; this.drag.dx = 0; } 
      // 手掌、扶着平板的手指常常先搁在屏幕上，不能因为已经有一根按着就不理后来的
      else { const q = this.way, x = e.clientX, y = e.clientY, busy = Math.abs(this.stick?.dx ?? 0) >= 0.12;
        if (q && !busy && Math.abs(x - q.x) < q.w + 14 && Math.abs(y - q.y) < q.h + 18) { this.lefts.set(e.pointerId, { x0: x, x, y }); this.left = e.pointerId; this.stick = { x: x - q.dir * 62, y, dx: q.dir, fixed: true }; this.poke.ok = false; }
        else if (x < innerWidth * 0.5) { this.lefts.set(e.pointerId, { x0: x, x, y }); if (!busy) this.steer(e.pointerId, x, y, !this.wait); }
        else { this.rights.set(e.pointerId, { key: Math.hypot(innerWidth - x - 101, innerHeight - y - 99) < 105, edge: innerWidth - x < 48 || innerHeight - y < 48, t: performance.now() }); this.grip = true; if (!this.wait) this.handy = true; } } this.mark();
    });
    el.addEventListener('pointermove', (e) => {
      // 一个鼠标键按着时，再按、再抬别的键都只报「移动」：左键到底按没按，以 buttons 为准
      if (e.pointerType === 'mouse' && !this.onUi) { const on = !!(e.buttons & 1) && !(e.ctrlKey && this.click === null); if (on && this.click === null) { this.use('key', true); this.click = e.pointerId; this.drag.x = e.clientX; this.drag.dx = 0; } else if (!on) this.click = null; this.mark(); }
      if (e.pointerId === this.click) { const x = e.clientX - this.drag.x; this.drag.dx = clamp((Math.abs(x) - 24) / 90) * Math.sign(x); return; }
      // 先搁着的那根后来推了起来：管方向的那根没在推，就换它管
      const w = this.lefts.get(e.pointerId); if (w) { w.x = e.clientX; w.y = e.clientY; if (e.pointerId !== this.left && Math.abs(w.x - w.x0) > 12 && Math.abs(this.stick?.dx ?? 0) < 0.12) this.steer(e.pointerId, w.x0, w.y, false); }
      // 拖过头，摇杆跟着走，回头立刻就有反应
      if (e.pointerId !== this.left || !this.stick) return; const s = this.stick, d = e.clientX - s.x; s.dx = clamp(d / 48, -1, 1); if (Math.abs(d) > 62) s.x = e.clientX - Math.sign(d) * 62;
    });
    // 页面嵌在别人的框里时，上面拦掉了默认动作，浏览器就不把键盘焦点交进来：按键全没反应，按空格滚的是外面那页。所以按下、抬起都自己要一次（触屏要到抬手才给）
    // 触屏默认由起点元素收着，改到这里收时起点会先报一次「丢了」，那次不算
    const up = (e: PointerEvent) => {
      focus(); this.onUi = false; const id = e.pointerId, was = this.down; if (id === this.click) this.click = null; this.lefts.delete(id);
      if (id === this.left) {
        this.left = null; this.stick = null; const q = this.poke; if (e.type === 'pointerup' && q.ok && !this.down && performance.now() - q.t < 280 && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 12) this.edges.push(true, false);
        const rest = [...this.lefts].pop(); if (rest) this.steer(rest[0], rest[1].x, rest[1].y, false); // 还有别的指头搁在左边：交给它
      }
      const f = this.rights.get(id); if (f) { // 右边抬起一根就算松手；只有两种不算：大键上还压着一根，或者只是别的指头蹭了一下、拇指还在
        this.rights.delete(id); const rest = [...this.rights.values()]; this.grip = this.grip && rest.some((q) => q.key || (!f.key && !q.edge && q.t < f.t && performance.now() - f.t < 250)); }
      this.press &&= !!this.stick; this.mark(); if (e.type === 'pointercancel' && was && !this.down) { this.cancel = true; this.edges.length = 0; } // 系统手势抢走的指头，不是他自己松的
    }; on('pointerup', up); on('pointercancel', up); el.addEventListener('lostpointercapture', (e) => { if (e.target !== el || el.hasPointerCapture(e.pointerId)) return; if (e.pointerType === 'mouse' && e.buttons & 1) { try { el.setPointerCapture(e.pointerId); } catch { /* 已经不在了 */ } } else up(e); }); // 左键没松、只是右键抬了一下，浏览器也会报「丢了」
    // 有的手机会漏掉抬手的指针事件：屏幕上一根手指都没有了，就是全松开
    const none = (e: TouchEvent) => { if (!e.touches.length) { this.lift(); this.mark(); } }; for (const k of ['touchend', 'touchcancel'] as const) window.addEventListener(k, none, { passive: true });
  }
  /** 管方向的换成这一根。ok：没拖动就抬起来，算冲着鱼点了一下 */
  private steer(id: number, x: number, y: number, ok: boolean) { this.left = id; this.stick = { x, y, dx: 0 }; this.poke = { t: performance.now(), x, y, ok }; }
  /** 屏幕上一根指头都没有了 */
  private lift() { this.lefts.clear(); this.rights.clear(); this.left = null; this.stick = null; this.grip = this.press = false; }
  /** 被迫全松开：不算玩家松的手 */
  drop() { this.keys.clear(); this.click = null; this.lift(); this.cancel ||= this.down || this.out.hold; this.down = this.onUi = false; this.edges.length = 0; }
  /** 大键的状态变了就记一笔。攒多了只留最后两次，免得越拖越晚 */
  private mark() { const d = this.click !== null || this.grip || this.press || this.keys.has('Space'); if (d === this.down) return; this.down = d; this.edges.push(d); if (this.edges.length > 3) this.edges.splice(0, 2); }
  /** 点开始的那一下不算按大键，抬起来再按才算 */
  eat() { this.wait = true; }
  private use(k: Input['kind'], mouse = false) { const was = this.kind, m = this.mouse; this.kind = k; this.mouse = mouse; if (k !== was || mouse !== m) this.onKind?.(); this.onAny?.(); }
  poll(): RideInput {
    const press = !!this.stick && this.poke.ok && !this.handy && Math.abs(this.stick.dx) < 0.12 && performance.now() - this.poke.t > 280; if (press !== this.press) { this.press = press; this.mark(); }
    const k = this.keys, d = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); let ax = d, hold = this.edges.length ? this.edges.shift()! : this.down; if (this.stick) ax = Math.abs(this.stick.dx) < 0.12 ? 0 : this.stick.dx; else if (!d && this.click !== null && performance.now() - this.steered > 8000) ax = this.drag.dx;
    // 几路方向一起来时听最用力的那一路：手柄漂一点点压不过键盘
    let any = false; for (const p of pads()) {
      if (!p?.connected) continue; const x = p.axes[0] ?? 0, b = p.buttons, dx = (b[15]?.pressed ? 1 : 0) - (b[14]?.pressed ? 1 : 0), press = !!(b[0]?.pressed || b[7]?.pressed || b[5]?.pressed), rest = this.rest.get(p.index) ?? (Math.abs(x) < 0.5 ? x : 0), push = !!dx || Math.abs(x - rest) > 0.3, v = dx || (push || this.kind === 'pad' ? Math.sign(x) * clamp((Math.abs(x) - 0.28) / 0.6) : 0); // 还没人在用手柄时，漂着的那点不算数，不然船自己会偏
      if (Math.abs(v) > Math.abs(ax)) ax = v; if (push && this.kind !== 'pad') this.use('pad'); this.rest.set(p.index, Math.abs(x) < 0.5 ? rest + (x - rest) * 0.02 : rest); any ||= press || !!b[9]?.pressed; hold ||= press;
    }
    if (any && !this.padWas) this.use('pad'); this.padWas = any; if (this.wait) { if (hold) hold = false; else this.wait = false; }
    this.out.steer = ax; this.out.hold = hold; this.out.cancel = this.cancel; this.cancel = false; return this.out;
  }
}
