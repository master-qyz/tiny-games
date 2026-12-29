/** 物件陈列页：?set=<分组> &night=0..1 &hpp=0..1 &d=<镜头距离> &pitch= &yaw= &gap= &only=a,b &nolabel=1 &rot=1 */
import * as THREE from 'three';
import { EXPOSURE } from '../src/client/render/world/shading';
import { createProp, createGhost, view, env } from '../src/client/render/models/props';
import { itemIcon, elementIcon, shapeIcon, ICON_SHAPES } from '../src/client/render/icons';
import { BUILDINGS, CONTAINERS, CROPS, ITEMS, NODES } from '../src/shared/data';
import { ELEMENTS, type Element } from '../src/shared/types';
import type { EntView } from '../src/shared/protocol';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, set = q.get('set') ?? 'tree', hpp = num('hpp', 1), only = q.get('only')?.split(',');
type E = [string, Partial<EntView> & { k: EntView['k'] }];
const nodes = (f: (n: (typeof NODES)[number]) => boolean): E[] => NODES.filter(f).map(n => [n.name, { k: 'node', def: n.id, hpp, scale: 1 }]);
const blds = (f: (b: (typeof BUILDINGS)[number]) => boolean): E[] => BUILDINGS.filter(f).map(b => [b.name, { k: 'bld', def: b.id, hpp, data: bdata(b) as any, core: b.func.t === 'pillar' ? 'leafox' : b.func.t === 'runepillar' ? 'voltel' : undefined }]);
const on = q.get('on') !== '0';
const bdata = (b: (typeof BUILDINGS)[number]) => b.func.t === 'station' ? { queue: on ? [{ r: '', n: 1, left: 5, total: 9 }] : [], out: [], speed: 1, on } : b.func.t === 'door' ? { open: q.get('open') === '1' } : b.func.t === 'pillar' ? { sp: 'leafox', work: q.get('work') ?? 'grow', r: 8 } : b.func.t === 'nest' ? { egg: { sp: 'leafox', left: 10, total: 40 } } : b.func.t === 'ranch' ? { beasts: [], out: [{ id: 'wool', n: 1 }], slots: 4 } : b.func.t === 'trough' ? { feed: [{ id: 'feed_grass', n: 5 }] } : b.func.t === 'sign' ? { text: '内有灵兽 请勿喂食' } : { on };
const misc: E[] = [['裂隙', { k: 'portal', def: 'rift', r: 1.1, h: 2.4, el: 'shadow' }], ['裂隙·风', { k: 'portal', def: 'rift', r: 1.1, h: 2.4, el: 'wind' }], ['流浪裂隙', { k: 'portal', def: 'stray', r: 1.4, h: 3, el: 'shadow' }],
  ...(['ice', 'cloud', 'vine', 'light', 'rock'] as const).map((d): E => ['平台·' + d, { k: 'platform', def: d, r: 2, h: 0.4, el: 'ice', y: 0.6 }]), ...(['ice', 'rock', 'wood', 'fire', 'light', 'shadow', 'water', 'thunder', 'wind'] as Element[]).map((e): E => ['墙·' + e, { k: 'wall', def: 'wall', el: e, r: 5, h: 2.5 }]),
  ['撤离·开', { k: 'extract', def: 'open', r: 3, data: { state: 'open', prog: 0.4 } }], ['撤离·限时', { k: 'extract', def: 'timed', r: 3, data: { state: 'timed' } }], ['撤离·锁', { k: 'extract', def: 'tribute', r: 3, data: { state: 'locked' } }], ['传送石·亮', { k: 'extract', def: 'way', r: 3, data: { state: 'open' } }], ['传送石·灰', { k: 'extract', def: 'way', r: 3, data: { state: 'locked' } }], ['墓', { k: 'grave' }]];
