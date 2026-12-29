/** 只由单机宿主创建。试玩的规则不进存档、命令或共享系统表。 */
import { FORMS } from '../../shared/data/forms';
import type { FollowRules } from '../../sim/combat/follow';
import { ULT_MAX } from '../../shared/constants';
import { playerBase } from '../../shared/formulas';
import { armId, garbOf, tierAt } from '../../shared/wear';
import { Game, newSave } from '../../sim/game';
import { svc } from '../../sim/services';
import { put } from '../../sim/systems/progress/bag';

// 额外直伤倍率，遁和攻击甲只补漏，持续甲另按余力反震。
export const TRIAL_FOLLOW: FollowRules = {
  forms: FORMS,
  wing:   { attack: 0.8, jump: 0.3, dodge: 0.35 },
  armor:  { attack: 0.9, jump: 1.1, dodge: 0.8 },
  weapon: { attack: 2.75, jump: 2.65, dodge: 2.15 },
  relic:  { attack: 2.65, jump: 2.5, dodge: 2.35 },
};

export function trialGame() {
  const save = newSave('trial', '试玩变身', 42);
  save.time = 0.42; save.tech = ['rune2', 'rune3', 'rune4', 'core', 'ascend'];
  const game = new Game(save, { solo: true });
  game.bus.on('join', ({ p }) => {
    const s = p.save, lv = s.lv = 20, tier = tierAt(lv);
    s.wear = { ...garbOf(tier), hand: armId('sword', tier) };
    for (const arm of ['spear', 'bow', 'hammer'] as const) put(s.bag, armId(arm, tier), 1);
    const add = (sp: string) => {
      const b = svc.newInst(sp, lv, { shiny: false, traits: [] });
      s.beasts.push(b); s.codex[sp] = { seen: true, caught: 1, forms: [] }; return b.uid;
    };
    s.presets[0] = { armor: add('leafox'), weapon: add('cindercub'), wing: add('starbeetle'), relic: add('frostowl'), core: add('skyqilin') };
    for (const sp of ['mossbun', 'pebblehog', 'dewmoth', 'magmole', 'sandviper', 'snowpaw', 'auroray', 'coralturtle', 'voltel', 'cloudsheep', 'galehawk', 'soulcat', 'gearmouse', 'magnetoad', 'voidmantis']) add(sp);
    svc.recompile(p); p.hp = p.stats.maxHp; p.sp = playerBase(lv).sp * (1 + (p.stats.mods.sp ?? 0)); p.ult = ULT_MAX;

    const field = game.worldOf(p); field.follow = TRIAL_FOLLOW;
    const targets = ['pebblehog', 'cindercub', 'pebblehog', 'cindercub', 'pebblehog', 'cindercub'].map((sp, i) => {
      const x = p.x + (i % 3 - 1) * 2.8 + (i < 3 ? 0 : 6), z = p.z + (i < 3 ? 14 : 24) - (i % 3 === 1 ? 2 : 0);
      const spawn = () => {
        const b = svc.spawnBeast(field, sp, i < 3 ? 16 : 17, x, z, { home: { x, z, r: 2 } });
        b.hp = b.stats.maxHp = b.base.maxHp *= 4; return b;
      };
      return { spawn, beast: spawn(), wait: 5 };
    });
    let refill = 0;
    game.systems = [...game.systems, { id: 'trial', tick(w, dt) {
      if (w.players.has(p.id)) {
        if (p.ultOn) refill = 3;
        else if (refill > 0 && (refill -= dt) <= 0) p.ult = ULT_MAX;
      }
      if (w === field) for (const t of targets) if (!w.ents.has(t.beast.id) && (t.wait -= dt) <= 0) { t.beast = t.spawn(); t.wait = 5; }
    } }];
  });
  return game;
}
