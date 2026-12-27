// 搏鱼 HUD 总装。三圈信息：鱼身边（提示盘、头顶双层条）＞ 下方的弦（Line、张力、下一招、连击）＞ 拇指下（控件、Hype、技能）。
// 每样东西只在一个地方说一次；手机上只留这三圈，流派的小零件都收起来。
import type { FightEvent, FightState, Loadout, Mood, Note, SongDef } from '../sim/fight/api';
import type { AudioApi } from '../audio/api';
import type { FightHudInit, Pt, UiSettings } from './api';
import { TECH_INFO, type Tech } from '../core/types';
import { MOVE_MAP } from '../data/moves';
import { AILMENTS, STATUS } from '../data/statuses';
import { clamp, damp } from '../core/math';
import { t } from '../i18n';
import { attr, cls, empty, h, lenText, num, replay, sty, svg, txt } from './dom';
import { gl } from './rich';
import { Judge } from './hud-judge';
import { LiveHud } from './hud-live';
import { PromptView } from './hud-prompt';
import { SkillRing } from './hud-skill';
import { StringView } from './hud-string';
import { icon, techIcon, type TechNode } from './icons';
import { C, type View } from './theme';
import type { HudPart, Layout, Touch } from './touch';
import { HOVER, PRESS, push } from './touch-art';
import './hud-fight.css';

export interface FightPts { fish: Pt; boat: Pt; tip: Pt; decoys: Pt[]; predators: Pt[]; /** 鱼头顶，没有就按鱼心往上估 */ head?: Pt; /** Headliner / Titan 身上的部位，键同 giant.parts */ parts?: Record<string, Pt>; /** 换钓位的光点 */ spot?: Pt }
const END: Record<string, [string, string, 'good' | 'bad' | 'calm']> = { landed: [t('CAUGHT|~end'), '', 'good'], released: [t('OFF IT GOES'), t('It looked back at you.'), 'calm'], snapped: [t('SNAPPED|~end'), '', 'bad'], unhooked: [t('SLIPPED'), t('Too slack, too long.'), 'bad'], spooked: [t('SPOOKED|~end'), t('Half a beat early.'), 'calm'], left: [t('NOT HUNGRY'), t('It swam off.'), 'calm'], fled: [t('GOT AWAY'), t('It is a big sea.'), 'calm'] };
/** 脾气：一个表情加一个词 */
export const MOOD: Record<Mood, [icon: string, word: string]> = { lie: ['mood:wild', t('Wild|~mood')], jing: ['mood:shy', t('Jumpy|~mood')], chen: ['mood:calm', t('Heavy|~mood')], ao: ['mood:testy', t('Proud|~mood')], juan: ['mood:sleepy', t('Sleepy|~mood')] };
const ST_ICON: Record<string, string> = { chill: 'snow', freeze: 'frost', charge: 'volt', bleed: 'note', snare: 'hook', drunk: 'vinyl', fear: 'eye', mark: 'star', burn: 'fire', weak: 'down' }, AIL_ICON: Record<string, string> = { heat: 'fire', burrowed: 'lock', snarl: 'spool', ice: 'snow', numb: 'volt', weed: 'tide' };
const ACT_ICON = ['reel', 'give', 'lean', 'strike', 'off'] as const, PLATES = 12, KNOT = '<svg viewBox="0 0 34 26" class="kt" aria-hidden="true"><path d="M1 13H9C12 3 24 3 24 11S11 20 11 13 22 6 25 13H33" class="bk"/><path d="M1 13H9C12 3 24 3 24 11S11 20 11 13 22 6 25 13H33"/></svg>';

