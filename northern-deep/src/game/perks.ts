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
/** 夜里能看多远的钓点（米） */
export const sight = (g: Game) => 750 - (g.env.s.sunDir[1] < -0.05 ? 420 - Math.min(420, g.progress.fx('nightSight')) : 0);
