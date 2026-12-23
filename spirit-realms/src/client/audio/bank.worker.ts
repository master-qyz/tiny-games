/** 采样生成线程：收到键名，回传波形（所有权转移，零拷贝）。 */
import { generate } from './bank';
const port = self as unknown as { onmessage: (e: MessageEvent<string>) => void; postMessage(m: unknown, t: Transferable[]): void };
port.onmessage = e => { const r = generate(e.data); port.postMessage({ key: e.data, ...r }, r.ch.map(c => c.buffer)); };
