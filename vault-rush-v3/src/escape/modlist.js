// 撤离插件自动登记：escape/mods/ 下的文件放进来就算数。id：'road/net' 'night/rain' 'big/onroof'
import { Mods, resolve, table } from '../core/mods.js';
import { HOOKS } from './mods.js';

let F = {}; try { F = import.meta.glob('./mods/**/*.js', { eager: true }); } catch { /* node 里没有 glob，名单是空的 */ }
export const MODS = table(F);
/** 给场景装上这一单的路上插件。strict = 调试 */
export const install = (E, strict = false) => new Mods(E, HOOKS, resolve(E.run.mods.escape, MODS, { strict }), { strict });
