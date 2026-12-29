import { effect, signal } from '@preact/signals';
import { getLocal, setLocal } from './net/saves';
const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const d = getLocal('settings', { orbit: 'all' as 'all' | 'relic' | 'off', quality: (mobile ? 'low' : 'mid') as 'low' | 'mid' | 'high', master: 0.8, music: 0.5, sfx: 0.8, sens: 1, fov: 62, invertY: false, dmgNum: true, shake: true, touch: mobile, showFps: false, autoAim: true, swipe: true, quick: true, fan: true });
/** 全部设置均为 signal，修改即持久化 */
export const settings = { orbit: signal(d.orbit), quality: signal(d.quality), master: signal(d.master), music: signal(d.music), sfx: signal(d.sfx), sens: signal(d.sens), fov: signal(d.fov), invertY: signal(d.invertY), dmgNum: signal(d.dmgNum), shake: signal(d.shake), touch: signal(d.touch), showFps: signal(d.showFps), autoAim: signal(d.autoAim), /** 触屏：跳跃与闪避并在攻击键上滑动；关掉则另摆两个键 */ swipe: signal(d.swipe), /** 触屏：物品只在用得着时出现（食物、药物、情境三枚小键）；关掉则底部摆出八格快捷栏 */ quick: signal(d.quick), /** 触屏横握：七个功能键收成一个，点开在左手边排成一道弧；关掉则一直摆在底部。竖握高度够，总是摆着 */ fan: signal(d.fan) };
export type Settings = typeof settings;
effect(() => setLocal('settings', Object.fromEntries(Object.entries(settings).map(([k, s]) => [k, s.value]))));
