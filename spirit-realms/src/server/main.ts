/** 联机服务器：托管网页 + WebSocket 房间。用法：npm run build && npm start（环境变量 PORT / HOST / SAVES / CHEATS） */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_PORT } from '../shared/constants';
import { Rooms } from './rooms';

const PORT = Number(process.env.PORT ?? DEFAULT_PORT), HOST = process.env.HOST ?? '0.0.0.0';
const here = fileURLToPath(new URL('.', import.meta.url)), root = resolve(here, here.includes(`${sep}src${sep}`) ? '../../dist' : '../dist');
const rooms = new Rooms(resolve(process.env.SAVES ?? resolve(here, here.includes(`${sep}src${sep}`) ? '../../saves' : '../saves')), process.env.CHEATS === '1');
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

const server = createServer(async (req, res) => {
  const json = (code: number, o: unknown) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(o)); };
  let url: URL; try { url = new URL(req.url ?? '/', 'http://x'); } catch { return json(400, { error: '地址格式错误' }); }
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }); return void res.end(); }   // 单文件版或别处托管的网页也能连到本服务器
    if (url.pathname === '/api/rooms' && req.method === 'GET') return json(200, { rooms: await rooms.list() });
    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      let size = 0; const chunks: Buffer[] = []; for await (const c of req) { size += (c as Buffer).length; if (size > 24e6) return json(413, { error: '存档过大' }); chunks.push(c as Buffer); }
      let b: Record<string, unknown>; try { b = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return json(400, { error: '请求格式错误' }); }
      const r = await rooms.create(b); return 'error' in r ? json(400, r) : json(200, r);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: '不支持' });
    let p = normalize(join(root, decodeURIComponent(url.pathname))); if (p !== root && !p.startsWith(root + sep)) return json(403, { error: '禁止访问' });
    if (p === root || (await stat(p).catch(() => null))?.isDirectory() || !(await stat(p).catch(() => null))) p = join(root, 'index.html');
    const data = await readFile(p); res.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream', 'cache-control': p.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable' }); res.end(req.method === 'HEAD' ? undefined : data);
  } catch (e) { if (!res.headersSent) json(404, { error: '未找到（请先运行 npm run build）' }); else res.end(); if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error(e); }
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } } });
const alive = new WeakSet<WebSocket>();
wss.on('connection', ws => { alive.add(ws); ws.on('pong', () => alive.add(ws)); ws.on('error', () => ws.terminate()); rooms.connect(ws); });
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
let closing = false; const bye = async () => { if (closing) return; closing = true; await rooms.shutdown(); process.exit(0); };
process.on('SIGINT', bye); process.on('SIGTERM', bye);
