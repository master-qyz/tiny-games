// 海上活物。一位看不见的导演：数着你多久没看到新鲜事，在前方视野里摆下一件；停船垂钓时收手，让海安静下来。
import { T, t } from '../i18n';
import { clamp, damp, dampAngle, lerp, smooth, TAU, wrapPi } from '../core/math';
import { Rng, hash } from '../core/rng';
import type { EnvState, RegionDef, RegionId, Species } from '../core/types';
import { REGIONS } from '../data/regions';
import { speciesIn } from '../data/species';
import type { LifeEnt, LifeEvent, LifeKind, LifeSimPlus } from './api';
import { bearing } from './sail';

interface Rule { /** 基础权重 */ w: number; /** 寿命秒 */ dur: [number, number]; r: number; /** 生成距离（米） */ at: [number, number]; max: number; /** 环境倍率，0 即不出现 */ env?(e: EnvState): number; reg?: Partial<Record<RegionId, number>>; /** 靠近多少米可互动 */ touch?: number; label?: string; /** 看见它的距离 */ see: number }
const night = (e: EnvState) => (e.slot === 'night' ? 1 : e.slot === 'dusk' || e.slot === 'dawn' ? 0.35 : 0);
export const LIFE: Record<LifeKind, Rule> = {
  birds: { w: 3, dur: [170, 260], r: 46, at: [180, 340], max: 2, see: 420, env: (e) => (e.slot === 'night' ? 0 : 1 - 0.7 * e.lightning), reg: { neon: 0, hush: 0, rustwater: 0.5 } },
  school: { w: 2.2, dur: [120, 220], r: 34, at: [90, 220], max: 3, see: 130, reg: { hush: 0.4 } },
  shadow: { w: 1.5, dur: [60, 110], r: 26, at: [70, 150], max: 1, see: 110, reg: { hush: 2.5, rustwater: 1.4 } },
  jumper: { w: 1.8, dur: [50, 90], r: 22, at: [80, 200], max: 2, see: 220, env: (e) => 1 - 0.5 * e.lightning, reg: { hush: 0.3 } },
  dolphins: { w: 1.1, dur: [90, 140], r: 18, at: [120, 200], max: 1, see: 200, env: (e) => 1 - e.lightning, reg: { neon: 0.8, aurora: 0.5, hush: 0, rustwater: 0.2, ember: 0.6 } },
  whale: { w: 0.5, dur: [130, 200], r: 40, at: [220, 380], max: 1, see: 460, touch: 42, label: t('Stop and listen'), reg: { aurora: 5, voltage: 1.6, stacks: 0, rustwater: 0.3, hush: 2, skysea: 3 } },
  bottle: { w: 1.1, dur: [220, 320], r: 3, at: [70, 170], max: 1, see: 90, touch: 12, label: t('Grab the bottle') },
  crate: { w: 1.2, dur: [220, 320], r: 4, at: [70, 180], max: 2, see: 110, touch: 13, label: t('Haul in the crate'), reg: { rustwater: 2.4, hush: 0.3, skysea: 0.6 }, env: (e) => 1 + 0.6 * e.lightning },
  mirage: { w: 0, dur: [150, 220], r: 30, at: [160, 240], max: 1, see: 230, touch: 24, label: t("See what's for sale"), env: (e) => smooth(0.35, 0.7, e.fog) },
  ghostship: { w: 0, dur: [120, 180], r: 26, at: [200, 320], max: 1, see: 300, touch: 26, label: t('Climb aboard'), env: (e) => night(e) * (0.4 + e.fog), reg: { rustwater: 1.6, hush: 0.25, neon: 0.2, sunny: 0.12, stacks: 0.4, ember: 0.2, voltage: 0.5, aurora: 0.4, skysea: 0.1 } },
  meteor: { w: 0, dur: [120, 170], r: 26, at: [220, 420], max: 1, see: 900, touch: 14, label: t('Scoop up the star'), env: (e) => night(e) * clamp(1 - e.cloud * 1.2 - e.fog), reg: { neon: 1.5, hush: 0.6, skysea: 0.5 } },
  waterspout: { w: 0, dur: [70, 120], r: 34, at: [220, 360], max: 1, see: 600, env: (e) => e.lightning, reg: { voltage: 1.6, hush: 0, skysea: 0.6 } },
  redtide: { w: 0.35, dur: [260, 380], r: 110, at: [200, 330], max: 1, see: 240, env: (e) => (e.slot === 'night' ? 0.4 : 1) * (e.rain > 0.3 ? 0.2 : 1), reg: { aurora: 0, hush: 0, skysea: 0, ember: 2, rustwater: 1.6 } },
  turtle: { w: 0.9, dur: [140, 220], r: 4, at: [80, 170], max: 1, see: 95, touch: 13, label: t('Say hi to the turtle'), env: (e) => 1 - 0.8 * e.lightning, reg: { aurora: 0, voltage: 0.3, hush: 0 } },
  glowbloom: { w: 0, dur: [200, 300], r: 70, at: [120, 240], max: 2, see: 330, env: (e) => night(e) * (1 - e.rain), reg: { neon: 2.4, aurora: 0.4, hush: 1.4 } },
};
/** 只在合适的天色天气里才有的，权重在这里补 */
const RAREW: Partial<Record<LifeKind, number>> = { mirage: 1.4, ghostship: 1.1, meteor: 0.9, waterspout: 1.8, glowbloom: 1.6 };
const KINDS = Object.keys(LIFE) as LifeKind[];
export const LIFE_NAME: Record<LifeKind, string> = { birds: t('Birds|~at sea'), school: t('School of Fish'), shadow: t('Big Shadow'), jumper: t('Jumping Fish'), dolphins: t('Dolphins|~at sea'), whale: t('Whale|~at sea'), bottle: t('Bottle|~at sea'), crate: t('Crate|~at sea'), mirage: t('The Afterparty'), ghostship: t('Empty Boat'), meteor: t('Fallen Star'), waterspout: t('Waterspout|~at sea'), redtide: t('Red Tide'), turtle: t('Sea Turtle'), glowbloom: t('Glow Tide') };
const SAY: Record<LifeKind, string[]> = {
  birds: [t('Birds going in circles. That means fish.'), t('Birds diving in like somebody threw a handful of rocks.')], school: [t('The water just wrinkled. Fish.'), t('A big patch of silver just rolled over.')],
  shadow: [t("There's a shadow under the water, and it's longer than your boat."), t("Something dark went by underneath. Clouds don't do that.")], jumper: [t('A fish is jumping like it has something to prove.'), t('Splash. Something came up, had a look, and went back down.')],
  dolphins: [t('Dolphins. They want to race.'), t('A row of fins, all in a line, coming to see who you are.')], whale: [t('A tall puff of white. Somebody down there just breathed out.'), t("That island wasn't there a minute ago. Also, it's breathing.")],
  bottle: [t('A bottle with the cork still in.'), t("Something keeps winking at you. It's a bottle.")], crate: [t('A wooden crate, nailed up tight.'), t("A box bobbing along. Nobody's claimed it.")],
  mirage: [t('Colored lights in the fog, and the smell of fried dough.'), t("There's a whole street behind that fog. There shouldn't be.")], ghostship: [t('A boat with no lights on and no engine running.'), t('An old boat, drifting along against the wind.')],
  meteor: [t('A star just fell in. The water is still glowing.'), t('A streak across the sky. It came down close.')], waterspout: [t('The sea and the sky are holding hands. Go around.'), t('A spinning tower of water, picking a direction.')],
  redtide: [t("A big patch of red water. It doesn't smell great."), t('The sea looks rusty over there.')], turtle: [t('A sea turtle, up for air, in no hurry at all.'), t('A turtle with a small lawn growing on its back.')],
  glowbloom: [t('The water just turned itself on.'), t('That whole patch is glowing. Touch it and it scatters.')],
};
/** 方位说法：rel 为相对船头的角（左正右负） */
const side = (rel: number) => { const a = Math.abs(rel); return a < 0.35 ? t('Dead ahead') : a < 1.2 ? (rel > 0 ? t('Ahead, on the left') : t('Ahead, on the right')) : a < 2 ? (rel > 0 ? t('On your left') : t('On your right')) : t('Behind you'); };
export const fadeOf = (e: LifeEnt) => smooth(0, 3, e.t) * smooth(0, 4, e.dur - e.t);

