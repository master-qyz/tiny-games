// 船长的话：他看见什么就说什么，不下命令。每句一辈子只说一两回（记在本机），一次只冒一句，隔一阵才有下一句。
// 栽了几回还没学会，才换一句说得更直的。规则不知道有它。
import { clamp } from '../src/core/math';
import type { SeaEvent, SeaState } from './api';
import type { Input } from './input';
import { BAY, EDGE, O, uv } from './map';

interface Word { t: string; /** 一辈子说几回 */ n: number; /** 1 闲话，2 正用得上，3 眼下就要用、能打断别的 */ p: 1 | 2 | 3; /** 搁浅小船上的人说的 */ skiff?: boolean }
const W = {
  // 开船与活饵
  go: { t: '', n: 2, p: 2 }, bait: { t: '后头拖着条活沙丁', n: 1, p: 2 }, reel: { t: '收线那一下，饵会蹦', n: 2, p: 1 }, mark: { t: '圆标那头有东西，去瞧瞧', n: 2, p: 1 }, nobait: { t: '没饵了，先捞点沙丁', n: 2, p: 2 },
  // 沙丁
  shoal: { t: '它们怕船，会挤到一块儿', n: 1, p: 2 }, rush: { t: '冲太急，全散了\n绕着它们转转看', n: 2, p: 2 }, ball: { t: '挤成一团，没处躲了', n: 2, p: 2 }, herd: { t: '慢慢兜圈，挤紧了再冲', n: 2, p: 2 }, rain: { t: '哈哈，下鱼雨了！', n: 1, p: 1 },
  // 鲯鳅
  mahi: { t: '它爱扑跳出水面的东西', n: 2, p: 2 }, mahi2: { t: '收一下松一下，逗它蹦', n: 2, p: 2 }, leap: { t: '它落哪儿，船就去哪儿', n: 2, p: 3 }, leap2: { t: '看水上的影子，去那儿等', n: 2, p: 3 }, tired: { t: '累翻了，这下好收', n: 1, p: 2 }, thief: { t: '有鲨鱼盯上它了……', n: 2, p: 3 }, steal: { t: '小的换大的，值！', n: 1, p: 2 }, big: { t: '那条金的，大得吓人', n: 1, p: 2 }, mahi1: { t: '好鱼！晚饭有了', n: 1, p: 1 },
  // 鲨鱼
  mako: { t: '饵横着甩，它最受不了', n: 2, p: 2 }, mako2: { t: '来回急转弯，饵就甩开了', n: 2, p: 2 }, run: { t: '好家伙，拖着船跑！', n: 1, p: 2 }, turn: { t: '它要撞过来了！', n: 2, p: 3 }, ram: { t: '它冲起来拐不了弯', n: 1, p: 3 }, ram2: { t: '等它冲过来，急转弯', n: 2, p: 3 }, ram3: { t: '到跟前再拐，它就扑空', n: 2, p: 3 }, pass: { t: '它冲过头，刹不住了', n: 1, p: 3 }, pass2: { t: '刚擦过去，就往边上拽', n: 2, p: 3 }, belly: { t: '翻肚皮了，趁现在收线', n: 2, p: 3 }, recover: { t: '又缓过来了，劲小多了', n: 1, p: 2 }, crash: { t: '自己撞晕了！', n: 1, p: 3 }, mako1: { t: '这一条，够吹一年', n: 1, p: 1 },
  // 绳子
  wrap: { t: '绳子绕上去了，能借力', n: 2, p: 2 }, fray: { t: '绳子吱吱响，要断了', n: 2, p: 3 }, snap: { t: '一直死拽，绳子受不了', n: 2, p: 3 }, snap2: { t: '它使劲的时候，松松手', n: 2, p: 3 },
  // 搁浅的小船
  help: { t: '喂——拉我一把！', n: 2, p: 2, skiff: true }, skiff: { t: '把绳子给他，往外拽', n: 1, p: 2 }, grab: { t: '抓牢了，往外拽！', n: 1, p: 3, skiff: true }, jolt: { t: '动了！猛一下最管用', n: 1, p: 2 }, tug: { t: '往后退退，再猛冲出去', n: 2, p: 2 }, thanks: { t: '谢啦！送你五条活饵', n: 1, p: 3, skiff: true }, moor: { t: '水道通了，里头有大的', n: 1, p: 2 },
  // 浪与浅礁
  jump: { t: '这浪能把船扔起来', n: 1, p: 2 }, sky: { t: '船在天上拽它，更狠', n: 1, p: 2 }, ground: { t: '水太浅，船过不去', n: 1, p: 1 }, ground2: { t: '借一道浪，就飞过去了', n: 2, p: 2 }, bay: { t: '进来了！这儿鱼真多', n: 1, p: 2 }, bump: { t: '哎哟，我的船！', n: 1, p: 1 }, edge: { t: '外头水太急，过不去', n: 2, p: 1 },
} satisfies Record<string, Word>;
type Id = keyof typeof W;
/** 栽了几回。学会了就清零 */
type Slip = 'ram' | 'pass' | 'snap' | 'rush' | 'leap' | 'ground' | 'mahi' | 'mako';
/** 断线、吐钩总得有个交代：教的话说完了，就只叹一声 */
const SIGH = { snap: ['断了……', '又断了！', '唉，绳子没了'], spit: ['它甩钩跑了', '跑了，下回再来', '行，算你厉害'] };
const KEY = 'sea.said', ON = !/[?&](manual|new)\b/.test(location.search);
interface Memo { w: Partial<Record<Id, number>>; s: Partial<Record<Slip, number>> }
const load = (): Memo => { try { const o = ON ? (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Memo> | null) : null; return { w: o?.w ?? {}, s: o?.s ?? {} }; } catch { return { w: {}, s: {} }; } };

