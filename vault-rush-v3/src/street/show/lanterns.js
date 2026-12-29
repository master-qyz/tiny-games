// 灯会那晚（十盏都亮了以后回街，放一次，26 秒，点一下跳过）：十只灯从各家屋顶升起来，绕金猫转一圈停住；猫招一下，灯一起变亮；
// 孙阿婆把街坊缝的金色帽兜递过来；最后一屏字，按一下回到街上。跳过前面（点一下、按住全跳都算）也会停在最后那屏字上。
// 默认导出 lanterns(S) → 两段演出：一段放的，一段等玩家按的。全看完才记“放过了”，中途关了网页下次回街重放。S 老街场景
import * as THREE from 'three';
import { h, clamp, easeInOut, easeOutCubic, lerp } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { OUTRO } from '../../data/finale.js';
import { LAMPS, LAMP_TEN } from '../../data/lamps.js';
import { FIXED } from '../../data/town.js';
import { Kit, cyl, sphere, torus } from '../../art/kit.js';
import { toyMat, toySkin } from '../../art/materials.js';
import { LAMPART } from '../lampart.js';
import { festDue } from '../lampbook.js';
import { festGeo, hangAt } from '../lampgeo.js';
import { regown } from '../ui/hood.js';
import '../ui/lamps.css';

const PI = Math.PI, [CX, CZ] = FIXED.cat.at, N = LAMP_TEN.length;
/** 时间表（秒）：从第几秒起、隔几秒升一只、一只升多久；几秒停稳、招手、变亮、递帽兜、回到猫跟前 */
const T = { rise: 1.4, gap: .42, up: 3.4, still: 12.6, paw: 12.9, bright: 13.8, gift: 16, back: 22.6, end: 26 };
/** 停住以后：离猫多远、多高、放多大 */
const RING = { r: 4.35, y: 6.35, s: 1.75 }, YAW = .72;
/** 灯芯多亮：升起来的时候、猫招过手以后。再亮就糊成一片，看不出是什么灯 */
const DIM = .62, LIT = 1.12;
/** 三个镜头：整条街的屋顶、斜着仰看猫和一圈灯、阿婆递帽兜 */
const WIDE = { yaw: .5, pitch: .2, fov: 30, look: [3.5, 4.6, -1], w: 32, h: 15, tall: { fov: 40, w: 17, h: 19 } }, FEST = { yaw: YAW, pitch: .09, fov: 32, look: [CX, 4.7, CZ], w: 13.6, h: 11.4, tall: { fov: 46, w: 12.8, h: 14 } }, GIFT = { yaw: .62, pitch: .13, fov: 32, look: [4.85, 1.2, 5.1], w: 4.8, h: 3.3, tall: { fov: 42, w: 3.3, h: 4 } };
const ME = [4.25, 5.15], SUN = [5.45, 5.05], FROM = [8.6, 4.2];

/** 金色帽兜（初稿）：递过来那一顶，原点在正中，宽半米。戴到头上的样子在 art/characterGear.js */
export const hoodGeo = () => {
  const k = new Kit({ ao: .2 }); k.add(sphere(.24, 16, 10), '#f6b41c', 'fabric', { sy: .92 }); k.add(torus(.17, .035, 6, 18), '#a8620e', 'fabric', { z: .15, y: -.02 }); k.add(sphere(.165, 12, 8), '#5a2f10', 'matte', { z: .1, y: -.02, sz: .7 });
  for (const s of [1, -1]) k.add(cyl(.09, .015, .19, 4, .01), '#f6b41c', 'fabric', { x: s * .13, y: .25, rz: -s * .3 }); k.add(torus(.243, .02, 5, 20, PI), '#d8301c', 'fabric', { ry: PI / 2, sy: .94 }); return k.geometry();
};
/** 阿婆递过来时说的 */
const STITCH = ['全街一人缝了一针。', 'Everyone on the street put in a stitch.'];
let skin = null;

