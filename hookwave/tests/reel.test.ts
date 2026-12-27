// 真模拟 + 真导演镜头 + 真船，只有海面、特效与显卡是替身：跃水与起鱼的每一帧，整条鱼都在画里，跃在空中时不和钓手叠成一团。
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFightView } from '../src/render/fightview';
import { createBoat } from '../src/render/boat';
import { hullOf, newHull } from '../src/render/fit';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight';
import { SPECIES_MAP } from '../src/data/species';
import { SHIPS, type ShipId } from '../src/data/ids';
import { Rng } from '../src/core/rng';


/** 只有镜头要用到的那几样是真的，其余问什么都有、做什么都不出声 */
const mute = (o: object): never => new Proxy(o, { get: (t, k) => (k in t ? (t as Record<PropertyKey, unknown>)[k] : () => 0) }) as never;
// 船漆要一张画布：给一张画了也不留痕迹的
const paint: never = mute({ getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), measureText: () => ({ width: 10 }), createLinearGradient: () => mute({}), createRadialGradient: () => mute({}) });
(globalThis as Record<string, unknown>).document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint }) };
interface Frame { t: number; phase: string; y: number; d: number; out: number; size: number; lap: number; front: boolean; fov: number; /** 鱼的侧面有多正对镜头 0..1 */ side: number; /** 人头离画面中心多远，1 是边 */ head: number }
function film(id: string, ship: ShipId, aspect: number, o: { land?: boolean; sec?: number; seed?: number; len?: number } = {}): Frame[] {
  const sp = SPECIES_MAP.get(id)!, seed = o.seed ?? 5, camera = new THREE.PerspectiveCamera(50, aspect, 0.15, 9000), scene = new THREE.Scene(), W = SHIPS[ship]!;
  const engine = mute({ scene, camera, time: 0, q: { level: 'low' }, renderer: { domElement: { clientWidth: 900 * aspect, clientHeight: 900 } }, final: { askFlash: () => 0 }, points: [], lights: { add: (l: object) => l, remove() {} }, setShadowFocus() {} }), ocean = mute({ heightAt: () => 0, features: [], split: { on: 0 } }), fx = mute({ lens: {} });
  const boat = createBoat(engine, ship); boat.sea = () => 0; const fish = makeFish(sp, new Rng(seed), { region: sp.regions[0]!, mood: null, len: o.len });
  const sim = createFight(plainSetup(fish, fish.pow + 1, seed, { skipBite: true })), B = bot(3, seed);
  const v = createFightView({ engine, ocean, boat, fx, beam: W.beam, species: (k) => SPECIES_MAP.get(k)! }), hull = newHull(), head = new THREE.Vector3(), P = new THREE.Vector3(), out: Frame[] = []; let end = 0;
  for (let n = 0; n < 60 * (o.sec ?? 60) && end < 45; n += 2) {
    for (let i = 0; i < 2; i++) { const s = sim.state; s.line.hp = s.line.hpMax; if (o.land) s.fish.stamina = Math.min(s.fish.stamina, 0); else s.fish.stamina = Math.max(s.fish.stamina, s.fish.staminaMax * 0.5); sim.step(B(s, sim.ctx)); }
    const s = sim.state; v.update({ t: n / 60, dt: 1 / 30, camera, frame: n } as never, s, sim.drain(), { real: 1 / 30 }); if (s.phase === 'done') end++; const O = v.fish!.object, L = fish.len; hullOf(O.matrixWorld, L, L * Math.max(0.1, (sp.look.h ?? 0.22) * 0.5), hull);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of hull) { P.copy(p).project(camera); x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y); } boat.head(head); P.copy(head).project(camera); const ax = P.x, ay = P.y, headOut = Math.max(Math.abs(ax), Math.abs(ay)), near = head.distanceTo(camera.position); P.copy(head).setY(head.y - 0.7).project(camera); const hw = (0.3 / Math.max(0.5, near)) * camera.projectionMatrix.elements[0]!, ox = Math.min(x1, ax + hw) - Math.max(x0, ax - hw), oy = Math.min(y1, ay) - Math.max(y0, P.y);
    out.push({ t: n / 60, phase: s.outcome ?? s.phase, y: s.fish.y, d: Math.hypot(s.fish.x - s.boat.x, s.fish.z - s.boat.z), out: Math.max(-x0, x1, -y0, y1), size: Math.max(x1 - x0, y1 - y0) / 2, lap: ox > 0 && oy > 0 ? Math.min(1, ox / (2 * hw)) : 0, front: near < O.position.distanceTo(camera.position), fov: camera.fov, side: Math.abs(P.setFromMatrixColumn(O.matrixWorld, 0).setY(0).normalize().dot(head.copy(camera.position).sub(O.position).setY(0).normalize())), head: headOut });
  }
  v.dispose(); return out;
}
void describe; void expect;
const cases: [string, ShipId, number][] = [['mahi', 'skiff', 16 / 9], ['gianttrevally', 'skiff', 1.44], ['mako', 'roadie', 16 / 9], ['threshershark', 'skiff', 2.16], ['orca', 'mainstage', 16 / 9]];
describe('起鱼', () => {
  it.each(cases)('%s 在 %s 上，画幅 %f：从出水到拿稳，整条鱼一直在画内，不从人身前糊过去', (id, ship, aspect) => {
    const f = film(id, ship, aspect, { land: true }), k = f.findLastIndex((q) => q.phase !== 'landing' && q.phase !== 'landed'), g = f.slice(k + 1).filter((q, i) => i > 15), up = g.filter((q) => q.phase === 'landing' && q.y > 0);
    expect(g.at(-1)!.phase).toBe('landed'); expect(Math.max(...g.filter((q) => q.phase === 'landed').map((q) => q.head)), '亮相时人头在画内').toBeLessThan(0.97); expect(Math.max(...g.map((q) => q.out))).toBeLessThan(0.95); expect(up.filter((q) => q.lap > 0.5 && !q.front).length).toBeLessThan(4); expect(g.at(-1)!.size, '亮相时鱼不能是一个尾巴尖').toBeGreaterThan(0.25); expect(g.at(-1)!.side, id + '侧面朝着镜头').toBeGreaterThan(0.7);
  }, 30000);
});
describe('跃水', () => {
  it.each([['mahi', 'skiff', 16 / 9], ['mako', 'skiff', 1.44], ['threshershark', 'roadie', 2.16]] as [string, ShipId, number][])('%s 在 %s 上，画幅 %f：滞空时整条鱼在画内', (id, ship, aspect) => {
    const f = film(id, ship, aspect, { sec: 40 }); let air = 0, n = 0, bad = 0, lap = 0; for (const q of f) { air = q.y > 0.12 ? air + 1 : 0; if (air < 6) continue; n++; if (q.out > 1) bad++; if (q.lap > 0.5 && !q.front) lap++; }
    expect(n).toBeGreaterThan(20); expect(bad / n).toBeLessThan(0.02); expect(lap / n).toBeLessThan(0.1);
  }, 30000);
});
