/** 制作：手边 + 七步内的工坊 */
import { useState } from 'preact/hooks';
import { getRecipe } from '../../../shared/data';
import type { WearSlot } from '../../../shared/types';
import { wearOf } from '../../../shared/wear';
import { type P, useEnt } from './live/core';
import { nearStation, Recipes, tickNow, wearRecipe } from './live/workshop';

export function CraftPanel({ app, data, close }: P) {
  void tickNow();
  /* data.wear：去打造这一处，停在下一代那张上；data.recipe：停在这一张上 */ const [to] = useState(() => data?.wear ? wearRecipe(data.wear as WearSlot, app.store.profile.value?.wear ?? {}) : getRecipe(data?.recipe ?? '')), [kind, setKind] = useState<string>(to?.station ?? 'hand');
  const v = useEnt(app, kind === 'hand' ? undefined : nearStation(app, kind)?.id);
  return <Recipes app={app} close={close} kind={kind} station={v} focus={to?.id} part={data?.wear ?? (to && wearOf(to.out.id)?.slot)} switchKind={setKind} />;
}
