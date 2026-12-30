import { Game, newSave } from '../../sim/game';
import { Rng } from '../../shared/math';
import { getBuilding } from '../../shared/data';
import { armId, garbOf, tierAt } from '../../shared/wear';
import { svc } from '../../sim/services';
import { maxSp } from '../../sim/combat/player';
import { settle, trialInst } from '../../sim/systems/attach';
import { getHost, hosts, knock } from '../../sim/systems/attach-home';
import { addPlot, sow } from '../../sim/systems/home/plots';
import { addBld } from '../../sim/systems/home/structure';
import { gatherSystem } from '../../sim/systems/gather';
import { place } from '../../sim/systems/progress/move';
import { ATTACH } from '../../shared/data/attach';

export function attachTrial(seed = Math.floor(Math.random() * 2 ** 32)) {
  const save = newSave('attach', '试玩附身', 42); save.time = .42;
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
    const hand = ['dewmoth', 'cindercub', 'magnetoad'].map(add).map(({ uid, sp }) => ({ uid, sp }));
    p.attach!.hand = hand; p.attach!.palm = hand[0].uid;
    svc.recompile(p); p.hp = p.stats.maxHp; p.sp = maxSp(p);

    const cx = Math.round(p.x), cz = Math.round(p.z) - 10;
    w.state.yard = { x: cx, z: cz };
    place(w, p, cx - 4, cz - 3.5);
    function build(id: string, dx: number, dz: number) {
      const x = cx + dx, z = cz + dz;
      return addBld(w, getBuilding(id)!, { x, y: w.ground(x, z), z, rot: 0 }, { owner: p.pid, data: { world: true } });
    }
    build('well', -6.6, 0); build('scarecrow', -1.05, 7.6); build('scarecrow', 3.05, 7.6);
    build('lamp_stone', 12.1, 7.6); build('lamp_stone', 12.1, -1.6);
    build('lamp_paper', -9.2, 7.7); build('lamp_paper', -9.2, -7.7);
    build('chest_wood', -.5, 1);
    for (const [id, dx, dz] of [['ore_copper', -1, -6.9], ['ore_darkiron', -1, -5.3], ['rock_blue', .2, -6.2], ['tree_green', -1.4, 3.5], ['tree_green', 4, 2.9]] as const) {
      const e = svc.spawnNode(w, id, cx + dx, cz + dz)!; e.quick = 12 / e.def.respawn;
    }
    for (const [crop, x0, z0, cols, rows] of [['wheat', 0, -4, 4, 5], ['rice', 1.7, -7.2, 3, 3], ['pumpkin', .3, 1.3, 3, 3]] as const) {
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = cx + x0 + i, z = cz + z0 + j;
        const e = addPlot(w, x, w.ground(x, z), z, p.pid);
        e.data = { _seed: crop }; sow(w, e, crop); e.growth = (i + j) % 2 ? .52 : 1; e.water = .45;
      }
    }
    for (const dx of [6, 8]) {
      const x = cx + dx, z = cz + 1;
      svc.spawnBeast(w, 'mossbun', 10, x, z, { mode: 'ranch', home: { x, z, r: 1 } });
    }
    const gong = build('brazier', -6, 11); gong.data.gong = true; w.touch(gong);
    const spawn = () => {
      const u = svc.spawnRaider(w, 'guard', lv, cx - 4, cz + 13.5); u.rot = Math.PI;
      p.attach!.aim = { id: u.id, uid: u.guard!.parts[0].uid, auto: true }; return u;
    };
    let guard = spawn();
    const before = game.before;
    game.before = (q, c, field) => {
      if ((c.c === 'interact' || c.c === 'knock') && c.id === gong.id) {
        if (field === w && q.hp > 0 && Math.hypot(q.x - gong.x, q.z - gong.z) <= ATTACH.reach) {
          w.remove(guard); settle(w, q); q.hp = q.stats.maxHp; q.sp = maxSp(q); q.cds = {};
          guard = spawn(); svc.toast(q, '锣声一响，下一位夺宝者来了');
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
