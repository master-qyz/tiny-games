// 鲲：最后一竿。你站在自家灯塔上，钓的是脚下的鱼。不是要把它拉上来，是要把它叫醒。
// 六段：拨弦 → 起身 → 睁眼 → 认人 → 拉绳 → 放。八片海的手法各来一遍，八样东西（弦 梢 钩 结 灯 音 曲 饵）一样一样起作用。
// 岛就是它的背：人钉在灯塔上不动，动的是海。d.rise 是起身的程度（海面往下退），d.fin 是松手之后的秒数，收尾全按 FIN 走。
import type { FightModule } from '../fight/api';
import { REGIONS } from '../../data/regions';
import type { StatMods } from '../fight/api';
import { clamp, wrapPi } from '../../core/math';
import { type Deal, type Giant, type GiantDef, type PhaseDef } from './kit';
import { deal, fightOf, reward, shift, step, sway, to, type Names } from './kit-b';

const HOME = REGIONS.beiming.islands.find((i) => i.id === 'home_n')!, A = HOME.seed * 2.399;
/** 灯塔脚下（与 render/land 的 landmarkSpot 同一公式）、岛心、灯塔朝外的方向 */
export const KUN = { x: HOME.x + Math.cos(A) * HOME.r * 0.62, z: HOME.z + Math.sin(A) * HOME.r * 0.62, ix: HOME.x, iz: HOME.z, dx: Math.cos(A), dz: Math.sin(A), yaw: Math.atan2(-Math.cos(A), -Math.sin(A)), len: 4200 };
/** 人站的地方：灯塔外廊，偏右前，好让镜头从灯室旁边望出去 */
export const STAND = [KUN.x + KUN.dx * 1.2 + Math.cos(KUN.yaw) * 2.3, 26.1, KUN.z + KUN.dz * 1.2 - Math.sin(KUN.yaw) * 2.3] as const;
/** 收尾拍点（松手那一刻为 0，秒）。界面字幕、配乐、换海都对着它 */
export const FIN = { release: 0, leap: 22, rush: 33, breach: 39, apex: 49, wings: 53, sky: 64, end: 78 };
export const ITEMS = ['弦', '梢', '钩', '结', '灯', '音', '曲', '饵'] as const;
const GIFT: StatMods[] = [{ lineHp: { mul: 1.2 } }, { elastic: { mul: 1.4 } }, { hook: { mul: 2 } }, { strength: { mul: 1.12 } }, { window: { mul: 1.12 } }, { posture: { mul: 1.3 } }, { redCost: { mul: 0.6 } }, { power: { mul: 1.15 } }];
const LINE = ['弦响了。弦韧长了一截', '竿梢弯到底，又弹了回来', '没有倒刺的钩，挂得最牢', '活扣越拉越紧，也越好解', '灯亮着。它看得见你了', '第四声，对上了', '曲子倒过来，还是那支曲子', '吃饭了'];
const N: Names = {
  cut: ['侧了侧身', '竿往反方向压住，等它转回来。'], dash: ['抽了一下', '它走就放线，劲一尽就顿。'], dive: ['往下沉', '抬竿收紧，别让它又睡回去。'], bolt: ['梦里跑了一段', '稳稳地放，等它歇那一下。'], wallcling: ['岩皮底下', '绷紧弦，连顿几下，敲敲它。'], deadweight: ['真沉', '上下抽提，慢慢把它撬动。'], serpentine: ['翻个身', '顺着它的身子，一段段扫过去。'],
  gulp: ['潮汐', '它吸气，海就退；你放。它呼气，海就涨；你收。'], burnline: ['地热', '热沿着线上来了。压低竿，等红光退下去再顿。'], tow: ['岛在走', '打舵，让灯塔一直朝着它去的方向。'], wavewall: ['推海', '整片海让开了。正面对着那道浪。'], listen: ['它在听', '别动。'], shock: ['星火', '身上的光亮起来了，先松手。'],
  mirage: ['许多个月亮', '会眨的那只才是它。'], blink: ['闭眼', '听弦音从哪边来。'], falsecue: ['说梦话', '别信字，看它往哪边使劲。'], counterlure: ['它也垂了一根线', '什么都别碰。'], song: ['应声', '调到同一个音，稳住。'], pulse: ['心跳', '跟着心跳顿竿。'], chord: ['三声', '一个个对上去。'], glide: ['哈欠', '跟着它慢慢收、慢慢放。'],
  roll: ['倒着哼', '反着它的旋向画圈。'], twist: ['倒着哼', '盯住旋向，它一变你就变。'], frostline: ['旧霜', '快速画圈，把冰碴子抖掉。'], charge: ['来了', '拼命收线，别让弦软下去。'], ram: ['顶了一下', '猛收线，最后一刻把竿甩开。'], rebound: ['回头', '先放后收。'], skyrun: ['掠', '放线让它走，落下那一刻顿住。'],
};
const L: Deal[][] = [ // 每样东西对应一片海的手法
  [{ id: 'cut', w: 2, p: { hold: 0.6 } }, { id: 'dash', w: 2, p: { dist: 16 } }, { id: 'dive', w: 2 }, { id: 'pulse', w: 1, p: { n: 3, bpm: 46 } }],
  [{ id: 'wallcling', w: 2, p: { n: 4, gap: 0.5 } }, { id: 'deadweight', w: 2, p: { n: 5 } }, { id: 'serpentine', w: 2, p: { n: 4, gap: 0.9 } }, { id: 'pulse', w: 0.8, p: { n: 3, bpm: 46 } }],
  [{ id: 'gulp', w: 3, p: { cycles: 3, inT: 1.6, outT: 1.6 } }, { id: 'burnline', w: 2 }, { id: 'dive', w: 1 }],
  [{ id: 'tow', w: 2, p: { speed: 6, dense: 0 }, cd: 14 }, { id: 'wavewall', w: 2, cd: 18 }, { id: 'listen', w: 1.4, cd: 14 }, { id: 'shock', w: 1.4 }, { id: 'gulp', w: 1, p: { cycles: 2, inT: 1.6, outT: 1.6 } }],
  [{ id: 'mirage', w: 2.4, p: { n: 5 } }, { id: 'blink', w: 2 }, { id: 'counterlure', w: 1.6 }, { id: 'falsecue', w: 1.6 }, { id: 'listen', w: 0.8, cd: 20 }],
  [{ id: 'song', w: 3, p: { hold: 2 } }, { id: 'pulse', w: 2.4, p: { n: 5, bpm: 54 } }, { id: 'chord', w: 1.6, cd: 18 }, { id: 'glide', w: 1.4 }],
  [{ id: 'roll', w: 2.4, p: { turns: 3 } }, { id: 'twist', w: 2 }, { id: 'frostline', w: 1.4, p: { turns: 3 } }, { id: 'song', w: 1.4, p: { hold: 1.8 } }],
  [{ id: 'charge', w: 2.4 }, { id: 'rebound', w: 2 }, { id: 'ram', w: 1.6, cd: 16 }, { id: 'cut', then: ['dash'], w: 1, cd: 24 }, { id: 'gulp', w: 0.8, p: { cycles: 2, inT: 1.4, outT: 1.4 } }, { id: 'pulse', then: ['chord'], w: 1, p: { n: 3, bpm: 60 }, cd: 24 }, { id: 'roll', w: 0.8, p: { turns: 3 } }, { id: 'wavewall', w: 0.8, cd: 24 }],
];
const MAIN: Parameters<typeof reward>[2][] = [{ oppose: 0.15, give: 0.15, hoist: 0.15, rhythm: 0.11 }, { pluck: 0.15, pump: 0.15, arc: 0.15, rhythm: 0.1 }, { breath: 0.16, bow: 0.16, hoist: 0.08 }, { steer: 0.16, still: 0.14, breath: 0.08 }, { track: 0.16, doubt: 0.16, still: 0.1 }, { tune: 0.15, rhythm: 0.14 }, { unwind: 0.15, tune: 0.1 }, { chase: 0.14, oppose: 0.07, give: 0.07, breath: 0.07, rhythm: 0.07, tune: 0.08, unwind: 0.07, steer: 0.07 }];

