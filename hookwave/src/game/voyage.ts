// 人不在存档所在的那片海时：天涯远航的一场场搏鱼，听潮台的梦钓。
// 世界搬到别处，存档里的海域、靠港、船位一概不动；结束或半路合上海图，都回到出发的那座港。
import { t as tr } from '../i18n';
import { GIANT_ZONE } from '../sim/expedition/foes';
import type { RegionId, SpeciesId, WeatherId } from '../core/types';
import { Rng } from '../core/rng';
import { REGIONS } from '../data/regions';
import { SPECIES_MAP } from '../data/species';
import { expeditionOf } from '../sim/expedition';
import { makeFish } from '../sim/fight/index';
import type { FightResult } from '../sim/fight/api';
import type { Game } from './game';

/** 天物露面的时辰与天气，梦里照旧 */
const WHEN: Record<string, [number, WeatherId]> = { mossback: [8, 'clear'], caldera: [18, 'clear'], lighthouse: [23, 'mist'], longwave: [16, 'storm'], nebula: [22.5, 'clear'], whiteout: [21, 'aurora'], atlas: [4.6, 'clear'], crescendo: [17.6, 'clear'] };

export class Voyage {
  /** 正身在别处 */ on = false; private fighting = false; /** 出发时的船位 */ private from = { x: 0, z: 0, yaw: 0 };
  constructor(private g: Game) {}

  private async go(region: RegionId, at: { x: number; z: number }, time: number, weather: WeatherId) {
    const g = this.g, b = g.sail.s; if (!this.on) this.from = { x: b.x, z: b.z, yaw: b.yaw }; this.on = true; g.story.mute = true; g.harbor.leave();
    await g.enterWorld(region, undefined, region === 'hush' ? { home_north: 1, ch9: 0 } : {}); // 鲲要从归岛灯塔上钓，哪怕归岛早已搬走
    g.env.setTime(time); g.env.setWeather(weather, 0); g.st.sky.settle(); g.sail.place(at.x, at.z, 0);
  }
  /** 回到出发的地方：靠着港就回港，在海上就回原来的船位。quiet 时面板还开着，在它背后换景 */
  async home(quiet = false) {
    const g = this.g; if (!this.on || this.fighting) return; this.on = false; g.busy = true; if (!quiet) await g.ui.fade(1, 0.7); g.angling.drop(); g.story.mute = false; const s = g.progress.s;
    await g.enterWorld(s.region); if (s.docked) g.enterHarbor(s.docked, true); else { g.sail.place(this.from.x, this.from.z, this.from.yaw); g.toSail(true); } if (!quiet) await g.ui.fade(0, 1);
  }

  // ───── 天涯远航 ─────
  async fight() {
    const g = this.g, x = expeditionOf(g.progress); if (!x || x.s.phase !== 'fight' || this.fighting) return; this.fighting = g.busy = true;
    try {
      const f = x.fightSetup(), q = f.setup; await g.ui.fade(1, 0.5); await this.go(f.scene.region, f.scene.at, f.scene.time, f.scene.weather);
      g.fightFrom(() => g.angling.start(q.fish, { loadout: q.loadout, moves: q.moves, carry: q.carry, predators: q.predators, noChain: !q.predators, skipBite: q.skipBite, hints: q.hints, seed: q.seed, bare: true, note: f.note, music: f.music, onEnd: async (r) => { await this.after(x, r); return true; } })); void g.ui.fade(0, 0.8);
    } catch (e) { console.error(e); this.fighting = g.busy = false; await this.home(); }
  }
  private async after(x: NonNullable<ReturnType<typeof expeditionOf>>, r: FightResult) {
    const g = this.g; x.afterFight(r); g.save('expedition'); g.busy = true; await g.ui.fade(1, 0.6); g.angling.drop(); g.toSail(true); g.ui.mode('none'); this.fighting = g.busy = false; g.ui.open('expedition'); void g.ui.fade(0, 0.5); void g.closed().then(() => this.home());
  }

  // ───── 梦钓 ─────
  /** 重打已经放归的海主与天物：不入舱、不计数，只给一点经验 */
  async dream(sp: SpeciesId) {
    const g = this.g, s = SPECIES_MAP.get(sp), region = (Object.keys(REGIONS) as RegionId[]).find((r) => REGIONS[r].lord === sp || REGIONS[r].giant === sp), F = g.progress.s.flags; if (!s || !region || this.fighting || !g.progress.fx('replay') || !(g.progress.s.dex[sp]?.n || F['giant_' + sp] || F['lord_' + sp])) return;
    this.fighting = g.busy = true; const R = REGIONS[region], z = R.zones.find((q) => q.id === GIANT_ZONE[sp]) ?? [...R.zones].filter((q) => !q.secret).sort((a, b) => b.depth - a.depth)[0]!, [t, w] = WHEN[sp] ?? [g.env.s.time, 'clear'];
    await g.ui.fade(1, 0.9); await this.go(region, z, t, w); const inst = makeFish(s, new Rng((Math.random() * 1e9) >>> 0), { region, mood: null });
    g.fightFrom(() => g.angling.start(inst, { skipBite: true, noChain: true, note: tr('Playback|~replay of an old fight'), onEnd: async (r) => { const won = r.outcome === 'landed' || r.outcome === 'released'; this.fighting = false; await this.home(); if (won) g.apply(g.progress.run({ c: 'gain', xp: 20 + g.progress.s.lv * 6 })); g.ui.toast(won ? tr('The tape stops. Your hands are wet.') : tr('The tape stops. It still knows your weak spot.'), 'info'); return true; } })); void g.ui.fade(0, 1.2);
  }
}
