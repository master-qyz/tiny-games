/** 制作：手边 + 七步内的工坊。左侧选地点，中间选配方，右侧看用料 */
import { useState } from 'preact/hooks';
import { getBuilding, getTech, RECIPES } from '../../../shared/data';
import { Btn, cx, Panel } from '../kit';
import { Ico } from '../icons';
import { Over, type P, STATION, useEnt } from './live/core';
import { BldPic } from './live/thumb';
import { nearStation, Queue, Recipes, type StData, tickNow } from './live/workshop';

export function CraftPanel({ app, data, close }: P) {
  void tickNow(); const kinds = ['hand', ...Object.keys(STATION)], at = Object.fromEntries(kinds.map(k => [k, k === 'hand' ? undefined : nearStation(app, k)])), [kind, setKind] = useState<string>(data?.recipe ? RECIPES.find(r => r.id === data.recipe)?.station ?? 'hand' : 'hand'), v = useEnt(app, at[kind]?.id), here = kind === 'hand' || !!v, done = app.store.progress.value.tech, b = kind === 'hand' ? undefined : getBuilding(v?.def ?? STATION[kind].bld), known = !b?.tech || done.includes(b.tech);
  return <><Panel title="制作" class="ec p-craft fullh" onClose={close} bodyClass="split" sub={app.store.realm.value ? '秘境之中只能就地手作' : undefined}>
    <nav class="rail scroll">{kinds.map(k => { const s = at[k], d = s?.data as StData | undefined, n = d?.out?.length ?? 0, tech = k === 'hand' ? undefined : getBuilding(STATION[k].bld)?.tech, lk = !!tech && !done.includes(tech); return <button key={k} class={cx(kind === k && 'act', k !== 'hand' && !s && 'far')} onClick={() => setKind(k)}>{k === 'hand' ? <span class="pic"><Ico id="hand" size={26} /></span> : <span class="pic"><BldPic id={s?.def ?? STATION[k].bld} size={40} /></span>}<span><b>{k === 'hand' ? '徒手' : STATION[k].name}</b><em>{k === 'hand' ? '随处可作' : s ? d?.queue?.length ? '忙碌中' : '近在手边' : lk ? '未参悟' : '不在附近'}</em></span>{n > 0 && <i class="num">{n}</i>}</button>; })}</nav>
    <div class="craft">
      {!here && b && <div class="far-note"><Ico id="build" size={18} /><span>{known ? <>附近没有「{b.name}」。可先看看配方，走近工坊后再开工。</> : <>「{b.name}」需先参悟「{getTech(b.tech!)?.name}」。</>}</span><Btn sm onClick={() => app.ui.open(known ? 'build' : 'tech', known ? { focus: b.id } : { focus: b.tech })}>{known ? '前去营造' : '前往参悟'}</Btn></div>}
      <div class="split in"><Recipes app={app} kind={kind} station={v} focus={data?.recipe} /></div>
      {v && <Queue app={app} v={v} />}
    </div>
  </Panel><Over /></>;
}

