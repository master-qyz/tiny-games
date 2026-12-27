// 设置、暂停、对拍校准。设置每一项一行：名字、一句白话、右边一个控件；能看见效果的当场给看。
import type { UiSettings } from './api';
import { REGIONS } from '../data/regions';
import { T, t } from '../i18n';
import { cls, h } from './dom';
import { btn, cap, option, rich, segs, slider, toggle } from './dom-kit';
import { registerPanel } from './dom-panel';
import { icon, techIcon } from './icons';
import { KEYS, KEY_IDS, bind, codeName, grabKey, keyOf, setKeys, type KeyId } from './keymap';
import { langName } from './lang-pick';
import { live } from './string';
import { ZONE } from './theme';
import { setPadPort } from './touch-edit';
import './dom-settings.css';

export interface SettingsPort { get(): UiSettings; set(p: Partial<UiSettings>): void; act(id: string): void; inFight(): boolean; /** 线上真有鱼 */ hooked(): boolean; atTitle(): boolean }
type Flag = 'slow' | 'hold' | 'calm' | 'shake' | 'shapes' | 'lefty' | 'mouseLean' | 'haptic';
const GROUP: Record<string, string> = { move: t('Move|~controls group'), fight: t('Fight|~controls group'), skill: t('Skills'), menu: t('Screens|~controls group') };
const PADS: [string, string][] = [['LS', t('Lean, steer')], ['RT', t('{reel} Reel')], ['LT', t('{give} Give')], ['A', t('{strike} Strike / cast')], ['X Y B', t('Skills 1 to 3')], ['LB RB', t('Skill 4, The Drop')], ['▲', t('Go Live (hold)')], ['RS', t('Split View (press)')]];

