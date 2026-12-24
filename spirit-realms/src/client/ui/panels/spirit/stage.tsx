/** 灵兽展台：可拖动旋转的 3D 模型。全局共用一个渲染器，闲置 15 秒后释放显存 */
import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import type { BeastModel } from '../../../contract';
import { mustSpecies } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { createBeast } from '../../../render/models/beast';
import { cx } from '../../kit';

interface Kit { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; rim: THREE.DirectionalLight; disc: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>; user: symbol | null; raf: number }
let kit: Kit | null = null, idle: ReturnType<typeof setTimeout> | undefined;
function open(): Kit | null {
  clearTimeout(idle); if (kit) return kit;
  try {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.08; r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#fff0d8', 2.7), rim = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(3, 4.5, 5); rim.position.set(-3.5, 3, -4); scene.add(new THREE.HemisphereLight('#dff0ff', '#6d705c', 1.8), key, rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying vec2 u;void main(){float d=length(u),l=smoothstep(.9,.0,d)*.34,s=smoothstep(.62,.1,d)*.42,k=smoothstep(.02,.0,abs(d-.93))*.55+smoothstep(.012,.0,abs(d-.84))*.3;vec3 q=mix(c,vec3(.02,.06,.06),s/(s+l+k+.001));gl_FragColor=vec4(q,min(1.,l+s+k));}' }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.004; scene.add(disc); return kit = { r, scene, cam: new THREE.PerspectiveCamera(24, 1, 0.05, 200), rim, disc, user: null, raf: 0 };
  } catch { return null; }
}
const shut = () => { if (!kit || kit.user) return; kit.disc.geometry.dispose(); kit.disc.material.dispose(); kit.r.dispose(); kit.r.forceContextLoss(); kit = null; };
export function BeastStage({ sp, shiny, mut, shade, class: c, onPoke, beat }: { sp: string; shiny?: boolean; mut?: string; shade?: boolean; class?: string; onPoke?: () => void; /** 数值变化时让它欢跃一下 */ beat?: number }) {
  const box = useRef<HTMLDivElement>(null), rot = useRef(0.55), poke = useRef(9);
  useEffect(() => { if (beat) poke.current = 0; }, [beat]);
  useEffect(() => {
    const k = open(), el = box.current; if (!k || !el) return; const me = Symbol(), d = mustSpecies(sp); let m: BeastModel; k.user = me; cancelAnimationFrame(k.raf); try { m = createBeast(sp, { shiny, mut }); } catch (e) { console.warn('展台', e); return; }
    k.scene.add(m.root); el.appendChild(k.r.domElement); k.rim.color.set(ELEMENT_INFO[d.element].soft); k.disc.material.uniforms.c.value.set(ELEMENT_INFO[d.element].color); poke.current = 9; m.update(0.016, { anim: 'idle', speed: 0, t: 0 }); m.root.updateMatrixWorld(true);
    // 包围盒取蒙皮网格的绑定盒；高矮胖瘦悬殊，统一按投影半径取景
    const b = new THREE.Box3(); m.root.traverse(o => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) { s.geometry.boundingBox ?? s.geometry.computeBoundingBox(); b.union(s.geometry.boundingBox!.clone().applyMatrix4(s.matrixWorld)); } }); if (b.isEmpty()) b.set(new THREE.Vector3(-m.radius, 0, -m.radius), new THREE.Vector3(m.radius, m.height, m.radius));
    const H = b.max.y - Math.min(0, b.min.y), R = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2, lift = Math.min(0.5, (d.body.hover ?? 0) * 0.4); m.root.position.y = lift; k.disc.scale.setScalar(Math.max(0.5, Math.min(R * 1.05, H * 1.5)) * 1.12); let last = performance.now(), t = 0, w = 0, h = 0;
    const loop = (now: number) => {
      if (k.user !== me) return; k.raf = requestAnimationFrame(loop); const dt = Math.min(0.08, (now - last) / 1000); if (dt < 0.024 || document.hidden) return; last = now; t += dt; poke.current += dt;
      const cw = el.clientWidth, ch = el.clientHeight; if (!cw || !ch) return;
      if (cw !== w || ch !== h) { w = cw; h = ch; k.r.setPixelRatio(Math.min(2, devicePixelRatio)); k.r.setSize(w, h, false); const a = w / h, need = Math.max((H + lift) * 0.62, R * 0.86 / Math.min(1.3, a)), D = need / Math.tan(k.cam.fov * Math.PI / 360) + R * 0.4, y = (H + lift) * 0.47; k.cam.aspect = a; k.cam.position.set(0, y + D * 0.2, D * 0.98); k.cam.lookAt(0, y - H * 0.02, 0); k.cam.updateProjectionMatrix(); }
      const q = poke.current; m.root.rotation.y = rot.current + Math.sin(t * 0.45) * 0.1; m.update(dt, q < 0.7 ? { anim: 'attack', speed: 0, t: q, cast: { anim: 'leap', t: q, dur: 0.7 } } : { anim: 'idle', speed: 0, t }); k.r.render(k.scene, k.cam);
    }; k.raf = requestAnimationFrame(loop);
    return () => { k.scene.remove(m.root); m.dispose(); if (k.user === me) { k.user = null; cancelAnimationFrame(k.raf); k.r.domElement.remove(); k.r.renderLists.dispose(); clearTimeout(idle); idle = setTimeout(shut, 15000); } };
  }, [sp, shiny, mut]);
  const down = (e: PointerEvent) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); let x = e.clientX, far = 0; const mv = (q: PointerEvent) => { rot.current += (q.clientX - x) * 0.011; far += Math.abs(q.clientX - x); x = q.clientX; }, up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (far < 5 && !shade) { poke.current = 0; onPoke?.(); } }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
  return <div ref={box} class={cx('f-stage', shade && 'shade', c)} onPointerDown={down as any} />;
}
