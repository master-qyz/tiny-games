// 标题画面的文字层：海报边框、标题字、主按钮、操作简介。
import { h, money } from '../core/util.js';
import { BANKS } from '../data/config.js';
import { KEYCAP, MOUSECAP } from '../core/input.js';
import { logo } from '../ui/logo.js';
import { icon } from '../ui/icons.js';
import { stripes } from '../ui/widgets.js';
import { openSettings } from './settings.js';
import { fullButton } from '../ui/fullscreen.js';

const cast = (k, v) => h('span', h('i', k), v); // 片尾字幕式的演职员表

export class TitleUI {
  constructor(ctx, { onStart }) {
    const { state, input, audio } = ctx, d = state.d, saved = d.stat.runs > 0 || d.cash > 0, touch = input.touch;
    const cap = (t) => h('kbd.cap', t);
    const keys = touch
      ? [['摇杆', '移动'], ['红键', '搬、撬、砸'], ['青键', '抛出去']]
      : [[KEYCAP.move, '移动'], [`${KEYCAP.action} ${MOUSECAP.action}`, '搬 · 撬 · 砸'], [`${KEYCAP.throw} ${MOUSECAP.throw}`, '抛出去'], ...(saved ? [] : [[KEYCAP.run, '快跑']])];
    const start = h('button.t-start', { type: 'button', onclick: () => { if (this.busy) return; this.busy = true; audio.play('board'); this.el.classList.add('out', 'torn'); onStart(saved).catch?.(() => { this.busy = false; this.el.classList.remove('out', 'torn'); }); } },
      h('span.t-tk', h('small', saved ? '老主顾　随到随走' : '凭票上车　当场有效'), h('b', saved ? '继续行动' : '开始行动')), h('i.t-stub', icon('arrow')));
    this.copy = h('div.t-copy',
      h('div.t-over', stripes(), h('span', '一伙人　一辆车　六座金库')),
      this.logo = h('div.t-logo', logo(['金库', '快搬'])),
      h('p.t-tag', '金条会塌，警察会来，面包车不等人。'));
    this.cta = h('div.t-cta', start,
      h('button.t-set', { type: 'button', 'aria-label': '设置', onclick: () => openSettings(ctx) }, icon('gear')),
      saved ? h('div.t-save', h('b.num', money(d.cash)), h('span', `Lv.${d.level} · ${BANKS[state.topBank()].name}`)) : null);
    this.el = h('div.title',
      h('div.t-shade'), h('div.t-frame', h('i'), h('i'), h('i'), h('i')),
      this.copy, fullButton(ctx, '.t-fs'),
      h('div.t-low', this.cta, h('div.t-keys', keys.map(([k, t]) => h('span', k.split(' ').map(cap), t)))),
      h('p.t-credits', cast('领衔主演', '你'), cast('联合主演', '跑腿小弟 大力士 开锁匠'), h('span.xt', cast('技术指导', '黑客'), cast('特别出演', '一辆送过牛奶的面包车'))));
    ctx.ui.screen.replaceChildren(this.el);
    this.start = start;
  }
  /** 文字之外留给 3D 的区域 */
  freeRect(W, H) {
    // 用 offset 系列量布局尺寸，不受入场动画的 transform 影响
    const c = this.copy, l = this.logo, low = this.el.querySelector('.t-low'), cta = this.cta;
    const right = Math.max(c.offsetLeft + l.offsetWidth, low.offsetLeft + cta.offsetWidth), top = c.offsetTop + l.offsetTop + l.offsetHeight, bot = low.offsetTop + cta.offsetTop;
    if (H > W) return { x: 0, y: top - 8, w: W, h: Math.max(120, bot - top + 2) };
    return { x: right * 0.94, y: H * 0.08, w: W - right * 0.94 - 14, h: H * 0.86 };
  }
  dispose() { this.el.remove(); }
}
