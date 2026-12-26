// 预渲染线程：主线程给 id，按序合成后移交数组所有权。
import { specOf } from './dsp/specs';
import { impulse } from './dsp/beds';
const q: string[] = []; let busy = false; const S = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };
const run = () => {
  const id = q.shift(); if (!id) { busy = false; return; } busy = true;
  const g = id.startsWith('ir@') ? impulse(Number(id.slice(3))) : specOf(id)?.();
  if (g) { let r = g.next(); while (!r.done) r = g.next(); S.postMessage({ id, s: r.value }, r.value.ch.map((c) => c.buffer as ArrayBuffer)); }
  setTimeout(run, 0); // 让出一拍，好收到插队请求
};
S.onmessage = (e: MessageEvent) => { const { ids, front } = e.data as { ids: string[]; front?: boolean }; if (front) { for (const x of ids) { const i = q.indexOf(x); if (i >= 0) q.splice(i, 1); } q.unshift(...ids); } else q.push(...ids); if (!busy) { busy = true; setTimeout(run, 0); } };
