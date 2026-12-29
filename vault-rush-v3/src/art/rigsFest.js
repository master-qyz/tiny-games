// 庙会的两辆车：花车（点唱机、老发动机、钢琴）和旱龙船（不倒翁、舞龙的龙头、大白鹅）。从 art/rigs.js 的 makeRig('float' | 'boat') 取，别处不许另做。
// 原点在脚底正中，车头 / 船头朝 +X，热闹的那一面朝 +Z。三件老物件已经摆在 spec.parts 写的位置；缩放写在最后一个数里。
//   cover(k)    蓝布：0 掀了，1 盖好（花车露出两只轮子，船露出一截龙须）
//   lit(n)      花车：点唱机的灯管亮几圈（0–3）；garland(k)：彩纸花边从车头卷到车尾
//   row(a)      船：桨划到一圈里的哪儿（弧度，一圈一下；一排桨是一整块，所以前后挪、往上抬，不转），flap(k) 鹅翅膀张多大
//   anim(t,on)  自己动起来；roll(m) 走了几米
// 车身、船身有 GPT 定稿用定稿，没有就用下面的初稿：会动的块和挂点一样。几何是缓存的共享件，谁也不许 dispose
import * as THREE from 'three';
import { box, cachedGeo, cyl, deform, extrude, lathe, rrect, soft, sphere, starPts, torus, tube } from './kit.js';
import { toyMat } from './materials.js';
import { PART_AT_C, relicPartC } from './relicsC.js';
import { geoOf } from './gpt/index.js';

const PI = Math.PI, H = PI / 2, CREAM = '#f3e4c0', TEAL = '#1f7a74', RED = '#b3201c', GOLD = '#ffc23d', WOOD = '#a8713e', INK = '#2a1d1a', BLUE = '#2f62a3';

/** parts：[x, y, z, 绕 x, 绕 y, 缩放]。车面高 1.02（后半 1.06），舱底高 1.07 */
export const FEST = {
  float: {
    size: [5.2, 3.2, 2.4], ids: ['jukebox', 'engine', 'piano'], cloth: [5.3, 2.5, .58],
    parts: { jukebox: [1.88, 1.02, .05, 0, .75, .92], engine: [-1.92, 1.06, 0, 0, 0, 1], piano: [0, 1.02, -.08, 0, 0, .76] },
    nodes: { fan: [0, 2.6, 0], wheelF: [1.7, .4, 0], wheelR: [-1.7, .4, 0] }, smoke: [-2.35, 2.0, 0],
  },
  boat: {
    size: [7, 2.6, 1.8], ids: ['tumbler', 'dragon', 'goose'], cloth: [6.9, 1.9, .42],
    parts: { tumbler: [-1.4, 1.05, 0, 0, .5, .86], dragon: [3.02, .92, 0, 0, H, 1], goose: [-2.42, 1.08, 0, 0, .9, 1] },
    nodes: { oarL: [0, .95, .85], oarR: [0, .95, -.85], wheels: [0, .16, 0] }, helm: [-1.4, 1.05, 0],
  },
};

