// 族类：名称、伙伴鱼出手（Crew 与随行）、鳞材料。基准每 6 秒出手一次，强度 ×(0.5+0.03·lv)×companion，声波影子（Echo）×0.5。
import type { Clan } from '../core/types';
import { t } from '../i18n';
export interface ClanDef { id: Clan; name: string; act: string; k: Record<string, number> }
export const CLANS: Record<Clan, ClanDef> = {
  silver: { id: 'silver', name: t('Silvers|~fish family'), act: 'Three quick bites', k: { bite: 0.25, n: 3 } },
  reef: { id: 'reef', name: t('Reef Kids|~fish family'), act: 'Blocks one Line hit of 10 or less', k: { guard: 10 } },
  hunter: { id: 'hunter', name: t('Hunters|~fish family'), act: 'One big bite, and leaves it Rattled', k: { bite: 1, bleed: 1 } },
  bill: { id: 'bill', name: t('Swords|~fish family'), act: 'A quick jab that hurts Guard', k: { bite: 0.5, posture: 6 } },
  eel: { id: 'eel', name: t('Eels|~fish family'), act: 'A zap that adds Charge', k: { charge: 2 } },
  ray: { id: 'ray', name: t('Rays|~fish family'), act: 'A wet hug that leaves it Tangled', k: { snare: 1 } },
  bottom: { id: 'bottom', name: t('Bottom Dwellers|~fish family'), act: 'Shoves it back 1 m and hurts Guard', k: { pull: 1, posture: 3 } },
  shell: { id: 'shell', name: t('Hard Shells|~fish family'), act: 'Blocks one Line hit of 15 or less', k: { guard: 15 } },
  ink: { id: 'ink', name: t('Inkers|~fish family'), act: 'A squirt of ink that leaves it Marked', k: { mark: 2 } },
  jelly: { id: 'jelly', name: t('Jellies|~fish family'), act: 'A light sting that makes it Dizzy', k: { drunk: 1 } },
  abyss: { id: 'abyss', name: t('Deep Ones|~fish family'), act: 'Flicks its light on. Stage Fright', k: { fear: 1 } },
  whale: { id: 'whale', name: t('Whales|~fish family'), act: 'One low note that gives you Hype and Line', k: { jin: 6, heal: 2 } },
  ancient: { id: 'ancient', name: t('Old Timers|~fish family'), act: 'A long stare that leaves it Winded', k: { weak: 1 } },
  spirit: { id: 'spirit', name: t('Oddballs|~fish family'), act: 'Copies the last Bandmate at 50% power', k: { echo: 0.5 } },
};
