/** 小舞台：在界面里展示人物模型（创建角色、对话立绘、头像）。全局共用一个离屏渲染器，后挂载者占用。 */
import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { HumanModel } from '../contract';
import type { GearView } from '../../shared/protocol';
import type { PlayerSave } from '../../shared/types';
import { createHuman } from '../render/models/human';
import { bustPending } from '../render/models/human/bust-load';

export type Look = PlayerSave['look'];
interface Kit { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; user: symbol | null; raf: number }
let kit: Kit | null = null;
function getKit(): Kit | null {
  if (kit) return kit;
  try {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); r.setClearColor(0, 0); r.domElement.style.cssText = 'width:100%;height:100%;display:block';
    const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#fff0d8', 2.4), rim = new THREE.DirectionalLight('#7fe0c0', 1.8); key.position.set(2.5, 4, 4); rim.position.set(-3, 2.5, -3); scene.add(new THREE.HemisphereLight('#e2f2ea', '#4a5648', 1.5), key, rim);
    return kit = { r, scene, cam: new THREE.PerspectiveCamera(28, 1, 0.1, 50), user: null, raf: 0 };
  } catch { return null; }
}
const frame = (cam: THREE.PerspectiveCamera, h: number, bust: boolean, aspect: number) => {
  cam.aspect = aspect; const top = h * 1.12, bot = bust ? h * 0.56 : -h * 0.05, mid = (top + bot) / 2, need = Math.max(top - bot, bust ? h * 0.52 / aspect : h * 0.66 / aspect); const d = need / 2 / Math.tan(cam.fov * Math.PI / 360);
  cam.position.set(0, mid + (bust ? 0.04 : h * 0.1), d); cam.lookAt(0, mid, 0); cam.updateProjectionMatrix();
};
const lookKey = (l: Look) => `${l.hue}|${l.hair}|${l.skin}|${l.robe}`;
/** 人物立绘；bust=半身，可拖动旋转 */
export function HumanStage({ look, npc, gear, bust, turn = 0.35, class: c }: { look: Look; npc?: string; gear?: GearView; bust?: boolean; turn?: number; class?: string }) {
  const box = useRef<HTMLDivElement>(null), rot = useRef(turn);
  useEffect(() => {
    const k = getKit(), el = box.current; if (!k || !el) return; const me = Symbol(); k.user = me; cancelAnimationFrame(k.raf); let m: HumanModel; try { m = createHuman(look, npc ? { npc } : undefined); } catch (e) { console.warn('立绘', e); return; }
    if (gear) m.setGear(gear); k.scene.add(m.root); el.appendChild(k.r.domElement); let last = performance.now(), t = 0, w = 0, h = 0;
    const loop = (now: number) => {
      if (k.user !== me) return; k.raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); if (dt < 0.024) return; last = now; t += dt;
      const cw = el.clientWidth, ch = el.clientHeight; if (!cw || !ch) return; if (cw !== w || ch !== h) { w = cw; h = ch; k.r.setPixelRatio(Math.min(2, devicePixelRatio)); k.r.setSize(w, h, false); frame(k.cam, m.height, !!bust, w / h); }
      m.root.rotation.y = rot.current + Math.sin(t * 0.5) * 0.06; m.update(dt, { anim: 'idle', speed: 0, t }); k.r.render(k.scene, k.cam);
    }; k.raf = requestAnimationFrame(loop);
    return () => { k.scene.remove(m.root); m.dispose(); if (k.user === me) { k.user = null; cancelAnimationFrame(k.raf); k.r.domElement.remove(); k.r.renderLists.dispose(); } };
  }, [lookKey(look), npc, bust, JSON.stringify(gear ?? null)]);
  const drag = (e: PointerEvent) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); let x = e.clientX; const mv = (q: PointerEvent) => { rot.current += (q.clientX - x) * 0.012; x = q.clientX; }, up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); };
  return <div ref={box} class={c} style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={drag as any} />;
}
const faces = new Map<string, string>();
/** 人物头像 dataURL（首次渲染后缓存） */
export function useFace(look: Look | undefined, npc?: string): string {
  const k0 = look ? lookKey(look) + (npc ?? '') : '', [src, set] = useState(faces.get(k0) ?? '');
  useEffect(() => {
    if (!look) return; const hit = faces.get(k0); if (hit) { set(hit); return; }
    let off = false; const id = setTimeout(async () => {
      const wait = bustPending(); if (wait) await wait; const k = getKit(); if (off || !k || k.user) return; try {
        const m = createHuman(look, npc ? { npc } : undefined); k.scene.add(m.root); m.root.rotation.y = 0.3; m.update(0.016, { anim: 'idle', speed: 0, t: 0.4 }); k.r.setPixelRatio(1); k.r.setSize(144, 144, false); const cam = k.cam, y = m.height * 0.9; cam.aspect = 1; const d = m.height * 0.33 / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, y + 0.02, d + 0.2); cam.lookAt(0, y, 0); cam.updateProjectionMatrix();
        k.r.render(k.scene, cam); const u = k.r.domElement.toDataURL('image/png'); k.scene.remove(m.root); m.dispose(); faces.set(k0, u); set(u);
      } catch (e) { console.warn('头像', e); }
    }, 60); return () => { off = true; clearTimeout(id); };
  }, [k0]); return src;
}
