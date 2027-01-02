// 船长的话：头一条鱼一步一步领着走，往后他看见什么才说什么。每句一辈子只说一两回（记在本机），一次只冒一句，隔一阵才有下一句。
// 栽了几回还没学会，才换一句说得更直的。事情一过去，说到一半的也收掉。规则不知道有它。
import { clamp } from '../src/core/math';
import type { SeaEvent, SeaInput, SeaState, Temper } from './api';
import { feel } from './feel';
import type { Input } from './input';
import { BAY, EDGE, O, uv } from './map';
import { G } from './spec';

interface Word { t: string; /** 一辈子说几回 */ n: number; /** 1 闲话，2 正用得上，3 眼下就要用、能打断别的，4 一眨眼就过去，立刻说 */ p: 1 | 2 | 3 | 4; /** 搁浅小船上的人说的 */ skiff?: boolean }
const W = {
  // 钓一条鱼的几步：找影子 → 甩竿 → 松手 → 漂沉了按 → 它歇气时收 → 没劲了再按一下提。头一回照着走一遍，往后不再说
  go: { t: '', n: 99, p: 2 }, seek: { t: '水下那团黑影，就是鱼', n: 2, p: 2 }, cast: { t: '', n: 2, p: 3 }, let: { t: '到它跟前了，松手', n: 2, p: 4 }, let2: { t: '松手就甩出去', n: 2, p: 3 }, dip: { t: '漂一沉下去，就按一下', n: 3, p: 3 }, rest: { t: '它歇气了，按住收线', n: 2, p: 3 }, gold: { t: '它没劲了，按一下提', n: 2, p: 4 }, gold2: { t: '它没劲了，松开再按一下', n: 2, p: 4 },
  // 线发金是什么意思、劲攒满了怎么使：都是头几回碰上才说
  glow: { t: '线发金光，就是磨着它了', n: 2, p: 3 }, ripe: { t: '轮子亮满了\n松开马上再按，猛拽一把', n: 2, p: 4 },
  // 前头来浪了：冲上去能飞；飞起来那一下按住
  charge: { t: '来浪了！\n松开收线，冲上去', n: 3, p: 4 }, hold: { t: '飞起来了，按住！', n: 3, p: 4 },
  // 力气怎么使、什么时候提：都等他真碰上了才说
  back: { t: '趁它歇，背着它往后拉', n: 2, p: 3 }, chase: { t: '追着它，线就松了', n: 2, p: 3 }, dive: { t: '它潜下去了，按住往上拽', n: 2, p: 3 }, reach: { t: '能提了，不过它还有劲', n: 2, p: 3 }, shed: { t: '它还有劲，再磨磨', n: 3, p: 3 },
  // 船能冲、手能快、力气有大小、拉的角度有讲究：都等他正用得着的那一刻才说，他自己会了就不说
  dash: { t: '', n: 2, p: 3 }, pull: { t: '', n: 2, p: 3 }, side: { t: '别硬拽，往旁边带', n: 3, p: 3 }, led: { t: '它的头被你带过来了', n: 2, p: 3 }, swap: { t: '它换边了，你也换过去', n: 3, p: 3 }, heavy: { t: '劲真大，先顺着它', n: 2, p: 3 },
  // 老吓跑、老等不到，才点破
  shy: { t: '有的鱼怕船\n停远一点，甩过去', n: 2, p: 3 }, hop: { t: '点一下，饵会蹦\n有的鱼就爱这个', n: 2, p: 2 }, near: { t: '离影子近一点再甩', n: 2, p: 2 }, bored: { t: '它歇够了，甩钩跑了\n下回趁它歇气收线', n: 2, p: 3 },
  // 沙丁
  shoal: { t: '沙丁怕船，会挤到一块儿', n: 1, p: 1 }, herd: { t: '慢慢兜圈，挤紧了再冲', n: 2, p: 2 }, rain: { t: '哈哈，下鱼雨了', n: 1, p: 1 }, frenzy: { t: '血腥味把大家伙全招来了', n: 1, p: 3 },
  // 遛着的时候：说的都是它怎么了
  run: { t: '好家伙，拖着船跑', n: 1, p: 2 }, turn: { t: '它要撞过来了', n: 2, p: 3 }, ram: { t: '它冲起来拐不了弯', n: 1, p: 3 }, ram2: { t: '它一冲过来，就往旁边打满', n: 2, p: 3 }, double: { t: '躲一下，还有一下', n: 1, p: 3 }, double2: { t: '它一口气冲三趟\n躲空一趟，它就累一截', n: 3, p: 3 }, feint: { t: '它虚晃一枪，绕到旁边去了', n: 1, p: 3 }, feint2: { t: '头一下是假的\n等它拐过来再让', n: 2, p: 3 }, sink: { t: '它钻到船底下去了', n: 1, p: 3 }, rise: { t: '要从底下顶上来，快开', n: 3, p: 4 }, lurk: { t: '趁它躲在底下\n按住，硬拽上来', n: 2, p: 3 }, ring: { t: '船凑进圈里，准能接住', n: 2, p: 3 }, thief: { t: '有大家伙盯上它了……', n: 3, p: 3 },
  // 每种鱼各有各的窍门；大家伙一段一段的
  light: { t: '它轻，拇指拉满快收', n: 2, p: 3 }, lift: { t: '站稳了，把它往上提', n: 3, p: 3 }, sham: { t: '它在装累，别拉太满', n: 4, p: 4 }, fooled: { t: '上当了，它刚才是装的', n: 2, p: 4 }, frayed: { t: '线磨毛了，别再绷红', n: 3, p: 3 },
  giant: { t: '那么大一团影子……\n是海霸王', n: 3, p: 3 }, tow0: { t: '抓稳，它要拖着船跑', n: 3, p: 4 }, under: { t: '它钻船底了\n躲开它，趁它喘往上提', n: 3, p: 4 }, frantic: { t: '它拼命了\n一趟趟躲空它', n: 3, p: 4 }, patter: { t: '它贴着水蹦了，快收线', n: 3, p: 4 }, wild: { t: '最后一口气，跟住它', n: 3, p: 4 },
  // 线的松紧：他只说看见的。撑过一小会儿没反应才开口
  tight: { t: '线绷红了，松一松', n: 4, p: 4 }, loose: { t: '线太松，钩子要掉了', n: 4, p: 4 }, mad: { t: '越拽它越疯\n松一松，它才消气', n: 2, p: 3 }, shake: { t: '它在甩钩子，快收紧', n: 3, p: 4 }, mash: { t: '按住别松', n: 2, p: 4 }, wrap: { t: '线绕上去了，能借力', n: 1, p: 2 }, snap: { t: '线绷得太久，断了', n: 2, p: 3 }, snap2: { t: '看那根线，红到头就断', n: 2, p: 3 }, slip: { t: '线松太久，钩子掉了', n: 2, p: 3 }, slip2: { t: '它朝你来的时候\n线松得最快，赶紧收', n: 2, p: 3 },
  // 搁浅的小船
  help: { t: '喂——拉我一把', n: 2, p: 2, skiff: true }, skiff: { t: '把饵甩给他，往外拽', n: 1, p: 2 }, grab: { t: '抓牢了，往外拽', n: 1, p: 3, skiff: true }, tug: { t: '往后退退，再猛冲出去', n: 2, p: 2 }, letgo: { t: '哎，别走啊——', n: 2, p: 3, skiff: true }, letgo2: { t: '往水道外头拽，他才出得来', n: 2, p: 2 }, thanks: { t: '谢啦，救命恩人', n: 1, p: 3, skiff: true }, moor: { t: '水道通了，里头有大的', n: 1, p: 2 },
  // 浪与浅礁
  bigwave: { t: '大浪来了，顺着它冲', n: 2, p: 4 }, ride: { t: '浪来了，顺着它冲', n: 2, p: 3 }, tow: { t: '借这道浪往后拉', n: 2, p: 3 }, ground: { t: '水太浅，借一道浪飞过去', n: 2, p: 2 }, bay: { t: '进来了，这儿鱼真多', n: 1, p: 2 }, out: { t: '想出去？\n从里头顶开那条小船', n: 2, p: 2 }, edge: { t: '外头水太急，过不去', n: 1, p: 1 },
  // 闲下来的时候
  look: { t: '', n: 1, p: 1 },
} satisfies Record<string, Word>;
export type Id = keyof typeof W;
/** 钩上那条还在斗的时候才有意思的话：它一上船、一跑掉，就全收掉 */
const FIGHT: Id[] = ['run', 'turn', 'ram', 'ram2', 'double', 'double2', 'feint', 'feint2', 'sink', 'rise', 'lurk', 'ring', 'thief', 'tight', 'loose', 'mad', 'shake', 'mash', 'wrap', 'rest', 'glow', 'ripe', 'charge', 'hold', 'back', 'chase', 'dive', 'reach', 'shed', 'gold', 'gold2', 'side', 'led', 'swap', 'heavy', 'tow', 'light', 'lift', 'sham', 'fooled', 'tow0', 'under', 'frantic', 'patter', 'wild', 'frayed'];
/** 遛鱼的窍门：两句之间至少隔几秒，别一句赶一句 */
const COACH: Id[] = ['side', 'led', 'swap', 'heavy', 'tow', 'dash', 'pull', 'back', 'chase'], COOL = 5, /** 它一不使劲就过时的；船不被拖着走了就过时的；已经往旁边带了就不用再说的 */ PULLS: Id[] = ['side', 'led', 'swap'], HEAVY: Id[] = ['heavy'], HARD: Id[] = ['side'];
/** 头一条到手之前只教这几样：隔得近、插得上嘴、多说几回；旁的报信的话一概压住，一句都别挤掉它们 */
const TEACH = new Set<Id>(['go', 'seek', 'cast', 'let', 'let2', 'dip', 'rest', 'glow', 'ripe', 'back', 'chase', 'dive', 'reach', 'shed', 'loose', 'tight', 'gold', 'gold2', 'side', 'pull']), NEWS = new Set<Id>(['run', 'turn', 'ram', 'ram2', 'double', 'double2', 'feint', 'feint2', 'sink', 'lurk', 'thief', 'mad', 'wrap', 'bigwave', 'shoal', 'help', 'swap', 'heavy', 'ride', 'tow', 'look', 'light', 'lift', 'sham', 'fooled', 'giant', 'frayed']);
/** 头一条鱼时别的话多说几回，这几样不多说：一辈子就两三回。刚开口事情就过去了的，不算说过 */
const ONCE = new Set<Id>(['rest', 'glow', 'ripe', 'charge', 'hold', 'back', 'chase', 'dive', 'reach', 'shed', 'dash', 'pull', 'side', 'led', 'swap', 'heavy', 'ride', 'tow', 'look']);
/** 找鱼、甩竿、等它咬时的话：一咬上就收掉 */
const LURE: Id[] = ['seek', 'cast', 'let', 'let2', 'dip', 'shy', 'hop', 'near'];
/** 钩着鱼时只许说这些，别的都是闲话 */
const BUSY = new Set<Id>([...FIGHT, 'dash', 'pull', 'frenzy']);
/** 同一句至少隔这么久；没写的隔 40 秒 */
const GAP: Partial<Record<Id, number>> = { go: 12, seek: 25, cast: 14, let: 8, let2: 12, dip: 9, rest: 7, glow: 20, ripe: 9, charge: 10, hold: 5, gold: 5, gold2: 5, shy: 45, hop: 30, near: 40, turn: 12, rise: 5, sink: 20, ring: 12, back: 12, chase: 14, dive: 12, reach: 12, shed: 6, tight: 6, loose: 6, mad: 14, shake: 6, mash: 8, lurk: 9, double: 20, double2: 14, feint: 20, dash: 30, pull: 25, side: 14, led: 20, swap: 6, heavy: 20, ride: 25, tow: 14, light: 9, lift: 10, sham: 3, fooled: 8, giant: 60, frayed: 12 };
/** 栽了几回。学会了就清零 */
type Slip = 'ram' | 'snap' | 'slip' | 'tight' | 'loose' | 'thumbUp' | 'thumbDown' | 'thumbOut' | 'rush' | 'scare' | 'dull' | Temper;
/** 断线、吐钩总得有个交代：教的话说完了，就只叹一声 */
const SIGH = { snap: ['断了……', '又断了', '唉，线没了'], spit: ['它甩钩跑了', '跑了，下回再来', '唉，就差一点'] };
const KEY = 'game.said', OLD = 'game.said0', ON = !/[?&](manual|new)\b/.test(location.search);
interface Memo { w: Partial<Record<Id, number>>; s: Partial<Record<Slip, number>> }
/** 遛鱼的规矩换过一稿：旧本子上别的照记，这几句当没说过 */
const load = (): Memo => { try { const now = ON ? localStorage.getItem(KEY) : null, o = ON ? (JSON.parse(now ?? localStorage.getItem(OLD) ?? '{}') as Partial<Memo> | null) : null, m: Memo = { w: o?.w ?? {}, s: o?.s ?? {} }; if (!now) for (const id of ['back', 'bigwave', 'letgo2'] as const) delete m.w[id]; return m; } catch { return { w: {}, s: {} }; } };

