// 银行插件自动登记：文件放对地方就算数，没有公共名单要改。id = 路径去掉 mods/ 和 /index：'kit/<道具>' 'sign/<招牌>' 'rooms' 'chase' 'big/<哪件>' 'finale/base'
// 该装哪些由 game/run.js 的 modIds(run) 定，这里只管把名字换成类
import { Mods, resolve, table } from '../core/mods.js';
import { HOOKS } from './mods.js';

let F = {}; try { F = import.meta.glob(['./mods/**/*.js', './rooms/index.js', './chase/index.js', './big/*.js', './finale/*.js'], { eager: true }); } catch { /* node 里没有 glob，名单是空的 */ } // 必须整句直接写，打包时才换得掉
export const MODS = table(F);
/** 老物件还没有自己的脾气文件时，用通用的那份 */
export const fall = (id) => (id.startsWith('relic/') ? 'relic/any' : null);
/** 这一单的插件要往贴图上写哪些字（类上的 static words），进场前先把字体取回来 */
export const words = (run) => resolve(run.mods.heist, MODS, { fall }).flatMap(({ Cls }) => Cls.words || []);
/** 给场景装上这一单的插件。strict = 调试：插件抛错照抛，缺文件说一声 */
export const install = (S, strict = false) => new Mods(S, HOOKS, resolve(S.run.mods.heist, MODS, { fall, strict }), { strict });
