// 归岛建筑里要游戏层兑现的几样：问天、梦钓、夜视、返港。
import type { SpeciesId, WeatherId } from '../core/types';
import { Rng } from '../core/rng';
import { SPECIES_MAP } from '../data/species';
import { makeFish } from '../sim/fight/index';
import type { Game } from './game';
import { isGiant, isLord } from './story';
const WX: Partial<Record<WeatherId, string>> = { clear: '晴', cloudy: '多云', rain: '落雨', storm: '起风暴', mist: '起雾', snow: '下雪', aurora: '极光', ash: '落灰' };
/** 问天：一天一回 */
export async function omen(g: Game) {
  const s = g.progress.s; if (!g.progress.fx('omen')) return; if (s.flags['omen_day'] === s.day) { g.ui.toast('今天问过了，天也要歇歇', 'bad'); return; }
  const l = g.st.region.weather.map((w) => w.id).filter((id) => id !== g.env.s.weather), c = await g.ui.dialog([{ who: 'shendeng', text: '想要什么天？说一声，我替你往上头喊。', choices: [...l.map((id) => WX[id] ?? id), '算了'] }]), id = l[c]; if (!id) return;
  g.env.setWeather(id, 420); g.story.flag('omen_day', s.day); g.audio.play('ui.stamp'); g.ui.toast(`天变了：${WX[id] ?? id}`, 'gold');
}
/** 梦钓：重打已经放归的海主与天物，不入舱、不计数，只给一点经验 */
export function dream(g: Game, sp: SpeciesId) {
  const s = SPECIES_MAP.get(sp); if (!s || !g.progress.fx('replay') || !(isLord(sp) || isGiant(sp)) || !(g.progress.s.dex[sp]?.n || g.progress.s.flags[(isGiant(sp) ? 'giant_' : 'lord_') + sp])) return; const inst = makeFish(s, new Rng((Math.random() * 1e9) >>> 0), { region: g.st.region.id, mood: null }), home = g.harbor.id;
  void (async () => {
    await g.ui.fade(1, 0.8); if (home) { const o = g.offing(home, 80); g.sail.place(o.x, o.z, o.yaw + Math.PI); }
    g.fightFrom(() => g.angling.start(inst, { skipBite: true, noChain: true, note: '梦里', onEnd: async (r) => { await g.ui.fade(1, 0.8); if (r.outcome === 'landed') g.apply(g.progress.run({ c: 'gain', xp: 20 + g.progress.s.lv * 6 })); g.ui.toast(r.outcome === 'landed' ? '醒了。手心还是湿的' : '醒了。它还在那儿', 'info'); g.angling.drop(); if (home) g.enterHarbor(home, true); else g.toSail(true); void g.ui.fade(0, 1); return true; } })); await g.ui.fade(0, 1);
  })();
}
/** 夜里能看多远的钓点（米） */
export const sight = (g: Game) => 750 - (g.env.s.sunDir[1] < -0.05 ? 420 - Math.min(420, g.progress.fx('nightSight')) : 0);
