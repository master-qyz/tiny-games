// 驾船。手感目标：松手还会滑一阵，满舵时船尾有点甩，逆风慢而不烦，撞了礁石是「咚」地弹开而不是卡死。
import { t } from '../i18n';
import { clamp, damp, smooth, wrapPi } from '../core/math';
import type { RegionId } from '../core/types';
import { SHIPS, type ShipDef, type ShipId } from '../data/ids';
import type { SailInput, SailSim, SailState } from './api';
import { both } from './say';

/** 油门档位。键盘按一下进一档；触屏滑杆可停在任意处 */
export const GEARS = [-0.35, 0, 0.3, 0.65, 1] as const;
export const GEAR_NAMES = [t('Reverse|~throttle'), t('Stop|~throttle'), t('Slow|~throttle'), t('Half|~throttle'), t('Full|~throttle')];
export const gearOf = (t: number) => { let b = 0; for (let i = 1; i < GEARS.length; i++) if (Math.abs(GEARS[i]! - t) < Math.abs(GEARS[b]! - t)) b = i; return b; };
/** 从当前油门进 / 退一档。从倒桨往上先经过「停」，不会一下冲出去 */
export const shiftGear = (t: number, d: 1 | -1) => GEARS[clamp(gearOf(t) + d, 0, GEARS.length - 1)]!;

/** 额外的航行倍率（1 为不变），给奇遇、任务的临时加成用；船改装已由 data/shipmods 的 shipStats() 折进 ShipDef */
export type SailMods = Partial<Record<'speed' | 'accel' | 'turn' | 'draft' | 'tow' | 'wind', number>>;
/** 船舷半径，供 collide 与寻路留边 */
export const hullR = (d: ShipDef) => d.beam * 0.5 + d.len * 0.12;

/** 风对航速的倍率：正顺风与侧后风最快，顶风最慢；风小时几乎无感，风大也只到上下两成左右 */
export function windMul(windDir: number, wind: number, yaw: number, k = 1): number {
  const c = Math.cos(windDir - yaw), s = Math.abs(Math.sin(windDir - yaw)), g = c > 0 ? 0.15 * c + 0.1 * s : 0.1 * s + 0.17 * c; // 侧后 45° 比正后还快一点
  return 1 + g * smooth(0.5, 9, wind) * (g > 0 ? k : 1 / Math.max(0.5, k));
}
/** 边界外的说法。第二句总带方向，见 edgeHint */
const EDGE: Record<RegionId, string> = {
  sunny: t("Any farther and Halvard's light won't reach you."), stacks: t('No more Stacks past here. Just water, and nobody to wave at.'), ember: t("The water's getting cold. You're a long way from the volcano."),
  rustwater: t("The gold weed stops here. After that there's really nothing."), voltage: t('A wall of water behind a wall of water. No boat gets through that.'), neon: t('The sea stops glowing out there.'),
  aurora: t("Solid ice ahead. You've run out of sea."), hush: t('You go out. The water brings you back.'), skysea: t('The cloud gets thin here. Thin cloud is just falling.'),
};
/** 整句，免得别的语言里方位词变格 */
const TURN = [t('Turn back north.'), t('Turn back northwest.'), t('Turn back west.'), t('Turn back southwest.'), t('Turn back south.'), t('Turn back southeast.'), t('Turn back east.'), t('Turn back northeast.')];
/** 世界 yaw → 八方向（yaw 增大是左转，所以依次是北、西北、西……） */
export const turnTo = (yaw: number) => TURN[((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8]!;
/** 从 (x,z) 指向 (tx,tz) 的世界 yaw */
export const bearing = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));

export interface SailSimPlus extends SailSim { readonly ship: ShipDef; readonly mods: SailMods; readonly vmax: number }

