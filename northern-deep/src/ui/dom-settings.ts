// 自带的面板：设置、暂停、手法与操作说明、对拍校准。
import type { UiSettings } from './api';
import type { Tech } from '../core/types';
import { TECH_INFO } from '../core/types';
import { MOVES } from '../data/moves';
import { cls, h } from './dom';
import { btn, chip, option, segs, slider, split, toggle } from './dom-kit';
import { hasPanel, registerPanel } from './dom-panel';
import { TechDemo } from './hud-demo';
import { icon } from './icons';

export interface SettingsPort { get(): UiSettings; set(p: Partial<UiSettings>): void; act(id: string): void; inFight(): boolean; atTitle(): boolean }
export function registerBuiltins(S: SettingsPort) {
  registerPanel('settings', (c) => {
    c.title('设置'); const s = S.get(), put = (p: Partial<UiSettings>) => S.set(p), T = (k: 'slow' | 'hold' | 'calm' | 'shake' | 'shapes' | 'lefty' | 'mouseLean' | 'haptic', n: string, note: string | null) => option(n, note, toggle(S.get()[k], (v) => put({ [k]: v }), n));
    const vol = (k: keyof UiSettings['vol'], n: string) => option(n, null, slider(s.vol[k], (v) => { put({ vol: { ...S.get().vol, [k]: v } }); c.audio.play('ui.tick'); }, { label: n }));
    const page: Record<string, () => HTMLElement[]> = {
      play: () => [option('手法字', '「全示」立即显示并附步骤；「半示」先给来势；「不示」只看鱼，品相多一成半', segs([['full', '全示'], ['half', '半示'], ['none', '不示']], S.get().hints, (v) => put({ hints: v }))), T('mouseLean', '用鼠标倾竿', '鼠标偏离屏幕中心多少，竿就倾多少；WASD 仍可用'), T('lefty', '左手模式', '触屏控件左右对调'), T('haptic', '震动', '拆招、受伤时轻震（设备支持时）'), option('键位与手法', null, btn('查看', () => c.ui.open('help'), { icon: 'help' }))],
      look: () => [option('画质', '自动会按帧率调整', segs([['auto', '自动'], ['low', '低'], ['mid', '中'], ['high', '高'], ['ultra', '极']], S.get().quality, (v) => put({ quality: v }))), option('字号', null, segs([[0, '标准'], [1, '大'], [2, '特大']], S.get().font, (v) => put({ font: v }))), option('界面缩放', null, slider(s.scale, (v) => put({ scale: v }), { min: 0.85, max: 1.3, step: 0.05, text: (v) => `${Math.round(v * 100)}%`, label: '界面缩放' })), T('shake', '镜头震动', null), option('全屏', null, btn('切换', () => { const d = document; if (d.fullscreenElement) void d.exitFullscreen(); else void d.documentElement.requestFullscreen?.().catch(() => c.toast('这个浏览器不给全屏', 'bad')); }, { icon: 'full' }))],
      sound: () => [vol('master', '总音量'), vol('music', '乐'), vol('sfx', '弦与声响'), vol('ambient', '海与风'), option('对拍校准', S.get().latency ? `现在补偿 ${Math.round(S.get().latency * 1000)} 毫秒` : '蓝牙耳机多半需要', btn('校准', () => c.ui.open('calib'), { icon: 'sound' }))],
      help: () => [T('slow', '慢弦', '所有判定窗口放宽四成'), T('hold', '长按代替连点', '按住「顿」，拍点到了自动出手'), T('calm', '减弱动态', '去掉界面里的飞字、抖动与闪白'), T('shapes', '色弱形状', '分区加纹理，判定加符号')],
    };
    c.tabs([{ id: 'play', name: '操作' }, { id: 'look', name: '画面' }, { id: 'sound', name: '声音' }, { id: 'help', name: '辅助' }], (id) => c.body.replaceChildren(...page[id]!()), typeof c.arg === 'string' ? c.arg : undefined); let tab = ''; void tab; return { size: 'wide', refresh: () => { tab = c.root.querySelector('.p-tab.on')?.textContent ?? ''; const k = { 操作: 'play', 画面: 'look', 声音: 'sound', 辅助: 'help' }[tab]; if (k) c.body.replaceChildren(...page[k]!()); } };
  });
  registerPanel('pause', (c) => {
    c.title('歇一歇'); const it = (ic: string, t: string, f: () => void, key = '') => h('button.pz-b', { 'data-f': t, onclick: f }, icon(ic), t, key && h('em.key', null, key)), go = (a: string) => () => { c.close(); S.act(a); };
    c.body.append(h('div.pz', null, it('play', '接着来', go('resume'), 'Esc'), !S.inFight() && [it('quest', '事项', () => c.ui.open('quest')), it('book', '图鉴', () => c.ui.open('dex')), it('compass', '海图', () => c.ui.open('chart')), it('camera', '拍张照', go('photo'), 'P'), it('save', '存档', () => c.ui.open('save'))], it('gear', '设置', () => c.ui.open('settings')), it('help', '键位与手法', () => c.ui.open('help')), S.inFight() && it('close', '割线放它走', async () => { if (await c.confirm({ title: '割断线？', text: '这条鱼会走，弦韧不会再伤。', ok: '割断' })) go('cut')(); }), it('sail', '回到标题', async () => { if (await c.confirm({ title: '回到标题？', text: S.inFight() ? '这一竿不会留下。' : '进度已经记下。', ok: '回去' })) go('quit')(); })));
    return { size: 'small', close: () => S.act('resume') };
  });
  if (!hasPanel('help')) registerPanel('help', (c) => {
    c.title('键位与手法'); let demo: TechDemo | null = null; const tech = c.arg as Tech | undefined;
    const K: [string, string, string][] = [['W A S D', '倾竿', '左摇杆。角音'], ['左键 / J', '收线', '轮柄下半。宫音'], ['右键 / K', '放线', '轮柄上半。商音'], ['空格', '顿竿', '「顿」。徵音，连打没有好处'], ['什么都不按', '静', '羽音。也是一个动作'], ['Q E R F', '四个技能', '轮柄外的弧'], ['X', '绝技', '弧上最大的一枚'], ['长按 C', '留饵、换环', '鱼翻白时才有'], ['V', '分水镜', '镜头贴着水面，看水下'], ['F', '互动、靠港', ''], ['M', '海图', ''], ['P', '拍张照', '拖动转镜头，空格按快门'], ['Esc', '暂停', '']];
    const keys = () => [h('div.keys', null, K.map(([k, n, t]) => h('div', null, h('em.key', null, k), h('span', null, n, t && h('small', null, t)))))];
    const techs = (sel: Tech) => { const box = h('div.demo-box'), txt = h('div'), known = new Set(c.progress.s.taught), bs = new Map<Tech, HTMLElement>(); const show = (t: Tech) => { bs.forEach((b, k) => cls(b, 'on', k === t)); demo = new TechDemo(t, Math.min(300, box.clientHeight || 300), S.get().calm); box.replaceChildren(demo.el); const i = TECH_INFO[t]; txt.replaceChildren(h('h3.brush', { style: 'font-size:3rem;margin:1.6rem 0 .4rem;font-weight:400' }, i.name), h('p', { style: 'margin:0 0 1rem;font-size:var(--t3)' }, i.tip + '。'), h('div', { style: 'display:flex;flex-wrap:wrap;gap:.6rem' }, MOVES.filter((m) => m.tech === t).map((m) => chip(m.name)))); };
      const list = h('div.techs', null, (Object.keys(TECH_INFO) as Tech[]).map((t) => { const b = h('button.tc', { 'data-f': t, class: known.size && !known.has(t) ? 'dim' : '', 'aria-label': TECH_INFO[t].name, onclick: () => show(t) }, TECH_INFO[t].ch); bs.set(t, b); return b; })), el = split([list, h('p', { style: 'color:var(--ink3);margin:1.6rem 0 0' }, '圈合拢时动手。空心箭头是它要做的，实心是你要做的。')], [box, txt]); requestAnimationFrame(() => show(sel)); return [el]; };
    c.tabs([{ id: 'keys', name: '键位' }, { id: 'tech', name: '十六手' }], (id) => { demo = null; c.body.replaceChildren(...(id === 'keys' ? keys() : techs(tech ?? 'oppose'))); }, tech ? 'tech' : 'keys'); return { size: 'full', tick: (dt) => demo?.tick(dt) };
  });
  // 对拍校准：听拍点按，取中位偏差作为音频延迟补偿
  registerPanel('calib', (c) => {
    c.title('对拍校准', '听见「顿」的一声就按，八下为准'); const ring = h('div.cal-ring', null, '顿'), dots = h('div.cal-dots'), say = h('p', { style: 'margin:0;font-size:var(--t3)' }, '空格，或点圆圈'), BEAT = 0.75; let t = -1, n = -1, off: number[] = [];
    const tap = () => { const d = t - Math.round(t / BEAT) * BEAT; if (t < BEAT) return; off.push(d); if (off.length > 8) off.shift(); dots.append(h('i', { style: { left: `${50 + (d / (BEAT / 2)) * 50}%` } })); while (dots.childElementCount > 8) dots.firstElementChild!.remove(); cls(ring, 'hit', true); setTimeout(() => cls(ring, 'hit', false), 90); if (off.length >= 8) { const m = [...off].sort((a, b) => a - b)[4]!, v = Math.max(0, Math.min(0.35, m)); say.textContent = `晚了 ${Math.round(m * 1000)} 毫秒`; ok.classList.remove('no'); val = v; } else say.textContent = `还差 ${8 - off.length} 下`; }; let val: number | null = null;
    const ok = btn('就用这个', () => { if (val === null) return; S.set({ latency: val }); c.toast('校准好了', 'good'); c.close(); }, { kind: 'main', id: 'ok' }); ok.classList.add('no'); ring.addEventListener('pointerdown', tap); c.body.append(h('div.calib', null, ring, dots, say)); c.foot.append(btn('清零', () => { S.set({ latency: 0 }); off = []; val = null; dots.replaceChildren(); ok.classList.add('no'); say.textContent = '不补偿'; }, { kind: 'quiet' }), ok);
    return { size: 'small', tick: (dt) => { t += dt; const k = Math.floor(t / BEAT + 1e-6); if (k !== n) { n = k; if (t >= 0) c.audio.play('ui.beat'); } const f = ((t % BEAT) + BEAT) % BEAT / BEAT; ring.style.setProperty('--s', String(1 + 0.6 * (1 - f))); ring.style.setProperty('--o', String(f)); }, key: (code) => { if (code === 'Space' && val === null) { tap(); return true; } } };
  });
}
