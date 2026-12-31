// 第几版，以及线上有没有更新的。只有网页版查：v.txt 和页面放在一起，发布时写进版号。
import { L } from '../i18n.js';
export const REL = typeof __REL__ === 'number' ? __REL__ : 0;
export const BUILD = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : L('本地版', 'Local');
/** 版本号：主号.次号.第几次发布 */
export const verOf = (n) => `v1.0.${n}`, verText = REL ? verOf(REL) : L('本地版', 'Local');
const web = () => REL > 0 && /^https?:$/.test(globalThis.location?.protocol || '');
/** 线上比手里新就返回那个版号；已经最新返回 0；没查成返回 -1 */
export async function newer(get = globalThis.fetch, rel = REL, on = web()) {
  if (!on) return 0;
  try { const r = await get('v.txt?' + Date.now(), { cache: 'no-store' }), n = r.ok ? parseInt(await r.text(), 10) : NaN; return Number.isNaN(n) ? -1 : n > rel ? n : 0; } catch { return -1; }
}
/** 换一个没见过的网址打开，绕开浏览器手里那份旧页面。存档在本机，跟着域名走，不受影响 */
export function renew(n) { const u = new URL(location.href); u.searchParams.set('v', n); location.replace(u); }
/** 同一版只自动换一次，换不动就留给玩家自己点，别来回刷 */
export function once(n, memo) { if (String(memo('vr-ver')) === String(n)) return false; memo('vr-ver', n); return String(memo('vr-ver')) === String(n); }