// ---------------------------------------------------------------- 初稿
const flower = (k, c, o) => k.at(o, () => { k.add(extrude(starPts(.15, .09, 6), .05, .015), c, 'cloth', { ao: 0 }); k.add(sphere(.045, 6, 4), CREAM, 'satin', { z: .05, ao: 0 }); });
const DRAFT = {
  float: {
    body(k) {
      k.add(extrude(rrect(5.2, 2.1, .3, 4), .14, .03), WOOD, 'wood', { y: .95, rx: -H }); k.add(box(4.9, .4, 1.9, .08), RED, 'paint', { y: .74 });
      for (const s of [1, -1]) for (let i = 0; i < 13; i++) k.add(extrude(rrect(.38, .3, .12, 3), .03, .008), i & 1 ? GOLD : TEAL, 'cloth', { x: -2.35 + i * .39, y: .72, z: s * 1.03, ao: 0 });
      for (const x of [-.85, .85]) for (const z of [-.68, .68]) for (let i = 0; i < 6; i++) k.add(cyl(.09, .09, .24, 10, 0), i & 1 ? RED : CREAM, 'paint', { x, y: 1.14 + i * .24, z, ao: 0 });
      k.at({ y: 2.4 }, () => { for (let i = 0; i < 12; i++) k.add(lathe([[0, .72], [.6, .58], [1.05, .3], [1.25, 0], [1.2, -.03], [0, .66]], 2, 0, { arc: PI / 6 }), i & 1 ? RED : CREAM, 'cloth', { ry: (i * PI) / 6, ao: 0 }); k.add(sphere(.12, 10, 7), GOLD, 'satin', { y: .78 }); });
    },
    fan(k) { for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; flower(k, [RED, GOLD, TEAL][i % 3], { x: Math.cos(a) * 1.3, y: -.24, z: Math.sin(a) * 1.05, ry: H - a, s: 1.15 }); } },
    wheelF(k) { for (const s of [1, -1]) k.at({ z: s * .88 }, () => { k.add(torus(.31, .09, 6, 16), INK, 'rubber'); k.add(cyl(.3, .3, .08, 14, 0), GOLD, 'satin', { rx: H }); }); },
    wheelR(k) { DRAFT.float.wheelF(k); },
  },
  boat: {
    body(k) {
      k.add(deform(soft(6.4, 1, 1.32, .3, 3), (v) => { const q = Math.min(1, Math.abs(v.x) / 3.2); v.z *= (1 - q ** 4 * .7) * (v.y < 0 ? .78 : 1); v.y += q ** 3 * .16; }), RED, 'paint', { y: .72 }); k.add(deform(soft(5.7, .1, 1.02, .05, 2), (v) => { v.z *= 1 - Math.min(1, Math.abs(v.x) / 2.85) ** 4 * .5; }), WOOD, 'wood', { y: 1.02 });
      const rim = Array.from({ length: 26 }, (_, i) => { const a = (i / 25) * PI * 2, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .55 * 3.05, 1.24 + Math.abs(c) ** 6 * .1, Math.sign(s) * Math.abs(s) ** .7 * .6]; }); k.add(tube(rim, .09, 40, 7), TEAL, 'paint'); for (const x of [-1.9, -.9, .1, 1.1, 2.1]) k.add(box(.24, .1, 1.04, .02), GOLD, 'wood', { x, y: 1.15 });
      k.add(cyl(.05, .05, 1, 8, 0), WOOD, 'wood', { x: -.15, y: 1.55 }); k.add(lathe([[0, .22], [.3, .16], [.5, 0], [0, .12]], 14), RED, 'cloth', { x: -.15, y: 1.98 }); k.add(cyl(.06, .06, 1.3, 8, 0), GOLD, 'satin', { x: 1.1, y: 1.8 }); k.add(cyl(.24, .24, .5, 12), GOLD, 'satin', { x: 3.2, y: .92, rz: H }); k.add(cyl(.09, .16, .7, 8), GOLD, 'satin', { x: -3.3, y: 1.55, rz: .1 });
    },
    oarL(k) { for (let i = 0; i < 4; i++) k.at({ x: -1.95 + i * 1.33, rz: .55 }, () => { k.add(cyl(.035, .035, .5, 6, 0), WOOD, 'wood', { y: .05 }); k.add(soft(.2, .5, .06, .03), GOLD, 'wood', { y: -.36 }); }); },
    oarR(k) { DRAFT.boat.oarL(k); },
    wheels(k) { for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.add(cyl(.17, .17, .1, 12, .02), INK, 'rubber', { x: -2.4 + i * .96, y: .01, z: s * .5, rx: H }); },
  },
};
export const festGeo = (kind, part) => geoOf('rig_' + kind, part) || cachedGeo(`rig_${kind}_${part}`, (k) => { k.ao = .16; DRAFT[kind][part](k); });

