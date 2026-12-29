/** 人物舞台、头像和衣橱共用一个 WebGL 上下文。每帧先拍一张待办缩略图，再画舞台。 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { HumanModel } from '../contract';
import type { GearView } from '../../shared/protocol';
import type { PlayerSave } from '../../shared/types';
import { avatarOf, defaultAvatar, type Avatar, type BodyType } from '../../shared/avatar';
import { createHuman, type HumanExt } from '../render/models/human';
import { AvatarModel } from '../render/models/human/avatar';
import { avatarPending, avatarReady, avatarUse, loadAvatar, loadPiece, type AvatarAssets } from '../render/models/human/avatar-load';
import { bustPending } from '../render/models/human/bust-load';
import { Skel } from '../render/models/human/rig';
import { settings } from '../settings';
import { Glow } from '../render/glow';
import { Sticker } from './sticker';

export type Look = PlayerSave['look'];
export const FACE_ZOOM = 3.7;
type Kit = { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; /** 灵甲的外发光，与主画面同一套 */ glow: Glow };
let kit: Kit | undefined;
function getKit() {
  if (kit) return kit;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  r.setClearColor(0, 0); r.domElement.style.cssText = 'width:100%;height:100%;display:block';
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xffffff, 3.4), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.22);
  key.position.set(.48, .71, .51); key.color.setRGB(1, .831, .527);
  sky.color.setRGB(.388, .554, .922); sky.groundColor.setRGB(.223, .469, .504);
  scene.add(sky, key);
  const glow = new Glow(.22); scene.add(glow.group);
  return kit = { r, scene, cam: new THREE.PerspectiveCamera(24, 1, .03, 50), glow };
}
function frame(cam: THREE.PerspectiveCamera, y: number, height: number, aspect = 1, x = 0, z = 0) {
  cam.aspect = aspect;
  cam.position.set(x, y, z + height / 2 / Math.tan(cam.fov * Math.PI / 360));
  cam.lookAt(x, y, z); cam.updateProjectionMatrix();
}
const lookKey = (l: Look, npc?: string) => avatarUse.on && !npc ? JSON.stringify(avatarUse.preset ?? avatarOf(l)) : [npc, l.hue, l.hair, l.skin, l.robe].join('|');
type Shot = (k: Kit) => string;
const photos = new Map<string, string>(), queue = new Map<string, { draw: Shot; done: Set<(url: string) => void> }>();
let live: ((now: number, force: boolean) => void) | undefined, raf = 0;
function schedule() { if (!raf) raf = requestAnimationFrame(tick); }
function tick(now: number) {
  raf = 0;
  const job = queue.entries().next().value;
  if (job) {
    const [key, { draw, done }] = job; queue.delete(key);
    try {
      const src = draw(getKit());
      if (photos.size >= 160) photos.delete(photos.keys().next().value!);
      photos.set(key, src); done.forEach(f => f(src));
    } catch (e) { console.warn('人物缩略图', e); }
  }
  live?.(now, !!job);
  if (live || queue.size) schedule();
}
function usePhoto(key: string, prepare: () => Promise<Shot | null>) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!key || photos.has(key)) return;
    let off = false;
    const done = () => refresh(n => n + 1);
    void prepare().then(draw => {
      if (off || !draw) return;
      if (photos.has(key)) return done();
      if (!queue.has(key)) queue.set(key, { draw, done: new Set() });
      queue.get(key)!.done.add(done); schedule();
    }).catch(e => console.warn('人物素材', e));
    return () => {
      off = true; const job = queue.get(key);
      if (job) { job.done.delete(done); if (!job.done.size) queue.delete(key); }
    };
  }, [key]);
  return photos.get(key) ?? '';
}
// 只读画布左下角的小视口，不在每次拍照时重建大舞台的绘图缓冲区。
function snap({ r, scene, cam, glow }: Kit, root: THREE.Object3D, size = 224) {
  const cv = document.createElement('canvas');
  if (!live) r.setSize(size, size, false);
  const n = Math.min(r.domElement.width, r.domElement.height, size);
  cv.width = cv.height = n;
  scene.add(root);
  try {
    glow.group.visible = false; r.setViewport(0, 0, n, n); r.render(scene, cam);
    cv.getContext('2d')!.drawImage(r.domElement, 0, r.domElement.height - n, n, n, 0, 0, n, n);
    return cv.toDataURL();
  } finally { scene.remove(root); }
}
function pose(m: HumanModel, yaw: number) {
  m.root.rotation.y = yaw; m.update(.016, { anim: 'idle', speed: 0, t: .4 });
  (m as HumanExt).avatar?.face('open');
}
export function useFace(look: Look | undefined, npc?: string): string {
  const key = useMemo(() => look ? 'face:' + lookKey(look, npc) : '', [look, npc]);
  return usePhoto(key, async () => {
    if (!look) return null;
    if (!npc) await (avatarPending(look) ?? bustPending());
    return k => {
      const fallback = !npc && avatarUse.on && !avatarReady(avatarUse.preset ?? avatarOf(look));
      const m = createHuman(look, { stage: true, npc, bust: fallback ? '' : undefined });
      try {
        pose(m, .17); frame(k.cam, m.height * .91, m.height * .213, 1, 0, .1);
        return snap(k, m.root, 160);
      } finally { m.dispose(); }
    };
  });
}
export function PlayerFace({ look }: { look?: Look }) {
  const src = useFace(look);
  return src ? <Sticker class="cr-avatar" size={48} src={src} /> : null;
}
function partShot(k: Kit, data: AvatarAssets, b: BodyType) {
  const sk = new Skel(b), model = new AvatarModel(data, { ...defaultAvatar, b }, sk, true);
  const root = new THREE.Group(); root.add(sk.root, model.root);
  try {
    // 保留导出的 A 姿，护手不会和袖子叠在一起。按实际顶点取景，适配长短不一的部件。
    model.main.skeleton.pose();
    root.rotation.y = data.parts[0].info.slot === 'shoes' ? -.63 : -.26;
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.main, true);
    // A 姿的双手相隔太远，只拍一侧护腕，优先展示镶晶石的左手。
    if (data.parts[0].info.slot === 'hands') {
      const wrist = new THREE.Box3(), v = new THREE.Vector3();
      for (let i = 0; i < model.main.geometry.attributes.position.count; i++) {
        model.main.getVertexPosition(i, v).applyMatrix4(model.main.matrixWorld);
        if (v.x > 0) wrist.expandByPoint(v);
      }
      if (!wrist.isEmpty()) bounds.copy(wrist);
    }
    const mid = bounds.getCenter(new THREE.Vector3()), extent = bounds.getSize(new THREE.Vector3());
    frame(k.cam, mid.y, Math.max(extent.x, extent.y) * 1.07, 1, mid.x, bounds.max.z);
    return snap(k, root);
  } finally { model.dispose(); sk.skeleton.dispose(); sk.suit.dispose(); }
}
export function PiecePhoto({ id, body }: { id: string; body: BodyType }) {
  const src = usePhoto(body + '/' + id, async () => {
    const data = await loadPiece(id);
    return data && (k => partShot(k, data, body));
  });
  return src ? <Sticker src={src} size={130} /> : null;
}
export function SuitPhoto({ av, full }: { av: Avatar; full?: boolean }) {
  const src = usePhoto((full ? 'full:' : 'suit:') + JSON.stringify(av), async () => {
    if (!await loadAvatar(av)) return null;
    return k => {
      const m = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0, av }, { stage: true });
      try {
        pose(m, av.b === 'f' ? .24 : -.24);
        frame(k.cam, full ? .88 : 1.27, full ? 1.9 : 1.06, 1, 0, .06);
        return snap(k, m.root, full ? 420 : 320);
      } finally { m.dispose(); }
    };
  });
  return src ? <Sticker class={full ? 'cr-whole' : ''} src={src} size={180} border={full ? 2.5 : 5} stroke={full ? .6 : 1.2} /> : null;
}

