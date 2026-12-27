// Titan 身上打得动的部位叫什么。靶环长在身上（render/giants/targets.ts），界面只写名字与血量，两边不再各画一个框。
import { t } from '../i18n';
const NAME: Record<string, () => string> = {
  spine: () => t('Back Ridge'), fin: () => t('Fin|~fish fin'), lane: () => t('Moss Path'), eye: () => t('Eye'),
  gill: () => t('Gill'), vent: () => t('Vent'), jaw: () => t('Jaw'), heart: () => t('Heart'),
  lamp: () => t('Lure Lamp'), tooth: () => t('Tooth'), hail: () => t('Signal'), mouth: () => t('Mouth'),
  arch: () => t('Coil'), left: () => t('Left Coil'), right: () => t('Right Coil'), noose: () => t('Loop'), beard: () => t('Whisker'),
  dipper: () => t('Star'), wing: () => t('Star'), ferry: () => t('Star'), crack: () => t('Crack'), song: () => t('Song'), turn: () => t('Flank'),
};
/** Atlas 身上挂的八件东西，次序同 sim/giants/atlas.ts 的 ITEMS */
const ITEM: (() => string)[] = [() => t('String|~fishing line'), () => t('Rod Tip'), () => t('Hook|~fish hook'), () => t('Slipknot'), () => t('Lamp|~lighthouse lamp'), () => t('High Note'), () => t('Lullaby'), () => t('Dinner')];
/** 部位 id 去掉末尾的序号就是种类 */
export const partName = (id: string): string => { const m = /^([a-z]+)(\d*)$/i.exec(id); if (!m) return ''; return (m[1] === 'item' ? ITEM[Number(m[2])] : NAME[m[1]!])?.() ?? ''; };
