// 族类：名称、役鱼出手（百鳞流与随行）、鳞材料。基准每 6 秒出手一次，强度 ×(0.6+0.08·lv)×companion，鱼灵 ×0.5。
import type { Clan } from '../core/types';
export interface ClanDef { id: Clan; name: string; act: string; k: Record<string, number> }
export const CLANS: Record<Clan, ClanDef> = {
  silver: { id: 'silver', name: '银鳞', act: '连咬三下', k: { bite: 0.25, n: 3 } },
  reef: { id: 'reef', name: '礁鱼', act: '挡下一次不超过 10 的弦伤', k: { guard: 10 } },
  hunter: { id: 'hunter', name: '猎手', act: '重咬一口并流血', k: { bite: 1, bleed: 1 } },
  bill: { id: 'bill', name: '旗枪', act: '刺击，伤架势', k: { bite: 0.5, posture: 6 } },
  eel: { id: 'eel', name: '鳗', act: '放电，叠电荷', k: { charge: 2 } },
  ray: { id: 'ray', name: '鳐', act: '覆身，叠缚', k: { snare: 1 } },
  bottom: { id: 'bottom', name: '底栖', act: '往回顶一米，伤架势', k: { pull: 1, posture: 3 } },
  shell: { id: 'shell', name: '甲壳', act: '挡下一次不超过 15 的弦伤', k: { guard: 15 } },
  ink: { id: 'ink', name: '墨客', act: '喷墨，叠标记', k: { mark: 2 } },
  jelly: { id: 'jelly', name: '水母', act: '刺丝，叠醉', k: { drunk: 1 } },
  abyss: { id: 'abyss', name: '深渊', act: '亮灯，叠惧', k: { fear: 1 } },
  whale: { id: 'whale', name: '鲸', act: '低歌，回劲回弦韧', k: { jin: 6, heal: 2 } },
  ancient: { id: 'ancient', name: '古种', act: '威压，叠虚', k: { weak: 1 } },
  spirit: { id: 'spirit', name: '灵', act: '以五成威力重复上一条役鱼的动作', k: { echo: 0.5 } },
};
