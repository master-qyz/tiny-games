/** 只由单机宿主创建。试玩的规则不进存档、命令或共享系统表。 */
import { ULT_MAX } from '../../shared/constants';
import { playerBase } from '../../shared/formulas';
import { armId, garbOf, tierAt } from '../../shared/wear';
import { Game, newSave } from '../../sim/game';
import { svc } from '../../sim/services';
import { put } from '../../sim/systems/progress/bag';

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
    s.presets[0] = { armor: add('leafox'), weapon: add('cindercub'), wing: add('galehawk'), relic: add('frostowl'), core: add('skyqilin') };
    for (const sp of ['mossbun', 'pebblehog', 'dewmoth', 'magmole', 'sandviper', 'snowpaw', 'auroray', 'coralturtle', 'voltel', 'cloudsheep', 'starbeetle', 'soulcat']) add(sp);
    svc.recompile(p); p.hp = p.stats.maxHp; p.sp = playerBase(lv).sp * (1 + (p.stats.mods.sp ?? 0)); p.ult = ULT_MAX;

    const field = game.worldOf(p), targets = ['pebblehog', 'cindercub', 'pebblehog'].map((sp, i) => {
      const x = p.x + (i - 1) * 8, z = p.z + 23;
      const spawn = () => svc.spawnBeast(field, sp, 16, x, z, { home: { x, z, r: 5 } });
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
