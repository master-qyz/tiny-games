// 招牌、匾额、幌子上的字。一港一张小画布、一次绘制；字体到位后重画一次。
import * as THREE from 'three';
import { patchMaterial } from '../../shared';
import { cross, norm, sub, type C3, type V3 } from './geo';
import type { Fx } from './fx';
export interface Sign { text: string; v: boolean; bg: C3 | null; fg: C3; glow: number; w: number; h: number; p: [V3, V3, V3, V3] }
const css = (c: C3, a = 1) => { const f = (v: number) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); return `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`; };
export function signMesh(list: Sign[]): Fx {
  const key = (s: Sign) => `${s.text}|${s.v}|${s.bg}|${s.fg}`, uniq = [...new Map(list.map((s) => [key(s), s])).values()], px = 64, rows: { s: Sign; x: number; y: number; w: number; h: number }[] = []; let X = 0, Y = 0, RH = 0; const Wd = 512;
  for (const s of uniq.sort((a, b) => b.h / b.w - a.h / a.w)) { const n = [...s.text].length, w = Math.min(Wd, s.v ? px : Math.round(px * (n * 0.92 + 0.35))), h = s.v ? Math.round(px * (n * 0.98 + 0.3)) : px; if (X + w > Wd) { X = 0; Y += RH + 2; RH = 0; } rows.push({ s, x: X, y: Y, w, h }); X += w + 2; RH = Math.max(RH, h); }
  const H = Math.max(64, Y + RH), cv = document.createElement('canvas'); cv.width = Wd; cv.height = H; const g = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => { g.clearRect(0, 0, Wd, H); for (const r of rows) { const s = r.s, ch = [...s.text]; if (s.bg) { g.fillStyle = css(s.bg); g.fillRect(r.x, r.y, r.w, r.h); g.globalAlpha = 0.25; for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? css([0, 0, 0]) : css(s.fg); g.fillRect(r.x, r.y + ((i * 37) % r.h), r.w, 1); } g.globalAlpha = 1; } else { g.fillStyle = css(s.fg, 0.004); g.fillRect(r.x, r.y, r.w, r.h); } g.fillStyle = css(s.fg); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${px * 0.82}px "ND Brush","Kaiti SC",STKaiti,KaiTi,"Songti SC",serif`; ch.forEach((c, i) => { const q = px * (0.5 + 0.15); s.v ? g.fillText(c, r.x + px / 2, r.y + q + i * px * 0.98) : g.fillText(c, r.x + q + i * px * 0.92, r.y + px * 0.53); }); } tex.needsUpdate = true; };
  draw(); let dead = false; document.fonts?.load(`${px}px "ND Brush"`, list.map((s) => s.text).join('')).then((f) => { if (f.length && !dead) draw(); }).catch(() => {});
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], gl: number[] = [], idx: number[] = [], at = new Map(rows.map((r) => [key(r.s), r]));
  list.forEach((s, i) => { const r = at.get(key(s))!, n = norm(cross(sub(s.p[1], s.p[0]), sub(s.p[3], s.p[0]))), u0 = r.x / Wd, u1 = (r.x + r.w) / Wd, v0 = 1 - (r.y + r.h) / H, v1 = 1 - r.y / H; s.p.forEach((p, k) => { pos.push(...p); nor.push(...n); uv.push(k === 1 || k === 2 ? u1 : u0, k > 1 ? v1 : v0); gl.push(s.glow); }); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(gl, 1)); geo.setIndex(idx); geo.computeBoundingSphere();
  const m = patchMaterial(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, roughness: 0.7, metalness: 0 }), { vertPars: 'attribute float aG; varying float kG;', vert: 'kG = aG;', fragPars: 'varying float kG; uniform float uNight;', fragEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * kG * uNight;' });
  const o = new THREE.Mesh(geo, m); o.receiveShadow = true; return { object: o, dispose() { dead = true; geo.dispose(); m.dispose(); tex.dispose(); } };
}
