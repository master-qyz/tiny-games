// 道具页右边看的：休息角里支一张长工作台，包里带着的道具一件件摆在上面，跟着去的伙计在沙发那头等着。
// 换一件，台上当场换一件（弹一下、冒星星）；换伙计，沙发上的人跟着换。由 garage.js 调用。
import * as THREE from 'three';
import { clamp, easeOutBack } from '../core/util.js';
import { toyMat } from '../art/materials.js';
import { springWok } from '../art/wok.js';
import { Kit, box, cyl } from '../art/kit.js';
import { SKIN } from '../data/tune/skin.js';
import { createCharacter } from '../art/characters.js';
import { crewList, fix } from '../game/kit.js';
import { hammerProp, powerJack, roofHorn, towerTray, trailerProp, trampoline, twinDrums, vacuumProp } from '../art/kitWorld.js';
import { butlerFront, capeCorner, coatTails, monocle, pawShoe, redHood, redHoodie, skate, stethoscope, tickerWatch } from '../art/kitHero.js';

/** 工作台在哪、朝哪、台面多长多高 */
export const DESK = { at: [-4.75, 0, 4.55], yaw: 0.72, len: 3.0, deep: 0.78, top: 0.78 };
const pair = (f, gap = 0.16, turn = 0.2) => () => { const g = new THREE.Group(); for (const s of [1, -1]) { const m = f(s); m.position.x = s * gap; m.rotation.y = s * turn; g.add(m); } return g; };
const both = (...fs) => () => { const g = new THREE.Group(); for (const f of fs) g.add(f()); return g; };
/** 每件怎么摆：[造一个, 摆多大（最长边几米）, 转多少（绕竖轴）] */
const PROP = {
  wok: [springWok, .65, .3],
  jack: [powerJack, .62, -.7], trailer: [trailerProp, .66, -.9], twin: [twinDrums, .5, .3], vacuum: [() => vacuumProp().root, .56, .5], tramp: [trampoline, .62, 0], tray: [towerTray, .56, .3],
  skates: [pair(skate, .13, -.5), .5, .5], hammer: [hammerProp, .7, .9], horn: [roofHorn, .56, -.6], cape: [capeCorner, .52, .2], ticker: [tickerWatch, .4, 0], hoodie: [both(redHoodie, redHood), .56, .25], paws: [pair(pawShoe, .14, .3), .46, .2], steth: [stethoscope, .5, .1], uniform: [both(butlerFront, coatTails), .56, .2], loupe: [monocle, .38, .2],
};
/** 伙计 → 人物模型；坐哪儿 */
const BODY = { rabbit: ['runner'], bear: ['muscle'], raccoon: ['smith'], hacker: ['hacker', '#5fae6b'], driver: ['driver', '#c98b4a'] };
const SEAT = [{ at: [-7.95, 4.35], yaw: 1.57, sit: true }, { at: [-7.95, 2.6], yaw: 1.57, sit: true }, { at: [-6.35, 1.35], yaw: .55 }, { at: [-5.2, 1.0], yaw: .5 }];
const _b = new THREE.Box3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

// 门口和车库用同一个模型，按底面放在地上。
export function kitProp(id) {
  const P = PROP[id]; if (!P) return null; const m = P[0](), g = new THREE.Group(), hold = new THREE.Group(); m.rotation.y = P[2]; m.updateMatrixWorld(true); _b.setFromObject(m); _b.getSize(_s); const k = P[1] / Math.max(.01, _s.x, _s.y, _s.z * .8);
    m.position.set(m.position.x - (_b.min.x + _b.max.x) / 2, m.position.y - _b.min.y, m.position.z - (_b.min.z + _b.max.z) / 2); g.add(m); g.scale.setScalar(k); hold.add(g); hold.userData.h = _s.y * k; m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } if (o.isLight) o.visible = false; }); return hold;
}