/** 身体在脚下：潮汐、心跳、起身、侧身 */
function body(g: Giant, dt: number, rise: number) {
  const d = g.d, t = g.s.t, m = g.move; d.rise = step(d.rise!, rise, 0.045, dt); d.tide = to(d.tide ?? 0, m?.tech === 'breath' && m.phase === 'act' ? (m.exhale ? 1 : -1) : 0.35 * Math.sin(t * 0.32), 1.6, dt); d.heart = (d.heart! + dt * (0.55 + 0.35 * d.rise!)) % 1; if (d.heart! < (d.hb ?? 1) && d.fin! < 20) g.emit('heart'); d.hb = d.heart;
  d.heel = to(d.heel ?? 0, 0.04 * d.rise! * Math.sin(t * 0.23) + (g.helm ? clamp(wrapPi(g.boat.yaw - (m!.heading ?? 0))) * 0.09 : 0) + (d.lurch ?? 0), 0.9, dt); d.lurch = (d.lurch ?? 0) * Math.exp(-0.7 * dt); d.blink = Math.max(0, (d.blink ?? 0) - dt / 1.6);
}
/** 前面已经装好的东西排在第几样；段内第 i 处 */
const FIRST = [0, 2, 4, 5, 7];
const seg = (n: number, share: number, rise: number, eye: number, gap: [number, number], intro: (g: Giant) => void): PhaseDef => {
  const f = FIRST[n - 1]!, last = FIRST[n] ?? 8, ids = ITEMS.slice(f, last);
  return {
    share, gap, parts: ids.map((id) => ({ id, r: 10 })),
    enter(g) { g.d.items = f; for (let i = 0; i < f; i++) g.S.addBuff('item' + i, ITEMS[i]!, 9999, { mods: GIFT[i]! }); if (g.d.rise === 0 && n > 1) g.d.rise = rise * 0.7; intro(g); },
    step(g, dt) {
      const d = g.d, i = Math.min(f + g.pi, 7); body(g, dt, rise * (0.8 + 0.2 * (g.pi + 1 - g.left) / ids.length)); d.eye = step(d.eye!, g.t > 1.5 ? eye : d.eye!, 0.11, dt); if (g.rel >= 0) return;
      sway(g, { dist: 96, depth: -2.5, amp: 1.3, om: 0.32, home: KUN.yaw }); if (g.guide(wrapPi(KUN.yaw + 0.55 * Math.sin(g.t * 0.62)))) d.lurch = 0;
      if (deal(g, dt, L[i]!, N) && (g.move!.id === 'wavewall' || g.move!.id === 'ram')) { d.lurch = 0.05; g.emit('lurch'); } if (g.move?.id === 'blink') d.blink = 1;
    },
    judged(g, e) { reward(g, e, MAIN[Math.min(f + g.pi, 7)]!); },
    broke(g, k) { const i = f + k; g.d.items = i + 1; g.S.addBuff('item' + i, ITEMS[i]!, 9999, { mods: GIFT[i]! }); g.emit('item', i); g.say(LINE[i]!, 5); g.busy = 4.5; g.d.lurch = 0.02; },
  };
};

