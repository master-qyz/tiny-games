// 搏鱼 HUD 的回放页：dev/ui.html?view=replay  （也可单看一段：&clip=lean&at=1.2&shot=1）
// clip   十六种手法的 id，加 -bad 演失手；另有 bite zones break live landing snap stage titan combo low legend（名鱼的规矩与量表） coach（连错两次后幽灵拇指代演）
// r=     九片海之一   hour=noon|sunset|night   touch=1 lefty=1 …（通用参数见 ui.ts）
// 键     左右换段，上下换海，空格暂停，H 收起这一条；__contrast() 查对比度，__perf(n) 量每帧耗时
import type { FightEvent, FightState, PredatorShadow } from '../src/sim/fight/api';
import type { Loadout } from '../src/sim/fight/api';
import type { Pt, UiApi } from '../src/ui/api';
import { TECH_INFO, type RegionId, type Tech } from '../src/core/types';
import { MOVES } from '../src/data/moves';
import { REGIONS, REGION_LIST } from '../src/data/regions';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { clamp, lerp } from '../src/core/math';
import { Script } from '../src/ui/hud-demo';
import { setSea } from '../src/ui/theme';
import { h } from '../src/ui/dom';

const TECHS = Object.keys(TECH_INFO) as Tech[];
interface Shot { len: number; sp?: string; moves?: string[]; good?: boolean; /** 两招之间隔几秒 */ gap?: number; /** 时间线：每帧改状态、补事件。返回额外的屏幕点 */ run?: (s: FightState, t: number, dt: number, ev: FightEvent[]) => void; script?: boolean; init?: (s: FightState) => void }
const byTech = (t: Tech) => (t === 'doubt' ? 'falsecue' : MOVES.find((m) => m.tech === t)!.id), once = () => { const done = new Set<string>(); return (k: string, on: boolean, f: () => void) => { if (on && !done.has(k)) { done.add(k); f(); } }; };
const Z = (T: number): FightState['line']['zone'] => (T < 0.15 ? 'slack' : T < 0.4 ? 'loose' : T <= 0.8 ? 'sweet' : T <= 1 ? 'red' : 'over');
const ease = (s: FightState, T: number, dt: number, vib = 0.4) => { s.t += dt; s.line.tension += (T - s.line.tension) * (1 - Math.exp(-7 * dt)); s.line.zone = Z(s.line.tension); s.line.vib = vib; };
const shadow = (s: FightState, i: number, o: PredatorShadow['odds']): PredatorShadow => { const sp = SPECIES[14 + i * 9] ?? SPECIES[i]!; return { inst: { ...s.fish.inst, uid: 'p' + i, sp: sp.id, len: sp.len[1], tier: (2 + i * 2) as 2 }, sp, x: 0, y: -2, z: -10, interest: 0.3, gape: 0, odds: o }; };