export class Guide {
  /** 正说着的：说了几秒、一共留几秒（真实时间，慢动作里照样读得完） */ now: { id: Id | ''; text: string; skiff: boolean; p: number; t: number; life: number } | null = null;
  private m = load(); private wait: { id: Id; t: number; keep: number }[] = []; private quiet = 9; private tick0 = 0; private live = 0; private drove = 0; private reeled = false; private lost = 0; private sigh = 0;
  /** 每句上回是什么时候说的：同一句隔得远一点 */ private last: Partial<Record<Id, number>> = {};
  /** 船从鱼群里穿过去：进没进、捞着没有 */ private through = -1; private scooped = false; private eager = { mahi: 0, mako: 0 }; private flipped = true; private tugT = 0; private fast = 0;
  constructor(private input: Input) {}
  reset() { this.m = { w: {}, s: {} }; this.save(); this.now = null; this.wait.length = 0; this.quiet = 9; this.live = this.drove = this.lost = this.tugT = 0; this.reeled = false; this.through = -1; this.eager = { mahi: 0, mako: 0 }; this.flipped = true; this.last = {}; }
  private save() { if (ON) try { localStorage.setItem(KEY, JSON.stringify(this.m)); } catch { /* 存不了就只管这一回 */ } }
  private slip(k: Slip) { const n = (this.m.s[k] ?? 0) + 1; this.m.s[k] = n; this.save(); return n; }
  private learnt(...k: Slip[]) { for (const q of k) if (this.m.s[q]) { this.m.s[q] = 0; this.save(); } }
  private left(id: Id) { return W[id].n - (this.m.w[id] ?? 0) > 0; }
  /** 想说一句：late 秒后说；轮不上就再等 keep 秒，过了时候就不说了 */
  private say(id: Id, late = 0, keep = 1.6) { if (!this.left(id) || this.live - (this.last[id] ?? -99) < (id === 'turn' ? 12 : 40) || this.wait.some((q) => q.id === id)) return false; this.wait.push({ id, t: late, keep }); return true; }
  private speak(id: Id | '', text: string, p: number, skiff = false) { this.now = { id, text, skiff, p, t: 0, life: 1.3 + 0.17 * text.length }; this.quiet = 0; }
  private text(id: Id): string { if (id !== 'go') return W[id].t; const k = this.input.kind; return k === 'touch' ? '左边推一推，船就走' : k === 'pad' ? '推左摇杆，船就走' : '按 WASD，船就走'; }