export class Guide {
  /** 正说着的：说了几秒、一共留几秒（真实时间，慢动作里照样读得完） */ now: { id: Id | ''; text: string; skiff: boolean; p: number; t: number; life: number; /** 说到一半收掉的 */ cut?: boolean } | null = null;
  /** 这一点在不在画面里，界面告诉它 */ see: (x: number, z: number) => boolean = () => true;
  private m = load(); private wait: { id: Id; t: number; keep: number }[] = []; private quiet = 9; private tick0 = 0; private live = 0; private drove = 0; private sigh = 0; /** 滑头正装着累；它几时翻的脸 */ private sly = false; private slyT = -9; /** 上回被抢食是几时 */ private stole = -9;
  /** 每句上回是什么时候说的：同一句隔得远一点 */ private last: Partial<Record<Id, number>> = {};
  /** 甩过几竿；空着手多久了；蓄满了多久；这一竿等了多久没鱼理；它这一回喘气收过线没有、连着几回没收 */ private casts = 0; private idle = 0; private full = 0; private dull = 0; private took = false; private missed = 0;
  /** 船从鱼群里穿过去：进没进、捞着没有 */ private through = -1; private scooped = false; /** 在内湾里头待了多久 */ private inT = 0; private tugT = 0; private fast = 0;
  /** 红着还按、松着不收、它喘着却闲着，各多久了 */ private hotT = 0; private laxT = 0; private idleT = 0; private hots = 0; private lit = false; /** 它歇着的时候：干收了多久、背着它开了多久、追着它开了多久；够得着提了多久（负数是刚够不着） */ private dryT = 0; private backT = 0; private chaseT = 0; private grabT = 0; private sunk = false;
  /** 还一条大鱼都没到手 */ private green = true; /** 连着快点了几下、这一下按住多久了 */ private taps = 0; private onT = 0;
  /** 线轮上方那只拇指：同一种毛病连着两回没反应，才示范一次，一辈子各一次 */ thumb: '' | 'up' | 'down' | 'out' = ''; private thumbT = 0;
  /** 会不会冲、会不会往外拉、转没转过镜头：自己用过就不教了。追着影子追不上、按着不往外拉、直着硬拽、侧着带、被它拖着走，各多久了；手闲了多久 */ private did = { dash: 0, pull: 0, look: false }; private lagT = 0; private slowT = 0; private stiffT = 0; private ledT = 0; private hauled = 0; private lazyT = 0; private look0 = NaN; private coached = -99; /** 上一条鱼是几时没的：刚断线、刚到手，先别喊他去冲浪 */ private freed = -99;
  constructor(private input: Input) {}
  reset() { this.m = { w: {}, s: {} }; this.save(); this.now = null; this.wait.length = 0; this.quiet = 9; this.green = true; this.taps = this.onT = 0; this.live = this.drove = this.tugT = this.casts = this.idle = this.full = this.dull = this.missed = 0; this.took = false; this.hotT = this.laxT = this.idleT = this.hots = this.thumbT = this.dryT = this.backT = this.chaseT = this.grabT = 0; this.thumb = ''; this.through = -1; this.last = {}; this.did.dash = this.did.pull = 0; this.did.look = false; this.lagT = this.slowT = this.stiffT = this.ledT = this.hauled = this.lazyT = 0; this.coached = this.freed = -99; }
  /** 站着不动好一会儿了：摇杆底座自己示范一下 */
  get lazy() { return this.live > 3 && this.drove < 0.4; }
  private save() { if (ON) try { localStorage.setItem(KEY, JSON.stringify(this.m)); } catch { /* 存不了就只管这一回 */ } }
  private slip(k: Slip) { const n = (this.m.s[k] ?? 0) + 1; this.m.s[k] = n; this.save(); return n; }
  private learnt(...k: Slip[]) { for (const q of k) if (this.m.s[q]) { this.m.s[q] = 0; this.save(); } }
  /** 正教着他的那几句 */ private lesson(id: Id) { return this.green && TEACH.has(id); }
  private rank(id: Id) { return this.lesson(id) && W[id].p === 3 && id !== 'glow' /* 道喜的话，别挡着「松一松」 */ ? 4 : W[id].p; }
  private left(id: Id) { return W[id].n + (this.lesson(id) && !ONCE.has(id) ? 3 : 0) - (this.m.w[id] ?? 0) > 0; }
  /** 这会儿就该按下去：大键一缩一缩的，不认字也看得懂 */ get nudge() { const id = this.now?.id; return id === 'cast' || id === 'rest' || id === 'dive' || id === 'loose' || (this.green && (this.laxT > 0.15 || this.idleT > 0.1)); }
  /** 想说一句：late 秒后说；轮不上就再等 keep 秒，过了时候就不说了 */
  private say(id: Id, late = 0, keep = 1.6) { if ((this.green && NEWS.has(id)) || !this.left(id) || this.live - (this.last[id] ?? -99) < (GAP[id] ?? 40) * (!this.lesson(id) ? 1 : id === 'tight' ? 0.3 : 0.6) || this.wait.some((q) => q.id === id) || this.now?.id === id) return false; this.wait.push({ id, t: late, keep }); return true; }
  /** 这一样他自己会了：往后不说 */
  private known(...ids: Id[]) { let q = false; for (const id of ids) if (this.left(id)) { this.m.w[id] = 99; q = true; } this.drop(...ids); if (q) this.save(); }
  /** 先想说前头的，说完了、刚说过，才轮到后头的 */
  private either(late: number, keep: number, ...ids: Id[]) { for (const id of ids) if (this.say(id, late, keep)) return true; return false; }
  private speak(id: Id | '', text: string, p: number, skiff = false) { this.now = { id, text, skiff, p, t: 0, life: 1.3 + 0.17 * text.length }; this.quiet = 0; }
  private text(id: Id): string { const k = this.input.kind; if (id === 'loose' && this.green) return '线松了，按住收线'; if (id === 'go') return k === 'touch' ? '左边推一推，船就走' : k === 'pad' ? '推左摇杆，船就走' : '按 WASD，船就走'; if (id === 'dash') return k === 'touch' ? '往外拉长一截，就能冲刺' : k === 'pad' ? '按住左肩键，就能冲刺' : '按住 Shift，就能冲刺'; if (id === 'pull') return k === 'touch' ? '拇指往外拉，收得更快' : k === 'pad' ? '右扳机按得深，收得快' : '空格加 Shift，收得更快'; if (id === 'look') return k === 'touch' ? '手指在海面上划一划\n能转着看' : k === 'pad' ? '推右摇杆，能转着看' : '按 Q、E，能转着看'; return id === 'cast' ? `按住${k === 'touch' ? '线轮' : k === 'pad' ? ' A 键' : '空格'}，越久甩得越远` : W[id].t; }

