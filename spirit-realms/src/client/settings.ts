import { effect, signal } from '@preact/signals';
import { getLocal, setLocal } from './net/saves';
const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const d = getLocal('settings', { quality: (mobile ? 'low' : 'mid') as 'low' | 'mid' | 'high', master: 0.8, music: 0.5, sfx: 0.8, sens: 1, fov: 62, invertY: false, dmgNum: true, shake: true, touch: mobile, showFps: false, autoAim: true });
/** 全部设置均为 signal，修改即持久化 */
export const settings = { quality: signal(d.quality), master: signal(d.master), music: signal(d.music), sfx: signal(d.sfx), sens: signal(d.sens), fov: signal(d.fov), invertY: signal(d.invertY), dmgNum: signal(d.dmgNum), shake: signal(d.shake), touch: signal(d.touch), showFps: signal(d.showFps), autoAim: signal(d.autoAim) };
export type Settings = typeof settings;
effect(() => setLocal('settings', Object.fromEntries(Object.entries(settings).map(([k, s]) => [k, s.value]))));
