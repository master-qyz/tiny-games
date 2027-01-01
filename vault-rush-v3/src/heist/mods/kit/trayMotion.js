// 惯性看速度的变化，不看摇杆指向。匀速时只回正，起步比刹车轻。
// 歪过线就留住倒向，半秒内把脚挪到重心底下才能救回来。
import { KIT } from '../../../data/tune.js';
const K = KIT.tray;

export function steady(t, p) {
  t.vx = p.vx; t.vz = p.vz; t.tx = t.tz = t.warn = t.brace = t.hard = 0; t.starting = false;
}
export function catching(t, stick) { return stick.x*t.tx-stick.y*t.tz >= K.pushStick; }
export function balance(t, p, dt) {
  const dx = t.vx - p.vx, dz = t.vz - p.vz, speed = Math.hypot(t.vx, t.vz);
  t.vx = p.vx; t.vz = p.vz;
  if (t.hard) return true;
  if (t.warn) {
    const stick = p.S.input.move; // 刹车还有余速，得真的往那边推才算救回
    if (catching(t,stick) && p.vx * t.tx + p.vz * t.tz >= K.save) { steady(t, p); t.brace = K.brace; t.saved++; return false; }
    t.warn += dt; return t.warn >= K.grace;
  }
  const k = Math.exp(-dt * K.drag);
  // 只减轻从静止加速的那一段。掉头途中速度也会过零，别误判成起步。
  t.starting = (t.starting || speed < K.save && Math.hypot(t.tx, t.tz) < K.brace) && dx * p.vx + dz * p.vz <= 0;
  const gain = Math.min(K.max, K.inertia + t.height * K.gain + (t.load || 0) * K.sway) * (t.starting || t.brace > 0 ? K.start : 1);
  t.brace -= dt; t.tx = t.tx * k + dx * gain; t.tz = t.tz * k + dz * gain;
  const m = Math.hypot(t.tx, t.tz); if (m >= 1) { t.warn = dt; t.tx /= m; t.tz /= m; }
  return false;
}

// 门洞按穿过中线算一次，贴着门框走或在门槛上停留都不重复刮
export function frame(t, x, z) {
  let near = Infinity, cross = false;
  for (const d of t.doors) {
    const h = !d.nx, side = h ? z - d.z : x - d.x, last = h ? t.z - d.z : t.x - d.x;
    if (Math.abs(h ? x - d.x : z - d.z) > d.n || d.solid?.on) continue;
    near = Math.min(near, Math.abs(side)); if ((last < 0) !== (side < 0)) cross = true;
  }
  t.x = x; t.z = z; t.duck = t.lv > 1 ? Math.max(0, 1 - near / K.duck) : 0;
  if (near > K.clear) t.passed = false;
  if (!cross || t.passed) return 0; t.passed = true;
  if (t.lv > 1 || t.height + K.base <= K.door) return 0;
  let n = 0, y = t.height + K.base;
  while (n < K.scrape && n < t.list.length && y > K.door) y -= t.list[t.list.length - ++n].dy;
  return n;
}

/** 一条有限长的线，头尾也要砸得着 */
export function under(f, g) {
  const x = g.x - f.x, z = g.z - f.z, d = Math.max(0, Math.min(f.len, x * f.dx + z * f.dz));
  return Math.hypot(x - d * f.dx, z - d * f.dz) <= K.width;
}

// 首尾必留。中间等分，每一段尽量挑显眼的货，原清单和真实塔高都不动。
const rank = { painting:3, coin:2, gold:1 };
export function layers(t) {
  const a = t.list, n = a.length, count = Math.min(n,K.layers);
  let h = 0, y = 0, lo = 0, slots = 0; t.visible.length = 0;
  for (let j=0; j<count; j++) {
    const hi = j===count-1 ? n : !j ? 1 : 1+Math.round(j*(n-2)/(count-2));
    let pick = lo;
    for (let i=lo+1; i<hi; i++) if ((rank[a[i].it.type]||0) > (rank[a[pick].it.type]||0)) pick = i;
    for (let i=lo; i<hi; i++) {
      const q = a[i]; slots += q.slots; q.end = h += q.dy;
      if (i===pick) { t.visible.push(q); q.base = y; y += q.dy; }
      else if (!q.hide) { q.t = 1; t.S.items.place(q.h,0,0,0,0,0,0,0); }
      q.hide = i!==pick;
    }
    lo = hi;
  }
  t.height = h; t.drawH = y; t.hand.empty = !n;
  // 只在增减货时重算。走速、体力和转向都让玩家自己的负重逻辑接手，不拖慢保安和伙计。
  t.counter.slots = slots; t.load = slots / t.counter.cap;
  t.hand.heft = t.load * K.heft + Math.min(1,h/K.tall) * K.high;
}