  event(e: SeaEvent, s: SeaState) {
    switch (e.k) {
      case 'scoop': this.scooped = true; break;
      case 'haul': if (e.n >= 15) { this.learnt('rush'); if (e.n >= 25) this.say('rain'); } else if (e.n <= 3 && this.fast > 8) this.scatter(); break;
      case 'nobait': this.say('nobait', 1.2, 4); break;
      case 'bite': case 'steal': this.eager[e.kind as 'mahi'] = 0; this.learnt(e.kind as 'mahi'); this.flipped = false; if (e.k === 'steal') this.say('steal', 0.7); else if (e.kind === 'mako') this.say('run', 0.9, 2); break;
      case 'whiff': this.drop('thief'); if (e.kind === 'mahi') this.eager.mahi += 4; break;
      case 'leap': if (this.slip('leap') >= 5) this.say('leap2', 0.1, 0.5); else this.say('leap', 0.1, 0.5); break;
      case 'turn': this.say('turn', 0, 0.6); break;
      case 'ram': { const n = this.slip('ram'); if (n >= 2) this.say(this.left('ram') ? 'ram' : n > 5 ? 'ram3' : 'ram2', 1.1, 2.5); break; }
      case 'pass': if (e.near < 6) { const n = this.slip('pass'); this.say(n < 3 ? 'pass' : 'pass2', 0.1, 0.4); } break;
      case 'flip': this.flipped = true; this.drop('turn', 'ram', 'pass', 'pass2', 'ram2', 'ram3', 'fray'); if (e.how === 'crash') this.say('crash', 0.2); else if (e.how !== 'wave') this.learnt('pass', 'ram'); break;
      case 'belly': if (s.hooked?.id === e.id) this.say(e.kind === 'mako' ? 'belly' : 'tired', 0.5, 1.5); break;
      case 'recover': this.say('recover', 0.3); break;
      case 'catch': this.learnt('leap'); this.drop('leap', 'leap2', 'belly', 'tired', 'thief', 'fray', 'wrap'); this.say(e.kind === 'mako' ? 'mako1' : 'mahi1', 1.6, 2.5); break;
      case 'snap': { const n = this.slip('snap'); this.wait.length = 0; if (n < 3 && this.left('snap')) this.say('snap', 0.5, 2); else if (this.left('snap2')) this.say('snap2', 0.5, 2); else this.speak('', SIGH.snap[this.sigh++ % 3]!, 3); break; }
      case 'spit': this.wait.length = 0; this.speak('', SIGH.spit[this.sigh++ % 3]!, 3); break;
      case 'wrap': if (s.rope.tail === 'fish' || this.live > 40) this.say('wrap', 0.2); break;
      case 'jump': this.say(s.hooked?.kind === 'mako' ? 'sky' : 'jump', 0.15); break;
      case 'ground': { const p = uv(e.x, e.z); if (p.u > -102 && p.u < -46 && p.v < 26 && p.v > 4) this.say(this.slip('ground') < 3 ? 'ground' : 'ground2', 0.3); break; }
      case 'overreef': this.learnt('ground'); this.drop('ground', 'ground2'); { const p = uv(s.boat.x, s.boat.z); if (Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r + 4) this.say('bay', 1, 3); } break;
      case 'bump': if (e.v > 0.5 && Math.hypot(e.x - s.boat.x, e.z - s.boat.z) < 2) this.say('bump', 0.2); break;
      case 'grab': this.drop('help', 'skiff'); this.say('grab', 0.1, 3); this.tugT = 0; break;
      case 'jolt': if (e.v > 0.25) this.say('jolt', 0.3, 2); break;
      case 'freed': this.drop('tug', 'jolt', 'grab'); break;
      case 'thanks': this.say('thanks', 0.3, 5); break;
      case 'moor': this.say('moor', 0.3, 6); break;
    }
  }
  /** 事情已经过去：排着的不说了，正说着的也收掉 */
  private drop(...id: Id[]) { this.wait = this.wait.filter((q) => !id.includes(q.id)); const n = this.now; if (n?.id && id.includes(n.id)) n.life = Math.min(n.life, Math.max(n.t, 1) + 0.18); }
  /** 冲散了鱼群：头两回说看到的，还这样就直说 */
  private scatter() { const n = this.slip('rush'); if (!this.say(n > 2 && !this.left('rush') ? 'herd' : 'rush', 0.3, 2.5)) this.say('herd', 0.3, 2.5); }