export function registerBuiltins(S: SettingsPort) {
  setKeys(S.get()); setPadPort(S);
  registerPanel('settings', (c) => {
    const put = (p: Partial<UiSettings>) => S.set(p), get = S.get, flag = (k: Flag, n: string, note: string | null, after?: () => void) => option(n, note, toggle(get()[k], (v) => { put({ [k]: v }); after?.(); }, n)), sec = (n: string, ...k: (HTMLElement | null)[]) => h('section.st-s', null, h('h3.lb.live', null, n), ...k);
    const vol = (k: keyof UiSettings['vol'], n: string, ic: string) => option(n, null, slider(get().vol[k], (v) => { put({ vol: { ...get().vol, [k]: v } }); c.audio.play('ui.tick'); }, { label: n })).appendChild(icon(ic)).parentElement as HTMLElement;
    let demo: { set(s: object): void } | null = null, time = 0;
    /** 提示三档：当场演一遍同一招在这一档里长什么样 */
    const hintShow = () => { const box = h('div.st-hint'), d = techIcon('oppose', { x: 1, t: 0 }), v = get().hints; demo = v === 'none' ? null : d; box.append(v === 'none' ? h('p', null, t('No icon. Watch the fish.')) : d, h('p', null, v === 'full' ? t('What to do, right away') : v === 'half' ? t('What the fish does first, then what you do') : '')); return box; };
    const zones = () => h('div.st-zones', null, (['slack', 'loose', 'sweet', 'red', 'over'] as const).map((z, i) => { const s = live({ rest: true, amp: [0.1, 0.16, 0.2, 0.42, 0.05][i], wave: [0.4, 1, 1.4, 4, 1][i] }), e = h('span', { style: { '--str': ZONE[z].col } }, s.el, h('b.tt', null, ZONE[z].name)); s.wake(true); return e; }));
    let waiting: KeyId | null = null;
    const keyRow = (id: KeyId) => { const [, n] = KEYS[id], b = h('button.st-k', { class: waiting === id ? 'wait' : keyOf(id) !== KEYS[id][0] ? 'mine' : '', 'data-f': 'key-' + id, onclick: () => ask(id) }, waiting === id ? t('Press a key') : codeName(keyOf(id))); return h('div.st-kr', null, h('span', null, rich(n)), b); };
    /** 先换表再存：存的时候 HUD 会重排并读键帽，反过来就读到旧键 */
    const rekey = (keys: UiSettings['keys']) => { setKeys({ keys }); put({ keys }); };
    const ask = (id: KeyId) => { waiting = id; redraw(); grabKey((code) => { waiting = null; if (code !== 'Escape') { const k = bind(id, code); if (k) rekey(Object.keys(k).length ? k : undefined); else c.toast(t('That key is taken by the menus. Pick another.'), 'bad'); } redraw(); }); };
    const keys = () => h('div.st-keys', null, ['move', 'fight', 'skill', 'menu'].map((g) => h('div', null, h('h4', null, GROUP[g]), KEY_IDS.filter((k) => KEYS[k][2] === g).map(keyRow))));
    const page: Record<string, () => HTMLElement[]> = {
      play: () => [sec(t('Difficulty'), flag('slow', t('Chill Mode'), t('Every timing window is 40% wider.')), flag('hold', t('Hold to strike'), t('Hold {strike} and the rod times it for you.')), option(t('Move hints'), t('With hints off, fish come out 15% better.'), segs([['full', t('Full|~hints')], ['half', t('Half|~hints')], ['none', t('Off|~hints')]], get().hints, (v) => { put({ hints: v }); redraw(); })), hintShow()),
        sec(t('Your game'), option(t('Language'), null, btn(langName(), () => c.ui.open('lang' as 'settings'), { icon: 'globe', id: 'lang' })), option(t('Units'), null, segs([['metric', t('Metric')], ['imperial', t('Imperial')]], get().units, (v) => put({ units: v }))), option(t('Saves'), t('Copy your save out, or paste one in.'), btn(t('Open|~saves'), () => c.ui.open('save'), { icon: 'save', id: 'saves' })))],
      /* 手里是什么就先列什么 */ ctrl: () => { const k = [sec(t('Keyboard'), keys(), h('p.st-n', null, rich(t('Mouse: left button {reel}, right button {give}, wheel zooms.'))), option(t('Lean with the mouse'), t('The further the pointer is from the middle, the more you lean.'), toggle(get().mouseLean, (v) => put({ mouseLean: v }), t('Lean with the mouse')))),
        sec(t('Touch'), option(t('Touch layout'), t('Move and resize every control.'), btn(t('Edit|~layout'), () => c.ui.open('pads' as 'settings'), { icon: 'hand', id: 'pads' })), flag('lefty', t('Left-handed'), t('Swap the left and right controls.')), flag('haptic', t('Vibration'), t('A tap you can feel when you hit or get hit.'))),
        sec(t('Gamepad'), h('div.st-pad', null, PADS.map(([k, n]) => h('div', null, h('b', null, k), h('span', null, rich(n))))))]; return c.ui.isTouch ? [k[1]!, k[2]!, k[0]!] : k; },
      look: () => [sec(t('Picture|~graphics'), option(t('Quality|~graphics'), t('Auto keeps the frame rate smooth by changing the resolution as you play.'), segs([['auto', t('Auto|~quality')], ['low', t('Low|~quality')], ['mid', t('Medium|~quality')], ['high', t('High|~quality')], ['ultra', t('Ultra|~quality')]], get().quality, (v) => put({ quality: v }))), document.fullscreenEnabled ? option(t('Full screen'), null, btn(t('Switch|~full screen'), () => { const d = document; if (d.fullscreenElement) void d.exitFullscreen(); else void d.documentElement.requestFullscreen?.().catch(() => c.toast(t('This browser does not allow full screen.'), 'bad')); }, { icon: 'full', id: 'full' })) : null, flag('shake', t('Camera shake'), null)),
        sec(t('Interface'), option(t('Interface size'), null, slider(get().scale, (v) => put({ scale: v }), { min: 0.85, max: 1.3, step: 0.05, text: (v) => `${Math.round(v * 100)}%`, label: t('Interface size') })), option(t('Text size'), null, segs([[0, 'A'], [1, 'A+'], [2, 'A++']], get().font, (v) => put({ font: v }))))],
      sound: () => [sec(t('Mixer|~volume'), vol('master', t('Everything|~volume'), 'speaker'), vol('music', t('Music'), 'note'), vol('sfx', t('Line and effects'), 'line'), vol('ambient', t('Sea and wind'), 'tide')), sec(t('Timing|~audio'), option(t('Beat check'), get().latency ? T`Making up for a ${Math.round(get().latency * 1000)} ms delay` : t('Using wireless headphones? Do this once.'), btn(t('Start|~beat check'), () => c.ui.open('calib'), { icon: 'speaker', id: 'calib' })))],
      ease: () => [sec(t('Seeing'), flag('shapes', t('Color-blind colors'), t('Swaps the hard-to-tell colors and adds shapes to the line.'), () => redraw()), zones(), option(t('Text size'), null, segs([[0, 'A'], [1, 'A+'], [2, 'A++']], get().font, (v) => put({ font: v })))), sec(t('Motion and light'), option(t('Flashes'), t('Bright bursts when you break a fish, and lightning.'), segs([['full', t('Full|~flashes')], ['soft', t('Soft|~flashes')], ['off', t('Off|~flashes')]], get().flashes, (v) => put({ flashes: v }))), flag('calm', t('Less motion'), t('No bouncing, sliding or shaking in the interface.')), flag('shake', t('Camera shake'), null)),
        sec(t('Taking it easy'), flag('slow', t('Chill Mode'), t('Every timing window is 40% wider.')), flag('hold', t('Hold to strike'), t('Hold {strike} and the rod times it for you.')))],
    };
    let tab = 'play'; const col = h('div.sg'), redraw = () => { demo = null; const y = c.body.scrollTop; col.replaceChildren(...page[tab]!()); c.body.scrollTop = y; c.foot.replaceChildren(...(tab === 'ctrl' && get().keys ? [btn(t('Reset keys'), () => { rekey(undefined); redraw(); }, { id: 'rk' })] : [])); c.focus(); };
    c.title(t('Settings')); c.body.append(col); c.tabs([{ id: 'play', name: t('Play|~settings tab') }, { id: 'ctrl', name: t('Controls') }, { id: 'look', name: t('Picture|~graphics') }, { id: 'sound', name: t('Sound') }, { id: 'ease', name: t('Comfort|~settings tab') }], (id) => { tab = id; waiting = null; grabKey(null); redraw(); }, typeof c.arg === 'string' && c.arg in page ? c.arg : undefined);
    return { size: 'wide', refresh: redraw, tick: (dt) => { time += dt; demo?.set({ t: time, phase: get().hints === 'half' && time % 2.4 < 1.1 ? 'tell' : 'do' }); }, close: () => grabKey(null) };
  });

  // 暂停：左边一列大字，右边整片留给停住的海
  registerPanel('pause', (c) => {
    const go = (a: string) => () => { c.close(); S.act(a); }, big = (ic: string, n: string, f: () => void, key?: [string, string?]) => h('button.pz-b', { 'data-f': n, 'data-first': ic === 'play', onclick: f }, icon(ic), h('span.tt', null, n), key && cap(...key)), p = c.progress.s, R = REGIONS[p.region], fight = S.inFight(); c.title(t('Paused'));
    c.body.append(h('div.pz', { class: S.hooked() ? 'hk' : '' }, h('div.pz-l', null, big('play', t('Resume'), go('resume'), ['Esc', 'B']), !fight && [big('quest', t('Quests'), () => c.ui.open('quest')), big('map', t('Tour map'), () => c.ui.open('chart')), big('book', t('Fish-dex'), () => c.ui.open('dex')), big('camera2', t('Photo'), go('photo'), ['P']), big('save', t('Saves'), () => c.ui.open('save'))], big('gear', t('Settings'), () => c.ui.open('settings')), big('help', t('How to play'), () => c.ui.open('help')), big('back', t('Title screen'), async () => { if (await c.confirm({ title: t('Back to the title?'), text: fight ? t('This cast will not be saved.') : t('Your game is saved.'), ok: t('Go to title') })) go('quit')(); })),
      h('div.pz-r', null, h('div.pz-now', null, h('i', null, live({ amp: 0.46, gain: 1.8, wave: 2.4 }).el), h('div', null, h('small', null, t('Now playing')), h('b.tt', null, R.name), h('span', null, `${R.mode.genre} · ${R.mode.bpm} BPM`))))));
    if (S.hooked()) c.foot.append(btn(t('Cut the line'), go('cut'), { kind: 'danger', icon: 'close', id: 'cut', note: t('The fish swims free. Your Line stops taking damage.') }));
    return { size: 'free', veil: 0.55, close: () => S.act('resume') };
  });

  // 对拍校准：听拍点按，取中位偏差作为音频延迟补偿
  registerPanel('calib', (c) => {
    c.title(t('Beat check'), t('Tap on every beat, eight times')); const ring = h('button.cal-ring', { 'data-f': 'ring', 'data-first': true, 'aria-label': t('Tap on the beat') }, h('i'), icon('strike')), dots = h('div.cal-dots', null, h('u')), say = h('p.cal-say'), BEAT = 0.75; let at = -1, n = -1, off: number[] = [], val: number | null = null;
    const ask = () => { if (c.ui.isTouch) say.textContent = t('Tap the circle'); else say.replaceChildren(cap(codeName(keyOf('strike')), 'A'), h('span', null, t('or click the circle'))); }, ok = btn(t('Use this'), () => { if (val === null) return; S.set({ latency: val }); c.toast(t('Beat set'), 'good'); c.close(); }, { kind: 'main', id: 'ok' }); ok.hidden = true; ask();
    const tap = () => { if (at < BEAT) return; const d = at - Math.round(at / BEAT) * BEAT; off.push(d); if (off.length > 8) off.shift(); dots.append(h('i', { style: { left: `${50 + (d / (BEAT / 2)) * 50}%` } })); while (dots.childElementCount > 9) dots.children[1]!.remove(); cls(ring, 'hit', true); setTimeout(() => cls(ring, 'hit', false), 90); c.string.pluck(0.5, 0.8); if (off.length >= 8) { const m = [...off].sort((a, b) => a - b)[4]!; val = Math.max(0, Math.min(0.35, m)); say.textContent = Math.abs(m) < 0.02 ? t('Right on the beat') : m > 0 ? T`You are ${Math.round(m * 1000)} ms late` : T`You are ${Math.round(-m * 1000)} ms early`; ok.hidden = false; } else say.textContent = T`${8 - off.length} to go`; };
    ring.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); }); c.body.append(h('div.calib', null, ring, dots, say)); c.foot.append(btn(t('Reset|~to default'), () => { S.set({ latency: 0 }); off = []; val = null; while (dots.childElementCount > 1) dots.lastElementChild!.remove(); ok.hidden = true; ask(); }, { kind: 'quiet', id: 'zero' }), ok);
    return { size: 'small', tick: (dt) => { at += dt; const k = Math.floor(at / BEAT + 1e-6); if (k !== n) { n = k; if (at >= 0) c.audio.play('ui.beat'); } const f = (((at % BEAT) + BEAT) % BEAT) / BEAT; ring.style.setProperty('--s', (1 + 0.62 * (1 - f)).toFixed(3)); ring.style.setProperty('--o', Math.min(1, f * 1.4).toFixed(2)); }, key: (code) => { if ((code === 'Space' || code === 'Enter') && val === null) { tap(); return true; } } };
  });
}
