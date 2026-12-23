/** 灵兽头像 / 幻化装备缩略图 -> dataURL（离屏渲染，带缓存，异步逐个生成）。占位 */
import type { ActiveSlot } from '../../shared/types';
export const beastPortrait = async (_sp: string, _shiny?: boolean): Promise<string> => '';
export const gearPortrait = async (_sp: string, _slot: ActiveSlot, _shiny?: boolean): Promise<string> => '';
