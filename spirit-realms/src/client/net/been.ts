/** 去过的房间。大厅只列公开且正有人在的房间，自己的房间靠这份记录找回；也负责邀请链接。 */
import { signal } from '@preact/signals';
import { getLocal, setLocal } from './saves';
export interface Been { server: string; code: string; name: string }
export const been = (server?: string): Been[] => getLocal<Been[]>('been', []).filter(b => b && typeof b.code === 'string' && (server === undefined || b.server === server));
export const remember = (b: Been) => setLocal('been', [b, ...been().filter(x => x.code !== b.code || x.server !== b.server)].slice(0, 20));

/** 房间就在本站、且本站别人也打得开时，给出直达链接；否则空串 */
export function inviteUrl(server: string, code: string): string { return server || !location.protocol.startsWith('http') || /^(localhost|127\.|\[::1\])/.test(location.hostname) ? '' : `${location.origin}${location.pathname}?room=${code}`; }
/** 发给朋友的整段话 */
export const inviteText = (server: string, code: string): string => { const u = inviteUrl(server, code); return u ? `来《灵幻万界》和我一起玩：${u}` : code; };
/** 换浏览器时要带走的一段话：身份码认角色，房间码认去处，缺一样都找不回来 */
export const carryText = (token: string, server: string): string => { const l = been(server).map(b => b.code); return `灵幻万界身份码：${token}${l.length ? `；去过的房间：${l.join('、')}` : ''}`; };
/** 从粘贴来的文字里认出身份码与房间码；没有身份码时返回 null */
export function readCarry(text: string): { token: string; rooms: string[] } | null {
  const m = /(?:^|[^0-9a-z])([0-9a-f]{32})(?![0-9a-z])/i.exec(text); if (!m) return null; return { token: m[1].toLowerCase(), rooms: [...new Set(text.slice(m.index + m[0].length).toUpperCase().match(/\b[A-Z0-9]{5}\b/g) ?? [])].slice(0, 20) };
}
/** 从邀请链接带来的房间码；进了世界或主动关掉联机面板后作废（进房途中页面可能因更新而刷新，那时还用得着） */
export const invite = signal('');
/** 刷新前把还没用掉的邀请放回地址栏，刷新后照旧接手 */
export function keepInvite() { if (invite.peek()) try { history.replaceState(null, '', location.pathname + '?room=' + invite.peek()); } catch { /* 沙盒页面不让改地址 */ } }
/** 从邀请链接打开时取出房间码，并把它从地址栏去掉 */
export function takeInvite(): string {
  const q = new URLSearchParams(location.search), c = (q.get('room') ?? '').trim().toUpperCase(); if (!c) return ''; q.delete('room');
  try { history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash); } catch { /* 沙盒页面不让改地址 */ } return /^[A-Z0-9]{5}$/.test(c) ? c : '';
}