  event(e: SeaEvent, s: SeaState) {
    const f = s.hooked;
    switch (e.k) {
      case 'charge0': this.full = 0; this.drop('seek', 'cast', 'shy', 'hop', 'near'); break;
      case 'cast': this.casts++; this.dull = 0; this.drop('let', 'let2'); break;
      case 'reeled': this.drop('dip', 'hop'); break;
      case 'spook': if (this.slip('scare') >= 2) this.say('shy', 0.5, 4); break;
      case 'keen': if (s.rope.tail === 'bait') { this.dull = 0; this.drop('hop', 'near'); if (!s.tally.perfect) this.say('dip', 0, 2); } break;
      case 'set': case 'steal': if (e.k === 'steal') { this.stole = this.live; this.drop('thief'); } /* 已经抢走了，别还说「盯上它了」 */ this.drop(...LURE); this.learnt('dull', 'scare'); this.missed = 0; this.took = false; { const n = this.now; if (n?.id && !n.skiff && !BUSY.has(n.id)) this.drop(n.id); } if (e.k === 'set' && f?.kind === 'mako') this.say(f.big ? 'tow0' : 'run', this.live - this.stole < 0.5 ? 2.4 : 1.2, 2); /* 横签还挂着，等它走了再开口 */ break;
      case 'scoop': this.scooped = true; this.drop('shoal', 'herd'); break;
      case 'haul': if (e.n >= 15) { this.learnt('rush'); if (e.n >= 25) this.say('rain'); } else if (e.n <= 3 && this.fast > 8) this.scatter(); break;
      case 'frenzy': this.drop('rain'); this.say('frenzy', 0.5, 5); break;
      case 'turn': if (f?.id === e.id) this.say('turn', 0, 0.6); break;
      case 'feint': this.drop('turn'); this.say('feint', 0, 0.8); break;
      case 'sink': this.drop('turn', 'run'); this.say('sink', 0.1, 1.2); break;
      case 'rise': this.drop('sink', 'lurk'); this.say('rise', 0, 0.4); break;
      case 'ram': { const n = this.slip('ram'), t = f?.temper; this.drop('turn', 'double', 'feint', 'sink', 'rise'); const own = t === 'double' || t === 'feint' ? this.slip(t) : 0; if (own >= 2 && this.say(t === 'double' ? 'double2' : 'feint2', 1, 2.5)) break; if (t !== 'dive') this.either(1, 2.5, ...(n < 2 ? (['ram', 'ram2'] as const) : (['ram2'] as const))); break; } // 撞着了：头一回说看见的，再撞才说怎么办
      case 'pass': this.drop('turn'); if (f?.temper === 'double' && f.hops > 0) this.say('double', 0, 1); break;
      case 'jink': if (f?.id === e.id) { this.drop('led', 'side'); this.stiffT = 0; this.say('swap', 0.15, 0.5); } break;
      case 'surf': this.known('ride'); this.drop('bigwave'); break;
      case 'slip': this.drop(...FIGHT); this.say('shed', 0.35, 3); break; // 半空挣脱了：不弹大字，只由他说一句
      case 'gold': this.drop('glow', 'ripe', 'rest', 'back', 'chase', 'dive', 'reach', 'shed', 'tight', 'loose', 'turn', 'mad', ...COACH, 'tow'); this.say(s.rope.reeling ? 'gold2' : 'gold', s.rope.reeling ? 0.25 : 0, 1.2); break;
      case 'hoist': this.drop(...FIGHT); break;
      case 'ripe': this.drop('rest', 'back', 'pull', 'dash', 'glow', ...COACH); this.ripeT = this.live; break; case 'wrench': this.ripeT = -1; this.drop('ripe'); if (this.m.w.ripe) this.m.w.ripe = W.ripe.n; break; // 攒满当下不打岔，等它下一回使劲那会儿再教；教过又使出来了就不再说；没教过碰巧拽出去的，下回照教
      case 'crest': this.drop('charge', 'tow', 'ride', 'chase', 'back', 'rest', 'ripe', 'glow', ...COACH); this.say('hold', 0, 0.6); break; case 'soar': this.drop('hold', 'charge'); this.m.w.charge = Math.max(this.m.w.charge ?? 0, W.charge.n - 1); this.m.w.hold = Math.min(W.hold.n, (this.m.w.hold ?? 0) + 1); this.save(); break; // 会了，往后顶多再提一回
      case 'flip': case 'leap': this.drop('rest', 'turn', 'rise', 'sink'); break;
      case 'catch': this.learnt('ram', e.temper); this.over(); break;
      case 'free': this.over(); break;
      case 'shake': this.say('shake', 0, 0.4); break;
      case 'snap': { this.slip('tight'); this.again('tight', 'mad'); const n = this.slip('snap'); this.over(); if (!(n < 3 && this.say('snap', 0.3, 2)) && !this.say('snap2', 0.3, 2)) this.speak('', SIGH.snap[this.sigh++ % 3]!, 3); break; }
      case 'spent': this.took = false; this.drop('mad', 'run', 'side', 'led', 'swap', 'heavy'); if (this.green && !this.m.w.rest) this.say('rest', 0.1, 1.5); break; // 头一回歇气：手上按没按着都告诉他
      case 'giant': if (!f) this.say('giant', 0.6, 6); break;
      case 'stage': this.drop(...FIGHT); this.say(f?.kind === 'mako' ? (e.stage > 1 ? 'frantic' : 'under') : e.stage > 1 ? 'wild' : 'patter', 2.6, 3); break; // 跃出来那一下先让人看，落了水再说
      case 'red': this.drop('glow', 'ripe'); if (this.live - this.slyT < 0.9) this.say('fooled', 0, 0.8); break;
      case 'surge': if (this.sly) { this.slyT = this.live; this.drop('sham'); } this.sly = false; this.missed = this.took ? 0 : this.missed + 1; this.drop('rest', 'back', 'chase', 'dive', 'reach', 'lurk', 'tow', 'pull'); break;
      case 'spit': { const loose = this.laxT > 1.5, dull = this.missed > 1; if (loose) { this.slip('loose'); this.again('loose', 'shake'); } this.over(); if (!(loose ? this.say(this.slip('slip') > 1 && this.left('slip2') ? 'slip2' : 'slip', 0.3, 2) : dull && this.say('bored', 0.3, 2))) this.speak('', SIGH.spit[this.sigh++ % 3]!, 3); break; }
      case 'wrap': if (s.rope.tail === 'fish') this.say('wrap', 0.2); break;
      case 'unwrap': this.drop('wrap'); break;
      case 'jump': this.drop('bigwave'); break;
      case 'ground': { const p = uv(e.x, e.z); if (!f && p.u > -102 && p.u < -46 && p.v < 26 && p.v > 4) this.say('ground', 0.3); break; }
      case 'overreef': this.drop('ground'); { const p = uv(s.boat.x, s.boat.z); if (Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r + 4) this.say('bay', 1, 3); } break;
      case 'grab': this.drop('help', 'skiff', 'letgo', ...LURE); this.say('grab', 0.1, 3); this.tugT = 0; break;
      case 'letgo': this.drop('grab', 'tug', 'skiff'); this.say('letgo', 0, 3); this.say('letgo2', 1.5, 6); break;
      case 'freed': this.drop('tug', 'grab', 'letgo', 'letgo2'); break;
      case 'thanks': this.say('thanks', 0.3, 5); break;
      case 'moor': this.say('moor', 0.3, 6); break;
    }
  }
  /** 线太紧、太松，撑过一小会儿还没反应才开口；它喘着却闲着手，提一句。做对了就不啰嗦 */
  private hand(s: SeaState, rdt: number) {
    const f = s.hooked, g = s.tug, on = s.rope.reeling, K = 0.4, raw = (id: Id) => this.green && !this.m.w[id]; /* 头一回：当场就说；说过了再给他反应的工夫 */ this.taps = this.taps * Math.exp(-rdt / 0.9) + +(on && !this.onT); this.onT = on ? this.onT + rdt : 0; if (this.thumb) { this.thumbT += rdt; if (this.thumbT > 1) { const id: Slip = this.thumb === 'up' ? 'thumbUp' : this.thumb === 'out' ? 'thumbOut' : 'thumbDown'; if (!this.m.s[id]) this.slip(id); } /* 看见满一秒才算教过 */ if (this.thumb === 'out' ? this.thumbT > 3.6 || this.did.pull > 0.25 || !on || g.red || !!f?.surge : !f || this.thumbT > 3.4 || (this.thumb === 'up' ? !on : this.onT > 0.35)) this.thumb = ''; }
    if (this.lit !== g.gold) { this.lit = g.gold; if (!g.gold) this.drop('gold', 'gold2'); } this.heave(s, rdt); if (!f || g.gold || (f.mood !== 'hooked' && f.mood !== 'leap')) { this.hotT = this.laxT = this.idleT = 0; return; }
    if (g.worn > 0.35 && !g.red && g.heat > 0.6) this.say('frayed', 0, K); if (g.red && on) { this.hotT += rdt; if (this.hotT > (this.green ? 0.2 : 0.55)) { if (this.hots++ > 2 && f.surge) this.say('mad', 0, K); if (!(this.stiff(s) && (this.hots > 1 || !this.left('tight')) && this.say('side', 0, K))) this.say('tight', 0, K); /* 直着硬拽老是红：光说松一松不管用，告诉他该往哪使劲 */ this.hotT = -1.2; this.slip('tight'); } if (this.hotT > (this.green ? 0.2 : 0.3) || this.hotT < 0) this.show('up'); } else if (!g.red && this.hotT) { if (this.hotT > 0) this.learnt('tight'); this.hotT = 0; this.drop('tight'); }
    if (g.lax && !on) { this.laxT += rdt; if (this.laxT > (raw('loose') ? 0.15 : 0.8)) this.say('loose', 0, K); if (this.laxT > (this.green ? 0.4 : 0.6)) this.show('down'); if (this.laxT > 1.6 && this.laxT - rdt <= 1.6) this.slip('loose'); } else if (!g.lax && this.laxT) { if (this.laxT < 1.4) this.learnt('loose'); this.laxT = 0; this.drop('loose', 'shake'); }
    if (this.now?.id === 'ripe' && on && !g.ready) this.drop('ripe'); /* 这会儿使不出去了，别还叫他按 */ if (this.ripeT >= 0 && g.ready && (f.surge ? this.live - this.ripeT > 0.3 && f.t > 0.15 : this.live - this.ripeT > 3) && this.say('ripe', 0, 2)) this.ripeT = this.live + 6;
    this.glowT = g.eat > 0.4 && !g.red ? this.glowT + rdt : 0; if (this.glowT > 0.5 && g.pow < 0.9) this.say('glow', 0, K);
    const rest = f.mood === 'hooked' && !f.surge && (f.deed === 'flee' || f.deed === 'dart'); if (f.sham) { this.sly = true; if (f.t > 0.12) this.say('sham', 0, 0.3); return; } /* 装的那一口气：别的窍门先别插嘴 */ if (f.temper === 'skip' && !f.big && f.bared && !g.red && (g.slack > 0.6 || (on && g.crank < 0.6))) this.say('light', 0, K); if (rest && f.temper === 'dive' && !f.big && f.t > 0.4 && f.tired > 0.15) this.say('lift', 0, K); if (rest && on) this.took = true; this.idleT = rest && !on ? this.idleT + rdt : 0; if (this.idleT > (raw('rest') ? 0.1 : 0.55)) this.say('rest', 0, K); if (this.taps > 2.7 && g.slack > 0.4 && g.strain < 0.03 /* 刚绷红过的，是在一松一收地遛，不是乱点 */) { if (this.say('mash', 0, K)) this.show('down', true); } else if (this.onT > 0.6) this.drop('mash'); /* 一下一下快点，轮子还没摇起来就松了，等于没收：说一回，再伸只手做给他看 */ if (f.deed === 'lurk' && !on && f.t > 0.7) this.say('lurk', 0, K); if (s.ring && !s.ring.lock) this.say('ring', 0, K); else if (this.now?.id === 'ring') this.drop('ring');
  }
  /** 力气使在哪儿：它歇着的时候，光收不开、追着它开、它潜在脚底下，各说一句；够得着提了也说一句。做对了的那句往后就免了 */
  private heave(s: SeaState, rdt: number) {
    const f = s.hooked, g = s.tug, b = s.boat, on = s.rope.reeling, K = 0.4; if (!f || g.gold || (f.mood !== 'hooked' && f.mood !== 'belly')) { this.chaseT = this.grabT = 0; return; }
    if (g.grab && !g.ready) { if ((this.grabT = Math.max(0, this.grabT) + rdt) > 0.15 && (!this.green || (this.m.w.rest ?? 0) > 0)) this.say('reach', 0, K); /* 头一条鱼先教收线 */ } else if (this.grabT > 0) this.grabT = -0.3; else if (this.grabT < 0 && (this.grabT += rdt) >= 0) { this.grabT = 0; this.drop('reach'); } // 够得着一阵、够不着一阵的，别跟着一闪一闪
    if (f.mood !== 'hooked' || f.surge || (f.deed !== 'flee' && f.deed !== 'dart')) { this.chaseT = 0; return; } const { way, deep } = feel(s), left = f.dur - f.t, near = Math.hypot(f.x - b.x, f.z - b.z);
    if (on && way > 0.35 && g.heat > 0.2) { if ((this.backT += rdt) > 0.9 && this.left('back')) { this.drop('back'); this.m.w.back = 9; this.save(); } } else if (on && way > -0.2) this.dryT += rdt; if (this.dryT > 1.5 && left > 1.7 && near > 6) this.say('back', 0, K);
    if (way < -0.45 && g.heat < 0.25 && f.tired < G.haul.fade[0]) { if ((this.chaseT += rdt) > 0.5 && left > 1.4) this.say('chase', 0, K); } else if (way > -0.1 && this.chaseT) { this.chaseT = 0; this.drop('chase'); }
    if (deep > G.haul.shallow + 0.6) { this.sunk = true; if (near < 8 && left > 1.3) this.say('dive', 0, K); } else if (this.sunk && deep < G.haul.shallow) { this.sunk = false; this.drop('dive'); }
  }
  /** 正直着跟它硬顶：它在使劲，手没松，可一点没往旁边带 */
  /** 猛拽的劲是几时攒满的：教过、使过就不再记 */ private ripeT = -1;
  /** 线连着发金多久了 */ private glowT = 0;
  private stiff(s: SeaState) { const f = s.hooked; return !!f && f.mood === 'hooked' && f.surge && (f.deed === 'flee' || f.deed === 'dart') && s.rope.reeling && s.tug.edge < 0.2; }
  /** 冲刺、往外拉、侧着带、顺着它、借浪、转镜头：他正用得着又还不会，才说一句；他用过了就算会了 */
  private craft(s: SeaState, rdt: number, i: SeaInput) {
    const f = s.hooked, g = s.tug, b = s.boat, r = s.rope, D = this.did, K = 0.4, push = Math.hypot(i.x, i.y), pull = i.pull ?? 0; if (Number.isNaN(this.look0)) this.look0 = i.look ?? 0;
    if (i.dash && b.dash > 0.5 && D.dash < 9 && (D.dash += rdt) > 0.9) { D.dash = 9; this.known('dash'); } if (i.reel && pull > 0.45 && r.tail !== 'none' && D.pull < 9 && (D.pull += rdt) > 0.6) { D.pull = 9; this.known('pull'); } if (!D.look && Math.abs((i.look ?? 0) - this.look0) > 0.12) { D.look = true; this.known('look'); }
    const cold = this.live - this.coached < COOL, slow = r.reeling && pull < 0.2 && !g.grab && !g.gold && (r.tail === 'bait' ? r.len > 12 : !!f && g.heat < 0.62 && (f.mood === 'belly' || (!f.surge && f.dur - f.t > 1.4)) && Math.hypot(f.x - b.x, f.z - b.z) > 6); this.slowT = slow ? this.slowT + rdt : Math.max(0, this.slowT - 2 * rdt); if (this.slowT > 1.3 && !cold && (this.m.w.rest ?? 0) + s.tally.mako + s.tally.mahi > 0 && this.say('pull', 0, K)) this.slowT = -4;
    if (f && f.mood === 'hooked' && !g.gold) {
      const surge = f.surge && (f.deed === 'flee' || f.deed === 'dart'); this.stiffT = this.stiff(s) && g.heat > 0.62 ? this.stiffT + rdt : Math.max(0, this.stiffT - rdt * 0.6); if (this.stiffT > 1.4 && !cold && !g.red && this.say('side', 0, K)) this.stiffT = -3;
      this.ledT = surge && g.edge > 0.5 ? this.ledT + rdt : 0; if (this.ledT > 0.45) { this.fold(HARD); this.stiffT = 0; if (this.ledT - rdt <= 0.45 && !g.red) { if (this.now?.id === 'swap') this.drop('swap'); if (!cold || (this.last.led ?? -99) < 0) this.say('led', 0, K); if ((this.m.w.led ?? 0) > 1) this.known('side'); } }
      if (!surge) this.fold(PULLS); this.hauled = surge && g.drag > 0.45 ? this.hauled + rdt : 0; if (this.hauled > 0.7 && !cold) { if (!(f.might > 0.85 && this.say('heavy', 0, K)) && !i.dash && push > 0.4 && !b.spent) this.say('dash', 0, K); this.hauled = -3; } else if (g.drag < 0.15) this.fold(HEAVY);
    } else this.stiffT = this.ledT = this.hauled = 0;
    const calm = !f && r.tail === 'none' && s.cast.phase === 'idle' && !s.held; this.lazyT = calm && push < 0.1 && !i.reel ? this.lazyT + rdt : 0; if (this.lazyT > 2.5 && !D.look && this.live > 45) this.say('look', 0, K); else if (push > 0.3 && this.now?.id === 'look' && this.now.t > 1.5) this.drop('look');
  }
  /** 推着船追影子，追了好一阵还没近：该冲了 */
  private lag(s: SeaState, dt: number, shade: number, i: SeaInput) { const b = s.boat, go = !s.hooked && s.rope.tail === 'none' && s.cast.phase === 'idle' && b.gas > 0.8 && !i.dash && !b.spent && shade > 14 && shade < 60; this.lagT = go ? this.lagT + dt : Math.max(0, this.lagT - dt); if (this.lagT > 2.6 && this.casts > 0 && this.say('dash', 0, 0.35)) this.lagT = -8; }
  /** 有浪正往船这儿滚：空着手就喊他顺着冲；钩着鱼、浪又正好是背着鱼推过来的，喊他借这一把劲 */
  private wave(s: SeaState) {
    if (s.crest) { this.drop('tow', 'ride', 'chase', 'bigwave'); if (!this.green && s.crest.t > 0.9) this.say('charge', 0, 0.4); return; } if (this.now?.id === 'charge' && !s.boat.air) this.drop('charge'); if (s.soar) return;
    const b = s.boat, f = s.hooked; if (b.air || b.surf > 0.4) return; for (const q of s.swells) { if (q.h < 0.7) continue; const ax = -Math.sin(q.yaw), az = -Math.cos(q.yaw), dx = b.x - q.x, dz = b.z - q.z, d = dx * ax + dz * az, t = d / q.speed; if (d < q.w * 0.6 || t > 2.6 || Math.abs(dz * ax - dx * az) > q.half * 0.7) continue;
      if (f) { const x = f.x - b.x, z = f.z - b.z, l = Math.hypot(x, z) || 1; if (t < 1.9 && f.mood === 'hooked' && !s.tug.gold && (x * ax + z * az) / l < -0.35 && this.live - this.coached > COOL) this.say('tow', 0, 0.5); } else if (s.rope.tail === 'none' && s.cast.phase === 'idle' && !q.big && this.casts > 0 && this.live - this.freed > 4) this.say('ride', 0, 0.5); return; }
  }
  /** 头一条鱼，或者同一种毛病犯过两回以上还没学会，这会儿又正犯着：线轮上头示范拇指怎么动。头一条到手前回回都示范，往后一辈子各一次 */
  private show(k: 'up' | 'down' | 'out', now = false) { if (this.thumb || (!now && !this.green && (this.m.s[k === 'up' ? 'thumbUp' : 'thumbDown'] || (this.m.s[k === 'up' ? 'tight' : 'loose'] ?? 0) < 2))) return; this.thumb = k; this.thumbT = 0; }
  /** 为这个丢了鱼：那句话再给他一回，别说完了就再也不提醒 */
  private again(...ids: Id[]) { for (const id of ids) if ((this.m.w[id] ?? 0) > 0) this.m.w[id]!--; this.save(); }
  /** 事情已经过去：排着的不说了，正说着的马上收掉 */
  private drop(...id: Id[]) { this.wait = this.wait.filter((q) => !id.includes(q.id)); const n = this.now; if (n?.id && id.includes(n.id) && !n.cut) { if (n.t < 0.9 && ONCE.has(n.id)) this.again(n.id); n.life = Math.min(n.life, Math.max(n.t, 0.25) + 0.16); n.cut = true; } }
  /** 每帧都问一声的：真排着、真说着才去收 */
  private fold(ids: readonly Id[]) { const n = this.now; let q = !!n?.id && !n.cut && ids.includes(n.id); for (let i = 0; i < this.wait.length && !q; i++) q = ids.includes(this.wait[i]!.id); if (q) this.drop(...ids); }
  /** 鱼没了：关于它的话一句都不留 */
  private over() { this.freed = this.live; this.laxT = this.hotT = this.dryT = 0; this.drop(...FIGHT); this.wait.length = 0; }
  /** 连着冲散两回鱼群，才说该怎么兜 */
  private scatter() { if (this.slip('rush') > 1) this.say('herd', 0.3, 2.5); }