export const CLIPS: Record<string, () => Shot> = {
  ...Object.fromEntries(TECHS.flatMap((t) => [[t, () => ({ len: 6.2, moves: [byTech(t)], script: true })], [t + '-bad', () => ({ len: 6.2, moves: [byTech(t)], script: true, good: false })]])),
  bite: () => { const o = once(); return { len: 6, init: (s) => { s.phase = 'bite'; s.fish.hooked = false; s.bite = { t: 0, state: 'wait', nibbles: 0, takeAt: 3, motif: s.fish.sp.motif } as never; }, run: (s, t, dt, ev) => { ease(s, 0.3, dt, 0.1); const b = s.bite as { state: string }; if (t > 1) b.state = 'nibble'; if (t > 3) b.state = 'take'; o('n', t > 1, () => ev.push({ k: 'bite', state: 'nibble' })); o('k', t > 3, () => ev.push({ k: 'bite', state: 'take' })); if (t > 3.6) { s.phase = 'fight'; s.fish.hooked = true; } o('h', t > 3.6, () => ev.push({ k: 'bite', state: 'perfect' })); } }; },
  zones: () => ({ len: 10, run: (s, t, dt) => ease(s, [0.07, 0.3, 0.62, 0.92, 1.14][Math.min(4, Math.floor(t / 2))]!, dt, 0.5) }),
  break: () => { const o = once(); return { len: 6, run: (s, t, dt, ev) => { ease(s, 0.6, dt, 0.5); s.fish.posture = Math.max(0, 40 - t * 40); if (t > 1 && t < 5) { s.phase = 'broken'; s.fish.posture = 0; s.broken = { t: t - 1, dur: 4 }; s.chain.ready = true; s.chain.hold = clamp((t - 3) / 1.5); s.line.reelSpeed = t > 1.6 && t < 3 ? 4 : 0; if (s.line.reelSpeed) s.fish.stamina -= dt * 160; } else if (t >= 5) { s.phase = 'fight'; s.broken = undefined; s.fish.posture = 100; s.chain.ready = false; } o('b', t > 1, () => ev.push({ k: 'break' })); o('d', t > 2, () => ev.push({ k: 'dmg', v: 160, src: 'reel', crit: true })); o('e', t > 5, () => ev.push({ k: 'breakEnd' })); } }; },
  live: () => { const o = once(); return { len: 9, init: (s) => { s.phase = 'baiting'; s.chain.predators = ([0, 2, 4] as const).map((q, i) => shadow(s, i, q)); s.chain.n = 2; s.chain.links = SPECIES.slice(3, 5).map((sp) => ({ inst: { ...s.fish.inst, sp: sp.id, uid: sp.id }, quality: 70 })) as never; }, run: (s, t, dt, ev) => { ease(s, 0.35, dt, 0.3); o('a', t > 0.02, () => ev.push({ k: 'baitStart' })); s.chain.predators.forEach((p, i) => { const a = i * 2.1 + t * 0.4, r = Math.max(3, 24 - t * (1.5 + i)); p.x = s.fish.x + r * Math.cos(a); p.z = s.fish.z + r * Math.sin(a); p.gape = i === 1 ? clamp((t - 4.5) / 2) : 0; }); } }; },
  landing: () => ({ len: 5, init: (s) => { s.phase = 'landing'; s.fish.stamina = 0; s.landing = { t: 0, dur: 1.1, hits: 0, need: 3, window: 0.16 }; }, run: (s, t, dt, ev) => { ease(s, 0.7, dt, 0.7); const l = s.landing!; l.t += dt; if (l.t > l.dur && l.hits < l.need) { l.t = 0; l.hits++; ev.push({ k: 'strike', hit: true, power: 1 }); if (l.hits === l.need) { s.phase = 'done'; s.outcome = 'landed'; ev.push({ k: 'end', outcome: 'landed' }); } } void t; } }),
  snap: () => { const o = once(); return { len: 6, run: (s, t, dt, ev) => { ease(s, lerp(0.6, 1.2, clamp(t / 2)), dt, 0.9); s.line.hp = t < 3.4 ? Math.max(2, 100 - Math.max(0, t - 0.6) * 36) : 0; if (Math.floor((t - dt) * 1.6) !== Math.floor(t * 1.6) && t > 0.8 && t < 3.4) ev.push({ k: 'hurt', v: 12, src: 'tension' }); o('x', t > 3.4, () => { s.phase = 'done'; s.outcome = 'snapped'; ev.push({ k: 'end', outcome: 'snapped' }); }); } }; },
  stage: () => { const o = once(); return { len: 5, run: (s, t, dt, ev) => { ease(s, 0.62, dt, 0.5); s.fish.stamina = lerp(760, 560, clamp(t / 2)); s.fish.stage = t > 1.6 ? 2 : 1; o('s', t > 1.6, () => ev.push({ k: 'stage', stage: 2 })); } }; },
  titan: () => { const o = once(); return { len: 10, sp: 'mossback', init: (s) => { const p = (x: number) => ({ hp: 100, max: 100, x, y: 0, z: 0, r: 4, on: true }); s.giant = { id: 'mossback', phase: 1, t: 0, d: {}, parts: { fin: p(-1), eye: { ...p(0), on: false }, tail: p(1) } }; s.fish.stamina = 1000; }, run: (s, t, dt, ev) => { ease(s, 0.66, dt, 0.6); const g = s.giant!; s.fish.stamina = lerp(1000, 420, clamp(t / 8)); g.parts.fin!.hp = Math.max(0, 100 - t * 22); g.parts.eye!.on = t > 4.6; if (t > 4) { g.phase = 2; s.fish.stage = 2; } g.say = t > 1 && t < 3.6 ? 'You again. Mind the trees.' : undefined; o('s', t > 4, () => ev.push({ k: 'stage', stage: 2 })); } }; },
  legend: () => ({ len: 10, moves: [byTech('oppose')], script: true, init: (s) => { s.named = { id: 'nm_sunny_1', t: 0, gauges: [{ id: 'a', label: 'Verses', style: 'pips', v: 0, max: 5 }, { id: 'b', label: 'Your turn', style: 'turn', v: 0, max: 2, chars: ['YOU', 'IT'] }, { id: 'c', label: 'Wide awake', style: 'bar', v: 0, max: 1 }], marks: [], echoes: [], d: {} }; }, run: (s, t) => { const n = s.named!, g = n.gauges; g[0]!.v = Math.min(5, Math.floor(t)); g[1]!.v = Math.floor(t) % 2; g[2]!.v = clamp(t / 5); g[2]!.warn = t > 4.5; n.say = t > 2 ? 'Your turn. Copy what it just did.' : ''; } }),
  coach: () => ({ len: 24, moves: [byTech('oppose')], gap: 0.8, script: true, good: false }),
  combo: () => ({ len: 24, gap: 1.2, moves: ['oppose', 'pluck', 'arc', 'give'].map((t) => byTech(t as Tech)), script: true, init: (s) => { s.combo = 11; } }),
  low: () => ({ len: 6, moves: [byTech('hoist')], script: true, init: (s) => { s.line.hp = 22; s.line.hook = 62; s.buffs = [{ id: 'heat', name: 'Hot Reel', stacks: 1, max: 1, t: 1, dur: 8, bad: true }]; } }),
};
const NAMES = Object.keys(CLIPS), SEAS = REGION_LIST.map((r) => r.id);
const mix = (a: string, b: string, k: number) => { const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i]!, k)).toString(16).padStart(2, '0')).join(''); };
/** 一片海在三个时辰的四段底色：天顶、天边、近浅海、深海。只为查 HUD 读不读得清，不求像 */
export function seaBg(r: RegionId, hour: string): [string, string, string, string] { const p = REGIONS[r].pal, q: [string, string, string, string] = [p.zenith, p.horizon, p.shallow, p.deep]; return hour === 'sunset' ? [mix(q[0], '#ff7a4a', 0.35), mix(q[1], '#ffd08a', 0.6), mix(q[2], '#ffb27a', 0.35), mix(q[3], '#5a2a50', 0.3)] : hour === 'night' ? (q.map((c, i) => mix(c, '#050b1c', [0.8, 0.62, 0.7, 0.82][i]!)) as typeof q) : q; }

