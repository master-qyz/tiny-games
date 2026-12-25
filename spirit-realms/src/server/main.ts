/** 联机服务器：托管网页 + WebSocket 房间。用法：npm run build && npm start（环境变量见 README 的联机一节） */
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_PORT } from '../shared/constants';
import { Quota, Site, sourceOf } from './guard';
import { tooDense, UPLOAD } from './intake';
import { Rooms } from './rooms';
import { watchdog } from './watchdog';

const num = (k: string, d: number) => { const n = Number(process.env[k] || d); return Number.isFinite(n) && n >= 0 ? n : d; };
const PORT = num('PORT', DEFAULT_PORT), HOST = process.env.HOST ?? '0.0.0.0', TRUST = process.env.TRUST_PROXY === '1', MAX_ONLINE = num('MAX_ONLINE', 100);
const here = fileURLToPath(new URL('.', import.meta.url)), up = here.includes(`${sep}src${sep}`) ? '../..' : '..', site = new Site(resolve(here, up, 'dist'));
const saves = resolve(process.env.SAVES ?? resolve(here, up, 'saves')), rooms = new Rooms(saves, process.env.CHEATS === '1', undefined, { open: num('MAX_ROOMS', 40), saved: num('MAX_SAVED', 1000), disk: num('MAX_DISK_MB', 2000) * 1e6, keep: num('KEEP_DAYS', 0) * 864e5 }); rooms.mark = watchdog(saves, num('WATCHDOG', 20));
/** 每个来源的限额。同一局域网出口后面可能坐着一整房人，所以连接数留得宽 */
const asks = new Quota(600, 60e3), creates = new Quota(20, 600e3), daily = new Quota(40, 864e5), dials = new Quota(90, 60e3), PER_IP = 30, lines = new Map<string, number>(), uploads = new Set<string>();
/** 前这么多条连接压缩下行数据，再多就不压：压缩一条约占单核的 0.5%，人多时会把心跳都挤掉，得不偿失 */
const ZIPPED = 24; let zipped = 0;

const server = createServer(async (req, res) => {
  const json = (code: number, o: unknown) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...(req.complete ? {} : { connection: 'close' }) }); res.end(JSON.stringify(o)); };
  let url: URL; try { url = new URL(req.url ?? '/', 'http://x'); } catch { return json(400, { error: '地址格式错误' }); }
  const src = sourceOf(req, TRUST);
  try {
    if (url.pathname === '/api/health') return json(200, { ok: true });
    if (!asks.take(src)) return json(429, { error: '请求过于频繁' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }); return void res.end(); }   // 单文件版或别处托管的网页也能连到本服务器
    if (url.pathname === '/api/rooms' && req.method === 'GET') return json(200, { rooms: await rooms.list((url.searchParams.get('codes') ?? '').toUpperCase().split(',').filter(c => /^[A-Z0-9]{5}$/.test(c))) });
    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      if (uploads.has(src) || uploads.size >= 12) return json(503, { error: '服务器正忙' }); if (!creates.take(src) || !daily.take(src)) return json(429, { error: '开设房间过于频繁' });
      if (Number(req.headers['content-length']) > UPLOAD) return json(413, { error: '存档过大' });
      uploads.add(src); const slow = setTimeout(() => req.destroy(), 30e3); try {
        let size = 0; const chunks: Buffer[] = []; for await (const c of req) { size += (c as Buffer).length; if (size > UPLOAD) return json(413, { error: '存档过大' }); chunks.push(c as Buffer); }
        clearTimeout(slow); const raw = Buffer.concat(chunks); if (tooDense(raw)) return json(413, { error: '存档过大' });
        let b: Record<string, unknown>; try { b = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(400, { error: '请求格式错误' }); } if (!b || typeof b !== 'object') return json(400, { error: '请求格式错误' });
        const r = await rooms.create(b); return 'error' in r ? json(400, r) : json(200, r);
      } finally { clearTimeout(slow); uploads.delete(src); }
    }
    if (url.pathname.startsWith('/api/')) return json(404, { error: '没有这个接口' }); if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: '不支持' });
    const f = await site.get(url.pathname, String(req.headers['accept-encoding'] ?? '')); if (!f) return json(403, { error: '禁止访问' });
    const head = { etag: f.etag, 'cache-control': f.cache, vary: 'accept-encoding', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' }; if (req.headers['if-none-match']?.includes(f.etag)) { res.writeHead(304, head); return void res.end(); }
    res.writeHead(f.status, { ...head, 'content-type': f.type, 'content-length': f.body.length, ...(f.enc ? { 'content-encoding': f.enc } : {}) }); res.end(req.method === 'HEAD' ? undefined : f.body);
  } catch (e) { const gone = (e as NodeJS.ErrnoException).code === 'ENOENT', bad = e instanceof URIError; if (!res.headersSent) json(gone ? 404 : bad ? 400 : 500, { error: gone ? '未找到（若是首次运行，请先执行 npm run build）' : bad ? '地址格式错误' : '服务器出错' }); else res.end(); if (!gone && !bad && !req.destroyed) console.error(e); }
});
server.requestTimeout = 90e3; server.headersTimeout = 20e3;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } } });
server.prependListener('upgrade', req => { if (zipped >= ZIPPED) delete req.headers['sec-websocket-extensions']; });
const alive = new WeakSet<WebSocket>();
wss.on('connection', (ws, req) => {
  const src = sourceOf(req, TRUST), n = lines.get(src) ?? 0; ws.on('error', () => ws.terminate());
  const no = !dials.take(src) ? '连接过于频繁' : n >= PER_IP ? '同一网络的连接过多' : wss.clients.size > MAX_ONLINE ? '服务器人数已满' : ''; if (no) { ws.close(1013, no); setTimeout(() => ws.terminate(), 3000).unref(); return; }
  const zip = ws.extensions.includes('permessage-deflate'); if (zip) zipped++; lines.set(src, n + 1); ws.on('close', () => { if (zip) zipped--; const k = (lines.get(src) ?? 1) - 1; if (k > 0) lines.set(src, k); else lines.delete(src); });
  alive.add(ws); ws.on('pong', () => alive.add(ws)); rooms.connect(ws, src);
});
wss.on('error', () => {});   // 监听失败由下方 server 的 error 统一提示
setInterval(() => { for (const ws of wss.clients) { if (!alive.has(ws)) { ws.terminate(); continue; } alive.delete(ws); ws.ping(); } }, 15000).unref();
server.on('error', e => { console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `端口 ${PORT} 已被占用，请用 PORT=xxxx 指定其他端口` : e); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`\n  灵幻万界 联机服务器已启动\n  本机:   http://localhost:${PORT}`);
  const lan = HOST === '0.0.0.0' || HOST === '::' ? Object.values(networkInterfaces()).flat().filter(l => l && l.family === 'IPv4' && !l.internal) : [];
  for (const l of lan) console.log(`  局域网: http://${l!.address}:${PORT}`);
  console.log(lan.length ? '  把局域网地址发给同一网络下的朋友即可联机（每个房间最多 10 人）\n' : `  当前只监听 ${HOST}\n`);
});
// 兜底：漏网的异常只记日志，不让一个人的问题断开所有房间
process.on('uncaughtException', e => console.error('[未捕获异常]', e)); process.on('unhandledRejection', e => console.error('[未处理的拒绝]', e));
let closing = false; const bye = async () => { if (closing) return; closing = true; for (const ws of wss.clients) ws.close(1012, '服务器正在更新'); server.close(); await rooms.shutdown(); process.exit(0); };
process.on('SIGINT', bye); process.on('SIGTERM', bye);
