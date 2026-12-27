// 同步装词典。必须是 main.ts 的第一行引入：模块按引入次序求值，后面各模块顶层的 t('…') 才查得到译文。
// 选语言的次序：网址 ?lang=de → 玩家选过的 → 浏览器语言 → 英文。index.html 里的启动脚本用同一套次序挑载入时那句话，改这里要一起改。
import { LANGS, TAG, guess, install, type Lang } from './index';
import { unpack } from './pack';
import { pseudoDict } from './pseudo';
const KEY = 'hookwave.lang', DEV = import.meta.env.DEV;
/** 由 tools/i18n.ts pack 生成。没有译文包的语言不会出现在选单里 */
const PACKS = import.meta.glob<string>('./packs/*.ts', { eager: true, import: 'default' }), pack = (id: string) => PACKS[`./packs/${id}.ts`];
/** 有译文的语言，供选单用 */
export const HAVE: readonly Lang[] = ['en', ...LANGS.map((l) => l.id).filter((l) => l !== 'en' && pack(l) && pack('keys'))];
const ok = (s: string | null | undefined): Lang | null => { const x = s?.toLowerCase().split('-')[0]; return x && (HAVE as readonly string[]).includes(x) ? (x as Lang) : DEV && x === 'xx' ? 'xx' : null; };
// 沙盒 iframe 里碰一下 localStorage 就抛错；window.name 不受限制，也熬得过重新载入，拿来兜底
const read = (): string | null => { try { const v = localStorage.getItem(KEY); if (v) return v; } catch { /* 沙盒 */ } try { return /^hookwave\.lang=(\w+)$/.exec(window.name)?.[1] ?? null; } catch { return null; } };
/** 换语言：记下来，重新载入。没地方存档时（见 game/saves.ts）重新载入会丢进度，由界面先问 */
export function setLang(l: Lang): void {
  try { localStorage.setItem(KEY, l); } catch { try { window.name = `${KEY}=${l}`; } catch { /* 只能算了 */ } }
  try { const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang', l); location.replace(u.href); return; } } catch { /* about:srcdoc 之类 */ }
  location.reload();
}
const want = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
let l: Lang = ok(new URLSearchParams(location.search).get('lang')) ?? ok(read()) ?? guess(want, HAVE), dict = l === 'xx' && DEV ? pseudoDict : l === 'en' ? null : unpack(pack('keys')!, pack(l)!);
if (!dict) l = 'en';
// 同一种语言各地写法不同（en-GB 的日期、es-MX 的小数点），按浏览器的来；网页的 lang 决定字体栈，只认自己那几种
// 个别系统会报出 en-US@posix 这种 Intl 不认的标签，要先筛掉
const fine = (x: string) => { try { return Intl.getCanonicalLocales(x).length > 0; } catch { return false; } };
install(l, dict, l === 'xx' ? undefined : want.find((x) => x.toLowerCase().split('-')[0] === l && fine(x)));
document.documentElement.lang = TAG[l];
