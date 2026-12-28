/** 右上小地图：地形底图 + 单位/任务/队友/撤离点/安全圈；时辰与昼夜。 */
import { useEffect, useRef } from 'preact/hooks';
import type { App } from '../../app';
import type { WeatherId } from '../../../shared/types';
import { isRealm } from '../../../shared/data';
import { Ico, icoPath } from '../icons';
import { touch, marks, waypoint } from '../local';
import { MARK } from './center';
import { guideAim } from './guide';
import { explore, fogOf, mapFrom, mapImg, placeKnown, placesOf, questTargets, trackedQuest, withWays, type Place, type Target } from './mapdata';

export const WEATHER_NAME: Record<WeatherId, string> = { clear: '晴', rain: '雨', storm: '雷雨', snow: '雪', blizzard: '暴雪', sand: '沙暴', ash: '灰烬', fog: '雾', wind: '大风', aurora: '极光', spiritrain: '灵雨' };
const HOURS = '子丑寅卯辰巳午未申酉戌亥';
export const clockText = (t: number) => { const h = t * 24; return `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor(h * 60 / 10) * 10 % 60).padStart(2, '0')}`; };
export const shichen = (t: number) => HOURS[Math.floor((t * 24 + 1) / 2) % 12] + '时';
export const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
/** 由世界坐标差给出方位（北=-z） */
export const bearing = (dx: number, dz: number) => DIRS[Math.round((Math.atan2(dx, -dz) / (Math.PI / 4) + 8)) % 8];
const paths = new Map<string, Path2D>(); const P2 = (id: string) => { let p = paths.get(id); if (!p) paths.set(id, p = new Path2D(icoPath(id))); return p; };
/** 在地图上画图标徽点 */
export function badge(c: CanvasRenderingContext2D, x: number, y: number, r: number, icon: string, color: string, ring = '#0f2224') {
  c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = '#17153b'; c.fill(); c.lineWidth = r * 0.16; c.strokeStyle = color; c.stroke(); const k = r * 1.2 / 24; c.save(); c.translate(x - 12 * k, y - 12 * k); c.scale(k, k); c.strokeStyle = color; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.stroke(P2(icon)); c.restore(); void ring;
}
export function arrow(c: CanvasRenderingContext2D, x: number, y: number, rot: number, r: number, fill: string) { c.save(); c.translate(x, y); c.rotate(Math.PI - rot); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.68, r * 0.78); c.lineTo(0, r * 0.38); c.lineTo(-r * 0.68, r * 0.78); c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = r * 0.2; c.strokeStyle = 'white'; c.stroke(); c.restore(); }
let cacheKey: unknown = '', cacheLit: unknown, cachePlaces: Place[] = []; const places = (app: App) => { const w = app.store.info!, l = app.store.ways.value; if (cacheKey !== w.key || cacheLit !== l) { cacheKey = w.key; cacheLit = l; cachePlaces = withWays(placesOf(w), w, l); } return cachePlaces; };