interface Host { ui: UiApi; lo: Loadout; bare: boolean; q: (k: string, d?: string) => string; paint: (f: Pt | null, len: number, bg: [string, string, string, string]) => void; look: (id: string) => void }
export function replay(o: Host): (dt: number) => void {
  let i = Math.max(0, NAMES.indexOf(o.q('clip', 'oppose'))), sea = Math.max(0, SEAS.indexOf(o.q('r', 'sunny') as RegionId)), t = 0, sc!: Script, c!: Shot, paused = false, hour = o.q('hour', 'noon'), T = 0; const auto = !o.q('clip'), bar = h('div', { style: 'position:absolute;left:0;right:0;top:0;z-index:60;padding:6px 12px;font:700 14px/1.4 sans-serif;color:#fff;background:#071427cc;pointer-events:none' });
  const load = () => {
    t = 0; c = CLIPS[NAMES[i]!]!(); sc = new Script(c.moves ?? [], { good: c.good ?? true, sp: c.sp ?? 'mahi', gap: c.gap ?? 9 }); const s = sc.s; s.region = SEAS[sea]!; s.jin = 62; s.fish.inst.mood = 'ao'; s.cds = o.lo.actives.map((_, j) => ({ t: j === 1 ? 4.2 : 0, dur: 9 })); if (o.lo.ult) s.cds.push({ t: 0, dur: 40 }); s.hint = { move: byTech('unwind'), p: 0.7 }; c.init?.(s); o.look(s.fish.inst.sp); o.ui.fightStart({ loadout: o.lo, known: 5 }); setSea(document.querySelector('.hw') as HTMLElement, SEAS[sea]!);
    bar.textContent = `${i + 1}/${NAMES.length}  ${NAMES[i]}${TECH_INFO[NAMES[i] as Tech] ? ' · ' + TECH_INFO[NAMES[i] as Tech].name : ''}   ·   ${REGIONS[SEAS[sea]!].name}, ${hour}   ·   \u2190\u2192 clip  \u2191\u2193 sea  T hour  Space pause  H hide`;
  };
  o.ui.mode('fight'); if (!o.bare) { o.ui.root.append(bar); addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'ArrowRight') i = (i + 1) % NAMES.length; else if (e.key === 'ArrowLeft') i = (i + NAMES.length - 1) % NAMES.length; else if (e.key === 'ArrowDown') sea = (sea + 1) % 9; else if (e.key === 'ArrowUp') sea = (sea + 8) % 9; else if (e.key === 't') hour = ({ noon: 'sunset', sunset: 'night', night: 'noon' } as Record<string, string>)[hour]!; else if (e.key === ' ') { paused = !paused; return; } else if (e.key === 'h') { bar.hidden = !bar.hidden; return; } else return; load(); }); } load();
  (globalThis as unknown as Record<string, unknown>).__sm = () => sc.s.move; // 截图脚本按招式的相位找时刻
  // 截图用：推进 n 帧，把其间冒出来的动画定在第 ms 毫秒（BREAK、判定字这种一闪而过的东西才拍得到）
  (globalThis as unknown as Record<string, unknown>).__freeze = (n: number, ms: number) => { const w = globalThis as unknown as { setTimeout: unknown; __frames: (n: number) => void }; w.setTimeout = () => 0; w.__frames(n); for (const a of document.getAnimations()) { a.pause(); const d = a.effect?.getComputedTiming(), end = d?.iterations === Infinity ? 1e9 : Number(d?.endTime ?? 1e9); a.currentTime = Math.min(ms, end); } };
  return (dt) => {
    if (paused) dt = 0; t += dt; T += dt; if (t > c.len) { if (auto) i = (i + 1) % NAMES.length; load(); } const s = sc.s, ev: FightEvent[] = []; if (dt > 0) { if (c.script) ev.push(...sc.step(dt)); c.run?.(s, t, dt, ev); }
    const w = innerWidth, H = innerHeight, big = !!s.giant, x = w * (0.47 + 0.06 * Math.sin(T * 0.7)), y = H * (0.42 + 0.04 * Math.sin(T * 1.1)), f: Pt = [x, y, 1], half = clamp(60 * Math.sqrt(s.fish.inst.len), 45, 210);
    o.paint(s.phase === 'bite' ? null : f, s.fish.inst.len, seaBg(SEAS[sea]!, hour)); o.ui.fight(s, ev, { fish: f, head: [x, y - half * 0.42, 1], boat: [w / 2, H * 0.8, 1], tip: [w / 2, H * 0.7, 1], decoys: (s.move?.decoys ?? []).map((_, j) => [w * (0.32 + j * 0.12), H * (0.34 + 0.08 * (j % 2)), 1] as Pt), predators: s.chain.predators.map((_, j) => [w * (0.32 + j * 0.17), H * (0.5 + 0.07 * (j % 2)), 1] as Pt), ...(big ? { parts: { fin: [x - half * 0.7, y + half * 0.1, 1] as Pt, eye: [x - half * 1.1, y - 20, 1] as Pt, tail: [x + half * 0.9, y + 10, 1] as Pt }, ...(t > 6 ? { spot: [w * 0.22, H * 0.62, 1] as Pt } : {}) } : {}) }, dt);
  };
}

