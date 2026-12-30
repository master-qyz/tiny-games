// 第一单回来：王婶把锅递过来，“拿着，往车里扔。”镜头换到猫背后，脚边三袋面粉，只有抛键。
// 手感和银行里同一套（heist/toss.js）：按住蓄力、力度来回摆、松手出去；对准车厢口时预览变金色。投中一袋或者扔完三袋就结束，跳过也行。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, easeOutBack, lerp } from '../../core/util.js';
import { KIT } from '../../data/tune/kit.js';
import { Kit, box, cyl, deform, soft } from '../../art/kit.js';
import { toyMat } from '../../art/materials.js';
import { springWok } from '../../art/wok.js';
import { PARK, park } from './arrive.js';

/** 投的时候车停哪、猫站哪、王婶站哪、镜头：车尾朝东，猫隔着六米（力度条一半多一点正好进） */
const LANE = { van: [-3.4, 8, -Math.PI / 2], cat: [5.2, 8], aunt: [4.1, 6.25], board: [1.7, 6.75], shot: { yaw: 1.42, pitch: .22, fov: 36, look: [1.2, 1.5, 7.9], w: 7, h: 5.2, tall: { fov: 42, w: 5.6, h: 5.6, look: [1.2, 1.5, 7.35] } } };
const G = 16, RANGE = KIT.mitts.range, FROM = 1.35, N = 15; // 重力和 toss.js 一样
/** 三袋面粉（初稿）、记分牌（初稿，数字是一段段拼的） */
const sackGeo = () => { const k = new Kit({ ao: .2 }); k.add(deform(soft(.44, .3, .34, .13, 3), (v) => { v.y += Math.sin(v.x * 9) * .015; }), '#f4ead2', 'cloth', { y: .15 }); k.add(cyl(.06, .1, .1, 10, .02), '#e8d8b0', 'cloth', { x: .24, y: .18, rz: -1.4 }); k.add(box(.2, .12, .01, 0), '#dc3a26', 'cloth', { y: .17, z: .172, ao: 0 }); return k.geometry(); };
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd' }, AT = { a: [0, .2, 1], b: [.11, .1, 0], c: [.11, -.1, 0], d: [0, -.2, 1], e: [-.11, -.1, 0], f: [-.11, .1, 0], g: [0, 0, 1] };
const boardGeo = () => { const k = new Kit({ ao: .2 }); for (const s of [1, -1]) k.add(box(.06, 1.5, .06, .01), '#a8713e', 'wood', { x: .34 * s, y: .75 }); k.add(box(.86, .72, .08, .02), '#1f6f6b', 'satin', { y: 1.2 }); k.add(box(.5, .56, .02, .01), '#fff6e2', 'satin', { y: 1.2, z: .05 }); return k.geometry(); };
const digitGeo = (n) => { const k = new Kit({ ao: 0 }); for (const s of SEG[n]) { const [x, y, flat] = AT[s]; k.add(box(flat ? .18 : .05, flat ? .05 : .18, .012, .004), '#dc3a26', 'satin', { x, y }); } return k.geometry(); };

