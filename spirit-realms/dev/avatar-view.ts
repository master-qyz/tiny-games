import * as THREE from 'three';
import { defaultAvatar, presets, randomAvatar, type Avatar } from '../src/shared/avatar';
import { Rng } from '../src/shared/math';
import type { AnimName } from '../src/shared/protocol';
import { EXPOSURE, makeFog } from '../src/client/render/world/shading';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { NPCS } from '../src/shared/data';
import { raiderOf } from '../src/client/render/models/human/npc';
import { avatarUse, loadAvatar, npcAvatar } from '../src/client/render/models/human/avatar-load';
import { veilMat } from '../src/client/render/warm';

interface Shot { npc?: string; hue?: number; look?: number[]; av: Avatar; label: string; yaw: number; anim?: AnimName; armor?: string; weapon?: string; sitting?: boolean; thin?: boolean; veil?: boolean }
export async function avatarView(q: (k: string, d?: string) => string) {
  const mode = q('m', 'all'), av = presets.find(p => p.id === q('set', 'f3'))?.av ?? defaultAvatar, shots: Shot[] = [];
  const add = (label: string, yaw: number, o: Partial<Shot> = {}) => shots.push({ av, label, yaw, ...o });
  if (mode === 'turn' || mode === 'all') for (const yaw of [0, 35, 90, 145, 180, -35]) add(yaw + '°', yaw);
  if (mode === 'all') for (const p of presets) add(p.name, 20, { av: p.av });
  if (mode === 'mix' || mode === 'all') {
    const rng = new Rng(+q('seed', '63'));
    for (let i = 0; i < 12; i++) { const a = randomAvatar(rng); add(a.t + ' / ' + a.p, i % 2 ? 27 : -21, { av: a }); }
  }
  if (mode === 'move' || mode === 'all') {
    for (const anim of ['walk', 'run', 'jump', 'glide', 'attack', 'hurt'] as const) add(anim, anim === 'run' ? 80 : 28, { anim });
    add('坐姿', 62, { sitting: true }); add('游泳', 60, { anim: 'swim' }); add('双手持枪', -28, { weapon: 'verdantstag' });
    add('远景', 25, { thin: true }); add('隐身', 25, { veil: true });
    add('染色', 25, { av: { ...av, k: { ...av.k, hair: '#8b6559', main: '#4259a2', sub: '#d8edef', trim: '#ffda7a' } } });
  }
  if (mode === 'gear' || mode === 'all') for (const armor of q('armor', 'cindercub,pebblehog,voltel,leafox,gravebat,frostowl').split(',')) add(armor, +q('yaw', '24'), { armor });
  if (mode === 'npc') for (const id of q('ids', NPCS.map(n => n.id.slice(4)).join()).split(',')) for (const yaw of q('yaws', '0,35,90,180').split(',')) { const a = npcAvatar('npc_' + id); if (a) add(id + ' ' + yaw + '°', +yaw, { av: a, npc: 'npc_' + id, anim: q('a') as AnimName || undefined }); }
  if (mode === 'raider') for (let i = 0; i < 10; i++) add('夺宝者 ' + i, i % 2 ? 150 : 25, { npc: 'raider', hue: i * 37 + 1, look: [i % 6, i % 4, i % 6], av: raiderOf({ hue: i * 37 + 1, hair: i % 6, skin: i % 4, robe: i % 6 }).av! });
  avatarUse.on = true;
  await Promise.all(shots.map(s => loadAvatar(s.av)));
  const box = document.createElement('div'), w = +q('sz', '228'), h = Math.round(w * 1.62);
  box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#d9dcdf;z-index:9';
  document.body.append(box);
  const nav = document.createElement('nav'); nav.style.cssText = 'padding:12px;background:white;position:sticky;top:0;z-index:1';
  for (const [key, value, label] of [...presets.map(p => ['set', p.id, p.name]), ...['all', 'turn', 'mix', 'move', 'gear'].map(m => ['m', m, m])]) {
    const a = document.createElement('a'), url = new URL(location.href); url.searchParams.set(key, value); a.href = url.href; a.textContent = label;
    a.style.cssText = 'display:inline-block;margin:4px 10px;color:' + (q(key, key === 'set' ? 'f3' : 'all') === value ? '#c43731' : '#304059'); nav.append(a);
  }
  if (!q('plain')) box.append(nav);
  const grid = document.createElement('div'); grid.style.cssText = `display:grid;gap:1px;grid-template-columns:repeat(${q('cols', 'auto-fit')},${w}px);justify-content:center`; box.append(grid);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = EXPOSURE; r.shadowMap.enabled = !q('low'); r.shadowMap.type = THREE.PCFShadowMap; r.setSize(w, h, false); r.info.autoReset = false;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3.4), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.22);
  if (!q('studio')) scene.fog = makeFog(60, 400); scene.background = new THREE.Color('#ebeff4'); scene.add(sun, sun.target, sky);
  if (q('lamp')) { const lamp = new THREE.PointLight('#ffad64', 2.6, 4); lamp.position.set(.5, 1.3, .5); scene.add(lamp); }
  sun.position.set(.48, .71, .51).multiplyScalar(12); sun.color.setRGB(1, .831, .527); sky.color.setRGB(.388, .554, .922); sky.groundColor.setRGB(.223, .469, .504);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0008; Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 30 }); sun.shadow.camera.updateProjectionMatrix();
  const cam = new THREE.PerspectiveCamera(24, w / h, .1, 100), stats = [];
  for (const s of shots) {
    const m = createHuman(s.npc === 'raider' ? { hue: s.hue!, hair: s.look![0], skin: s.look![1], robe: s.look![2] } : { hue: 0, hair: 1, skin: 0, robe: 0, av: s.av }, s.npc ? { npc: s.npc } : undefined) as HumanExt, ang = s.yaw * Math.PI / 180, anim = s.anim ?? 'idle';
    scene.add(m.root); if (s.armor || s.weapon) m.setGear({ armor: s.armor, weapon: s.weapon });
    if (s.weapon) m.anim.combat = 2;
    m.settle(); m.far(!!s.thin);
    const cast = anim === 'attack' ? { anim: 'slash' as const, t: 0, dur: 1, combo: 0 } : undefined;
    for (let i = 0; i < +q('frames', '32'); i++) { m.root.updateMatrixWorld(); m.update(1 / 60, { anim, speed: anim === 'run' ? 7 : anim === 'walk' || anim === 'swim' ? 2 : 0, t: i / 60, airborne: anim === 'jump' || anim === 'glide', hurt: anim === 'hurt' ? .6 : 0, cast, sitting: s.sitting }); }
    if (s.veil) m.root.traverse(o => { if (o instanceof THREE.Mesh) { o.material = veilMat(o.material); o.material.opacity = .42; } });
    const dist = anim === 'swim' || anim === 'glide' ? 8.3 : s.armor || s.weapon ? 5.6 : 5; cam.position.set(dist * Math.sin(ang), 1.04, dist * Math.cos(ang)); cam.lookAt(0, s.armor ? 1.04 : .92, 0);
    r.info.reset(); r.render(scene, cam);
    const b = m.avatar, tris = b?.tris ?? 0; b?.thin(true); const low = b?.tris; stats.push({ label: s.label, tris, low, callsWithShadow: r.info.render.calls, triangles: r.info.render.triangles });
    const cv = document.createElement('canvas'), g = cv.getContext('2d')!; cv.width = w; cv.height = h; cv.style.cssText = `width:${w}px;height:${h}px`; g.drawImage(r.domElement, 0, 0);
    if (!q('plain')) { g.font = '12px system-ui'; g.fillStyle = '#324256'; g.fillText(s.label + ' · ' + (b ? tris : '旧模型'), 8, h - 8); }
    grid.append(cv); m.dispose();
  }
  Object.assign(window, { avatarStat: stats }); console.table(stats); r.dispose();
}