  frame(s: SeaState, rdt: number, on: boolean, i: SeaInput) {
    const n = this.now; if (n) { if ((n.t += rdt) > n.life) { this.now = null; this.quiet = n.cut ? 0.4 : 0; } /* 过时收掉的，要紧话马上接得上 */ } else this.quiet += rdt; if (!on) return;
    this.live += rdt; this.green = s.tally.mahi + s.tally.mako < 1; if (s.boat.gas > 0.3) this.drove += rdt; this.fast = Math.max(s.boat.speed, this.fast * Math.exp(-1.2 * rdt)); this.hand(s, rdt); this.craft(s, rdt, i); if ((this.tick0 += rdt) > 0.2) { this.look(s, this.tick0, i); this.wave(s); this.tick0 = 0; }
    if (s.held && s.held.t < 2) return; // 鱼刚到手，正举着给他看：谁都别插嘴
    // 挑最要紧的那句；要紧的能打断闲话，同样要紧的排队。钩着鱼时闲话先压着，等得起的留到打完再说
    let best = -1; for (let i = this.wait.length - 1; i >= 0; i--) { const q = this.wait[i]!, idle = !!s.hooked && !BUSY.has(q.id); if ((q.t -= rdt) > 0) continue; if (idle ? q.keep < 5 : (q.keep -= rdt) < 0) { this.wait.splice(i, 1); if (best > i) best--; continue; } if (!idle && (best < 0 || this.rank(q.id) >= this.rank(this.wait[best]!.id))) best = i; }
    if (best < 0) return; const id = this.wait[best]!.id, w: Word = W[id], p = this.rank(id), c = this.now; if (c ? !(p > c.p && (c.t > 1.1 || p > 3)) : this.quiet < (p > 3 ? 0 : p === 3 ? 0.4 : this.lesson(id) ? 0.2 : p === 2 ? 3 : 6)) return;
    this.wait.splice(best, 1); this.m.w[id] = (this.m.w[id] ?? 0) + 1; this.last[id] = this.live; this.save(); if (COACH.includes(id) || id === 'tow') this.coached = this.live; this.speak(id, this.text(id), p, w.skiff); if (id === 'pull' && this.input.kind === 'touch' && !this.m.s.thumbOut) this.show('out', true); // 说完伸只拇指做给他看，只一回
  }
  /** 每秒看五回四周 */
  private look(s: SeaState, dt: number, i: SeaInput) {
    const b = s.boat, r = s.rope, c = s.cast, near = (x: number, z: number) => Math.hypot(x - b.x, z - b.z), K = 0.35, calm = !s.hooked && r.tail !== 'skiff'; if (this.live > (this.green ? 1 : 4) && this.drove < 0.4 && c.phase === 'idle' && r.tail === 'none') this.say('go', 0, K); if (this.drove > 0.5 && this.now?.id === 'go' && this.now.t > 1.2) this.drop('go'); if (c.phase !== 'charge') this.drop('let', 'let2'); /* 拇指滑出去不甩了 */ this.surge(s);
    // 最近的影子在哪、落点跟前有没有影子
    let shade = 1e9, spot = 1e9; for (const f of s.fish) { if (f.big || f.show < 0.4) continue; if (f.mood === 'keen' && f.kind === 'mako' && s.hooked?.kind === 'mahi' && this.see(f.x, f.z)) this.say('thief', 0, K); if (f.mood !== 'roam') continue; if (this.see(f.x, f.z)) shade = Math.min(shade, near(f.x, f.z)); if (c.phase === 'charge') spot = Math.min(spot, Math.hypot(f.x - c.x, f.z - c.z)); }
    this.lag(s, dt, shade, i); if (c.phase === 'charge') { this.idle = 0; if (c.k > 0.98) this.full += dt; if (this.casts < 6) { if (spot < 4.5 && c.k > 0.15) this.say('let', 0, K); else if (this.full > 0.7) this.say('let2', 0, K); } return; }
    if (calm && r.tail === 'none') { // 空着手：看见影子先说那是鱼，再说怎么甩
      const n = this.green, one = this.casts < 1, seek = this.last.seek; this.idle += dt; if (shade < 55 && (this.drove > (n ? 0.3 : 0.8) || this.live > (n ? 4 : 6))) { if (one) this.say('seek', 0, K); if (this.live - (seek ?? (one ? 1e9 : 0)) > (n ? 2.1 : 2.4) && this.idle > (one ? 0.5 : n ? 4 : 15)) this.say('cast', 0, K); } else if (n && one && this.live > 9) this.say('cast', 0, K); // 头一竿：船一动就认影子，认完马上甩。还没钓着过的，手一闲就再提一句
    } else this.idle = 0;
    if (r.tail === 'bait' && c.phase === 'idle') { // 等了好一阵没动静：一竿还不说，连着两竿都这样才点破
      const d0 = this.dull; if (!s.float.sunk && !s.fish.some((f) => f.mood === 'keen' || f.mood === 'strike')) this.dull += dt; if (d0 < 6 && this.dull >= 6 && this.slip('dull') >= 2) this.either(0, 3, ...((this.m.s.scare ?? 0) > 0 ? (['shy', 'hop', 'near'] as const) : (['hop', 'shy', 'near'] as const)));
    }
    if (this.drove < 1.2) return;
    // 沙丁：先看见它们怕船；贴着穿过去却没捞着，就是冲急了
    for (const q of s.schools) { if (q.spread <= 0) continue; const d = near(q.cx, q.cz); if (calm && this.casts > 0 && d < 23) this.say('shoal', 0, K); if (d < 4.5 && b.speed > 7 && this.through < 0) { this.through = q.id; this.scooped = false; } else if (this.through === q.id && d > 13) { this.through = -1; if (!this.scooped && calm) this.scatter(); } }
    const k = s.skiff; if (k.mood === 'stuck') { const d = near(k.x, k.z), p = uv(b.x, b.z), inner = Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r - 3; this.inT = inner ? this.inT + dt : 0; if (inner && calm && this.inT > 22 && this.say('out', 0, K)) this.inT = 0; if (inner && r.tail !== 'skiff') return; if (r.tail === 'skiff') { this.tugT += dt; if (this.tugT > 9 && k.loose < 0.4) { if (this.say('tug', 0, K)) this.tugT = -6; } } else if (calm && d < 17) this.say('skiff', 0, K); else if (calm && d < 40) this.say('help', 0, K); }
    if (calm && clamp(Math.hypot(b.x - O.x, b.z - O.z) - EDGE, 0, 9) > 1) this.say('edge', 0, K);
  }
  /** 大浪还有三四秒推到船这儿：来得及掉头顺着它。钩着鱼时不喊这句，借不借得上劲看 wave */
  private surge(s: SeaState) { if (s.hooked) return; const b = uv(s.boat.x, s.boat.z); for (const q of s.swells) { if (!q.big || q.h < 0.5) continue; const w = uv(q.x, q.z), d = b.v - w.v; if (d > 5 && d < q.speed * 5 && b.v < q.v1 - 16 && Math.abs(b.u - w.u) < q.half - 4) this.say('bigwave', 0, 1); } }
}