  frame(s: SeaState, rdt: number, on: boolean) {
    const n = this.now; if (n) { if ((n.t += rdt) > n.life) { this.now = null; this.quiet = 0; } } else this.quiet += rdt; if (!on) return;
    this.live += rdt; if (s.boat.gas > 0.3) this.drove += rdt; if (s.rope.reeling && s.rope.tail !== 'none') this.reeled = true; this.fast = Math.max(s.boat.speed, this.fast * Math.exp(-1.2 * rdt)); if ((this.tick0 += rdt) > 0.2) { this.look(s, this.tick0); this.tick0 = 0; }
    // 挑最要紧的那句；要紧的能打断闲话，同样要紧的排队
    let best = -1; for (let i = this.wait.length - 1; i >= 0; i--) { const q = this.wait[i]!; if ((q.t -= rdt) > 0) continue; if ((q.keep -= rdt) < 0) { this.wait.splice(i, 1); if (best > i) best--; continue; } if (best < 0 || W[q.id].p >= W[this.wait[best]!.id].p) best = i; }
    if (best < 0) return; const id = this.wait[best]!.id, w: Word = W[id], c = this.now; if (c ? !(w.p > c.p && c.t > 1.1) : this.quiet < (w.p === 3 ? 0.5 : w.p === 2 ? 3 : 6)) return;
    this.wait.splice(best, 1); this.m.w[id] = (this.m.w[id] ?? 0) + 1; this.last[id] = this.live; this.save(); this.speak(id, this.text(id), w.p, w.skiff);
  }
  /** 每秒看五回四周 */
  private look(s: SeaState, dt: number) {
    const b = s.boat, r = s.rope, near = (x: number, z: number) => Math.hypot(x - b.x, z - b.z), K = 0.35; const calm = !s.hooked && r.tail !== 'skiff'; let busy = !calm; // 手上正忙着就不说别的
    if (this.live > 5 && this.drove < 0.4) this.say('go', 0, K); if (this.drove < 1.2) return; if (r.tail === 'bait') this.say('bait', 0, K); if (this.live > 22 && !this.reeled && r.tail === 'bait') this.say('reel', 0, K);
    // 沙丁：先看见它们怕船；贴着穿过去却没捞着，就是冲急了
    let shoal = 1e9; for (const c of s.schools) { if (c.spread <= 0) continue; const d = near(c.cx, c.cz); shoal = Math.min(shoal, d); if (calm && d < 23) { this.say('shoal', 0, K); if (c.ball > 0.72 && d > 7) this.say('ball', 0, K); } if (d < 4.5 && b.speed > 7 && this.through < 0) { this.through = c.id; this.scooped = false; } else if (this.through === c.id && d > 13) { this.through = -1; if (!this.scooped && !busy) this.scatter(); } }
    // 有大鱼跟在饵后头，却总不下嘴
    for (const f of s.fish) {
      if (f.mood === 'gone') continue; const k = f.kind as 'mahi' | 'mako', d = near(f.x, f.z); if (calm && f.big && d < 26 && f.mood === 'roam') this.say('big', 0, K);
      if (f.mood === 'keen' && r.tail === 'bait') { busy = true; this.eager[k] += dt; const e = this.eager[k]; if (e > 2.4 && f.appetite < 0.7) { const i: Id = k === 'mahi' ? 'mahi' : 'mako', j: Id = k === 'mahi' ? 'mahi2' : 'mako2'; if (e > 13 && this.m.w[i]) { if (this.say(j, 0, K)) this.eager[k] = 4; } else if (e < 6) this.say(i, 0, K); } }
      if (k === 'mako' && f.mood === 'keen' && s.hooked?.kind === 'mahi') this.say('thief', 0, K);
    }
    if (r.fray > 0.42) this.say('fray', 0, K); if (busy || shoal < 34) this.lost = 0; else if ((this.lost += dt) > 14) { if (this.say('mark', 0, K)) this.lost = -20; }
    const k = s.skiff; if (k.mood === 'stuck') { const d = near(k.x, k.z); if (r.tail === 'skiff') { this.tugT += dt; if (this.tugT > 9 && k.loose < 0.4) { if (this.say('tug', 0, K)) this.tugT = -6; } } else if (calm && d < 17) this.say('skiff', 0, K); else if (calm && d < 40) this.say('help', 0, K); }
    if (clamp(Math.hypot(b.x - O.x, b.z - O.z) - EDGE, 0, 9) > 1) this.say('edge', 0, K);
  }
}
