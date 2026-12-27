/** 全屏按钮与说明。iPhone / iPad 上改为教玩家从主屏幕打开（原因见 ../screen.ts 的 can），进度自动带过去。 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../app';
import { identity } from '../app';
import { createScreen, type Screen } from '../screen';
import { carry, dropCarry, pack } from '../net/carry';
import { getSave, listSaves } from '../net/saves';
import { Btn } from './kit';
import { Ico } from './icons';
import { copyText } from './local';

const SITE = 'https://spirit-realms.up.railway.app/', wechat = /MicroMessenger/i.test(navigator.userAgent);
let scr: Screen; const st = signal({ on: false, app: false }), guide = signal(false);
export const isFull = () => st.value.on;
/** 本来就没有浏览器边框，用不着全屏按钮 */
export const bare = () => st.value.app;
/** 能直接点一下就全屏，且此刻还没有 */
export const canFull = () => scr.can && !st.value.on && !st.value.app;
export const fullLabel = () => st.value.on ? '退出全屏' : scr.ios ? '怎么全屏' : '全屏';

/** 切换全屏；切不了就告诉玩家别的办法。须在点击 / 按键里调用 */
export async function toggleFull(app: App) { app.audio.unlock(); if (await scr.toggle()) { app.audio.ui('click'); return; } app.audio.ui('open'); guide.value = true; }
/** 装上全屏与防放大。onleave：不是点按钮、而是被 Esc 或系统手势退出了全屏 */
export function installFull(app: App, onleave: () => void) {
  scr = createScreen({ stage: document.getElementById('game')!, onchange: s => { st.value = { on: s.on, app: s.app }; }, onleave }); st.value = { on: scr.on, app: scr.app };
  // F11 改用网页自己的全屏：短按 Esc 仍归游戏，不会一按就退出。玩家先用浏览器菜单进了全屏时不插手，让 F11 照常退出
  window.addEventListener('keydown', e => { if (!(e.code === 'F11' || (e.altKey && (e.code === 'Enter' || e.code === 'NumpadEnter'))) || e.ctrlKey || e.metaKey || !scr.can || scr.app) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) void toggleFull(app); }, true);
}
/** 全屏按钮；已经没有浏览器边框时不出现 */
export function FullBtn({ app, class: c, icon }: { app: App; class: string; /** 只要图标 */ icon?: boolean }) { if (st.value.app) return null; const l = fullLabel(); return <button class={c + ' on fbtn'} aria-label={l} onClick={() => void toggleFull(app)}><Ico id={st.value.on ? 'unfull' : 'full'} size={icon ? 19 : 17} w={2} />{!icon && <span>{l}</span>}</button>; }

/** 从主屏幕打开的说明。开着期间网址里挂着进度，关掉后不久取下 */
function Home({ app }: { app: App }) {
  const [r, set] = useState<{ ok: boolean; save?: string | null } | null>(null);
  useEffect(() => {
    let on = true; clearTimeout(dropT);
    void (async () => { const s = app.store; if (s.solo && app.playing) { const t = s.savedAt.peek(); app.send({ c: 'save' }); for (let i = 0; i < 20 && s.savedAt.peek() === t; i++) await new Promise(ok => setTimeout(ok, 100)); await new Promise(ok => setTimeout(ok, 150)); } const v = await carry(identity()); if (on) set(v); })();
    return () => { on = false; dropT = setTimeout(dropCarry, 120e3); };   // 有人会先关掉说明再去点分享
  }, []);
  const copy = async () => { const m = (await listSaves())[0], s = m && await getSave(m.id); if (s) await copyText(await pack(s), `已复制「${s.name}」`, '浏览器不让复制，请到「存档」里导出'); };
  return <><p>{scr.ipad ? 'iPad 浏览器的全屏带着一个关不掉的系统手势：手指往下滑就会退出，推摇杆很容易碰到。从主屏幕打开没有地址栏，也不会误退：' : 'iPhone 的浏览器不让网页直接全屏。从主屏幕打开没有地址栏，效果一样：'}</p>
    <ol class="steps">{wechat && <li>先点右上角「···」，选「在浏览器打开」</li>}<li>点浏览器的分享按钮 <Ico id="share" size={18} /><small>通常在地址栏旁边；新版 Safari 收在「···」里</small></li><li>往下找到「添加到主屏幕」，点「添加」<small>有「作为网页 App 打开」的开关就让它开着</small></li><li>以后从主屏幕上的「灵幻万界」图标进来</li></ol>
    <p class="mute">{!r ? '正在整理进度……' : !r.ok ? '这个浏览器带不走进度：单机存档请用「存档」里的导出与导入，联机请用「联机」里的身份码。' : r.save === null ? '联机身份会一起带过去。最近的存档太大，带不进图标：先复制存档文字，到那边的「存档 → 导入存档」里粘贴。' : r.save ? `最近的存档「${r.save}」和联机身份会一起带过去。万一打开后是从头开始，就复制存档文字，到那边的「存档 → 导入存档」里粘贴。` : '联机身份和去过的房间会一起带过去。'}</p>{r && r.save !== undefined && <Btn onClick={() => void copy()}><Ico id="copy" size={16} /> 复制存档文字</Btn>}</>;
}
let dropT: ReturnType<typeof setTimeout> | undefined;
export function FullGuide({ app }: { app: App }) {
  const on = guide.value, close = () => { guide.value = false; app.audio.ui('close'); };
  useEffect(() => { if (!on) return; const k = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); close(); }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); }, [on]);
  if (!on) return null;
  return <div class="sh-guide fguide on" onClick={close}><div class="card scroll" role="dialog" aria-label="全屏" onClick={e => e.stopPropagation()}><h3><Ico id="full" size={28} />{scr.ios && !scr.embedded ? '全屏玩' : '全屏'}</h3>
    {scr.embedded ? <><p>现在这个页面嵌在别的网页里，外层没有开放全屏。用浏览器直接打开下面的地址，就能全屏了：</p><p class="link">{__SINGLE__ ? SITE : location.origin + location.pathname}</p></> : scr.ios ? <Home app={app} /> : <p>{wechat ? '微信里不能全屏。点右上角「···」，选「在浏览器打开」，再点一次全屏。' : `这个浏览器没有允许网页全屏。${matchMedia('(pointer: coarse)').matches ? '可以换 Chrome 或系统自带的浏览器打开。' : '可以试试键盘上的 F11。'}`}</p>}
    <footer><Btn kind="pri" onClick={close}>知道了</Btn></footer></div></div>;
}
