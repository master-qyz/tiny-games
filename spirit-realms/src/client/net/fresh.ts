/** 服务器更新后，早先打开的页面仍是旧代码：重连前核对一下，不一致就刷新，并记住原来要去的房间。 */
interface Goal { code: string; name: string; /** 房间有口令：口令不落盘，刷新后要再输一次 */ ask: boolean }
const KEY = 'sr.goal', NEWS = 'sr.news', AT = 'sr.fresh';
const ss = <T>(f: (s: Storage) => T): T | null => { try { return f(sessionStorage); } catch { return null; } };
/** 刷新页面；一分钟内只刷一次，免得缓存异常时来回打转 */
export function refresh(goal?: Goal): boolean {
  const last = ss(s => Number(s.getItem(AT))); if (last === null || Date.now() - last < 60e3) return false;
  ss(s => { s.setItem(AT, String(Date.now())); if (goal) s.setItem(KEY, JSON.stringify(goal)); else s.setItem(NEWS, '1'); }); location.reload(); return true;
}
/** 刚因为版本更新刷新过，且没有要回的房间（只取一次） */
export const takeNews = (): boolean => !!ss(s => { const v = s.getItem(NEWS); s.removeItem(NEWS); return v; });
/** 取出刷新前要去的房间（只取一次） */
export const takeGoal = (): Goal | null => ss(s => { const t = s.getItem(KEY); s.removeItem(KEY); const g = t ? JSON.parse(t) as Goal : null; return g && typeof g.code === 'string' ? g : null; });
/** 本页代码是否已经落后于服务器上的首页。问不到就当没有 */
export async function outdated(): Promise<boolean> {
  const src = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('?')[0].split('/').pop(); if (!src || !location.protocol.startsWith('http')) return false;
  try { const r = await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(8000) }), t = await r.text(); return r.ok && t.includes('id="gl"') && !t.includes(src); } catch { return false; }
}
