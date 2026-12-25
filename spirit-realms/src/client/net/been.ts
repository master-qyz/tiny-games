/** 去过的房间。大厅只列公开且正有人在的房间，自己的房间靠这份记录找回；也负责邀请链接。 */
import { getLocal, setLocal } from './saves';
export interface Been { server: string; code: string; name: string }
export const been = (server?: string): Been[] => getLocal<Been[]>('been', []).filter(b => b && typeof b.code === 'string' && (server === undefined || b.server === server));
export const remember = (b: Been) => setLocal('been', [b, ...been().filter(x => x.code !== b.code || x.server !== b.server)].slice(0, 20));

/** 房间就在本站、且本站别人也打得开时，给出直达链接；否则空串 */
export function inviteUrl(server: string, code: string): string { return server || !location.protocol.startsWith('http') || /^(localhost|127\.|\[::1\])/.test(location.hostname) ? '' : `${location.origin}${location.pathname}?room=${code}`; }
/** 发给朋友的整段话 */
export const inviteText = (server: string, code: string): string => { const u = inviteUrl(server, code); return u ? `来《灵幻万界》和我一起玩：${u}` : code; };
/** 从邀请链接打开时取出房间码，并把它从地址栏去掉 */
export function takeInvite(): string {
  const q = new URLSearchParams(location.search), c = (q.get('room') ?? '').trim().toUpperCase(); if (!c) return ''; q.delete('room');
  try { history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash); } catch { /* 沙盒页面不让改地址 */ } return /^[A-Z0-9]{5}$/.test(c) ? c : '';
}
