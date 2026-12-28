/**
 * 人物动作连续图：某预设 + 某武器 + 某动作 + 某相位 + 某机位，人物照真实速度在地上走，格子地面看得出打不打滑。
 * ?a=idle,ready,walk,jog,run,...  动作  &sp=leafox,none 兵器灵兽  &w=sword,spear 或 all 按兵器类取一把  &hold=axe1,@rod 手持物  &n=12 每行几格  &cam=side,back,front 机位
 * &sheet 改为每件手持物一行、每个动作一格(&at= 取哪个相位)
 * &set=f3 预设  &npc=npc_saya|raider  &armor= &wing= 灵兽  &v= 速度  &focus=handR 特写某个挂点(配 &dist=1.3)  &len= 非步行动作铺开几秒  &from=run 起始动作(看过渡)  &sz= 格宽  &old 旧人物
 */
import * as THREE from 'three';
import type { WeaponType } from '../src/shared/types';
import { NPCS, SPECIES } from '../src/shared/data';
import { defaultAvatar, presets } from '../src/shared/avatar';
import { EXPOSURE } from '../src/client/render/world/shading';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { avatarUse, loadAvatar, npcAvatar } from '../src/client/render/models/human/avatar-load';
import { raiderOf } from '../src/client/render/models/human/npc';
const Q = new URLSearchParams(location.search), q = (k: string, d = '') => Q.get(k) ?? d, L = (k: string, d: string) => q(k, d).split(',');
/** 动作名: [状态, 速度, 离地, 备战] */
const ACT: Record<string, [string, number, boolean?, boolean?]> = { idle: ['idle', 0], ready: ['idle', 0, false, true], walk: ['walk', 1.6], trot: ['walk', 3], jog: ['walk', 5], jogReady: ['walk', 5, false, true], run: ['run', 8.2], fast: ['run', 11], back: ['walk', -4], strafe: ['walk', 4], jump: ['jump', 5, true], fall: ['fall', 4, true], glide: ['glide', 9, true], swim: ['swim', 3.2], tread: ['swim', 0], dodge: ['dodge', 16], sit: ['idle', 0] };
const CAM: Record<string, [number, number]> = { side: [-90, 4], left: [90, 4], back: [180, 18], front: [0, 6], q: [-140, 14], fq: [-40, 8], top: [180, 60] };   // 右侧、左侧、背后略高(平时所见)、正面、右后、右前、俯视
const kinds = [...new Set(Object.values(SPECIES).map(s => s.forms.weapon.kind))] as WeaponType[], byKind = (k: string) => Object.values(SPECIES).find(s => s.forms.weapon.kind === k)?.id ?? 'none';
const arms = Q.has('w') ? (q('w') === 'all' ? kinds : L('w', '')).map(k => [k, byKind(k)] as const) : L('sp', 'none').map(s => [s, s] as const), n = +q('n', '12'), W = +q('sz', '150'), H = Math.round(W * +q('ar', '1.5'));
const av = presets.find(p => p.id === q('set', 'f3'))?.av ?? defaultAvatar, npc = q('npc'), RL = { hue: 38, hair: 1, skin: 1, robe: 1 }; avatarUse.on = !Q.has('old'); if (avatarUse.on) await loadAvatar(npc === 'raider' ? raiderOf(RL).av! : npc ? npcAvatar(npc) ?? av : av);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.CustomToneMapping; R.toneMappingExposure = EXPOSURE; R.shadowMap.enabled = true; R.setSize(W, H, false);
const S = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe6c0', 3.2), cam = new THREE.PerspectiveCamera(24, W / H, .1, 80); S.background = new THREE.Color('#c3d3d6'); S.add(sun, sun.target, new THREE.HemisphereLight('#a9c6f0', '#8f9a80', 1.6)); sun.castShadow = true; sun.shadow.bias = -.0008; Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, far: 30 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#93a98c' })), grid = new THREE.GridHelper(80, 160, '#5f7a64', '#7d9682'); floor.receiveShadow = true; grid.position.y = .002; S.add(floor, grid);
const shoot = (h: HumanExt, c: string, box: HTMLElement, tag: string, air: boolean) => {
  const [y, p] = CAM[c].map(x => x * Math.PI / 180), d = +q('dist', '5.4'), o = h.root.position, f = Q.has('focus') ? h.anchors[q('focus') as 'handR'].getWorldPosition(new THREE.Vector3()) : o.clone().setY(o.y + .95), ya = y + h.root.rotation.y; cam.position.set(f.x + Math.sin(ya) * Math.cos(p) * d, f.y + Math.sin(p) * d, f.z + Math.cos(ya) * Math.cos(p) * d); cam.lookAt(f); sun.target.position.copy(o); sun.position.set(o.x + 4, o.y + 9, o.z + 3); floor.visible = grid.visible = !air; floor.position.z = grid.position.z = Math.round(o.z); floor.position.x = grid.position.x = Math.round(o.x); R.render(S, cam);
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!; cv.width = W; cv.height = H; g.drawImage(R.domElement, 0, 0); g.font = '11px system-ui'; g.fillStyle = '#20303a'; g.fillText(tag, 4, 12); box.append(cv);
};
const gear = (w: string) => ({ ...w !== 'none' && { weapon: w }, ...Q.has('armor') && { armor: q('armor') }, ...Q.has('wing') && { wing: q('wing') } });
const sheet = Q.has('sheet') ? new Map(L('cam', 'side').map(c => { const t = document.createElement('h2'), b = document.createElement('div'); t.textContent = `${c}：${q('a')}`; b.className = 'g'; b.style.gridTemplateColumns = `repeat(${L('a', '').length},${W}px)`; document.body.append(t, b); return [c, b] as const; })) : null;
for (const [kind, sp] of arms) for (const hold of L('hold', '')) for (const a of L('a', 'jog')) {
  const [st, v0, air, ready] = ACT[a], v = Q.has('v') ? +q('v') : Math.abs(v0), dir = v0 < 0 ? Math.PI : a === 'strafe' ? Math.PI / 2 : 0, cams = L('cam', 'side,back'), step = ACT[q('from')], steps = !step && !air && st !== 'swim' && v > 0 && st !== 'dodge', len = +q('len', step ? '0.8' : '1');
  const h = createHuman(npc === 'raider' ? RL : { hue: 160, hair: 1, skin: 0, robe: 0, av }, npc ? { npc } : undefined) as HumanExt, s: any = { anim: st, speed: v, t: 0 }; if (npc && npc !== 'raider' && !NPCS.some(x => x.id === npc)) throw new Error(npc);
  S.add(h.root); h.setGear(gear(sp)); if (hold) h.setHold(hold); h.settle(); const boxes = cams.map(c => { if (sheet) return sheet.get(c)!; const t = document.createElement('h2'), b = document.createElement('div'); t.textContent = `${kind}${hold ? ' ' + hold : ''} · ${a} · ${c} · ${v} 米/秒`; b.className = 'g'; b.style.gridTemplateColumns = `repeat(${n},${W}px)`; document.body.append(t, b); return b; });
  let sp0 = step ? Math.abs(step[1]) : v; const tick = (go: boolean) => { const T = go || !step ? ACT[a] : step, tv = go || !step ? v : Math.abs(step[1]); sp0 += Math.max(-1, Math.min(1, tv - sp0)); s.anim = T[0]; s.airborne = !!T[2]; s.speed = sp0; s.sitting = a === 'sit' && (go || !step); if (T[3]) h.anim.combat = 3; s.t += 1 / 60; h.root.position.x += Math.sin(dir) * sp0 / 60; h.root.position.z += Math.cos(dir) * sp0 / 60; h.root.updateMatrixWorld(true); h.update(1 / 60, s); };
  const ph = () => (h.anim as unknown as { ph: number }).ph; for (let i = 0; i < (step ? 100 : 130); i++) tick(false); if (steps) for (let i = 0, p = ph(); i < 200; i++) { tick(false); const k = ph(); if (k < p) break; p = k; }
  if (sheet) { for (let k = 0; k < 40 && steps && Math.abs(ph() - +q('at', '0.25')) > .04; k++) tick(true); cams.forEach((c, j) => shoot(h, c, boxes[j], `${hold || kind} ${a}`, !!air)); h.dispose(); continue; }
  for (let i = 0; i < n; i++) { if (steps) { for (let k = 0; k < 30 && i && (ph() < i / n || ph() > .97 && i < 3); k++) tick(true); } else if (i) for (let k = 0; k < Math.max(1, Math.round(len / n * 60)); k++) tick(true); cams.forEach((c, j) => shoot(h, c, boxes[j], steps ? ph().toFixed(2) : (i * len / n).toFixed(2) + 's', !!air)); }
  h.dispose();
}
R.dispose(); (window as any).ready = true;