type Props = { look: Look; npc?: string; gear?: GearView; /** 变身的样子：领头灵兽；空着是平时 */ morph?: string | null; bust?: boolean; turn?: number; class?: string; zoom?: number; onZoom?: (v: number) => void; /** 省着画：约 20 帧、至多 1.5 倍像素，给手机和低画质 */ calm?: boolean };
export function HumanStage({ look, npc, gear, morph, bust, turn = .35, class: c, zoom = 1, onZoom, calm }: Props) {
  const outfit = useRef(gear), form = useRef(morph); outfit.current = gear; form.current = morph;
  const box = useRef<HTMLDivElement>(null), rot = useRef(turn), scale = useRef(zoom), model = useRef<HumanModel | null>(null);
  const slow = useRef(calm); slow.current = calm; scale.current = zoom;
  useEffect(() => { if (zoom === FACE_ZOOM) rot.current = turn; }, [zoom, turn]);
  useEffect(() => {
    const el = box.current!;
    let k: Kit;
    try { k = getKit(); } catch (e) { console.warn('人物舞台', e); return; }
    const { r, scene, cam, glow } = k;
    el.appendChild(r.domElement);
    let last = performance.now(), t = 0;
    const render = (now: number, force: boolean) => {
      const m = model.current, dt = Math.min(.1, (now - last) / 1000);
      if (dt < (slow.current && !touches.size ? .048 : .025) && !force) return;
      last = now; t += dt;
      const ratio = Math.min(slow.current ? 1.5 : 2, devicePixelRatio), w = Math.round(el.clientWidth * ratio), h = Math.round(el.clientHeight * ratio);
      if (!w || !h) return;
      if (r.domElement.width !== w || r.domElement.height !== h) r.setSize(w, h, false);
      if (!m) { r.clear(); return; }
      const a = w / h, z = scale.current, high = m.height * (bust ? 1.12 : 1.075 - .009 * (z - 1));
      const target = m.height * (bust ? .56 : 1.13) / z;
      frame(cam, high - target / 2, Math.max(target, m.height * (bust ? .52 : .55) / a / z), a, 0, (z - 1) * .026);
      m.root.rotation.y = rot.current;
      m.update(dt, { anim: 'idle', speed: 0, t, orbit: !bust && outfit.current ? { mode: settings.orbit.peek() } : undefined });
      if (onZoom) (m as HumanExt).avatar?.face('open');
      scene.add(m.root); r.setViewport(0, 0, w, h); glow.draw(r, scene, cam); r.render(scene, cam); scene.remove(m.root);
    };
    live = render; schedule();
    return () => {
      if (live === render) { live = undefined; r.domElement.remove(); r.renderLists.dispose(); }
      model.current?.dispose(); model.current = null;
    };
  }, [bust]);
  useEffect(() => {
    let off = false;
    const build = async () => {
      if (!npc && model.current?.recolor?.(look)) return;
      if (!npc && avatarUse.on) await avatarPending(look);
      if (off) return;
      const fallback = !npc && avatarUse.on && !avatarReady(avatarUse.preset ?? avatarOf(look));
      const m = createHuman(look, { stage: true, npc, bust: fallback ? '' : undefined });
      if (outfit.current) m.setGear(outfit.current); if (form.current) m.setMorph(form.current);
      model.current?.dispose(); model.current = m;
    };
    void build().catch(e => console.warn('立绘', e));
    return () => { off = true; };
  }, [lookKey(look, npc), npc, bust]);
  useEffect(() => { model.current?.setGear(gear ?? {}); }, [JSON.stringify(gear)]);
  useEffect(() => { model.current?.setMorph(morph ?? null); }, [morph]);
  const touches = useRef(new Map<number, [number, number]>()).current;
  const distance = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const magnify = (ratio: number) => {
    scale.current = Math.max(1, Math.min(4.6, scale.current * ratio)); onZoom?.(scale.current);
  };
  return <div ref={box} class={c} style={{ touchAction: 'none', cursor: 'grab' }}
    onWheel={e => { if (onZoom) { e.preventDefault(); magnify(Math.exp(-e.deltaY * .002)); } }}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); }}
    onPointerMove={e => {
      const pt = touches.get(e.pointerId); if (!pt) return;
      const pinch = onZoom && touches.size === 2, old = pinch && distance();
      if (!pinch) rot.current += (e.clientX - pt[0]) * .012;
      pt[0] = e.clientX; pt[1] = e.clientY;
      if (old) magnify(distance() / old);
    }}
    onLostPointerCapture={e => { touches.delete(e.pointerId); }} />;
}
