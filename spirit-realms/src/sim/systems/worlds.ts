/** 世界系统：兴趣点落成、传送石、天气昼夜、星门与祭坛、解锁检测、宝箱、流浪裂隙。实现见 worlds/ 目录 */
import type { ChestEnt } from '../ents';
import type { System } from '../world';
import { onInteract } from '../registry';
import { svc } from '../services';
import { initWeather, dayTurn, tickWeather } from './worlds/weather';
import { loadPlaces, populate, savePlaces } from './worlds/places';
import { checkUnlocks, recordCore } from './worlds/unlock';
import { registerTravel } from './worlds/travel';
import { loadWays, raiseWays, registerWays, saveWays, tickWays } from './worlds/ways';
import { tickStray } from './worlds/scan';
import { containerAct } from './realm/containers';

onInteract('chest', (w, p, e: ChestEnt, act, arg) => { if (w.tier) containerAct(w, p, e, act, arg); else if (!act || act === 'open') svc.openChest(w, p, e); });

export const worldSystem: System = {
  id: 'worlds',
  register(g) {
    registerTravel(g); registerWays(g); const b = g.bus;
    b.on('kill', ({ victim, players }) => { if (victim.kind === 'beast' && victim.mode === 'boss') checkUnlocks(g, players[0] ?? null); });
    b.on('tech', ({ p }) => checkUnlocks(g, p)); b.on('quest', ({ p }) => checkUnlocks(g, p)); b.on('capture', ({ p }) => checkUnlocks(g, p)); b.on('join', () => checkUnlocks(g));
    b.on('gather', ({ p, item }) => recordCore(g, p, item));
    b.on('day', () => { for (const w of g.worlds.values()) dayTurn(w); });
  },
  init(w) { initWeather(w); if (!w.tier) { populate(w); raiseWays(w); } },
  tick(w, dt) { tickWeather(w); tickStray(w); if (!w.tier) tickWays(w, dt); if (w.game.tickN % 40 === 5) checkUnlocks(w.game); },
  save(w) { return { ...savePlaces(w), way: saveWays(w) }; },
  load(w, d) { loadPlaces(w, d?.open); loadWays(w, d?.way); },
};
