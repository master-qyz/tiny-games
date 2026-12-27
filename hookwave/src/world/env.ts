// 天气与时间。天气是一条预先排好的队列：预报读队列，天真的照着队列变，所以「看天吃饭」是可以学会的。
import { T, t } from '../i18n';
import { clamp, damp, lerp, smooth, TAU } from '../core/math';
import { Rng, hash } from '../core/rng';
import type { EnvState, RegionDef, RegionId, TimeSlot, WeatherId } from '../core/types';
import { REGIONS } from '../data/regions';
import type { EnvEvent, EnvSimPlus, ForecastItem } from './api';

/** 真实 60 秒 = 1 游戏小时，一天 24 分钟 */
export const HOUR = 60;
export const slotOf = (h: number): TimeSlot => (h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk');
export const SLOT_NAME: Record<TimeSlot, string> = { dawn: t('Dawn|~time of day'), day: t('Daytime|~time of day'), dusk: t('Dusk|~time of day'), night: t('Night|~time of day') };
/** 与航行 HUD 的叫法一致 */
export const WEATHER_NAME: Record<WeatherId, string> = { clear: t('Clear|~weather'), cloudy: t('Cloudy|~weather'), mist: t('Fog|~weather'), rain: t('Rain|~weather'), storm: t('Storm|~weather'), snow: t('Snow|~weather'), aurora: t('Aurora|~weather'), ash: t('Ashfall|~weather'), still: t('Calm|~weather') };
const D = Math.PI / 180;

// ───── 日月 ─────
/** 纬度与赤纬（度）。越北太阳越低；锁定时刻的海域直接给出方位（0=正北，正为偏东）与高度，天色停在最好看的一格 */
const SKY: Record<RegionId, { lat: number; dec: number; sun?: [az: number, alt: number]; moon?: [az: number, alt: number] }> = {
  sunny: { lat: 16, dec: 8 }, stacks: { lat: 24, dec: 7 }, ember: { lat: 31, dec: 6 }, rustwater: { lat: 39, dec: 5 }, voltage: { lat: 47, dec: 5 },
  neon: { lat: 55, dec: 4, sun: [0, -32], moon: [24, 33] }, aurora: { lat: 66, dec: 5 },
  hush: { lat: 80, dec: 0, sun: [22, -9], moon: [-58, 17] }, skysea: { lat: 30, dec: 0, sun: [-52, 7], moon: [64, 28] },
};
type V3 = [number, number, number];
const horiz = (az: number, alt: number): V3 => [Math.sin(az * D) * Math.cos(alt * D), Math.sin(alt * D), -Math.cos(az * D) * Math.cos(alt * D)];
/** 天体方向：H 时角（正午为 0，午前为负），东为 +x，正南为 +z */
function arc(H: number, lat: number, dec: number): V3 {
  const f = lat * D, d = dec * D, c = Math.cos(d), s = Math.sin(d);
  return [-c * Math.sin(H), Math.sin(f) * s + Math.cos(f) * c * Math.cos(H), c * Math.cos(H) * Math.sin(f) - s * Math.cos(f)];
}
/** clock 只在锁定海域里起一点缓慢漂移，让月亮不至于像钉在天上 */
export function sunMoon(r: RegionId, clock: number, day: number): { sun: V3; moon: V3 } {
  const k = SKY[r];
  if (k.sun) { const a = ((clock - 12) / 24) * TAU, w = Math.sin(a); return { sun: horiz(k.sun[0] + 3 * w, k.sun[1]), moon: horiz(k.moon![0] + 9 * w, k.moon![1] + 3 * Math.cos(a)) }; }
  const H = ((clock - 12) / 24) * TAU, lag = 1.6 * Math.sin(((day + clock / 24) / 9) * TAU) * (TAU / 24); // 月出早晚九天一轮回，但夜里总有月
  return { sun: arc(H, k.lat, k.dec), moon: arc(H + Math.PI - lag, k.lat, 11) };
}

// ───── 天气 ─────
interface Wx { cloud: number; rain: number; snow: number; fog: number; lightning: number; aurora: number; ash: number; wind: number }
const CH = ['cloud', 'rain', 'snow', 'fog', 'lightning', 'aurora', 'ash', 'wind'] as const;
/** 每种天气在某片海里的样子。风以该海域基准风为底，本就狂的海里风暴加得少些 */
export function weatherLook(w: WeatherId, r: RegionDef): Wx {
  const c = r.sky.cloud, v = r.sea.wind, a = (r.sky.aurora ?? 0) * 0.5, o: Wx = { cloud: c, rain: 0, snow: 0, fog: 0, lightning: 0, aurora: a, ash: 0, wind: v };
  switch (w) {
    case 'clear': o.cloud = c * 0.75; break;
    case 'cloudy': o.cloud = Math.max(0.7, Math.min(1, c + 0.2)); o.wind = v * 1.15; o.aurora = 0; break;
    case 'mist': o.cloud = Math.max(0.55, c); o.fog = 0.8; o.wind = v * 0.55; break;
    case 'rain': o.cloud = Math.max(0.88, c); o.rain = 0.6; o.fog = 0.15; o.wind = v * 1.2 + 1.5; o.aurora = 0; break;
    case 'storm': o.cloud = 1; o.rain = 1; o.lightning = 1; o.fog = 0.15; o.wind = v + 10 * (1 - v / 32); o.aurora = 0; break;
    case 'snow': o.cloud = Math.max(0.8, c); o.snow = 0.8; o.fog = 0.2; o.wind = v * 1.15; o.aurora = 0; break;
    case 'aurora': o.cloud = Math.min(0.15, c); o.aurora = 1; o.wind = v * 0.75; break;
    case 'ash': o.cloud = Math.max(0.72, c); o.ash = 0.7; o.fog = 0.1; break;
    case 'still': o.cloud = c * 0.6; o.fog = 0.05; o.wind = v * 0.18; break;
  }
  return o;
}
/** 相邻天气更容易互相转化，对称矩阵；没写的按 0.35 */
const NEAR: [WeatherId, WeatherId, number][] = [
  ['clear', 'cloudy', 1.4], ['cloudy', 'rain', 1.5], ['rain', 'storm', 1.5], ['clear', 'storm', 0.08], ['clear', 'rain', 0.3], ['mist', 'rain', 0.9], ['mist', 'clear', 0.9], ['mist', 'cloudy', 1],
  ['mist', 'still', 1.4], ['still', 'clear', 1.2], ['still', 'storm', 0.05], ['snow', 'cloudy', 1.4], ['snow', 'clear', 0.5], ['aurora', 'clear', 1.5], ['aurora', 'snow', 0.8], ['ash', 'cloudy', 1.2], ['ash', 'clear', 0.7], ['ash', 'storm', 0.6], ['cloudy', 'storm', 0.6],
];
const near = (a: WeatherId, b: WeatherId) => NEAR.find((n) => (n[0] === a && n[1] === b) || (n[0] === b && n[1] === a))?.[2] ?? 0.35;

const CHANGE: Record<WeatherId, string[]> = {
  clear: [t('The clouds cleared off. The sky looks freshly washed.'), t("Sun's out. The deck is starting to steam.")], cloudy: [t('Clouds rolled in. The sea went the color of a spoon.'), t('The sun ducked behind a cloud. Easier to see underwater now.')],
  mist: [t("Fog's coming in. The islands are going out, one by one."), t('Fog on the water. Even your own engine sounds far away.')], rain: [t('Rain. The whole sea is covered in dots.'), t("Here comes the rain. The fish are already wet, so they don't mind.")],
  storm: [t('The wind means it now. White tops on every wave.'), t("A flash under the clouds. Count. There's the thunder.")], snow: [t('Snow. It makes no sound at all when it lands on the sea.'), t("Snow coming in sideways. There's a white line along the rail.")],
  aurora: [t('Something green just moved in the northern sky.'), t('Somebody turned the sky on and left it running.')], ash: [t('The volcano sneezed. Here comes the ash.'), t('Ash coming down, like snow that stayed in the oven.')],
  still: [t('The wind quit. Not even the flags are trying.'), t('Flat as glass. You catch yourself whispering.')],
};
const SLOT_TEXT: Record<TimeSlot, string> = { dawn: t('First light. The night fish are heading down to bed.'), day: t('Full daylight. Sunscreen.'), dusk: t("The sun's going into the water. This is when fish say yes."), night: t('Dark now. The night shift just clocked in down there.') };

interface Seg { id: WeatherId; hold: number; blend: number }

/** 创建环境。seed 相同则天气序列相同 */
export function createEnv(region: RegionId | RegionDef, seed: number | string = 1): EnvSimPlus {
  const R = typeof region === 'string' ? REGIONS[region] : region, lock = R.sky.lockTime, rng = new Rng(hash('env' + R.id + seed)), fx = rng.fork('bolt');
  const phase = rng.range(0, 100), base = rng.range(-0.7, 0.7); // 风大体往北吹：海在把人往北送
  const W = R.weather, total = W.reduce((a, x) => a + x.w, 0);
  const looks: Partial<Record<WeatherId, Wx>> = {}, look = (id: WeatherId) => (looks[id] ??= weatherLook(id, R));
  /** 从某天气出发的总倾向；停留时间取其倒数，长期占比就正好等于权重（细致平衡） */
  const out = (id: WeatherId) => W.reduce((a, x) => a + (x.id === id ? 0 : x.w * near(id, x.id)), 0) || 1;
  const mean = W.reduce((a, x) => a + (x.w / total) * out(x.id), 0);
  const seg = (id: WeatherId): Seg => ({ id, hold: rng.range(170, 330) * clamp(mean / out(id), 0.5, 2.6), blend: rng.range(30, 90) });
  const follow = (id: WeatherId, clock: number): Seg => {
    const dark = clock >= 19 || clock < 5 || lock !== undefined;
    return seg(rng.weighted(W.filter((x) => x.id !== id), (x) => x.w * near(id, x.id) * (x.id === 'aurora' ? (dark ? 2.4 : 0.25) : 1))?.id ?? id);
  };
  const first = rng.weighted(W, (x) => (x.id === 'storm' && R.id !== 'voltage' ? 0 : x.w))!.id;
  /** queue[0] 是当前；其 hold 用完后经 queue[1].blend 秒过渡到 queue[1] */
  let queue: Seg[] = [{ ...seg(first), blend: 0 }], clock = lock ?? 8, run = 0, blendT = 0, blending = false, forced: Partial<EnvState> | null = null, boltIn = 6, events: EnvEvent[] = [];
  const cur: Wx = { ...look(first) }; let from: Wx = { ...cur }, slot = slotOf(clock);
  const fill = (sec: number) => { let a = 0; for (const q of queue) a += q.hold + q.blend; while (a < sec || queue.length < 2) { const l = queue[queue.length - 1]!, n = follow(l.id, (clock + a / HOUR) % 24); queue.push(n); a += n.hold + n.blend; } };
  const s: EnvState = { region: R.id, time: clock, clock, sunDir: [0, 1, 0], moonDir: [0, -1, 0], weather: first, next: first, mix: 0, cloud: 0, rain: 0, snow: 0, fog: 0, lightning: 0, aurora: 0, ash: 0, wind: 0, windDir: base, slot };
  const day0 = { v: 1 };

  function write(dt: number) {
    const m = blending ? clamp(blendT / Math.max(0.01, queue[1]!.blend)) : 0, to = look(blending ? queue[1]!.id : queue[0]!.id);
    // 云先到、雨后到；雨先停、云后散
    for (const k of CH) { const a = from[k], b = to[k], early = smooth(0, 0.65, m), late = smooth(0.35, 1, m), lead = k === 'cloud' || k === 'wind' || k === 'fog'; cur[k] = blending ? lerp(a, b, b > a === lead ? early : late) : b; }
    s.weather = queue[0]!.id; s.next = blending ? queue[1]!.id : s.weather; s.mix = m;
    s.time = lock ?? clock; s.clock = clock; s.slot = slotOf(s.time);
    const o = sunMoon(R.id, clock, day0.v); s.sunDir = o.sun; s.moonDir = o.moon;
    for (const k of CH) if (k !== 'wind') s[k] = cur[k];
    if (!R.sky.lockTime) s.aurora *= 0.15 + 0.85 * (1 - smooth(-0.14, 0.06, o.sun[1])); // 白天只留一点影子
    const t = run + phase, gust = Math.sin(t * 0.23) * 0.5 + Math.sin(t * 0.51 + 1.7) * 0.32 + Math.sin(t * 1.1 + 0.4) * 0.18;
    s.wind = Math.max(0.05, cur.wind * (1 + gust * (0.1 + 0.12 * cur.lightning)));
    const dir = base + 0.55 * Math.sin(t / 190) + 0.35 * Math.sin(t / 71 + 2) + 0.7 * cur.lightning * Math.sin(t / 33);
    s.windDir = dt > 0 ? damp(s.windDir, dir, 0.25, dt) : dir;
    if (forced) Object.assign(s, forced);
  }
  function step(dt: number, quiet: boolean) {
    run += dt; const before = clock; clock += dt / HOUR; if (clock >= 24) { clock -= 24; day0.v++; events.push({ k: 'day', day: day0.v }); }
    const ns = slotOf(clock); if (ns !== slot && before !== clock) { slot = ns; if (lock === undefined && !quiet) events.push({ k: 'slot', slot: ns, text: SLOT_TEXT[ns] }); }
    if (!blending) { queue[0]!.hold -= dt; if (queue[0]!.hold <= 0) { fill(1); blending = true; blendT = 0; from = { ...cur }; if (!quiet) events.push({ k: 'weather', id: queue[1]!.id, text: fx.pick(CHANGE[queue[1]!.id]) }); } }
    else if ((blendT += dt) >= queue[1]!.blend) { queue.shift(); blending = false; blendT = 0; Object.assign(cur, look(queue[0]!.id)); }
  }
  write(0);
  const api: EnvSimPlus = {
    s, get day() { return day0.v; }, set day(v) { day0.v = v; },
    tick(dt) {
      for (let left = Math.min(dt, 3600); left > 1e-9; ) { const h = Math.min(left, 1); step(h, false); left -= h; if (left > 1e-9) write(h); }
      write(dt);
      if (s.lightning > 0.25) { boltIn -= dt * s.lightning; if (boltIn <= 0) { boltIn = R.id === 'voltage' ? fx.range(4, 13) : fx.range(9, 26); const a = fx.range(0, TAU), d = fx.range(220, 2600) * (fx.chance(0.25) ? 0.35 : 1); events.push({ k: 'bolt', dx: Math.cos(a) * d, dz: Math.sin(a) * d, dist: d, delay: d / 340 }); } }
      if (events.length > 64) events.splice(0, events.length - 64);
    },
    force(p) { forced = p; write(0); },
    setTime(h) { clock = ((h % 24) + 24) % 24; slot = slotOf(clock); queue.length = Math.min(queue.length, blending ? 2 : 1); write(0); },
    setWeather(w, sec = 45) {
      from = { ...cur }; const n = seg(w);
      if (sec <= 0) { queue = [n]; blending = false; Object.assign(cur, look(w)); }
      else { queue = [{ ...queue[0]!, hold: 0 }, { ...n, blend: sec }]; blending = true; blendT = 0; }
      write(0);
    },
    skipTo(h) {
      let d = (((h - clock) % 24) + 24) % 24; if (d < 0.01) d = 24;
      for (let left = d * HOUR; left > 1e-9; left -= 2) step(Math.min(2, left), true); // quiet：睡着的人不看天
      write(0); return d;
    },
    forecast(hours = 12) {
      fill(hours * HOUR + 400); const o: ForecastItem[] = []; let at = blending ? -blendT : 0; // 当前段之后逐段累加
      for (let i = 0; i < queue.length && at < hours * HOUR; i++) {
        const q = queue[i]!, len = q.hold, st = i === 0 ? 0 : at + q.blend * 0.5; if (i > 0) at += q.blend; if (i === 0 && blending) continue;
        const a = Math.max(0, st) / HOUR, sure = a < 4 ? 1 : a < 8 ? 0.8 : 0.6;
        // 远的预报会说错，但同一段反复问口径一致
        const id = new Rng(hash(q.id + Math.round(q.hold * 97 + q.blend * 31))).next() < sure ? q.id : W[(W.findIndex((x) => x.id === q.id) + 1) % W.length]!.id;
        o.push({ id, at: a, hours: (len + q.blend) / HOUR, hour: (clock + a) % 24, sure }); at += len;
      }
      return o;
    },
    say() {
      const f = api.forecast(8), a = f.find((x) => x.at <= 0.01), b = f.find((x) => x.at > 0.01), when = (h: number) => (h < 1 ? t('Any minute') : h < 3 ? t('In a couple of hours') : h < 6 ? t('Later on') : t('Much later'));
      const now = a ? WEATHER_NAME[a.id] : t('Changing|~weather'); return !b ? T`Now: ${now}. It's staying that way for a while.` : b.sure < 1 ? T`Now: ${now}. ${when(b.at)}: ${WEATHER_NAME[b.id]}, probably.` : T`Now: ${now}. ${when(b.at)}: ${WEATHER_NAME[b.id]}.`;
    },
    drain() { const e = events; events = []; return e; },
  };
  return api;
}
