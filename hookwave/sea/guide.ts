// 船长的话：他看见什么就说什么，不下命令。每句一辈子只说一两回（记在本机），一次只冒一句，隔一阵才有下一句。
// 栽了几回还没学会，才换一句说得更直的。事情一过去，说到一半的也收掉。规则不知道有它。
import { clamp, damp } from '../src/core/math';
import type { SeaEvent, SeaState, Temper } from './api';
import type { Input } from './input';
import { BAY, EDGE, O, uv } from './map';

interface Word { t: string; /** 一辈子说几回 */ n: number; /** 1 闲话，2 正用得上，3 眼下就要用、能打断别的，4 一眨眼就过去，立刻说 */ p: 1 | 2 | 3 | 4; /** 搁浅小船上的人说的 */ skiff?: boolean }
const W = {
  // 开船与活饵
  go: { t: '', n: 99, p: 2 }, bait: { t: '船停下来等，鱼自己会来', n: 2, p: 2 }, bait2: { t: '有的爱静静泡着的饵\n有的爱追着跑的', n: 1, p: 2 }, circle: { t: '嘘，它绕着饵转呢', n: 2, p: 2 }, reel: { t: '收线那一下，饵会蹦', n: 2, p: 1 }, mark: { t: '圆标那头有东西，去瞧瞧', n: 2, p: 1 }, nobait: { t: '活饵用光了，先挂假的\n捞点沙丁，来得更快', n: 2, p: 2 },
  // 沙丁
  shoal: { t: '沙丁怕船，会挤到一块儿', n: 1, p: 2 }, rush: { t: '冲太急，全散了\n绕着它们转转看', n: 2, p: 2 }, ball: { t: '挤成一团，没处躲了', n: 2, p: 2 }, herd: { t: '慢慢兜圈，挤紧了再冲', n: 2, p: 2 }, rain: { t: '哈哈，下鱼雨了！', n: 1, p: 1 }, frenzy: { t: '血腥味把大家伙全招来了！', n: 2, p: 3 },
  // 鲯鳅
  mahi: { t: '鲯鳅爱扑跳出水面的东西', n: 2, p: 2 }, mahi2: { t: '点一下收线，饵会蹦\n鲯鳅最爱这个', n: 3, p: 3 }, leap: { t: '它落哪儿，船就去哪儿', n: 2, p: 3 }, leap2: { t: '水上那个圈，就是它落的地方', n: 3, p: 3 }, skip: { t: '它贴着水连蹦三下', n: 2, p: 3 }, skip2: { t: '并排跟着它跑，线就稳了', n: 3, p: 3 }, hook: { t: '它落水那下线松着\n钩子豁开了！', n: 3, p: 3 }, midair: { t: '趁它在天上接住，就跑不掉', n: 2, p: 2 },
  tired: { t: '累翻了，这下好收', n: 1, p: 2 }, thief: { t: '有鲨鱼盯上它了……', n: 2, p: 3 }, steal: { t: '小的换大的，值！', n: 1, p: 2 }, big: { t: '那条金的，大得吓人', n: 1, p: 2 }, mahi1: { t: '好鱼！晚饭有了', n: 1, p: 1 },
  // 鲨鱼
  mako: { t: '来回甩着饵，鲨鱼忍不住', n: 2, p: 2 }, mako2: { t: '来回急转弯，饵就甩开了', n: 2, p: 2 }, run: { t: '好家伙，拖着船跑！', n: 1, p: 2 }, burst: { t: '它先窜开，好回头冲你', n: 1, p: 2 }, turn: { t: '它要撞过来了！', n: 2, p: 3 }, ram: { t: '它冲起来拐不了弯', n: 1, p: 3 }, ram2: { t: '它一冲过来，就往旁边打满', n: 2, p: 3 }, ram3: { t: '等它到跟前，就来不及拐了', n: 2, p: 3 },
  // 线的松紧：他只说看见的。撑过一小会儿没反应才开口
  tight: { t: '线绷红了，松一松！', n: 4, p: 4 }, loose: { t: '线太松了，钩子要掉！', n: 4, p: 4 }, rest: { t: '它喘上了，正好收线！', n: 4, p: 3 }, mad: { t: '越拽它越疯\n松一松，它才消气', n: 2, p: 3 }, chase: { t: '跟着它开，线就没那么紧', n: 2, p: 3 }, side: { t: '往旁边带，它就跟着拐', n: 2, p: 2 }, reel1: { t: '这就叫遛鱼！', n: 1, p: 2 }, lurk: { t: '趁它歇在底下\n按住，硬拽上来！', n: 3, p: 3 },
  pass: { t: '它冲过头，刹不住了', n: 1, p: 3 }, pass2: { t: '冲过头了，按住拽！', n: 4, p: 3 }, belly: { t: '翻肚皮了，趁现在收线', n: 2, p: 3 }, recover: { t: '又缓过来了，劲小多了', n: 1, p: 2 }, shake: { t: '它在甩钩子，快收紧！', n: 3, p: 4 }, crash: { t: '自己撞晕了！', n: 1, p: 3 }, mako1: { t: '这一条，够吹一年', n: 1, p: 1 },
  // 鲨鱼各有各的脾气：头一回碰上点破它，栽过两回才说怎么办
  double: { t: '这条会杀回马枪，躲一下还有一下', n: 2, p: 3 }, double2: { t: '它连着来三下\n一擦过去就收线', n: 3, p: 3 }, feint: { t: '它虚晃一枪，绕到旁边去了', n: 2, p: 3 }, feint2: { t: '头一下是假的\n等它拐过来再让', n: 3, p: 3 }, sink: { t: '它钻到船底下去了', n: 2, p: 3 }, rise: { t: '别停在那个圈里！', n: 3, p: 4 }, dive2: { t: '圈一冒出来就拐，它准顶个空', n: 2, p: 3 }, breach: { t: '顶空了，自己翻过来了！', n: 1, p: 3 },
  // 绳子
  wrap: { t: '线绕上去了，能借力', n: 2, p: 2 }, snap: { t: '线绷得太久，断了', n: 2, p: 3 }, snap2: { t: '看那根线：红到头就断', n: 3, p: 3 }, slip: { t: '线松太久，钩子掉了', n: 2, p: 3 }, slip2: { t: '它朝你来的时候\n线松得最快，赶紧收', n: 3, p: 3 },
  // 搁浅的小船
  help: { t: '喂——拉我一把！', n: 2, p: 2, skiff: true }, skiff: { t: '把绳子给他，往外拽', n: 1, p: 2 }, grab: { t: '抓牢了，往外拽！', n: 1, p: 3, skiff: true }, jolt: { t: '动了！猛一下最管用', n: 1, p: 2 }, tug: { t: '往后退退，再猛冲出去', n: 2, p: 2 }, letgo: { t: '哎，别走啊——', n: 3, p: 3, skiff: true }, letgo2: { t: '往右边外头拽，他才出得来', n: 2, p: 2 }, thanks: { t: '谢啦！送你五条活饵', n: 1, p: 3, skiff: true }, moor: { t: '水道通了，里头有大的', n: 1, p: 2 },
  // 浪与浅礁
  jump: { t: '这浪能把船扔起来', n: 1, p: 2 }, sky: { t: '船在天上拽它，更狠', n: 1, p: 2 }, bigwave: { t: '大浪从下边来了，迎着它冲！', n: 2, p: 4 }, bigwave2: { t: '大浪从下边来了\n按住收线迎上去！', n: 2, p: 4 }, more: { t: '再多捞点\n大家伙闻着味就来', n: 2, p: 2 }, ground: { t: '水太浅，船过不去', n: 1, p: 1 }, ground2: { t: '借一道浪，就飞过去了', n: 2, p: 2 }, bay: { t: '进来了！这儿鱼真多', n: 1, p: 2 }, out: { t: '想出去？\n从里头顶开那条小船', n: 2, p: 2 }, bump: { t: '哎哟，我的船！', n: 1, p: 1 }, edge: { t: '外头水太急，过不去', n: 2, p: 1 },
} satisfies Record<string, Word>;
export type Id = keyof typeof W;
/** 跟钩上那条斗着的时候才有意思的话：它一翻、一跑、一上船，就全收掉 */
const FIGHT: Id[] = ['run', 'burst', 'turn', 'ram', 'ram2', 'ram3', 'tight', 'loose', 'rest', 'mad', 'chase', 'side', 'shake', 'lurk', 'pass', 'pass2', 'double', 'double2', 'feint', 'feint2', 'sink', 'rise', 'dive2', 'wrap', 'sky', 'recover', 'leap', 'leap2', 'skip', 'skip2', 'hook', 'thief'];
/** 钩着鱼时只许说这些，别的都是闲话 */
const BUSY = new Set<Id>([...FIGHT, 'belly', 'tired', 'crash', 'breach', 'steal', 'bigwave', 'bigwave2', 'frenzy']);
/** 同一句至少隔这么久；没写的隔 40 秒 */
const GAP: Partial<Record<Id, number>> = { go: 12, turn: 12, rise: 5, sink: 20, hook: 12, tight: 6, loose: 6, rest: 7, mad: 14, chase: 12, side: 25, shake: 6, circle: 25, pass2: 9, lurk: 9, double: 20, double2: 14, feint: 20, skip: 20, mahi2: 14, mako2: 20 };
/** 栽了几回。学会了就清零 */
type Slip = 'ram' | 'pass' | 'snap' | 'slip' | 'tight' | 'loose' | 'thumbUp' | 'thumbDown' | 'rush' | 'leap' | 'ground' | 'mahi' | 'mako' | Temper;
/** 断线、吐钩总得有个交代：教的话说完了，就只叹一声 */
const SIGH = { snap: ['断了……', '又断了！', '唉，线没了'], mako: ['它甩钩跑了', '跑了，下回再来', '行，算你厉害'], mahi: ['钩子掉了，跑了……', '又让它跑了', '唉，就差一点'] };
const KEY = 'sea.said4', ON = !/[?&](manual|new)\b/.test(location.search);
interface Memo { w: Partial<Record<Id, number>>; s: Partial<Record<Slip, number>> }
const load = (): Memo => { try { const o = ON ? (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Memo> | null) : null; return { w: o?.w ?? {}, s: o?.s ?? {} }; } catch { return { w: {}, s: {} }; } };

