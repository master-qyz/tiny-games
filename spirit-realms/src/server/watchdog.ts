/** 看门狗：所有房间共用一个线程，任何一处死循环都会冻住全服，连停机信号也处理不了。旁边的线程发现主线程久无心跳便强行结束进程，由托管平台重启；
 *  卡在某间房里时把它的存档改名隔离（.stuck，不删除），免得一重启又被同一份存档卡死。 */
import { Worker } from 'node:worker_threads';

const CODE = `const { workerData: { mem, dir, limit } } = require('worker_threads'), fs = require('fs'), beat = new Int32Array(mem, 0, 1), room = new Uint8Array(mem, 4, 8); let last = -1, still = 0;
setInterval(() => { const n = Atomics.load(beat, 0); if (n !== last) { last = n; still = 0; return; } if (++still < limit) return;
  const code = String.fromCharCode(...room).replace(/\\0+$/, ''); let note = '';
  if (/^[A-Z0-9]{5}$/.test(code)) try { fs.renameSync(dir + '/' + code + '.json', dir + '/' + code + '.json.stuck'); note = '，正在推进房间 ' + code + '，其存档已隔离为 ' + code + '.json.stuck'; } catch (e) { note = '，正在推进房间 ' + code + '（隔离失败：' + e.message + '）'; }
  try { fs.writeSync(2, '[看门狗] 主线程 ' + limit + ' 秒没有响应' + note + '。结束进程，等待重启。\\n'); } catch {} process.kill(process.pid, 'SIGKILL'); }, 1000);`;
/** 返回登记函数：开始推进某间房时报上房间码，结束时传空串 */
export function watchdog(dir: string, limit: number): (code: string) => void {
  if (!(limit > 0)) return () => {};
  const mem = new SharedArrayBuffer(12), beat = new Int32Array(mem, 0, 1), room = new Uint8Array(mem, 4, 8), w = new Worker(CODE, { eval: true, workerData: { mem, dir, limit } });
  w.unref(); w.on('error', e => console.error('[看门狗]', e)); setInterval(() => Atomics.add(beat, 0, 1), 1000).unref();
  return code => { for (let i = 0; i < 5; i++) room[i] = i < code.length ? code.charCodeAt(i) : 0; };
}
