// 大活到手那晚回街：真货从车顶飞上去、装到纸箱猫身上（4 秒）→ 大厦灭一个字、街上亮一扇窗（1.8 秒）→ 一个银行员工抱着纸箱来投奔，递上图纸和猫尾巴钥匙（2.8 秒）。
// 默认导出 install(home) → 一段演出，由 arrive.js 的 playlist 排在老物件归位后面。六件共用这一份，每件不一样的那一下写在 BEAT 里。
import * as THREE from 'three';
import { clamp, easeInOut, easeOutBack, lerp } from '../../core/util.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { cast } from '../../data/cast.js';
import { FIXED, SHOTS, TOWER } from '../../data/town.js';
import { STREET } from '../../data/tune/street.js';
import { PAPER_AT, PART_FORM, catPart } from '../../art/goldcat.js';
import { Kit, cyl, lathe, torus, tube } from '../../art/kit.js';
import { toyMat } from '../../art/materials.js';
import { ACTS } from '../people/acts.js';
import { planOf } from '../town.js';
import { TOP } from '../plinth.js';
import { advance } from './unveil.js';

const PI = Math.PI, [CX, CZ] = FIXED.cat.at, V = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3();
/** 四个镜头：车顶、贴近猫、远处大厦、来人走到跟前。车和猫一起装进来会被牌坊挡住，所以真货往上飞出画面，切过来从头顶落下 */
const ROOF = { ...SHOTS.van, look: [-4.4, 2.1, 7.1], w: 6.6, h: 4.8, tall: { fov: 42, w: 4.8, h: 5 } }, CLOSE = { ...SHOTS.plinth, yaw: .3, look: [2.5, 2.7, .5], w: 6.4, h: 5.2, tall: { fov: 46, w: 4.3, h: 5.4 } }, MEET = { yaw: -.02, pitch: .2, fov: 42, look: [2.75, 1.55, 4.2], w: 6.4, h: 4.6, tall: { fov: 50, w: 4.1, h: 5 } };
/** 大厦：横屏看整排字；竖屏装不下（退远了会被屋顶和雾挡住），只对着正要灭的那个字和旁边两个 */
const sky = (i) => { const [x, z, a] = TOWER.at, u = Math.min(5, Math.max(-5, (i - 2.5) * 2.7)); return { ...SHOTS.tower, tall: { w: 8.8, h: 9, look: [x + Math.cos(a) * u, TOWER.y, z - Math.sin(a) * u] } }; };
/** 来的人从哪儿走到哪儿，主角站哪儿接；装猫的时候主角和小豆先在镜头后面看着 */
const FROM = [8.6, 6.1], TO = [3.35, 4.75], ME = [1.7, 4.95], WATCH = [[1.7, 6.3], [3.6, 6.2]];

/**
 * 装上那一下谁来搭手、猫怎么反应。who 站在石阶上的伙计（还没入伙就换一个在街上的），at 站哪、朝哪，act 做什么；cat(P, k, r) 每帧摆猫：k 0→1，r 是装好以后身子该歪多少；crowd 街坊跟着做什么
 */