/** 十只灯：一张带骨头的网格，加一份跟着走的光晕（装成街上的一块，交给 light 管） */
class Ring {
  constructor(x) {
    this.x = x; this.root = new THREE.Group(); this.root.name = 'fest'; this.geo = festGeo(); this.bones = LAMP_TEN.map(() => new THREE.Bone()); this.from = LAMP_TEN.map(hangAt);
    if (!skin) { skin = toySkin.clone(); skin.userData.shared = true; } skin.glow.value = DIM; const m = (this.mesh = new THREE.SkinnedMesh(this.geo, skin)); m.add(...this.bones); m.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; this.root.add(m); x.scene.add(this.root);
    this.at = LAMP_TEN.map(() => new THREE.Vector3()); this.k = DIM;
    const F = (this.chunk = { id: 'fest', kind: 'plaza', lv: 1, always: 1, group: this.root, world: (a, b, c) => new THREE.Vector3(a, b, c), mats: { lamp() {} }, glow: LAMP_TEN.map((id, i) => ({ x: this.from[i].x, y: this.from[i].y, z: this.from[i].z, color: LAMPART[id].hue, r: 1.6, k: .9 })) }); this.pose(0); x.light?.setChunks?.([F, ...x.light.chunks]);
  }
  /** 第 t 秒每只在哪。只看时间，不攒状态：跳到哪一秒都对 */
  pose(t) {
    const spin = -2 * PI * easeOutCubic(clamp((t - T.rise) / (T.still - T.rise), 0, 1)), H = this.x.light?.halo, a = this.chunk?.halo?.[0];
    LAMP_TEN.forEach((id, i) => {
      const f = this.from[i], u = easeInOut(clamp((t - T.rise - i * T.gap) / T.up, 0, 1)), th = YAW + PI + (i + .5) / N * 2 * PI + spin, bob = Math.sin(t * 1.5 + i * 1.9) * .09 * u, s = lerp(1, RING.s, u), p = this.at[i], b = this.bones[i];
      p.set(lerp(f.x, CX + Math.sin(th) * RING.r, u), lerp(f.y, RING.y + (i & 1 ? .55 : 0), u) + Math.sin(u * PI) * 2.2 + bob, lerp(f.z, CZ + Math.cos(th) * RING.r, u)); b.position.copy(p); b.rotation.set(0, lerp(f.ry, YAW, u) + Math.sin(t * .9 + i) * .1 * u, Math.sin(t * 1.3 + i * 2.3) * .06 * u); b.scale.setScalar(s);
      if (H && a !== undefined && a + i < H.n) { H.a.iPos.setXYZW(a + i, p.x, p.y, p.z, 1 + s * .42); H.a.iLit.setX(a + i, this.k * .42); }
    }); if (H) H.a.iPos.needsUpdate = H.a.iLit.needsUpdate = true; skin.glow.value = this.k;
  }
  dispose() { this.root.removeFromParent(); this.mesh.skeleton.dispose(); this.geo.dispose(); }
}

/** 一圈灯停稳、变亮、不动了的样子 */
const calm = (R) => { R.k = LIT; R.pose(T.end); };

