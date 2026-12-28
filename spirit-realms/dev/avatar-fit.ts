/** 对图：把人物按设计图的站姿用正交镜头拍下来（无透视），供脚本叠到设计图上量偏差。window.fit(预设, 姿势, 角度, 每米像素) → PNG */
import * as THREE from 'three';
import { presets } from '../src/shared/avatar';
import { EXPOSURE } from '../src/client/render/world/shading';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { avatarUse, loadAvatar } from '../src/client/render/models/human/avatar-load';
import { apose } from '../src/client/render/models/human/avatar-index';

const W = 2.1, H = 2.1, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = EXPOSURE;
avatarUse.on = true;
async function fit(set: string, pose: 'a' | 'idle' | 'run' | 'walk', yaw: number, ppm = 715, drop: string[] = [], t = 32, weapon?: string) {
  const av = structuredClone(presets.find(p => p.id === set)!.av) as unknown as Record<string, unknown>; for (const k of drop) av[k] = '';
  await loadAvatar(av as never);
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3.4), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.22), a = yaw * Math.PI / 180;
  const m = createHuman({ hue: 0, hair: 1, skin: 0, robe: 0, av: av as never }) as HumanExt; scene.add(m.root, sun, sky); if (weapon) m.setGear({ weapon }); m.settle();
  const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); sun.position.copy(dir).multiplyScalar(6).add(new THREE.Vector3(Math.cos(a) * -2.5, 6, Math.sin(a) * 2.5));
  const speed = pose === 'run' ? 7 : pose === 'walk' ? 2 : 0;
  for (let i = 0; i < t; i++) { m.root.updateMatrixWorld(); m.update(1 / 60, { anim: pose === 'a' ? 'idle' : pose, speed, t: i / 60 } as never); }
  if (pose === 'a') {   // 设计图站姿：朝向取导出的 A 姿，关节位置取游戏里的骨架，量到的就是上场后的样子
    const { FIG } = await import('../src/client/render/models/human/rig'), d = FIG[set[0] as 'f' | 'm'], M = (n: string) => new THREE.Matrix4().fromArray([...apose[n], 0, 0, 0, 1]).transpose(), one = new THREE.Vector3(1, 1, 1);
    m.root.traverse(o => { const b = (o as THREE.SkinnedMesh).skeleton?.bones; if (b) for (const n of b) { if (!apose[n.name]) continue; n.matrixAutoUpdate = true; const p = n.parent && apose[n.parent.name] ? M(n.parent.name).invert() : new THREE.Matrix4(), s0 = n.scale.x; p.multiply(M(n.name)).decompose(n.position, n.quaternion, n.scale); n.scale.setScalar(s0); if (/^(arm|ca|neck)/.test(n.name)) n.position.y += n.name === 'neck' ? d.NECK_Y - 1.366 : d.LIFT; if (n.name === 'head') n.position.y = d.HEAD_Y - d.NECK_Y; } });
    void one; m.root.updateMatrixWorld(true);
  }
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H - .15, -.15, .1, 40); cam.position.copy(dir).multiplyScalar(10); cam.lookAt(0, 0, 0);
  r.setSize(Math.round(W * ppm), Math.round(H * ppm), false); r.setClearColor(0, 0); r.render(scene, cam); const u = r.domElement.toDataURL('image/png'); m.dispose(); return u;
}
Object.assign(window, { fit, ready: true });
