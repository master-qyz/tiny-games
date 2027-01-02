// 后台线程合成素材：主线程发来有序清单，逐个算好波形传回去。只做纯计算，不碰 WebAudio。
import { renderVariant } from './sfx.js';
import { renderLoop } from './loops.js';
import { rawSample } from './synth.js';

const done = new Set(), key = (job) => job.slice(0, 3).join();
let queue = [], busy = false, playing = false;
const step = () => {
  let job;
  do {
    const i=playing?queue.findIndex(j=>!j[3]):0;
    if(i<0 && queue.length){busy=false;postMessage(null);return;}
    job=i>0?queue.splice(i,1)[0]:queue.shift();
  }while(job && done.has(key(job)));
  if (!job) { busy = false; postMessage(null); return; }
  done.add(key(job));
  const [k, a, b] = job;
  const out = k === 's' ? renderVariant(a, b) : k === 'l' ? renderLoop(a) : rawSample(a, b).slice(); // 乐器采样自己还要用，传副本
  postMessage([k, a, b, out], k === 'l' ? out.map((x) => x.data.buffer) : [out.buffer]);
  setTimeout(step, 0); // 让出一拍，好收新的清单
};
onmessage = ({data}) => {
  if(typeof data==='boolean'){playing=data;if(!queue.length)return;}
  else {queue=data;done.clear();}
  if(!busy){busy=true;step();}
};
