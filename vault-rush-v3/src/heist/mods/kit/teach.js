// 头一回带某样道具：一张票签加一支箭头，做成一次就算会了（记在存档 seen['kit.xx']，值 = 第几单学的）。没有默认导出，不算插件；吸尘器、哨子都用它。
// 票签、箭头、地上的圈都是 heist/tutorial.js 现成的，别处正用着就等它用完。用的人每帧 update(dt)，铃响、离场前一定 shut()：不然教程会把这一步当成它自己的。
import { toolKey } from '../../../data/kit.js';
import { icon } from '../../../ui/icons.js';

export const toolHint = (S,id,text) => text.replaceAll('{tool}','{'+toolKey(S.run.kit,id)+'}');

export class Once {
  /** o：{ key 记在 seen 的哪一项, ic 图标, title, text 可以带 {tool} 这种按键, at() 指哪儿 { x, z, y, ic } 没有就 null, ok() 做成了没有, say 做成以后再说一句 } */
  constructor(S, o) { this.S = S; this.o = o; this.on = !S.state.d.seen['kit.' + o.key]; this.told = false; this.bye = 0; }
  update(dt) {
    if (this.bye > 0) { if ((this.bye -= dt) <= 0) this.shut(); return; } const S = this.S, T = S.tut, o = this.o; if (!this.on || S.phase !== 'play' || S.alarm) return;
    if (o.ok()) { this.on = false; S.state.d.seen['kit.' + o.key] = S.run.no || 1; S.audio.play('stepdone'); if (this.told) { this.bye = 0.9; S.hud.e.tut.querySelector('.tx > span').textContent = o.say; S.hud.tut({}, true); } else S.ui.toast(o.say, 'good', 3200); return; }
    if (this.told || T.on || (this.look = (this.look || 0) - dt) > 0) return; this.look = 0.4; if (!o.at()) return; // 眼前还没有能指的东西就先不说（豪宅一进门看不见钞票架）
    this.told = true; T.on = true; T.hot = false; T.i = -1; T.steps = [{ title: o.title, text: toolHint(S,o.key === 'vac' ? 'vacuum' : o.key,o.text), at: () => (this.on ? o.at() : null), ok: () => false }]; T._next();
    const el = S.hud.e.tut, pic = icon(o.ic); pic.style.cssText = 'display:block;width:30px;height:30px'; el.querySelector('.no')?.replaceChildren(pic); el.querySelector('.dots')?.remove(); S.audio.play('open', { vol: 0.6 }); // 就这一步，不写“第几步”
  }
  shut() { this.bye = 0; if (!this.told) return; this.told = false; const T = this.S.tut; T.on = false; T.steps = []; this.S.hud.tut(null); }
}
