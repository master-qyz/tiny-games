// 词典包的格式：键不进包，只存 32 位散列（各语言共用一份，次序同 i18n/src/keys.json）；每种语言是按同一次序排好、用 \u0001 隔开的译文。
// 两样都压成 deflate + base64 写进 ts。打包时查过散列不撞；源文改过一个字散列就变，旧译文自然失效，不会张冠李戴。
import { inflateSync, strFromU8 } from 'fflate/browser';
import type { Dict } from './index';
export const SEP = '\u0001';
/** FNV-1a，按 UTF-16 码元 */
export const hash = (s: string): number => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = Math.imul(h ^ (c & 255), 0x01000193); h = Math.imul(h ^ (c >> 8), 0x01000193); } return h >>> 0; };
const bytes = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
/** 两份对不上（没一起打包）时返回 null，调用方退回英文 */
export function unpack(keys: string, body: string): Dict | null {
  const k = bytes(keys), n = k.length >> 2, v = strFromU8(inflateSync(bytes(body))).split(SEP); if (v.length !== n) return null;
  const m = new Map<number, string>(); for (let i = 0; i < n; i++) if (v[i]) m.set((k[i * 4]! | (k[i * 4 + 1]! << 8) | (k[i * 4 + 2]! << 16) | (k[i * 4 + 3]! << 24)) >>> 0, v[i]!);
  return { get: (s) => m.get(hash(s)) };
}
