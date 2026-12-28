// 出发：猫一拍口袋，带上的伙计往车上爬（最多演三个），副驾驶坐好，关门，开走，街坊挥手。不超过 1.6 秒，和下一处的加载同时跑。
// 默认导出 depart({ crew:[伙计 id], seat }) → 一段演出；收尾 = 车开出画面、伙计都在车里
import { clamp, lerp } from '../../core/util.js';
import { STREET } from '../../data/tune/street.js';
import { PARK, VAN, park } from './arrive.js';

/** 每个人上车的样子：姿势、跳多高、上哪（车身坐标 [右, 高, 前]）、上去时车沉多少、出什么声 */
const HOPS = {
  rabbit:  { act: 'dive', up: 1.5, to: [0, 1.9, -1.2], sink: .02, sfx: 'jump' },
  bear:    { act: 'give', up: .35, to: [0, .9, -2.2], sink: .16, sfx: 'landcar' },
  raccoon: { act: 'dive', up: .7, to: [-.95, 1.35, .1], sink: .03, sfx: 'whoosh' },
  hacker:  { act: 'wave', up: 0, to: [-.9, .9, -.3], sink: 0, sfx: 'click' },        // 早就在里面了，探头挥一下
  driver:  { act: 'salute', up: .3, to: [.95, .8, 1.1], sink: .04, sfx: 'unlock' }, // 去拧钥匙
};
const OUT = [[-4.7, 7.45], [2, 11.6], [20, 12.8]]; // 从车位开上马路往东
const spotAt = (k) => { const a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k; return [a * OUT[0][0] + b * OUT[1][0] + c * OUT[2][0], a * OUT[0][1] + b * OUT[1][1] + c * OUT[2][1]]; };

export default function depart({ crew = [], seat = null, pri = 0 } = {}) {
  const team = crew.filter((id) => HOPS[id]).slice(0, 3); let S = {};
  return {
    id: 'depart', pri, secs: STREET.boardSec, items: [],
    async run(x) {
      const { folk, van, audio } = x, me = folk.find('player'), y = PARK[2], sx = Math.sin(y), cz = Math.cos(y), world = ([a, , c]) => [PARK[0] + a * cz + c * sx, PARK[1] - a * sx + c * cz]; park(x); van?.doors.open(1.05); x.cam?.to(VAN, .3); me?.act('clap', .3); audio?.play('clothpull', { vol: .4 });
      folk.crowd('wave', { where: [PARK[0], PARK[1]], radius: 14, secs: 1.6, but: ['player', 'guard', ...team] }); folk.find('guard')?.act('salute', 1.6);
      const board = async (id, i) => { // 离得远的从车边三米起跳，不然来不及；走侧窗的从那一侧跳，不翻车顶
        const p = folk.find(id), h = HOPS[id]; await x.wait(.08 + i * .2); if (!p) return; const [tx, tz] = world(h.to), d = Math.hypot(p.x - tx, p.z - tz), k0 = d > 2.8 ? 2.8 / d : 1, [ax, az] = h.to[0] ? world([Math.sign(h.to[0]) * 3.1, 0, h.to[2] - .7]) : [lerp(tx, p.x, k0), lerp(tz, p.z, k0)]; folk.place(p, ax, az, Math.atan2(tx - ax, tz - az)); p.act(h.act, .8); audio?.play(h.sfx, { vol: .45 });
        await x.tween(.34, (k) => { p.x = lerp(ax, tx, k); p.z = lerp(az, tz, k); p.y = lerp(0, h.to[1], k) + Math.sin(k * Math.PI) * h.up; p.s = 1 - clamp((k - .7) / .3, 0, 1) * .95; }, null); folk.duck(id); if (van) x.tween(.22, (k) => { van.hop = -Math.sin(k * Math.PI) * h.sink; }, null).catch(() => {});
      };
      const all = team.map(board).concat([(async () => { await x.wait(.1); if (me) { const [tx, tz] = world([-.95, 0, 1.2]); folk.place(me, tx - .9 * cz, tz + .9 * sx, y + Math.PI / 2); me.act('dive', .5); await x.wait(.3); folk.duck('player'); } })()]); await Promise.all(all); van?.seat?.(seat); await x.at(.94); audio?.play('board', { vol: .5 }); x.tween(.16, (k) => van?.doors.open(1.05 * (1 - k)), null).catch(() => {}); audio?.play('engineStart', { vol: .6 }); await x.at(1.06);
      S.go = true; await x.tween(.52, (k) => { if (!van) return; const q = k * k, [a, b] = spotAt(q), [c, d] = spotAt(Math.min(1, q + .02)); van.root.position.set(a, 0, b); van.root.rotation.y = Math.atan2(c - a, d - b); S.sp = 4 + k * 12; }, null);
    },
    frame(dt, x) { x.van?.animate?.(dt, { speed: S.go ? S.sp || 4 : 0, boost: !!S.go }); },
    settle(x) { S = {}; const v = x.van; if (v) { const [a, b] = spotAt(1); v.root.position.set(a, 0, b); v.root.rotation.set(0, Math.PI / 2, 0); v.hop = 0; v.doors.open(0); v.seat?.(seat); } for (const id of [...team, 'player']) { const p = x.folk.find(id); if (!p) continue; p.done(); p.rest(); x.folk.duck(id); p.s = .01; } },
  };
}
