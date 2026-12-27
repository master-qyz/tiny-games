/** 右上小地图：地形底图 + 单位/任务/队友/撤离点/安全圈；边环以十二时辰示昼夜。 */
import { useEffect, useRef } from 'preact/hooks';
import type { App } from '../../app';
import type { WeatherId } from '../../../shared/types';
import { isRealm } from '../../../shared/data';
import { icoPath } from '../icons';
import { compact, marks, phone, waypoint } from '../local';
import { MARK } from './center';
import { guideAim } from './guide';
import { explore, fogOf, mapFrom, mapImg, placeKnown, placesOf, questTargets, trackedQuest, type Place, type Target } from './mapdata';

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
  c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = '#102527'; c.fill(); c.lineWidth = r * 0.16; c.strokeStyle = color; c.stroke(); const k = r * 1.2 / 24; c.save(); c.translate(x - 12 * k, y - 12 * k); c.scale(k, k); c.strokeStyle = color; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.stroke(P2(icon)); c.restore(); void ring;
}
export function arrow(c: CanvasRenderingContext2D, x: number, y: number, rot: number, r: number, fill: string) { c.save(); c.translate(x, y); c.rotate(Math.PI - rot); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.68, r * 0.78); c.lineTo(0, r * 0.38); c.lineTo(-r * 0.68, r * 0.78); c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = r * 0.2; c.strokeStyle = '#0f2224'; c.stroke(); c.restore(); }
let cacheKey = '', cachePlaces: Place[] = []; const places = (app: App) => { const w = app.store.info!; if (cacheKey !== w.key) { cacheKey = w.key; cachePlaces = placesOf(w); } return cachePlaces; };

