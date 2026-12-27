// Sound Check：一块效果器踏板。学过的手法各是一只单块，选中的那只放大在左边、屏幕里循环演示；旋钮三档速度，踩下大脚钉开始。
// 只管界面：开始时发 act('practice:<手法>:<slow|mid|full>')，陪练由主控接。打完可以带着成绩再打开：arg = { tech, speed, hits, tries, best }。
import { TECH_INFO, type Tech } from '../../core/types';
import { MOVES } from '../../data/moves';
import { T, t } from '../../i18n';
import { h, svg } from '../dom';
import { btn, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { TechDemo } from '../hud-demo';
import { icon, techIcon } from '../icons';
import { act, real, refocus } from './shared';
import './practice.css';

export type PracticeSpeed = 'slow' | 'mid' | 'full';
export interface PracticeResult { tech: Tech; speed?: PracticeSpeed; hits?: number; tries?: number; /** 最长连对 */ best?: number }
const SPEED: [PracticeSpeed, string, string, number][] = [['slow', t('Half speed'), t('Plenty of time to look'), -60], ['mid', t('Three quarters'), t('A tired fish'), 0], ['full', t('Full speed'), t('The real thing'), 60]];
/** 单块漆面：用已有的色板轮着来，相邻不撞 */
const PAINT = ['--coral', '--aqua', '--sun', '--grape', '--volt', '--s-heavy', '--s-flow', '--s-drift'];
let last: { tech?: Tech; speed: PracticeSpeed } = { speed: 'slow' };

/** 屏幕里的海：一层亮一层暗，浪是正弦画的，演示盘浮在上面 */
const sea = () => { const w = (y: number, a: number, k: number) => `M-10 300V${y}` + Array.from({ length: 15 }, (_, i) => `Q${i * 30 + 5} ${y + (i % 2 ? a : -a) * k} ${i * 30 + 20} ${y}`).join('') + 'V300Z'; return svg(`<svg class="sck-sea" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="260" fill="var(--sea-shallow)"/><circle cx="318" cy="58" r="30" fill="var(--sun)"/><path d="${w(96, 13, 1)}" fill="var(--sea-deep)"/><path d="${w(150, 11, -1)}" fill="var(--ink)" opacity=".22"/><path d="${w(204, 9, 1)}" fill="var(--ink)" opacity=".28"/></svg>`); };

registerPanel('soundcheck', (c) => {
  const P = c.progress, all = Object.keys(TECH_INFO) as Tech[], known = new Set<Tech>((P.s.taught as Tech[]).filter((x) => x in TECH_INFO)), res = typeof c.arg === 'object' && c.arg ? (c.arg as PracticeResult) : null, want = res?.tech ?? (typeof c.arg === 'string' && c.arg in TECH_INFO ? (c.arg as Tech) : undefined); if (want) known.add(want);
  if (!known.size) known.add('oppose'); if (res?.speed) last.speed = res.speed; let cur: Tech = want ?? (last.tech && known.has(last.tech) ? last.tech : all.find((x) => known.has(x))!), speed = last.speed, demo: TechDemo | null = null;
  c.title(t('Sound Check'), t('Practice a move. Nothing gets away.'));
  const col = (x: Tech) => `var(${PAINT[(all.indexOf(x) * 3) % PAINT.length]!})`, big = h('div.sck-big'), side = h('div.sck-side'); c.body.append(h('div.sck', null, big, side));
  const go = () => { last = { tech: cur, speed }; c.audio.play('ui.ok'); act(c, `practice:${cur}:${speed}`); };
  const pick = (x: Tech) => { if (!known.has(x)) { c.toast(t('You learn this one the first time a fish makes you do it.'), 'info'); return; } cur = x; c.string.pluck(0.4, 1); draw(); };
  const turn = (d: number) => { const i = SPEED.findIndex((s) => s[0] === speed); speed = SPEED[Math.max(0, Math.min(2, i + d))]![0]; last.speed = speed; draw(); };
  function draw() {
    const i = TECH_INFO[cur], S = SPEED.find((s) => s[0] === speed)!, mv = MOVES.filter((m) => m.tech === cur), fam = P.s.fam?.[cur] ?? 0, scr = h('div.sck-scr'), mine = res && res.tech === cur && res.tries ? res : null;
    big.style.setProperty('--sc', col(cur));
    big.replaceChildren(...real(h('i.sck-jk'), h('i.sck-jk.r'), scr, h('div.sck-ct', null, h('div.sck-kb', { role: 'radiogroup', 'aria-label': t('Speed|~practice') }, SPEED.map((s) => h('button', { class: `k-${s[0]} ${s[0] === speed ? 'on' : ''}`, 'data-f': 'v-' + s[0], role: 'radio', 'aria-checked': String(s[0] === speed), onclick: () => { speed = s[0]; last.speed = speed; c.string.pluck(0.4, 0.8); draw(); } }, s[1])), h('button.sck-kn', { 'data-f': 'knob', 'aria-label': t('Speed|~practice'), onclick: () => turn(speed === 'full' ? -2 : 1) }, svg(`<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="52" cy="55" r="44" fill="var(--ink)" opacity=".28"/><circle cx="50" cy="50" r="44" fill="var(--ink)"/><circle cx="50" cy="50" r="34" fill="var(--ink3)"/><path d="M50 40V10" stroke="var(--foam)" stroke-width="8" stroke-linecap="round" transform="rotate(${S[3]} 50 50)"/></svg>`))), h('b.sck-nm.tt', { style: { '--nl': String(Math.max(4, i.name.length)) } }, i.name), h('button.sck-ft', { 'data-f': 'stomp', 'aria-label': t('Start|~practice'), onclick: go }, h('i')))));
    side.replaceChildren(...real(h('div.sck-in', null, h('p.sck-tip', null, rich(i.tip)), h('p', null, h('b', null, S[1]), ' ', S[2]), mine ? h('p.sck-re', null, h('b.hero', null, `${mine.hits ?? 0}/${mine.tries}`), h('span', null, (mine.hits ?? 0) / mine.tries! >= 0.8 ? speed === 'full' ? t('You have got this. Go use it.') : t('Clean. Turn it up a notch.') : t('Watch the ring, then move.'), mine.best ? h('small', null, T`Best run: ${mine.best} in a row`) : null)) : h('p.mute', null, fam ? T`You have pulled this off ${fam} times in real fights.` : t('You have not needed this one in a fight yet.')), mv.length ? h('p.sck-mv', null, h('span.lb', null, t('Works on')), mv.slice(0, 4).map((m) => h('span', null, m.name))) : null),
      h('div.sck-bd', null, all.map((x) => { const ok = known.has(x); return h('button', { class: `${x === cur ? 'on' : ''} ${ok ? '' : 'no'}`, 'data-f': 't-' + x, 'data-first': x === cur, 'aria-label': ok ? TECH_INFO[x].name : t('Not learned yet'), style: { '--sc': col(x) }, onclick: () => pick(x) }, h('i.jk'), h('span', null, ok ? techIcon(x, { bare: true }) : icon('lock')), h('b', null, ok ? TECH_INFO[x].name : '')); }))));
    c.foot.replaceChildren(btn(t('All techniques'), () => c.ui.open('help', cur), { id: 'help', kind: 'quiet', icon: 'book' }), btn(t('Start|~practice'), go, { kind: 'main', id: 'go', first: true, key: ['Space', 'A'] }));
    // 先空跑到来势段再露面：刚打开不该是一块空屏
    const mk = () => { const w = Math.min(scr.clientWidth, scr.clientHeight); if (!scr.isConnected || w < 40) return; demo = new TechDemo(cur, w, !!c.ui.settings.calm); for (let i = 0; i < 50; i++) demo.tick(1 / 30); scr.replaceChildren(sea(), demo.el); }; demo = null; requestAnimationFrame(mk); refocus(c);
  }
  draw();
  const rate = () => (speed === 'slow' ? 0.5 : speed === 'mid' ? 0.75 : 1);
  return { size: 'free', veil: 0, refresh: () => { /* 演示在跑，不为钱数变动重排 */ }, tick(dt) { demo?.tick(Math.min(0.05, dt) * rate()); }, key: (k) => { if (k === 'KeyR') { go(); return true; } return false; } };
});