const DEF: GiantDef = {
  id: 'kun', stam: 4.6, hurt: 0.95,
  init(g) {
    const S = g.S, f = g.s.fish, b = g.s.boat; b.x = KUN.x; b.z = KUN.z; b.yaw = KUN.yaw; g.s.viewYaw = KUN.yaw; S.bvx = S.bvz = 0; f.x = KUN.x + KUN.dx * 96; f.z = KUN.z + KUN.dz * 96; f.y = -2; S.hx = KUN.dx; S.hz = KUN.dz; const D = Math.hypot(96, 3.5); g.s.line.out = g.s.line.dist = D; g.s.line.max = Math.max(g.s.line.max, D + 60);
    Object.assign(g.d, { bx: KUN.ix, bz: KUN.iz, by: 0, byaw: Math.PI, stand: 1, sx: STAND[0], sy: STAND[1], sz: STAND[2], rise: 0, eye: 0, items: 0, sink: 0, heart: 0, fin: -1 }); // stand=1：人站在灯塔上，船不在画里
  },
  phases: [
    seg(1, 0.22, 0.06, 0, [2.8, 4.4], (g) => { g.busy = 16; g.d.sink = 1e-3; g.emit('sink'); g.say('钩落下去，很久很久', 8); for (let i = 1; i <= 3; i++) g.after(9 + i * 1.1, () => { g.emit('knock', i); g.S.vibK = 0.9; }); g.after(14.6, () => { g.emit('answer', 3); g.S.vibK = 1; g.d.lurch = 0.012; }); }),
    seg(2, 0.24, 0.42, 0.06, [2.6, 4.2], (g) => { g.busy = 12; g.emit('well'); g.after(2.5, () => { g.emit('rise'); g.d.lurch = 0.06; }); g.after(8, () => g.say('远处的海抬起来了', 5)); }),
    seg(3, 0.12, 0.5, 1, [2.6, 4], (g) => { g.busy = 14; g.after(1.5, () => g.emit('eye')); g.after(11, () => g.emit('look')); }),
    seg(4, 0.24, 0.55, 0.5, [2.4, 3.8], (g) => { g.busy = 10; g.emit('doze'); g.after(5, () => g.emit('call')); g.after(6, () => g.say('有人在很深的地方，倒着哼那支曲子', 6)); }),
    seg(5, 0.18, 0.85, 0.9, [2, 3.4], (g) => { g.busy = 9; g.d.rope = 1; g.emit('rope'); g.after(3, () => { g.emit('rise'); g.d.lurch = 0.05; }); }),
  ],
  release(g, dt, k) {
    const d = g.d, G = g.s.giant!; if (G.phase !== 6) { G.phase = 6; g.emit('phase', 6); d.wait = 0; } d.wait! += dt; d.eye = to(d.eye!, 1, 0.5, dt); d.items = 8; sway(g, { dist: 96, depth: -2.5, amp: 0.2, home: KUN.yaw });
    if (g.rel < 1) { d.fin = -1; if (d.wait! > 14) { d.wait = 4; g.emit('waiting'); } return; } // 它在等。提醒一声，不催
    const was = d.fin! < 0 ? 0 : d.fin!, now = (d.fin = was + g.S.dt / Math.max(0.2, g.s.timeScale)); d.noline = now > 4 ? 1 : 0; void k; // 收尾按真实秒走，不受慢动作影响
    if (now < FIN.end) (g as unknown as { slack: number }).slack = Math.min((g as unknown as { slack: number }).slack, 1);
    for (const w of ['leap', 'rush', 'breach', 'apex', 'wings', 'sky'] as const) if (was < FIN[w] && now >= FIN[w]) g.emit(w);
  },
};
/** 人不动：把船拽回灯塔，钩点跟着平移，再收进扇形里，别绕到岛背后去 */
export const kun = (): FightModule => fightOf(DEF, (g, dt) => {
  const b = g.boat, f = g.s.fish, S = g.S, d = g.d; if (d.sink! > 0) d.sink = Math.min(1, d.sink! + dt / 9); shift(g, KUN.x - b.x, KUN.z - b.z); S.bvx *= 0.9; S.bvz *= 0.9;
  let dx = f.x - KUN.x, dz = f.z - KUN.z, D = Math.hypot(dx, dz), a = wrapPi(Math.atan2(-dx, -dz) - KUN.yaw), e = 0; if (D < 84) { e = 84 - D; D = 84; g.s.line.out += e; } a = clamp(a, -0.42, 0.42) + KUN.yaw; dx = -Math.sin(a) * D; dz = -Math.cos(a) * D; f.x = KUN.x + dx; f.z = KUN.z + dz;
});
