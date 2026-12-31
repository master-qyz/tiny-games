/** 与模拟层的连接：单机(Worker，失败退回主线程) 或 联机(WebSocket)。对上层完全一致。 */
import type { UltStyle } from '../../shared/data/ult-styles';
import type { Cmd, SMsg } from '../../shared/protocol';
import type { GameSave } from '../../shared/types';
import type { HostIn, HostOut } from './host';
export interface Session { kind: 'local' | 'remote'; send(c: Cmd): void; close(): void; pause?(on: boolean): void; switchStyle?(choice?: UltStyle): void; onClose?: (why: string) => void }
export type OnMsgs = (ms: SMsg[]) => void;

/** 单机：在 Worker 内运行 Game */
export async function openLocal(save: GameSave | null, onMsgs: OnMsgs, onSave: (s: GameSave) => void, mode?: 'attach'): Promise<Session> {
  const start: HostIn = { t: 'start', save, ...(mode && { mode }) };
  const recv = (o: HostOut) => { if (o.t === 'msgs') onMsgs(o.ms); else if (o.t === 'save') onSave(o.save); else if (o.t === 'err') console.error('[sim]', o.e); };
  try {
    const W = (await import('./sim.worker?worker&inline')).default; const w = new W();
    await new Promise<void>((ok, no) => { const tm = setTimeout(() => no(new Error('worker 超时')), 8000); w.onerror = e => { clearTimeout(tm); no(new Error(e.message || 'worker 启动失败')); }; w.onmessage = e => { if ((e.data as HostOut).t === 'ready') { clearTimeout(tm); ok(); } }; });
    w.onerror = e => console.error('[sim worker]', e.message); w.onmessage = e => { if ((e.data as HostOut).t === 'bye') w.terminate(); else recv(e.data as HostOut); };
    const post = (m: HostIn) => w.postMessage(m); post(start);
    return { kind: 'local', send: c => post({ t: 'cmd', c }), switchStyle: choice => post({ t: 'style', choice }), pause: on => post({ t: 'pause', on }), /* 等它存完回话再关：卡的时候一次存档能拖过半秒，到点硬关会丢掉上回自动存档之后的东西 */ close: () => { post({ t: 'stop' }); setTimeout(() => w.terminate(), 15000); } };
  } catch (e) {
    console.warn('Worker 不可用，改为主线程模拟', e); const { SimHost } = await import('./host'); const h = new SimHost(recv);
    h.recv(start); return { kind: 'local', send: c => h.recv({ t: 'cmd', c }), switchStyle: choice => h.recv({ t: 'style', choice }), pause: on => h.recv({ t: 'pause', on }), close: () => h.recv({ t: 'stop' }) };
  }
}
/** 多少秒收不到任何消息就当连接已死。服务器每秒推送二十次；拔网线、换 Wi-Fi 时浏览器自己往往要几分钟才发觉 */
const SILENT = 12;
/** 联机：连接 Node 服务器。onQuiet 每秒报告已沉寂几秒（0=恢复） */
export function openRemote(url: string, onMsgs: OnMsgs, onClose: (why: string) => void, onQuiet?: (sec: number) => void): Promise<Session> {
  return new Promise((ok, no) => {
    let ws: WebSocket; try { ws = new WebSocket(url); } catch (e) { no(e); return; }
    let open = false, closed = false, quiet = 0, heard = false; const tm = setTimeout(() => { if (!open) { clearInterval(dog); ws.close(); no(new Error('连接超时')); } }, 8000);
    ws.onopen = () => { open = true; clearTimeout(tm); ok({ kind: 'remote', send: c => { if (ws.readyState === 1) ws.send(JSON.stringify(c)); }, close: () => { closed = true; clearInterval(dog); ws.close(); } }); };
    // 按次数计而不看钟表：主线程卡顿或后台节流时计时器一起变慢，不会误判
    const dog = setInterval(() => { if (!heard) return; if (++quiet > 2) onQuiet?.(quiet); if (quiet >= SILENT) end('与服务器的连接已断开'); }, 1000), end = (why: string) => { clearInterval(dog); if (closed) return; closed = true; ws.onmessage = null; ws.close(); onClose(why); };
    ws.onmessage = e => { heard = true; if (quiet) { if (quiet > 2) onQuiet?.(0); quiet = 0; } try { const ms = JSON.parse(e.data as string) as SMsg[]; onMsgs(ms); } catch (x) { console.error(x); } };
    ws.onclose = e => { if (!open) { clearInterval(dog); no(new Error('无法连接服务器')); } else end(e.reason || '与服务器的连接已断开'); };
  });
}
