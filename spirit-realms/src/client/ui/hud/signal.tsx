/** 招呼同伴：表情与标记。U 展开表情条，再按数字；Y 标记准星所指。聊天框打开时两者都能点，触屏由此进入。 */
import { useLayoutEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import { hostile } from '../../input/aim';
import { cx } from '../kit';
import { Ico, Key } from '../icons';
import { chatOpen, marks, route, touch } from '../local';

export const emoteOpen = signal(false);
const FACE = 'M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17ZM9 9.500v1.200M15 9.500v1.200';
/** id 与特效层的表情图案一致（fx/magic.ts 的 EMO） */
const EMOTES: [id: string, name: string, path: string][] = [
  ['hi', '招呼', FACE + 'M8 13.500c1 2 2.400 3 4 3s3-1 4-3'], ['love', '喜欢', 'M12 19.500C7 16 4 13 4 9.300A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 8 1.800C20 13 17 16 12 19.500Z'], ['ok', '好', 'M5 12.500l4.500 4.500L19 7'], ['no', '不行', 'M6.500 6.500l11 11M17.500 6.500l-11 11'],
  ['thanks', '多谢', 'M12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5ZM12 9.500c-2.500-2-2.500-6 0-6s2.500 4 0 6ZM14.500 12c2-2.500 6-2.500 6 0s-4 2.500-6 0ZM12 14.500c2.500 2 2.500 6 0 6s-2.500-4 0-6ZM9.500 12c-2 2.500-6 2.500-6 0s4-2.500 6 0Z'], ['question', '疑惑', 'M8.500 8.800C8.500 6.300 10 4.800 12.200 4.800s3.800 1.400 3.800 3.600c0 3-3.800 3.200-3.800 6.400M12.200 19v.2'], ['sad', '难过', FACE + 'M8.500 16c.8-1.700 2-2.500 3.500-2.500s2.700.8 3.500 2.500'], ['angry', '气恼', 'M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17ZM7.800 8.500l3 1.500M16.200 8.500l-3 1.500M8.500 16h7'],
];
const Face = ({ d }: { d: string }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>;
let last = 0;
function emote(app: App, i: number) { const e = EMOTES[i]; emoteOpen.value = false; if (!e) return; app.send({ c: 'emote', id: e[0] }); app.audio.ui('click'); }
/** 标记准星所指：按所指之物自动定类别；指着别人标过的宝物则认领，倒地时改为求援 */
export function markAim(app: App) {
  const s = app.store, t = performance.now(); if (!s.info || t - last < 500) return; last = t;
  if (s.vit.value?.downed !== undefined) return app.send({ c: 'ping3d', x: s.me.x, y: s.me.y, z: s.me.z, kind: 'help' });
  const [x, y] = app.ctl.hud.cursor.value, r = app.ents.aimRay(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 120), e = (app.ctl.hud.target.value && s.ents.get(app.ctl.hud.target.value)) || r.ent, p = e ?? r.point, k = e?.v.k, claimed = marks.value.some(m => m.kind === 'loot' && Math.hypot(m.x - p.x, m.z - p.z) < 2);
  app.send({ c: 'ping3d', x: p.x, y: e ? e.y : Math.max(p.y, s.info.terrain.height(p.x, p.z)), z: p.z, kind: e && hostile(app, e) ? 'enemy' : claimed ? 'mine' : k === 'chest' || k === 'drop' || k === 'node' ? 'loot' : 'go' }); app.audio.ui('click');
}
/** 表情条：按 U 呼出，不放开鼠标；数字键选，再按 U 或几秒不动即收 */
export function EmoteBar({ app }: { app: App }) {
  const on = emoteOpen.value && !route.value && !chatOpen.value;
  useLayoutEffect(() => {   // 紧接着按下的数字键也要接住，不能等到绘制之后
    if (!on) return; const t = setTimeout(() => { emoteOpen.value = false; }, 6000), k = (e: KeyboardEvent) => { const n = /^(?:Digit|Numpad)([1-8])$/.exec(e.code); if (n) emote(app, +n[1] - 1); else if (e.code === 'Escape') emoteOpen.value = false; else return; e.preventDefault(); e.stopImmediatePropagation(); };
    addEventListener('keydown', k, true); return () => { clearTimeout(t); removeEventListener('keydown', k, true); };
  }, [on]);
  return on ? <div class="emotes on">{EMOTES.map(([id, n, d], i) => <button key={id} onClick={() => emote(app, i)}><Face d={d} /><span>{n}</span><Key k={String(i + 1)} sm /></button>)}</div> : null;
}
/** 聊天框里的一排表情与标记 */
export function ChatSignals({ app }: { app: App }) {
  const done = (f: () => void) => (e: Event) => { e.preventDefault(); f(); chatOpen.value = false; };
  return <div class="sigs">{EMOTES.map(([id, n, d], i) => <button key={id} class="sg" aria-label={n} title={n} onPointerDown={e => e.preventDefault()} onClick={done(() => emote(app, i))}><Face d={d} /></button>)}<button class={cx('sg', 'mk')} title={touch.value ? undefined : 'Y'} onPointerDown={e => e.preventDefault()} onClick={done(() => markAim(app))}><Ico id="flag" size={18} />标记{touch.value ? '画面中心' : '准星处'}</button></div>;
}
