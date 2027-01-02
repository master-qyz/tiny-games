// 破门的八套桥段。每套：say 喊什么、at 收场那段走到几成喊 · warm(D) 造道具（进场时一次）· act(D, t, q, dt) 每帧按时间摆位置 · keys(D) 镜头几秒看哪儿。
//   D 是导演（../breakin.js）：t 演了几秒，q 门开以后几秒，D.w 收场那段走到几成（长短版同一套动作，短版快一些），T 时间表（data/tune/heist.js 的 BREAK）。
//   位置全由时间直接算：慢动作、掉帧、快进都落在同一处。桥段只管门开前后这一段，切到柜员以后大家一样。
//   pull 撞两下撞不开，原来门上写着“拉” · knock 礼貌敲门没人理，退两步请出面包车 · nap 打瞌睡的保安被拍在镜头上滑下去 · spin 旋转门转三圈，门自己飞了
//   kick 一脚踹进去拔不出来，跟着门转 · solo 整排门飞了，就剩一扇还立着，照样开门关门 · plant 长脚的盆栽 · parcel 长脚的快递
import * as THREE from 'three';
import { clamp, easeInOut, easeOutBack, easeOutCubic, lerp } from '../../core/util.js';
import { L } from '../../i18n.js';
import { SKIN } from '../../data/tune/skin.js';
import { B } from '../../art/characterKit.js';

const _v = new THREE.Vector3(), C = new THREE.Vector3(), WIDE = 2.8; // 门开到贴着旁边那扇，走进来的东西才不蹭门
const PI = Math.PI, lin = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a), 0, 1), bump = (t, a, b) => Math.sin(lin(t, a, b) * PI);
const P = {
  knock: { L: [.1, .12, .3, 0], R: [1.6, .1, 1.2, 0], lean: .06 }, eyes: { L: [.1, .12, .3, 0], R: [2.35, .5, 1.75, 0], lean: .24, headX: -.05 }, shrug: { L: [.55, .95, 1.9, 0], R: [.55, .95, 1.9, 0], headZ: .24 }, bell: { L: [.1, .12, .3, 0], R: [1.45, .5, .15, 0], lean: .12 },
  please: { L: [-.2, .2, 1.2, 0], R: [1.2, 1.25, .1, 0], lean: .2, headX: .1 }, pull: { L: [1.35, .05, .5, 0], R: [1.35, .05, .5, 0], lean: -.3 }, stare: { L: [1.15, -.05, 1.15, 0], R: [1.15, -.05, 1.15, 0], headX: .36 }, push: { L: [1.4, .1, .35, 0], R: [1.4, .1, .35, 0], lean: .18 },
  flail: { L: [2.2, .9, .4, 0], R: [1.7, 1.2, .5, 0], lean: -.24 }, dive: { L: [3.0, .35, .1, 0], R: [3.0, .35, .1, 0], lean: 0, headX: -.5 }, tidy: { L: [1.0, .2, 1.9, 0], R: [1.0, .2, 1.9, 0], headX: -.05 }, knob: { L: [.1, .15, .3, 0], R: [1.25, .15, .5, 0], lean: .1 }, startle: { L: [1.5, 1.15, .7, 0], R: [1.5, 1.15, .7, 0], lean: -.26, headX: -.12 },
  doze: { L: [.05, .16, .15, 0], R: [.05, .16, .15, 0], lean: .12, headX: .55 }, woke: { L: [.3, .5, .4, 0], R: [.3, .5, .4, 0], lean: -.12, headX: -.12 }, splat: { L: [2.5, 1.25, .1, 0], R: [2.5, 1.25, .1, 0], lean: 0, headX: -.1 }, up: { L: [2.9, .5, .2, 0], R: [2.9, .5, .2, 0], lean: -.1 },
};
export const KICK = { L: [2.3, .95, .5, 0], R: [2.3, .95, .5, 0], lean: -.3, headX: .1 }, SHOUT = { L: [.35, .95, 1.7, 0], R: [2.75, .4, .15, 0], lean: -.1, headX: -.1 };

/** 收尾那句：站定、伸手、喊 */
const shout = (D, x, z, y = 0, yaw = 0) => D.hero(x, y, z, yaw, SHOUT, 0, 22);
/** 单独一扇门：合页在左边那条边上 */
const hinged = (D) => { const g = D.P.take(D.S.door.loose(1)), w = D.S.door.lw; for (const o of g.children) o.position.x += w / 2; g.position.set(D.lx - w / 2, 0, D.f.z); return g; };
/** 主角头顶那一格近景 */
const face = (D, w = 3.4, h = 2.7) => [[D.L.x, 1.3, D.L.z], w, h];