/** 小地图是圆角方形（与 hud.css 的 .mini 一致：左下角 11%，其余 36%）：从中心朝 (dx,dy) 走到边缘的距离 */
export const rim = (dx: number, dy: number, R: number) => {
  const c = R - R * 2 * (dx < 0 && dy > 0 ? .11 : .36), x = Math.abs(dx), y = Math.abs(dy), l = Math.hypot(x, y) || 1, t = R / (Math.max(x, y) || 1);
  if (x * t <= c || y * t <= c) return l * t;
  const b = (x + y) * c / l; return b + Math.sqrt(Math.max(0, b * b - 2 * c * c + (R - c) ** 2));
};
export function Minimap({ app }: { app: App }) {
  const ref = useRef<HTMLCanvasElement>(null), small = touch.value, S = small ? 58 : 138, s = app.store, w = s.world.value;
  useEffect(() => {
    const cv = ref.current; if (!cv) return; const dpr = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = S * dpr; const c = cv.getContext('2d')!; let raf = 0, last = 0, n = 0, tg: Target[] = []; mapFrom(() => s.me.z);
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); if (now - last < 80) return; last = now; const w = s.info, m = mapImg(w); if (!w || !m || document.hidden) return; const me = s.me; if (n++ % 6 === 0) { explore(w, me.x, me.z); tg = questTargets(s, w); }
      const R = S / 2, Z = (small ? 1.05 : 2.35) * (isRealm(w.def.id) ? 1.25 : 1), cx = S / 2, cy = S / 2, X = (x: number) => cx + (x - me.x) * Z, Y = (z: number) => cy + (z - me.z) * Z;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.lineJoin = 'round'; c.beginPath(); c.rect(0, 0, S, S); c.fillStyle = w.def.terrain.void !== undefined ? '#c5edff' : '#16302f'; c.fill(); c.clip();
      const src = R / Z, sx = (me.x - src + m.half) * m.scale, sy = (me.z - src + m.half) * m.scale, sw = src * 2 * m.scale; c.imageSmoothingEnabled = true; c.drawImage(m.cv, sx, sy, sw, sw, cx - R, cy - R, R * 2, R * 2);
      const rm = s.realm.value; if (rm) { c.beginPath(); c.rect(0, 0, S, S); c.arc(X(rm.cx), Y(rm.cz), rm.r * Z, 0, 6.2832, true); c.fillStyle = 'rgba(150,70,190,.42)'; c.fill('evenodd'); c.beginPath(); c.arc(X(rm.cx), Y(rm.cz), rm.r * Z, 0, 6.2832); c.strokeStyle = '#e4b8ff'; c.lineWidth = 1.6; c.stroke(); }
      const f = fogOf(w), pr = small ? 5 : 8; for (const p of places(app)) { const x = X(p.x), y = Y(p.z); if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) < R + 4 && placeKnown(f, p)) badge(c, x, y, pr, p.icon, p.color); }
      // 单位
      for (const e of s.ents.values()) {
        const v = e.v; if (e.id === s.you || Math.abs(e.x - me.x) > src || Math.abs(e.z - me.z) > src) continue; let col = '', r = small ? 2 : 2.6;
        if (v.k === 'beast') { if (v.boss) { col = '#ff5b3c'; r = 5; } else if (v.owner !== undefined) { if (v.owner !== s.you) continue; col = '#74d3a4'; } else if (v.shiny || v.mut) { col = '#ffd05a'; r = 3.6; } else { const a = v.mood === 'angry' || v.mood === 'alert'; col = a ? '#ff5a4d' : '#3cac44'; r = small ? 2.5 : 5; } }
        else if (v.k === 'raider') { col = '#ff4a5a'; r = 3.2; } else if (v.k === 'drop') { col = '#fff3b8'; r = 1.4; } else if (v.k === 'chest' && !(v.data?.open)) { if (rm) { col = '#e6bd63'; r = 2.8; } } else if (v.k === 'portal') { col = '#d59bff'; r = 4; } else if (v.k === 'grave') { col = '#c9d3bf'; r = 3; } else if (v.k === 'node' && s.want?.ids.includes(v.def ?? '') && (v.hpp ?? 1) > 0) { col = '#126abb'; r = small ? 1.5 : 2.5; }
        if (!col) continue; c.beginPath(); c.arc(X(e.x), Y(e.z), r, 0, 6.2832); c.fillStyle = col; c.fill(); if (r > 2 && col !== '#3cac44') { c.lineWidth = small ? 1.4 : 2.6; c.strokeStyle = 'white'; c.stroke(); }
      }
      c.restore();
      // 贴边标记
      const edge = (x: number, z: number, icon: string, col: string, r = pr) => { let dx = X(x) - cx, dy = Y(z) - cy; const d = Math.hypot(dx, dy), M = rim(dx, dy, R) - r; if (d > M) { dx *= M / d; dy *= M / d; r *= 0.86; } 
        if (icon === 'flag' || icon === 'down') {
          c.save(); c.translate(cx, cy); c.lineCap = 'round'; c.lineWidth = small ? 1.8 : 3.5; c.strokeStyle = '#17153b';
          c.setLineDash([.1, small ? 4 : 9]); c.beginPath(); c.moveTo(0, 0); c.lineTo(dx, dy); c.stroke(); c.setLineDash([]);
          c.translate(dx, dy); c.rotate(Math.PI / 4); c.fillStyle = '#ffdc20'; c.fillRect(-r, -r, r * 2, r * 2); c.strokeRect(-r, -r, r * 2, r * 2); c.restore();
        } else badge(c, cx + dx, cy + dy, r, icon, col);
       };
      const q = trackedQuest(s), aim = guideAim(app);
      if (aim) edge(aim.x, aim.z, 'down', '#8ff0c4', pr + 1);
      else for (const t of tg) if (t.quest === q?.id) edge(t.x, t.z, 'flag', '#ffd98a', pr + 1);
      if (rm) for (const e of rm.extracts) edge(e.x, e.z, 'exit', e.state === 'open' ? '#74d3a4' : '#8fa39a', pr + 1);
      const wp = waypoint.value; if (wp?.key === w.key) edge(wp.x, wp.z, 'pin', '#ff8f78', pr + 1); for (const k of marks.value) { const i = MARK(k.kind, k.by); edge(k.x, k.z, i.icon, i.color); }
      for (const p of s.party.value) if (p.id !== s.you && p.world === w.key) { const e = s.ents.get(p.id), x = e?.x ?? p.x, z = e?.z ?? p.z; let dx = X(x) - cx, dy = Y(z) - cy; const d = Math.hypot(dx, dy), M = rim(dx, dy, R) - 5; if (d > M) { dx *= M / d; dy *= M / d; } c.beginPath(); c.arc(cx + dx, cy + dy, small ? 3.4 : 4.4, 0, 6.2832); c.fillStyle = p.downed ? '#ff8f78' : '#7cc7ff'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#fff'; c.stroke(); }
      arrow(c, cx, cy, me.rot, small ? 7 : 15, '#ff5a4d');
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [S]);
  const t = s.time.value, realm = w && isRealm(w.def.id);
  const detail = [w?.def.name, !realm && '第 ' + s.day.value + ' 日', shichen(t), WEATHER_NAME[s.weather.value]].filter(Boolean).join(' · ');
  return <div class="mini"><button class="on" onClick={() => app.ui.open('map')} aria-label="打开地图" title={detail} aria-description={detail}><canvas ref={ref} style={{ width: S, height: S }} /></button>
    <div class="where outline num">{t > .25 && t < .75 ? <Ico id="sun" /> : <svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 16A10 10 0 0 1 8 3 10 10 0 1 0 21 16" /></svg>}{clockText(t)}</div>
  </div>;
}
