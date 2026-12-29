import { addHate, provoke } from '../../sim/systems/ai/threat';
import { LOADOUT_SLOTS } from '../../shared/types';
import { ULT_STYLES, styleOf } from '../../shared/data/ult-styles';
import { commit } from '../../sim/systems/ai/loadout';
import { endUlt, maxSp } from '../../sim/combat/player';
import { uc } from '../../sim/combat/state';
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
    for (const sp of ['mossbun', 'pebblehog', 'dewmoth', 'magmole', 'sandviper', 'snowpaw', 'auroray', 'coralturtle', 'voltel', 'cloudsheep', 'galehawk', 'soulcat', 'gearmouse', 'swordspirit', 'voidmantis']) add(sp);
    svc.recompile(p); p.hp = p.stats.maxHp; p.sp = playerBase(lv).sp * (1 + (p.stats.mods.sp ?? 0)); p.ult = ULT_MAX;

    const field = game.worldOf(p); field.follow = TRIAL_FOLLOW; field.trialUlt = true;
    const targets = ['pebblehog', 'pebblehog', 'pebblehog', 'cindercub', 'cindercub', 'cindercub', 'pebblehog'].map((sp, i) => {
      const big = i === 6, cx = p.x + (big ? -12 : i < 3 ? 0 : 7), cz = p.z + (big ? 34 : i < 3 ? 12 : 23);
      const x = cx + (big ? 0 : (i % 3 - 1) * 1.8), z = cz - (!big && i % 3 === 1 ? 1 : 0);
      const spawn = () => {
        const b = svc.spawnBeast(field, sp, big ? 20 : i < 3 ? 16 : 17, x, z, { home: { x: cx, z: cz, r: big ? 1 : 4 }, scale: big ? 2.5 : 1 });
        b.hp = b.stats.maxHp = b.base.maxHp = big ? 240000 : 75000;
        b.atkMul = .13; return b;
      };
      return { spawn, beast: spawn(), wait: 5, cx, cz, big };
    });
    // 触地时惊动近处一群，不必贴脸起手。另一群和远处的大个子留给玩家自己引。
    game.bus.on('cast', ({ w, key }) => {
      if (w !== field || key !== 'ult') return;
      for (const { beast, cx, cz, big } of targets) if (!big && !beast.dead && Math.hypot(p.x - cx, p.z - cz) < 15) {
        addHate(beast, p, 1); provoke(w, beast);
      }
    });
    let refill = 0;
    game.systems = [...game.systems, { id: 'trial', tick(w, dt) {
      if (w === field && w.players.has(p.id)) {
        if (p.ultOn) refill = 3;
        else if (refill > 0 && (refill -= dt) <= 0) p.ult = ULT_MAX;
      }
      if (w === field) for (const [i, t] of targets.entries()) {
        if (!w.ents.has(t.beast.id) && (t.wait -= dt) <= 0) { t.beast = t.spawn(); t.wait = 5; }
        if (t.big) continue;
        // 闲时轮流向组心靠拢、散开，开打后交给原有追击和受击逻辑。
        const wide = (Math.floor(w.time / 6) + Math.floor(i / 3)) % 2;
        t.beast.home.r = wide ? 2 : .8;
        t.beast.home.x = t.cx + (i % 3 - 1) * (wide ? 3.6 : .7);
      }
    } }];
  });
  return game;
}

export function switchStyle(game: Game) {
  const p = game.players.get('solo');
  if (!p || !game.opts.solo || !p.hp || p.downed !== undefined) return;
  const w = game.worldOf(p); if (!w.trialUlt) return;
  const lo = p.save.presets[p.save.preset], before = { ...lo };
  const now = styleOf(p.compiled.skills.armor?.species ?? p.compiled.ult?.lead);
  const sp = { nine: 'skyqilin', mark: 'swordspirit', recall: 'leafox' }[now];
  const uid = p.save.beasts.find(b => b.sp === sp)?.uid; if (!uid) return;
  if (p.ultOn) endUlt(w, p);
  const from = LOADOUT_SLOTS.find(s => lo[s] === uid);
  if (from) lo[from] = lo.armor;
  lo.armor = uid;
  commit(p, w, before, false);
  const s = uc(p); s.queue = undefined; s.busy = 0; s.castId++;
  p.cds = {}; p.ult = ULT_MAX; p.sp = maxSp(p); p.hp = p.stats.maxHp;
  const style = ULT_STYLES[styleOf(sp)]; svc.toast(p, style.name + ' · ' + style.line);
}
