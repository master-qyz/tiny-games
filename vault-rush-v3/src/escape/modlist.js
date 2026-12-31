// 撤离插件自动登记：escape/mods/ 下的文件放进来就算数。id：'road/net' 'night/rain' 'big/onroof'
import { Mods, resolve, table } from '../core/mods.js';
import { roadTool } from '../data/kit.js';
import { HOOKS } from './mods.js';

let F = {}; try { F = import.meta.glob('./mods/**/*.js', { eager: true }); } catch { /* node 里没有 glob，名单是空的 */ }
export const MODS = table(F);
/** 给场景装上这一单的路上插件。strict = 调试 */
export function install(E, strict = false) {
  // 快递属于路面。这里才知道有没有装钱，空车、零号金库、小活和连环劫不装。
  const { plan, chainN, mods } = E.run, road = plan && !E.bare && !plan.act && !plan.mini && !chainN;
  const ids = [...mods.escape]; if (road) ids.push('road/parcel');
  if (roadTool(E.run.kit)) ids.push('road/kit');
  return new Mods(E, HOOKS, resolve(ids, MODS, { strict }), { strict });
}