export class Guide {
  /** 正说着的：说了几秒、一共留几秒（真实时间，慢动作里照样读得完） */ now: { id: Id | ''; text: string; skiff: boolean; p: number; t: number; life: number; /** 说到一半收掉的 */ cut?: boolean } | null = null;
  /** 这一点在不在画面里，界面告诉它 */ see: (x: number, z: number) => boolean = () => true;
  private m = load(); private wait: { id: Id; t: number; keep: number }[] = []; private quiet = 9; private tick0 = 0; private live = 0; private drove = 0; private reeled = false; private lost = 0; private sigh = 0;
  /** 每句上回是什么时候说的：同一句隔得远一点 */ private last: Partial<Record<Id, number>> = {};
  /** 船从鱼群里穿过去：进没进、捞着没有 */ private through = -1; private scooped = false; private eager = { mahi: 0, mako: 0 }; /** 在内湾里头待了多久 */ private inT = 0; private tugT = 0; private fast = 0;
  /** 最近几秒里按着收线的时候占几成；它起冲时离船多近；上回擦身是什么时候 */ private hold = 0; private passAt = -9; /** 红着还按、松着不收、它喘着却闲着、一直没横着带过它，各多久了 */ private hotT = 0; private laxT = 0; private idleT = 0; private sideT = 0; private hots = 0; private endT = 0;
  /** 线轮上方那只拇指：同一种毛病连着两回没反应，才示范一次，一辈子各一次 */ thumb: '' | 'up' | 'down' = ''; private thumbT = 0;
  constructor(private input: Input) {}
  reset() { this.m = { w: {}, s: {} }; this.save(); this.now = null; this.wait.length = 0; this.quiet = 9; this.live = this.drove = this.lost = this.tugT = this.hold = 0; this.reeled = false; this.hotT = this.laxT = this.idleT = this.sideT = this.hots = this.thumbT = 0; this.thumb = ''; this.through = -1; this.passAt = -9; this.eager = { mahi: 0, mako: 0 }; this.last = {}; }
  /** 站着不动好一会儿了：摇杆底座自己示范一下 */
  get lazy() { return this.live > 3 && this.drove < 0.4; }
  private save() { if (ON) try { localStorage.setItem(KEY, JSON.stringify(this.m)); } catch { /* 存不了就只管这一回 */ } }
  private slip(k: Slip) { const n = (this.m.s[k] ?? 0) + 1; this.m.s[k] = n; this.save(); return n; }
  private learnt(...k: Slip[]) { for (const q of k) if (this.m.s[q]) { this.m.s[q] = 0; this.save(); } }
  private left(id: Id) { return W[id].n - (this.m.w[id] ?? 0) > 0; }
  /** 想说一句：late 秒后说；轮不上就再等 keep 秒，过了时候就不说了 */
  private say(id: Id, late = 0, keep = 1.6) { if (!this.left(id) || this.live - (this.last[id] ?? -99) < (GAP[id] ?? 40) || this.wait.some((q) => q.id === id) || this.now?.id === id) return false; this.wait.push({ id, t: late, keep }); return true; }
  /** 先想说前头的，说完了、刚说过，才轮到后头的 */
  private either(late: number, keep: number, ...ids: Id[]) { for (const id of ids) if (this.say(id, late, keep)) return true; return false; }
  private speak(id: Id | '', text: string, p: number, skiff = false) { this.now = { id, text, skiff, p, t: 0, life: 1.3 + 0.17 * text.length }; this.quiet = 0; }
  private text(id: Id): string { if (id !== 'go') return W[id].t; const k = this.input.kind; return k === 'touch' ? '左边推一推，船就走' : k === 'pad' ? '推左摇杆，船就走' : '按 WASD，船就走'; }