const SETS: Record<string, () => E[]> = {
  tree: () => nodes(n => n.kind === 'tree'), rock: () => nodes(n => n.kind === 'rock'), ore: () => nodes(n => n.kind === 'ore'), crystal: () => nodes(n => n.kind === 'crystal'), bush: () => nodes(n => n.kind === 'bush'), herb: () => nodes(n => n.kind === 'herb' || n.kind === 'fish'),
  lock: () => { const s = new Set<string>(); return nodes(n => n.kind === 'lock' && !s.has(n.model) && !!s.add(n.model)); },
  wood: () => blds(b => b.id.endsWith('_wood') && b.cat === 'struct' || b.id === 'gate_fence'), stone: () => blds(b => b.id.endsWith('_stone') && b.cat === 'struct'), glass: () => blds(b => b.id.endsWith('_glass') && b.cat === 'struct'),
  station: () => blds(b => b.cat === 'station'), farm: () => blds(b => b.cat === 'farm' || b.cat === 'ranch'), spirit: () => blds(b => b.cat === 'spirit' || b.cat === 'portal'), light: () => blds(b => b.func.t === 'light' || b.func.t === 'heater'), decor: () => blds(b => b.cat === 'decor' && b.func.t !== 'light' && b.func.t !== 'heater' && b.size[1] < 2.3), big: () => blds(b => b.cat === 'decor' && b.func.t !== 'light' && b.func.t !== 'heater' && b.size[1] >= 2.3),
  crop: () => CROPS.flatMap(c => (q.get('g') ? [num('g', 1)] : [0.1, 0.4, 0.8, 1]).map((g, i): E => [i ? '' : c.name, { k: 'plot', def: c.id, data: { g, w: i / 3, q: 1 } }])),
  chest: () => CONTAINERS.flatMap((c): E[] => [[c.name, { k: 'chest', def: c.id, el: c.lock, data: { open: false } }], [c.name + '·开', { k: 'chest', def: c.id, data: { open: true } }]]),
  drop: () => ITEMS.filter((_, i) => i % 9 === 0).map(i => [i.name, { k: 'drop', item: i.id, n: 3 }]), misc: () => misc,
  ghost: () => ['wall_wood', 'foundation_stone', 'furnace', 'pillar', 'stargate', 'roof_wood', 'windmill'].map(d => [d, { k: 'grave', def: 'ghost:' + d } as any]),
  house: () => house(),
};
/** 小院：检验拼接与整体观感 */
function house(): E[] {
  const o: E[] = [], mat = q.get('mat') ?? 'wood', b = (def: string, x: number, y: number, z: number, r: number, data?: any, core?: string) => o.push(['', { k: 'bld', def, x, y, z, rot: r * Math.PI / 2, hpp: 1, data, core }]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b('foundation_' + mat, i * 2 - 2, 0, j * 2 - 1, 0);
  for (let i = 0; i < 3; i++) { b(i === 1 ? 'door_' + mat : 'window_' + mat, i * 2 - 2, 0.3, 2, 0, { open: i === 1 }); b('wall_' + mat, i * 2 - 2, 0.3, -2, 0); b('roof_' + mat, i * 2 - 2, 3.3, 1, 2); b('roof_' + mat, i * 2 - 2, 3.3, -1, 0); }
  for (let j = 0; j < 2; j++) { b('wall_' + mat, -3, 0.3, j * 2 - 1, 1); b('window_' + mat, 3, 0.3, j * 2 - 1, 1); }
  for (let i = 0; i < 4; i++) b('fence_' + mat, i * 2 - 7, 0, 8, 0); b('gate_fence', 3, 0, 8, 0, { open: true }); b('fence_' + mat, 5, 0, 8, 0); for (let j = 0; j < 4; j++) b('fence_' + mat, -8, 0, 1 + j * 2, 1);
  b('campfire', 5, 0, 5.5, 0, { queue: [1] }); b('lamp_paper', 2, 0, 3.4, 0); b('lamp_stone', -2, 0, 3.4, 0); b('well', -6, 0, -1, 0); b('pillar', 6, 0, 0, 0, { sp: 'leafox', work: 'grow', r: 8 }, 'leafox'); b('stairs_' + mat, 7, 0, -4, 0); b('windmill', 9, 0, 3, 0, { on: true });
  b('planter', -5, 0, 4, 0); for (let i = 0; i < 4; i++) o.push(['', { k: 'plot', def: ['rice', 'cabbage', 'pumpkin', 'moonflower'][i], x: -5.5 + (i % 2), y: 0.5, z: 3.5 + (i >> 1), data: { g: 1, w: 1, bed: true } }]);
  for (let i = 0; i < 12; i++) o.push(['', { k: 'plot', def: ['wheat', 'radish', 'berry', undefined][i % 4] as any, x: -3.5 + (i % 6), y: 0, z: 5.5 + Math.floor(i / 6), data: { g: 0.6 + (i % 3) * 0.2, w: i % 2 } }]);
  o.push(['', { k: 'node', def: 'tree_green', x: -9, z: -4, hpp: 1 }], ['', { k: 'node', def: 'tree_green', x: 11, z: -4, hpp: 1 }], ['', { k: 'node', def: 'rock_wind', x: 9, z: 7, hpp: 1 }], ['', { k: 'node', def: 'tree_ancient', x: -2, z: -11, hpp: 1 }]); return o;
}

if (set === 'wear') {   // 装备图标：行=外形，列=九代
  const el = document.getElementById('icons')!; el.style.display = 'grid'; const TC = ['a87a48 b9d487', 'd9743a ffc08a', '6f7f92 d5dde6', 'c23d22 ffb347', '7fb4d8 eefaff', 'e0b64c dff3ff', '3f3768 9f8cf0', '6fc7b8 f2e2a8', '8a4fd0 ffd9f4'].map(x => x.split(' ').map(c => '#' + c)), W = ICON_SHAPES.filter(x => x.startsWith('arm_') || ['hat', 'coat', 'boot', 'cuff'].includes(x)), s = num('s', 60);
  el.style.gridTemplateColumns = `repeat(${W.length},1fr)`; el.innerHTML = TC.map((c, t) => W.map(x => `<img width=${s} height=${s} src="${shapeIcon(x, c[0], c[1], q.get('rar') ? [1, 1, 2, 2, 3, 3, 4, 4, 5][t] : 1, t)}">`).join('')).join(''); (window as any).ready = true;
} else if (set === 'icons' || set === 'el' || set === 'shapes') {
  const el = document.getElementById('icons')!; el.style.display = 'flex'; const seen = new Set<string>(), L: [string, string][] = set === 'shapes' ? ICON_SHAPES.slice(num('from', 0), num('from', 0) + num('n', 99)).map(x => [x, shapeIcon(x, '#' + (q.get('c1') ?? 'd8853a'), '#' + (q.get('c2') ?? 'ffd98a'), num('rar', 1))]) : set === 'el' ? ELEMENTS.map(e => [e, elementIcon(e)]) : ITEMS.filter(i => q.get('all') === '1' || (!seen.has(i.icon.shape) && !!seen.add(i.icon.shape))).slice(num('from', 0), num('from', 0) + num('n', 60)).map(i => [i.name + ' ' + i.icon.shape, itemIcon(i.id)]); const s = num('s', set === 'el' ? 120 : 64);
  el.innerHTML = L.map(([n, u]) => `<div style="width:${s + 14}px"><img src="${u}" width="${s}" height="${s}"><br>${n}</div>`).join(''); (window as any).ready = true;
} else start();

function start() {
  const cv = document.getElementById('c') as HTMLCanvasElement, R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), night = num('night', 0), cam = new THREE.PerspectiveCamera(num('fov', 32), innerWidth / innerHeight, 0.1, 600); R.setSize(innerWidth, innerHeight, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = EXPOSURE; env.night.value = night;
  const sky = new THREE.Color('#bfe0e2').lerp(new THREE.Color('#141d33'), night); S.background = sky; S.fog = new THREE.Fog(sky, 60, 260); S.add(new THREE.HemisphereLight(new THREE.Color('#dff1ff').lerp(new THREE.Color('#4a62a0'), night), new THREE.Color('#7a8a5a').lerp(new THREE.Color('#1c2434'), night), 1.7 - night * 1)); const sun = new THREE.DirectionalLight(new THREE.Color('#ffe9c4').lerp(new THREE.Color('#8fb0ff'), night), 2.6 - night * 2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.07; S.add(sun, sun.target);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(300, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8db36a' })); gnd.receiveShadow = true; S.add(gnd);
  let L = (SETS[set] ?? SETS.tree)(); if (only) L = L.filter(e => only.includes(e[1].def ?? e[1].k) || only.includes(e[1].item ?? '-'));
  const size = (v: E[1]) => v.k === 'node' ? Math.max(1.6, NODES.find(n => n.id === v.def)!.height * 0.62) : v.k === 'bld' ? Math.max(...BUILDINGS.find(b => b.id === v.def)!.size) * 0.85 : v.k === 'wall' || v.k === 'extract' ? 6 : v.k === 'plot' ? 1.1 : v.k === 'drop' ? 1 : v.k === 'platform' ? 4.2 : 1.7, gap = num('gap', Math.max(1.1, ...L.map(e => size(e[1])))), cols = num('cols', set === 'crop' && !q.get('g') ? 16 : Math.ceil(Math.sqrt(L.length * 2.4))), rows = Math.ceil(L.length / cols), ps: { p: ReturnType<typeof createProp>; v: EntView; n: string }[] = [], fixed = set === 'house';
  L.forEach(([n, e], i) => { const v = { id: 100 + i, x: (i % cols - (Math.min(cols, L.length) - 1) / 2) * gap, y: 0, z: (Math.floor(i / cols) - (rows - 1) / 2) * gap * 1.15, rot: num('rot', 0), ...e } as EntView; if (String(v.def).startsWith('ghost:')) { const g = createGhost(v.def!.slice(6)); g.root.position.set(v.x, 0, v.z); g.set(i % 3 !== 1); S.add(g.root); return; } const p = createProp(v); p.root.position.set(v.x, v.y, v.z); p.root.rotation.y = v.rot; S.add(p.root); ps.push({ p, v, n }); });
  const W = fixed ? 16 : (Math.min(cols, L.length) - 1) * gap + gap, H = fixed ? 10 : rows * gap, d = num('d', Math.max(W / innerWidth * innerHeight * 1.95, H * 1.9) + 2), pitch = num('pitch', 0.5), yaw = num('yaw', 0.35), ty = num('ty', fixed ? 1.5 : gap * 0.28);
  cam.position.set(Math.sin(yaw) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(num('tx', 0), ty, num('tz', 0)); if (q.get('cull') === '1') view.cam = cam; const e = Math.max(W, H) * 0.75 + 3; sun.position.set(-e * 0.9, e * 1.5, e * 0.8); const sc = sun.shadow.camera; sc.left = sc.bottom = -e; sc.right = sc.top = e; sc.near = 0.1; sc.far = e * 5; sc.updateProjectionMatrix();
  const lab = document.getElementById('l')!, tv = new THREE.Vector3(); let n = 0; (window as any).P = ps; (window as any).info = R.info; (window as any).cam = cam;
  if (q.get('nolabel') !== '1' && !fixed) { cam.updateMatrixWorld(); for (const o of ps) if (o.n) { tv.set(o.v.x, o.v.y, o.v.z).addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), gap * 0.42).project(cam); const s = document.createElement('span'); s.textContent = o.n; s.style.left = (tv.x + 1) * 50 + '%'; s.style.top = (1 - tv.y) * 50 + '%'; lab.append(s); } }
  if (q.get('nav') === '1') document.getElementById('nav')!.innerHTML = [...Object.keys(SETS), 'icons', 'el'].map(k => `<a href="?set=${k}&nav=1">${k}</a>`).join('');
  if (q.get('nav') === '1') { let a = yaw, b = pitch, r = d, dn = false; const up = () => { cam.position.set(Math.sin(a) * Math.cos(b) * r, ty + Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r); cam.lookAt(0, ty, 0); }; cv.onpointerdown = () => { dn = true; }; addEventListener('pointerup', () => { dn = false; }); addEventListener('pointermove', ev => { if (dn) { a -= ev.movementX * 0.006; b = Math.min(1.5, Math.max(0.02, b + ev.movementY * 0.005)); up(); } }); addEventListener('wheel', ev => { r *= 1 + Math.sign(ev.deltaY) * 0.1; up(); }); cv.ondblclick = () => ps.forEach(o => o.p.hit?.()); }
  const loop = () => { for (const o of ps) o.p.update?.(0.016, o.v); R.render(S, cam); if (++n === num('frames', 6)) (window as any).ready = true; requestAnimationFrame(loop); }; loop();
}
