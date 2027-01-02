// 街上那间空摊，和摊上单独动的几样：盖着的白布、出租的牌子、开张拉的绳、一串灯、冰柜。
// 摊子朝 -z（街上、海那头），摊主站在 +z 这边。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import { clamp, damp, lerp, smooth } from '../../src/core/math';
import { patchMaterial } from '../../src/render/shared';
import { Pen, paint, type V3 } from '../set-pen';
import { glowCoat, group, hide, lamp, mesh, piece, type Item } from './bits';
import { gloss } from './gear';
import { ON } from './spots';

/** 空摊：蓝灰棚子、木柜台、一长溜石头砌的大烤架。k 白布掀开几成；n 炉火几成（0..1），点着了才红；星空鱼架上来，炉火自己就旺。牌子、灯串、绳子各是一样东西，模型自带的那份收掉 */
export function stall(st: Stage, busy: () => boolean): Item {
  const g = piece('stalls', 'StallEmpty'), hot = piece('stalls', 'Coals'), l = lamp(), c = cloth(), o = group(g.root, hot.root, c.o), fire = st.engine.lights.add({ x: 0, y: -1e3, z: 0, r: 5, col: [10, 4.6, 1.6], k: 0, prio: 2 }), at = new THREE.Vector3(), G = ON.stall.grill; hot.root.position.set(G[0], 1.047, G[2]); hot.root.visible = false;
  void g.ready.then(() => hide(g, 'Sign', 'Lights', 'Rope', 'Coals')); let lit = false, heat = 0; void hot.ready.then((ok) => { if (!ok) return; const q = hot.node('Coals'); if (q) { q.visible = true; /* 炭在模型里是缩成一个点藏着的，放回原样 */ q.scale.setScalar(1); } hot.root.traverse((m) => { m.frustumCulled = false; }); l.wear(hot); lit = true; });
  return { o, len: 2.6, beam: 1.8, off: () => { fire.k = heat = 0; }, set(q, f) { c.lift(q.k); heat = damp(heat, Math.max(clamp(q.n), busy() ? 1 : 0), 2.5, f.dt); hot.root.visible = lit && heat > 0.01; l.fire.value = heat * (0.93 + 0.07 * Math.sin(f.t * 5.7) * Math.sin(f.t * 3.1)); at.set(G[0], 1.75, G[2]).applyMatrix4(o.matrixWorld); fire.x = at.x; fire.y = at.y; fire.z = at.z; fire.k = heat * (0.9 + 0.1 * Math.sin(f.t * 11) * Math.sin(f.t * 7.3)); } };
}
/** 罩着烤架的白布。掀开时整张往摊主这头滑，中间鼓起来一下，最后堆在地上 */
function cloth() {
  const nu = 18, nv = 22, p = new Pen(62); p.ink('#fbf8f0', 0, 0); p.grid(nu, nv, (u, v) => [u, v, 0]); const g = p.pack(), m = paint({ react: 0.3, rough: 0.9 }); m.side = THREE.DoubleSide; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.cast = 'near'; o.frustumCulled = false; const P = g.attributes.position as THREE.BufferAttribute; g.deleteAttribute('normal');
  // 沿着布走的那条路：街那面搭到柜台上 → 架面 → 摊主这面垂下去 → 地上
  const zf = -0.84, zb = -0.02, y1 = 1.235, low = 0.965, down = y1 - 0.03, path = (s: number): [number, number] => { const a = y1 - low, b = zb - zf; if (s < a) return [low + s, zf - 0.04 * (1 - s / a)]; if (s < a + b) return [y1, zf + s - a]; if (s < a + b + down) return [y1 - (s - a - b), zb + 0.05 * smooth(0, 0.4, s - a - b)]; const t = s - a - b - down; return [0.03 + 0.09 * Math.abs(Math.sin(t * 11)), zb + 0.08 + Math.min(t * 0.3, 0.42)]; }, LEN = y1 - low + (zb - zf) + 0.5, END = y1 - low + (zb - zf) + down - 0.35; let was = -1;
  const put = (k: number) => { const s0 = k * END, up = Math.sin(Math.PI * k) * 0.5; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, x = (u - 0.5) * 2, [y, z] = path(s0 + v * LEN), side = smooth(0.84, 1, Math.abs(x)), on = smooth(0.95, 1.2, y), w = Math.sin(x * 9 + v * 3) * 0.022 * (1 - on) + Math.sin(x * 4.1 + v * 9) * 0.006; P.setXYZ(j * (nu + 1) + i, x * (1.0 - 0.03 * side * on) * (1 - 0.12 * k * (1 - on)), Math.max(0.02, y - 0.22 * side * on * (1 - k) + up * Math.sin(Math.PI * v) * (1 - 0.3 * x * x)), z + w + up * 0.25 * v); } P.needsUpdate = true; g.computeVertexNormals(); g.attributes.normal!.needsUpdate = true; };
  return { o, lift(k: number) { k = clamp(k); if (Math.abs(k - was) > 1e-3) { put(k); was = k; } } };
}

