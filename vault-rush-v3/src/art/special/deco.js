// 特殊地点送回老街的四样大摆设，各交一份能单独摆的模型：xxxProp() → { root, … }。每样不超过 6,000 面、4 次绘制。
// 街上摆在哪、谁围着玩、点了怎么样在 street/decor/<id>.js；那边直接用这里导出的几何函数拼进街区的合批里，不走 Prop。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { toyMat } from '../materials.js';
import { cachedGeo } from '../kit.js';
import { RIG, jawTurn, tigerParts } from '../tiger.js';
import { BED, bedGeo, quiltGeo } from './mansion.js';

const mesh = (g) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; return m; };

/** 大床搬到街上：锯短了床脚往下坐 SINK，被子铺平压薄 FLAT，床面正好 TOP 高（data/cast.js 的 SEAT_H.bed，小孩站在上面蹦） */
export const BED_OUT = { sink: 0.18, flat: 0.32, top: 0.62 };
/** 床头贴着的寻物启事：他自己找床。w × h 米，g 是二维画布（单位米） */
export function notice(g, w, h, text) {
  g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8301c'; g.lineWidth = w * 0.02; g.strokeRect(w * 0.03, h * 0.04, w * 0.94, h * 0.92); text(g, L('寻物启事', 'LOST'), w / 2, h * 0.2, w * 0.8, h * 0.22, '#c8301c');
  g.strokeStyle = '#7a4a2a'; g.lineWidth = w * 0.014; g.strokeRect(w * 0.32, h * 0.38, w * 0.36, h * 0.24); g.beginPath(); for (const s of [0.32, 0.68]) { g.moveTo(w * s, h * 0.32); g.lineTo(w * s, h * 0.7); } g.moveTo(w * 0.32, h * 0.47); g.lineTo(w * 0.68, h * 0.47); g.stroke();
  text(g, L('大床一张，人还没起', 'One bed. I was still in it.'), w / 2, h * 0.84, w * 0.86, h * 0.15, '#3a2318');
}
/** 董事长的大床。top：床面（小孩站上去蹦），被子压在它上面，缩放 top.scale.y 就是床面起伏 */
export function bedProp() {
  const root = new THREE.Group(), top = mesh(cachedGeo('ms_quilt', quiltGeo)); root.name = 'bedProp'; const frame = mesh(cachedGeo('ms_bed', bedGeo)); frame.position.y = -BED_OUT.sink; top.position.set(BED.quilt[0], BED.quilt[1] - BED_OUT.sink, BED.quilt[2]); top.scale.y = BED_OUT.flat; root.add(frame, top); return { root, top };
}

/**
 * 一只摆着不动的铁皮老虎，零件和赌场那八只同一份。retired：退休那只，嘴闭着。ride：小孩坐的地方；mouth(k) 嘴张到几成，burp() 一下张大
 * 街上那只（旧漆、鞍子、垫砖、摇起来）在 street/decor/tiger.js，拼进街区的合批里，不走这里。
 */
export function tigerProp({ retired = false } = {}) {
  const P = tigerParts(), root = new THREE.Group(), head = new THREE.Group(), jaw = new THREE.Group(), ride = new THREE.Object3D(), put = (g, up, at) => { if (!g) return null; const m = mesh(g); if (at) m.position.set(...at); up.add(m); return m; }; root.name = 'tigerProp';
  put(P.stand, root); put(P.arch, root); put(P.body, root); head.position.set(...RIG.head); head.rotation.x = RIG.pitch; put(P.head, head); put(retired ? P.shut : P.eyes, head); [1, -1].forEach((q, i) => { if (RIG.puff[0]) put(P.cheek[i], head, [q * RIG.cheek[0], RIG.cheek[1], RIG.cheek[2]]); });
  jaw.position.set(...RIG.jaw); put(P.jaw, jaw); head.add(jaw); ride.position.set(0, RIG.ride, -0.55); root.add(head, ride); const mouth = (k) => { jaw.rotation.x = jawTurn(k); }; mouth(retired ? 0 : 0.4); return { root, ride, head, mouth, burp: () => mouth(0.9) };
}