export function Minimap({ app }: { app: App }) {
  const ref = useRef<HTMLCanvasElement>(null), small = compact.value, S = phone.value ? 76 : small ? 104 : 172, s = app.store, w = s.world.value;
  useEffect(() => {
    const cv = ref.current; if (!cv) return; const dpr = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = S * dpr; const c = cv.getContext('2d')!; let raf = 0, last = 0, n = 0, tg: Target[] = []; mapFrom(() => s.me.z);
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); if (now - last < 80) return; last = now; const w = s.info, m = mapImg(w); if (!w || !m || document.hidden) return; const me = s.me; if (n++ % 6 === 0) { explore(w, me.x, me.z); tg = questTargets(s, w); }
      const R = S / 2 - (S < 100 ? 5 : small ? 7 : 11), Z = (S < 100 ? 0.8 : small ? 1.0 : 1.35) * (isRealm(w.def.id) ? 1.25 : 1), cx = S / 2, cy = S / 2, X = (x: number) => cx + (x - me.x) * Z, Y = (z: number) => cy + (z - me.z) * Z;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 6.2832); c.fillStyle = w.def.terrain.void !== undefined ? '#8fb3bd' : '#16302f'; c.fill(); c.clip();
      const src = R / Z, sx = (me.x - src + m.half) * m.scale, sy = (me.z - src + m.half) * m.scale, sw = src * 2 * m.scale; c.imageSmoothingEnabled = true; c.drawImage(m.cv, sx, sy, sw, sw, cx - R, cy - R, R * 2, R * 2);
      const rm = s.realm.value; if (rm) { c.beginPath(); c.arc(cx, cy, R + 2, 0, 6.2832); c.arc(X(rm.cx), Y(rm.cz), rm.r * Z, 0, 6.2832, true); c.fillStyle = 'rgba(150,70,190,.42)'; c.fill('evenodd'); c.beginPath(); c.arc(X(rm.cx), Y(rm.cz), rm.r * Z, 0, 6.2832); c.strokeStyle = '#e4b8ff'; c.lineWidth = 1.6; c.stroke(); }
      // 视野扇
      const yaw = app.ctl.yaw; c.save(); c.translate(cx, cy); c.rotate(Math.PI - yaw); const gr = c.createRadialGradient(0, 0, 3, 0, 0, R * 0.62); gr.addColorStop(0, 'rgba(255,248,214,.42)'); gr.addColorStop(1, 'rgba(255,248,214,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R * 0.62, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); c.fill(); c.restore();
      const f = fogOf(w), pr = S < 100 ? 5 : small ? 6 : 8; for (const p of places(app)) { const x = X(p.x), y = Y(p.z); if (Math.hypot(x - cx, y - cy) < R + 4 && placeKnown(f, p)) badge(c, x, y, pr, p.icon, p.color); }
      // 单位
      for (const e of s.ents.values()) {
        const v = e.v; if (e.id === s.you || Math.abs(e.x - me.x) > src || Math.abs(e.z - me.z) > src) continue; let col = '', r = small ? 2 : 2.6;
        if (v.k === 'beast') { if (v.boss) { col = '#ff5b3c'; r = 5; } else if (v.owner !== undefined) { if (v.owner !== s.you) continue; col = '#74d3a4'; } else if (v.shiny || v.mut) { col = '#ffd05a'; r = 3.6; } else { const a = v.mood === 'angry' || v.mood === 'alert'; col = a ? '#ff6b4a' : 'rgba(255,214,170,.85)'; } }
        else if (v.k === 'raider') { col = '#ff4a5a'; r = 3.2; } else if (v.k === 'drop') { col = '#fff3b8'; r = 1.4; } else if (v.k === 'chest' && !(v.data?.open)) { if (rm) { col = '#e6bd63'; r = 2.8; } } else if (v.k === 'portal') { col = '#d59bff'; r = 4; } else if (v.k === 'grave') { col = '#c9d3bf'; r = 3; } else if (v.k === 'node' && s.want?.ids.includes(v.def ?? '') && (v.hpp ?? 1) > 0) { col = '#8ff0c4'; r = small ? 1.8 : 2.2; }
        if (!col) continue; c.beginPath(); c.arc(X(e.x), Y(e.z), r, 0, 6.2832); c.fillStyle = col; c.fill(); if (r > 2) { c.lineWidth = 1; c.strokeStyle = 'rgba(10,24,26,.8)'; c.stroke(); }
      }
      c.restore();
      // 贴边标记
      const edge = (x: number, z: number, icon: string, col: string, r = pr) => { let dx = X(x) - cx, dy = Y(z) - cy; const d = Math.hypot(dx, dy), M = R - r * 0.4; if (d > M) { dx *= M / d; dy *= M / d; r *= 0.86; } badge(c, cx + dx, cy + dy, r, icon, col); };
      const q = trackedQuest(s); for (const t of tg) if (t.quest === q?.id) edge(t.x, t.z, 'flag', '#ffd98a', pr + 1); const aim = guideAim(app); if (aim) edge(aim.x, aim.z, 'down', '#8ff0c4', pr + 1); if (rm) for (const e of rm.extracts) edge(e.x, e.z, 'exit', e.state === 'open' ? '#74d3a4' : '#8fa39a', pr + 1);
      const wp = waypoint.value; if (wp?.key === w.key) edge(wp.x, wp.z, 'pin', '#ff8f78', pr + 1); for (const k of marks.value) { const i = MARK(k.kind, k.by); edge(k.x, k.z, i.icon, i.color); }
      for (const p of s.party.value) if (p.id !== s.you && p.world === w.key) { const e = s.ents.get(p.id), x = e?.x ?? p.x, z = e?.z ?? p.z; let dx = X(x) - cx, dy = Y(z) - cy; const d = Math.hypot(dx, dy); if (d > R - 5) { dx *= (R - 5) / d; dy *= (R - 5) / d; } c.beginPath(); c.arc(cx + dx, cy + dy, small ? 3.4 : 4.4, 0, 6.2832); c.fillStyle = p.downed ? '#ff8f78' : '#7cc7ff'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#fff'; c.stroke(); }
      arrow(c, cx, cy, me.rot, small ? 6.5 : 8, '#fdf6e0');
      rim(c, cx, cy, R, s.time.value, small);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [S]);
  const t = s.time.value, realm = w && isRealm(w.def.id);
  return <div class="mini"><button class="on" onClick={() => app.ui.open('map')} aria-label="打开地图"><canvas ref={ref} style={{ width: S, height: S }} /></button><div class="where">{!realm && <b>{w?.def.name}</b>}{!realm && <span>{small ? '' : `第 ${s.day.value} 日　`}{shichen(t)} {clockText(t)}</span>}{!small && !realm && <span>{WEATHER_NAME[s.weather.value]}</span>}</div></div>;
}
/** 时辰环：上半为昼、下半为夜，日月沿环而行 */
function rim(c: CanvasRenderingContext2D, x: number, y: number, R: number, t: number, small: boolean) {
  const r = R + (small ? 3 : 5), w = small ? 3 : 5; c.lineWidth = w + 2; c.strokeStyle = '#0f2224'; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke(); c.lineWidth = w; const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#f0d58a'); g.addColorStop(0.42, '#9fc9a8'); g.addColorStop(0.58, '#4a7a80'); g.addColorStop(1, '#26345e'); c.strokeStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
  if (!small) { c.strokeStyle = 'rgba(15,34,36,.7)'; c.lineWidth = 1; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; c.beginPath(); c.moveTo(x + Math.cos(a) * (r - w / 2), y + Math.sin(a) * (r - w / 2)); c.lineTo(x + Math.cos(a) * (r + w / 2), y + Math.sin(a) * (r + w / 2)); c.stroke(); } }
  const a = (t - 0.5) * 6.2832 - Math.PI / 2, sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r, day = t > 0.25 && t < 0.75, q = small ? 4 : 6; c.beginPath(); c.arc(sx, sy, q, 0, 6.2832); c.fillStyle = day ? '#ffdf7a' : '#e8f0ff'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#0f2224'; c.stroke(); if (!day) { c.beginPath(); c.arc(sx + q * 0.4, sy - q * 0.3, q * 0.72, 0, 6.2832); c.fillStyle = '#26345e'; c.fill(); }
}
