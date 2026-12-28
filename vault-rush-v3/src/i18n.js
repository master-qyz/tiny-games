// 双语：给玩家看的字一律写成一对 L('中文','English')，语言在启动时定死，换语言要重开页面。
// 优先级：设置 > 网址 ?lang= > 浏览器（桌面版看 Steam / 系统）。既不是中文也不是英文 → 英文。
import { prefs, setPref } from './core/prefs.js';
const ok = (x) => /^(zh|en)$/.test(x || ''), web = !!globalThis.document;
const ask = web ? new URLSearchParams(location.search).get('lang') : globalThis.process?.env?.VR_LANG; // node 测试用环境变量
const sys = globalThis.desktop?.lang || (web ? (navigator.languages || [navigator.language || 'zh']).find((x) => /^(zh|en)/i.test(x)) || 'en' : 'zh'); // 新版 node 也有 navigator，所以认 document 而不是 navigator
export const LANG = ok(prefs.lang) ? prefs.lang : ok(ask) ? ask : /^zh/i.test(sys) ? 'zh' : 'en';
export const EN = LANG === 'en';
/** 整句成对，不拼句子：两种语言词序不一样 */
export const L = EN ? (zh, en) => en : (zh) => zh;
export const tr = L;            // 这个作用域里 L 已经是别的东西（关卡、发光件）时用它
export const Z = (s) => s;      // “故意留中文”的记号，扫描看见就放过
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`; // 只在英文那一半里用
export const secs = (n) => L(`${n} 秒`, `${n}s`), metres = (n) => L(`${n} 米`, `${n} m`);
export const list = (a) => a.join(L('、', ', '));
if (web) document.documentElement.lang = EN ? 'en' : 'zh-CN';
/** 换语言：先让存档落盘，再去掉网址里的 lang，重开页面 */
export function setLang(v, save) { save?.(); setPref('lang', v); const u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u); }
