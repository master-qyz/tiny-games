// 特效合景：在 scene.ts 的正式海天岛船之上接入特效系统、常驻活物、道具与奇遇物，验收只认这里的图。
// 参数沿用 scene.ts（r t wx view q isl…），另加：
//   props=1 船前方摆一圈道具；play=id@前,右,高,秒;… 相对船头播特效；life=mirage@前,右;ghostship@… 摆奇遇物；fwarm=秒 特效预热；amb=0 收起常驻活物
import './scene.ts';
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../src/render/engine';
import type { SeaLook } from '../src/core/types';
import type { LifeEnt, LifeKind } from '../src/world/api';
import { REGIONS } from '../src/data/regions';
import { SPECIES } from '../src/data/species/index';
import { createFx } from '../src/render/fx/index';
import { createFish } from '../src/render/fish/index';
import type { RegionId, Species } from '../src/core/types';
import { PROP_KINDS } from '../src/data/ids';
import { num, P } from './harness';

const W = globalThis as unknown as Record<string, unknown>; W.__ready = false;
const { engine } = W.__bench as { engine: Engine }, S = W.__scene as { pose: { x: number; y: number; z: number; yaw: number }; ocean: Parameters<ReturnType<typeof createFx>['setSea']>[0] & { heightAt(x: number, z: number): number }; go(o: Record<string, unknown>): Promise<void> };
const fx = createFx(engine); W.__fx = fx; let last: SeaLook | null = null;
const setSea = (r: string) => { const R = REGIONS[r as RegionId]; if (R.sea === last) return; last = R.sea; fx.setSea(S.ocean, R.sea); fx.setBed(R.seabed.depth); }; setSea(P.get('r') ?? 'sunny'); if (P.get('amb') === '0') fx.ambient.enabled = false;
/** 相对船头的落点：前、右 */
const at = (f: number, r: number, y = 0) => { const s = Math.sin(S.pose.yaw), c = Math.cos(S.pose.yaw), x = S.pose.x - s * f + c * r, z = S.pose.z - c * f - s * r; return new THREE.Vector3(x, S.ocean.heightAt(x, z) + y, z); };
const plays = (P.get('play') ?? '').split(';').filter(Boolean).map((q) => { const [id, a = ''] = q.split('@') as [string, string?], [f = 9, r = 0, y = 1.4, t = 0] = a.split(',').filter(Boolean).map(Number); return { id, f, r, y, t, done: false }; });
const lifes = (P.get('life') ?? '').split(';').filter(Boolean).map((q, i) => { const [kind, a = ''] = q.split('@') as [string, string?], [f = 60, r = 0] = a.split(',').filter(Boolean).map(Number), p = at(f, r); const e: LifeEnt = { id: i, kind: kind as LifeKind, x: p.x, z: p.z, r: 30, t: 10, dur: 999, heading: S.pose.yaw + 1.2, speed: 1, data: { near: num('near', 0.5), lamp: 1, arc: 0.4, blow: 1, fall: 1.2, amt: 1, h: 14, depth: 1.2 }, sp: P.get('sp') ?? undefined }; return { e, v: fx.createLifeView(e.kind, { createFish, species: (id) => (SPECIES as unknown as Record<string, Species>)[id] }) }; });
let propsDone = !P.has('props'); const putProps = () => PROP_KINDS.forEach((k, i) => { const p = fx.createProp(k), row = Math.floor(i / 6); p.at.copy(at(num('pf', 10) + row * 5.5, ((i % 6) - 2.5) * (2.9 + row * 1.2))); if (k === 'icefield') p.v = 1.6; });
let t0 = -1, n = 0; const tick = (f: FrameInfo) => { if (t0 < 0) t0 = f.t; const t = f.t - t0; if (!propsDone && t > num('fwarm', 2.5) - 1.1) { propsDone = true; putProps(); } for (const q of plays) if (!q.done && t >= q.t) { q.done = true; const a = at(q.f, q.r, q.y); fx.play(q.id, a, { v: num('v', 1), to: /beam|trail|\.chain/.test(q.id) ? at(q.f + 1, q.r + 4, q.y + 1.2) : undefined }); } for (const l of lifes) { l.e.t += f.dt; l.v.update(l.e, f, 1); } fx.update(f); n++; };
engine.addPre(-900, tick); fx.setUnit(num('unit', 1.9));
// 小尺寸空跑：让活物各就各位、浪花与道具站稳
{ const w = innerWidth, h = innerHeight; engine.resize(96, 54); const k = Math.round(num('fwarm', 2.5) * 30); for (let i = 0; i < k; i++) engine.render(1 / 30); engine.resize(w, h); void n; }
W.__goto = async (o: Record<string, unknown>) => { await S.go(o); if (o.r) setSea(o.r as string); fx.ambient.rebuild(); };
W.__ready = true;
