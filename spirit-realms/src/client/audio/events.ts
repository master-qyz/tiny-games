/** 事件 → 声音：战斗特效、捕捉、成长、采集、单位动静（叫声/脚步），并估算战斗强度供音乐使用。 */
import type { Element } from '../../shared/types';
import type { FxEvent } from '../../shared/protocol';
import type { Ctx } from '../contract';
import type { CEnt } from '../state';
import { ATTACH_BEASTS, type Verb } from '../../shared/data/attach';
import { yardReaction } from '../input/array';
import { getNode, getSpecies } from '../../shared/data';
import { groundAt } from '../../shared/physics';
import { clamp } from '../../shared/math';
import { RISE } from '../../shared/constants';
import type { PlayOpt, Sfx } from './sfx';
import { NODE_OF, SHAPE_OF, SPECIAL, STEP_OF, SWING_OF } from './recipes';

const knockSound: Record<Verb, string> = {
  rain: 'water', zap: 'elhit:thunder', heat: 'elhit:fire', slam: 'elhit:rock', reap: 'harvest', pull: 'dodge',
};
type Op = Extract<FxEvent, { f: 'op' }>;
const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);
interface Seen { sp?: string; k: string; at: number }
export class Events {
  /** 战斗热度 0..1 与首领 */
  heat = 0; boss: CEnt | null = null; foes = 0;
  private proj = new Map<number, { el: Element; z: number }>(); private seen = new Map<number, Seen>(); private hitN = new Map<number, { k: string; at: number }>(); private mood = new Map<number, string>(); private cryAt = new Map<number, number>(); private near: CEnt[] = []; private stride = new Map<number, number>(); private scanT = 0; private stepT = 0; private calm = 9; private swim = 0; private lvAt = 0;
  constructor(readonly c: Ctx, readonly s: Sfx) {
    const st = c.store;
    st.on('del', e => { const r = this.hitN.get(e.id); if (r && st.now() - r.at < 1.5) this.at('break:' + r.k, e.x, e.y, e.z); this.hitN.delete(e.id); this.seen.set(e.id, { sp: e.v.sp, k: e.v.k, at: st.now() }); if (this.seen.size > 120) for (const [k, v] of this.seen) if (st.now() - v.at > 4) this.seen.delete(k); this.mood.delete(e.id); this.cryAt.delete(e.id); this.stride.delete(e.id); });
    st.on('upd', e => {
      const v = e.v, o = this.mood.get(e.id); if (v.k === 'node' && v.hpp !== undefined && v.hpp <= 0) { const r = this.hitN.get(e.id); if (r) { this.hitN.delete(e.id); this.at('break:' + r.k, e.x, e.y, e.z); } }
      if (v.mood === o || v.k !== 'beast') return; this.mood.set(e.id, v.mood ?? 'idle'); if (v.sp && o !== undefined && (v.mood === 'angry' || v.mood === 'happy' || (v.mood === 'flee' && o !== 'angry'))) this.cry(e, v.mood === 'angry' ? 'angry' : v.mood === 'flee' ? 'hurt' : 'happy', 0.85, 2.5);
    });
    st.on('loot', () => this.s.play('pickup', { vol: 0.8, gap: 0.14 })); st.on('realmEnd', r => this.s.play(r.ok ? 'victory' : 'defeat', { prio: 3 }));
    st.on('world', () => { this.proj.clear(); this.seen.clear(); this.hitN.clear(); this.mood.clear(); this.cryAt.clear(); this.stride.clear(); this.near = []; this.heat = 0; this.boss = null; });
  }
  private at(k: string, x: number, y: number, z: number, vol = 1, o: PlayOpt = {}) { this.s.play(k, { x, y, z, vol, ...o }); }
  /** 某单位发声（带个体冷却） */
  cry(e: CEnt, mood: string, vol = 1, cd = 0.6) { if (!e.v.sp) return; const t = this.c.store.now(); if (t - (this.cryAt.get(e.id) ?? -99) < cd) return; this.cryAt.set(e.id, t); this.at(`cry:${e.v.sp}:${mood}`, e.x, e.y, e.z, vol * (e.v.boss ? 1.2 : 1), { prio: e.v.boss ? 2 : 0 }); }
  private sp(id: number) { return this.c.store.ents.get(id)?.v.sp ?? this.seen.get(id)?.sp; }
  private elOf(e: CEnt | undefined, slot?: string): Element | undefined { const v = e?.v; if (!v) return; const g = v.gear as Record<string, string> | undefined; return getSpecies((v.k === 'beast' ? v.sp : slot === 'ult' ? v.ult : slot && g?.[slot]) ?? '')?.element; }
  private hot(k: number) { this.heat = Math.min(1, this.heat + k); this.calm = 0; }

