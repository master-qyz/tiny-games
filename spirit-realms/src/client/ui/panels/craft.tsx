/** 制作：手边 + 七步内的工坊 */
import { useState } from 'preact/hooks';
import { getRecipe } from '../../../shared/data';
import { type P, useEnt } from './live/core';
import { nearStation, Recipes, tickNow } from './live/workshop';

export function CraftPanel({ app, data, close }: P) {
  void tickNow();
  const [kind, setKind] = useState<string>(getRecipe(data?.recipe ?? '')?.station ?? 'hand');
  const v = useEnt(app, kind === 'hand' ? undefined : nearStation(app, kind)?.id);
  return <Recipes app={app} close={close} kind={kind} station={v} focus={data?.recipe} switchKind={setKind} />;
}