export default function gift(home, { pri = 20 } = {}) { // home 现在用不着，留着和别的几段一个样
  let S = null;
  const clean = () => { if (!S) return; if (S.wok) { S.wok.removeFromParent(); S.wok.userData.pot.material.dispose(); S.wok.userData.pot.removeFromParent(); S.root.add(S.wok); } S.root.removeFromParent(); S.root.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== toyMat) o.material.dispose(); }); S.dots.dispose(); S = null; };
  return {
    id: 'gift', pri, secs: 14, live: true, items: [{ k: 'gift', id: 'old' }],
    async run(x) {
      const { folk, audio, talk, van } = x, root = new THREE.Group(), mk = (g) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; return m; }; root.name = 'gift'; x.scene.add(root);
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: .95, depthWrite: false }), N); dots.frustumCulled = false; dots.visible = false; const ring = new THREE.Mesh(new THREE.RingGeometry(.26, .38, 28), new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide })); ring.visible = false;
      const board = mk(boardGeo()), digit = [0, 1].map((n) => { const m = mk(digitGeo(n)); m.position.set(0, 1.2, .068); m.visible = !n; m.castShadow = false; board.add(m); return m; }); board.position.set(LANE.board[0], 0, LANE.board[1]); board.rotation.y = .9; board.scale.setScalar(.001); root.add(board, dots, ring);
      const sacks = [0, 1, 2].map((i) => { const m = mk(sackGeo()); m.position.set(LANE.cat[0] - .1 + (i - 1) * .1, i === 2 ? .3 : 0, LANE.cat[1] + .75 + (i === 1 ? .3 : 0)); m.rotation.y = i * 1.1; root.add(m); return m; });
      S = { root, dots, ring, board, digit, sacks, state: 'talk', charge: 0, dir: 1, hits: 0, i: 0, fly: null, down: false, v: [0, 0, 0], T: 1, lock: false };
      const me = folk.find('player'), wang = folk.find('wang'), v0 = van ? [van.root.position.x, van.root.position.z, van.root.rotation.y] : null, [vx, vz, va] = LANE.van; folk.near(['player', 'wang', 'bean']); if (me) { folk.place(me, ...LANE.cat, -Math.PI / 2); me.act('idle', null); } if (wang) { folk.place(wang, LANE.aunt[0] + 1, LANE.aunt[1] - 1.5, 0); const wok = S.wok = springWok(); wok.scale.setScalar(.32); wang.carry(wok, { up: -.275, out: .04 }); }
      van?.doors.open(1.05); x.cam?.to(LANE.shot, .7); audio?.play('engineStart', { vol: .3 }); if (v0) x.tween(.7, (k) => { van.root.position.set(lerp(v0[0], vx, k), 0, lerp(v0[1], vz, k)); van.root.rotation.y = lerp(v0[2], va, k); }).catch(() => {}); if (wang) await x.on(wang.walk(LANE.aunt, { speed: 2.4, act: 'hold', yaw: 1.2 }), 1.6); else await x.wait(.8);
      me?.face(...LANE.aunt); wang?.act('give', 1.6); await x.wait(.2); audio?.play('popup'); await x.on(talk?.line('glove', null, 1.4), 1.4); wang?.carry(null); wang?.rest(); x.tween(.35, (k) => board.scale.setScalar(Math.max(.001, easeOutBack(k))), null).catch(() => {}); audio?.play('stampdown', { vol: .6 }); me?.face(LANE.van[0], LANE.van[1]);
      x.ui?.throwKey?.(true, L('按住再松手', 'Hold, then let go')); wang?.look({ x: vx, z: vz }); this.pick(x); while (S && S.state !== 'done') await x.wait(.1); x.ui?.throwKey?.(false); wang?.act('clap', 1.4); me?.act(S.hits ? 'cheer' : 'shrug', 1.2); await x.wait(.4); if (van) await x.tween(.45, (k) => { van.root.position.set(lerp(vx, PARK[0], k), 0, lerp(vz, PARK[1], k)); van.root.rotation.y = lerp(va, PARK[2], k); });
    },
    /** 拿起下一袋 */
    pick(x) { const m = S.sacks[S.i]; if (!m) { S.state = 'done'; return; } S.state = 'aim'; S.charge = 0; x.folk.find('player')?.act('carry', null); S.held = m; },
    input(down) { if (!S || S.state !== 'aim') { if (S && !down) S.down = false; return; } if (down) { S.down = true; S.charge = .02; S.dir = 1; } else if (S.down) { S.down = false; S.go = true; } },
    /** 力度 → 初速度。车厢口够得着就自动对准，和银行里一样宽容 */
    aim(x) {
      const o = S.o, h = x.van?.hoop || { y: 1.35 }, mx = LANE.van[0] + (x.van ? -x.van.rear || 2.5 : 2.5), R = RANGE * (.22 + .78 * S.charge), hd = o[0] - mx; S.lock = Math.abs(hd - R) < 1.7; const tx = S.lock ? mx - .35 : o[0] - R, ty = S.lock ? h.y - .1 : .1, tz = LANE.van[1], T = (S.T = .42 + Math.hypot(tx - o[0], tz - o[2]) * .062); S.v = [(tx - o[0]) / T, (ty - o[1]) / T + .5 * G * T, (tz - o[2]) / T]; S.to = [tx, ty, tz];
    },
    frame(dt, x) {
      if (!S) return; const me = x.folk.find('player'), o = (S.o = [LANE.cat[0] - .35, FROM, LANE.cat[1]]); S.clock = (S.clock || 0) + dt;
      if (S.held && S.state === 'aim') { const y = me ? me.spec.scale * 1.06 : 1.1; S.held.position.set((me?.x ?? LANE.cat[0]) - .3, y, me?.z ?? LANE.cat[1]); S.held.rotation.set(0, 1.57, S.charge * .5); }
      if (S.state === 'aim' && S.down) { if (S.charge >= 1) S.dir = -1; else if (S.charge <= .25) S.dir = 1; S.charge = clamp(S.charge + S.dir * dt / (S.dir > 0 ? .75 : 1.1), .02, 1); this.aim(x); const c = S.lock ? '#ffc23d' : '#fff3d2', p = (S.clock * 1.6) % 1; S.dots.visible = S.ring.visible = true; S.dots.material.color.set(c); S.ring.material.color.set(c); for (let i = 0; i < N; i++) { const t = ((i + p) / N) * S.T; S.dots.setMatrixAt(i, _m.makeTranslation(o[0] + S.v[0] * t, o[1] + S.v[1] * t - .5 * G * t * t, o[2] + S.v[2] * t)); } S.dots.instanceMatrix.needsUpdate = true; S.ring.position.set(S.to[0] + (S.lock ? .35 : 0), S.lock ? S.to[1] : .05, S.to[2]); S.ring.rotation.set(S.lock ? 0 : -Math.PI / 2, S.lock ? Math.PI / 2 : 0, 0); S.ring.scale.setScalar((S.lock ? 1.5 : 1) * (1 + Math.sin(S.clock * 10) * .07)); x.ui?.power?.(S.charge, S.lock); }
      if (S.state === 'aim' && S.go) { S.go = false; this.aim(x); S.state = 'fly'; S.dots.visible = S.ring.visible = false; S.fly = { t: 0, o: [...o], v: S.v, T: S.T, lock: S.lock, to: S.to }; me?.act('throw', .7); x.audio?.play('throw'); }
      if (S.state === 'fly') { const f = S.fly; f.t += dt; const t = Math.min(f.t, f.T), m = S.held; m.position.set(f.o[0] + f.v[0] * t, f.o[1] + f.v[1] * t - .5 * G * t * t, f.o[2] + f.v[2] * t); m.rotation.z -= dt * 7; if (f.t >= f.T) this.land(x, f); }
      if (S.state === 'rest' && (S.wait -= dt) <= 0) { S.i++; this.pick(x); }
    },
    land(x, f) {
      const m = S.held; S.held = null; x.ui?.power?.(0, false); if (f.lock) { S.hits++; S.state = 'done'; m.visible = false; x.audio?.play('hoop'); x.audio?.play('popup', { delay: .2 }); if (x.van) x.van.hop = -.08; x.tween(.4, (k) => { if (x.van) x.van.hop = -.08 * (1 - k); }).catch(() => {}); x.fx?.emit('star', { x: f.to[0] + .5, y: 1.6, z: f.to[2] }, 14, { speed: 3, up: 3 }); x.fx?.emit('confetti', { x: f.to[0] + .6, y: 1.8, z: f.to[2] }, 26, { speed: 2.6, up: 3 }); x.ui?.score?.(1); S.digit[0].visible = false; S.digit[1].visible = true; const d = S.digit[1]; x.tween(.3, (k) => d.scale.set(1, Math.max(.05, easeOutBack(k)), 1), null).catch(() => {}); x.talk?.line('hit', null, 1.8); return; }
      m.position.y = .02; m.rotation.set(0, m.rotation.y, 0); x.audio?.play('land', { vol: .6 }); x.fx?.emit('dust', { x: m.position.x, y: .1, z: m.position.z }, 16, { speed: 2, up: 1.2, size: .6, color: '#fffaf0' }); S.state = S.i >= 2 ? 'done' : 'rest'; S.wait = .7; x.talk?.line('miss', null, 1.3);
    },
    settle(x) { clean(); x.ui?.throwKey?.(false); park(x); x.van?.doors?.open(1.05); x.folk.settle(['player', 'wang'], !x.skipped); x.ui?.gift?.(); },
  };
}
const _m = new THREE.Matrix4();