  fx(e: FxEvent) {
    const st = this.c.store, me = st.you;
    switch (e.f) {
      case 'follow':
        if (e.stage === 'impact') { this.at('crit', e.x, e.y, e.z, 1.25, { prio: 3 }); this.at('land', e.x, e.y, e.z, 1.2, { prio: 2 }); }
        else if (e.stage === 'start' && e.slot === 'wing' && e.action === 'jump') this.at('dodge', e.x, e.y, e.z, 1.2);
        else this.at('swing:blade', e.x, e.y, e.z, 0.85);
        return;
      case 'knock': {
        const verb = ATTACH_BEASTS[e.sp]?.verb;
        if (verb) this.at(knockSound[verb], e.x, e.y, e.z, e.n === 0 ? .73 : .39, { gap: .16 });
        return;
      }
      case 'op': return this.op(e);
      case 'projEnd': { const p = this.proj.get(e.id); this.proj.delete(e.id); if (e.hit) this.at(`op:projhit:${p?.el ?? 'rock'}:${p?.z ?? 0}`, e.x, e.y, e.z, p ? 0.85 : 0.4); return; }
      case 'end': return this.s.stopTag(e.id);
      case 'cast': {
        const s = st.ents.get(e.src); if (!s) return; const v = s.v, mine = e.src === me, p: PlayOpt = { prio: mine ? 1 : 0 };
        if (v.k === 'beast') { if (e.dur > 0.2 && Math.random() < (v.boss ? 0.75 : 0.3)) this.cry(s, 'angry', 0.8, v.boss ? 3.5 : 5); if (e.dur > 0.5) { const el = this.elOf(s); if (el) this.at('charge:' + el, s.x, s.y, s.z, 0.8); } return; }
        if (e.key === 'attack' || e.key === 'basic') { const kind = getSpecies(v.gear?.weapon ?? '')?.forms.weapon.kind; this.at('swing:' + (SWING_OF[kind ?? ''] ?? 'soft'), s.x, s.y, s.z, mine ? 0.9 : 0.6, p); return; }
        const el = this.elOf(s, e.key === 'combo' ? 'weapon' : e.key); if (el && e.dur > 0.22) this.at('charge:' + el, s.x, s.y, s.z, mine ? 0.8 : 0.5, p); return;
      }
      case 'tele': { const m = st.me, s = st.ents.get(e.src); if (s && s.v.faction === 'player') return; if (Math.hypot(e.x - m.x, e.z - m.z) < e.size + 5) this.at('warn', e.x, e.y, e.z, 0.9); return; }
      case 'dmg': {
        const mine = e.src === me, self = e.id === me, t = st.ents.get(e.id), o: PlayOpt = { prio: self || mine ? 1 : 0 }, k = self || mine ? 1 : 0.5;
        if (e.heal) { if (e.n > 0) this.at('healtick', e.x, e.y, e.z, self ? 0.9 : 0.4, o); return; }
        if (!e.n) { this.at('miss', e.x, e.y, e.z, k, o); return; } if (self) { const mx = st.vit.value?.maxHp ?? 100; this.at('hurt', e.x, e.y, e.z, clamp(0.45 + e.n / mx * 3, 0.45, 1.15), { prio: 2 }); this.hot(0.2); return; }
        if (mine || t?.v.owner === me) this.hot(e.crit ? 0.14 : 0.09); if (e.crit) this.at('crit', e.x, e.y, e.z, k, o); else this.at('hit', e.x, e.y, e.z, k * 0.9, o); if (e.el) this.at('elhit:' + e.el, e.x, e.y, e.z, k * (e.crit ? 0.8 : 0.55), o); if (t?.v.k === 'beast' && Math.random() < 0.13) this.cry(t, 'hurt', 0.8, 2.2); return;
      }
      case 'reaction': if (yardReaction(st, e)) { this.at('land', e.x, e.y, e.z, 1.45, { prio: 2 }); return; } this.at('reaction:' + e.r, e.x, e.y, e.z, 1, { prio: 1 }); return;
      case 'hitNode': { const t = st.ents.get(e.id); if (!t) return; const kind = t.v.k === 'bld' ? 'tree' : NODE_OF[getNode(t.v.def ?? '')?.kind ?? 'rock'] ?? 'rock'; this.at('node:' + kind, t.x, t.y, t.z, 0.9, { prio: 0.5 }); if (e.el) this.at('elhit:' + e.el, t.x, t.y, t.z, 0.3); if (t.v.k === 'node') { this.hitN.set(e.id, { k: kind, at: st.now() }); if (this.hitN.size > 60) this.hitN.delete(this.hitN.keys().next().value!); } return; }
      case 'capture': {
        const o: PlayOpt = { prio: e.src === me ? 2 : 0.5 }, v = e.src === me ? 1 : 0.6, sp = this.sp(e.id); if (e.stage === 'throw') return this.at('cap_throw', e.x, e.y, e.z, v, o); if (e.stage === 'shake') return this.at('shake:' + clamp(num(e.n, 1), 0, 4), e.x, e.y, e.z, v, o);
        const ok = e.stage === 'ok'; this.at(ok ? 'cap_ok' : 'cap_fail', e.x, e.y, e.z, v, o); if (ok && e.src === me) this.duck(0.45, 1.8); if (sp) this.at(`cry:${sp}:${ok ? 'happy' : 'angry'}`, e.x, e.y, e.z, v, { ...o, delay: ok ? 0.75 : 0.2 }); return;
      }
      case 'morph': { const s = st.ents.get(e.src), p = s ?? st.me, el = e.sp ? getSpecies(e.sp)?.element : undefined, act = e.slot === 'weapon' || e.slot === 'armor' || e.slot === 'wing' || e.slot === 'relic', v = e.src === me ? 0.9 : 0.5; if (el) this.at(`morph:${el}:${act ? e.slot : 'core'}`, p.x, p.y, p.z, act ? v : v * 0.6, { gap: 0.12 }); else this.at('morph_off', p.x, p.y, p.z, v * 0.8, { gap: 0.2 }); return; }
      case 'ult': { const s = st.ents.get(e.src), p = s ?? st.me, el = e.sp ? getSpecies(e.sp)?.element : undefined; if (!el) return this.at('ult_off', p.x, p.y, p.z, 0.9); const t0 = e.at ?? 0, v = e.src === me ? 1 : 0.8; if (!t0) this.at('ult:' + el, p.x, p.y, p.z, v, { prio: 2 }); this.at('ultopen:' + el, p.x, p.y, p.z, v, { delay: RISE.open + 0.05 - t0, prio: 2 }); this.at('ultland:' + el, p.x, p.y, p.z, v, { delay: RISE.land - t0, prio: 2 }); this.at(`cry:${e.sp}:roar`, p.x, p.y, p.z, 0.7, { delay: RISE.land + 0.06 - t0, prio: 2 }); if (e.src === me) { this.duck(0.5, 1.6); this.hot(0.4); } return; }
      case 'die': { const t = st.ents.get(e.id), sp = t?.v.sp ?? this.seen.get(e.id)?.sp, k = t?.v.k ?? this.seen.get(e.id)?.k; if (k === 'bld') return this.at('demolish', e.x, e.y, e.z); if (sp && k === 'beast') this.at(`cry:${sp}:die`, e.x, e.y, e.z, 0.9, { prio: 1 }); this.at('die', e.x, e.y, e.z, 0.7); return; }
      case 'level': { const t = st.ents.get(e.id); if (e.id === me) { this.levelUp(); return; } if (t) this.at('level', t.x, t.y, t.z, 0.4); return; }
      case 'sfx': {
        if (e.s === 'roar') { let b: CEnt | null = null, bd = 16; for (const t of st.ents.values()) if (t.v.sp && t.v.k === 'beast') { const d = Math.hypot(t.x - num(e.x), t.z - num(e.z)) - (t.v.boss ? 8 : 0); if (d < bd) { bd = d; b = t; } } this.duck(0.5, 1.8); if (b) return this.at(`cry:${b.v.sp}:roar`, b.x, b.y, b.z, 1, { prio: 3 }); }
        if (e.s === 'victory') this.duck(0.12, 4.6); if (e.s === 'realm_collapse' || e.s === 'realm_shrink') this.duck(0.4, 2.4); if (e.x === undefined || e.z === undefined) this.s.play(e.s, { prio: 2 }); else this.at(e.s, e.x, num(e.y), e.z, 1, { prio: 1 }); return;
      }
      case 'emote': { const t = st.ents.get(e.id); if (t) this.at('emote', t.x, t.y, t.z); return; }
      case 'mark': this.at(e.kind === 'chest' || e.kind === 'lock' || e.kind === 'ore' || e.kind === 'exit' ? 'revealmark' : 'mark', e.x, e.y, e.z, 0.8, { dist: 0 }); return;
      case 'magic': this.at(e.s, e.x, e.y, e.z, e.s === 'work' ? 0.6 : 0.95); return;
      case 'text': return;
    }
  }
  duck: (k: number, dur: number) => void = () => {};
  levelUp() { const t = this.c.store.now(); if (t - this.lvAt < 1.5) return; this.lvAt = t; this.duck(0.35, 2.4); this.s.play('level', { prio: 3 }); }

