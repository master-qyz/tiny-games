// 规矩头一次露面：开场一句话，外加一支箭头指着它，别的什么都不说。走近看清了（或者已经吃了亏）就盖个对勾收走，铃一响也收。
// 只在正式教这条的那一晚出现（run.plan.beat 是 'corner.tier2' 这种），以后再碰到一声不吭。那句话是 data/chapters.js 的 BEATS；
// 票签、箭头、地上的圈、屏幕边上的指针、对勾全是 heist/tutorial.js 现成的，这里只塞给它唯一一步，和 mods/coach/first.js 一个做法。
import { L } from '../../../i18n.js';
import { icon } from '../../../ui/icons.js';
import { TIER_RULES } from '../../../data/chapters.js';

const LONG = 45, READ = 4.5, STAMP = 0.9; // 一直没走近，最多指几秒；一开场就站在它跟前的，也得留几秒读完；对勾亮几秒

/** 两样东西离玩家多远 */
export const far = (S, o) => Math.hypot(o.x - S.player.pos.x, o.z - S.player.pos.z);
/** 一堆东西里指哪一个：先指看得见的、最近的那个；全在没翻开的屋里就先指那扇门（via：到了门口还不算看清）。y(o) 箭头多高 */
export function point(S, list, y) {
  let b = null, r = null, bd = 1e9; for (const o of list) { const u = S.areas.under(o.x, o.z), d = far(S, o) + (u ? 1e4 : 0); if (d < bd) { bd = d; b = o; r = u; } } if (!r) return b && { x: b.x, z: b.z, y: y(b) };
  const d = r.doors.find((q) => q.kind !== 'arch' && q.state !== 'locked') || r.doors[0]; return d ? { x: d.x - d.nx * 0.95, z: d.z - d.nz * 0.95, y: 2.6, via: true } : null;
}

export class First {
  /** at() → { x, z, y, via 只是路过的门 } | null 今晚该看哪儿；near 离它几米算走近了；sec 走近以后再看几秒 */
  constructor(S, id, { ic, at, near = 5, sec = 1.2 }) { const { plan, place } = S.run; this.S = S; this.ic = ic; this.at = at; this.near = near; this.sec = sec; this.t = this.got = this.bye = 0; this.on = false; this.mine = plan.beat === `${place.id}.tier${(TIER_RULES[place.id]?.indexOf(id) ?? -9) + 2}` && !!plan.say; }
  start() {
    const S = this.S, T = S.tut; if (!this.mine) return; const text = L(...S.run.plan.say); if (T.on) { S.ui.toast(text, 'info', 4000); return; } this.on = true; // 第一单的教程还没学完：箭头让给它，这句只飘一下
    T.on = true; T.hot = false; T.steps = [{ title: text, text: '', at: () => { const o = this.at(); return o && { x: o.x, z: o.z, y: o.y ?? 2.4, ic: this.ic }; }, ok: () => false }]; T.i = -1; T._next();
    const el = S.hud.e.tut, pic = icon(this.ic); pic.style.cssText = 'display:block;width:30px;height:30px'; el.querySelector('.no')?.replaceChildren(pic); el.querySelector('.dots')?.remove(); S.audio.play('open', { vol: 0.6 }); // 就这一步，不写“第几步”
  }
  /** 看清了、吃过亏了：盖对勾，一会儿收走 */
  done() { if (!this.on || this.bye > 0) return; this.bye = STAMP; this.S.hud.tut({}, true); this.S.audio.play('stepdone', { vol: 0.8 }); }
  update(dt) {
    if (!this.on) return; const T = this.S.tut; T.cool = Math.max(T.cool || 0, this.S.t + 0.8); // 这句话还挂着，新手法的讲解卡先等等：一次只说一件事
    if (this.bye > 0) { if ((this.bye -= dt) <= 0) this.end(); return; }
    this.t += dt; const o = this.at(); if (o && !o.via && far(this.S, o) < this.near) this.got += dt; if ((this.got > this.sec && this.t > READ) || this.t > LONG) this.done();
  }
  /** 收走。离场前一定要收：不然教程会把这一步当成它自己的，记进存档 */
  end() { if (!this.on) return; this.on = false; const T = this.S.tut; T.on = false; T.steps = []; this.S.hud.tut(null); }
}
/** 吃了这条规矩的亏（或者占到了便宜）：发 rule:hit，头一次的票签也算看过了 */
export function hit(S, first, id, o = {}) { S.bus.emit('rule:hit', { id, ...o }); first.done(); }
/** 规矩自己开着的巡逻：脚归插件管，眼睛还是引擎那一套（画扇形、认人、喊话扣钟）。先按自己的走法把 g 挪好，再叫它 */
export function look(S, g, dt, d) { const { vx, vz, yaw, wait } = g; g.wait = 1e-6; S.guards._patrol(g, dt, d); g.wait = wait; if (g.state === 'patrol') { g.vx = vx; g.vz = vz; g.yaw = yaw; } }