export default function lanterns(S) {
  const D = () => S.state.d, first = festDue(D()); let R = null, hood = null, end = null, off = null; const real = (x) => Object.keys(x.save?.().lamps || {});
  /** 街上挂着的先摘下来，换成会动的那十只 */
  const open = (x) => { if (R) return; x.town.corner({ lamps: true, lit: real(x).filter((id) => LAMPS[id].extra) }); R = new Ring(x); x.light?.dim?.(.22); };
  /** 帽兜戴上：先换样子，看完最后一屏再记进存档 */
  const crown = (x) => regown(x.folk, first ? { ...x.save(), look: { ...x.save().look, hood: 'gold' } } : x.save());
  const drop = () => { hood?.removeFromParent(); hood?.geometry.dispose(); hood = null; };
  const show = {
    id: 'lanterns', pri: 90, secs: T.end,
    async run(x) {
      focus.lock(true, (all) => (all ? S.runner?.hold() : S.runner?.skip())); const { folk, audio, fx } = x, P = x.town.plinth, spark = (p, n, o) => fx?.emit('star', p, n, o); open(x); x.cam?.to(WIDE, 1.1); audio?.music?.('hub', .8); x.ui?.caption?.(L('十盏灯都亮了', 'All ten lamps are lit'));
      for (let i = 0; i < N; i++) { await x.at(T.rise + i * T.gap); audio?.play('lampon', { rate: .86 + i * .055 }); spark(R.at[i], 7, { speed: 1.3, up: 1 }); if (i === 2) x.ui?.caption?.(null); if (i === 5) x.cam?.to(FEST, 3.4); if (i === 7) folk.crowd('lookup', { secs: 7 }); }
      await x.at(T.still - 2); for (const id of ['player', 'bean', 'sun']) folk.find(id)?.look({ x: CX, z: CZ });
      await x.at(T.paw); x.tween(1.5, (k) => P?.paw(k), null).then(() => P?.paw(null), () => {}); await x.at(T.bright); audio?.play('catbell'); audio?.play('lightson'); x.tween(.7, (k) => { R.k = lerp(DIM, LIT, k) + Math.sin(k * PI) * .5; }).catch(() => {});
      for (const p of R.at) spark(p, 8, { speed: 2.4, up: 1.6 }); fx?.emit('confetti', { x: CX, y: 7, z: CZ }, 60, { speed: 5, up: 2.5, spread: 3 }); await x.wait(.25); folk.crowd('cheer', { secs: 2.2 }); audio?.play('crowd');
      // —— 孙阿婆递帽兜
      await x.at(T.gift - .5); const sun = folk.find('sun') || folk.enter?.('sun', { at: FROM }), me = folk.find('player'); folk.near(['player', 'sun', 'bean']); if (!sun || !me) { crown(x); await x.at(T.end); return; }
      hood = new THREE.Mesh(hoodGeo(), toyMat); hood.castShadow = true; await x.at(T.gift); x.cam?.to(GIFT, .01); folk.place(me, ...ME, PI / 2); me.act('idle', null); folk.place(sun, ...FROM, -PI / 2); folk.wield('sun', null); sun.carry(hood, { act: 'hold' });
      await x.on(sun.walk(SUN, { speed: 2, act: 'hold', yaw: -PI / 2 }), 2); me.look({ x: SUN[0], z: SUN[1] }); await x.on(x.talk?.say('sun', ...STITCH, 1.9), 1.9); sun.carry(null); sun.act('give', 1); x.scene.add(hood);
      const a = new THREE.Vector3(SUN[0] - .4, 1, SUN[1] + .1), top = (me.spec?.scale || 1) * 1.35; audio?.play('whoosh', { vol: .5 }); await x.tween(.55, (k) => { hood.position.set(lerp(a.x, ME[0], k), lerp(a.y, top, k) + Math.sin(k * PI) * .5, lerp(a.z, ME[1], k)); hood.rotation.y = k * PI * 2 + PI / 2; }, null);
      drop(); crown(x); audio?.play('equip'); audio?.play('achieve', { vol: .8 }); spark({ x: ME[0], y: top, z: ME[1] }, 22, { speed: 2.4, up: 2.4 }); me.act('proud', 1.8); sun.act('clap', 1.8); x.ui?.caption?.(L('得到金色帽兜，车库里随时能换', 'You got the Golden Hood. Swap it any time in the garage')); await x.at(T.back); x.ui?.caption?.(null); x.cam?.to(FEST, 2.4); me.act('cheer', 1.6); await x.at(T.end);
    },
    frame(dt, x) { R?.pose(x.t); },
    // 收到“一圈灯停在天上”：后面那屏字就垫着它，灯由下一段收
    settle(x) { x.ui?.caption?.(null); drop(); x.town.plinth?.paw(null); if (R) { calm(R); x.cam?.to(FEST, x.skipped ? .01 : .8); } crown(x); x.folk.settle(['player', 'sun', 'bean'], !x.skipped); },
    /** 减少动态效果：不飞了，灯直接停在天上 */
    calm(x) { open(x); calm(R); x.cam?.to(FEST, 0); },
  };
  /** 最后那屏字：等玩家按。按钮、确定键、点哪儿都行 */
  const outro = {
    id: 'outro', pri: 91, secs: 60, live: true, stay: true,
    async run(x) {
      let ok = false; const go = () => { if (x.t < .7 || ok) return; ok = true; x.audio?.play('click'); }, btn = h('button.btn.gold', { type: 'button', 'data-focus': 'outro' }, L('回到街上', 'Back to the Street')), text = L(...OUTRO), lines = text.split(/(?<=[\u3002.])\s*/).filter(Boolean);
      end = h('div.lp-end', { role: 'dialog', 'aria-label': text, onclick: go }, h('p', lines.map((s) => h('span', s))), btn); S.el?.append(end); S._unlock?.(); off = focus.scope(end, { start: btn, back: go }); btn.focus({ preventScroll: true }); x.audio?.play('popup', { vol: .5 }); this.go = go; while (!ok) await x.wait(.1);
    },
    input(down) { if (!down) this.go?.(); },
    frame(dt, x) { R?.pose(T.end + x.t); },
    settle(x) {
      off?.(); off = null; end?.remove(); end = null; const d = D(); if (festDue(d) && (!S.mine || S.mine === d)) { d.seen['lamp:all'] = 1; d.look.hood = 'gold'; S.state.touch(); } if (x.live) { x.live.look = { ...d.look }; x.live.lamps = { ...d.lamps }; }
      x.town.corner({ lamps: true, lit: real(x) }); if (R) { const F = R.chunk; R.dispose(); R = null; if (x.light?.chunks?.includes(F)) x.light.setChunks(x.light.chunks.filter((c) => c !== F)); } x.light?.dim?.(0); regown(x.folk, d); x.town.plinth?.paw(null);
    },
  };
  return [show, outro];
}
