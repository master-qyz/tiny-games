// 船坞预览：只看船体，不带钓手。参数：ships=skiff,sunrunner… angs=0.7,2.4…（弧度，0 为船尾正后方）mood dusk|noon|night；lv=0..5 改装等级；k 拉近倍率；hk 机高；man=0 去掉比例人偶；beat 固定的底鼓值；ty 看点高
import { P, bench, num } from './harness';
import { MOODS, boatSea } from './boatsea';
import { Vessel } from '../src/render/boat/vessel';
import { SHIPS, type ShipId } from '../src/data/ids';
import { U } from '../src/render/shared';
const b = bench(), { THREE, engine } = b; boatSea(engine, MOODS[P.get('mood') ?? 'noon']); U.uWind.value.set(3.5, -4.5); U.uNight.value = P.get('mood') === 'night' ? 1 : 0;
const ids = (P.get('ships') ?? 'skiff,sunrunner').split(',') as ShipId[], angs = (P.get('angs') ?? '0.7,2.4').split(',').map(Number), lv = num('lv', 0), mods = { fan: lv, shen: lv, cang: lv, tai: lv }, cam = engine.camera;
const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.26, 4, 12).translate(0, 0.85, 0), new THREE.MeshStandardMaterial({ color: 0xff4d5e })), pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, steer: num('steer', 0), sail: 0 };
const cells = ids.flatMap((id) => angs.map((a) => ({ id, a }))), cols = num('cols', Math.min(angs.length, 3)), rows = Math.ceil(cells.length / cols), W = innerWidth, H = innerHeight, w = Math.floor(W / cols), h = Math.floor(H / rows);
const cv = document.createElement('canvas'), gl = document.querySelector('canvas')!; cv.width = W; cv.height = H; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; const c = cv.getContext('2d')!; engine.resize(w, h); const info: string[] = [];
(globalThis as unknown as Record<string, unknown>).__frames = () => {
  document.body.appendChild(cv); let cur: Vessel | null = null, last = '';
  cells.forEach((x, i) => {
    if (x.id !== last) { cur?.dispose(); cur = new Vessel(engine, x.id, engine.q, mods); engine.scene.add(cur.group); last = x.id; info.push(`${x.id} ${cur.tris | 0} 三角 ${cur.ms | 0}ms`); if (P.get('man') !== '0') { man.position.set(...SHIPS[x.id].stand); engine.scene.add(man); } }
    const L = SHIPS[x.id].len, d = (L * 1.25 + 3) / num('k', 1), hi = num('hk', 0.22) * L + 0.9; cam.fov = 36; cam.position.set(Math.sin(x.a) * d, hi, Math.cos(x.a) * d); cam.lookAt(0, num('ty', L * 0.09 + 0.25), num('tz', 0)); cam.updateProjectionMatrix(); engine.setShadowFocus(0, 1, 0, L * 0.75); engine.cut();
    for (let k = 0; k < num('n', 8); k++) { engine.time += 1 / 30; U.uBeat.value.set(num('beat', 0.6), 0.5, 0.4, 0.6); cur!.update({ t: engine.time, dt: 1 / 30, camera: cam, frame: k } as never, pose, 0, 0); engine.render(1 / 60); }
    c.drawImage(gl, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2);
  }); return info.join(' | ');
};
b.ready();
