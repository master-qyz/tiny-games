/** 公网开放时的防护：按来源限频、限连接数；网页文件压缩后放在内存里。 */
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

/** 令牌桶：每个来源最多攒 max 次，per 毫秒回满 */
export class Quota {
  private m = new Map<string, { n: number; t: number }>();
  constructor(private max: number, private per: number, private keys = 20000) {}
  private now(k: string) { const t = Date.now(), b = this.m.get(k); return b ? Math.min(this.max, b.n + (t - b.t) * this.max / this.per) : this.max; }
  /** 还够不够（不扣） */
  has(k: string) { return this.now(k) >= 1; }
  take(k: string): boolean {
    const n = this.now(k), ok = n >= 1; if (!this.m.has(k) && this.m.size >= this.keys) this.sweep(); this.m.delete(k); this.m.set(k, { n: ok ? n - 1 : n, t: Date.now() }); return ok;
  }
  /** 先清掉已经回满的；仍然太多就丢最久没动静的一半 */
  private sweep() { for (const k of [...this.m.keys()]) if (this.now(k) >= this.max) this.m.delete(k); if (this.m.size >= this.keys) { let i = this.m.size >> 1; for (const k of this.m.keys()) { if (i-- <= 0) break; this.m.delete(k); } } }
}

/** 来源标识：IPv4 取整个地址，IPv6 取前 64 位（一户通常分到一整段）。trust=在可信的反向代理之后，读它写入的 X-Real-IP */
export function sourceOf(req: IncomingMessage, trust: boolean): string {
  const h = trust ? req.headers['x-real-ip'] : undefined, ip = ((Array.isArray(h) ? h[0] : h)?.trim() || req.socket.remoteAddress || '?').toLowerCase().slice(0, 64), v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/); if (v4) return v4[1];
  if (!ip.includes(':')) return ip; const [a, b] = ip.split('%')[0].split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; return [...l, ...(b === undefined ? [] : Array<string>(Math.max(0, 8 - l.length - r.length)).fill('0')), ...r].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const br = promisify(brotliCompress), gz = promisify(gzip);
export interface Sent { status: number; type: string; etag: string; cache: string; body: Buffer; enc?: string }
/** 静态文件：首次请求时压缩一次，之后直接从内存发。文件名带内容哈希的可长期缓存，index.html 每次核对 */
export class Site {
  private hot = new Map<string, Promise<{ raw: Buffer; br?: Buffer; gz?: Buffer; etag: string }>>();
  constructor(private root: string) {}
  private load(p: string, key: string) {
    let f = this.hot.get(key); if (f) return f;
    f = (async () => { const raw = await readFile(p), etag = `"${createHash('sha1').update(raw).digest('hex').slice(0, 20)}"`; if (raw.length < 1024 || !/\.(html|js|css|json|svg|wasm)$/.test(p)) return { raw, etag }; const [a, b] = await Promise.all([br(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }), gz(raw, { level: 8 })]); return { raw, br: a, gz: b, etag }; })();
    if (this.hot.size > 200) this.hot.clear(); this.hot.set(key, f); f.catch(() => this.hot.delete(key)); return f;
  }
  /** null=不许访问；抛 ENOENT=没有 */
  async get(path: string, accept = ''): Promise<Sent | null> {
    let p = normalize(join(this.root, decodeURIComponent(path))); if (p.includes('\0') || (p !== this.root && !p.startsWith(this.root + sep))) return null;
    let s = p === this.root ? null : await stat(p).catch(() => null);
    // 更新后旧页面会来取已经不在的代码块：明确答 404，别拿首页顶替
    if (!s?.isFile()) { if (extname(p) && p !== this.root) throw Object.assign(new Error('没有这个文件'), { code: 'ENOENT' }); p = join(this.root, 'index.html'); s = await stat(p); }
    const f = await this.load(p, `${p}|${s.mtimeMs}|${s.size}`), enc = f.br && /\bbr\b/.test(accept) ? 'br' : f.gz && /\bgzip\b/.test(accept) ? 'gzip' : undefined;
    return { status: 200, type: MIME[extname(p)] ?? 'application/octet-stream', etag: f.etag, cache: /[\\/]assets[\\/]/.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache', body: enc === 'br' ? f.br! : enc === 'gzip' ? f.gz! : f.raw, enc };
  }
}

/**
 * 一条连接的在途数据量。积压多半藏在系统内核与反向代理的缓冲里，bufferedAmount 看不见，
 * 所以每发一段就捎一个带累计字数的 ping，凭 pong 得知对方实际收到了哪里。
 */
export class Flow {
  private out = 0; private seen = 0; private asked = 0; private marks: [n: number, at: number][] = []; /** 近来最短的往返毫秒数 */ private base = 1000;
  constructor(private ping: (n: number) => void, private now = () => performance.now()) {}
  sent(n: number) { this.out += n; if (this.out - this.asked > 8192) { this.asked = this.out; this.marks.push([this.out, this.now()]); this.ping(this.out); } }
  got(n: number) { if (!(n > this.seen && n <= this.out)) return; this.seen = n; while (this.marks.length && this.marks[0][0] <= n) { const [k, at] = this.marks.shift()!; if (k === n) this.base = Math.min(this.now() - at, this.base + 5); } }
  /** 在途超过 64 KB，或已有一段迟迟没收到：再发只会越积越久 */
  busy(): boolean { const d = this.out - this.seen, m = this.marks[0]; return d > 65536 || d > 16384 && !!m && this.now() - m[1] > this.base + 400; }
}