const BEAT = {
  coin: { who: 'bear', at: [1.3, 1.15, 2.2], act: 'shove', crowd: 'clap', cat: (P, k, r) => { P.box.body.rotation.x = r.x + (k < .35 ? lerp(-.03, .19, easeInOut(k / .35)) : .19 * (1 - easeInOut(clamp((k - .5) / .4, 0, 1)))); } }, // 金币沉，箱子往前栽，棕熊顶回去
  bell: { who: 'bean', at: [1.25, 1.1, 2.1], act: 'tiptoe', crowd: 'listen', cat: (P, k) => { if (k < .05) P.bump(1.5); } }, // 全街停下来听一声
  eye: { who: 'hacker', at: [3.9, 1.2, -2.2], act: 'point', crowd: 'peek', cat: (P, k) => { P.box.blink(k > .3 && k < .36 || k > .5 && k < .56); } },
  plaque: { who: 'driver', at: [1.3, 1.3, 1.9], act: 'hammer', crowd: 'look', cat: (P, k) => { P.box.body.rotation.x = Math.sin(k * PI * 6) * .02 * (1 - k); } },
  whisker: { who: 'raccoon', at: [4.05, .9, -2], act: 'measure', crowd: 'laugh', cat: (P, k) => { P.box.head.rotation.z = Math.sin(k * PI * 7) * .07 * (1 - k); } },
  paw: { who: 'bear', at: [3.95, 1, -2.1], act: 'heave', crowd: 'wave', cat: (P, k) => { P.paw((k * 2) % 1); } }, // 全街跟着招手
};
/** 来投奔的人开口第一句 */
const HELLO = {
  teller: ['柜台太冷，来碗面。', 'Cold counter back there. Any noodles?'], guard: ['行，不追你了。', "Fine. I'm done chasing you."], sales: ['哪颗是假的我都知道。', 'I know which ones were glass.'],
  clerk: ['数了十年，没一张是我的。', 'Ten years of counting. None of it mine.'], guide: ['这边请。我也请。', 'This way, please. Me too.'], smith: ['金子我会秤，人不用。', 'I weigh gold. Never people.'],
};
/** 他以后在哪家干活：灭掉的那个字换来的灯，亮在这家 */
const DESK = { teller: 'noodle', guard: 'noodle', sales: 'gallery', clerk: 'grocer', guide: 'tea', smith: 'tea' };

/** 递过来的两样（初稿）：下一家的图纸卷、猫尾巴钥匙（和猫头门上的钥匙孔是一对）。原点在图纸中间，长 0.62 米，横着放 */
export const tokenGeo = () => {
  const k = new Kit({ ao: .2 }); k.add(cyl(.055, .055, .62, 14, .01), '#3f78b8', 'matte', { rz: PI / 2 }); for (const s of [1, -1]) k.add(cyl(.046, .046, .012, 14, 0), '#f3ead6', 'matte', { rz: PI / 2, x: s * .311 }); k.add(torus(.058, .012, 5, 16), '#d92a1a', 'cloth', { ry: PI / 2 });
  k.add(tube([[-.02, -.06, .1], [.06, -.05, .12], [.13, -.02, .12], [.17, .05, .11], [.13, .1, .1], [.08, .07, .1]], .02, 18, 7), '#ffb82e', 'gold', { ao: 0 }); k.add(lathe([[0, -.02], [.045, -.012], [.045, .012], [0, .02]], 12, 0), '#ffd06a', 'gold', { x: -.05, y: -.062, z: .1, rx: PI / 2, ao: 0 }); return k.geometry(); // 尾巴弯成把手，尾根是钥匙头
};