export function createSail(shipId: ShipId | ShipDef = 'skiff'): SailSimPlus {
  let ship = typeof shipId === 'string' ? SHIPS[shipId] : shipId, mods: SailMods = {};
  const s: SailState = { x: 0, z: 0, yaw: 0, speed: 0, throttle: 0, steer: 0, sail: 0, drift: 0, aground: 0, heel: 0, rate: 0, edge: 0, hint: null, bump: 0, windMul: 1 };
  const m = (k: keyof SailMods) => mods[k] ?? 1;
  let hold = 0, scraped = false; // 搁浅后的推船计时；一次搁浅只响一声

  function sub(dt: number, i: SailInput, w: Parameters<SailSim['tick']>[2]) {
    const env = w.env, vmax = ship.speed * m('speed'), acc = ship.accel * m('accel'), draft = ship.draft * m('draft'), big = clamp(ship.len / 26);
    const thr = clamp(i.anchor ? 0 : i.throttle, GEARS[0], 1);
    s.throttle += clamp(thr - s.throttle, -1.6 * dt, 1.1 * dt); // 升帆比收帆慢
    s.steer = damp(s.steer, clamp(i.steer, -1, 1), 7 - 3 * big, dt);
    s.sail = damp(s.sail, i.anchor ? 0 : clamp(s.throttle), 1.4, dt);

    // 水深：离底一掌开始拖泥带水，吃水不够就搁浅
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), bow = ship.len * 0.4;
    const d0 = w.depthAt(s.x, s.z), d1 = w.depthAt(s.x + fx * bow, s.z + fz * bow), dep = Math.min(d0, d1), shoal = 1 - smooth(draft, draft + 1.4, dep);
    const mul = windMul(env.windDir, env.wind, s.yaw, m('wind')); s.windMul = mul;
    // 浪：顺坡冲、爬坡慢；没有浪高函数时按风估一个平均阻力
    let slope = 0, chop = smooth(9, 26, env.wind) * 0.16 / Math.max(0.6, ship.tow * m('tow'));
    if (w.waveAt) { const L = Math.max(5, ship.len * 0.8); slope = clamp((w.waveAt(s.x + fx * L, s.z + fz * L) - w.waveAt(s.x - fx * L, s.z - fz * L)) / (2 * L), -0.5, 0.5); chop *= 0.6; }
    const edge = smooth(w.radius * 0.955, w.radius * 1.005, Math.hypot(s.x, s.z)); s.edge = edge;
    const out = (s.x * fx + s.z * fz) / Math.max(1, Math.hypot(s.x, s.z)); // 船头朝外的程度
    const target = vmax * s.throttle * (s.throttle > 0 ? mul : 1) * (1 - chop) * (1 - 0.72 * shoal) * (1 - 0.92 * edge * clamp(out)) * (1 - 0.18 * Math.abs(s.rate!) / Math.max(0.1, ship.turn));
    // 起步线性、近顶变缓；松帆靠水阻慢慢滑停，倒桨与抛锚才是刹车
    const dv = target - s.speed, brake = i.anchor ? 3.2 : thr < 0 && s.speed > 0 ? 1.3 : 0.5 + 0.9 * shoal;
    s.speed += Math.sign(dv) * Math.min(Math.abs(dv) * (1 - Math.exp(-2.1 * (acc / vmax) * dt * (dv < 0 ? brake * 1.6 : 1.5))), acc * dt * (Math.abs(target) >= Math.abs(s.speed) ? 1 : 1.6 * brake));
    s.speed -= slope * 7.5 * dt * clamp(Math.abs(s.speed) / 3, 0.15, 1);
    if (i.anchor) s.speed = damp(s.speed, 0, 1.6, dt);

    // 舵：没有船速舵就软，但留一点桨力，免得在港里转不过身；越快弯越大
    const v = Math.abs(s.speed) / vmax, bite = 0.3 + 0.7 * smooth(0.02, 0.4, v), stiff = 1 - 0.32 * smooth(0.45, 1.15, v);
    let rate = -s.steer * ship.turn * m('turn') * bite * stiff * (s.speed < -0.3 ? -0.7 : 1) * (i.anchor ? 0.45 : 1);
    if (edge > 0 && s.speed > 0.2) rate += clamp(wrapPi(bearing(s.x, s.z, 0, 0) - s.yaw), -1, 1) * 0.55 * edge * clamp(out + 0.35); // 到了边上，水把船头慢慢拨回来
    s.rate = damp(s.rate!, rate, 3.4 - 2.1 * big, dt); s.yaw = wrapPi(s.yaw + s.rate! * dt);

    // 横漂：转弯甩尾 + 侧风。右为正
    const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), wr = (-Math.sin(env.windDir) * rx - Math.cos(env.windDir) * rz) * env.wind;
    s.drift = damp(s.drift, i.anchor ? 0 : s.rate! * s.speed * 0.42 + wr * 0.018 * (0.4 + s.sail), 2.4, dt);
    // 侧倾：往弯外倒，帆吃风往下风倒。roll>0 左舷下沉
    const h = clamp(-s.rate! * s.speed * 0.042 - wr * 0.0075 * s.sail * (1.2 - 0.7 * big), -0.3, 0.3); s.heel = damp(s.heel!, h, 2.2, dt);

    let vx = -Math.sin(s.yaw) * s.speed + rx * s.drift, vz = -Math.cos(s.yaw) * s.speed + rz * s.drift;
    if (w.push && !i.anchor) { vx += w.push.x; vz += w.push.z; }
    if (edge > 0) { const r = Math.hypot(s.x, s.z), k = 2.4 * edge * edge; vx -= (s.x / r) * k; vz -= (s.z / r) * k; }

    // 走一步，再处理陆地与礁石
    const px = s.x, pz = s.z; s.x += vx * dt; s.z += vz * dt;
    const dn = Math.min(w.depthAt(s.x, s.z), w.depthAt(s.x - Math.sin(s.yaw) * bow, s.z - Math.cos(s.yaw) * bow));
    if (dn < draft + 0.12) {
      const e = ship.len * 0.7 + 2; let gx = w.depthAt(s.x + e, s.z) - w.depthAt(s.x - e, s.z), gz = w.depthAt(s.x, s.z + e) - w.depthAt(s.x, s.z - e), g = Math.hypot(gx, gz);
      if (g < 1e-3) { const r = Math.hypot(s.x, s.z) || 1; gx = s.x / r; gz = s.z / r; g = 1; }
      gx /= g; gz /= g; const vn = vx * gx + vz * gz, into = Math.max(0, -vn);
      if (dn < draft && into > 0) { // 冲滩：法向撤销，切向保留大半，像蹭着沙坡滑过去
        if (!scraped && into > 1) { scraped = true; s.bump = Math.max(s.bump!, into * 0.6); }
        s.x = px + (vx - vn * gx) * dt * 0.6; s.z = pz + (vz - vn * gz) * dt * 0.6; s.speed *= Math.exp(-3.2 * dt * clamp(into / Math.max(1, Math.abs(s.speed)) + 0.15));
      }
      hold += dt; const lift = (0.5 + 1.1 * smooth(0, 1.2, draft + 0.12 - dn) + 0.5 * smooth(0.6, 2, hold)) * (i.anchor ? 0.2 : 1); s.x += gx * lift * dt; s.z += gz * lift * dt; // 总会被潮水托下来，不会困死
      s.aground = damp(s.aground, 1, 3, dt);
    } else { s.aground = damp(s.aground, 0, 2, dt); if (s.aground < 0.02) { s.aground = 0; hold = 0; scraped = false; } }
    for (let k = 0; k < 2; k++) {
      const p = w.collide(s.x, s.z, hullR(ship)); if (!p) break; const l = Math.hypot(p.x, p.z); if (l < 1e-6) break;
      const nx = p.x / l, nz = p.z / l; s.x += p.x; s.z += p.z;
      const vf = -Math.sin(s.yaw) * s.speed, vg = -Math.cos(s.yaw) * s.speed, vn = vf * nx + vg * nz;
      if (vn < 0) { // 弹开：正撞会倒退一小段，擦撞保速并把船头拨离礁石
        const cos = clamp(-vn / Math.max(0.01, Math.abs(s.speed))); if (-vn > 0.7) s.bump = Math.max(s.bump!, -vn);
        s.speed *= 1 - 1.28 * cos * cos; const side = Math.sign(wrapPi(Math.atan2(-nx, -nz) - s.yaw)) || 1; s.rate! += side * (0.35 + 0.5 * (1 - cos)) * Math.min(1, -vn / 4); s.drift += (nx * Math.cos(s.yaw) - nz * Math.sin(s.yaw)) * Math.min(1.6, -vn * 0.4);
      }
    }
  }
  return {
    s, get ship() { return ship; }, get mods() { return mods; }, get vmax() { return ship.speed * m('speed'); },
    tick(dt, i, w) {
      s.bump = 0; dt = Math.min(dt, 0.5); if (dt <= 0) return;
      const n = Math.ceil(dt / (1 / 45) - 1e-6); for (let k = 0; k < n; k++) sub(dt / n, i, w);
      const e = s.edge!;
      s.hint = e > 0.12 ? both(EDGE[w.env.region], e > 0.25 ? turnTo(bearing(s.x, s.z, 0, 0)) : '') : s.aground > 0.35 ? t("You're stuck on the bottom. Back up a little. The tide will help.") : null;
    },
    place(x, z, yaw) { Object.assign(s, { x, z, yaw: wrapPi(yaw), speed: 0, throttle: 0, steer: 0, sail: 0, drift: 0, aground: 0, heel: 0, rate: 0, edge: 0, hint: null, bump: 0 }); hold = 0; scraped = false; },
    setShip(d, md) { ship = d; mods = sailMods(md ?? {}); },
  };
}
/** 把存档里的改装（id → 等级）换成倍率。认识两种写法：直接写属性名的值按倍率用；四类改装名按等级折算 */
export function sailMods(md: Record<string, number>): SailMods {
  const o: SailMods = {}; for (const k of ['speed', 'accel', 'turn', 'draft', 'tow', 'wind'] as const) if (md[k] !== undefined) o[k] = md[k]!;
  return o;
}