  event(e: SeaEvent, s: SeaState) {
    const f = s.hooked;
    switch (e.k) {
      case 'scoop': this.scooped = true; this.drop('ball', 'shoal', 'herd', 'rush'); break;
      case 'haul': if (e.n >= 15) { this.learnt('rush'); if (e.n >= 25) this.say('rain'); } else if (e.n >= 8) this.say('more', 0.4, 3); else if (e.n <= 3 && this.fast > 8) this.scatter(); break;
      case 'frenzy': this.drop('rain'); this.say('frenzy', 0.5, 5); break;
      case 'nobait': this.say('nobait', 1.2, 4); break;
      case 'bite': case 'steal': { this.eager[e.kind as 'mahi'] = 0; this.learnt(e.kind as 'mahi'); this.drop('mahi', 'mahi2', 'mako', 'mako2'); this.drop(...FIGHT); const n = this.now; if (n?.id && !n.skiff && !BUSY.has(n.id)) this.drop(n.id); if (e.k === 'steal') this.say('steal', 0.7); else if (e.kind === 'mako') this.say('run', 0.9, 2); break; }
      case 'whiff': this.drop('thief'); if (e.kind === 'mahi') this.eager.mahi += 4; break;
      case 'leap': if (f?.temper !== 'skip') this.say(this.slip('leap') >= 4 ? 'leap2' : 'leap', 0.1, 0.5); else if (f.hops === 2) this.either(0.05, 0.8, ...(this.slip('skip') >= 3 ? (['skip2', 'skip'] as const) : (['skip'] as const))); break;
      case 'loosen': if (e.v > 0.25 && e.v < 1) this.say('hook', 0.05, 1); break;
      case 'burst': this.say('burst', 0.1, 1); break;
      case 'turn': this.say('turn', 0, 0.6); break;
      case 'feint': this.drop('turn', 'burst'); this.say('feint', 0, 0.8); break;
      case 'sink': this.drop('turn', 'burst', 'run'); this.say('sink', 0.1, 1.2); break;
      case 'rise': this.drop('sink'); this.say('rise', 0, 0.4); break;
      case 'ram': { // 按着收线把它憋在船边，躲都没处躲；不然就看它是什么脾气
        const n = this.slip('ram'), t = f?.temper; this.drop('turn', 'burst', 'double', 'feint', 'sink', 'rise', 'pass', 'pass2'); const own = t === 'double' || t === 'feint' || t === 'dive' ? this.slip(t) : 0; if (own >= 2 && this.say(t === 'double' ? 'double2' : t === 'feint' ? 'feint2' : 'dive2', 1, 2.5)) break; if (t !== 'dive') this.either(1, 2.5, ...(n < 2 ? (['ram', 'ram2'] as const) : n < 5 ? (['ram2', 'ram3'] as const) : (['ram3', 'ram2'] as const))); break; }
      case 'pass': this.passAt = this.live; this.drop('turn', 'burst'); if (f?.temper === 'double' && f.deed === 'burst') { this.say('double', 0, 1); break; } if (e.near < 6) this.say(this.slip('pass') < 3 ? 'pass' : 'pass2', 0.1, 0.4); break;
      case 'flip': if (f?.id === e.id) this.drop(...FIGHT); if (e.how === 'crash') this.say('crash', 0.2); else if (e.how === 'breach') { this.learnt('dive'); this.say('breach', 0.1, 1); } else if (e.how !== 'wave') this.learnt('pass', 'ram'); break;
      case 'belly': if (f?.id === e.id) { this.drop('breach', 'crash'); this.drop(...FIGHT); this.say(e.kind === 'mako' ? 'belly' : 'tired', 0.1, 1.5); } break;
      case 'recover': this.drop('belly', 'tired'); if (f?.id === e.id) this.say('recover', 0.3); break;
      case 'catch': this.learnt('leap', e.temper); this.drop(...FIGHT); this.drop('belly', 'tired', 'breach', 'crash', 'hook'); this.say(e.kind === 'mako' ? 'mako1' : 'mahi1', 1.6, 2.5); break;
      case 'shake': this.say('shake', 0, 0.4); break;
      case 'snap': { this.slip('tight'); this.again('tight', 'mad'); const n = this.slip('snap'); this.over(); if (n < 3 && this.left('snap')) this.say('snap', 0.3, 2); else if (this.left('snap2')) this.say('snap2', 0.3, 2); else this.speak('', SIGH.snap[this.sigh++ % 3]!, 3); break; }
      case 'spent': this.drop('mad', 'chase', 'side'); break;
      case 'surge': this.drop('rest', 'lurk', 'pass2'); break;
      case 'trick': if (e.id === 'reel') this.say('reel1', 0.6, 2); break;
      case 'spit': { const loose = this.laxT > 1.5; if (loose) { this.slip('loose'); this.again('loose', 'shake'); } this.over(); const l = SIGH[e.kind as 'mahi']; if (!(loose && this.say(this.slip('slip') > 1 && this.left('slip2') ? 'slip2' : 'slip', 0.3, 2))) this.speak('', l[this.sigh++ % 3]!, 3); if (e.kind === 'mahi') this.say('midair', 2, 5); break; }
      case 'wrap': if (s.rope.tail === 'fish' || this.live > 40) this.say('wrap', 0.2); break;
      case 'unwrap': this.drop('wrap'); break;
      case 'jump': if (f) { if (f.kind === 'mako' && f.mood === 'hooked') this.say('sky', 0.1, 0.8); } else this.say('jump', 0.15); this.drop('bigwave'); break;
      case 'ground': { const p = uv(e.x, e.z); if (!f && p.u > -102 && p.u < -46 && p.v < 26 && p.v > 4) this.say(this.slip('ground') < 3 ? 'ground' : 'ground2', 0.3); break; }
      case 'overreef': this.learnt('ground'); this.drop('ground', 'ground2'); { const p = uv(s.boat.x, s.boat.z); if (Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r + 4) this.say('bay', 1, 3); } break;
      case 'bump': if (!f && e.v > 0.5 && Math.hypot(e.x - s.boat.x, e.z - s.boat.z) < 2) this.say('bump', 0.2); break;
      case 'grab': this.drop('help', 'skiff', 'letgo'); this.say('grab', 0.1, 3); this.tugT = 0; break;
      case 'letgo': this.drop('grab', 'tug', 'jolt', 'skiff'); this.say('letgo', 0, 3); this.say('letgo2', 1.5, 6); break;
      case 'jolt': if (e.v > 0.25) this.say('jolt', 0.3, 2); break;
      case 'freed': this.drop('tug', 'jolt', 'grab', 'letgo', 'letgo2'); break;
      case 'thanks': this.say('thanks', 0.3, 5); break;
      case 'moor': this.say('moor', 0.3, 6); break;
    }
  }
  /** 线太紧、太松，撑过一小会儿还没反应才开口；它喘着却闲着手，提一句。做对了就不啰嗦 */
  private hand(s: SeaState, rdt: number) {
    const f = s.hooked, g = s.tug, on = s.rope.reeling, K = 0.4; if (this.thumb) { this.thumbT += rdt; if (this.thumbT > 1) { const id: Slip = this.thumb === 'up' ? 'thumbUp' : 'thumbDown'; if (!this.m.s[id]) this.slip(id); } /* 看见满一秒才算教过 */ if (!f || this.thumbT > 3.4 || (this.thumb === 'up' ? !on : on)) this.thumb = ''; }
    if (!f || (f.mood !== 'hooked' && f.mood !== 'leap')) { this.hotT = this.laxT = this.idleT = this.sideT = 0; return; }
    if (g.red && on) { this.hotT += rdt; if (this.hotT > 0.55) { if (this.hots++ % 3 === 1 && s.boat.gas < 0.2) this.say('chase', 0, K); else if (this.hots > 3 && f.surge) this.say('mad', 0, K); this.say('tight', 0, K); this.hotT = -1.2; this.slip('tight'); } if (this.hotT > 0.3 || this.hotT < 0) this.show('up'); } else if (!g.red) { if (this.hotT > 0) this.learnt('tight'); this.hotT = 0; this.drop('tight'); }
    if (g.lax && !on) { this.laxT += rdt; if (this.laxT > 0.8) this.say('loose', 0, K); if (this.laxT > 0.6) this.show('down'); if (this.laxT > 1.6 && this.laxT - rdt <= 1.6) this.slip('loose'); } else if (!g.lax) { if (this.laxT > 0 && this.laxT < 1.4) this.learnt('loose'); this.laxT = 0; this.drop('loose', 'shake'); }
    const rest = f.mood === 'hooked' && !f.surge && (f.deed === 'flee' || f.deed === 'dart'); this.idleT = rest && !on ? this.idleT + rdt : 0; if (this.idleT > 0.6) this.say('rest', 0, K); if (f.deed === 'lurk' && !on && f.t > 0.7) this.say('lurk', 0, K);
    this.endT = !on && s.rope.len > 29 && g.heat > 0.7 ? this.endT + rdt : 0; if (this.endT > 0.3) this.say('chase', 0, K); // 线放到头了还绷着：该开船追
    this.sideT = f.surge && f.deed === 'flee' && s.boat.gas < 0.2 ? this.sideT + rdt : this.sideT * Math.exp(-rdt); if (this.sideT > 1.6 && !g.red) this.say('side', 0, K);
  }
  /** 同一种毛病犯过两回以上还没学会，这会儿又正犯着：线轮上头示范一次拇指怎么动，一辈子各一次 */
  private show(k: 'up' | 'down') { if (this.thumb || this.m.s[k === 'up' ? 'thumbUp' : 'thumbDown'] || (this.m.s[k === 'up' ? 'tight' : 'loose'] ?? 0) < 2) return; this.thumb = k; this.thumbT = 0; }
  /** 为这个丢了鱼：那句话再给他一回，别说完了就再也不提醒 */
  private again(...ids: Id[]) { for (const id of ids) if ((this.m.w[id] ?? 0) > 0) this.m.w[id]!--; this.save(); }
  /** 事情已经过去：排着的不说了，正说着的马上收掉 */
  private drop(...id: Id[]) { this.wait = this.wait.filter((q) => !id.includes(q.id)); const n = this.now; if (n?.id && id.includes(n.id) && !n.cut) { n.life = Math.min(n.life, Math.max(n.t, 0.25) + 0.16); n.cut = true; } }
  /** 鱼没了：关于它的话一句都不留 */
  private over() { this.laxT = this.hotT = 0; this.drop(...FIGHT, 'belly', 'tired', 'crash', 'breach'); this.wait.length = 0; }
  /** 冲散了鱼群：头两回说看到的，还这样就直说 */
  private scatter() { const n = this.slip('rush'); if (!this.say(n > 2 && !this.left('rush') ? 'herd' : 'rush', 0.3, 2.5)) this.say('herd', 0.3, 2.5); }