// ───── 对比度与耗时 ─────
type RGB = [number, number, number]; const lum = (c: RGB) => { const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, ratio = (a: RGB, b: RGB) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const parse = (s: string): [RGB, number] => { const m = /rgba?\(([^)]+)\)/.exec(s), n = m ? m[1]!.split(/[ ,/]+/).map(Number) : [0, 0, 0, 0]; return [[n[0]!, n[1]!, n[2]!], n[3] ?? 1]; }, hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB, over = (c: RGB, a: number, b: RGB): RGB => c.map((v, i) => v * a + b[i]! * (1 - a)) as RGB;
/** 画面上每段搏鱼文字，对九海三时辰四段底色（再加纯白）逐一算最坏对比；字压在自己的墨边或色块上 */
export function contrast(): string[] {
  const bgs: [string, RGB][] = [['white', [255, 255, 255]]]; for (const r of SEAS) for (const hr of ['noon', 'sunset', 'night']) seaBg(r, hr).forEach((c, i) => bgs.push([`${r}/${hr}/${i}`, hex(c)])); const out: string[] = [], seen = new Set<string>();
  for (const e of Array.from(document.querySelectorAll<HTMLElement>('.hud-fight *, .touch *'))) {
    const text = Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(''); if (!text || e instanceof SVGElement || !e.getBoundingClientRect().width || !e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) continue; const cs = getComputedStyle(e), col = parse(cs.color)[0]; let worst = 99, at = '';
    const layers: [RGB, number][] = []; for (let p: HTMLElement | null = e; p && !p.classList.contains('hw'); p = p.parentElement) { const b = parse(getComputedStyle(p).backgroundColor); if (b[1] > 0) layers.push(b); } if (parseFloat(cs.webkitTextStrokeWidth) > 1.5) layers.unshift(parse(cs.webkitTextStrokeColor)); const disc = e.closest('.f-dial, .t-strike, .t-wheel, .pr-n'); if (disc && !layers.length) layers.push([[7, 20, 39], disc.classList.contains('pr-n') ? 0.92 : disc.classList.contains('f-dial') ? 0.88 : 0.64]);
    for (const [n, b] of bgs) { let c = b; for (let i = layers.length - 1; i >= 0; i--) c = over(layers[i]![0], layers[i]![1], c); const r = ratio(col, c); if (r < worst) { worst = r; at = n; } } const k = `${e.className}|${text.slice(0, 14)}`; if (seen.has(k)) continue; seen.add(k); out.push(`${worst >= 4.5 ? 'ok ' : 'LOW'} ${worst.toFixed(1)} ${e.tagName.toLowerCase()}.${e.className} "${text.slice(0, 18)}" ${at}`);
  } return out.sort();
}
