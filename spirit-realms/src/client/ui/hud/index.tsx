/** 游戏内 HUD 总装：四角 + 顶部中央 + 底部中央，中心只留准星与短提示。 */
import './hud.css';
import './phone.css';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import { cx } from '../kit';
import { canFull, FullBtn } from '../full';
import { Ico } from '../icons';
import { chatOpen, compact, phone, portrait, route, touch } from '../local';
import { Allies, BuffRow, Vitals } from './vitals';
import { Formation, Hotbar, TouchPad } from './skills';
import { Minimap } from './minimap';
import { Crosshair, Pins, Prompt } from './center';
import { Chat, Discoveries, Loots, Slumber, Status, Toasts } from './feed';
import { Coach, Tracker } from './quest';
import { Debut, staging } from './debut';
import { EmoteBar } from './signal';
import { BossBar, Edges, Leaving, LobbyBar, RealmSide, RealmTop } from './top';

const DOCK: [PanelId | 'chat', string, string][] = [['bag', 'bag', '行囊'], ['array', 'array', '灵阵'], ['craft', 'craft', '制作'], ['build', 'build', '营造'], ['quests', 'quests', '任务'], ['chat', 'chat', '聊天'], ['menu', 'menu', '更多']];
/** 这些界面自成一屏，HUD 退场 */
const HUSH = new Set<string>(['dialog', 'map', 'menu', 'realmEnd', 'death']);
/** 手机上只留这几枚，其余在「更多」里；联机时加上聊天 */
const FEW = new Set<string>(['bag', 'array', 'build', 'menu']);
/** 触屏的面板入口条 */
function Dock({ app }: { app: App }) { const l = phone.value ? DOCK.filter(([id]) => FEW.has(id) || (id === 'chat' && !app.store.solo)) : DOCK; return <nav class="dock on">{l.map(([id, ic, n]) => <button key={id} aria-label={n} onClick={() => id === 'chat' ? (chatOpen.value = !chatOpen.value) : app.ui.open(id)}><Ico id={ic} size={20} /><span>{n}</span></button>)}</nav>; }
export function Hud({ app }: { app: App }) {
  const down = app.store.vit.value?.downed !== undefined, tch = touch.value;
  return <div class={cx('hud', compact.value && 'compact', portrait.value && 'tall', tch && 'touch', !!route.value && 'busy', staging.value && 'stage', HUSH.has(route.value?.id ?? '') && 'hush', !!app.ctl.hud.build.value && 'building', !!app.store.realm.value && 'inrealm')}>
    <Edges app={app} /><Pins app={app} />{!down && <><Crosshair app={app} /><Prompt app={app} /></>}<Leaving app={app} />
    <div class="h-tl"><Vitals app={app} /><BuffRow app={app} /><Allies app={app} />{!down && <Coach app={app} />}{!compact.value && <Discoveries app={app} species />}{compact.value && <Chat app={app} />}</div>
    <div class="h-tr"><Minimap app={app} /><Status app={app} /><RealmSide app={app} /><Tracker app={app} />{tch && canFull() && <FullBtn app={app} class="fs" icon />}</div>
    <div class="h-tc"><RealmTop app={app} /><BossBar app={app} /><LobbyBar app={app} /></div>
    {!compact.value && <div class="h-bl"><Chat app={app} /></div>}<Loots />
    <div class="h-bc" style={{ '--dk': app.store.solo ? 4 : 5 }}><EmoteBar app={app} /><Hotbar app={app} />{tch && <Dock app={app} />}</div>
    {!down && (tch ? <TouchPad app={app} /> : <Formation app={app} />)}
    <Discoveries app={app} species={compact.value ? undefined : false} /><Debut app={app} /><Slumber app={app} />
  </div>;
}
export { Toasts };
