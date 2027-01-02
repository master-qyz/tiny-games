// 触屏：左下那一片按哪儿哪儿就是摇杆；右下画着的那个线轮是大键（甩竿、收线、提），按在轮子上才算，按住以后滑出去照样算；别的地方全是空处，左右滑就转镜头，双击转回来。
// 摇杆推多少走多快，推到圈边是全速，再往外明显拉长一截才冲刺；大键按住是慢收，拇指离按下的地方越远收得越快。蓄力甩竿时不看远近，滑远一截就是反悔。
// 键盘：方向键或 WASD 开船，空格是大键（鼠标按着画面上的线轮也算，往外拖一样越远越快），Shift 使劲：开着船是冲刺，按着空格是收得最快；Q、E 转镜头，R 转回来，Esc 反悔。鼠标按着线轮外头拖、右键拖，都是转镜头。
// 手柄：左摇杆开船，按下摇杆或左肩键冲刺；A 或右肩键是大键，右扳机按多深收多快；右摇杆转镜头，按下转回来；B 反悔。
// 最怕的是按键卡住：切走、来电、指头抬起来，一律当作全松开；指头其实还在屏幕上的，一动就又认得它。
// 左手还怕掉：平板的系统会自己取消一根指头（手掌判定、多指手势），网页拦不住，也不再告诉我们那根指头的下落。所以不是他自己抬的，船照原来的推法再走一小会儿，马上按回来就接着从原来的底座算。
// 可「松手」在这儿就是甩竿：不是他自己松的（来电、切走、系统手势），正蓄着的这一竿就作废。
import { clamp, damp, lerp } from '../src/core/math';
import type { SeaInput } from './api';
/** 有的宿主页不许用手柄，一读就抛错：当作没有 */
const NONE: readonly (Gamepad | null)[] = [], pads = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? NONE; } catch { return NONE; } }, focus = () => { try { if (window.top !== window) window.focus(); } catch { /* 要不到就算了 */ } }; /* 只有嵌在别的页里才要抢焦点；平板上每按一下都要一回，怕它搅了别的触摸 */
/** 一根指头：从哪儿按下、现在在哪；edge 贴着屏幕边，多半是扶着平板的手掌 */
interface Finger { x0: number; y0: number; x: number; y: number; edge: boolean; /** 左手：推开过最远多少像素。推开过的，摇杆就一直归它，到它抬手为止 */ most?: number; /** 拇指走了、它还搭着：多半是掌根 */ rest?: boolean; /** 接触面多宽（像素）；几时按下、最近几时动过 */ w?: number; t0?: number; mt?: number; /** 挨着管摇杆的那根按下的：多半是同一根拇指，离它多远。那根一走就由它接着推 */ kin?: { x: number; y: number } }
/** 左手那根是怎么没的：自己抬的、系统取消的、丢了捕获、失焦、切走或打开面板 */
type Why = 'up' | 'cancel' | 'capture' | 'blur' | 'off';
/** 给我们看的一笔：怎么没的（hop 自己抬了立刻又按、rim 滑出屏幕边又回来、palm 换了别的指头管）、那会儿屏上几根指头、接触面多宽、右手是不是一起没的 */
interface Note { t: number; why: Why | 'hop' | 'rim' | 'palm'; n: number; w: number; both: boolean; /** 离屏幕边多远；触摸名单上还有没有它（有就是浏览器抢的，没有就是系统抢的）；几毫秒后又接上 */ rim: number; live?: boolean; back?: number; /** 右手最近一回按下或抬起是几毫秒前、是哪一样；这根按了多久、停着没动多久（毫秒） */ r: number; rk: string; age: number; still: number; /** 那一回系统一次取消了几根、还剩几根：只取消一根多半是防误触，一锅端多半是系统手势 */ cut?: number; rest?: number; /** 接上的那一下离断的地方多少像素：几个像素多半是系统自己认回来的，远的才是他抬手重按 */ far?: number }
const WHY: Record<Note['why'], string> = { up: '', off: '', cancel: '系统取消', capture: '丢捕获', blur: '失焦', hop: '碰断', rim: '滑出边', palm: '换指头' };
/** 按在空处的指头：从哪儿按下、现在在哪、几时按下的；moved 滑开过没有（没滑开的才算点一下）；slop 滑过多少像素才算要转 */
interface Eye { x0: number; y0: number; x: number; y: number; t: number; moved: boolean; slop: number; /** 大键刚在这儿抬起过手：按住不挪就还是大键，滑开了才是转镜头 */ late: boolean }
/** 这一根归谁管：摇杆、大键、镜头 */
export type Hand = 'stick' | 'key' | 'eye';
const short = () => Math.min(innerWidth, innerHeight), MOUSE = -7;
const DEAD = 6, /** 右手拇指滑出去多少像素就不甩了；手机上短一点 */ away = () => Math.min(110, Math.max(84, short() * 0.2));
/** 摇杆，都是圈半径的几倍：圈边是全速，再拉长一截到 OUT 才冲刺，冲着时收回 BACK 以内才停。冲着时底座慢慢跟到 REST 就停（得在冲刺界限之外，不然永远拉不长），最远 FAR（再远底座立刻跟上） */
/** 镜头最多抬头、低头多少弧度（从平常的俯角算起）：抬到能看天，低到几乎从头顶往下看 */ const UP = 0.78, DOWN = 0.72;
const OUT = 1.75, BACK = 1.4, REST = 1.85, FAR = 2.25;
/** 拇指离屏幕边多少像素就推不过去了。朝边那一侧够不到那么远，冲刺界限照剩下的地方收近，最近 TIGHT 倍；连 ROOM 倍都不剩，底座就往里让 */ const WALL = 16, TIGHT = 1.3, ROOM = 1.38;
/** 左手不是自己抬的：船照原样再走 HOLD 秒，再用 FADE 秒慢慢停；AGAIN 毫秒内、NEAR 像素内按回来，接着原来的底座 */ const HOLD = 0.5, FADE = 0.5, AGAIN = 1500, NEAR = 110;
/** 真机记录：八回断线全是系统取消，他过两三秒才发觉；多半是把平贴着的拇指当成了手掌（推断，系统那层看不到）。所以系统取消的，船照原样走 LONG 秒，LATE 毫秒内按回 CLOSE 像素以内都接得上；打着鱼时右手也一起被取消的，线照原样再收 CLING 秒 */ const LONG = 3, LATE = 7000, CLOSE = 80, CLING = 1.2, /** 冲着时断的，冲刺最多再续这么久：一直续着，接回来时人早没力气了。正迎着亮浪、正飞着的照旧 */ RUSH = 1, /** 线红着就收油，别替他把线扯断 */ EASE = 0.3;
/** 刚冲着就猛一掉头：这几秒里到 BACK 就接着冲，不用再拉长一回 */ const SWAP = 0.4, /** 新按下的离管着摇杆的那根这么近：是同一根拇指（接触面裂成两块、系统换了号），掌根到不了这么近 */ SAME = 60;
/** 从 (x, y) 朝 (ux, uy) 推，到屏幕边还剩多少像素 */
const room = (x: number, y: number, ux: number, uy: number) => Math.max(0, Math.min(ux > 0 ? (innerWidth - WALL - x) / ux : ux < 0 ? (WALL - x) / ux : 9e9, uy > 0 ? (innerHeight - WALL - y) / uy : uy < 0 ? (WALL - y) / uy : 9e9));
/** 离屏幕左、右、下边多少像素（上边够不着，不算） */ const brim = (x: number, y: number) => Math.min(x, innerWidth - x, innerHeight - y);
/** 收线：前几像素不算；前段略细，慢的那几档好停；离边太近时最少也要拉这么多像素才到头 */ const SLACK = 10, FINE = 1.15, STUB = 26;
/** 线轮的圆外头再宽几像素还算按着它；离它这么近的空处点两下，多半是没按准，不当成「转回来」 */ const RIM = 6, MISS = 44;
/** 滑过多少像素才算要转镜头；贴着屏幕边按下的多半是手掌，得滑远些；一帧最多转多少弧度（再快引擎就当作切镜头了） */ const SLOP = 12, PALM = 44, STEP = 0.11;
export class Input {
  readonly out: SeaInput = { x: 0, y: 0, reel: false, cancel: false, dash: false, pull: undefined, look: 0 }; kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  /** 摇杆画在哪：底座中心与拇指偏了多少像素；没按着为 null */ stick: { x: number; y: number; dx: number; dy: number } | null = null; /** 摇杆推到底（圈的半径）是多少像素 */ get reach() { return clamp(short() * 0.07, 50, 60); }
  /** 给界面画：推到几成 0..1；从圈边往外绷了几成 0..1，到 1 就冲；是不是正冲着（键盘、手柄也算） */ push = 0; stretch = 0; dash = false;
  /** 给界面画：大键上那根拇指（或鼠标）按在哪、往外拉了多少像素；没按着为 null。pull 拉到几成 0..1，正蓄力时恒为 0 */ lever: { x: number; y: number; dx: number; dy: number } | null = null; pull = 0; /** 拉到头是多少像素（离屏幕边近的那一侧会短些） */ get span() { return clamp(short() * 0.14, 80, 115); }
  /** 右手拇指滑出去几成 0..1，到 1 这一竿就不甩了；只在蓄力时有 */
  slide = 0; /** 规则那头正蓄着力：主控每帧写 */ aiming = false; /** 这会儿有得取消（饵在水里、鱼在钩上）：主控每帧写；空的就是没得取消；取消键正按着没有 */ canBail: '' | 'bait' | 'fish' = ''; bailing = false; /** 按下那会儿取消的是什么；松开时算数，下一次 poll 交出去；手柄上一刻按着没有 */ private what: '' | 'bait' | 'fish' = ''; private cut = false; private padB = false;
  /** 镜头转过去了多少弧度（左转为正），转整圈就接着往上加，不折回来 */ look = 0; /** 手正在转它 */ turning = false; /** 镜头抬起来多少弧度（往上看为正），0 是平常的俯角 */ tilt = 0; /** 主控写的：钩着鱼，上下回到平常那个角度，不许拖 */ level = false;
  onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private lefts = new Map<number, Finger>(); private rights = new Map<number, Finger>(); /** 管着方向的是哪一根 */ private left: number | null = null; /** 右手算不算按着 */ private grip = false; /** 按着大键的是哪一根 */ private thumb: number | null = null; /** 这一按已经反悔了，松手才复位 */ private quit = false; /** 不是他自己松的手：一直喊着作废，等规则那头真不蓄力了才停 */ private scrap = false; /** 开局那一按：手抬起来之前，大键一概不认 */ private spent = false; /** 每根指头归谁管：被迫松开后再认回来时，不看它这会儿在哪一块 */ private hand = new Map<number, Hand>(); private mouse = false; /** 鼠标从哪儿按下、拖到了哪儿 */ private mice: Finger = { x0: 0, y0: 0, x: 0, y: 0, edge: false }; /** 左键按在线轮外头，正拖着转镜头 */ private roam = false; /** 两帧之间按下又松开也算按过一次 */ private tapped = false; private padWas = false; private padHome = false;
  /** 空处的指头；转着镜头的是哪一根；这一帧滑了多少像素；想转到哪、转得多快；正转回原位；上一回点空处在什么时候、什么地方；鼠标右键上一刻在哪 */
  private eyes = new Map<number, Eye>(); private eye: number | null = null; private sway = 0; private goal = 0; private spin = 0; private homing = false; private tapT = -9e9; private tapX = 0; private tapY = 0; private mx = 0; private my = 0; /** 上下这一帧滑了多少像素、想抬到哪、抬得多快 */ private bob = 0; private rise = 0; private climb = 0; private readonly knob = { x: 0, y: 0, dx: 0, dy: 0 }; private readonly grab = { x: 0, y: 0, dx: 0, dy: 0 };
  /** 摇杆从哪儿推起（底座没往里让时就是底座）；朝这会儿推的方向，几倍才冲、底座让了几倍；正冲着的方向、还记得它几秒；线轮画在哪、多大，照哪种屏幕量的 */
  private ax = 0; private ay = 0; private lim = OUT; private give = 1; private hx = 0; private hy = 0; private hot = 0; private readonly disc = { x: 0, y: 0, r: 0, w: 0, h: 0, k: '' };
  constructor(private root: HTMLElement) {
    const ui = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-ui]'), o = { passive: false } as const; root.style.touchAction = 'none';
    root.addEventListener('pointerdown', (e) => {
      if (ui(e)) { this.onAny?.(); return; } e.preventDefault(); focus(); const m = e.pointerType === 'mouse'; if (m && e.button !== 0) { this.drag(e); return; } this.use(m ? 'key' : 'touch'); this.onAny?.(); try { root.setPointerCapture(e.pointerId); } catch { /* 抓不住也能玩 */ }
      if (m) this.click(e); else this.press(e, true);
    }, o);
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { if (!(e.buttons & 1)) this.mouse = this.roam = false; else if (this.mouse) { this.mice.x = e.clientX; this.mice.y = e.clientY; } else if (e.button === 0 && !ui(e)) this.click(e); /* 右键拖着的时候又按下左键，只报一次移动 */ this.drag(e); return; } if (ui(e) || !e.buttons) return; e.preventDefault(); const id = e.pointerId, q = this.eyes.get(id); if (q) { this.pan(id, q, e.clientX, e.clientY); return; } const r = this.rights.get(id); if (r) { r.x = e.clientX; r.y = e.clientY; return; } const f = this.lefts.get(id); if (!f) { this.press(e, false); return; } // 刚才被迫松开的那根还搁在屏幕上：接着认它
      f.x = e.clientX; f.y = e.clientY; f.w = e.width; f.mt = performance.now(); if (id === this.left && e.width) this.usual += (e.width - this.usual) / Math.min(++this.usualN, 6000); if (id === this.left) this.tid = null; else if (this.yields(f)) { if (this.left !== null) this.note('palm', f); this.steer(id, f.x0, f.y0); } if (id === this.left) this.lean(f);
    }, o);
    // 触屏默认由起点元素收着指头，改到这里收时起点会先报一次「丢了」，那次不算
    const up = (e: PointerEvent) => { focus(); const was = this.grip; if (e.pointerType === 'mouse') { if (this.mouse && e.type === 'pointerup') this.leave(this.mice); this.mouse = this.roam = false; if (this.eye === MOUSE) this.eye = null; } else this.release(e.pointerId, e.type === 'pointerup', e.type === 'pointercancel' ? 'cancel' : 'capture'); if (e.type === 'pointercancel' && was && !this.grip && !this.hung) this.scrap = true; /* 系统把指头抢走了，不是他松的 */ if (e.type === 'pointerup') this.onAny?.(); /* 苹果要到抬手才许出声 */ }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', (e) => { if (e.target === root && !root.hasPointerCapture(e.pointerId) && !(e.pointerType === 'mouse' && e.buttons & 1)) up(e); });
    // 有的平板会漏掉抬手的指针事件：屏幕上一根指头都没有了，就是全松开
    const none = (e: TouchEvent) => { this.relay(e); const q = this.notes[0]; if (e.type === 'touchcancel' && q?.why === 'cancel' && performance.now() - q.t < 200) { q.cut = (q.cut ?? 0) + (e.changedTouches?.length ?? 0); q.rest = e.touches.length; } /* 两手分两次报的也加在一起 */ if (e.touches.length) return; if (e.type === 'touchcancel' && this.grip) this.scrap = true; this.lift(e.type === 'touchcancel' ? 'cancel' : 'up'); }; window.addEventListener('touchmove', (e) => this.relay(e), { passive: true }); window.addEventListener('touchstart', (e) => this.roll(e), { passive: true }); window.addEventListener('touchend', none, { passive: true }); window.addEventListener('touchcancel', none, { passive: true });
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick', 'selectstart', 'dragstart']) root.addEventListener(t, (e) => { if (!ui(e)) e.preventDefault(); }, o); root.addEventListener('contextmenu', (e) => { if (e.ctrlKey || !(e.buttons & 1)) this.mouse = this.roam = false; });
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || (ui(e) && /^(Space|Enter)$/.test(e.code))) return; if (/^(Arrow|Key[WASDQERX]$|Space$|Enter$)/.test(e.code)) { e.preventDefault(); if (!e.repeat && /^(Space|Enter)$/.test(e.code)) this.tapped = true; if (e.code === 'KeyR' && !e.repeat) this.home(); if (e.code === 'KeyX' && !e.repeat) this.bailDown(); this.keys.add(e.code); this.use('key'); this.onAny?.(); } }); window.addEventListener('keyup', (e) => { if (/^(Meta|Control|Alt)/.test(e.key)) { this.keys.clear(); this.bailUp(false); } else { this.keys.delete(e.code); if (e.code === 'KeyX') this.bailUp(true); } }); window.addEventListener('keydown', (e) => { if (/^(Escape|Shift(Left|Right))$/.test(e.code)) this.keys.add(e.code); }); // 按着 Cmd 时别的键抬起来不报，一并清掉
    const off = () => this.drop(); window.addEventListener('blur', () => this.drop(document.hidden ? 'off' : 'blur')); window.addEventListener('pagehide', off); document.addEventListener('visibilitychange', () => { if (document.hidden) off(); }); document.addEventListener('freeze', off);
  }
  /** 被迫全松开：正蓄着的那一竿作废 */
  drop(why: Why = 'off') { this.keys.clear(); this.lift(why); this.mouse = this.roam = this.tapped = false; this.spin = this.sway = 0; this.scrap = true; this.bailUp(false); }
  /** 规则那头已经不在蓄力了，作废的话不用再喊 */ idle() { this.scrap = false; }
  /** 这一按已经派了别的用场（点「出海」）：手抬起来再按才算数。左手推摇杆不受影响 */ spend() { this.spent = true; }
  /** 镜头转回原来的朝向：平平地转，走近的那一边 */ home() { const n = Math.round(this.goal / (Math.PI * 2)) * Math.PI * 2; this.goal -= n; this.look -= n; this.homing = Math.abs(this.goal) > 1e-3 || Math.abs(this.rise) > 1e-3; }
  /** 从头来过：立刻摆正 */ front() { this.look = this.goal = this.spin = this.sway = this.tilt = this.rise = this.climb = this.bob = 0; this.homing = false; }
  /** 头三分钟按哪儿都算大键；演戏、上街时镜头是摆好的，手指在海面上滑不转它：分镜机说了算，界面每帧写 */ all = false; still = false;
  /** 大键换了大小：下一回按的时候重新量 */ remeasure() { this.disc.r = 0; }
  /** 屏幕上有手没有（在大键、摇杆、海面上都算），键盘也算 */ get touched() { return this.rights.size + this.lefts.size + this.eyes.size > 0 || this.mouse || this.roam || this.keys.size > 0; }
  /** 按在哪儿归谁管：画面上那个线轮的圆归大键；左下一片归摇杆（上沿在屏幕四成高的地方，靠边再高一截：握着平板时拇指就搁在那儿）；别的全归镜头 */
  zone(x: number, y: number): Hand { if (this.all) return 'key'; const W = innerWidth, side = x / W, c = this.wheel(); return Math.hypot(x - c.x, y - c.y) <= c.r + RIM ? 'key' : side > 0.4 || y < innerHeight * lerp(0.3, 0.42, clamp(side / 0.2)) ? 'eye' : 'stick'; }
  /** 线轮画在哪、多大：屏幕大小、操作方式变了，下一回按的时候才量一次界面。量的是排版的位置，它被拽斜、按下去、发颤那点位移不算。没有界面（测试）就照 hud.css 里 #key 的尺寸算 */
  private wheel() {
    const c = this.disc, W = innerWidth, H = innerHeight; if (c.r && c.w === W && c.h === H && c.k === this.kind) return c; c.w = W; c.h = H; c.k = this.kind;
    const e = this.root.querySelector?.('#key') as HTMLElement | null | undefined, d = e?.offsetWidth ?? 0, p = d ? e!.offsetParent?.getBoundingClientRect() : undefined; if (p) { c.r = d / 2; c.x = p.left + e!.offsetLeft + c.r; c.y = p.top + e!.offsetTop + c.r; } else { const u = clamp(short() * 0.00122, 0.62, 1.25); c.r = (this.kind === 'key' ? 79 : 92) * u; c.x = W - 46 * u - c.r; c.y = H - 42 * u - c.r; c.k = ''; /* 界面还没搭好：下回再量 */ } return c;
  }

  /** 打着鱼、右手那根被系统取消：线照原样再收一小会儿，原地按回来接着从原来的按点算 */ private cling(r: Finger) { if (!this.fight || this.aiming) return; this.hung = r; this.hang = 0; this.leave(r); this.was.t += CLING * 1000; }
  private hung: Finger | null = null; private hang = 0; /** 线正红着：主控每帧写。红着就不许替他接着收 */ strain = false;
  /** 左手被系统取消了，船正照原样走着：界面上摇杆一闪一闪，叫他再按一下 */ get adrift() { return this.left === null && !!this.stick && this.hold === LONG && this.drift > 0.15; } private hold = HOLD;
  private lift(why: Why = 'off') { if (why === 'cancel' && this.thumb !== null && this.rights.has(this.thumb)) this.cling(this.rights.get(this.thumb)!); else if (why === 'off' || why === 'blur') this.hung = null; const id = this.left, f = id === null ? undefined : this.lefts.get(id); this.lefts.clear(); this.rights.clear(); this.eyes.clear(); this.eye = null; this.thumb = null; this.grip = false; if (why === 'up') this.kept.clear(); if (f) this.lose(id!, f, why); else if (why === 'off') { this.left = this.stick = null; this.lost.t = -9e9; } if (why === 'off') this.names.clear(); }
  private use(k: Input['kind']) { if (this.kind !== k) { this.kind = k; this.onKind?.(); } }
  /** 鼠标左键按下：按在线轮上是大键，按在别处是拖着转镜头 */
  private click(e: PointerEvent) { if (this.roam) return; const again = this.resume(e.clientX, e.clientY); if (!again && !(this.wide && e.clientX > innerWidth * 0.45) && this.zone(e.clientX, e.clientY) !== 'key') { this.lateM = this.resume(e.clientX, e.clientY, 600) ? { t: performance.now(), x: e.clientX, y: e.clientY } : null; this.roam = true; this.drag(e); return; } const m = this.mice; this.mouse = this.tapped = true; m.x = e.clientX; m.y = e.clientY; m.x0 = again ? this.was.x0 : m.x; m.y0 = again ? this.was.y0 : m.y; }
  /** 鼠标右键按着拖，或左键按在线轮外头拖 */
  private drag(e: PointerEvent) { if (!(e.buttons & 2) && !this.roam) { if (this.eye === MOUSE) this.eye = null; return; } if (this.eye !== MOUSE) { this.eye = MOUSE; this.spin = 0; this.homing = false; this.mx = e.clientX; this.my = e.clientY; } this.sway += e.clientX - this.mx; this.bob += e.clientY - this.my; this.mx = e.clientX; this.my = e.clientY; }
  /** 左手刚抬起来，又按回附近：落点偏高也还是摇杆，不当成转镜头 */ private near(x: number, y: number) { const l = this.lost; return this.left === null && x < innerWidth * 0.4 && performance.now() - l.t < (l.how === 'cut' ? LATE : 1000) && Math.hypot(x - l.x, y - l.y) < 90; }
  private press(e: PointerEvent, fresh: boolean) {
    const id = e.pointerId, x = e.clientX, y = e.clientY, again = fresh && this.resume(x, y), back = fresh && this.zone(x, y) === 'key' ? undefined : this.back(id, x, y, fresh), hand = back ? 'stick' : (fresh ? undefined : this.hand.get(id)) ?? (again || (fresh && this.wide && x > innerWidth * 0.45 && x < innerWidth - 16 && y < innerHeight - 16) ? 'key' : fresh && this.near(x, y) && this.zone(x, y) === 'eye' ? 'stick' : this.zone(x, y)), edge = brim(x, y) < 16; this.hand.set(id, hand);
    if (hand === 'eye') { const c = this.disc; this.eyes.set(id, { x0: x, y0: y, x, y, t: performance.now(), moved: !fresh || edge || Math.hypot(x - c.x, y - c.y) < c.r + MISS, slop: edge ? PALM : SLOP, late: fresh && !edge && this.resume(x, y, 600) }); if (this.eye === null && !this.homing) this.spin = 0; /* 还在滑着时按住就停 */ return; }
    const f: Finger = { x0: again ? this.was.x0 : x, y0: again ? this.was.y0 : y, x, y, edge, w: e.width, t0: performance.now(), mt: performance.now() }, h = this.left === null ? undefined : this.lefts.get(this.left);
    if (hand === 'stick') { if (fresh && h && Math.hypot(x - h.x, y - h.y) < SAME) f.kin = { x: x - h.x, y: y - h.y }; this.lefts.set(id, f); if (back) { this.steer(id, back.x, back.y); this.lean(f); } else if (!edge && this.spare()) this.steer(id, x, y); } else { this.rights.set(id, f); this.grip = true; this.thumb = id; this.tR = performance.now(); this.kR = '按下'; if (fresh) this.tapped = true; }
  }
  /** 正钩着鱼没有；这会儿叫他「按住」呢（正迎着浪冲、正飞着），右半边没碰着别的键，按哪儿都算大键：主控每帧写 */ fight = false; wide = false; private get warring() { return this.fight || this.canBail === 'fish'; }
  /** 钩着鱼时，大键那根拇指刚从哪儿抬起来、原先从哪儿按下的、什么时候 */
  private was = { t: -9e9, x: 0, y: 0, x0: 0, y0: 0 };
  /** 拇指（鼠标）往外拉得老远、已经出了线轮的圆（或者正好压在圆边上）：抬一下马上在原地再按，还是大键，接着从原来那个按点算拉了多远，不当成转镜头。挪开了的就是真要转镜头 */
  private resume(x: number, y: number, ms = 250) { const w = this.was; return this.warring && !this.rights.size && performance.now() - w.t < ms && Math.hypot(x - w.x, y - w.y) < 50 && (this.zone(w.x, w.y) !== 'key' || this.zone(x, y) !== 'key'); }
  /** 隔了四分之一秒以上才在原地再按的，先当转镜头：按住一小会儿没滑开，就还是大键 */
  private settle() {
    const w = this.was, now = performance.now(), p = this.poke; if (p?.near && (this.bailing ? now - p.t > 220 : this.fight && !this.canBail /* 船正好飞起来，叉收掉了：这根就是来按住的 */)) { this.poke = null; this.bailing = false; this.take(p.id, p.x, p.y); } else if (p && !this.bailing && (!p.near || this.canBail || !this.fight)) this.poke = null; /* 歇了一会儿，拇指回到原处按住：是想接着收线 */ for (const [id, q] of this.eyes) { if (!q.late) continue; if (id === this.eye || this.rights.size || Math.hypot(q.x - q.x0, q.y - q.y0) > SLOP) q.late = false; else if (now - q.t > 110) { this.eyes.delete(id); this.hand.set(id, 'key'); this.rights.set(id, { x0: w.x0, y0: w.y0, x: q.x, y: q.y, edge: false }); this.thumb = id; this.grip = this.tapped = true; } }
    const c = this.lateM; if (!c) return; if (!this.roam || Math.hypot(this.mx - c.x, this.my - c.y) > SLOP) this.lateM = null; else if (now - c.t > 110) { this.lateM = null; this.roam = false; if (this.eye === MOUSE) this.eye = null; this.mouse = this.tapped = true; Object.assign(this.mice, { x0: w.x0, y0: w.y0, x: c.x, y: c.y }); }
  }
  private lateM: { t: number; x: number; y: number } | null = null;
  private leave(f: Finger) { Object.assign(this.was, { t: performance.now(), x: f.x, y: f.y, x0: f.x0, y0: f.y0 }); }
  private release(id: number, own: boolean, why: Why = 'cancel') {
    this.hand.delete(id); if (own) { this.kept.delete(id); if (this.left === null && this.lost.id === id) { this.stick = null; if (this.lost.how === 'cut') this.lost.how = 'hop'; } /* 先报丢了、后报抬手：那就是他抬的，不用再走 */ } else if (this.rights.has(id)) { const q = this.notes[0]; this.cutR = performance.now(); if (q && this.cutR - q.t < 150) q.both = true; } { const r = this.rights.get(id), b = this.brush; if (b?.id === id) { this.brush = null; if (r && performance.now() - b.t < 250 && Math.hypot(r.x - b.x, r.y - b.y) < 12) { this.was.t = -9e9; own = false; } } if (r && id === this.thumb && own) this.leave(r); }
    const q = this.eyes.get(id); if (q) { this.eyes.delete(id); if (id === this.eye) this.eye = null; else if (own && !q.moved) { const t = performance.now(), quick = t - q.t < 300; if (quick && t - this.tapT < 420 && Math.hypot(q.x0 - this.tapX, q.y0 - this.tapY) < 70) { this.home(); this.tapT = -9e9; } else this.tapT = quick ? t : -9e9; this.tapX = q.x0; this.tapY = q.y0; } return; }
    const hand = this.rights.get(id); if (this.rights.delete(id)) { if (own) { this.tR = performance.now(); this.kR = '抬起'; this.hung = null; } else if (why === 'cancel' && id === this.thumb && !this.rights.size) this.cling(hand!); this.grip = this.rights.size > 0; if (this.thumb === id) { this.thumb = null; for (const [k, q] of this.rights) { this.thumb = k; q.x0 = q.x; q.y0 = q.y; break; } } /* 还有一根按着：接着看它，从它此刻的地方算滑出去多远 */ }
    const f = this.lefts.get(id); if (f) { this.lefts.delete(id); if (id === this.left) this.lose(id, f, own ? 'up' : why); }
  }
  /** 管着摇杆的那根没了。自己抬的：船这就停。别的：记下底座，船先照原样走着。还搭在左下的别的指头（多半是掌根）不顶上去，得重新挪开一截才算 */
  private lose(id: number, f: Finger, why: Why) {
    const l = this.lost; this.left = this.tid = null; this.drift = 0; this.hold = why === 'cancel' ? LONG : HOLD; for (const q of this.lefts.values()) { q.x0 = q.x; q.y0 = q.y; q.most = 0; q.rest = (f.most ?? 0) > this.reach * 0.6 || q.y > f.y + 30; /* 走的是真在开船的拇指，剩下的才多半是掌根；落得比走的那根低一截的也是掌根；走的是没怎么动过的掌根，剩下的那根就是拇指 */ } if (why !== 'up') this.kept.set(id, { x: this.ax, y: this.ay });
    if (why === 'up' || why === 'off') this.stick = null; else this.note(why, f); Object.assign(l, { id, t: why === 'off' ? -9e9 : performance.now(), x: f.x, y: f.y, ax: this.ax, ay: this.ay, how: why !== 'up' ? 'cut' : brim(f.x, f.y) < 16 ? 'rim' : 'hop' });
    if (why === 'up' || why === 'cancel') for (const [k, q] of this.lefts) if (q.kin) { if (why === 'up') this.note('hop', q); this.kept.delete(id); l.t = -9e9; q.rest = false; this.steer(k, l.ax + q.kin.x, l.ay + q.kin.y); this.lean(q); break; } /* 底座跟着平移：原来偏多少还偏多少，船一点不跳 */
  }
  /** 同一根又动了（失焦、丢捕获，其实没抬），或者马上按回附近：还给它原来的底座。滑出屏幕边的，从边上回来才算；自己抬的，得是立刻、原地，那是没按实弹了一下 */
  private back(id: number, x: number, y: number, fresh: boolean) {
    const k = this.kept.get(id), l = this.lost; this.kept.delete(id); const h = this.left === null ? undefined : this.lefts.get(this.left); if (this.left !== null && !(h && fresh && l.how === 'cut' && (h.most ?? 0) <= this.reach * 0.6 && Math.hypot(x - h.x, y - h.y) > SAME)) return undefined; if (!fresh) return k; const ms = performance.now() - l.t, d = Math.hypot(x - l.x, y - l.y), o = this.notes[0], vx = x - l.ax, vy = y - l.ay, flip = Math.hypot(vx, vy) > 14 && vx * (l.x - l.ax) + vy * (l.y - l.ay) < 0; /* 落在旧底座的另一侧：接着算就成了倒着开，重新立底座 */ if (o && o.back === undefined && x < innerWidth * 0.45) o.far = Math.round(d);
    if (!(l.how === 'cut' ? ms < LATE && d < Math.min(ms < AGAIN ? NEAR : CLOSE, short() * 0.2) && !flip && (y - l.y < 45 || y < l.ay) && Math.hypot(vx, vy) < Math.hypot(l.x - l.ax, l.y - l.ay) + 45 && (brim(x, y) >= 16 || brim(l.x, l.y) < 40) /* 落得明显更低的、贴着屏幕边的，多半是掌根；小屏幕收近些，别把右手的认成左手 */ : l.how === 'rim' ? ms < 500 && d < NEAR && y - l.y < 45 && brim(x, y) < 40 : ms < 120 && d < 24)) return undefined; if (l.how !== 'cut') this.note(l.how, { x0: x, y0: y, x, y, edge: false }); else if (h && o) { o.back = undefined; o.far = Math.round(d); } l.t = -9e9; return { x: l.ax, y: l.ay };
  }
  /** 左手每根指头在触摸名单上叫几号：照位置对上，名单上没了就划掉。指针报了取消以后，只有这份名单还说得清那根指头抬没抬 */ private names = new Map<number, number>();
  /** 每来一次触摸事件就点一遍名。回：管着摇杆（或刚断）的那根，上回还在、这回没了 */
  private call(T: Touch[]) {
    const N = this.names, id = this.left ?? this.lost.id, old = N.get(id), had = old !== undefined; for (const [k, n] of N) if (!T.some((q) => q.identifier === n)) { N.delete(k); if (k !== id) this.lefts.delete(k); /* 别的指头也一样：名单上没了就是抬了，不留着接手 */ } const gone = had && !N.has(id), q = this.notes[0]; if (gone) this.fin = old!; if (q && q.live === undefined) q.live = N.has(this.lost.id);
    for (const [k, f] of this.lefts) if (!N.has(k) && !(gone && k === id)) { const t = T.find((o) => Math.hypot(o.clientX - f.x, o.clientY - f.y) < 3 && ![...N.values()].includes(o.identifier)); if (t) N.set(k, t.identifier); } return gone;
  }
  /** 浏览器报了取消，可那根其实还在触摸名单里：照名单上的位置接着推，到它真没了为止 */
  private relay(e: TouchEvent) {
    const T = Array.from(e.touches ?? []).filter(Boolean), l = this.lost, gone = this.call(T); this.down = T.length; if (this.tid !== null) { const t = T.find((q) => q.identifier === this.tid), f = this.left === null ? undefined : this.lefts.get(this.left); if (!f) this.tid = null; else if (t) { f.x = t.clientX; f.y = t.clientY; this.lean(f); } else this.release(this.left!, e.type === 'touchend'); return; }
    if (!gone && this.left === null && e.type === 'touchend' && Array.from(e.changedTouches ?? []).some((q) => q?.identifier === this.fin)) { this.stick = null; l.how = 'hop'; return; } /* 名单先少了它、抬手晚一步才报：也是他自己抬的 */
    if (gone) { const own = e.type === 'touchend'; if (this.left !== null) this.release(this.left, own); else if (own) { this.stick = null; if (l.how === 'cut') l.how = 'hop'; } return; } /* 名单上没了：抬手漏报，或者取消以后他自己抬了，都是真松手 */
    if (e.type !== 'touchmove' || this.left !== null || l.how !== 'cut') return; const n = this.names.get(l.id), live = [...this.lefts.values(), ...this.rights.values(), ...this.eyes.values()], t = n !== undefined ? T.find((q) => q.identifier === n) : !this.stick ? undefined : T.find((q) => Math.hypot(q.clientX - l.x, q.clientY - l.y) < 40 && !live.some((o) => Math.hypot(o.x - q.clientX, o.y - q.clientY) < 12)); if (!t) return;
    const f: Finger = { x0: l.ax, y0: l.ay, x: t.clientX, y: t.clientY, edge: false }; this.hand.set(l.id, 'stick'); this.kept.delete(l.id); this.lefts.set(l.id, f); this.steer(l.id, l.ax, l.ay); this.lean(f); this.tid = t.identifier; this.names.set(l.id, t.identifier);
  }
  /** 又按下一根时点一遍名：管着摇杆的那根早不在名单上了（抬手漏报），就松开它，别占着；刚按在左下的那根接手 */
  private roll(e: TouchEvent) { const T = Array.from(e.touches ?? []).filter(Boolean), id = this.left, f = id === null ? undefined : this.lefts.get(id), gone = this.call(T); this.down = T.length; if (!f || !T.length || (!gone && (this.names.has(id!) || T.some((q) => Math.hypot(q.clientX - f.x, q.clientY - f.y) < 80)))) return; this.release(id!, true); const k = [...this.lefts].pop(), C = Array.from(e.changedTouches ?? []).filter(Boolean); if (k && !k[1].edge && (!C.length || C.some((q) => Math.hypot(q.clientX - k[1].x, q.clientY - k[1].y) < 3))) { /* 只交给这回刚按下的那根，早就搭着的掌根不算 */ this.steer(k[0], k[1].x, k[1].y); this.lean(k[1]); } }
  /** 左手没抬却断过的底座，按指头记；最近一回怎么断的；断了几秒；正照触摸名单推着的是名单上哪一根 */
  private kept = new Map<number, { x: number; y: number }>(); private readonly lost = { id: -1, t: -9e9, x: 0, y: 0, ax: 0, ay: 0, how: 'hop' as 'cut' | 'rim' | 'hop' }; private drift = 0; private tid: number | null = null; /** 刚从名单上消失的是名单上哪一根 */ private fin = -1;
  /** 断过的账，新的在前；屏上几根指头；右手那根几时被取消的 */ private notes: Note[] = []; private down = 0; private cutR = -9e9; /** 右手最近一回按下或抬起、是哪一样 */ private tR = -9e9; private kR = ''; /** 左手平时接触面多宽，跟断的时候比 */ private usual = 0; private usualN = 0;
  private note(why: Note['why'], f: Finger) { const t = performance.now(); this.notes.unshift({ t, why, n: Math.max(this.down, this.lefts.size + this.rights.size + this.eyes.size), w: Math.round(f.w ?? 0), both: t - this.cutR < 150, rim: Math.round(Math.max(0, brim(f.x, f.y))), r: Math.round(t - this.tR), rk: this.kR, age: t - (f.t0 ?? t), still: t - (f.mt ?? t), ...(why === 'hop' || why === 'rim' || why === 'palm' ? { live: false, back: 0 } : {}) }); if (this.notes.length > 40) this.notes.pop(); }
  /** 给我们看的：左手断过几回、都是怎么断的；断过才写，临时直接露在设置里，查清了就收回去。一回一行，最近三回；full（点一下版本号）：六回。past 是上回打开页面时记下的 */ past = '';
  trace(full = false) {
    const N = this.notes, now = performance.now(), by = (w: Note['why']) => N.filter((q) => q.why === w).length; if (!N.length) return this.past && `上回打开：${this.past}`; const sum = `摇杆断过 ${N.length} 回：${(Object.keys(WHY) as Note['why'][]).filter(by).map((w) => `${WHY[w]} ${by(w)}`).join('、')}；两手一起 ${N.filter((q) => q.both).length}；平时宽 ${Math.round(this.usual)}`;
    const sec = (ms: number) => (ms / 1000).toFixed(1); return [sum, ...N.slice(0, full ? 6 : 3).map((q) => `${Math.round((now - q.t) / 1000)} 秒前 ${WHY[q.why]}，${q.both ? '两手一起' : '只左手'}，屏上 ${q.n} 指，宽 ${q.w}，离边 ${q.rim}${q.r < 9900 ? `，右手${q.rk} ${sec(q.r)} 秒` : ''}，按了 ${sec(q.age)} 秒，停着 ${sec(q.still)} 秒${q.cut === undefined ? '' : `，取消 ${q.cut} 剩 ${q.rest}`}${q.back === 0 ? '' : `，名单${q.live === undefined ? '不明' : q.live ? '还在' : '没了'}，${q.back === undefined ? '没接上' : `${sec(q.back)} 秒接上${q.far === undefined ? '' : `、隔 ${q.far}`}`}`}`)].join('\n');
  }
  /** 新按下一根，摇杆给不给它：没人管着，或者管着的那根按下以后没挪过 */
  private spare() { const h = this.left === null ? undefined : this.lefts.get(this.left); return !h || (h.most ?? 0) <= DEAD; }
  /** 早就搭在那儿的一根挪开了，摇杆让不让给它：得比现在这根推开过的最远还多一截；现在这根推开过大半圈的，还得推满一整圈（拇指做得到，手掌蹭不出这么远）；拇指抬走以后还搭着的，也得推满一整圈；贴着屏幕边的多半是手掌，抢不走 */
  private yields(f: Finger) { const d = Math.hypot(f.x - f.x0, f.y - f.y0), h = this.left === null ? undefined : this.lefts.get(this.left); const m = h?.most ?? 0; return d > 14 && (h ? !f.edge && d > m + 14 && (m <= this.reach * 0.6 || d > this.reach) : !f.rest || (!this.stick && d > this.reach)); }
  private steer(id: number, x: number, y: number) { const q = this.notes[0]; if (q && q.back === undefined) q.back = Math.max(1, performance.now() - q.t); this.left = id; const k = (this.stick = this.knob); k.x = this.ax = x; k.y = this.ay = y; k.dx = k.dy = 0; this.lim = OUT; this.give = 1; }
  /** 拇指挪了：量朝这个方向还推得出多远，定下几倍才冲。离边太近、连一圈都推不满的，底座往里让，剩下那点地方也够冲。推出老远，底座跟着挪：来回掉头不用抬手 */
  private lean(f: Finger) {
    const k = this.stick!, R = this.reach, x = f.x - this.ax, y = f.y - this.ay, d = Math.hypot(x, y); let g = 1; if (d > DEAD) { const most = room(this.ax, this.ay, x / d, y / d); this.lim = clamp(most / R, TIGHT, OUT); if (most < R * ROOM) g = (DEAD + (d - DEAD) * Math.min(5, (R * ROOM - DEAD) / Math.max(1, most - DEAD))) / d; }
    f.most = Math.max(f.most ?? 0, d); this.give = g; k.dx = x * g; k.dy = y * g; k.x = f.x - k.dx; k.y = f.y - k.dy; this.trail(d * g - R * FAR);
  }
  /** 底座朝拇指挪 over 像素，方向不变 */
  private trail(over: number) { const k = this.stick!, d = Math.hypot(k.dx, k.dy); if (over <= 0 || d < 1) return; const x = (k.dx / d) * over, y = (k.dy / d) * over; k.x += x; k.y += y; k.dx -= x; k.dy -= y; this.ax += x / this.give; this.ay += y / this.give; }
  private pan(id: number, q: Eye, x: number, y: number) {
    const far = Math.hypot(x - q.x0, y - q.y0); if (far > q.slop) q.moved = true; if (this.eye === null && far > q.slop) { this.eye = id; this.spin = this.climb = 0; this.homing = false; q.x = q.x0 + ((x - q.x0) / far) * q.slop; q.y = q.y0 + ((y - q.y0) / far) * q.slop; } /* 从过线的地方算起，不跳一下 */
    if (id === this.eye) { this.sway += x - q.x; this.bob += y - q.y; } else if (this.eye !== null) { q.x0 = x; q.y0 = y; } q.x = x; q.y = y;
  }
  /** 镜头这一帧转到哪：手指往哪边滑就往哪边看（半屏多一点就是半圈），松手再滑一小截；键盘、手柄是匀着转；ask、lift 每秒想转、想抬多少弧度 */
  private swing(ask: number, lift: number, dt: number) {
    if (dt <= 0 || this.still) { this.sway = this.bob = this.spin = this.climb = 0; this.turning = false; return; } this.nod(lift, dt); if (ask) this.homing = false; this.turning = this.eye !== null || ask !== 0;
    if (this.eye !== null) { const d = -this.sway * (Math.PI / (0.55 * Math.max(innerWidth, innerHeight))); this.goal += d; this.spin = damp(this.spin, clamp(d / dt, -7, 7), 16, dt); }
    else if (this.homing) { const w = 4.5, e = Math.exp(-w * dt), h = (this.spin + w * this.goal) * dt, g = this.goal; this.spin = (this.spin - w * h) * e; this.goal = (g + h) * e; if (Math.abs(this.goal) < 5e-4 && Math.abs(this.spin) < 5e-3) { this.goal = this.spin = 0; if (!this.rise) this.homing = false; } }
    else { this.spin = ask ? damp(this.spin, ask, 9, dt) : Math.abs(this.spin) < 0.02 ? 0 : this.spin * Math.exp(-6 * dt); this.goal += this.spin * dt; }
    this.sway = 0; const left = this.goal - this.look; this.look = Math.abs(left) < 1e-4 ? this.goal : this.look + clamp(left * (1 - Math.exp(-30 * dt)), -STEP, STEP);
  }
  /** 上下：手指往上滑就抬头看天，往下滑就俯下去看海；到头了越拖越沉。钩着鱼时自己平平地回到原来的角度，手怎么拖都不动 */
  private nod(lift: number, dt: number) {
    if (this.level || this.homing) { this.climb = 0; this.rise = damp(this.rise, 0, this.level ? 3.2 : 4.5, dt); if (Math.abs(this.rise) < 1e-3) this.rise = 0; }
    else { const v = this.eye !== null ? (-this.bob * (Math.PI / (1.1 * Math.max(innerWidth, innerHeight)))) / dt : 0; if (this.eye !== null) this.climb = v; else this.climb = lift ? damp(this.climb, lift, 9, dt) : this.climb * Math.exp(-9 * dt); const over = this.climb > 0 ? this.rise / UP : this.rise / -DOWN; this.rise = clamp(this.rise + this.climb * dt * (1 - clamp((over - 0.75) / 0.25) ** 2), -DOWN, UP); }
    this.bob = 0; this.tilt = Math.abs(this.rise - this.tilt) < 1e-4 ? this.rise : damp(this.tilt, this.rise, 24, dt);
  }
  /** 叉就在拇指往外拉的路上。钩着鱼时：拇指已经拉出了线轮的圆、刚抬起来又落在原地附近，那是手在收线，照线轮算；轻轻一点就抬的，多半真是要点叉，下一下就按叉算。拇指还按着、别的手指来点叉，照叉算（挨着拇指的那点是手蹭的，不算） */
  stray(e: PointerEvent): boolean {
    this.poke = null; if (!this.warring || e.pointerType === 'mouse') return false; const w = this.was, x = e.clientX, y = e.clientY, id = e.pointerId, t = performance.now(), d = Math.hypot(x - w.x, y - w.y), out = this.zone(w.x, w.y) !== 'key'; for (const r of this.rights.values()) if (Math.hypot(x - r.x, y - r.y) < 60) return true; if (this.rights.size) { this.poke = { id, x, y, t, near: false, quick: true }; return false; }
    if (!out || d > 50 || t - w.t > 600) { this.poke = { id, x, y, t, near: out && d < 50 && t - w.t < 4000, quick: false }; return false; } this.take(id, x, y); this.brush = { id, x, y, t }; return true;
  }
  /** 正按在叉上的那根；从叉上接过来、当成线轮的那根 */ private poke: { id: number; x: number; y: number; t: number; /** 就在拇指刚才收线的那处 */ near: boolean; /** 拇指还按着线轮：只认干净利落的一点，手掌搭上去的不算 */ quick: boolean } | null = null; private brush: { id: number; x: number; y: number; t: number } | null = null;
  private take(id: number, x: number, y: number) { const w = this.was; try { this.root.setPointerCapture(id); } catch { /* 抓不住也能玩 */ } this.hand.set(id, 'key'); this.rights.set(id, { x0: w.x0, y0: w.y0, x, y, edge: false }); this.thumb = id; this.grip = this.tapped = true; }
  /** 取消键：按下时记住取消的是哪一样（收竿还是放走），松开才算。按着的工夫鱼咬上了、跑了，这一下作废，不会错放 */
  bailDown() { this.what = this.canBail; this.bailing = !!this.what; }
  /** ok 为假：滑出去才松的、被打断的，作罢 */
  bailUp(ok: boolean) { const p = this.poke; if (p?.quick && performance.now() - p.t > 300) ok = false; this.poke = null; if (this.bailing && ok && this.what === this.canBail) this.cut = true; this.bailing = false; }
  /** dt 这一帧几秒：转镜头、底座慢慢跟上要用；海停着的时候给 0 */
  poll(dt = 1 / 60): SeaInput {
    const o = this.out, K = this.keys, has = (a: string, b: string) => K.has(a) || K.has(b), hard = has('ShiftLeft', 'ShiftRight'); let out = false, taut = 0, pull: number | undefined, ask = ((K.has('KeyQ') ? 1 : 0) - (K.has('KeyE') ? 1 : 0)) * 2.2; o.x = +has('ArrowRight', 'KeyD') - +has('ArrowLeft', 'KeyA'); o.y = +has('ArrowUp', 'KeyW') - +has('ArrowDown', 'KeyS'); this.push = Math.min(1, Math.hypot(o.x, o.y)); if (hard && this.push > 0) out = true; const space = has('Space', 'Enter'); if (space && hard) pull = 1;
    if (this.hung && (this.rights.size || this.mouse || !this.fight || this.strain || (this.hang += dt || 9) > CLING)) this.hung = null;
    this.settle(); o.reel = space || this.grip || !!this.hung || this.mouse || this.tapped; this.tapped = false;
    let keep = 1; if (this.stick && this.left === null) { this.drift += dt || 9; /* 设置开着、海停着：当场作废，别攒到关上设置才跑 */ keep = clamp(1 - (this.drift - this.hold) / FADE) * (this.strain && !this.wide ? EASE : 1); if (keep <= 0) this.stick = null; } /* 左手是被抢走的：照原样走一会儿再停 */
    if (this.stick) { // 船速是油门开方的事，所以油门按推了几成的一点八次方给：推一半走六成快，刚离开死区就慢慢挪
      const R = this.reach, k = this.stick; let d = Math.hypot(k.dx, k.dy); const eased = !this.dash && this.hot > 0 && k.dx * this.hx + k.dy * this.hy > 0; /* 刚从冲刺收回来：底座赶紧跟到拇指底下，刚好是全速，再收就慢，不用空跑一截 */ if (d > R * (eased ? 1 : REST)) { this.trail((d - R * (eased ? 1 : REST)) * (1 - Math.exp((eased ? -9 : -2.4) * dt))); d = Math.hypot(k.dx, k.dy); } if (d > DEAD) { const t = Math.min(1, (d - DEAD) / (R - DEAD)), m = lerp(0.055, 1, this.aiming ? t : t ** 1.8) /* 蓄着力时只看方向，轻轻一偏就算 */; this.push = t; o.x = (k.dx / d) * m * keep; o.y = (-k.dy / d) * m * keep; const ux = k.dx / d, uy = k.dy / d, on = this.dash || (this.hot > 0 && ux * this.hx + uy * this.hy < 0); out = keep === 1 && (this.left !== null || this.drift < RUSH || this.wide) && d > R * (on ? Math.min(BACK, this.lim - 0.2) : this.lim); taut = clamp((d / R - 1) / (this.lim - 1)); if (out) { this.hx = ux; this.hy = uy; this.hot = SWAP; } } }
    if (!out) this.hot = this.stick ? Math.max(0, this.hot - dt) : 0;
    let any = false, turn = 0, lift = 0, back = false, bail = false; for (const p of pads()) if (p?.connected) {
      const b = p.buttons, on = (i: number) => +!!b[i]?.pressed, x = (p.axes[0] ?? 0) + on(15) - on(14), y = (p.axes[1] ?? 0) + on(13) - on(12), l = Math.hypot(x, y), rt = b[7]?.value ?? 0, r = !!(on(0) || on(5) || rt > 0.12), rx = p.axes[2] ?? 0, ry = p.axes[3] ?? 0;
      if (l > 0.2 && l > this.push) { const t = Math.min(1, (l - 0.2) / 0.75), m = lerp(0.055, 1, this.aiming ? t : t ** 1.8); this.push = t; o.x = (x / l) * m; o.y = (-y / l) * m; out = !!(on(4) || on(10)); if (l > 0.4) this.use('pad'); }
      if (r) { o.reel = true; if (rt > 0.12 && !on(0) && !on(5)) pull = clamp((rt - 0.2) / 0.75); } if (Math.abs(rx) > 0.2) { turn = -Math.sign(rx) * ((Math.abs(rx) - 0.2) / 0.8) ** 1.5 * 2.8; this.use('pad'); } if (Math.abs(ry) > 0.25) { lift = -Math.sign(ry) * ((Math.abs(ry) - 0.25) / 0.75) ** 1.5 * 1.4; this.use('pad'); } if (on(1)) { this.quit = true; bail = true; } back ||= !!on(11); any ||= r || !!on(9);
    }
    if (any && !this.padWas) { this.use('pad'); this.onAny?.(); } this.padWas = any; if (back && !this.padHome) this.home(); this.padHome = back; if (turn) ask = turn;
    const t = this.thumb !== null ? this.rights.get(this.thumb) : this.mouse ? this.mice : this.hung ?? undefined, far = t ? Math.hypot(t.x - t.x0, t.y - t.y0) : 0; if (t) { const g = (this.lever = this.grab); g.x = t.x0; g.y = t.y0; g.dx = t.x - t.x0; g.dy = t.y - t.y0; if (pull === undefined || far > SLACK) pull = Math.max(pull ?? 0, far > SLACK ? clamp((far - SLACK) / (clamp(room(t.x0, t.y0, g.dx / far, g.dy / far), STUB, this.span) - SLACK)) ** FINE : 0); } else this.lever = null;
    const slide = this.thumb !== null ? Math.min(1, far / away()) : 0; this.slide = this.aiming ? slide : 0; if (slide >= 1 || K.has('Escape')) this.quit = true; if (!o.reel) this.quit = false; if (this.scrap) this.quit = true; o.cancel = this.quit; if (this.spent) { this.spent = o.reel; o.reel = false; }
    this.dash = o.dash = out; this.stretch = out ? 1 : taut; if (this.aiming) pull = undefined; o.pull = o.reel ? pull : 0; this.pull = o.reel ? pull ?? 0 : 0; if (bail !== this.padB) { this.padB = bail; if (bail) this.bailDown(); else this.bailUp(true); } if (this.bailing && this.canBail !== this.what) this.bailing = false; o.bail = this.cut && !!this.canBail; this.cut = false; if (o.bail) { this.spent = o.reel; o.reel = false; } this.swing(ask, lift, dt); o.look = this.look;
    const l = Math.hypot(o.x, o.y); if (l > 1) { o.x /= l; o.y /= l; } return o;
  }
}