export default function install(home, { pri = 60 } = {}) {
  const id = home?.part?.id || home?.part; if (!BIGJOBS[id]) return null; const item = { k: 'part', id }, who = BIGJOBS[id].staff, B = BEAT[id]; let S = {};
  const seat = (x) => cast(x.live).find((e) => e.id === who) || null, lamp = (x) => { const s = x.live.street.shops; return s[DESK[who]] ? DESK[who] : Object.keys(s).find((k) => s[k]) || null; };
  /** 装到猫身上：存档推一条，猫换成装好的样子 */
  const fit = (x) => { advance(x.live, item, x.save()); const p = planOf(x.live), P = x.town.plinth; if (P.kind !== p.cat.kind || String(P.n) !== String(p.cat.parts)) P.setCat(p.cat.kind, p.cat.parts); P.fake?.(p.cat.fake); if (x.town.plan) x.town.plan.cat = p.cat; return p; };
  const drop = () => { for (const k of ['box', 'gift']) if (S[k]) { S[k].removeFromParent(); } S.part?.dispose(); S.gift?.geometry.dispose(); };
  return {
    id: 'part', pri, secs: 8.8, items: [item],
    async run(x) {
      const P = x.town.plinth, R = PART_FORM[id].roof, A = PAPER_AT[id], part = (S.part = catPart(id)), box = (S.box = new THREE.Group()); box.name = 'part'; part.root.rotation.set(R.rx || 0, R.ry || 0, R.rz || 0, 'YXZ'); part.root.position.y = R.y; box.add(part.root); part.root.traverse((o) => { o.castShadow = true; });
      // —— 车顶 → 猫身上
      const v = x.van, helper = [B.who, 'bear', 'raccoon', 'rabbit', 'bean'].map((k) => x.folk.find(k)).find(Boolean), bean = x.folk.find('bean'), me = x.folk.find('player'); if (v?.roofLoad) v.roofLoad(box); if (!box.parent) { box.position.set(FIXED.van.at[0], 2.4, FIXED.van.at[1]); x.scene.add(box); } x.cam?.to(ROOF, .45);
      if (helper) { x.folk.place(helper, ...B.at); helper.act('look', null); helper.look({ x: FIXED.van.at[0], z: FIXED.van.at[1] }); } if (bean && bean !== helper) { x.folk.place(bean, ...WATCH[1], PI); bean.act('look', null); } if (me) { x.folk.place(me, ...WATCH[0], PI); me.act('look', null); } S.helper = helper?.id; x.folk.near([helper?.id, 'player', 'bean'].filter(Boolean));
      await x.at(.55); part.root.updateWorldMatrix(true, false); const m0 = part.root.matrixWorld.clone(), p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3(); m0.decompose(p0, q0, s0); x.scene.add(box); v?.roofLoad?.(null); if (!box.parent) x.scene.add(box); box.position.set(0, 0, 0); box.rotation.set(0, 0, 0); box.scale.setScalar(1);
      const cat = P.box?.root, p1 = new THREE.Vector3(A.x, A.y, A.z), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(A.rx || 0, A.ry || 0, A.rz || 0)); if (cat) { cat.updateWorldMatrix(true, false); cat.localToWorld(p1); q1.premultiply(cat.getWorldQuaternion(Q)); } else p1.add(V.set(CX, TOP, CZ + .1));
      x.audio?.play('whoosh'); x.audio?.play('partfly'); x.wait(.42).then(() => x.cam?.to(CLOSE, .01), () => {}); if (v) x.tween(.4, (k) => { v.hop = Math.sin(k * PI) * .1; }, null).catch(() => {}); x.fx?.emit('star', { x: p0.x, y: p0.y, z: p0.z }, 8, { speed: 2, up: 2 });
      await x.tween(1.1, (k) => { const e = easeInOut(k); part.root.position.lerpVectors(p0, p1, e); part.root.position.y += Math.sin(k * PI) * 3.6; part.root.quaternion.slerpQuaternions(q0, q1, e).multiply(Q.setFromAxisAngle(S1.set(0, 1, 0), (1 - (1 - k) ** 2) * PI * 4)); part.root.scale.setScalar(lerp(s0.x || 1, A.s ?? 1, e)); }, null);
      const p = fit(x); box.visible = false; const base = { x: P.box?.body.rotation.x || 0 }; x.audio?.play('catfit'); x.audio?.play('catbell', { vol: .5, delay: .12 }); x.fx?.emit('dust', { x: p1.x, y: TOP + .1, z: p1.z + .4 }, 12, { speed: 2.2, up: .8, size: .55 }); x.fx?.emit('star', { x: p1.x, y: p1.y, z: p1.z + .5 }, 16, { speed: 3, up: 2.6 });
      const T = x.t; if (cat) x.tween(.4, (k) => { const q = Math.sin(k * PI * 1.5) * .1 * (1 - k); cat.scale.set(1 + q, 1 - q, 1 + q); }).catch(() => {}); if (P.box && P.kind === 'box') x.tween(2, (k) => B.cat(P, k, base), null).catch(() => {});
      await x.at(T + .45); helper?.rest(); helper?.look(null); helper?.act(B.act, 1.5); if (helper) x.folk.wield(helper.id, ACTS[B.act].hold); if (id === 'coin') x.audio?.play('catcreak'); await x.at(T + 1.25); bean?.act('clap', 1.6); me?.act('cheer', 1.2); x.folk.crowd(B.crowd, { where: [CX, CZ], radius: 12, secs: 1.6, but: [helper?.id, 'bean', 'player', who] }); x.audio?.play(B.crowd === 'clap' ? 'clap' : 'popup', { vol: .7 }); await x.at(T + 2.05);
      // —— 大厦灭一个字，街上亮一扇窗
      const W = x.town.tower, shop = (S.shop = lamp(x)); x.cam?.to(sky((W?.left ?? 6) - 1), .01); await x.wait(.25); if (x.town.plan) x.town.plan.tower = p.tower; W?.set(p.tower); x.audio?.play('neonfizz'); /* 大厦自己会闪 1.2 秒才灭 */ if (shop) x.light?.setLit(shop, .08); const guest = (S.guest = x.folk.enter(who, { e: seat(x), look: who })); if (guest) { x.folk.place(guest, ...FROM, -PI / 2); x.folk.near([who, 'player', 'bean']); x.folk.warm(who, 'carton'); } // 换人、拼模型那十几毫秒藏在长镜头里
      await x.wait(1.15); x.audio?.play('neondie'); await x.wait(.4);
      // —— 有人来投奔
      S.hid = x.folk.people.filter((p) => p.loop && p.z > 5.4).map((p) => { x.folk.duck(p.id, 3.6); return p.id; }); // 路人别从镜头跟前晃过去
      x.cam?.to(MEET, .01); if (me) { x.folk.place(me, ...ME, PI / 2); me.face(...FROM); } if (bean && bean !== helper) x.folk.place(bean, .7, 4.2, 1.6); if (shop) { x.light?.setLit(shop, 1.15); x.audio?.play('windowpop'); x.tween(.4, (k) => x.light?.setLit(shop, lerp(1.35, 1, k))).catch(() => {}); } helper?.rest(); helper?.face(...FROM);
      if (guest) {
        x.folk.wield(who, 'carton'); const walk = guest.walk(TO, { speed: 2.9, act: 'hold', yaw: Math.atan2(ME[0] - TO[0], ME[1] - TO[1]) }); await x.wait(.75); x.talk?.say?.(who, ...HELLO[who], 1.9); await x.on(walk, 1.35); x.folk.wield(who); guest.act('give', .9); me?.act('catch', .7);
        const g = (S.gift = new THREE.Mesh(tokenGeo(), toyMat)); g.castShadow = true; x.scene.add(g); x.audio?.play('popup', { vol: .7 }); x.audio?.play('catpurr', { vol: .5, delay: .25 }); await x.tween(.5, (k) => { g.position.set(lerp(TO[0] - .4, ME[0] + .35, k), 1.05 + Math.sin(k * PI) * .55, lerp(TO[1], ME[1], k)); g.rotation.set(k * .4, .5 - k * .4, k * PI * 2); g.scale.setScalar(easeOutBack(clamp(k * 2.5, .05, 1)) * 1.25); }, null); x.fx?.emit('star', { x: ME[0] + .35, y: 1.2, z: ME[1] }, 9, { speed: 2, up: 2 }); me?.act('proud', 1.2); guest.act('bow', .8);
      }
      await x.at(Math.min(8.8, x.t + .5));
    },
    settle(x) {
      drop(); x.van?.roofLoad?.(null); if (x.van) x.van.hop = 0; const p = fit(x), P = x.town.plinth, shop = S.shop; if (P.box) { P.box.root.scale.setScalar(1); if (P.kind === 'box') { P.box.head.rotation.z = 0; P.paw?.(null); P.box.pose?.(0); P.set(p.cat.parts); } } if (x.town.plan) x.town.plan.tower = p.tower; x.town.tower?.set(p.tower, x.skipped);
      if (shop) x.light?.setLit(shop, null); const e = seat(x), q = x.folk.find(who) || (e && x.folk.enter(who, { e, look: who })); if (q && e) q.assign(e); else if (q) x.folk.leave(who); x.folk.settle([who, S.helper, 'bean', 'player', ...(S.hid || [])].filter(Boolean), !x.skipped); x.folk.near(null); S = {};
    },
    calm(x) { x.audio?.play('catfit'); x.talk?.say?.(who, ...HELLO[who], STREET.talkSec); },
  };
}
