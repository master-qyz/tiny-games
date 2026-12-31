import { Game, newSave } from '../../sim/game';
import { ACTIVE_SLOTS, type ActiveSlot } from '../../shared/types';
import { Rng } from '../../shared/math';
import { getBuilding } from '../../shared/data';
import { armId, garbOf, tierAt } from '../../shared/wear';
import { svc } from '../../sim/services';
import { maxSp } from '../../sim/combat/player';
import { hold, settle, trialInst, lightPart } from '../../sim/systems/attach';
import { getHost, hosts, knock, putDown } from '../../sim/systems/attach-home';
import { addPlot, sow } from '../../sim/systems/home/plots';
import { addBld, removeBld } from '../../sim/systems/home/structure';
import { gatherSystem } from '../../sim/systems/gather';
import { place } from '../../sim/systems/progress/move';
import { ATTACH } from '../../shared/data/attach';
import { TOUR, type BeatId } from '../../shared/data/attach-tour';
import { markLife } from '../../sim/combat/react';
import { clearForms } from '../../sim/combat/stance';
import { cs, later, resetUnit } from '../../sim/combat/state';
import { produced, remember } from '../../sim/systems/array';
import type { BldEnt, NodeEnt, RaiderEnt } from '../../sim/ents';

export function attachTrial(seed = Math.floor(Math.random() * 2 ** 32)) {
  const save = newSave('attach', '灵兽小院', 42); save.time = .42;
  const game = new Game(save, { solo: true, attach: true });
  // 保留出生地的平地和物理地形，整张场不铺资源点、传送门，也不刷野。
  game.systems = game.systems.filter(s => !['spawn', 'worlds', 'gather'].includes(s.id));
  game.systems.push({ id: 'trialRegrow', tick: gatherSystem.tick });
  game.world('verdant').rng = new Rng(seed);
  game.bus.on('join', ({ p }) => {
    const s = p.save, lv = s.lv = 20, tier = tierAt(lv), w = game.worldOf(p);
    s.wear = { ...garbOf(tier), hand: armId('bow', tier) };
    const add = (sp: string) => {
      const b = trialInst(sp, lv); s.beasts.push(b);
      s.codex[sp] = { seen: true, caught: 1, forms: [] }; return b;
    };
    s.presets[0] = { weapon: add('galehawk').uid, armor: add('icicrab').uid, wing: add('snowpaw').uid, relic: add('starbeetle').uid };
    const a = p.attach!;
    function give(sp: string) {
      if (a.hand.some(r => r.sp === sp)) return;
      const { uid } = add(sp); a.hand.push({ uid, sp }); a.palm ??= uid;
    }
    give('dewmoth');
    svc.recompile(p); p.hp = p.stats.maxHp; p.sp = maxSp(p);

    const cx = Math.round(p.x), cz = Math.round(p.z) - 10;
    w.state.yard = { x: cx, z: cz };
    place(w, p, cx - .65, cz - 1.43); p.rot = -1.04;
    function build(id: string, dx: number, dz: number) {
      const x = cx + dx, z = cz + dz;
      return addBld(w, getBuilding(id)!, { x, y: w.ground(x, z), z, rot: 0 }, { owner: p.pid, data: { world: true } });
    }
    function bed(crop: string, dx: number, dz: number, rows = 3) {
      const field = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < rows; j++) {
        const x = cx + dx + i, z = cz + dz + j, e = addPlot(w, x, w.ground(x, z), z, p.pid);
        e.data = { _seed: crop }; sow(w, e, crop); e.growth = (i + j) % 2 ? .52 : 1; e.water = .45;
        field.push(e);
      }
      return field;
    }
    const well = build('well', -2.35, -.43), wheat = bed('wheat', -.48, .9, 2);
    well.data._lesson = true;
    for (const e of wheat) { e.growth = .33; e.water = 0; e.data!._lesson = true; e.data!.wheat = 'dry'; }
    let lamp: BldEnt | undefined, dummy: BldEnt | undefined, gong: BldEnt | undefined, guard: RaiderEnt | undefined;
    let since = w.time;
    const range = -.24;
    function step(id: BeatId, target?: { id: number }) {
      a.tour = id; a.point = target?.id; since = w.time;
    }
    step('wellPut', well);
    function spawn(x: number, z: number) {
      const u = guard = svc.spawnRaider(w, 'guard', lv, x, z); u.rot = Math.atan2(p.x - x, p.z - z);
      a.aim = { id: u.id, uid: u.guard!.parts[0].uid, auto: true };
      return u;
    }
    let corner: BldEnt | undefined, stone: BldEnt, straw: BldEnt, ore: NodeEnt, tree: NodeEnt;
    const spot = { x: cx - 5.85, z: cz - .65 }, landing = { x: cx - 7.95, z: cz - 1.85 };
    const inside = () => Math.hypot(p.x - spot.x, p.z - spot.z) <= 1.12;
    const site = ({ x, z }: typeof spot) => ({ x, y: w.terrain.height(x, z), z });
    function courtyard(skip: boolean) {
      if (guard) {
        // 院子和靶场共用一张地形，别让收尾的冰墙挡住落点，或让余火替玩家提前完成目标。
        const st = cs(w);
        for (const group of [st.projs, st.zones, st.beams, st.orbits, st.traps, st.walls]) {
          for (const o of group) {
            const wall = w.get(o.id); if (wall?.kind === 'wall') w.remove(wall);
            w.fx({ f: 'end', id: o.id }, p.x, p.z);
          }
          group.length = 0;
        }
        for (const id of [...st.platforms, ...st.summons]) {
          const e = w.get(id); if (e) w.remove(e);
        }
        st.platforms.length = st.summons.length = 0;
        st.delays = st.delays.filter(d => d.owner !== p && d.owner !== guard);
        clearForms(w, p); resetUnit(p);
        p.statuses = []; p.buffs = []; p.gauges = {}; p.shield = 0; p.animLock = 0;
        svc.refreshStats(p);
      }
      if (skip && (guard || dummy)) { place(w, p, cx, cz - 4.5); p.rot = 0; }
      if (dummy) removeBld(w, dummy, null);
      if (skip && guard) w.remove(guard);
      a.aim = a.autoCast = undefined; a.primed = false;
      p.lastHurt = p.lastCombat = -99; p.hp = p.stats.maxHp; p.sp = maxSp(p); p.cds = {};
      lamp ??= build('lamp_paper', 3.2, 2.1);
      // 第一场的三只永远留下，不计入之后几场的临时战利品上限。
      for (const r of a.hand) if (r.loose) {
        delete r.loose;
        s.beasts.push({ ...trialInst(r.sp, lv), uid: r.uid });
        s.codex[r.sp] = { seen: true, caught: 1, forms: [] };
      }
      for (const sp of ['voltel', 'leafox', 'cindercub', 'magnetoad', 'pebblehog']) give(sp);
      game.dirty(p, 'beasts', 'codex');
      const order = ['dewmoth', 'voltel', 'cindercub', 'pebblehog', 'leafox', 'magnetoad'];
      a.hand.sort((l, r) => order.indexOf(l.sp) - order.indexOf(r.sp));
      if (skip) return;
      place(w, p, cx - 5, cz - 6.9); p.rot = 0;
      straw = build('scarecrow', -2.26, -5.75); stone = build('lamp_stone', -7.72, -5.75);
      ore = svc.spawnNode(w, 'ore_copper', cx - 4.05, cz - 3.7)!;
      straw.data._lesson = stone.data._lesson = true;
      straw.data._target = stone.data._target = ore.id;
      a.palm = a.hand.find(r => r.sp === 'pebblehog')!.uid;
      a.site = site(ore); step('ownPut', straw);
    }
    function free() {
      if (a.tour === 'free') return;
      if (!stone) courtyard(true);
      if (a.carrying) putDown(w, p);
      a.site = a.inRing = undefined;
      step('free');
      straw ??= build('scarecrow', -2.26, -5.75);
      stone ??= build('lamp_stone', -7.72, -5.75);
      delete straw.data._target; delete stone.data._target;
      for (const e of [well, lamp!, straw, stone]) {
        delete e.data._lesson; e.data._idle = w.time + ATTACH.idle;
      }
      for (const e of wheat) {
        delete e.data!._lesson;
        if (e.data!.wheat !== 'purple') { delete e.data!.wheat; w.touch(e); }
      }
      corner = build('scarecrow', -4.72, 3.35); build('lamp_stone', 9, 4); build('lamp_paper', 6, 6);
      // 头一样照着卡做：要用的那只先回到手上，箭头指着稻子边上的草人，两只都放进去才收走。
      a.point = corner.id; a.need = 'cindercub'; hold(w, p, a.hand.find(r => r.sp === 'cindercub')!.uid);
      gong = build('brazier', 1, 5); gong.data.gong = true; w.touch(gong);
      later(w, .7, () => {
        bed('rice', -8, 2.65); bed('pumpkin', 5, .2); build('chest_wood', -3.7, -2.5);
      });
      later(w, 1.4, () => {
        ore ??= svc.spawnNode(w, 'ore_copper', cx - 4.05, cz - 3.7)!;
        const iron = svc.spawnNode(w, 'ore_darkiron', cx - 5, cz - 4.9)!, rock = svc.spawnNode(w, 'rock_blue', cx - 6, cz - 3.9)!;
        tree ??= svc.spawnNode(w, 'tree_green', cx - 8.4, cz - .33, { scale: .75 })!;
        for (const e of [ore, iron, rock, tree, svc.spawnNode(w, 'tree_green', cx + 8, cz - 4)!]) {
          e.quick = 12 / e.def.respawn;
          if (!e.hp) e.respawnAt = w.time + (e === tree ? e.def.respawn : 12);
        }
        for (const dx of [9, 11]) {
          const x = cx + dx, z = cz + 1;
          svc.spawnBeast(w, 'mossbun', 10, x, z, { mode: 'ranch', home: { x, z, r: 1 } });
        }
      });
    }
    game.on('tourSkip', free);
    game.systems.push({ id: 'tour', tick(field) {
      if (field !== w) return;
      if (a.tour === 'free') {
        const l = corner && hosts(corner); if (!l) return;
        a.need = l.some(r => r.sp === 'cindercub') ? 'dewmoth' : 'cindercub';
        if (a.earned?.includes('firerice') || l.length > 1) a.point = a.need = corner = undefined;
        return;
      }
      save.time = .42;
      const elapsed = w.time - since + 1e-6;
      switch (a.tour) {
        case 'wellPut':
          if (hosts(well).length) step('wellLook');
          break;
        case 'wellLook':
          if (elapsed >= .7 && wheat[0].data!.wheat === 'dry') for (const e of wheat) {
            e.water = 1; e.growth = .84; e.data!.wheat = 'green'; w.touch(e);
          }
          if (elapsed >= TOUR.wellLook.look) {
            lamp = build('lamp_paper', 3.2, 2.1); lamp.data._lesson = true;
            give('voltel'); step('lampPut', lamp);
          }
          break;
        case 'lampPut':
          if (hosts(lamp!).length) step('lampLook');
          break;
        case 'lampLook':
          // 即便玩家看风景等到水印消退，接力井也已经重新浇透了整畦。
          if (elapsed >= 1 && wheat[0].data!.wheat !== 'purple') {
            for (const e of wheat) {
              e.data!.wheat = 'purple'; e.water = e.growth = 1;
              remember(e, [{ sp: 'voltel', perch: 'lamp_paper' }, { sp: 'dewmoth', perch: 'well' }], ['thunder', 'water']); w.touch(e);
            }
            produced(w, wheat[0], 'thunderwheat');
          }
          if (elapsed >= TOUR.lampLook.look) {
            // 站到灯后空地的射线起点。直接从麦田里射，矮机位的镜头和托起的手都会埋进麦穗。
            place(w, p, cx + 7.6, cz + 7.45); p.rot = range;
            dummy = build('dummy', p.x - cx + 6.5 * Math.sin(range), p.z - cz + 6.5 * Math.cos(range)); step('shotPlain', dummy);
          }
          break;
        case 'shotPlain':
          if (p.cds.weapon) { p.cds.weapon = 0; give('leafox'); step('shotPut', dummy); }
          break;
        case 'shotPut':
          if (a.on.weapon?.length) step('shotLook');
          break;
        case 'shotLook':
          if (elapsed >= TOUR.shotLook.look) {
            removeBld(w, dummy!, null); dummy = undefined; p.cds = {};
            const u = spawn(p.x + 4.7 * Math.sin(range), p.z + 4.7 * Math.cos(range));
            step('robHit', u); lightPart(w, u, u.guard!.parts[0].uid); u.guard!.until = Infinity;
          }
          break;
        case 'robUse':
          if (Object.values(a.on).some(l => l.some(r => r.loose))) {
            step('robRest', guard);
            if (guard?.guard) guard.guard.beat = w.time + 3;
          }
          break;
        case 'robRest':
          if (!a.aim) courtyard(false);
          break;
        case 'ownPut':
          if (hosts(straw).length) a.palm = undefined;
          if (ore.hp < ore.def.hp) step('ownPick');
          break;
        case 'ownPick':
          if (a.palm) step('ownFire', stone);
          break;
        case 'ownFire':
          if (hosts(stone).length) a.palm = undefined;
          if (!ore.hp) step('ownLook');
          break;
        case 'ownLook':
          if (elapsed >= TOUR.ownLook.look) {
            tree = svc.spawnNode(w, 'tree_green', cx - 8.4, cz - .33, { scale: .75 })!;
            stone.data._target = tree.id; a.site = undefined; step('moveUp', stone);
          }
          break;
        case 'moveUp':
          if (a.carrying) { a.site = site(spot); step('moveDown'); }
          break;
        case 'moveDown':
          a.inRing = inside();
          if (!a.carrying && !tree.hp) { a.inRing = undefined; a.site = site(tree); step('moveLook'); }
          break;
        case 'moveLook':
          if (elapsed >= TOUR.moveLook.look) free();
          break;
      }
    } });
    const before = game.before;
    game.before = (q, c, field) => {
      if (a.tour !== 'free') {
        if (c.c === 'palm' && a.tour === 'ownPick' && a.hand.some(r => r.uid === c.uid && r.sp === 'cindercub')) return false;
        if (c.c === 'carry' && a.tour === 'moveUp' && c.id === stone.id) return false;
        if (c.c === 'place') {
          if (a.tour === 'moveDown' && a.carrying && inside()) {
            // 树本身没有木印。只给这棵教学树补上，仍走灯的命中、燎原和采集掉落。
            putDown(w, p, landing.x, landing.z);
            markLife(w, null, tree, 'wood', svc.makeCtx(null, 'wood'));
            stone.data._ready = w.time; knock(w, stone);
          }
          return true;
        }
        if (['interact', 'knock', 'carry', 'part', 'detach', 'palm', 'tool'].includes(c.c)) return true;
        if (c.c === 'attach') {
          if (a.tour === 'wellPut' || a.tour === 'lampPut') c.to = a.point;
          else if (a.tour === 'ownPut' || a.tour === 'ownFire') {
            if (!a.palm || hosts(a.tour === 'ownPut' ? straw : stone).length) return true;
            c.to = a.point;
            // 玩家可以在灵兽条前停很久，点火时沿草人的真实来路续上岩印。
            if (a.tour === 'ownFire') markLife(w, null, ore, 'rock', svc.makeCtx(null, 'rock', {
              array: { owner: p.pid, x: straw.x, z: straw.z, steps: [{ sp: hosts(straw)[0].sp, perch: 'scarecrow' }] },
            }));
          } else if (a.tour !== 'shotPut' && a.tour !== 'robUse' && a.tour !== 'robRest') return true;
        }
        if (c.c === 'attack' && a.tour !== 'robHit' && a.tour !== 'robRest') return true;
        if (c.c === 'cast' && !(a.tour === 'shotPlain' && c.key === 'weapon') && a.tour !== 'robHit' && a.tour !== 'robRest' && !(a.tour === 'robUse' && a.primed)) return true;
        const e = dummy ?? (a.aim ? guard : undefined);
        if (e && (c.c === 'attack' || c.c === 'cast' || c.c === 'attach')) {
          c.aim = { x: e.x, y: e.y + 1, z: e.z, target: e.id, rot: Math.atan2(e.x - p.x, e.z - p.z), pitch: 0 };
        }
      }
      if (a.tour === 'free' && !a.aim && (c.c === 'attack' || c.c === 'cast' || c.c === 'attach' && c.to == null)) return true;
      if (c.c === 'cast' && a.primed && a.palm && ACTIVE_SLOTS.includes(c.key as ActiveSlot)) {
        a.autoCast = { key: c.key as ActiveSlot, uid: a.palm, aim: c.aim, at: w.time };
      }
      if (gong && (c.c === 'interact' || c.c === 'knock') && c.id === gong.id) {
        if (field === w && q.hp > 0 && Math.hypot(q.x - gong.x, q.z - gong.z) <= ATTACH.reach) {
          if (guard) w.remove(guard);
          settle(w, q); q.hp = q.stats.maxHp; q.sp = maxSp(q); q.cds = {};
          spawn(cx + 1, cz + 10); svc.toast(q, '锣声一响，下一位夺宝者来了');
        }
        return true;
      }
      if ((c.c === 'interact' || c.c === 'chest') && field.get(c.id)?.carried !== undefined) return true;
      if (c.c === 'interact' && !c.act && q.hp > 0) {
        const e = getHost(field, c.id);
        if (e?.kind === 'bld' && hosts(e).length && Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) <= ATTACH.reach) {
          knock(field, e); return true;
        }
      }
      return before?.(q, c, field);
    };
  });
  return game;
}
