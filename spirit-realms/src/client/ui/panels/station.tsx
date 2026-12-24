/** 工坊：队列、成品、配方；观星台另附科技图谱 */
import { useState } from 'preact/hooks';
import { getBuilding } from '../../../shared/data';
import { Panel, Tabs } from '../kit';
import { Empty, Over, type P, useEnt } from './live/core';
import { Queue, Recipes, StationState } from './live/workshop';
import { TechMap } from './tech';

export function StationPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), d = getBuilding(v?.def ?? ''), kind: string = data?.kind ?? (d?.func.t === 'station' ? d.func.kind : 'workbench'), lab = kind === 'research', [tab, setTab] = useState<'tech' | 'make'>('tech'), make = !lab || tab === 'make';
  return <><Panel title={d?.name ?? '工坊'} class="ec p-craft fullh" onClose={close} bodyClass="split" sub={v && make ? <StationState v={v} /> : lab ? <b class="gold">悟性 {app.store.profile.value?.insight ?? 0}</b> : undefined} tabs={lab ? <Tabs items={[['tech', '参悟'], ['make', '撰制']]} value={tab} onChange={setTab} /> : undefined}>
    {!v ? <Empty icon="craft" title="工坊已不在此处">它或许被拆除，或你走得太远了。</Empty> : make ? <div class="craft"><div class="split in"><Recipes app={app} kind={kind} station={v} /></div><Queue app={app} v={v} /></div> : <TechMap app={app} />}
  </Panel><Over /></>;
}
