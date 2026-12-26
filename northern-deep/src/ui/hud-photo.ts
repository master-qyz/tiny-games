// 拍照：画面归海，界面只留一条快门。手停下两秒半，连它也退掉；画面从画布取，界面本来就不入镜。
import type { AudioApi } from '../audio/api';
import { cls, h, replay, txt } from './dom';
import { icon } from './icons';
import './hud-photo.css';

export class PhotoHud {
  private tip = h('span.over'); private flash = h('div.ph-flash');
  readonly el = h('div.hud.hud-photo', null, this.flash, h('div.ph-bar', null, this.tip, h('button.ph-shot', { 'aria-label': '按下快门', onclick: () => this.shoot() }, icon('camera')), h('button.pill.ph-back', { onclick: () => this.act('photo') }, h('em.key', null, 'Esc'), '收起来')));
  private idle = 0; private on = false;
  constructor(private act: (a: string) => void, private audio: AudioApi) { for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { this.idle = 0; }, { passive: true }); }
  show(on: boolean, touch: boolean) { if (on === this.on) return; this.on = on; this.idle = 0; cls(this.el, 'on', on); txt(this.tip, touch ? '单指转镜头，双指远近' : '拖动转镜头，滚轮远近，空格按快门'); }
  /** 回车与空格是快门，Esc 与 P 收起；吃掉就返回真 */
  key(c: string) { if (!this.on) return false; if (c === 'Space' || c === 'Enter') this.shoot(); else if (c === 'Escape' || c === 'KeyP') this.act('photo'); else return false; return true; }
  shoot() { if (!this.on) return; this.audio.play('ui.stamp'); replay(this.flash, 'go'); this.act('shutter'); }
  tick(dt: number) { if (!this.on) return; this.idle += dt; cls(this.el, 'quiet', this.idle > 2.5); }
}