  private op(e: Op) {
    const st = this.c.store, p = e.p, mine = e.src === st.you, own = mine || st.ents.get(e.src)?.v.owner === st.you, o: PlayOpt = { prio: mine ? 1 : own ? 0.5 : 0 }, V = (mine ? 1 : own ? 0.75 : 0.85), r = num(p.radius, 2), play = (k: string, z: number, v = 1, x = o) => this.at(`op:${k}:${e.el}:${z}`, e.x, e.y, e.z, V * v, x), size = (a: number, b: number, v: number) => (v > b ? 2 : v > a ? 1 : 0);
    const shp = e.shape ? SHAPE_OF[e.shape] : undefined;
    switch (e.op) {
      case 'melee': play('melee', size(2.9, 4.6, num(p.reach, 2.5)), num(p.i) ? 0.8 : 1); if (shp && !num(p.i)) this.at('shape:' + shp, e.x, e.y, e.z, V * 0.5, o); return;
      case 'proj': { const z = size(0.45, 0.85, r === 2 ? 0.3 : r); if (e.id) { this.proj.set(e.id, { el: e.el, z }); if (this.proj.size > 260) this.proj.delete(this.proj.keys().next().value!); } if (p.redir) return; const v = 1 / Math.sqrt(Math.max(1, num(p.n, 1)) ** 0.5); if (p.pattern === 'rain') { this.at('shape:fall', e.x, st.me.y, e.z, V * 0.7 * v, { ...o, gap: 0.12 }); return; } play('proj', z, v); if (shp) this.at('shape:' + shp, e.x, e.y, e.z, V * 0.6 * v, o); return; }
      case 'beam': play('beam', size(1, 2.1, num(p.dur, 1)), 1, { ...o, tag: e.id }); return;
      case 'nova': if (p.env) return; if (p.facility) return this.at('work', e.x, e.y, e.z, 0.5); if (p.heal) return this.at('heal', e.x, e.y, e.z, V, o); play('nova', size(3.2, 6, r)); return;
      case 'zone': if (p.heal) this.at('heal', e.x, e.y, e.z, V * 0.8, o); play('zone', size(3, 6, num(p.dur, 3)), p.heal ? 0.5 : 1, { ...o, tag: e.id }); return;
      case 'orbit': return play('orbit', 0, 1, { ...o, tag: e.id }); case 'chain': return play('chain', size(3, 5, num(p.n, 3)));
      case 'blink': play('blink', 0); return; case 'trap': case 'dash': case 'launch': case 'buff': case 'summon': case 'platform': return play(e.op, 1);
      case 'wall': return play('wall', 1); case 'special': { const id = String(p.id ?? ''); this.at(SPECIAL[id] ?? id, e.x, e.y, e.z, V, o); return; }
    }
  }

