/** 游戏内 HUD 总装：四角 + 顶部中央 + 底部中央，中心只留准星与短提示。 */
import './hud.css';
import './phone.css';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import { cx, Keycap } from '../kit';
import { canFull, FullBtn } from '../full';
import { Ico } from '../icons';
import { compact, portrait, route, touch, vh, vw } from '../local';
import { Allies, BuffRow, Vitals } from './vitals';
import { Formation, Hotbar, TouchPad } from './skills';
import { Minimap } from './minimap';
import { Crosshair, Pins, Prompt } from './center';
import { Chat, Discoveries, Loots, Slumber, Status, Toasts } from './feed';
import { Tracker } from './quest';
import { Debut, staging } from './debut';
import { EmoteBar } from './signal';
import { EnemyBar, BossBar, Edges, Leaving, LobbyBar, RealmSide, RealmTop } from './top';

const DOCK: [PanelId, string, string, string][] = [
  ['bag', 'bag', '行囊', 'Tab'], ['craft', 'craft', '制作', 'C'], ['build', 'build', '营造', 'B'], ['array', 'array', '灵阵', 'K'], ['beasts', 'paw', '灵兽', 'O'], ['menu', 'more', '更多', 'Esc'],
];
/** 常用功能一直摆着，点一下就开，不必先展开菜单 */
function Dock({ app }: { app: App }) {
  return <nav class="dock" aria-label="常用功能">{DOCK.map(([id, ic, name, key]) => <button key={id} class="on" aria-label={name} onClick={() => app.ui.open(id)}>
    <i><Ico id={ic} />{id === 'menu' && app.store.quests.value.active.some(x => x.done) && <em />}</i><span class="outline">{!touch.value && <Keycap k={key} />}{name}</span>
  </button>)}</nav>;
}

export function Hud({ app }: { app: App }) {
  const down = app.store.vit.value?.downed !== undefined, tch = touch.value, busy = !!route.value;
  const w = vw.value, h = vh.value, port = h > w, slab = Math.min(w, h) >= 600 && !portrait.value;   // 触屏排法只分竖握与否、平板与否
  const zoom = tch ? 1 : Math.max(.6, Math.min(h / 1080, w / 1400));
  return <div class={cx('hud', compact.value && 'compact', portrait.value && 'tall', tch && 'touch', tch && port && 'port', tch && slab && 'slab', busy && 'busy', staging.value && 'stage', !!app.ctl.hud.build.value && 'building', !!app.store.realm.value && 'inrealm')}>
    <Edges app={app} /><Pins app={app} />{!down && <Crosshair app={app} />}
    <div class="hud-layout" style={{ zoom }}>
      {!down && <Prompt app={app} />}<Leaving app={app} />
      <div class="h-tl"><Vitals app={app} />{tch && <Tracker app={app} />}<BuffRow app={app} /><Allies app={app} />{!tch && <Discoveries app={app} species />}</div>
      <div class="h-tr"><Minimap app={app} />{!tch && <Tracker app={app} />}<Status app={app} /><RealmSide app={app} />{tch && canFull() && <FullBtn app={app} class="fs" icon />}</div>
      {!busy && <Dock app={app} />}
      <div class="h-tc"><RealmTop app={app} /><BossBar app={app} /><EnemyBar app={app} /><LobbyBar app={app} /></div>
      <div class="h-bl"><Chat app={app} /><Loots /><Hotbar app={app} /></div>
      <EmoteBar app={app} />
      {!down && (tch ? <TouchPad app={app} /> : <Formation app={app} />)}
      <Discoveries app={app} species={tch ? undefined : false} />
    </div>
    <Debut app={app} /><Slumber app={app} />
  </div>;
}
export { Toasts };