export class KitShow {
  constructor(g) { this.g = g; this.on = false; this.made = new Map(); this.crew = new Map(); this.list = []; this.t = 0; this.root = new THREE.Group(); this.root.position.set(...DESK.at); this.root.rotation.y = DESK.yaw; this.root.visible = false; g.scene.add(this.root); }
  /** 支起来：两条腿架、一块厚木板、一条红毡子 */
  _desk() {
    if (this.desk) return; const k = new Kit({ ao: .1 }), { len, deep, top } = DESK; k.add(box(len, .07, deep, .02), '#9c5f33', 'polished', { y: top - .035 }); k.add(box(len * .94, .012, deep * .72, .004), '#b3322a', 'velvet', { y: top + .006 });
    for (const s of [-1, 1]) { for (const z of [-1, 1]) k.add(box(.07, top, .07, .01), '#7a4526', 'wood', { x: s * (len / 2 - .3), y: top / 2 - .02, z: z * deep * .3, rx: z * -.16 }); k.add(box(.06, .06, deep * .62, .01), '#7a4526', 'wood', { x: s * (len / 2 - .3), y: top * .42 }); }
    k.add(cyl(.02, .02, len - .6, 8), '#7a4526', 'wood', { y: top * .42, rz: Math.PI / 2 }); const m = (this.desk = k.mesh({ cast: true })); m.material = toyMat; m.receiveShadow = true; this.root.add(m);
  }
  /** 一件道具的样子（造过的留着），缩放到台上正合适、底贴台面 */
  _prop(id) {
    if (this.made.has(id)) return this.made.get(id); const hold = kitProp(id); if (!hold) return null; this.made.set(id, hold); return hold;
  }
  focus(tab) { this.on = tab === 'kit'; this.root.visible = this.on; for (const c of this.crew.values()) c.ch.root.visible = this.on; if (this.on) this.sync(this.g.d, true); }
  /** 照着现在这一套摆。now：不弹，直接摆好 */
  sync(d, now = false) {
    if (!this.on || !d.kit) return; this._desk(); const k = fix(d, d.kit.sets[d.kit.cur]), items = k.items.filter((id) => PROP[id]), was = this.list; for (const id of was) if (!items.includes(id)) this.made.get(id)?.removeFromParent();
    const n = items.length, gap = n > 1 ? Math.min(.72, (DESK.len - .62) / (n - 1)) : 0; this.list = items; items.forEach((id, i) => { const m = this._prop(id); if (!m.parent) { this.root.add(m); m.userData.pop = now ? 1 : 0; if (!now) { this.g.fx.emit('star', this.root.localToWorld(_v.set((i - (n - 1) / 2) * gap, DESK.top + .5, 0)), 8, { speed: 1.8, up: 1.8, size: .1 }); } } m.position.set((i - (n - 1) / 2) * gap, DESK.top + .012, n > 4 ? (i % 2 ? -.14 : .12) : 0); m.userData.fit = n > 4 ? .82 : 1; });
    const team = crewList(k, d).slice(0, SEAT.length).map((c) => c.id); for (const [id, c] of this.crew) if (!team.includes(id)) { c.ch.root.removeFromParent(); c.ch.mesh.geometry.dispose(); this.crew.delete(id); }
    team.forEach((id, i) => { let c = this.crew.get(id); const s = team.length === 1 ? SKIN.scene.sofa : SEAT[i]; if (!c) { const [kind, color] = BODY[id] || ['runner'], ch = createCharacter({ kind, color, seed: 3 }); this.g.scene.add(ch.root); c = { ch }; this.crew.set(id, c); if (!now) c.hi = 1.4; } if (c.seat !== s) { c.seat = s; c.ch.root.position.set(s.at[0], s.sit ? (c.ch.skin && SKIN.who[c.ch.kind]?.sofa || .3) : 0, s.at[1]); c.ch.root.rotation.y = s.yaw; } c.ch.root.visible = this.on; });
  }
  update(dt) {
    if (!this.on) return; this.t += dt; for (const id of this.list) { const m = this.made.get(id), u = m.userData; if (u.pop < 1) u.pop = Math.min(1, u.pop + dt * 2.6); m.scale.setScalar(u.fit * Math.max(.01, easeOutBack(clamp(u.pop, 0, 1)))); m.rotation.y = Math.sin(this.t * .5 + m.position.x * 2) * .16; }
    for (const c of this.crew.values()) { if (c.hi > 0) c.hi -= dt; c.ch.animate(dt, { speed: 0, sit: !!c.seat.sit && !(c.hi > 0), action: c.hi > 0 ? 'cheer' : 'none' }); }
  }
}