  frame(s: SeaState, rdt: number, on: boolean) {
    const n = this.now; if (n) { if ((n.t += rdt) > n.life) { this.now = null; this.quiet = n.cut ? 0.4 : 0; } /* 过时收掉的，要紧话马上接得上 */ } else this.quiet += rdt; if (!on) return;
    this.live += rdt; if (s.boat.gas > 0.3) this.drove += rdt; if (s.rope.reeling && s.rope.tail !== 'none') this.reeled = true; this.hold = damp(this.hold, s.rope.reeling ? 1 : 0, 0.7, rdt); this.fast = Math.max(s.boat.speed, this.fast * Math.exp(-1.2 * rdt)); this.hand(s, rdt); if ((this.tick0 += rdt) > 0.2) { this.look(s, this.tick0); this.tick0 = 0; }
    // 挑最要紧的那句；要紧的能打断闲话，同样要紧的排队。钩着鱼时闲话先压着，等得起的留到打完再说
    let best = -1; for (let i = this.wait.length - 1; i >= 0; i--) { const q = this.wait[i]!, idle = !!s.hooked && !BUSY.has(q.id); if ((q.t -= rdt) > 0) continue; if (idle ? q.keep < 5 : (q.keep -= rdt) < 0) { this.wait.splice(i, 1); if (best > i) best--; continue; } if (!idle && (best < 0 || W[q.id].p >= W[this.wait[best]!.id].p)) best = i; }
    if (best < 0) return; const id = this.wait[best]!.id, w: Word = W[id], c = this.now; if (c ? !(w.p > c.p && (c.t > 1.1 || w.p > 3)) : this.quiet < (w.p > 3 ? 0 : w.p === 3 ? 0.4 : w.p === 2 ? 3 : 6)) return;
    this.wait.splice(best, 1); this.m.w[id] = (this.m.w[id] ?? 0) + 1; this.last[id] = this.live; this.save(); this.speak(id, this.text(id), w.p, w.skiff);
  }
  /** 每秒看五回四周 */
  private look(s: SeaState, dt: number) {
    const b = s.boat, r = s.rope, near = (x: number, z: number) => Math.hypot(x - b.x, z - b.z), K = 0.35; const calm = !s.hooked && r.tail !== 'skiff'; let busy = !calm; // 手上正忙着就不说别的
    if (this.live > 4 && this.drove < 0.4) this.say('go', 0, K); this.surge(s); if (this.drove < 1.2) return; if (r.tail === 'bait' && calm) { this.say('bait', 0, K); if (this.live > 40 && s.tally.mahi + s.tally.mako > 0) this.say('bait2', 0, K); } if (this.live > 22 && !this.reeled && r.tail === 'bait') this.say('reel', 0, K);
    // 沙丁：先看见它们怕船；贴着穿过去却没捞着，就是冲急了
    let shoal = 1e9; for (const c of s.schools) { if (c.spread <= 0) continue; const d = near(c.cx, c.cz); shoal = Math.min(shoal, d); if (calm && d < 23) { this.say('shoal', 0, K); if (c.ball > 0.72 && d > 7) this.say('ball', 0, K); } if (d < 4.5 && b.speed > 7 && this.through < 0) { this.through = c.id; this.scooped = false; } else if (this.through === c.id && d > 13) { this.through = -1; if (!this.scooped && !busy) this.scatter(); } }
    // 有大鱼跟在饵后头，却总不下嘴：看得见它的时候，叫着名字说它认什么。鲯鳅贴到饵边上了，马上说
    const here0 = (f: { x: number; z: number }) => Math.hypot(f.x - s.bait.x, f.z - s.bait.z) < 9;
    for (const f of s.fish) {
      if (f.mood === 'gone') continue; const k = f.kind as 'mahi' | 'mako', d = near(f.x, f.z), here = d < 25 || this.see(f.x, f.z); if (calm && f.big && d < 26 && f.mood === 'roam') this.say('big', 0, K);
      if (f.mood === 'keen' && r.tail === 'bait') { busy = true; if (b.speed < 1.5 && here0(f)) this.say('circle', 0, K); const e = (this.eager[k] += dt); if (e > 0.6 && here && f.appetite < 0.7 && s.tally[k] < 3) { if (k === 'mako') this.either(0, 3, ...(e > 5 ? (['mako2', 'mako'] as const) : (['mako'] as const))); else this.either(0, 3, ...(e > 5 || Math.hypot(f.x - s.bait.x, f.z - s.bait.z) < 9 ? (['mahi2', 'mahi'] as const) : (['mahi'] as const))); } }
      if (k === 'mako' && f.mood === 'keen' && here && s.hooked?.kind === 'mahi') this.say('thief', 0, K);
    }
    if (busy || shoal < 34) this.lost = 0; else if ((this.lost += dt) > 14) { if (this.say('mark', 0, K)) this.lost = -20; }
    const k = s.skiff; if (k.mood === 'stuck') { const d = near(k.x, k.z), p = uv(b.x, b.z), inner = Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r - 3; this.inT = inner ? this.inT + dt : 0; if (inner && calm && this.inT > 22 && this.say('out', 0, K)) this.inT = 0; if (inner && r.tail !== 'skiff') return; if (r.tail === 'skiff') { this.tugT += dt; if (this.tugT > 9 && k.loose < 0.4) { if (this.say('tug', 0, K)) this.tugT = -6; } } else if (calm && d < 17) this.say('skiff', 0, K); else if (calm && d < 40) this.say('help', 0, K); }
    if (calm && clamp(Math.hypot(b.x - O.x, b.z - O.z) - EDGE, 0, 9) > 1) this.say('edge', 0, K);
  }
  /** 大浪还有三四秒推到船这儿：来得及掉头迎上去 */
  private surge(s: SeaState) { const b = uv(s.boat.x, s.boat.z), f = s.hooked; for (const q of s.swells) { if (!q.big || q.h < 0.5) continue; const w = uv(q.x, q.z), d = b.v - w.v; if (d > 5 && d < q.speed * 5 && b.v < q.v1 - 16 && Math.abs(b.u - w.u) < q.half - 4) this.say(f?.kind === 'mako' && f.mood === 'hooked' ? 'bigwave2' : 'bigwave', 0, 1); } }
}