/** 牌子：两根绳吊着一块木板，板上钉张白纸写字，原点在上头挂的地方。n：0 出租，1 不卖，2 开张 */
const WORDS = [['出租', '一晚200'], ['不卖！', ''], ['开张', '一块100']] as const;
export function sign(): Item {
  const g = piece('stalls', 'Sign'), S = 1.3; g.root.scale.setScalar(S); const c = document.createElement('canvas'); c.width = 768; c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.3).rotateY(Math.PI), patchMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), { react: 0.3 })); face.position.set(0, -0.489 * S, -0.064 * S); face.receiveShadow = true; face.userData.cast = 'none'; let was = -1;
  const draw = (n: number) => { const x = c.getContext('2d')!, [a, b] = WORDS[clamp(n, 0, 2)]!, f = '"HW Shout","PingFang SC","Noto Sans CJK SC","Noto Sans SC",sans-serif', A = `900 148px ${f}`, B = `900 104px ${f}`; x.fillStyle = '#fff6e2'; x.fillRect(0, 0, 768, 256); x.strokeStyle = '#21407c'; x.lineWidth = 9; x.strokeRect(13, 13, 742, 230); x.textBaseline = 'middle'; x.font = B; const wb = b ? x.measureText(b).width + 34 : 0; x.font = A; const wa = x.measureText(a).width, x0 = 384 - (wa + wb) / 2; x.fillStyle = '#c8362a'; x.fillText(a, x0, 134); x.fillStyle = '#21407c'; x.font = B; x.fillText(b, x0 + wa + 34, 138); t.needsUpdate = true; };
  const it: Item = { o: group(g.root, face), len: 1, beam: 0.4, set(q, f) { const n = Math.round(q.n); if (n !== was) { draw(n); was = n; void document.fonts?.load('900 60px "HW Shout"', WORDS[clamp(n, 0, 2)]!.join('')).then(() => draw(was), () => {}); } it.o.children[0]!.rotation.x = it.o.children[1]!.rotation.x = Math.sin(f.t * 1.2) * 0.02; } }; return it;
}

/** 开张拉的绳：粗麻绳垂下来，末了一个大绳结。原点在棚顶穿绳的地方，绳结在底下 0.65 米，k 拉下来几成 */
export function rope(): Item { const g = piece('stalls', 'Rope'), o = g.root; let k = 0; return { o: group(o), len: 0.5, beam: 0.5, off() { k = 0; }, set(q, f) { k = damp(k, q.k, 18, f.dt); o.position.y = -0.34 * k; o.rotation.z = Math.sin(f.t * 1.6) * 0.03 * (1 - k); } }; }

/** 灯串多长 */
const W = 2.24;
/** 摊上那串灯：十二只灯泡，从左往右一只只亮。k 亮到几成。原点在棚前横梁正中 */
export function lights(st: Stage): Item {
  const { lit, m } = glowCoat(), p = new Pen(65), N = 12, y = (x: number) => -0.04 - 0.13 * Math.abs(Math.sin((x / W) * Math.PI * 3)); p.jit = 0; p.ink('#2b3140'); { const P: V3[] = Array.from({ length: 25 }, (_, i) => { const x = lerp(-W / 2, W / 2, i / 24); return [x, y(x), 0]; }); p.tube(P, P.map(() => 0.008), 4); } for (let i = 0; i < N; i++) { const x = lerp(W / 2 - 0.1, -W / 2 + 0.1, i / (N - 1)), b = y(x); p.ink('#2b3140'); p.cyl(x, b - 0.055, 0, 0.018, 0.02, 0.05, 6); p.ink('#ffdcae', 8); p.m[1] = i; p.m[2] = (i * 97) % 255; p.ball(x, b - 0.1, 0, 0.046, 0.056, 0.046); }
  const o = mesh(p, m, false), g = group(o), at = new THREE.Vector3(), L = [-0.7, 0.7].map((x) => ({ x, l: st.engine.lights.add({ x: 0, y: -1e3, z: 0, r: 5.5, col: [9, 6.6, 4], k: 0, prio: 2 }) })); return { o: g, len: W, beam: 0.3, off: () => { for (const q of L) q.l.k = 0; }, set(q) { lit.set(q.k * N, 4.5, 0.05); for (const { x, l } of L) { at.set(x, -0.35, -0.35).applyMatrix4(g.matrixWorld); l.x = at.x; l.y = at.y; l.z = at.z; l.k = clamp(q.k * 2 - (x > 0 ? 0 : 1)); } } };
}

/** 冰柜：白的卧柜，蓝腰线，两扇结了霜的推拉盖 */
export function freezer(): Item { const p = new Pen(66); p.jit = 0; p.ink('#f4f7f8'); p.rbox(0, 0.06, 0, 1.25, 0.74, 0.7, 0.06, { seg: 2, b: 0.01 }); p.ink('#2f9fb0'); p.rbox(0, 0.5, 0, 1.262, 0.1, 0.712, 0.064, { seg: 2, b: 0.002, open: true }); p.ink('#39424f'); p.box(0, 0, 0, 1.15, 0.06, 0.6, 55); p.ink('#c8d3dc'); p.rbox(0, 0.8, 0, 1.28, 0.05, 0.73, 0.06, { seg: 2, b: 0.012 }); p.ink('#a9dbe8'); for (const [x, y] of [[-0.3, 0.852], [0.3, 0.858]] as const) p.box(x, y, 0, 0.58, 0.008, 0.58, 63); p.ink('#ffffff'); for (const [x, y] of [[-0.3, 0.861], [0.3, 0.867]] as const) { p.poly([[x - 0.25, y, 0.24], [x - 0.02, y, 0.24], [x + 0.2, y, -0.24], [x - 0.03, y, -0.24]]); p.box(x + (x < 0 ? 0.24 : -0.24), y - 0.004, 0, 0.03, 0.03, 0.22, 63); } p.ink('#39424f'); for (let i = 0; i < 4; i++) p.box(0.42, 0.14 + i * 0.05, -0.352, 0.28, 0.02, 0.01, 63); return { o: group(mesh(p, gloss())), len: 1.25, beam: 0.7 }; }
