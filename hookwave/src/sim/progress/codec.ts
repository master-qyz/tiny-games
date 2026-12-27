// 存档的文字形态：校验和、压缩、base64。压缩是 LZ77 + 自适应二进制区间编码（纯整数，任何引擎解出来都一样）。
import { hash } from '../../core/rng';
import { t } from '../../i18n';
const utf8 = { enc: (s: string) => new TextEncoder().encode(s), dec: (b: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(b) };
const N = 2048, MIN = 4, MAX = MIN + 255;
const probs = () => {
  const p = (n: number) => new Uint16Array(n).fill(N / 2);
  return { m: p(2), rep: p(1), lit: p(65536), len: p(512), slot: p(256), low: p(32 * 32) };
};
/** 编码与解码共用一套模型遍历，bit(表, 下标, 值) 在解码时忽略值并返回读到的位 */
type Bit = (t: Uint16Array, i: number, b: number) => number;
const tree = (bit: Bit, t: Uint16Array, base: number, bits: number, v: number) => { let c = 1; for (let i = bits - 1; i >= 0; i--) c = (c << 1) | bit(t, base + c, (v >>> i) & 1); return c - (1 << bits); };
const FIX = new Uint16Array(1);
const distCode = (bit: Bit, p: ReturnType<typeof probs>, lenCtx: number, d: number) => {
  const nb = 31 - Math.clz32(d), slot = tree(bit, p.slot, lenCtx * 32, 5, nb); let v = 1;
  for (let i = slot - 1; i >= 0; i--) { FIX[0] = N / 2; v = (v << 1) | (i >= slot - 4 ? bit(p.low, slot * 32 + (v & 31 ? v : 0), (d >>> i) & 1) : bit(FIX, 0, (d >>> i) & 1)); }
  return v;
};
export function compress(src: Uint8Array): Uint8Array {
  const out: number[] = []; let low = 0, range = 0xffffffff, cache = 0, pend = 1;
  const shift = () => { if (low < 0xff000000 || low >= 0x100000000) { const c = low >= 0x100000000 ? 1 : 0; let b = cache; do { out.push((b + c) & 255); b = 255; } while (--pend); cache = Math.floor(low / 0x1000000) & 255; } pend++; low = (low % 0x1000000) * 256; };
  const bit: Bit = (t, i, b) => { const p = t[i]!, bound = (range >>> 11) * p; if (!b) { range = bound; t[i] = p + ((N - p) >> 4); } else { low += bound; range -= bound; t[i] = p - (p >> 4); } while (range < 0x1000000) { range = (range << 8) >>> 0; shift(); } return b; };
  const p = probs(), n = src.length, head = new Int32Array(1 << 16).fill(-1), prev = new Int32Array(n).fill(-1);
  const h4 = (i: number) => (Math.imul(src[i]! | (src[i + 1]! << 8) | (src[i + 2]! << 16) | (src[i + 3]! << 24), 2654435761) >>> 16);
  for (let i = 31; i >= 0; i--) { FIX[0] = N / 2; bit(FIX, 0, (n >>> i) & 1); }
  let i = 0, was = 0, rep = 1; const add = (k: number) => { if (k + 3 < n) { const h = h4(k); prev[k] = head[h]!; head[h] = k; } };
  const run = (a: number, b: number) => { let l = 0; while (b + l < n && l < MAX && src[a + l] === src[b + l]) l++; return l; };
  while (i < n) {
    let bl = 0, bd = 0;
    if (i + 3 < n) { if (i >= rep) { bl = run(i - rep, i); bd = rep; } let k = head[h4(i)]!, tries = 48; while (k >= 0 && tries--) { const l = run(k, i); if (l > bl + (bd === rep ? 1 : 0)) { bl = l; bd = i - k; } k = prev[k]!; } }
    if (bl >= MIN) { bit(p.m, was, 1); tree(bit, p.len, 0, 8, bl - MIN); const same = bd === rep ? 1 : 0; bit(p.rep, 0, same); if (!same) { distCode(bit, p, Math.min(3, bl - MIN), bd); rep = bd; } for (let j = 0; j < bl; j++) add(i + j); i += bl; was = 1; }
    else { bit(p.m, was, 0); tree(bit, p.lit, (i ? src[i - 1]! : 0) * 256, 8, src[i]!); add(i); i++; was = 0; }
  }
  for (let k = 0; k < 5; k++) shift();
  return Uint8Array.from(out.slice(1));
}
export function decompress(src: Uint8Array, limit = 8e6): Uint8Array {
  let at = 0, range = 0xffffffff, code = 0; const next = () => { if (at > src.length + 8) throw new Error(t('This save text is cut short. Copy the whole thing.')); return src[at++] ?? 0; };
  for (let i = 0; i < 4; i++) code = ((code << 8) | next()) >>> 0;
  const bit: Bit = (t, i) => { const p = t[i]!, bound = (range >>> 11) * p; let b: number; if (code < bound) { range = bound; t[i] = p + ((N - p) >> 4); b = 0; } else { code -= bound; range -= bound; t[i] = p - (p >> 4); b = 1; } while (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | next()) >>> 0; } return b; };
  const p = probs(); let n = 0; for (let i = 31; i >= 0; i--) { FIX[0] = N / 2; n = (n * 2) + bit(FIX, 0, 0); }
  if (n > limit) throw new Error(t('This save text is broken. Copy it again from the start.'));
  const out = new Uint8Array(n); let i = 0, was = 0, rep = 1;
  while (i < n) {
    if (bit(p.m, was, 0)) { const l = tree(bit, p.len, 0, 8, 0) + MIN; if (!bit(p.rep, 0, 0)) rep = distCode(bit, p, Math.min(3, l - MIN), 0); if (rep > i || i + l > n) throw new Error(t('This save text is broken. Copy it again from the start.')); for (let j = 0; j < l; j++, i++) out[i] = out[i - rep]!; was = 1; }
    else { out[i] = tree(bit, p.lit, (i ? out[i - 1]! : 0) * 256, 8, 0); i++; was = 0; }
  }
  return out;
}
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function toB64(b: Uint8Array): string { const o: string[] = []; for (let i = 0; i < b.length; i += 3) { const v = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0); o.push(A[v >> 18]! + A[(v >> 12) & 63]! + (i + 1 < b.length ? A[(v >> 6) & 63]! : '') + (i + 2 < b.length ? A[v & 63]! : '')); } return o.join(''); }
export function fromB64(s: string): Uint8Array {
  const o: number[] = []; let v = 0, n = 0;
  for (const ch of s) { const c = ch === '+' ? '-' : ch === '/' ? '_' : ch, k = A.indexOf(c); if (k < 0) { if (c === '=' || /\s/.test(c)) continue; throw new Error(t('Something else got mixed into this save text. Copy it again.')); } v = (v << 6) | k; n += 6; if (n >= 8) { n -= 8; o.push((v >> n) & 255); v &= (1 << n) - 1; } }
  return Uint8Array.from(o);
}
export const checksum = (s: string) => hash(s + '|' + s.length).toString(16).padStart(8, '0');
const TAG = 'HOOK1';
/** 导出文字码：标记.校验.正文 */
export const packText = (json: string) => `${TAG}.${checksum(json)}.${toB64(compress(utf8.enc(json)))}`;
export function unpackText(code: string): string {
  const m = /([A-Z]{4}\d)\.([0-9a-f]{8})\.([\w+/=\s-]+)/.exec(code.trim()); if (!m) throw new Error(t("This doesn't look like a HOOKWAVE save."));
  if (m[1] !== TAG) throw new Error(t('This save is from a newer version of the game. Update first.')); let json: string;
  try { json = utf8.dec(decompress(fromB64(m[3]!))); } catch { throw new Error(t('A piece of this save text is missing. Copy the whole thing.')); }
  if (checksum(json) !== m[2]) throw new Error(t('A few letters are missing from this save text. Copy it again.')); return json;
}
/** 槽位里的明文封套：一眼能看出版本与次序，便于排错 */
export const wrap = (json: string, rev: number, at: number) => `${TAG}|${rev}|${at}|${checksum(json)}|${json}`;
export function unwrap(t: string): { rev: number; at: number; json: string } | null {
  const m = /^[A-Z]{4}\d\|(\d+)\|(\d+)\|([0-9a-f]{8})\|/.exec(t); if (!m) return null; const json = t.slice(m[0].length); return checksum(json) === m[3] ? { rev: +m[1]!, at: +m[2]!, json } : null;
}
