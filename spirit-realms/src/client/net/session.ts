/** 与模拟层的连接：单机(Worker，失败退回主线程) 或 联机(WebSocket)。对上层完全一致。 */
import type { Cmd, SMsg } from '../../shared/protocol';
import type { GameSave } from '../../shared/types';
import type { HostIn, HostOut } from './host';
export interface Session { kind: 'local' | 'remote'; send(c: Cmd): void; close(): void; pause?(on: boolean): void; onClose?: (why: string) => void }
export type OnMsgs = (ms: SMsg[]) => void;

/** 单机：在 Worker 内运行 Game */
export async function openLocal(save: GameSave, onMsgs: OnMsgs, onSave: (s: GameSave) => void): Promise<Session> {
  const recv = (o: HostOut) => { if (o.t === 'msgs') onMsgs(o.ms); else if (o.t === 'save') onSave(o.save); else if (o.t === 'err') console.error('[sim]', o.e); };
  try {
    const W = (await import('./sim.worker?worker&inline')).default; const w = new W();
    await new Promise<void>((ok, no) => { const tm = setTimeout(() => no(new Error('worker 超时')), 8000); w.onerror = e => { clearTimeout(tm); no(new Error(e.message || 'worker 启动失败')); }; w.onmessage = e => { if ((e.data as HostOut).t === 'ready') { clearTimeout(tm); ok(); } }; });
    w.onerror = e => console.error('[sim worker]', e.message); w.onmessage = e => recv(e.data as HostOut);
    const post = (m: HostIn) => w.postMessage(m); post({ t: 'start', save });
    return { kind: 'local', send: c => post({ t: 'cmd', c }), pause: on => post({ t: 'pause', on }), close: () => { post({ t: 'stop' }); setTimeout(() => w.terminate(), 400); } };
  } catch (e) {
    console.warn('Worker 不可用，改为主线程模拟', e); const { SimHost } = await import('./host'); const h = new SimHost(recv);
    h.recv({ t: 'start', save }); return { kind: 'local', send: c => h.recv({ t: 'cmd', c }), pause: on => h.recv({ t: 'pause', on }), close: () => h.recv({ t: 'stop' }) };
  }
}
/** 联机：连接 Node 服务器。room 为空时创建房间 */
export function openRemote(url: string, onMsgs: OnMsgs, onClose: (why: string) => void): Promise<Session> {
  return new Promise((ok, no) => {
    let ws: WebSocket; try { ws = new WebSocket(url); } catch (e) { no(e); return; }
    let open = false, closed = false; const tm = setTimeout(() => { if (!open) { ws.close(); no(new Error('连接超时')); } }, 8000);
    ws.onopen = () => { open = true; clearTimeout(tm); ok({ kind: 'remote', send: c => { if (ws.readyState === 1) ws.send(JSON.stringify(c)); }, close: () => { closed = true; ws.close(); } }); };
    ws.onmessage = e => { try { const ms = JSON.parse(e.data as string) as SMsg[]; onMsgs(ms); } catch (x) { console.error(x); } };
    ws.onclose = e => { if (!open) no(new Error('无法连接服务器')); else if (!closed) onClose(e.reason || '与服务器的连接已断开'); };
  });
}