  /** 地表质感：建筑/构件上为木石，水中溅水，其余按生物群系 */
  surface(x: number, y: number, z: number): string { const w = this.c.store.info; if (!w) return 'grass'; const t = w.terrain, h = t.height(x, z); if (t.water !== null && y < t.water - 0.05) return 'water'; if (y - h > 0.3 && groundAt(t, w.cols, x, z, y) - h > 0.3) return w.def.id === 'gear' ? 'metal' : w.def.id === 'tomb' || t.biome(x, z) === 'rock' ? 'rock' : 'wood'; if (w.def.id === 'maw') return 'flesh'; return STEP_OF[t.biome(x, z)] ?? 'grass'; }

  update(dt: number) {
    const st = this.c.store, m = st.me, now = st.now(); this.calm += dt; if (this.calm > 2.2) this.heat = Math.max(0, this.heat - dt * 0.14); if (!st.info) { this.heat = 0; this.boss = null; return; }
    if ((this.scanT -= dt) <= 0) { // 2Hz：近处单位、敌意、首领
      this.scanT = 0.5; this.near.length = 0; let foes = 0, boss: CEnt | null = null; for (const e of st.ents.values()) { const v = e.v, k = v.k; if (k !== 'beast' && k !== 'player' && k !== 'raider' && k !== 'npc') continue; const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < 26 && e.id !== st.you) this.near.push(e); if (v.faction === 'player' || v.faction === 'neutral' || e.anim === 'dead' || v.mood === 'sleep') continue; if (v.boss) { if (d < 62 && (v.mood === 'angry' || (e.hpr < 0.999 && e.hpr > 0 && d < 45))) boss = e; } else if (d < 24 && v.mood === 'angry') foes++; }
      this.boss = boss; this.foes = foes; const l = this.near.filter(e => e.v.sp && e.v.k === 'beast' && e.v.mood !== 'sleep'); // 零星的低鸣：野生灵兽与自家随行
      if (l.length && Math.random() < 0.09) { const e = l[Math.floor(Math.random() * l.length)], own = e.v.owner === st.you; this.cry(e, own ? (Math.random() < 0.5 ? 'happy' : 'call') : e.v.mood === 'angry' ? 'angry' : 'idle', own ? 0.4 : 0.55, own ? 24 : 12); }
    }
    if ((this.stepT -= dt) <= 0) { // 10Hz：他人脚步
      const el = 0.1 - this.stepT; this.stepT = 0.1; for (const e of this.near) { if (e.speed < 0.9 || (e.anim !== 'walk' && e.anim !== 'run')) continue; const sp = e.v.sp ? getSpecies(e.v.sp) : undefined, z = sp ? sp.body.size * (e.v.scale ?? 1) : 1.7; if (sp && (sp.body.hover || z < 0.95)) continue; const s = (this.stride.get(e.id) ?? 0) + e.speed * Math.min(el, 0.2), need = z > 3 ? z * 0.9 : sp ? 1.5 + z * 0.35 : 0.64 + e.speed * 0.172; if (s < need) { this.stride.set(e.id, s); continue; } this.stride.set(e.id, 0); const f = this.surface(e.x, e.y, e.z); if (z > 3) this.at('stomp:' + f, e.x, e.y, e.z, clamp(z / 6, 0.5, 1.1)); else this.at('step:' + f, e.x, e.y, e.z, sp ? 0.35 * z : 0.55, { prio: 0 }); }
      const self = st.ents.get(st.you); if (self?.anim === 'swim') { this.swim += self.speed * el + el * 0.5; if (this.swim > 2.1) { this.swim = 0; this.s.play('swim', { vol: 0.8 }); } } if (now % 5 < 0.1 && this.stride.size > 80) this.stride.clear();
    }
  }
  /** 综合战斗强度 0..1 */
  get fighting() { return this.foes > 0 || this.calm <= 0.25; }
  get intensity() { const f = this.foes ? 0.34 + 0.12 * Math.min(4, this.foes) : 0; return clamp(Math.max(this.heat, f), 0, 1); }
}
