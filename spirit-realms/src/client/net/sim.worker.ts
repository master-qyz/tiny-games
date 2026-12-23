import { SimHost, type HostIn } from './host';
const h = new SimHost(o => (self as unknown as Worker).postMessage(o));
self.onmessage = e => h.recv(e.data as HostIn);
(self as unknown as Worker).postMessage({ t: 'ready' });
