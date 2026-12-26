// 搏鱼 HUD 总装。主次：鱼旁的招式纸片与底部的弦（画布）＞ 顶部精力架势 ＞ 劲与技能 ＞ 边角的品相、连环、曲谱、资源。
import type { ActiveSkill, FightEvent, FightState, FishInstance, Loadout, SongDef } from '../sim/fight/api';
import type { Species } from '../core/types';
import type { AudioApi } from '../audio/api';
import type { FightHudInit, Pt, UiSettings } from './api';
import { MOOD_INFO } from '../sim/fight/api';
import { TECH_INFO } from '../core/types';
import { MOVE_MAP } from '../data/moves';
import { STATUS, AILMENTS } from '../data/statuses';
import { SPECIES_MAP } from '../data/species';
import { clamp, damp } from '../core/math';
import { cls, cn, empty, h, lenText, num, replay, sty, svg, txt } from './dom';
import { Judge } from './hud-judge';
import { PromptView } from './hud-prompt';
import { StringView } from './hud-string';
import { NOTES, NOTE_COL, SCHOOL, type View } from './theme';
import type { Layout, Touch } from './touch';
import { fishSvg } from './portrait-fish';
import './hud-fight.css';

const ODDS = ['从容', '相当', '吃力', '搏命', '送死'], KEYS = ['Q', 'E', 'R', 'F', 'X'], SCALES = 16;
const END: Record<string, [string, string, 'good' | 'bad' | 'calm']> = { landed: [/*brush*/ '起鱼', '', 'good'], released: [/*brush*/ '放归', '它回头看了你一眼', 'calm'], snapped: [/*brush*/ '弦断', '断弦还在水里颤', 'bad'], unhooked: [/*brush*/ '脱钩', '钩上只剩一片鳞', 'bad'], spooked: [/*brush*/ '惊走', '早了半拍', 'calm'], left: [/*brush*/ '游走', '它不饿', 'calm'], fled: [/*brush*/ '远去', '海还很大', 'calm'] };
interface SkillEl { el: HTMLElement; cd: HTMLElement; sec: HTMLElement; ch: HTMLElement; cost: HTMLElement; pips: HTMLElement; def: ActiveSkill | null; ready: boolean }
export class FightHud {
  readonly el = h('div.hud.hud-fight'); readonly string = new StringView(); readonly prompt = new PromptView(); readonly judge = new Judge();
  private name = h('span.brush.fn'); private mood = h('span.mood'); private meta = h('span.meta.n'); private stam = h('i.fill'); private lag = h('i.lag'); private notch = h('div.notch'); private scales: HTMLElement[] = []; private pos = h('div.scales'); private sts = h('div.sts'); private bnote = h('div.bnote'); private bhit = h('div.bhit');
  private top = h('div.f-top.over', null, h('div.f-name', null, this.name, this.mood, this.meta), h('div.stam', null, this.lag, this.stam, this.notch, this.bhit), this.pos, this.bnote, this.sts);
  private chainEl = h('div.f-chain'); private qual = h('div.f-qual', null, h('span', null, '品相'), h('b.n'), h('i')); private combo = h('div.f-combo'); private left = h('div.f-left.over', null, this.chainEl, this.qual, this.combo);
  private res = h('div.f-res'); private buffs = h('div.f-buffs'); private staff = h('div.f-staff.over'); private low = h('div.f-low.over', null, this.res, this.buffs); private bads = h('div.f-bads'); private skills: SkillEl[] = []; private jinArc!: SVGSVGElement; private jin = h('div.f-jin.over', null, h('span', null, '劲'), h('b.n'), h('div.jb', null, h('i'), h('u'))); private preds = h('div.f-preds'); private dec = h('div.f-dec');
  private lo?: Loadout; private init?: FightHudInit; private L!: Layout; private v!: View; private set!: UiSettings; private maxDmg = 0; private lagV = 1; private lagT = 0; private lastUid = ''; private noteKey = ''; private statKey = ''; private buffKey = ''; private resKey = ''; private predKey = ''; private songs: SongDef[] = []; private endT = -1; private scaleN = SCALES; private sinceNote = 0; private jinV = 0; private flashJin = 0; private lastPt: Pt = [0, 0, 0]; private endInfo: string | null = null; private seen: Record<string, number> = {};
  /** 天物的一句台词，交给字幕区显示 */ onSay: ((t: string | null) => void) | null = null; /** 教学条正亮着：小签先收起 */ teaching = false;
  constructor(private audio: AudioApi, private touch: Touch, private getLoadout: () => Loadout | undefined) {
    for (let i = 0; i < SCALES; i++) { const e = h('i'); this.scales.push(e); this.pos.append(e); }
    for (let i = 0; i < 5; i++) { const cd = h('i.sk-cd'), sec = h('b.sec.n'), ch = h('span.ch.brush'), cost = h('small.n'), pips = h('div.sk-pp'), el = h('div.sk', { class: i === 4 ? 'ult' : '' }, ch, cd, sec, cost, pips, h('em.key', null, KEYS[i]!)); this.skills.push({ el, cd, sec, ch, cost, pips, def: null, ready: false }); }
    this.jinArc = svg('<svg class="jin-arc"><path class="a"/><path class="b"/><path class="c"/></svg>');
    this.el.append(h('div.f-shade'), this.string.canvas, this.jinArc, this.preds, this.dec, this.prompt.canvas, this.top, this.left, this.low, this.staff, this.bads, ...this.skills.map((s) => s.el), this.jin, this.judge.el);
    touch.onSkill = (n) => { const s = this.skills[n - 1]; if (s) replay(s.el, 'press'); };
  }
  start(i: FightHudInit | null) { this.init = i ?? undefined; this.lo = i?.loadout ?? this.getLoadout(); this.songs = this.lo?.songs ?? []; this.string.reset(); this.prompt.reset(); this.judge.clear(); this.lagV = 1; this.lastUid = ''; this.endT = -1; this.endInfo = null; this.statKey = this.buffKey = this.resKey = this.noteKey = this.predKey = '~'; this.bindSkills(); cls(this.el, 'ended', false); }
  private bindSkills() {
    const l = this.lo; this.skills.forEach((s, i) => { const a = i === 4 ? l?.ult : l?.actives[i]; s.def = a?.def ?? null; cls(s.el, 'none', !s.def); if (!s.def) return; const d = s.def; txt(s.ch, Array.from(d.name)[0] ?? ''); sty(s.el, '--sc', SCHOOL[d.school]?.col ?? '#f1f1ea'); txt(s.cost, d.perFight ? '' : String(Math.round(d.cost * (l?.stats.cost ?? 1)))); s.ready = false; });
  }
  place(L: Layout, v: View, set: UiSettings) {
    this.L = L; this.v = v; this.set = set; this.string.place(L, v.w, v.h, v.dpr); this.string.calm = this.judge.calm = set.calm; this.string.shapes = set.shapes; this.prompt.place(L, v.dpr); const st = (e: HTMLElement, o: Record<string, string>) => Object.assign(e.style, o), px = (n: number) => `${Math.round(n)}px`;
    this.skills.forEach((s, i) => { const d = L.skills[i]!; st(s.el, { left: px(d.x - d.r), top: px(d.y - d.r), width: px(d.r * 2), height: px(d.r * 2), fontSize: px(d.r) }); });
    cls(this.el, 'touching', L.touch); cls(this.el, 'tiny', v.h < 372); st(this.bads, { left: px(L.str.tx + 126 * L.k), top: px(L.str.y - 52 * L.k) }); const lefty = L.touch && set.lefty;
    if (L.jin) {
      const j = L.jin, R = Math.PI / 180, p = (a: number, r: number) => { const s = lefty ? 180 - a : a; return [j.x + r * Math.cos(s * R), j.y - r * Math.sin(s * R)]; }, [ax, ay] = p(j.a0, j.r), [bx, by] = p(j.a1, j.r), d = `M${ax} ${ay}A${j.r} ${j.r} 0 0 ${lefty ? 0 : 1} ${bx} ${by}`; this.jinArc.style.display = ''; for (const q of Array.from(this.jinArc.children)) { q.setAttribute('d', d); q.setAttribute('pathLength', '100'); } const [tx, ty] = p(j.a0 + 3.500, j.r); st(this.jin, { left: lefty ? px(tx! + 10 * L.k) : 'auto', right: lefty ? 'auto' : px(v.w - tx! + 8 * L.k), top: px(Math.min(ty! - 6 * L.k, L.str.y - 98 * L.k)), width: 'auto' });
    } else { this.jinArc.style.display = 'none'; const a = L.skills[0]!, b = L.skills[4]!, x = Math.max(a.x - a.r, L.str.x1 + 18 * L.k); st(this.jin, { left: px(x), top: px(b.y - b.r - 30 * L.k), width: px(b.x + b.r - x), right: 'auto' }); } // 从音阶右端之后起排，别压着「崩」
    // 左下：键鼠时曲谱在弦下、资源与增益在弦上；触屏时都抬到摇杆之上（矮屏放不下曲谱与资源两层，曲谱挪到弦边）
    const side = { [lefty ? 'right' : 'left']: px((lefty ? v.safe.r : v.safe.l) + (v.short ? 14 : 26 * L.k)), [lefty ? 'left' : 'right']: 'auto' }, up = L.touch ? v.h - (L.stick.y - L.stick.r) + 14 * L.k : v.safe.b + 28 * L.k; st(this.staff, { bottom: px(up), ...side }); st(this.low, { bottom: px(L.touch ? up + (v.short ? 46 : 58 * L.k) : v.h - L.str.y + (L.str.x0 < 420 * L.k ? 62 : 26) * L.k), ...side }); // 窄屏时弦韧就在左边，增益与旧物让到它上头
  }
  // ───── 每帧 ─────
  update(s: FightState, ev: FightEvent[], pts: { fish: Pt; boat: Pt; tip: Pt; decoys: Pt[]; predators: Pt[] }, dt: number) {
    if (!this.lo) this.start(null); if (s.fish.inst.uid !== this.lastUid) this.bindFish(s); this.lastPt = pts.fish; for (const e of ev) this.event(e, s, pts);
    const f = s.fish, L = this.L, low = s.phase === 'bite', set = this.set; cls(this.el, 'biting', low); cls(this.el, 'broken', s.phase === 'broken'); cls(this.el, 'baiting', s.phase === 'baiting');
    // 弦
    let lo = this.lo?.stats.sweetLo ?? 0.4, hi = this.lo?.stats.sweetHi ?? 0.8; for (const b of s.buffs) if (b.mods) { lo += (b.mods.sweetLo?.add ?? 0) * b.stacks; hi += (b.mods.sweetHi?.add ?? 0) * b.stacks; } const m = s.move, act = m?.phase === 'act', hint = s.hint && !m && s.phase === 'fight' && (this.init?.known ?? 3) >= 3 ? MOVE_MAP.get(s.hint.move) : undefined;
    this.string.mode = low ? 'idle' : 'fight'; if (s.phase !== 'done' || this.string.broken) this.string.draw({ tension: s.line.tension, lo, hi, zone: s.line.zone, hp: s.line.hp, hpMax: s.line.hpMax, vib: s.line.vib, hook: s.line.hook, out: s.line.out, reel: s.line.reelSpeed, heat: s.line.heat, ice: s.line.ice, shock: s.line.shock, target: m && m.shown === 'tune' && (act || m.t >= m.reveal) ? m.target : undefined, tol: m?.tol, hold: m?.progress, hint: hint && s.hint ? { ch: TECH_INFO[hint.tech].ch, name: hint.name, p: s.hint.p } : null, safe: act && (m!.ease ?? 1) < 1 }, dt);
    // 招式纸片：新手（该手法成功不满 6 次）与「全示」时带步骤小签
    const tech = m?.shown, fam = tech ? (this.init?.fam?.[tech] ?? 0) + (this.seen[tech] ?? 0) : 0; this.prompt.draw(s, pts.fish, dt, { steps: !this.teaching && (set.hints === 'full' || (set.hints === 'half' && fam < 6)), touch: L.touch, calm: set.calm, shapes: set.shapes, hintBait: L.touch ? '按住留饵' : '长按 C 留饵' });
    // 顶部
    const p = clamp(f.stamina / Math.max(1, f.staminaMax)); if ((this.lagT -= dt) <= 0) this.lagV = damp(this.lagV, p, 6, dt); this.lagV = Math.max(this.lagV, p); sty(this.stam, 'transform', `scaleX(${p.toFixed(4)})`); sty(this.lag, 'transform', `scaleX(${this.lagV.toFixed(3)})`); cls(this.top, 'tired', p < 0.2 && s.phase === 'fight');
    const pr = f.posture / Math.max(1, f.postureMax) * this.scaleN; for (let i = 0; i < this.scaleN; i++) { const x = clamp(pr - i); cls(this.scales[i]!, 'off', x <= 0.02); cls(this.scales[i]!, 'half', x > 0.02 && x < 0.6); } cls(this.top, 'thin', pr < this.scaleN * 0.3);
    if (s.broken) txt(this.bnote, s.broken.spent ? '精力已尽' : `破势 ${Math.max(0, s.broken.dur - s.broken.t).toFixed(1)}`); this.status(s); this.side(s, dt); this.skill(s, dt); this.predators(s, pts); this.decoys(s, pts); this.onSay?.(s.giant?.say ?? null);
    this.touch.baitOn = s.chain.ready && s.phase === 'broken'; if (this.endT >= 0 && (this.endT -= dt) < 0) { const e = END[this.endInfo ?? 'left']!; this.judge.end(e[0], this.endInfo === 'landed' ? f.sp.name : e[1], e[2]); cls(this.el, 'ended', true); cls(this.el, 'cutoff', this.string.broken); this.audio.play('ui.end.' + (this.endInfo ?? 'left')); }
  }
  private bindFish(s: FightState) {
    const f = s.fish; this.lastUid = f.inst.uid; this.lagV = 1; txt(this.name, f.sp.name); const tag = f.inst.gold ? '金鳞' : f.inst.big ? '巨物' : ''; const q = f.inst.mood ? MOOD_INFO[f.inst.mood] : null; txt(this.mood, q?.ch ?? ''); cls(this.mood, 'on', !!q); txt(this.meta, `${tag ? tag + '  ' : ''}${lenText(f.inst.len)}`); cls(this.top, 'gold', !!f.inst.gold); empty(this.notch); for (let i = 1; i < f.stages; i++) this.notch.append(h('i', { style: { left: `${(1 - i / f.stages) * 100}%` } })); this.scaleN = clamp(Math.round(f.postureMax / 8), 5, SCALES); this.scales.forEach((e, i) => cls(e, 'gone', i >= this.scaleN));
  }
  private status(s: FightState) {
    const key = s.fish.statuses.map((x) => x.id + x.stacks).join(); if (key !== this.statKey) { this.statKey = key; empty(this.sts); cls(this.top, 'has-st', s.fish.statuses.length > 0); for (const x of s.fish.statuses) { const r = STATUS[x.id]; if (r) this.sts.append(h('span.st', { style: { '--c': r.color } }, h('b.brush', null, r.ch), x.stacks > 1 && h('i.n', null, String(x.stacks)))); } }
  }
  private side(s: FightState, dt: number) {
    const q = this.qual; txt(q.children[1]!, Math.round(s.quality)); sty(q.children[2] as HTMLElement, 'transform', `scaleX(${clamp(s.quality / 100).toFixed(2)})`); txt(this.combo, s.combo >= 2 ? `连拆 ${s.combo}` : ''); const n = s.chain.n, ck = s.chain.links.map((l) => l.inst.sp).join(); if (this.chainEl.dataset.k !== ck) { this.chainEl.dataset.k = ck; empty(this.chainEl); if (n > 0) { this.chainEl.append(h('b.brush', null, `${cn(n)}环`)); for (const l of s.chain.links.slice(-4)) { const sp = SPECIES_MAP.get(l.inst.sp); if (sp) this.chainEl.append(h('span.lk', null, svg(fishSvg(sp.look)))); } } }
    const bk = s.buffs.map((b) => b.id + b.stacks + (b.t / b.dur > 0.75 ? '-' : '')).join(); if (bk !== this.buffKey) { this.buffKey = bk; empty(this.buffs); empty(this.bads); for (const b of s.buffs) { const a = AILMENTS[b.id], e = h('span.bf', { class: b.bad ? 'bad' : '', title: b.name }, h('b.brush', null, a?.ch ?? Array.from(b.name)[0]!), b.stacks > 1 && h('i.n', null, String(b.stacks)), h('em', { style: { animationDuration: `${b.dur}s`, animationDelay: `${-b.t}s` } })); if (b.id === 'shi.up') this.buffs.prepend(h('span.badw.goodw', null, e, b.name)); else (b.bad ? this.bads : this.buffs).append(b.bad ? h('span.badw', null, e, a?.name ?? b.name) : e); } while (this.buffs.childElementCount > 8) this.buffs.lastElementChild!.remove(); }
    const rk = s.resources.map((r) => r.id + r.max).join(); if (rk !== this.resKey) { this.resKey = rk; empty(this.res); for (const r of s.resources) { const seg = r.max <= 12; this.res.append(h('div.rs', { style: { '--c': r.color } }, h('span', null, r.name), h('div.rb', { class: seg ? 'seg' : '' }, seg ? Array.from({ length: Math.round(r.max) }, () => h('i')) : h('i')), h('b.n'))); } }
    s.resources.forEach((r, i) => { const e = this.res.children[i]; if (!e) return; const b = e.children[1]!; if (b.classList.contains('seg')) Array.from(b.children).forEach((x, j) => cls(x, 'on', j < Math.floor(r.v + 0.001))); else sty(b.firstElementChild as HTMLElement, 'transform', `scaleX(${clamp(r.v / r.max).toFixed(3)})`); txt(e.children[2]!, Math.floor(r.v)); cls(e, 'full', r.v >= r.max - 0.01); });
    // 曲谱：五线，音越高越靠上；凑到一半的曲子写在后面
    const nk = s.notes.join(''); this.sinceNote = nk === this.noteKey ? this.sinceNote + dt : 0; cls(this.staff, 'idle', this.sinceNote > 2.400 || !s.notes.length); if (nk !== this.noteKey) { this.noteKey = nk; empty(this.staff); const st = h('div.st5'); s.notes.slice(-8).forEach((n, i) => st.append(h('i', { style: { left: `${4.7 + i * 11.76}%`, top: `${(4 - n) * 0.8}rem`, background: NOTE_COL[n] }, class: i === Math.min(7, s.notes.length - 1) ? 'nw' : '' }))); this.staff.append(st); const c = this.nextSong(s.notes); if (c) this.staff.append(h('span', null, c.name, h('b', null, `差 ${NOTES[c.seq[c.k]!]}`))); }
  }
  private nextSong(n: number[]): (SongDef & { k: number }) | null { let best: (SongDef & { k: number }) | null = null; for (const g of this.songs) for (let k = g.seq.length - 1; k >= 2; k--) if (n.length >= k && g.seq.slice(0, k).every((x, i) => x === n[n.length - k + i])) { if (!best || g.seq.length - k < best.seq.length - best.k) best = { ...g, k }; break; } return best; }
  private skill(s: FightState, dt: number) {
    const cost = this.lo?.stats.cost ?? 1; this.jinV = damp(this.jinV, s.jin, 12, dt); this.flashJin = Math.max(0, this.flashJin - dt * 2.500); const j = clamp(this.jinV / Math.max(1, s.jinMax)); txt(this.jin.children[1]!, Math.floor(s.jin)); cls(this.jin, 'lack', this.flashJin > 0); if (this.L.jin) { sty(this.jinArc.children[2] as SVGElement, 'stroke-dashoffset', (100 - j * 100).toFixed(1)); cls(this.jinArc, 'lack', this.flashJin > 0); } else sty(this.jin.querySelector('.jb i') as HTMLElement, 'transform', `scaleX(${j.toFixed(3)})`);
    this.skills.forEach((k, i) => { const d = k.def; if (!d) return; const c = s.cds[i === 4 ? s.cds.length - 1 : i]; if (!c) return; const left = c.t > 0 ? clamp(c.t / Math.max(0.01, c.dur)) : 0, multi = c.maxCharges !== undefined && c.maxCharges > 0, empty_ = multi ? (c.charges ?? 0) <= 0 : left > 0, lack = !d.perFight && s.jin < d.cost * cost, ready = !empty_ && !lack; sty(k.cd, '--p', (empty_ || multi ? left : 0).toFixed(3)); txt(k.sec, empty_ && c.t > 0 && c.t < 100 ? (c.t < 1 ? c.t.toFixed(1) : String(Math.ceil(c.t))) : ''); cls(k.el, 'cool', empty_); cls(k.el, 'lack', !empty_ && lack); if (multi) { if (k.pips.childElementCount !== c.maxCharges) { empty(k.pips); for (let q = 0; q < c.maxCharges!; q++) k.pips.append(h('i')); } Array.from(k.pips.children).forEach((x, q) => cls(x, 'on', q < (c.charges ?? 0))); } if (ready && !k.ready) replay(k.el, 'ding'); k.ready = ready; cls(k.el, 'ready', ready); });
  }
  private predators(s: FightState, pts: { predators: Pt[] }) {
    const P = s.phase === 'baiting' ? s.chain.predators : [], key = P.map((p) => p.inst.uid).join(); if (key !== this.predKey) { this.predKey = key; empty(this.preds); for (const p of P) this.preds.append(this.predEl(p.sp, p.inst, p.odds, !!p.pest)); }
    // 名牌挤在一起时往上摞，圈与「顿」仍钉在影子上
    const k = this.v.k, L = this.L, wl = L.touch ? L.wheel.x - L.wheel.w / 2 : this.v.w, wr = L.touch ? L.wheel.x + L.wheel.w / 2 : 0, lefty = L.touch && this.set.lefty, lo = (lefty ? wr : 0) + 86 * k, hi = (lefty ? this.v.w : wl) - 86 * k, put: { x: number; y: number }[] = [];
    P.forEach((p, i) => { const e = this.preds.children[i] as HTMLElement | undefined, q = pts.predators[i]; if (!e || !q) return; const x = clamp(q[0], lo, hi), y = clamp(q[1] - 34 * k, 150 * k, L.str.y - 130 * k); let ty = y; if (q[2]) { for (let n = 0; n < 4; n++) { const b = put.find((o) => Math.abs(o.x - x) < 158 * k && Math.abs(o.y - ty) < 62 * k); if (!b) break; ty = b.y - 64 * k; } put.push({ x, y: ty }); } sty(e, 'transform', `translate3d(${x.toFixed(0)}px,${y.toFixed(0)}px,0)`); sty(e, '--dy', `${(ty - y).toFixed(0)}px`); cls(e, 'off', !q[2]); cls(e, 'gape', p.gape > 0); sty(e, '--g', p.gape.toFixed(2)); cls(e, 'keen', p.interest > 0.6); });
  }
  private predEl(sp: Species, inst: FishInstance, odds: number, pest: boolean) { return h('div.pd', { class: `o${odds}` }, h('i.ring'), h('div.pi', null, h('span.brush', null, pest ? /*brush*/ '捣乱的' : sp.name), h('em', null, pest ? '只会偷饵' : `胜算 ${ODDS[odds]}`, h('small.n', null, lenText(inst.len)))), h('b.brush', null, /*brush*/ '顿'), !this.L.touch && h('small.pk', null, '空格')); }
  private decoys(s: FightState, pts: { decoys: Pt[] }) { const m = s.move, D = m && m.shown === 'track' && (m.phase === 'act' || m.t >= m.reveal) ? m.decoys ?? [] : []; while (this.dec.childElementCount < D.length) this.dec.append(h('i')); Array.from(this.dec.children).forEach((e, i) => { const d = D[i], q = pts.decoys[i]; cls(e, 'on', !!d && !!q && q[2] > 0); if (d && q) { sty(e as HTMLElement, 'transform', `translate3d(${q[0].toFixed(0)}px,${q[1].toFixed(0)}px,0)`); cls(e, 'aim', s.rod.lean[0] * d.dir[0] + s.rod.lean[1] * d.dir[1] > 0.5); } }); }
  // ───── 事件 → 反馈 ─────
  private event(e: FightEvent, s: FightState, _p: unknown) {
    const j = this.judge, P = this.prompt, S = this.string, SF = this.L.safe, at = { x: clamp(P.a > 0.05 ? P.x : this.lastPt[0] + 118 * this.v.k, SF.l, SF.r), y: P.a > 0.05 ? P.y : clamp(this.lastPt[1], SF.t, SF.b) }, T = this.touch;
    switch (e.k) {
      case 'counter': P.done(e.grade !== 'miss'); j.grade(e.grade, at, e.combo); if (e.grade !== 'miss') this.seen[e.tech] = (this.seen[e.tech] ?? 0) + 1; if (e.grade === 'perfect') { S.flashOf('#f2b838', 0.7); T.buzz(18); } break;
      case 'beat': if (e.grade !== 'miss') { S.strike(e.grade === 'perfect' ? 0.8 : 0.5); T.buzz(8); } else S.pop('没踩上', '#ff6a47'); break;
      case 'strike': S.strike(e.hit ? 1 : 0.6, e.hit); break; case 'early': j.small(/*brush*/ '先机', at, 'gold', -66); break; case 'string': if (e.ok) j.small(/*brush*/ '全套拆尽', at, 'gold', 62); break;
      case 'break': { const k = this.v.k, up = this.lastPt[1] - 150 * k; j.break({ x: this.lastPt[0], y: this.v.short ? 85 * k : up < 190 * k ? this.lastPt[1] + 142 * k : up }, this.v.w); replay(this.pos, 'burst'); T.buzz([20, 30, 40]); break; } case 'breakEnd': replay(this.pos, 'refill'); break;
      case 'stage': j.small(e.stage === 2 ? /*brush*/ '它发狠了' : /*brush*/ '拼命了', { x: this.v.w / 2, y: 150 * this.v.k }, 'hot', 0); replay(this.top, 'rage'); break;
      case 'hurt': if (e.v >= 2) { S.hurt(e.v); if (e.src === 'miss' || e.src === 'crash' || e.v >= 8) { j.vignette(e.v); S.hpPop(-e.v); T.buzz(40); } } break; case 'heal': if (e.v >= 1.500) { S.heal(); S.hpPop(e.v); } break;
      case 'dmg': { this.lagT = 0.35; const f = e.v / Math.max(1, s.fish.staminaMax); if (f > 0.035 || e.crit) { txt(this.bhit, `${e.crit ? '暴 ' : ''}-${num(e.v)}`); sty(this.bhit, 'left', `${clamp(s.fish.stamina / s.fish.staminaMax) * 100}%`); this.bhit.className = 'bhit' + (e.crit ? ' crit' : ''); replay(this.bhit, 'go'); } break; }
      case 'note': S.note(e.n); break; case 'song': j.small(e.name, { x: (this.L.str.x0 + this.L.str.x1) / 2, y: this.L.str.y - 84 * this.L.k }, 'gold', 0); replay(this.staff, 'sung'); break;
      case 'nojin': this.flashJin = 1; if (this.skills[e.slot - 1]) replay(this.skills[e.slot - 1]!.el, 'no'); T.buzz(20); break; case 'skill': { const k = this.skills[e.slot - 1]; if (k) replay(k.el, 'cast'); if (e.slot === 5 && k?.def) j.small(k.def.name, { x: this.v.w / 2, y: 168 * this.v.k }, 'gold', 0); break; }
      case 'mood': j.small(`${MOOD_INFO[e.mood].ch}：${MOOD_INFO[e.mood].tip}`, { x: this.v.w / 2, y: (this.v.short ? 96 : 150) * this.v.k }, 'paper', 0); break; case 'crash': if (e.who === 'boat') { j.vignette(20); j.small(/*brush*/ '触礁', at, 'hot'); } break;
      case 'baitStart': j.small(/*brush*/ '下饵', { x: this.lastPt[0], y: this.lastPt[1] }, 'wave'); break; case 'baitStolen': j.small(/*brush*/ '饵被偷了', { x: this.lastPt[0], y: this.lastPt[1] }, 'hot'); break;
      case 'bite': if (e.state === 'nibble') S.pluck(0.7, 5); else if (e.state === 'take') { S.pluck(0.6, 14); T.buzz(60); } else if (e.state === 'perfect') j.small(/*brush*/ '先手', at, 'gold'); else if (e.state === 'late') j.small(/*brush*/ '钩得浅', at, 'hot'); else if (e.state === 'early') j.small(/*brush*/ '早了', at, 'hot'); break;
      case 'end': this.endInfo = e.outcome; this.endT = e.outcome === 'snapped' ? 0.5 : 0.15; if (e.outcome === 'snapped') S.snap(); break;
    }
  }
}