export function createLife(region: RegionId | RegionDef, seed: number | string = 1, o: { depthAt?: (x: number, z: number) => number } = {}): LifeSimPlus {
  const R = typeof region === 'string' ? REGIONS[region] : region, rng = new Rng(hash('lifea' + R.id + seed)), depthAt = o.depthAt ?? (() => R.seabed.depth);
  const ents: LifeEnt[] = [], told = new Set<number>(), inside = new Set<number>(), boosts: { x: number; z: number; r: number; t: number; mul: Record<string, number> }[] = [], recent: LifeKind[] = [];
  let id = 1, ev: LifeEvent[] = [], run = 0, bx = 0, bz = 0, px = NaN, pz = 0, yaw = 0, speed = 0, sinceMove = 0, wait = 6, meet = 0, paused = false;
  const fish = speciesIn(R.id), pickSp = (f: (s: Species) => number) => rng.weighted(fish.filter((s) => s.tier <= 8), f);
  const cue = (c: 'blow' | 'splash' | 'impact' | 'brush' | 'dolphin' | 'dive', e: LifeEnt, v: number, x = e.x, z = e.z) => ev.push({ k: 'cue', id: c, ent: e, x, z, v });
  const land = (x: number, z: number, need: number) => depthAt(x, z) < need || Math.hypot(x, z) > R.radius * 1.02;
  const needDepth: Partial<Record<LifeKind, number>> = { whale: 18, shadow: 9, dolphins: 6, birds: 4, school: 5, jumper: 5, ghostship: 5, waterspout: 6, redtide: 3, glowbloom: 2 };

  function make(kind: LifeKind, x: number, z: number, p: Partial<LifeEnt> = {}): LifeEnt {
    const k = LIFE[kind], e: LifeEnt = { id: id++, kind, x, z, r: k.r, t: 0, dur: rng.range(k.dur[0], k.dur[1]), heading: rng.range(-Math.PI, Math.PI), speed: 0, data: { seed: rng.int(1, 1e9) } }, d = e.data!;
    const small = (s: Species) => (s.schooling ? 3 : 0.15) * (s.tier <= 4 ? 1 : 0.1) / s.rarity, large = (s: Species) => (s.tier >= 4 ? s.tier : 0.02);
    switch (kind) {
      case 'birds': { e.sp = pickSp(small)?.id; d.h = rng.range(12, 26); d.spin = rng.range(14, 26); d.dive = 0; d.next = rng.range(2, 6); e.n = rng.int(9, 22); e.speed = 0.5; break; }
      case 'school': { const s = pickSp(small); e.sp = s?.id; e.n = clamp(s?.schooling ?? 30, 12, 260); d.depth = rng.range(1.2, 4); d.scatter = 0; e.speed = rng.range(0.5, 1.1); break; }
      case 'shadow': { const s = pickSp(large); e.sp = s?.id; d.len = s ? lerp(s.len[0], s.len[1], rng.range(0.6, 1)) : 4; d.depth = rng.range(3.5, 7); e.speed = rng.range(1.8, 3.2); break; }
      case 'jumper': { const s = pickSp((x) => (x.moves.some((m) => m.id === 'leap' || m.id === 'triple' || m.id === 'skyrun') ? 4 : 0.2) * (x.tier <= 6 ? 1 : 0.2)); e.sp = s?.id; d.len = s ? lerp(s.len[0], s.len[1], 0.6) : 0.8; d.next = rng.range(1, 3); d.arc = 0; e.speed = 1.2; break; }
      case 'dolphins': e.n = rng.int(3, 6); d.beside = 0; d.arc = 0; d.next = 1; d.left = rng.range(45, 75); e.speed = 9; break;
      case 'whale': d.len = rng.range(11, 22); d.blow = 0; d.dive = 0; d.next = rng.range(3, 7); e.speed = 1.6; break;
      case 'bottle': case 'crate': d.bob = rng.range(0, TAU); d.id = rng.int(1, 1e9); break;
      case 'mirage': d.near = 0; d.id = rng.int(1, 1e9); break;
      case 'ghostship': d.lamp = 0; d.id = rng.int(1, 1e9); e.speed = 1.5; break;
      case 'meteor': { const a = rng.range(0, TAU); d.fall = 0; d.fx = Math.cos(a) * 900; d.fz = Math.sin(a) * 900; d.id = rng.int(1, 1e9); break; }
      case 'waterspout': d.pull = rng.range(3.2, 4.8); d.spin = rng.chance(0.5) ? 1 : -1; e.speed = rng.range(2.4, 3.8); break;
      case 'redtide': case 'glowbloom': d.amt = 0; e.r *= rng.range(0.75, 1.3); break;
      case 'turtle': d.depth = 0; d.next = rng.range(12, 22); e.speed = 0.45; break;
    }
    Object.assign(e, p, { data: { ...d, ...p.data } }); ents.push(e); return e;
  }
  /** 在前方扇形里找一块合适的水面 */
  function place(kind: LifeKind, moving: boolean): LifeEnt | null {
    const k = LIFE[kind], need = needDepth[kind] ?? 2.5;
    for (let i = 0; i < 12; i++) {
      const a = moving ? yaw + rng.range(-0.85, 0.85) * (1 + i * 0.08) : rng.range(-Math.PI, Math.PI), d = rng.range(k.at[0], k.at[1]) * (moving ? 1 : 0.75), x = bx - Math.sin(a) * d, z = bz - Math.cos(a) * d;
      if (land(x, z, need) || land(x + 12, z, need * 0.6) || land(x - 12, z, need * 0.6) || land(x, z + 12, need * 0.6) || land(x, z - 12, need * 0.6)) continue;
      if (ents.some((e) => Math.hypot(e.x - x, e.z - z) < 55 + e.r)) continue;
      const e = make(kind, x, z); if (kind === 'birds' && e.sp) make('school', x, z, { sp: e.sp, dur: e.dur - 6, heading: e.heading, speed: e.speed }); // 鸟群底下必有鱼，绝不骗人
      if (kind === 'ghostship') e.heading = bearing(x, z, bx + rng.range(-60, 60), bz + rng.range(-60, 60)); return e;
    }
    return null;
  }
  function choose(env: EnvState, moving: boolean): LifeKind | undefined {
    return rng.weighted(KINDS, (k) => {
      const q = LIFE[k]; let w = (RAREW[k] ?? q.w) * (q.env?.(env) ?? 1) * (q.reg?.[R.id] ?? 1); if (ents.filter((e) => e.kind === k).length >= q.max) return 0;
      if (!moving && (k === 'waterspout' || k === 'birds' || k === 'redtide' || k === 'mirage')) w *= 0.25; const i = recent.lastIndexOf(k); if (i >= 0) w *= [0.12, 0.35, 0.6, 0.8][recent.length - 1 - i] ?? 1; return w;
    });
  }

  /** 被动漂移：前面是浅滩就停住，返回是否真的动了 */
  const drift = (e: LifeEnt, dx: number, dz: number, need: number) => { const L = Math.hypot(dx, dz) || 1, pad = 10; if (land(e.x + dx + (dx / L) * pad, e.z + dz + (dz / L) * pad, need)) return false; e.x += dx; e.z += dz; return true; };
  function move(e: LifeEnt, dt: number, env: EnvState) {
    const d = e.data!, dist = Math.hypot(e.x - bx, e.z - bz), wx = -Math.sin(env.windDir) * env.wind, wz = -Math.cos(env.windDir) * env.wind; let turn = 0;
    const fly = (v: number) => { e.x -= Math.sin(e.heading!) * v * dt; e.z -= Math.cos(e.heading!) * v * dt; };
    switch (e.kind) {
      case 'birds': if ((d.next! -= dt) <= 0) { d.dive = 1; d.next = rng.range(3, 9); cue('dive', e, 0.5, e.x + rng.range(-12, 12), e.z + rng.range(-12, 12)); } d.dive = Math.max(0, d.dive! - dt * 0.8); turn = 0.05; fly(e.speed!); break;
      case 'school': { const scare = dist < 26 && speed > 5 ? 1 : 0; d.scatter = damp(d.scatter!, scare, scare ? 2.5 : 0.25, dt); if (scare) e.heading = dampAngle(e.heading!, bearing(bx, bz, e.x, e.z), 1.5, dt); turn = 0.12; fly(e.speed! * (1 + 2.5 * d.scatter!)); break; } // 开快船冲过去会惊散，慢下来才好下钩
      case 'shadow': { if (dist < 60 && e.t > 4) { const t = bearing(e.x, e.z, bx, bz) + (dist < 30 ? 1.45 : 0.7); e.heading = dampAngle(e.heading!, t, 0.5, dt); } else turn = 0.08; if (speed > 9 && dist < 40) { d.depth! += dt * 2; if (d.depth! > 16) e.t = Math.max(e.t, e.dur - 4); } fly(e.speed!); break; } // 绕着船看一圈再走
      case 'jumper': d.next! -= dt; if (d.arc! > 0) { d.arc! += dt / (0.75 + 0.18 * Math.min(4, d.len!)); fly(e.speed! * 3); if (d.arc! >= 1) { d.arc = 0; d.next = rng.range(3.5, 9); cue('splash', e, clamp(d.len! / 3, 0.15, 1)); } } else { if (d.next! <= 0) { d.arc = 0.001; e.heading = wrapPi(e.heading! + rng.range(-1.2, 1.2)); } fly(e.speed!); } break;
      case 'dolphins': { d.next! -= dt; if (d.next! <= 0) { d.next = rng.range(1.6, 3.2); cue('dolphin', e, 0.4); } d.arc = clamp(1 - Math.abs(d.next! - 0.9)); const going = speed > 2.5; d.left! -= dist < 40 && going ? dt : dt * 0.35;
        if (d.left! > 0) { const s = d.sideX ?? (d.sideX = rng.chance(0.5) ? 1 : -1), tx = bx - Math.sin(yaw) * 9 + Math.cos(yaw) * 7 * s, tz = bz - Math.cos(yaw) * 9 - Math.sin(yaw) * 7 * s, q = Math.hypot(tx - e.x, tz - e.z); d.beside = q < 14 ? 1 : 0; e.heading = dampAngle(e.heading!, q < 6 ? yaw : bearing(e.x, e.z, tx, tz), 2.6, dt); fly(clamp(q < 6 ? speed + (q - 3) * 0.3 : speed + q * 0.35, 1.5, 19)); }
        else { if (!d.led) { d.led = 1; d.beside = 0; e.dur = e.t + 34; const a = yaw + rng.range(-0.9, 0.9), D = rng.range(150, 230); for (let i = 0; i < 6; i++) { const b = a + i * 0.5, x = bx - Math.sin(b) * D, z = bz - Math.cos(b) * D; if (!land(x, z, 5)) { d.gx = x; d.gz = z; make('school', x, z, { data: { gift: 1 } }); break; } } } // 玩够了会带你去一处鱼群
          if (d.gx !== undefined) e.heading = dampAngle(e.heading!, bearing(e.x, e.z, d.gx, d.gz!), 1.6, dt); fly(9.5); } break; }
      case 'whale': { d.next! -= dt; if (d.blow! > 0) { d.blow! += dt / 2.4; if (d.blow! >= 1) d.blow = 0; } if (d.next! <= 0) { d.count = (d.count ?? 0) + 1; if (d.count % 5 === 0) { d.down = 16; d.next = 17; } else { d.blow = 0.001; d.next = rng.range(6, 10); cue('blow', e, clamp(d.len! / 22), e.x - Math.sin(e.heading!) * d.len! * 0.36, e.z - Math.cos(e.heading!) * d.len! * 0.36); } } if (d.down! > 0) d.down! -= dt; d.dive = damp(d.dive!, d.down! > 0 || (dist < 24 && speed > 6) ? 1 : 0, 0.6, dt); turn = 0.03; if (dist < 45) e.heading = dampAngle(e.heading!, yaw, 0.15, dt); fly(e.speed!); break; }
      case 'bottle': case 'crate': drift(e, wx * 0.018 * dt, wz * 0.018 * dt, 2); d.bob! += dt; break; // 漂上滩就捞不着了
      case 'mirage': { const slow = speed < 3.2; d.near = damp(d.near!, slow ? smooth(150, 26, dist) : 0.1, 0.8, dt); if (!slow && dist < 130) { const a = bearing(bx, bz, e.x, e.z), v = speed * 0.95 * dt; if (!drift(e, -Math.sin(a) * v, -Math.cos(a) * v, 2.5)) e.t = Math.max(e.t, e.dur - 4); } if (env.fog < 0.2) e.t = Math.max(e.t, e.dur - 4); break; } // 赶着去它就退，退到岸边便散；慢慢靠它才让你上门
      case 'ghostship': d.lamp = damp(d.lamp!, dist < 90 ? 1 : 0, 0.5, dt); fly(e.speed!); if (env.slot === 'day') e.t = Math.max(e.t, e.dur - 4); break;
      case 'meteor': if (d.fall! < 1) { const f = d.fall!; d.fall = Math.min(1, f + dt / 1.7); if (d.fall >= 1) cue('impact', e, 1); } break;
      case 'waterspout': { if ((d.wander = (d.wander ?? 0) - dt) <= 0) { d.wander = rng.range(5, 11); d.want = wrapPi(e.heading! + rng.range(-1.5, 1.5)); } e.heading = dampAngle(e.heading!, d.want ?? e.heading!, 0.5, dt); fly(e.speed!); if (dist < e.r * 1.3) { if ((d.brush = (d.brush ?? 0) - dt) <= 0) { d.brush = 3; cue('brush', e, clamp(1 - dist / (e.r * 1.3)), bx, bz); } } break; }
      case 'redtide': case 'glowbloom': d.amt = smooth(0, 18, e.t) * smooth(0, 18, e.dur - e.t); drift(e, wx * 0.01 * dt, wz * 0.01 * dt, 2); break;
      case 'turtle': d.next! -= dt; if (d.next! <= 0) { d.down = d.down ? 0 : 1; d.next = d.down ? rng.range(7, 12) : rng.range(14, 24); } d.depth = damp(d.depth!, d.down ? 2.4 : 0, 0.9, dt); turn = 0.05; fly(e.speed!); break;
    }
    if (turn) e.heading = wrapPi(e.heading! + (rng.next() - 0.5) * turn * Math.sqrt(dt) * 6);
    // 会游的不往陆地上撞
    if (e.speed && e.kind !== 'dolphins' && e.kind !== 'birds') { const L = 14 + e.speed * 4, need = (needDepth[e.kind] ?? 2) * 0.7; if (land(e.x - Math.sin(e.heading!) * L, e.z - Math.cos(e.heading!) * L, need)) { const q = (a: number) => depthAt(e.x - Math.sin(a) * L, e.z - Math.cos(a) * L), a = e.heading! + 1, b = e.heading! - 1; e.heading = wrapPi(e.heading! + (q(a) >= q(b) ? 1 : -1) * 1.4 * dt); if (land(e.x, e.z, need * 0.7)) { const h = bearing(e.x, e.z, 0, 0); let g = h, m = -1; for (let i = 0; i < 8; i++) { const c = h + (i * TAU) / 8, v = q(c); if (v > m) { m = v; g = c; } } e.x -= Math.sin(g) * 2.5 * dt; e.z -= Math.cos(g) * 2.5 * dt; } } }
  }
  const touchable = (e: LifeEnt) => { const k = LIFE[e.kind]; if (!k.touch || e.data!.met) return false; if (e.kind === 'whale' && (speed > 4 || e.data!.dive! > 0.5)) return false; if (e.kind === 'mirage' && e.data!.near! < 0.55) return false; if (e.kind === 'meteor' && e.data!.fall! < 1) return false; if (e.kind === 'turtle' && e.data!.depth! > 1.2) return false; return Math.hypot(e.x - bx, e.z - bz) < k.touch; };
  const api: LifeSimPlus = {
    ents, get paused() { return paused; }, set paused(v) { paused = v; },
    tick(dt, boat, env) {
      if (!(dt > 0)) return; dt = Math.min(dt, 0.25); run += dt;
      if (Number.isNaN(px) || Math.hypot(boat.x - px, boat.z - pz) > 60) { px = boat.x; pz = boat.z; if (run < 1) yaw = 0; } // 船头方向由位移推得，契约里没有 yaw
      const mx = boat.x - px, mz = boat.z - pz; if (Math.hypot(mx, mz) > 0.6) { yaw = dampAngle(yaw, Math.atan2(-mx, -mz), 6, 0.2); px = boat.x; pz = boat.z; }
      bx = boat.x; bz = boat.z; speed = Math.abs(boat.speed); const moving = speed > 1.6; sinceMove = moving ? 0 : sinceMove + dt;
      for (let i = boosts.length - 1; i >= 0; i--) if ((boosts[i]!.t -= dt) <= 0) boosts.splice(i, 1);
      for (let i = ents.length - 1; i >= 0; i--) {
        const e = ents[i]!; e.t += dt; move(e, dt, env); const D = Math.hypot(e.x - bx, e.z - bz), k = LIFE[e.kind];
        if (e.t >= e.dur || (D > 620 && e.t > 8)) { ents.splice(i, 1); if (inside.delete(e.id)) ev.push({ k: 'leave', ent: e }); told.delete(e.id); continue; }
        if (!told.has(e.id) && e.t > 1.2 && D < k.see + e.r * 0.4 && (e.kind !== 'meteor' || e.data!.fall! > 0)) {
          told.add(e.id); if (e.kind === 'school' && ents.some((b) => b.kind === 'birds' && b.sp === e.sp && Math.hypot(b.x - e.x, b.z - e.z) < 60)) { /* 鸟已经报过信 */ } else { meet = run; ev.push({ k: 'notice', ent: e, text: T`${side(wrapPi(bearing(bx, bz, e.x, e.z) - yaw))}: ${rng.pick(SAY[e.kind])}` }); }
        }
        const t = touchable(e); if (t && !inside.has(e.id)) { inside.add(e.id); ev.push({ k: 'near', ent: e, label: k.label! }); } else if (!t && inside.has(e.id) && Math.hypot(e.x - bx, e.z - bz) > (k.touch ?? 0) * 1.25) { inside.delete(e.id); ev.push({ k: 'leave', ent: e }); }
      }
      if (paused) return; wait -= dt * (moving ? 1 : sinceMove > 20 ? 0.22 : 0.5);
      // 前方已有没看见的就不急；太久没碰上新鲜事则提前
      if (wait <= 0) {
        const ahead = ents.filter((e) => !told.has(e.id) && Math.abs(wrapPi(bearing(bx, bz, e.x, e.z) - yaw)) < 1.2).length;
        if (ents.length >= 9 || (ahead >= 2 && moving)) wait = 5;
        else { const k = choose(env, moving), e = k && place(k, moving); if (e) { recent.push(k!); if (recent.length > 4) recent.shift(); wait = rng.range(33, 56) * (run - meet > 60 ? 0.6 : 1); } else wait = 2; }
      }
      if (ev.length > 80) ev.splice(0, ev.length - 80);
    },
    take(i) { const n = ents.findIndex((e) => e.id === i); if (n < 0) return null; const e = ents[n]!, k = LIFE[e.kind]; if (!k.touch || Math.hypot(e.x - bx, e.z - bz) > k.touch * 1.6 + 4) return null; inside.delete(i); if (e.kind === 'bottle' || e.kind === 'crate' || e.kind === 'meteor') { ents.splice(n, 1); told.delete(i); } else { e.data!.met = 1; if (e.kind !== 'whale') e.dur = Math.max(e.t + 5, Math.min(e.dur, e.t + (e.kind === 'turtle' ? 25 : 6))); } return e; }, // 活的、虚的不会凭空消失，见过之后慢慢走远
    boostAt(x, z) {
      const o: Record<string, number> = {}, mul = (k: string, v: number) => { o[k] = (o[k] ?? 1) * v; };
      for (const e of ents) {
        const D = Math.hypot(e.x - x, e.z - z), f = fadeOf(e) * (1 - smooth(e.r * 0.7, e.r * 1.35, D)); if (f <= 0.02) continue; const up = (k: string, v: number) => mul(k, 1 + (v - 1) * f);
        switch (e.kind) {
          case 'school': if (e.sp) up(e.sp, 1 + (e.data!.gift ? 6 : 4) * (1 - 0.7 * e.data!.scatter!)); break;
          case 'shadow': if (e.sp) up(e.sp, 5); break; case 'jumper': if (e.sp) up(e.sp, 4); break;
          case 'dolphins': up('silver', 1.5); break; case 'whale': up('silver', 1.6); up('ink', 1.6); break;
          case 'meteor': if (e.data!.fall! >= 1) { up('spirit', 3); up('abyss', 2.2); up('ancient', 2); } break;
          case 'redtide': { const a = e.data!.amt!; for (const k of ['silver', 'reef', 'hunter', 'bill']) up(k, 1 - 0.7 * a); up('jelly', 1 + 2.2 * a); up('bottom', 1 + 0.8 * a); up('eel', 1 + a); break; }
          case 'glowbloom': { const a = e.data!.amt!; up('jelly', 1 + 1.4 * a); up('ink', 1 + 1.6 * a); up('abyss', 1 + 1.4 * a); up('spirit', 1 + 0.8 * a); break; }
        }
      }
      for (const b of boosts) { const f = 1 - smooth(b.r * 0.8, b.r * 1.2, Math.hypot(b.x - x, b.z - z)); if (f > 0) for (const k in b.mul) mul(k, 1 + (b.mul[k]! - 1) * f); }
      return o;
    },
    drain() { const o = ev; ev = []; return o; },
    prompt() { let b: LifeEnt | null = null, m = 1e9; for (const e of ents) if (touchable(e)) { const D = Math.hypot(e.x - bx, e.z - bz); if (D < m) { m = D; b = e; } } return b && { id: b.id, label: LIFE[b.kind].label! }; },
    forceAt(x, z) { let fx = 0, fz = 0; for (const e of ents) if (e.kind === 'waterspout') { const dx = x - e.x, dz = z - e.z, D = Math.hypot(dx, dz) || 1, a = e.data!.pull! * fadeOf(e) * (1 - smooth(e.r * 0.5, e.r * 2.2, D)); if (a > 0.01) { const s = e.data!.spin!; fx += (-dz * s * 0.85 - dx * 0.5) / D * a; fz += (dx * s * 0.85 - dz * 0.5) / D * a; } } return { x: fx, z: fz }; },
    spawn: (kind, x, z, p) => make(kind, x, z, p),
    addBoost(b) { boosts.push({ x: b.x, z: b.z, r: b.r, t: b.sec, mul: b.mul }); },
  };
  return api;
}
