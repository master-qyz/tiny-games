/** 工坊：配方、队列与成品；观星台另附科技图谱 */
import { useState } from 'preact/hooks';
import { getBuilding } from '../../../shared/data';
import { Panel, Tabs } from '../kit';
import { Empty, Over, type P, useEnt } from './live/core';
import { Recipes } from './live/workshop';
import { TechMap } from './tech';

export function StationPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), d = getBuilding(v?.def ?? ''), kind: string = data?.kind ?? (d?.func.t === 'station' ? d.func.kind : 'workbench');
  const lab = kind === 'research', [tab, setTab] = useState<'tech' | 'make'>('tech'), title = d?.name ?? '工坊';
  if (!v) return <Panel title={title} class="it-pop" width={430} onClose={close}><Empty icon="craft" title="工坊已不在此处">它或许被拆除，或你走得太远了。</Empty></Panel>;
  const tabs = lab && <Tabs items={[['tech', '参悟'], ['make', '撰制']]} value={tab} onChange={setTab} />;
  if (lab && tab === 'tech') return <><Panel title={title} class="ec p-tech p-station fullh" onClose={close} bodyClass="split" sub={<b class="gold">悟性 {app.store.profile.value?.insight ?? 0}</b>} tabs={tabs}><TechMap app={app} /></Panel><Over /></>;
  return <Recipes app={app} close={close} kind={kind} station={v} title={title} tabs={tabs} />;
}