// ---------------------------------------------------------------- 这里自己做的几样
/** 一整块蓝布：罩在车上，顺着里面东西的高低起伏。[长, 宽, 下摆多高]，top(x) 那一截有多高 */
function cloth(k, [L, W, low], top) {
  const N = 14, M = 22, P = [], I = []; for (let i = 0; i <= M; i++) { const u = i / M, x = (u - .5) * L, e = Math.min(1, Math.sin(u * PI) * 3.2), y1 = low + (top(x) - low) * e ** .6; for (let j = 0; j <= N; j++) { const a = (j / N) * PI, c = Math.cos(a), s = Math.sin(a), w = W / 2 * (.72 + .28 * e), rip = (1 - s) * Math.sin(i * 2.1 + j) * .05; P.push(x + (e < 1 ? 0 : rip * .6), low + (y1 - low) * s ** .45 + (s < .05 ? Math.sin(i * 1.7) * .05 : 0), -Math.sign(c) * Math.abs(c) ** .5 * w + rip); } }
  const n = N + 1; for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = i * n + j, b = a + n; I.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); k.add(g, BLUE, 'cloth', { ao: 0 });
}
const OWN = {
  /** 点唱机的三圈灯管亮起来的样子：n 圈 */
  tubes: (n) => (k) => { const real = !!geoOf('jukebox'), C = real ? ['#fcc529', '#86c4ce', '#f77365'] : ['#ff5a4a', '#ffc23d', '#5fe0c8'], y = real ? 1.085 : 1.08; // 定稿的三圈灯管嵌在机身里，照它的位置贴
    for (let i = 0; i < n; i++) { const [r, z] = real ? [[.44, .1], [.37, .155], [.305, .19]][i] : [.47 - i * .085, .37], w = real ? .03 : .026, L0 = real ? .9 : .5; k.add(torus(r, w, 6, 20, PI), C[i], 'lit', { y, z, ao: 0 }); for (const s of [1, -1]) k.add(cyl(w, w, L0, 6, 0), C[i], 'lit', { x: s * r, y: y - L0 / 2, z, ao: 0 }); } },
  /** 彩纸花边：三角形从车头排到车尾，露出多少靠 drawRange */
  garland(k) { for (let i = 0; i < 20; i++) { const x = 2.42 - i * .255; for (const s of [1, -1]) k.at({ x, y: .98 - (i & 1) * .07, z: s * (1.05 + Math.max(0, .5 - Math.abs(x) * .5) * .1), ry: s > 0 ? 0 : PI }, () => { k.add(extrude(starPts(.125, .075, 6), .04, .01), ['#ff6f61', GOLD, '#ff9ec2', '#5fc4b8', CREAM][i % 5], 'cloth', { ao: 0 }); k.add(box(.25, .05, .02, 0), CREAM, 'cloth', { x: s * -.12, y: -.05, rz: i & 1 ? .3 : -.3, ao: 0 }); }); } },
  floatcloth(k) { cloth(k, FEST.float.cloth, (x) => (x > 1.4 ? 2.62 : x > -1.4 ? 3.34 : 2.1)); },
  /** 船头露出一截龙须：布盖不住 */
  boatcloth(k) { cloth(k, FEST.boat.cloth, (x) => (x > 1.9 ? 2.0 : x > .2 ? 2.72 : 2.35)); for (const s of [1, -1]) k.add(tube([[3, 1.1, s * .3], [3.5, 1.15, s * .42], [3.9, 1.0, s * .5], [4.2, 1.25, s * .62]], .03, 12, 6), GOLD, 'satin', { ao: 0 }); },
};
const own = (n, fn = OWN[n]) => cachedGeo('rigfest_' + n, (k) => { k.ao = .12; fn(k); });

