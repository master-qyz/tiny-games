// Titan 身上打得动的部位叫什么。靶环长在身上（render/giants/targets.ts），界面只写名字与血量，两边不再各画一个框。
import { t } from '../i18n';
import { ITEMS } from '../sim/giants/atlas';
const NAME: Record<string, () => string> = {
  spine: () => t('Back Ridge'), fin: () => t('Fin|~fish fin'), lane: () => t('Moss Path'), eye: () => t('Eye'),
  gill: () => t('Gill'), vent: () => t('Vent'), jaw: () => t('Jaw'), heart: () => t('Heart'),
  lamp: () => t('Lure Lamp'), tooth: () => t('Tooth'), hail: () => t('Signal'), mouth: () => t('Mouth'),
  arch: () => t('Coil'), left: () => t('Left Coil'), right: () => t('Right Coil'), noose: () => t('Loop'), beard: () => t('Whisker'),
  dipper: () => t('Star'), wing: () => t('Star'), ferry: () => t('Star'), crack: () => t('Crack'), song: () => t('Song'), turn: () => t('Flank'),
};
/** 部位 id 去掉末尾的序号就是种类；Atlas 的八件东西各有名字 */
export const partName = (id: string): string => { const m = /^([a-z]+)(\d*)$/i.exec(id); if (!m) return ''; if (m[1] === 'item') return t(ITEMS[Number(m[2])] ?? ''); return NAME[m[1]!]?.() ?? ''; };
