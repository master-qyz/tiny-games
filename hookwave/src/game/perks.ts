// 归岛建筑里要游戏层兑现的几样：问天、梦钓、夜视、返港。
import { T, t as tr } from '../i18n';
import type { SpeciesId, WeatherId } from '../core/types';
import { Rng } from '../core/rng';
import { SPECIES_MAP } from '../data/species';
import { makeFish } from '../sim/fight/index';
import type { Game } from './game';
import { isGiant, isLord } from './story';
const WX: Partial<Record<WeatherId, string>> = { clear: tr('Clear sky'), cloudy: tr('Some clouds'), rain: tr('Rain|~order weather'), storm: tr('A big storm'), mist: tr('Thick fog'), snow: tr('Snow|~order weather'), aurora: tr('Northern lights'), ash: tr('Falling ash') };
/** 问天：一天一回 */
export async function omen(g: Game) {
  const s = g.progress.s; if (!g.progress.fx('omen')) return; if (s.flags['omen_day'] === s.day) { g.ui.toast(tr('You already asked today. The sky needs a break.'), 'bad'); return; }
  const l = g.st.region.weather.map((w) => w.id).filter((id) => id !== g.env.s.weather), c = await g.ui.dialog([{ who: 'halvard', text: tr("What weather? I'll ask the sky."), choices: [...l.map((id) => WX[id] ?? id), tr('Never mind')] }]), id = l[c]; if (!id) return;
  g.env.setWeather(id, 20); g.story.flag('omen_day', s.day); g.audio.play('ui.stamp'); g.ui.toast(T`Halvard had a word with the sky. Coming up: ${WX[id] ?? id}`, 'gold');
}
/** 夜里能看多远的钓点（米） */
export const sight = (g: Game) => 750 - (g.env.s.sunDir[1] < -0.05 ? 420 - Math.min(420, g.progress.fx('nightSight')) : 0);