export const ACTS = {
  pull: {
    say: L('门上写的是拉啊！', 'It says PULL!'), at: .55,
    warm(D) { D.S.door.board.visible = false; const g = (D.st.tag = D.P.make('tag', D.S.door.whole)); g.visible = true; g.position.set(D.lx + .42, 1.2, D.f.z + .1); g.scale.setScalar(.82); D.P.text('pull', .68, .68, g).position.z = .018; D.st.bar = D.P.make('bar'); },
    act(D, t, q, dt) {
      const { hit1, hit2, out, read, pull, bang } = D.T, last = hit2 || hit1, f = D.f, H = D.hit, { bar } = D.st; let o; if (t < hit1) o = lerp(-20, H, lin(t, hit1 - 1.15, hit1) ** 1.3); else if (t < last) o = H - 2.3 * bump(t, hit1, hit2); else o = lerp(H, 0, easeOutBack(lin(t, last, out + .08))); D.van(o, dt, t > last ? easeOutBack(lin(t, last, out)) : 0);
      if (D.once('h1', t >= hit1)) { D.thud(1); D.pop(L('咣！', 'CLANG!'), { x: f.x - 1.1, y: 2.0, z: f.z }, .5, 'sm'); } if (hit2 && D.once('h2', t >= hit2)) { D.thud(1.3); D.pop(L('咣咣！', 'CLANG CLANG!'), { x: f.x - 1.1, y: 2.0, z: f.z }, .46, 'sm'); } if (t > out && t < bang - .3) D.S.door.rattle(0, t); if (t < out) return;
      // 走到门前，凑近一看，客客气气一拉：整排门倒进来，手里只剩一根把手
      if (t < pull) { const u = easeInOut(lin(t, out, read)); if (u < 1) D.exit(u,D.lx,f.z - .68,null); else D.hero(D.lx,0,f.z - .68,0,P.eyes); if (D.once('huh', t > read + .12)) D.snd('rl_huh', .7); return; }
      if (q < 0) { const b = lin(t, pull, pull + .15); D.hero(D.lx + .3 * b, 0, f.z - .6 - .2 * lin(t, pull + .14, bang), 0, P.pull, 0, 30); D.S.door.tilt((PI / 2 - .05) * lin(t, pull + .14, bang) ** 2.4); if (D.once('creak', t > pull + .1)) D.snd('rl_creak', .9); }
      else { const w = D.w; D.S.door.tilt(PI / 2 - .05 - .07 * Math.abs(Math.sin(q * 17)) * Math.exp(-q * 6)); if (w < .26) D.hero(D.lx + .3, .02, f.z - .8, 0, P.stare, 0, 16); else if (w < .52) { const u = easeInOut(lin(w, .26, .52)); D.hero(lerp(D.lx + .3, D.L.x, u), .1, lerp(f.z - .8, D.L.z, u), u < 1 ? -.2 : 0, null, 4.5); } else shout(D, D.L.x, D.L.z, .1); }
      const w = D.w, hx = D.lx + D.S.door.lw / 2 - .072, off = lin(t, pull + .2, bang), x1 = D.lx + .3; bar.visible = t > pull + .2 && w < .62; // 把手还在门上就先握住，连根拔下来以后跟着手走
      if (w < .3) { bar.position.set(lerp(hx, x1, off), 1.06 - .04 * off, lerp(f.z - .115, f.z - (q < 0 ? .34 : .44), off)); if (w < .26) D.grab(bar.position, .11, lin(t, pull, pull + .12)); } else { const u = lin(w, .3, .62); bar.position.set(lerp(x1, x1 + 1.4, u), 1.02 + 4 * 1.0 * u * (1 - u) - .9 * u, lerp(f.z - .44, f.z - 2, u)); bar.rotation.set(u * 9, 0, u * 7); if (D.once('clink', w > .6)) D.snd('clank', .5, { rate: 1.4 }); }
    },
    boom: { blast: false }, keys: (D) => [[0, [D.f.x, 1.35, D.f.z], 6.6, 3.7, 0], [D.T.out, [D.lx, 1.2, D.f.z], 4.4, 3, .3], [D.T.read + .1, [D.lx + .16, 1.34, D.f.z], 2.3, 1.62, .16], [D.T.pull, [D.f.x + .3, 1.35, D.f.z], 6, 3.9, .2], [D.T.bang + .62 * (D.T.cut - D.T.bang) / 2.05, ...face(D), .3]],
  },

  knock: {
    say: L('我敲过门了！', 'I did knock!'), at: .72, banner: .62,
    warm(D) { D.S.door.board.visible = false; }, // “营业中”正好挡着脸
    act(D, t, q, dt) {
      const { knock, look, bell, away, drive, bang } = D.T, f = D.f, x1 = f.x + 2.35; D.ram(t, drive, bang, dt);
      if (q < 0) {
        const kn = lin(t, knock, knock + .5), k3 = kn < 1 ? Math.max(0, Math.sin(kn * PI * 6)) : 0; for (let i = 0; i < 3; i++) if (D.once('k' + i, t > knock + .06 + i * .17)) { D.snd('catknock', .9, { rate: 1 + i * .06 }); if (!i) D.S.people.hear(); }
        if (t < look) { P.knock.R[0] = 1.45 + k3 * .35; D.hero(D.lx, 0, f.z - .74, 0, P.knock, 0, 40); } else if (bell && t > bell && t < bell + .3) { D.hero(D.lx + .15, 0, f.z - .74, 0, P.bell, 0, 26); if (D.once('ding', t > bell + .1)) D.snd('rl_bell', .8); }
        else if (t < away) { const s = Math.sin(t * 5) * .35; D.hero(D.lx + s * .5, 0, f.z - .74, s * .5, P.eyes, 0, 14); }
        else { const u = lin(t, away, away + (bang - away) * .3), v = easeInOut(lin(t, away + (bang - away) * .3, bang - (bang - away) * .25)); D.hero(lerp(D.lx, x1, v), 0, lerp(f.z - .74, f.z - 1.5, u) + .3 * v, v > 0 && v < 1 ? PI / 2 - .3 : lerp(0, -.5, v), v >= 1 ? P.please : u >= 1 && v < .12 ? P.shrug : null, u < 1 ? -2 : v > .12 && v < 1 ? 4.5 : 0, 20); }
        return;
      }
      // 门没了，他从旁边绕进来，先在垫子上蹭蹭鞋
      const w = D.w; if (w < .2) D.hero(x1, 0, f.z - 1.2, -.5, P.please, 0, 16); else if (w < .52) { const u = easeInOut(lin(w, .2, .52)); D.hero(lerp(x1, D.L.x, u), 0, lerp(f.z - 1.2, D.L.z, u), -.7 * (1 - u), null, 3.6); } else if (w < .7) { D.hero(D.L.x, 0, D.L.z + Math.sin(q * 26) * .06, 0, P.tidy, Math.sin(q * 26) * 1.6, 20); if (D.once('wipe', true)) D.snd('scrape', .4, { rate: 1.7 }); } else shout(D, D.L.x, D.L.z);
    },
    keys: (D) => [[0, [D.lx, 1.15, D.f.z], 4.2, 2.9, 0], [D.T.look, [D.lx, 1.35, D.f.z], 2.9, 2.0, .2], [D.T.away + .1, [D.f.x + .9, 1.3, D.f.z], 6.4, 3.8, .35], [D.T.drive + .5 * (D.T.bang - D.T.drive), null, 0, 0, .3], [D.T.bang + .5 * (D.T.cut - D.T.bang), ...face(D), .3]],
  },

  nap: {
    say: L('叫醒服务，不收钱！', 'Free wake-up call!'), at: .62,
    warm(D) { const m = (D.st.m = D.P.man({ kind: 'guard', seed: 2 })); D.st.s = { speed: 0, pose: P.doze, face: 'sleep', rate: 12, action: 'none', carry: 'none' }; D.st.at = { x: D.f.x + .1, z: D.f.z + (m.skin ? SKIN.scene.door : .62) }; m.animate(.1, D.st.s); const z = (D.st.z = D.P.make('snot', m.anchors.head)); z.position.set(0, -.3, .36); },
    act(D, t, q, dt) {
      const { drive, bang } = D.T, { m, s, at } = D.st, r = m.root; D.ram(t, drive, bang, dt); if (q > 0) D.flykick(q * (D.full ? .8 : 1.1) - (D.full ? .28 : .12), dt);
      if (q < 0) { if (D.once('snore', t > .1)) D.snd('snore', .9); if (D.once('snore2', t > 1.35)) D.snd('snore', .9, { rate: .9 }); const b = Math.sin(t * 3.1); P.doze.headX = .5 + b * .12; r.position.set(at.x, 0, at.z); r.rotation.set(-.07, 0, b * .05); m.animate(dt, s); if (D.once('zzz', t > .15)) D.bubble(L('呼噜……', 'Zzz…'), at, 1.75);
        // 鼻涕泡一呼一吸，一口比一口大；车快到了，“啵”地破掉，他睁开眼——晚了
        const wake = bang - (D.full ? .52 : .24), z = D.st.z, up = t >= wake; z.visible = !up; z.scale.setScalar(.35 + lin(t, 0, wake) * 1.1 + (.5 - .5 * Math.cos(t * 3.1)) * .75); if (!up) return; s.pose = P.woke; s.face = 'roar'; s.rate = 30; m.animate(0, s); if (D.once('pop', true)) { D.snd('popup', .9, { rate: 1.6 }); D.hush(); D.bubble(L('……嗯？', '...Huh?'), at, 1.75); D.S.fx.emit('water', { x: at.x, y: 1.35, z: at.z + .4 }, 7, { speed: 1.2, up: 1.2, size: .09 }); } if (t > bang - .06) D.hush(); return; }
      D.st.z.visible = false;
      s.pose = P.splat; s.face = 'splat'; s.rate = 40; m.animate(dt, s); // 位置在 late 里贴着镜头算
    },
    /** 镜头摆好以后再贴：门板一拍，整个人糊在屏幕上，停一拍，吱——滑下去 */
    late(D, t, q) {
      const { m, at } = D.st, r = m.root, c = D.S.camera, S = D.S; if (q < 0 || !r.visible) return; const k = D.full ? 1 : 1.35, u = lin(q * k, 0, .3), tan = Math.tan((c.fov * PI) / 360), asp = S.engine.w / S.engine.h; c.updateMatrixWorld(); const high = Math.max(1.72, 1.75 / asp), // 糊在玻璃上的人离镜头近一点，按同样比例缩小，滑下去时才不会钻进后面的柜台。
      size = m.skin ? SKIN.scene.glass : 1, d = size * high / (2 * tan), g = Math.max(0, q * k - .85), slide = g * .34 + g * g * 1.3;
      const e = c.matrixWorld.elements, px = c.position.x - e[8] * d, py = c.position.y - e[9] * d, pz = c.position.z - e[10] * d, oy = (-.92 - slide) * size; const tx = px + e[4] * oy, ty = py + e[5] * oy, tz = pz + e[6] * oy; r.position.set(lerp(at.x, tx, u), lerp(0, ty, u) + Math.sin(u * PI) * (m.skin ? SKIN.scene.arc : .5), lerp(at.z, tz, u)); r.quaternion.copy(c.quaternion); if (u < 1) r.rotateZ((1 - u) * 5);
      const w = lin(q * k, .3, .42); r.scale.set(1 + .16 * bump(q * k, .3, .5) + .06 * w, 1 - .1 * bump(q * k, .3, .5), lerp(1, .3, w)).multiplyScalar(lerp(1, size, u)); if (D.once('splat', u >= 1)) { D.snd('slap', 1); D.snd('boing', .5, { delay: .06 }); S.engine.shake(.6); D.pop(L('啪唧！', 'SPLAT!'), { x: px + e[0] * .55 * high * asp * .4, y: py + e[1] + .5, z: pz }, .42, 'sm'); } if (D.once('squeak', g > 0)) D.snd('rl_slip', .9, { rate: .8 }); if (slide > 1.9) r.visible = false;
    },
    keys: (D) => [[0, [D.f.x, 1.2, D.f.z + .5], 3.8, 2.7, 0], [D.T.drive + .55 * (D.T.bang - D.T.drive), null, 0, 0, .4], [D.T.bang + .62 * (D.T.cut - D.T.bang), ...face(D), .3]],
  },

  spin: {
    say: L('……喊反了。', '...Wrong way.'), at: .7,
    warm(D) { const S = D.S, n = S.door.n; S.door.without([n / 2 - 1, n / 2], true); D.st.r = D.P.take(S.door.loose(4)); D.st.r.position.set(D.f.x, 0, D.f.z); D.st.top = D.P.take(S.door.crown([n / 2 - 1, n / 2])); D.st.top.position.copy(D.st.r.position); S.door.board.visible = false; },
    act(D, t, q, dt) {
      const f = D.f, { turns, bang } = D.T, r = D.st.r, u = lin(t, .12, bang) ** 1.45, a = PI + turns * 2 * PI * u, R = .8, AHEAD = .2, { top } = D.st; D.van(0, dt, 1); // 人往前凑一点：手推着前面那扇，背包不蹭后面那扇
      if (q < 0) { const sp = (turns * 2 * PI * R * 1.45 * Math.max(.02, u ** .31)) / bang; D.hero(f.x + Math.sin(a) * R, 0, f.z + Math.cos(a) * R, a + PI / 2, P.push, Math.min(9, sp), 20); r.rotation.y = a - PI * .75 - AHEAD; const h = a + PI / 4 - AHEAD; D.hands([f.x + Math.sin(h) * .98, 1.02, f.z + Math.cos(h) * .98], [f.x + Math.sin(h) * .58, 1.02, f.z + Math.cos(h) * .58]); const n = Math.floor((a - PI) / PI + .02); if (n > (D.st.n ?? 0)) { D.st.n = n; D.snd('whoosh', .3 + n * .06, { rate: .7 + n * .12 }); } if (D.once('hear', t > .5)) D.S.people.hear(); return; }
      // 甩出来：晕着走，朝着门喊了半句才发现方向反了；旋转门自己起飞，掉下来把剩下的也砸了
      const w = D.w, go = Math.max(0, q - .14); r.visible = top.visible = w < .42; r.position.set(f.x + go * .8, 15 * go * go, f.z - go); r.rotation.y = a - PI * .75 - AHEAD + go * 24; r.rotation.z = go * .25; top.position.copy(r.position); top.rotation.set(0, go * 9, go * .25); // 人先从两扇中间甩出去，门才接着转、顶着门楣飞走 if (D.once('up', true)) D.snd('rl_whirl', .8);
      if (D.once('down', w > .56)) { D.boom({ extra: true }); D.snd('vasebreak', .6, { delay: .12 }); } const v = lin(w, 0, .44), z1 = D.L.z + .2 * (1 - v);
      if (w < .44) D.hero(lerp(f.x, D.L.x, v) + Math.sin(v * 9) * .5 * (1 - v * .6) * lin(q, .12, .4), 0, lerp(f.z + R, z1, easeOutCubic(lin(q, 0, .16))), Math.sin(v * 11) * 1.3 + v * PI, null, 2.2, 14, 'none', true); else if (w < .64) { D.hero(D.L.x, 0, D.L.z, PI, SHOUT, 0, 24); if (D.once('wrong', true)) D.bubble(L('都别动！打劫！', 'Nobody move!'), D.L, 1.95); } else { const k = lin(w, .64, .7); D.hero(D.L.x, .3 * 4 * k * (1 - k), D.L.z, PI * (1 - k), k < 1 ? P.startle : SHOUT, 0, 24); }
    },
    boom: { blast: false, soft: true }, keys: (D) => [[0, [D.f.x, 1.2, D.f.z], 5, 3.4, 0], [D.T.bang - .5, [D.f.x, 1.2, D.f.z], 3.6, 2.7, .5], [D.T.bang + .05, [D.L.x, 1.6, D.L.z - .8], 6, 4, .25], [D.T.bang + .6 * (D.T.cut - D.T.bang), ...face(D), .3]],
  },

  kick: {
    say: L('这门怎么还咬人！', 'That door bites!'), at: .7, banner: .6,
    warm(D) {
      const S = D.S, at = [D.i0 - 1, D.i0, D.i0 + 1].filter((i) => i < S.door.n); S.door.without(at); S.door.board.visible = false; D.st.g = D.P.take(S.door.loose(1)); D.st.g.position.set(D.lx, 0, D.f.z); D.st.by = at.filter((i) => i !== D.i0).map((i) => { const g = D.P.take(S.door.loose(1)); g.position.set(S.door.leafX(i), 0, D.f.z); return [g, i < D.i0 ? 1 : -1]; }); // 左右两扇也单做：人转过来屁股一撞就倒
      D.st.crack = D.P.make('crack', D.st.g);
      D.st.to = D.spot([[1.6, 1.7], [-1.6, 1.7], [2.3, 1.3], [-2.3, 1.3], [1.5, .3], [-1.5, .3]], D.lx, 1.3, 2);
    },
    act(D, t, q, dt) {
      const { kick, turn, bang } = D.T, f = D.f, g = D.st.g, R = .52; D.van(0, dt, 1);
      if (t < kick) { const u = lin(t, kick - .55, kick); D.hero(lerp(D.lx + .2, D.lx, u), .25 * bump(t, kick - .22, kick), lerp(Math.max(f.z - 3.1, D.S.grid.van.rear + .85), f.z - R, u * u), 0, u > .55 ? KICK : null, 7, 30); if (u > .55) D.leg(lin(u, .55, 1)); return; }
      if (q < 0) {
        if (D.once('stuck', true)) { D.thud(.7); D.pop(L('咚！', 'THUD!'), { x: D.lx, y: 1.5, z: f.z }, .4, 'sm'); } const k = lin(t, turn, bang), tug = t < turn ? Math.sin((t - kick) * 19) : 0, n = D.full ? 5 : 3, a = PI * n * k ** 1.9; g.rotation.y = a + tug * .06;
        D.hero(D.lx - Math.sin(a) * R, t < turn ? Math.abs(tug) * .1 : .16 * Math.min(1, k * 4), f.z - Math.cos(a) * R - Math.max(0, tug) * .08, a, P.flail, 0, 26); this.stuck(D, g); for (const [g, s] of D.st.by) { const o = lin(a, s > 0 ? .55 : PI + .55, s > 0 ? 1.15 : PI + 1.15); g.rotation.x = (PI / 2) * s * o * o; g.position.y = .05 * o; if (D.once('by' + s, o >= 1)) { D.snd('clank', .6, { rate: 1 + s * .1 }); D.S.engine.shake(.2); } } if (t < turn) { P.flail.L[0] = 2.0 + tug * .5; P.flail.R[0] = 1.8 - tug * .5; } if (D.once('tug', t > kick + .2)) D.snd('rl_rattle', .7); if (D.once('go', t > turn)) D.snd('rl_whirl', .8);
        const m = Math.floor(a / PI + .02); if (m > (D.st.n ?? 0)) { D.st.n = m; D.snd('whoosh', .35, { rate: .8 + m * .12 }); } return;
      }
      if (D.st.shin !== undefined) D.S.player.ch.mesh.skeleton.bones[B.footR].position.y = D.st.shin;
      // 连人带门甩进来：人脸着地滑出去，门拍在一边；爬起来当什么都没发生
      const w = D.w, u = lin(w, 0, .3); g.position.set(lerp(D.lx, D.st.to.x, u), .05 + .7 * 4 * u * (1 - u), lerp(f.z, D.st.to.z, u)); g.rotation.set((PI / 2) * u, 0, u * .5); if (D.once('flat', u >= 1)) D.snd('clank', .7); if (D.once('fall', w > .36)) { D.boom({ extra: true }); for (const [b] of D.st.by) b.visible = false; }
      if (w < .5) { const k = easeOutCubic(lin(w, 0, .26)), y = .16 + .55 * 4 * lin(w, 0, .2) * (1 - lin(w, 0, .2)); D.hero(lerp(D.lx, D.L.x, k), y, lerp(f.z + R, D.L.z - .7, k), 0, P.dive, 0, 30); D.tip(1.45); if (D.once('skid', w > .18)) { D.snd('land', .9); D.snd('scrape', .5, { rate: 1.3 }); D.S.engine.shake(.35); } } else if (w < .64) { const k = easeInOut(lin(w, .5, .64)); D.hero(D.L.x, .16 * (1 - k), lerp(D.L.z - .7, D.L.z, k), 0, null, 0, 20); D.tip(1.45 * (1 - k)); } else { shout(D, D.L.x, D.L.z, Math.abs(Math.sin(q * 15)) * .06); D.leg(.32 + Math.sin(q * 30) * .16); }
    },
    /** 靴子整只穿到门里头，洞跟着靴子开；身子往后仰，是在往外拔 */
    stuck(D, g) {
      const r = D.S.player.ch.root, b = D.S.player.ch.mesh.skeleton.bones, foot = b[B.footR], c = D.st.crack, y0 = (D.st.shin ??= foot.position.y), at = () => { r.updateWorldMatrix(true, true); g.updateWorldMatrix(true, false); return g.worldToLocal(foot.getWorldPosition(C)); };
      foot.position.y = y0; r.rotation.x = -.26; D.leg(1); b[B.thighR].rotation.x += .04; /* 抬高些，踹在玻璃正中，不碰底下的门板 */ foot.position.y = y0 - clamp(.06 - at().z, 0, .32); at(); // 腿拉长一点，靴子才整只到门里头
      if (!c.visible) { c.visible = true; c.position.set(-.13, .79, 0); c.scale.setScalar(.86); }
      C.set(c.position.x - C.x, c.position.y - C.y, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.rotation.y); r.position.add(C); // 洞开在哪儿是定死的，人怎么晃，靴子都套在洞里
    },
    boom: { blast: false, soft: true }, keys: (D) => [[0, [D.lx - .3, 1.15, D.f.z], 4.4, 3, 0], [D.T.kick, [D.lx, 1.1, D.f.z], 3.4, 2.4, .1], [D.T.turn, [D.lx, 1.15, D.f.z], 5, 3.2, .4], [D.T.bang + .05, [D.L.x, .95, D.L.z - .5], 5.2, 3.3, .25], [D.T.bang + .6 * (D.T.cut - D.T.bang), ...face(D), .3]],
  },

  solo: {
    say: L('进门，要随手关门。', 'Manners. Close the door.'), at: .68,
    warm(D) { D.st.g = hinged(D); },
    act(D, t, q, dt) {
      const { drive, bang } = D.T, f = D.f, g = D.st.g, w = D.w, x = D.lx + .2, IN = 1.52; D.ram(t, drive, bang, dt); g.visible = q >= 0; if (q < 0) return;
      const op = easeInOut(lin(w, .3, .39)) - easeInOut(lin(w, .53, .6)); g.rotation.set(-(PI / 2 - .04) * lin(w, .8, .88) ** 2.2, -1.45 * op, Math.exp(-q * 3) * Math.sin(q * 19) * .07);
      if (w < .2) { if (q > .22) D.exit(lin(q,.22,Math.max(.23,(D.T.cut - bang) * .2)),x,f.z - .62,null); return; }
      if (w < .3) { D.hero(x, 0, f.z - .62, 0, w < .25 ? P.tidy : P.knob, 0, 24); if (w >= .25) D.hold(g, lin(w, .25, .28), 'L'); if (D.once('click', w > .28)) D.snd('chairclick', .8); return; } if (D.once('creak', true)) D.snd('rl_creak', .9);
      if (w < .53) { const u = easeInOut(lin(w, .36, .5)); D.hero(x, 0, lerp(f.z - .62, f.z + IN, u), 0, u > 0 && u < 1 ? null : P.knob, u > 0 && u < 1 ? 3 : 0, 18); if (!u) D.hold(g, 1, 'L'); return; }
      if (w < .63) { D.hero(x, 0, f.z + IN, PI, P.knob, 0, 22); D.hold(g, 1 - lin(w, .58, .62), 'L'); if (D.once('shut', w > .6)) D.snd('close', .8); return; }
      const u = lin(w, .63, .68), hop = bump(w, .88, .96); D.hero(lerp(x, D.L.x, u), hop * .3, lerp(f.z + IN, D.L.z, u), PI * (1 - u), w > .88 && w < .95 ? P.startle : SHOUT, 0, 26); if (D.once('plop', w > .87)) { D.snd('crash', .7); D.S.engine.shake(.4); D.S.fx.emit('dust', { x: D.lx, y: .2, z: f.z - 1 }, 12, { speed: 2.6, up: .8, size: .5 }); }
    },
    boom: { keep: true }, keys: (D) => { const n = D.T.cut - D.T.bang; return [[0, null], [D.T.bang + .16 * n, [D.lx, 1.2, D.f.z], 4.6, 3.1, .4], [D.T.bang + .62 * n, [(D.lx + D.L.x) / 2, 1.25, D.L.z - .5], 4.4, 3.1, .3]]; },
  },

  plant: {
    say: L('我是盆栽……打劫！', "I'm a plant... Hands up!"), at: .5,
    warm(D) { D.S.door.without([D.i0]); D.S.door.board.visible = false; D.st.g = hinged(D); D.st.p = D.P.make('walker'); D.st.h = D.P.make('tuft', D.S.player.ch.anchors.head); D.st.h.position.y = -.08; D.st.p.visible = true; D.st.to = D.spot([[-2.8, 1.4], [2.8, 1.4], [-2.3, 2.6], [2.3, 2.6], [-1.6, 1], [1.6, 1]], D.f.x, .8, .8); },
    act(D, t, q, dt) {
      const { bang, ram } = D.T, f = D.f, { g, p, h } = D.st; g.visible = q < ram; g.rotation.y = -WIDE * easeInOut(lin(t, 0, .3)) - .03 * Math.sin(t * 9); if (D.once('creak', t > .02)) D.snd('rl_creak', .8); D.ram(t, bang + ram - .8, bang + ram, dt); if (D.once('ram', q >= ram)) D.boom({ extra: true });
      if (q < 0) { // 挪三步，全场看过来，装死；再挪两步，憋不住了
        const a = lin(t, .22, .62), b = lin(t, .98, 1.3), k = a * .62 + b * .38, st = Math.abs(Math.sin(a * PI * 3)) * (a < 1) + Math.abs(Math.sin(b * PI * 2)) * (b > 0 && b < 1); p.position.set(lerp(D.lx, D.L.x, k), st * .16, lerp(f.z - 1.3, D.L.z, k)); p.rotation.set(0, Math.sin(k * 30) * .16, st ? Math.sin(t * 24) * .12 : 0); if (t > 1.3) { p.rotation.z = Math.sin(t * 60) * .05; p.position.y = .02; }
        const n = Math.floor(a * 3) + Math.floor(b * 2); if (n > (D.st.n ?? 0)) { D.st.n = n; D.snd('step', .7, { rate: 1.3 }); } if (D.once('look', t > .6)) { D.S.people.hear(); D.snd('rl_huh', .6); } return;
      }
      if (D.once('achoo', true)) D.snd('rl_poof', .9); const u = lin(q, 0, .5) ** .55, to = D.st.to; p.position.set(lerp(D.L.x, to.x, u), 1.5 * 4 * u * (1 - u), lerp(D.L.z, to.z, u)); p.rotation.set(0, u * 4, u < 1 ? u * 7.5 : PI / 2 - .1); if (u >= 1) p.position.y = .3; if (D.once('pot', u >= 1)) D.snd('vasebreak', .7);
      h.visible = true; h.rotation.y = q * 2; const j = lin(q, 0, .42); D.hero(D.L.x, .95 * 4 * j * (1 - j), D.L.z, 0, j < 1 ? P.up : SHOUT, 0, 26);
    },
    boom: { blast: false, soft: true, word: L('阿嚏！', 'ACHOO!') }, keys: (D) => [[0, [D.lx - .2, 1, D.f.z + .5], 4.4, 3, 0], [D.T.bang - .5, [D.L.x, .95, D.L.z], 3.2, 2.4, .3], [D.T.bang + .05, [D.L.x, 1.5, D.L.z - .4], 5, 3.6, .2]],
  },

  parcel: {
    say: L('您的快递，人到付！', 'Special delivery: me!'), at: .5,
    warm(D) { D.S.door.without([D.i0]); D.S.door.board.visible = false; D.st.g = hinged(D); const p = (D.st.p = D.P.make('parcel')); p.visible = true; const x = D.P.text('fragile', .6, .3, p); x.position.set(-.2, .84, .456); x.rotation.z = -.09; D.st.lid = D.P.make('lid', p); D.st.lid.visible = true; },
    act(D, t, q, dt) {
      const { bang, ram } = D.T, f = D.f, { g, p, lid } = D.st; g.visible = q < ram; g.rotation.y = -WIDE * easeInOut(lin(t, .1, .36)); if (D.once('ding', t > .01)) { D.snd('rl_bell', .9); D.S.people.hear(); } D.ram(t, bang + ram - .8, bang + ram, dt); if (D.once('ram', q >= ram)) D.boom({ extra: true });
      const k = lin(t, .3, 1.05), h = Math.abs(Math.sin(k * PI * 3)) * (k < 1); p.position.set(lerp(D.lx, D.L.x, k), h * .3, lerp(f.z - 1.4, D.L.z, k)); const sq = k >= 1 && q < 0 ? Math.sin(t * 55) * .03 : 0; p.scale.set(1 + sq, 1 - sq + (h ? .06 * h : 0), 1); p.rotation.z = q < 0 ? sq * 1.4 : 0; const n = Math.floor(k * 3); if (n > (D.st.n ?? 0)) { D.st.n = n; D.snd('land', .5, { rate: 1.3 }); }
      if (q < 0) { lid.position.set(0, 1.15 + Math.max(0, sq) * 1.6, 0); return; } // 盒盖一飞，人像弹簧小丑一样蹦出来
      const u = lin(q, .1, .8); if (D.once('spring', true)) { D.snd('rl_boing', 1); D.snd('partycannon', .7); D.S.fx.emit('confetti', { x: D.L.x, y: 1.3, z: D.L.z }, 34, { speed: 3.4, up: 5 }); } const y = .34 + Math.exp(-q * 3.2) * Math.cos(q * 13) * .62; const rise = Math.max(.05, y) * lin(q, 0, .08); D.hero(D.L.x, rise, D.L.z, 0, q < .3 ? P.up : SHOUT, 0, 30); D.tuck();
      const top = D.S.player.ch.anchors.head.getWorldPosition(_v).y + .2, y0 = Math.max(1.15, top); if (q < .1) D.st.top = y0; lid.position.set(u * 1.9, q < .1 ? y0 : D.st.top + 4 * 1.1 * u * (1 - u) + (.1 - D.st.top) * u, -u * 2.2); lid.rotation.set(-u * 8, u * 3, 0); // 盒盖先顶在头上，到了顶再翻出去
    },
    boom: { blast: false, soft: true, word: L('签收！', 'SIGN HERE!') }, keys: (D) => [[0, [D.lx - .2, 1, D.f.z + .4], 4.6, 3.1, 0], [D.T.bang - .55, [D.L.x, .95, D.L.z], 3.3, 2.5, .3], [D.T.bang + .03, [D.L.x, 1.55, D.L.z], 4.4, 3.5, .14]],
  },
};
/** 上面有几处动作直接改姿势表里的数，开演前拨回去 */
export const resetPoses = () => { P.knock.R[0] = 1.6; P.flail.L[0] = 2.2; P.flail.R[0] = 1.7; P.doze.headX = .55; };
