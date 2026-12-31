// 触屏：左下那一片按哪儿哪儿就是摇杆，右下整片都是那一个大键（甩竿、收线、提）；上半截和两手中间是空处，左右滑就转镜头，双击转回来。
// 摇杆推多少走多快，推出圈外就是冲刺；大键按住是慢收，拇指离按下的地方越远收得越快。蓄力甩竿时不看远近，滑远一截就是反悔。
// 键盘：方向键或 WASD 开船，空格是大键（鼠标按住也算，往外拖一样越远越快），Shift 使劲：开着船是冲刺，按着空格是收得最快；Q、E 转镜头，R 转回来，Esc 反悔。鼠标右键拖着也转镜头。
// 手柄：左摇杆开船，按下摇杆或左肩键冲刺；A 或右肩键是大键，右扳机按多深收多快；右摇杆转镜头，按下转回来；B 反悔。
// 最怕的是按键卡住：失焦、切走、来电、指头滑出屏幕，一律当作全松开；指头其实还在屏幕上的，一动就又认得它。
// 可「松手」在这儿就是甩竿：不是他自己松的（来电、切走、系统手势），正蓄着的这一竿就作废。
import { clamp, damp, lerp } from '../src/core/math';
import type { SeaInput } from './api';
/** 有的宿主页不许用手柄，一读就抛错：当作没有 */
const NONE: readonly (Gamepad | null)[] = [], pads = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? NONE; } catch { return NONE; } }, focus = () => { try { window.focus(); } catch { /* 要不到就算了 */ } };
/** 一根指头：从哪儿按下、现在在哪；edge 贴着屏幕边，多半是扶着平板的手掌；key 按在大键附近 */
interface Finger { x0: number; y0: number; x: number; y: number; edge: boolean; key: boolean }
/** 按在空处的指头：从哪儿按下、现在在哪、几时按下的；moved 滑开过没有（没滑开的才算点一下） */
interface Eye { x0: number; y0: number; x: number; t: number; moved: boolean }
/** 这一根归谁管：摇杆、大键、镜头 */
export type Hand = 'stick' | 'key' | 'eye';
const short = () => Math.min(innerWidth, innerHeight), MOUSE = -7;
const DEAD = 6, /** 右手拇指滑出去多少像素就不甩了；手机上短一点 */ away = () => Math.min(110, Math.max(84, short() * 0.2));
/** 推到底的几倍算出圈、几倍以内才算收回圈里；慢慢跟到几倍远就停、最远几倍（再远底座立刻跟上）：冲刺那一圈有四十来像素宽，拇指停得住 */
const OUT = 1.12, BACK = 1, REST = 1.35, FAR = 1.8;
/** 收线：前几像素不算 */ const SLACK = 10;
/** 滑过多少像素才算要转镜头；一帧最多转多少弧度（再快引擎就当作切镜头了） */ const SLOP = 12, STEP = 0.11;
export class Input {
  readonly out: SeaInput = { x: 0, y: 0, reel: false, cancel: false, dash: false, pull: undefined, look: 0 }; kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  /** 摇杆画在哪：底座中心与拇指偏了多少像素；没按着为 null */ stick: { x: number; y: number; dx: number; dy: number } | null = null; /** 摇杆推到底（圈的半径）是多少像素 */ get reach() { return clamp(short() * 0.07, 50, 60); }
  /** 给界面画：推到几成 0..1；是不是推出圈外、在冲刺那一圈里（键盘、手柄也算） */ push = 0; dash = false;
  /** 给界面画：大键上那根拇指（或鼠标）按在哪、往外拉了多少像素；没按着为 null。pull 拉到几成 0..1，正蓄力时恒为 0 */ lever: { x: number; y: number; dx: number; dy: number } | null = null; pull = 0; /** 拉到头是多少像素 */ get span() { return clamp(short() * 0.116, 68, 95); }
  /** 右手拇指滑出去几成 0..1，到 1 这一竿就不甩了；只在蓄力时有 */
  slide = 0; /** 规则那头正蓄着力：主控每帧写 */ aiming = false;
  /** 镜头转过去了多少弧度（左转为正），转整圈就接着往上加，不折回来 */ look = 0; /** 手正在转它 */ turning = false;
  onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private lefts = new Map<number, Finger>(); private rights = new Map<number, Finger>(); /** 管着方向的是哪一根 */ private left: number | null = null; /** 右手算不算按着：手掌一直搁着，拇指一抬照样算松手 */ private grip = false; /** 按着大键的是哪一根 */ private thumb: number | null = null; /** 这一按已经反悔了，松手才复位 */ private quit = false; /** 不是他自己松的手：一直喊着作废，等规则那头真不蓄力了才停 */ private scrap = false; /** 开局那一按：手抬起来之前，大键一概不认 */ private spent = false; /** 每根指头归谁管：被迫松开后再认回来时，不看它这会儿在哪一块 */ private hand = new Map<number, Hand>(); private mouse = false; /** 鼠标从哪儿按下、拖到了哪儿 */ private mice: Finger = { x0: 0, y0: 0, x: 0, y: 0, edge: false, key: true }; /** 两帧之间按下又松开也算按过一次 */ private tapped = false; private padWas = false; private padHome = false;
  /** 空处的指头；转着镜头的是哪一根；这一帧滑了多少像素；想转到哪、转得多快；正转回原位；上一回点空处在什么时候、什么地方；鼠标右键上一刻在哪 */
  private eyes = new Map<number, Eye>(); private eye: number | null = null; private sway = 0; private goal = 0; private spin = 0; private homing = false; private tapT = -9e9; private tapX = 0; private tapY = 0; private mx = 0; private readonly knob = { x: 0, y: 0, dx: 0, dy: 0 }; private readonly grab = { x: 0, y: 0, dx: 0, dy: 0 };
  constructor(private root: HTMLElement) {
    const ui = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-ui]'), o = { passive: false } as const; root.style.touchAction = 'none';
    root.addEventListener('pointerdown', (e) => {
      if (ui(e)) { this.onAny?.(); return; } e.preventDefault(); focus(); const m = e.pointerType === 'mouse'; if (m && e.button !== 0) { this.drag(e); return; } this.use(m ? 'key' : 'touch'); this.onAny?.(); try { root.setPointerCapture(e.pointerId); } catch { /* 抓不住也能玩 */ }
      if (m) this.click(e); else this.press(e, true);
    }, o);
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { if (!(e.buttons & 1)) this.mouse = false; else if (this.mouse) { this.mice.x = e.clientX; this.mice.y = e.clientY; } else if (e.button === 0 && !ui(e)) this.click(e); /* 右键拖着的时候又按下左键，只报一次移动 */ this.drag(e); return; } if (ui(e) || !e.buttons) return; e.preventDefault(); const id = e.pointerId, q = this.eyes.get(id); if (q) { this.pan(id, q, e.clientX, e.clientY); return; } const r = this.rights.get(id); if (r) { r.x = e.clientX; r.y = e.clientY; return; } const f = this.lefts.get(id); if (!f) { this.press(e, false); return; } // 刚才被迫松开的那根还搁在屏幕上：接着认它
      f.x = e.clientX; f.y = e.clientY; if (id !== this.left && Math.hypot(f.x - f.x0, f.y - f.y0) > 14 && !this.pushing()) this.steer(id, f.x0, f.y0); if (id === this.left) this.lean(f);
    }, o);
    // 触屏默认由起点元素收着指头，改到这里收时起点会先报一次「丢了」，那次不算
    const up = (e: PointerEvent) => { focus(); const was = this.grip; if (e.pointerType === 'mouse') { this.mouse = false; if (this.eye === MOUSE) this.eye = null; } else this.release(e.pointerId, e.type === 'pointerup'); if (e.type === 'pointercancel' && was && !this.grip) this.scrap = true; /* 系统把指头抢走了，不是他松的 */ if (e.type === 'pointerup') this.onAny?.(); /* 苹果要到抬手才许出声 */ }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', (e) => { if (e.target === root && !root.hasPointerCapture(e.pointerId) && !(e.pointerType === 'mouse' && e.buttons & 1)) up(e); });
    // 有的平板会漏掉抬手的指针事件：屏幕上一根指头都没有了，就是全松开
    const none = (e: TouchEvent) => { if (e.touches.length) return; if (e.type === 'touchcancel' && this.grip) this.scrap = true; this.lift(); }; window.addEventListener('touchend', none, { passive: true }); window.addEventListener('touchcancel', none, { passive: true });
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick', 'selectstart', 'dragstart']) root.addEventListener(t, (e) => { if (!ui(e)) e.preventDefault(); }, o); root.addEventListener('contextmenu', (e) => { if (e.ctrlKey || !(e.buttons & 1)) this.mouse = false; });
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || (ui(e) && /^(Space|Enter)$/.test(e.code))) return; if (/^(Arrow|Key[WASDQER]$|Space$|Enter$)/.test(e.code)) { e.preventDefault(); if (!e.repeat && /^(Space|Enter)$/.test(e.code)) this.tapped = true; if (e.code === 'KeyR' && !e.repeat) this.home(); this.keys.add(e.code); this.use('key'); this.onAny?.(); } }); window.addEventListener('keyup', (e) => { if (/^(Meta|Control|Alt)/.test(e.key)) this.keys.clear(); else this.keys.delete(e.code); }); window.addEventListener('keydown', (e) => { if (/^(Escape|Shift(Left|Right))$/.test(e.code)) this.keys.add(e.code); }); // 按着 Cmd 时别的键抬起来不报，一并清掉
    const off = () => this.drop(); window.addEventListener('blur', off); window.addEventListener('pagehide', off); document.addEventListener('visibilitychange', () => { if (document.hidden) off(); }); document.addEventListener('freeze', off);
  }
  /** 被迫全松开：正蓄着的那一竿作废 */
  drop() { this.keys.clear(); this.lift(); this.mouse = this.tapped = false; this.spin = this.sway = 0; this.scrap = true; }
  /** 规则那头已经不在蓄力了，作废的话不用再喊 */ idle() { this.scrap = false; }
  /** 这一按已经派了别的用场（点「出海」）：手抬起来再按才算数。左手推摇杆不受影响 */ spend() { this.spent = true; }
  /** 镜头转回原来的朝向：平平地转，走近的那一边 */ home() { const n = Math.round(this.goal / (Math.PI * 2)) * Math.PI * 2; this.goal -= n; this.look -= n; this.homing = Math.abs(this.goal) > 1e-3; }
  /** 从头来过：立刻摆正 */ front() { this.look = this.goal = this.spin = this.sway = 0; this.homing = false; }
  /** 屏幕划成三块。空处的下沿在屏幕四成高的地方，靠两边再高一截：两手握着平板时拇指就搁在那儿 */
  static zone(x: number, y: number): Hand { const W = innerWidth, side = Math.min(x, W - x) / W; return side > 0.4 || y < innerHeight * lerp(0.3, 0.42, clamp(side / 0.2)) ? 'eye' : x < W / 2 ? 'stick' : 'key'; }

  private lift() { this.lefts.clear(); this.rights.clear(); this.eyes.clear(); this.eye = null; this.left = null; this.stick = null; this.thumb = null; this.grip = false; }
  private use(k: Input['kind']) { if (this.kind !== k) { this.kind = k; this.onKind?.(); } }
  private click(e: PointerEvent) { const m = this.mice; this.mouse = this.tapped = true; m.x0 = m.x = e.clientX; m.y0 = m.y = e.clientY; }
  /** 鼠标右键按着拖 */
  private drag(e: PointerEvent) { if (!(e.buttons & 2)) { if (this.eye === MOUSE) this.eye = null; return; } if (this.eye !== MOUSE) { this.eye = MOUSE; this.spin = 0; this.homing = false; this.mx = e.clientX; } this.sway += e.clientX - this.mx; this.mx = e.clientX; }
  private press(e: PointerEvent, fresh: boolean) {
    const id = e.pointerId, x = e.clientX, y = e.clientY, W = innerWidth, H = innerHeight, u = clamp(short() * 0.00122, 0.62, 1.25), hand = (fresh ? undefined : this.hand.get(id)) ?? Input.zone(x, y), on = this.thumb === null ? undefined : this.rights.get(this.thumb); this.hand.set(id, hand);
    if (hand === 'eye') { this.eyes.set(id, { x0: x, y0: y, x, t: performance.now(), moved: !fresh }); if (this.eye === null && !this.homing) this.spin = 0; /* 还在滑着时按住就停 */ return; }
    const f: Finger = { x0: x, y0: y, x, y, edge: Math.min(x, W - x, H - y) < 16, key: Math.hypot(W - x - 138 * u, H - y - 134 * u) < 118 * u };
    if (hand === 'stick') { this.lefts.set(id, f); if (!f.edge && (this.left === null || !this.pushing())) this.steer(id, x, y); } else { this.rights.set(id, f); if (!f.edge || f.key) { this.grip = true; if (!on?.key || f.key) this.thumb = id; /* 拇指正按着键，别的指头碰一下不抢 */ if (fresh) this.tapped = true; } }
  }
  private release(id: number, own: boolean) {
    this.hand.delete(id);
    const q = this.eyes.get(id); if (q) { this.eyes.delete(id); if (id === this.eye) this.eye = null; else if (own && !q.moved) { const t = performance.now(), quick = t - q.t < 300; if (quick && t - this.tapT < 420 && Math.hypot(q.x0 - this.tapX, q.y0 - this.tapY) < 70) { this.home(); this.tapT = -9e9; } else this.tapT = quick ? t : -9e9; this.tapX = q.x0; this.tapY = q.y0; } return; }
    const r = this.rights.get(id); if (r) { const ok = (q: Finger) => q.key || (!r.key && !q.edge); this.rights.delete(id); this.grip = this.grip && [...this.rights.values()].some(ok); if (this.thumb === id) { this.thumb = null; if (this.grip) for (const [k, q] of this.rights) if (ok(q)) { this.thumb = k; q.x0 = q.x; q.y0 = q.y; break; } } /* 还有一根按着：接着看它，从它此刻的地方算滑出去多远 */ }
    if (this.lefts.delete(id) && id === this.left) { this.left = null; this.stick = null; for (const [k, f] of this.lefts) if (!f.edge) { this.steer(k, f.x, f.y); break; } }
  }
  private pushing() { return !!this.stick && Math.hypot(this.stick.dx, this.stick.dy) > 14; }
  private steer(id: number, x: number, y: number) { this.left = id; const k = (this.stick = this.knob); k.x = x; k.y = y; k.dx = k.dy = 0; }
  /** 拇指推出老远，底座跟着挪：来回掉头不用抬手 */
  private lean(f: Finger) { const k = this.stick!; k.dx = f.x - k.x; k.dy = f.y - k.y; this.trail(Math.hypot(k.dx, k.dy) - this.reach * FAR); }
  /** 底座朝拇指挪 over 像素，方向不变 */
  private trail(over: number) { const k = this.stick!, d = Math.hypot(k.dx, k.dy); if (over <= 0 || d < 1) return; const x = (k.dx / d) * over, y = (k.dy / d) * over; k.x += x; k.y += y; k.dx -= x; k.dy -= y; }
  private pan(id: number, q: Eye, x: number, y: number) {
    if (Math.hypot(x - q.x0, y - q.y0) > SLOP) q.moved = true; if (this.eye === null && Math.abs(x - q.x0) > SLOP) { this.eye = id; this.spin = 0; this.homing = false; q.x = q.x0 + Math.sign(x - q.x0) * SLOP; } /* 从过线的地方算起，不跳一下 */
    if (id === this.eye) this.sway += x - q.x; else if (this.eye !== null) { q.x0 = x; q.y0 = y; } q.x = x;
  }
  /** 镜头这一帧转到哪：手指拖多少转多少（半屏多一点就是半圈），松手再滑一小截；键盘、手柄是匀着转；ask 每秒想转多少弧度 */
  private swing(ask: number, dt: number) {
    if (dt <= 0) { this.sway = 0; return; } if (ask) this.homing = false; this.turning = this.eye !== null || ask !== 0;
    if (this.eye !== null) { const d = this.sway * (Math.PI / (0.55 * Math.max(innerWidth, innerHeight))); this.goal += d; this.spin = damp(this.spin, clamp(d / dt, -7, 7), 16, dt); }
    else if (this.homing) { const w = 4.5, e = Math.exp(-w * dt), h = (this.spin + w * this.goal) * dt, g = this.goal; this.spin = (this.spin - w * h) * e; this.goal = (g + h) * e; if (Math.abs(this.goal) < 5e-4 && Math.abs(this.spin) < 5e-3) { this.goal = this.spin = 0; this.homing = false; } }
    else { this.spin = ask ? damp(this.spin, ask, 9, dt) : Math.abs(this.spin) < 0.02 ? 0 : this.spin * Math.exp(-6 * dt); this.goal += this.spin * dt; }
    this.sway = 0; const left = this.goal - this.look; this.look = Math.abs(left) < 1e-4 ? this.goal : this.look + clamp(left * (1 - Math.exp(-30 * dt)), -STEP, STEP);
  }
  /** dt 这一帧几秒：转镜头、底座慢慢跟上要用；海停着的时候给 0 */
  poll(dt = 1 / 60): SeaInput {
    const o = this.out, K = this.keys, has = (a: string, b: string) => K.has(a) || K.has(b), hard = has('ShiftLeft', 'ShiftRight'); let out = false, pull: number | undefined, ask = ((K.has('KeyQ') ? 1 : 0) - (K.has('KeyE') ? 1 : 0)) * 2.2; o.x = +has('ArrowRight', 'KeyD') - +has('ArrowLeft', 'KeyA'); o.y = +has('ArrowUp', 'KeyW') - +has('ArrowDown', 'KeyS'); this.push = Math.min(1, Math.hypot(o.x, o.y)); if (hard && this.push > 0) out = true; const space = has('Space', 'Enter'); if (space && hard) pull = 1;
    o.reel = space || this.grip || this.mouse || this.tapped; this.tapped = false;
    if (this.stick) { // 船速是油门开方的事，所以油门按推了几成的一点八次方给：推一半走六成快，刚离开死区就慢慢挪
      const R = this.reach, k = this.stick; let d = Math.hypot(k.dx, k.dy); if (d > R * REST) { this.trail((d - R * REST) * (1 - Math.exp(-2.4 * dt))); d = Math.hypot(k.dx, k.dy); } if (d > DEAD) { const t = Math.min(1, (d - DEAD) / (R - DEAD)), m = lerp(0.055, 1, this.aiming ? t : t ** 1.8) /* 蓄着力时只看方向，轻轻一偏就算 */; this.push = t; o.x = (k.dx / d) * m; o.y = (-k.dy / d) * m; out = d > R * (this.dash ? BACK : OUT); }
    }
    let any = false, turn = 0, back = false; for (const p of pads()) if (p?.connected) {
      const b = p.buttons, on = (i: number) => +!!b[i]?.pressed, x = (p.axes[0] ?? 0) + on(15) - on(14), y = (p.axes[1] ?? 0) + on(13) - on(12), l = Math.hypot(x, y), rt = b[7]?.value ?? 0, r = !!(on(0) || on(5) || rt > 0.12), rx = p.axes[2] ?? 0;
      if (l > 0.2 && l > this.push) { const t = Math.min(1, (l - 0.2) / 0.75), m = lerp(0.055, 1, this.aiming ? t : t ** 1.8); this.push = t; o.x = (x / l) * m; o.y = (-y / l) * m; out = !!(on(4) || on(10)); if (l > 0.4) this.use('pad'); }
      if (r) { o.reel = true; if (rt > 0.12 && !on(0) && !on(5)) pull = clamp((rt - 0.2) / 0.75); } if (Math.abs(rx) > 0.2) { turn = -Math.sign(rx) * ((Math.abs(rx) - 0.2) / 0.8) ** 1.5 * 2.8; this.use('pad'); } if (on(1)) this.quit = true; back ||= !!on(11); any ||= r || !!on(9);
    }
    if (any && !this.padWas) { this.use('pad'); this.onAny?.(); } this.padWas = any; if (back && !this.padHome) this.home(); this.padHome = back; if (turn) ask = turn;
    const t = this.thumb !== null ? this.rights.get(this.thumb) : this.mouse ? this.mice : undefined, far = t ? Math.hypot(t.x - t.x0, t.y - t.y0) : 0; if (t) { const g = (this.lever = this.grab); g.x = t.x0; g.y = t.y0; g.dx = t.x - t.x0; g.dy = t.y - t.y0; if (pull === undefined || far > SLACK) pull = Math.max(pull ?? 0, clamp((far - SLACK) / (this.span - SLACK))); } else this.lever = null;
    const slide = this.thumb !== null ? Math.min(1, far / away()) : 0; this.slide = this.aiming ? slide : 0; if (slide >= 1 || K.has('Escape')) this.quit = true; if (!o.reel) this.quit = false; if (this.scrap) this.quit = true; o.cancel = this.quit; if (this.spent) { this.spent = o.reel; o.reel = false; }
    this.dash = o.dash = out; if (this.aiming) pull = undefined; o.pull = o.reel ? pull : 0; this.pull = o.reel ? pull ?? 0 : 0; this.swing(ask, dt); o.look = this.look;
    const l = Math.hypot(o.x, o.y); if (l > 1) { o.x /= l; o.y /= l; } return o;
  }
}
