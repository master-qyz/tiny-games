// Titan 脚本入口。每条一个文件，登记在 set-a / set-b 里（两位作者各管一份，互不踩脚）。
import type { FightModule } from '../fight/api';
import { GIANTS_A } from './set-a';
import { GIANTS_B } from './set-b';
export const GIANT_MODULES: Record<string, () => FightModule> = { ...GIANTS_A, ...GIANTS_B };
/** Titan 的 id → 新的脚本实例；没有专门脚本的返回 null，按普通大鱼打 */
export const giantModule = (id: string): FightModule | null => GIANT_MODULES[id]?.() ?? null;