export class FightHud {
  readonly el = h('div.hud.hud-fight'); readonly string = new StringView(); readonly prompt = new PromptView(); readonly judge = new Judge(); readonly skills = new SkillRing(); readonly live = new LiveHud();
  // 鱼头顶
  private name = h('b.tt'); private who = h('span.fb-m'); private stam = h('i.v'); private lag = h('i.l'); private notch = h('span.fb-t'); private plates: HTMLElement[] = []; private guard = h('div.fb-g'); private stats = h('div.fb-s'); private hit = h('b.fb-d.tt.n.over'); private bar = h('div.f-bar', null, h('div.fb-n.over', null, this.name, this.who), this.guard, h('div.fb-h', null, this.lag, this.stam, this.notch), this.stats, this.hit);
  // 弦的两端
  private hp = h('b.tt.n'); private hpV = h('i.v'); private hpL = h('i.l'); private hpD = h('b.ln-d.tt.n'); private ails = h('div.f-ails'); private line = h('div.f-line.over', null, h('div.ln-r', null, gl('line'), this.hp, this.hpD), h('div.ln-b', null, this.hpL, this.hpV));
  private slip = h('div.nx-s', null, svg('<svg viewBox="-26 -26 52 52" aria-hidden="true"><circle r="22" class="d"/><path class="r" pathLength="100" d="M0 -22A22 22 0 1 1 -.01 -22"/></svg>'), icon('hook')); private slipW = h('b.nx-w.tt.over', null, t('SLIPPING|~hook')); private nx = h('div.nx-i'); private nxR = svg('<svg viewBox="-26 -26 52 52" aria-hidden="true"><circle r="24" class="d"/><path class="r" pathLength="100" d="M0 -24A24 24 0 1 1 -.01 -24"/></svg>'); private combo = h('b.nx-c.tt.n.over'); private next = h('div.f-next', null, this.combo, h('div.nx-r', null, this.slipW, this.slip, h('div.nx-p', null, this.nxR, this.nx)));
  // 其余
  private boss = h('div.f-boss'); private bossN = h('b.tt.over'); private bossS = h('div.bs-s'); private parts = h('div.f-parts'); private decs = h('div.f-decs'); private spot = h('div.f-spot', null, icon('ferry')); private res = h('div.f-res'); private buffs = h('div.f-buffs'); private riff = h('div.f-riff'); private edge = h('div.f-edge');
  private lo?: Loadout; private L!: Layout; private v!: View; private set!: UiSettings; private lagV = 1; private lagT = 0; private hpLag = 1; private hpT = 0; private uid = ''; private nameT = 0; private keys: Record<string, string> = {}; private nexts = new Map<string, TechNode>(); private lastPt: Pt = [0, 0, 1]; private lastHp = -1; private soon = false; private faked = false; private songs: readonly SongDef[] = []; private endT = -1; private endK = ''; private nPl = 0; private t = 0; private miss = new Map<Tech, number>(); private ck = ''; private unghost: (() => void) | null = null;
  /** Titan 的一句台词，交给字幕区显示 */ onSay: ((t: string | null) => void) | null = null; /** 教学条正亮着 */ teaching = false;
  constructor(private audio: AudioApi, private touch: Touch, private getLoadout: () => Loadout | undefined) {
    for (let i = 0; i < PLATES; i++) { const e = h('i'); this.plates.push(e); this.guard.append(e); } this.boss.append(this.bossN, this.bossS);
    this.el.append(h('div.floor'), this.judge.back, this.edge, this.string.canvas, this.skills.el, this.live.tags, this.decs, this.parts, this.spot, this.bar, this.line, this.ails, this.next, this.res, this.buffs, this.riff, this.boss, this.live.chain, this.prompt.el, this.live.disc, this.judge.el); touch.onSkill = (n) => this.skills.press(n);
  }
  start(i: FightHudInit | null) {
    this.unghost?.(); this.unghost = null; this.ck = ''; this.lo = i?.loadout ?? this.getLoadout(); this.songs = this.lo?.songs ?? []; this.string.reset(); this.prompt.reset(); this.judge.clear(); this.lagV = this.hpLag = 1; this.lastHp = -1; this.uid = ''; this.endT = -1; this.keys = {}; this.live.bonus = this.lo?.stats.chain ?? 0; for (const c of ['ended', 'low']) cls(this.el, c, false); cls(this.touch.el, 'rest', false); this.skills.bind(this.lo); cls(this.riff, 'on', this.songs.length > 0); this.show(i?.parts ?? null);
  }
  /** 教学：只露出已经教到的部件；null 全部 */
  show(parts: readonly HudPart[] | null) { this.touch.parts(parts); for (const p of ['skills', 'hype', 'guard', 'next', 'line', 'riff'] as const) cls(this.el, 'no-' + p, !!parts && !parts.includes(p)); }
  place(L: Layout, v: View, set: UiSettings) {
    this.L = L; this.v = v; this.set = set; const k = L.k, px = (n: number) => `${n.toFixed(1)}px`, st = (e: HTMLElement, o: Record<string, string>) => Object.assign(e.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto', ...o }), y = v.h - L.str.y; this.string.place(L, v.w, v.h, v.dpr); this.string.calm = this.judge.calm = set.calm; this.string.shapes = set.shapes; this.prompt.place(L); this.skills.place(L); this.live.place(L); sty(this.el, '--k', k.toFixed(3));
    st(this.line, { left: px(L.str.tx), bottom: px(y + 21 * k) }); st(this.next, { right: px(v.w - L.str.hx), bottom: px(y + 21 * k) }); st(this.ails, { left: px(L.str.tx + 128 * k), bottom: px(y + 22 * k) }); st(this.res, { left: px(L.str.tx), bottom: px(y + 84 * k) }); st(this.buffs, { left: px(L.str.tx) }); this.stack(this.res.childElementCount); st(this.riff, { left: px((L.str.x0 + L.str.x1) / 2), bottom: px(y + 30 * k) });
  }
  update(s: FightState, ev: FightEvent[], pts: FightPts, dt: number) {
    if (!this.lo) this.start(null); this.t += dt; if (s.fish.inst.uid !== this.uid) this.bindFish(s); this.lastPt = pts.fish; for (const e of ev) this.event(e, s, pts);
    const f = s.fish, L = this.L, bite = s.phase === 'bite', bands = this.audio.bands?.(), m = s.move; for (const p of ['bite', 'broken', 'baiting', 'landing', 'done'] as const) cls(this.el, 'p-' + p, s.phase === p);
    let lo = this.lo?.stats.sweetLo ?? 0.4, hi = this.lo?.stats.sweetHi ?? 0.8; for (const b of s.buffs) if (b.mods) { lo += (b.mods.sweetLo?.add ?? 0) * b.stacks; hi += (b.mods.sweetHi?.add ?? 0) * b.stacks; } const tune = m?.shown === 'tune' && (m.phase === 'act' || m.t >= m.reveal) && !m.fake;
    this.string.mode = bite ? 'idle' : 'fight'; if (s.phase !== 'done' || this.string.broken) this.string.draw({ tension: s.line.tension, lo, hi, zone: s.line.zone, hp: s.line.hp, hpMax: s.line.hpMax, vib: s.line.vib, hook: s.line.hook, out: s.line.out, reel: s.line.reelSpeed, heat: s.line.heat, ice: s.line.ice, shock: s.line.shock, target: tune ? m.target : undefined, tol: m?.tol, hold: m?.progress, bands }, dt);
    const R = this.el.firstElementChild!, rule = R.classList.contains('n-rule') && R.classList.contains('on'); cls(this.el, 'tch', this.teaching); cls(this.touch.el, 'rest', s.phase === 'done'); this.prompt.roof = (this.teaching || (rule && !bite)) && this.v.short ? this.v.safe.t + 108 * L.k : s.giant || s.fish.inst.tier >= 9 ? this.v.safe.t + 114 * L.k : 0; /* 名牌挂在正上方：手法盘别盖住名字 */ this.prompt.draw(s, pts.fish, dt, { touch: L.touch, calm: this.set.calm, shapes: this.set.shapes, beat: bands?.[0] }); this.live.update(s, pts, dt, this.v.w); this.touch.cue(this.live.cue ?? this.prompt.cue); this.coach(s); cls(this.el, 'hush', this.teaching || this.prompt.lift > 0); cls(this.el, 'gst', this.touch.ghosting); this.touch.baitOn = s.chain.ready && s.phase === 'broken'; this.touch.anchor = { x: this.prompt.x, y: this.prompt.y + this.prompt.R + 74 * L.k };
    this.fish(s, pts, dt); this.ends(s, dt); this.skills.update(s, dt); this.extras(s, pts); this.onSay?.(s.giant?.say ?? null); if (f && m?.phase === 'tell' && m.t < 0.1) this.judge.makeRoom();
    if (this.endT >= 0 && (this.endT -= dt) < 0) { const e = END[this.endK] ?? END.left!; this.judge.end(e[0], this.endK === 'landed' ? f.sp.name : e[1], e[2]); cls(this.el, 'ended', true); }
  }

  /** 同一手法连着两次没接住：下一次来时，幽灵拇指在真控件上替玩家做一遍，做对了它就让开 */
  private coach(s: FightState) {
    const m = s.move, c = this.prompt.cue, on = !!m && !!c && m.phase !== 'end' && !m.fake && !c.ok && c.act !== 'off' && (this.miss.get(m.shown) ?? 0) >= 2 && this.set.hints !== 'none', x = on ? Math.cos(c.ang) : 0, y = on ? -Math.sin(c.ang) : 0, dir = [y > 0.4 && 'up', y < -0.4 && 'down', x < -0.4 && 'left', x > 0.4 && 'right'].filter(Boolean).join(' '), key = !on ? '' : c.act + (c.act === 'lean' ? dir : c.act === 'ring' ? c.spin : c.act === 'strike' ? c.now : '');
    if (key === this.ck) return; this.ck = key; this.unghost?.(); this.unghost = null; if (!on || !key || this.touch.ghosting) return; const T = this.touch;
    this.unghost = c.act === 'lean' ? T.ghost('stick', push(x * 0.9, y * 0.9), { keys: dir }) : c.act === 'ring' ? T.ghost('stick', c.spin > 0 ? 'cw' : 'ccw') : c.act === 'strike' ? T.ghost('strike', c.now ? PRESS : HOVER) : T.ghost(c.act as 'reel' | 'give', 'hold');
  }

  // ───── 鱼头顶：上 Guard、下 Stamina ─────
  private bindFish(s: FightState) {
    const f = s.fish, i = f.inst; this.uid = i.uid; this.lagV = 1; this.nameT = 4; txt(this.name, f.sp.name); empty(this.who); const m = i.mood ? MOOD[i.mood] : null; this.who.append(h('span.n', null, lenText(i.len)), ...(m ? [icon(m[0]), m[1]] : []), ...(i.gold ? [h('em.gold', null, t('Golden|~fish'))] : i.big ? [h('em', null, t('XXL|~fish'))] : []), ...(i.scar ? [h('em', null, t('Grudge|~fish'))] : []));
    empty(this.notch); for (let j = 1; j < f.stages; j++) this.notch.append(h('i', { style: { left: `${(j / f.stages) * 100}%` } })); const boss = i.tier >= 9 || !!s.giant; cls(this.el, 'has-boss', boss); if (boss) { txt(this.bossN, f.sp.name); empty(this.bossS); for (let j = 0; j < f.stages; j++) this.bossS.append(h('div', null, h('i'), svg('<svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path class="bk"/><path class="bg"/><path class="fg"/></svg>'), svg(KNOT))); }
  }
  private fish(s: FightState, pts: FightPts, dt: number) {
    const f = s.fish, L = this.L, k = L.k, q = pts.head ?? pts.fish, on = q[2] > 0 && s.phase !== 'bite' && s.phase !== 'done' && s.phase !== 'baiting', p = clamp(f.stamina / Math.max(1, f.staminaMax)), g = clamp(f.posture / Math.max(1, f.postureMax)), n = clamp(Math.round(f.postureMax / 12), 4, PLATES); cls(this.bar, 'on', on); if ((this.nameT -= dt) <= 0) cls(this.bar, 'plain', true); else cls(this.bar, 'plain', false);
    if (on) { const x = clamp(q[0], 90 * k, this.v.w - 90 * k), y = clamp(q[1] - (pts.head ? 14 : 48) * k, this.prompt.roof ? this.prompt.roof + 38 * k : (s.giant || f.inst.tier >= 9 ? 96 : 46) * k, this.prompt.lift ? L.cap.y - this.prompt.lift + 6 * k : L.str.y - 96 * k); sty(this.bar, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`); }
    if ((this.lagT -= dt) <= 0) this.lagV = damp(this.lagV, p, 6, dt); this.lagV = Math.max(this.lagV, p); sty(this.stam, 'transform', `scaleX(${p.toFixed(3)})`); sty(this.lag, 'transform', `scaleX(${this.lagV.toFixed(3)})`); cls(this.bar, 'tired', p < 0.2);
    if (n !== this.nPl) { this.nPl = n; this.plates.forEach((e, i) => cls(e, 'off', i >= n)); } for (let i = 0; i < n; i++) { const v = clamp(g * n - i); sty(this.plates[i]!, '--f', v < 0.04 ? '0' : Math.max(0.18, v).toFixed(2)); } cls(this.bar, 'thin', g < 0.3 && !s.broken); cls(this.bar, 'brk', !!s.broken);
    const key = f.statuses.map((x) => x.id + Math.ceil(x.stacks)).join(); if (key !== this.keys.st) { this.keys.st = key; empty(this.stats); for (const x of f.statuses.slice(0, 5)) { const r = STATUS[x.id]; if (r) this.stats.append(h('span', { style: { '--c': r.color }, title: r.name }, icon(ST_ICON[x.id] ?? 'star'), /* 有些异常的层数是连续值 */ x.stacks > 1 && h('b.n', null, String(Math.ceil(x.stacks))))); } }
    if (s.giant || f.inst.tier >= 9) this.lord(s, p);
  }
  /** Headliner / Titan：一根分段的弦，过了的段打成结，现在这段还在震 */
  private lord(s: FightState, p: number) {
    const n = s.fish.stages, ph = s.giant?.phase ?? s.fish.stage; Array.from(this.bossS.children).forEach((e, i) => { const now = i === ph - 1, past = i < ph - 1; cls(e, 'now', now); cls(e, 'past', past); if (!now) return; const u = clamp(p * n - (n - ph)), P = e.querySelectorAll('path'), wave = (a: number) => { let d = ''; for (let x = a; ; x = Math.min(100, x + 2.5)) { d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${(10 + 5 * Math.sin(x * 0.42 + this.t * 9) * Math.sin((x / 100) * Math.PI)).toFixed(1)}`; if (x >= 100) return d; } }, all = wave(0); attr(P[0]!, 'd', all); attr(P[1]!, 'd', all); /* 剩下的在右边，和后面还没打的几段连着 */ attr(P[2]!, 'd', u > 0.01 ? wave((1 - u) * 100) : ''); });
  }

  // ───── 弦的两端 ─────
  private ends(s: FightState, dt: number) {
    const p = clamp(s.line.hp / Math.max(1, s.line.hpMax)), hp = Math.max(0, Math.ceil(s.line.hp)); if (hp !== this.lastHp) { txt(this.hp, hp); this.lastHp = hp; } if ((this.hpT -= dt) <= 0) this.hpLag = damp(this.hpLag, p, 5, dt); this.hpLag = Math.max(this.hpLag, p); sty(this.hpV, 'transform', `scaleX(${p.toFixed(3)})`); sty(this.hpL, 'transform', `scaleX(${this.hpLag.toFixed(3)})`); cls(this.el, 'low', p < 0.3 && s.phase !== 'done' && s.phase !== 'bite'); cls(this.line, 'worn', p < 0.6);
    const hk = clamp(s.line.hook / 100); cls(this.next, 'slp', hk > 0.1); cls(this.next, 'bad', hk > 0.55); attr(this.slip.querySelector('.r')!, 'stroke-dasharray', `${(hk * 100).toFixed(0)} 200`);
    const c = s.combo >= 2 ? `×${s.combo}` : ''; if (c !== this.keys.co) { this.keys.co = c; txt(this.combo, c); if (c) replay(this.combo, 'pp'); }
    const H = !s.move && s.phase === 'fight' ? s.hint : undefined, id = H && H.p > 0.05 ? H.move : ''; if (id !== this.keys.nx) { this.keys.nx = id; const d = id ? MOVE_MAP.get(id) : undefined; if (d) { let e = this.nexts.get(d.tech); if (!e) this.nexts.set(d.tech, (e = techIcon(d.tech, { bare: true, fake: 'oppose' }))); this.nx.replaceChildren(e); } cls(this.next, 'has', !!d); } if (H) attr(this.nxR.querySelector('.r')!, 'stroke-dasharray', `${(clamp(H.p) * 100).toFixed(0)} 200`);
    const bad = s.buffs.filter((b) => b.bad), bk = bad.map((b) => b.id).join(); if (bk !== this.keys.ail) { this.keys.ail = bk; empty(this.ails); for (const b of bad.slice(0, 3)) this.ails.append(h('span', null, icon(AIL_ICON[b.id] ?? 'warn'), h('b.tt', null, AILMENTS[b.id]?.name ?? b.name))); }
  }

  // ───── 流派零件（手机上不出现）、幻影、部位、钓位 ─────
  private extras(s: FightState, pts: FightPts) {
    const L = this.L, k = L.k, rk = s.resources.map((r) => r.id + r.max).join(); if (rk !== this.keys.res) { this.keys.res = rk; empty(this.res); this.stack(Math.min(2, s.resources.length)); for (const r of s.resources.slice(0, 2)) { const seg = r.max <= 12; this.res.append(h('div', { style: { '--c': r.school ? `var(--s-${r.school})` : r.color } }, h('span.lb.over', null, r.name), h('p', { class: seg ? 'rs-g' : '' }, Array.from({ length: seg ? Math.round(r.max) : 1 }, () => h('i'))))); } }
    s.resources.slice(0, 2).forEach((r, i) => { const e = this.res.children[i]; if (!e) return; const b = e.lastElementChild!; if (b.classList.contains('rs-g')) Array.from(b.children).forEach((x, j) => cls(x, 'on', j < Math.floor(r.v + 0.001))); else sty(b.firstElementChild as HTMLElement, 'transform', `scaleX(${clamp(r.v / r.max).toFixed(2)})`); cls(e, 'full', r.v >= r.max - 0.01); });
    /* 只留最快要没的三个：再多就成了读表 */ const good = s.buffs.filter((b) => !b.bad).sort((a, b) => Math.min(9999, a.dur - a.t) - Math.min(9999, b.dur - b.t)).slice(0, 3), bk = good.map((b) => b.id + b.stacks).join(); if (bk !== this.keys.bf) { this.keys.bf = bk; empty(this.buffs); for (const b of good) this.buffs.append(h('span', { title: b.name, style: { '--d': `${b.dur}s`, '--e': `${-b.t}s` } }, h('b.lb', null, b.name), b.stacks > 1 && h('b.tt.n', null, String(b.stacks)), h('i'))); }
    if (this.songs.length) this.score(s);
    const m = s.move, D = m && m.shown === 'track' && !m.fake && (m.phase === 'act' || m.t >= m.reveal) ? m.decoys ?? [] : [], [lx, ly] = s.rod.lean, mag = Math.hypot(lx, ly); while (this.decs.childElementCount < D.length) this.decs.append(h('i')); Array.from(this.decs.children).forEach((x, i) => { const e = x as HTMLElement, d = D[i], q = pts.decoys[i], on = !!d && !!q && q[2] > 0; cls(e, 'on', on); if (!on) return; sty(e, 'transform', `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`); cls(e, 'aim', mag > 0.4 && lx * d.dir[0] + ly * d.dir[1] > 0.86 * mag); });
    const G = s.giant?.parts ?? {}, pk = pts.parts ? Object.keys(G).join() : ''; if (pk !== this.keys.pt) { this.keys.pt = pk; empty(this.parts); if (pk) for (const id of Object.keys(G)) this.parts.append(h('div', { 'data-p': id }, svg('<svg viewBox="-40 -40 80 80" aria-hidden="true"><path class="bk" d="M-32 -16V-32H-16M16 -32H32V-16M32 16V32H16M-16 32H-32V16"/><path class="fg" d="M-32 -16V-32H-16M16 -32H32V-16M32 16V32H16M-16 32H-32V16"/></svg>'), h('p', null, h('i')))); }
    if (pk) for (const x of Array.from(this.parts.children)) { const e = x as HTMLElement, g = G[e.dataset.p!], q = pts.parts![e.dataset.p!], on = !!g && !!q && q[2] > 0 && g.hp > 0; cls(e, 'on', on); if (!on) continue; cls(e, 'hot', g.on); sty(e, 'transform', `translate(${clamp(q[0], 40 * k, this.v.w - 40 * k).toFixed(1)}px,${clamp(q[1], 90 * k, L.str.y - 70 * k).toFixed(1)}px)`); sty(e.lastElementChild!.firstElementChild as HTMLElement, 'transform', `scaleX(${clamp(g.hp / Math.max(1, g.max)).toFixed(2)})`); }
    const q = pts.spot; cls(this.spot, 'on', !!q && q[2] > 0); if (q) sty(this.spot, 'transform', `translate(${clamp(q[0], 40 * k, this.v.w - 40 * k).toFixed(1)}px,${clamp(q[1], 90 * k, L.str.y - 70 * k).toFixed(1)}px)`);
  }
  /** Line 数值上方往上摞：流派条，再上面是增益 */
  private stack(rows: number) { const k = this.L.k, y = this.v.h - this.L.str.y; this.buffs.style.bottom = `${(y + (rows ? 92 + rows * 25 : 88) * k).toFixed(1)}px`; } // 不走带记忆的 sty：place() 会先把 bottom 清成 auto
  /** Remix 的 riff：最近弹出的动作排成一行，凑到一半的那首后面几格画成空心 */
  private score(s: FightState) {
    const key = s.notes.join(''); if (key === this.keys.no) return; this.keys.no = key; const n = s.notes; let best: SongDef | null = null, k = 0; for (const g of this.songs) for (let j = g.seq.length - 1; j >= 2 && j > k; j--) if (n.length >= j && g.seq.slice(0, j).every((x, i) => x === n[n.length - j + i])) { best = g; k = j; break; }
    empty(this.riff); const tail = best ? n.slice(-k) : n.slice(-5); cls(this.riff, 'idle', !best || k < 2); tail.forEach((x, i) => this.riff.append(h('span', { class: i === tail.length - 1 ? 'nw' : '' }, gl(ACT_ICON[x])))); if (best) { for (const x of best.seq.slice(k)) this.riff.append(h('span.to', null, gl(ACT_ICON[x as Note]))); this.riff.append(h('b.lb', null, best.name)); }
  }

  // ───── 事件 → 反馈 ─────
  private event(e: FightEvent, s: FightState, pts: FightPts) {
    const j = this.judge, P = this.prompt, S = this.string, Q = this.L.safe, k = this.L.k, tc = this.touch, at = P.a > 0.05 ? { x: P.x, y: P.y } : { x: clamp(this.lastPt[0] + 128 * k, Q.l, Q.r), y: clamp(this.lastPt[1], Q.t, Q.b) }, mid = { x: this.v.w / 2, y: 150 * k };
    switch (e.k) {
      case 'tell': this.soon = false; this.faked = !!e.fake; j.makeRoom(); break;
      case 'counter': { P.done(e.grade !== 'miss'); const tech = this.faked ? 'doubt' : e.tech; this.miss.set(e.tech, e.grade === 'miss' ? (this.miss.get(e.tech) ?? 0) + 1 : 0); if (e.grade === 'miss') j.grade(this.soon ? 'soon' : 'late', at, '', P.side, k); else j.grade(e.grade, at, TECH_INFO[tech].name, P.side, k); if (e.grade === 'perfect') { S.flashOf(C.sun, 0.7); tc.buzz(18); } this.soon = false; break; }
      case 'beat': if (e.grade !== 'miss') { S.strike(e.grade === 'perfect' ? 0.8 : 0.5); tc.buzz(8); } else { const b = s.move?.beats?.[e.i]; S.pop(b && s.move!.t < b.at ? t('TOO SOON|~judge') : t('TOO LATE|~judge'), C.coral); } break;
      case 'strike': { S.strike(e.hit ? 1 : 0.6, e.hit); const m = s.move; if (!e.hit && m?.phase === 'act' && m.hitAt !== undefined && m.t < m.hitAt - m.window * 0.5) this.soon = true; break; }
      case 'early': j.small(t('CALLED IT!|~judge'), at, 'volt', -78 * k); break; case 'string': if (e.ok) j.small(t('FULL SET!'), at, 'sun', 78 * k); break;
      case 'break': j.break({ x: this.lastPt[0], y: this.lastPt[1] }, { x: P.a > 0.05 ? P.x : at.x, y: (P.a > 0.05 ? P.y : at.y) - 104 * k }); this.nameT = 0; replay(this.bar, 'burst'); tc.buzz([20, 30, 40]); break; case 'breakEnd': replay(this.bar, 'refill'); break;
      case 'stage': if (e.stage > 1) j.verse(e.stage === 2 ? t('VERSE 2') : t('VERSE 3'), mid); replay(this.bar, 'rage'); break;
      case 'hurt': if (e.v >= 2) { S.hurt(e.v); this.hpT = 0.5; if (e.src === 'miss' || e.src === 'crash' || e.v >= 8) { j.vignette(e.v); this.delta(-e.v); tc.buzz(40); } } break; case 'heal': if (e.v >= 1.5) { S.heal(); this.delta(e.v); } break;
      case 'dmg': { this.lagT = 0.35; this.nameT = Math.min(this.nameT, 0.2); const f = e.v / Math.max(1, s.fish.staminaMax); if (f > 0.035 || e.crit) { this.nameT = 0; /* 数字就跳在名字那一行 */ cls(this.bar, 'hitn', true); txt(this.hit, `-${num(e.v)}`); sty(this.hit, 'left', `${(clamp(s.fish.stamina / s.fish.staminaMax) * 100).toFixed(0)}%`); cls(this.hit, 'crit', !!e.crit); replay(this.hit, 'go'); } break; }
      case 'note': S.note(e.n); break; case 'song': j.song(e.name, { x: (this.L.str.x0 + this.L.str.x1) / 2, y: this.L.str.y - (this.v.short ? 84 : 122) * k }); replay(this.riff, 'sung'); break;
      case 'nojin': this.skills.deny(e.slot); tc.buzz(20); break; case 'skill': { const d = this.skills.cast(e.slot); if (e.slot === 5 && d) j.small(d.name, mid, 'volt', 0); break; }
      case 'mood': j.small(MOOD[e.mood][1], { x: this.lastPt[0], y: this.lastPt[1] }, 'foam', -96 * k); break; case 'crash': if (e.who === 'boat') { j.vignette(20); j.small(t('CRUNCH!'), at, 'bad'); } break;
      case 'baitStart': j.small(t('LIVE ON AIR'), { x: mid.x, y: this.L.str.y - 96 * k }, 'aqua', 0); break; case 'baitStolen': j.small(t('BAIT STOLEN'), { x: pts.fish[0], y: pts.fish[1] }, 'bad'); break;
      case 'bite': if (e.state === 'nibble') S.pluck(0.7, 5); else if (e.state === 'take') { S.pluck(0.6, 14); tc.buzz(60); } else if (e.state === 'perfect') j.grade('perfect', at, '', P.side, k); else if (e.state === 'late') j.grade('late', at, '', P.side, k); else if (e.state === 'early') j.grade('soon', at, '', P.side, k); break;
      case 'end': this.endK = e.outcome; this.endT = e.outcome === 'snapped' ? 0.5 : 0.15; if (e.outcome === 'snapped') S.snap(); break;
    }
  }
  private delta(v: number) { txt(this.hpD, `${v > 0 ? '+' : ''}${Math.round(v)}`); cls(this.hpD, 'up', v > 0); replay(this.hpD, 'go'); if (v < 0) replay(this.line, 'jolt'); }
}