/** 做一辆。opt.cover 先盖着布 */
export function festRig(kind) {
  const R = FEST[kind], root = new THREE.Group(), nodes = {}, parts = {}, F = kind === 'float'; root.name = 'rig_' + kind; const mesh = (name, geo, up = root) => { const m = new THREE.Mesh(geo, toyMat); m.name = name; m.castShadow = m.receiveShadow = true; up.add(m); return m; };
  mesh('body', festGeo(kind, 'body')); for (const n in R.nodes) { nodes[n] = mesh(n, festGeo(kind, n)); nodes[n].position.set(...R.nodes[n]); }
  /** 一件老物件拆成会动的几块；extra 自己转的那层（不倒翁绕肚子中心晃） */
  const piece = (id, names) => { const g = (parts[id] = new THREE.Group()), [x, y, z, rx, ry, s] = R.parts[id]; g.name = id; g.position.set(x, y, z); g.rotation.set(rx, ry, 0); g.scale.setScalar(s); root.add(g); for (const n of names) { const m = mesh(n, relicPartC(id, n), g), at = PART_AT_C[id][n]; if (at) m.position.set(...at); nodes[id + '.' + n] = m; } return g; };
  if (F) { piece('jukebox', ['body', 'disc']); nodes.tubes = mesh('tubes', own('tubes1', OWN.tubes(1)), parts.jukebox); piece('engine', ['body', 'flywheel']); piece('piano', ['body', 'keyA', 'keyB', 'keyC']); const g0 = own('garland'), g = new THREE.BufferGeometry(); for (const a in g0.attributes) g.setAttribute(a, g0.attributes[a]); g.setIndex(g0.index); g.boundingSphere = g0.boundingSphere?.clone() || null; nodes.garland = mesh('garland', g); nodes.garland.castShadow = false; } else {
    piece('dragon', ['body', 'jaw', 'whiskerL', 'whiskerR']); piece('goose', ['body', 'neck', 'wingL', 'wingR', 'legL', 'legR']); const t = (parts.tumbler = new THREE.Group()), [x, y, z, , ry, s] = R.parts.tumbler, b = mesh('ball', relicPartC('tumbler', 'body'), t); t.name = 'tumbler'; t.position.set(x, y, z); t.rotation.y = ry; t.scale.setScalar(s); root.add(t); nodes.ball = b;
  }
  const cl = (nodes.cloth = mesh('cloth', own(kind + 'cloth'))); cl.visible = false; let lean = 0;
  /** 不倒翁歪着：几何原点在脚底，绕肚子中心（.44 高）转 */
  const tip = (a) => { nodes.ball.rotation.z = a; nodes.ball.position.set(.44 * Math.sin(a), .44 * (1 - Math.cos(a)), 0); };
  const keys = F && [nodes['piano.keyA'], nodes['piano.keyB'], nodes['piano.keyC']], oars = ['oarL', 'oarR'];
  const rig = {
    root, parts, nodes, spec: R, y: 0, open() {}, draw() {},
    cover(k) { cl.visible = k > .001; cl.position.y = (1 - k) * 2.4; cl.scale.set(1, .35 + .65 * k, 1); const see = k < .98; for (const n of F ? ['fan', 'garland', 'tubes'] : ['oarL', 'oarR']) nodes[n].visible = see; for (const id of R.ids) if (parts[id].parent === root) parts[id].visible = see; }, // 盖严实了就不画里面的
    lit(n) { if (F) { nodes.tubes.visible = n > 0; if (n > 0) nodes.tubes.geometry = own('tubes' + n, OWN.tubes(n)); } }, garland(k) { if (F) { const g = nodes.garland.geometry; nodes.garland.visible = k > 0; g.setDrawRange(0, Math.floor((g.index.count / 3) * k) * 3); } },
    row(a) { if (!F) for (const n of oars) { const o = nodes[n], at = R.nodes[n], up = Math.max(0, Math.sin(a)); o.position.x = at[0] + Math.cos(a) * .26; o.position.y = at[1] + up * .16; o.rotation.x = (n === 'oarL' ? -up : up) * .32; } }, flap(k) { if (!F) { nodes['goose.wingL'].rotation.z = k * 1.15; nodes['goose.wingR'].rotation.z = -k * 1.15; nodes['goose.neck'].rotation.x = -k * .22; } }, tip(a) { lean = a; if (!F) tip(a); },
    /** 每帧。on 在开着玩：没 on 只留住现在的样子 */
    anim(t, on = true) {
      if (!on) return; if (F) {
        const b = Math.abs(Math.sin(t * PI * 1.5)); root.position.y = rig.y + b * .018; nodes.fan.rotation.y = t * .7; nodes['jukebox.disc'].rotation.z = -t * 3.4; parts.jukebox.rotation.z = Math.sin(t * PI * 1.5) * .035; parts.engine.position.y = R.parts.engine[1] + Math.abs(Math.sin(t * 23)) * .014; nodes['engine.flywheel'].rotation.x = t * 9; for (let i = 0; i < keys.length; i++) keys[i].rotation.x = Math.max(0, Math.sin(t * PI * 3 + i * 2.1)) * .07; return;
      }
      const q = Math.sin(t * PI * .8); root.position.y = rig.y + Math.abs(q) * .03; root.rotation.x = Math.sin(t * PI * .4) * .02; rig.row(t * PI * 1.6); tip(lean * .9 + Math.sin(t * 2.6) * .16); nodes['dragon.jaw'].rotation.x = .1 + Math.max(0, Math.sin(t * 3.1)) * .3; nodes['dragon.whiskerL'].rotation.y = Math.sin(t * 4) * .18; nodes['dragon.whiskerR'].rotation.y = -Math.sin(t * 4 + .6) * .18; parts.dragon.rotation.z = Math.sin(t * 1.7) * .06; rig.flap(Math.max(0, Math.sin(t * PI * .4 - .6)) * .5); nodes['goose.neck'].rotation.y = Math.sin(t * .9) * .5;
    },
    roll(m) { if (F) nodes.wheelF.rotation.z = nodes.wheelR.rotation.z = -m / .4; else { nodes.wheels.position.y = R.nodes.wheels[1] + Math.abs(Math.sin(m * 9)) * .012; } },
    dispose() { nodes.garland?.geometry.dispose(); root.removeFromParent(); root.clear(); },
  }; rig.lit(3); rig.garland(1); return rig;
}
