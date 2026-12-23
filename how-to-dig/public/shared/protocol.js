// 网络编码：普通消息走 JSON，地形增量走二进制
export function encode(msg) {
  if (msg.t !== 'terr') return JSON.stringify(msg);
  const n = msg.c.length, m = msg.wi.length;
  const buf = new ArrayBuffer(8 + n * 5 + m * 3), d = new DataView(buf);
  d.setUint8(0, 1); d.setUint8(1, msg.reset); d.setUint16(2, n, true); d.setUint16(4, m, true);
  let o = 8;
  for (let i = 0; i < n; i++, o += 5) { d.setUint16(o, msg.c[i], true); d.setInt16(o + 2, msg.h[i], true); d.setUint8(o + 4, msg.pk[i]); }
  for (let i = 0; i < m; i++, o += 3) { d.setUint16(o, msg.wi[i], true); d.setUint8(o + 2, msg.w[i]); }
  return buf;
}
export function decode(data) {
  if (typeof data === 'string') return JSON.parse(data);
  const d = new DataView(data), n = d.getUint16(2, true), m = d.getUint16(4, true);
  const msg = { t: 'terr', reset: d.getUint8(1), c: new Uint16Array(n), h: new Int16Array(n), pk: new Uint8Array(n), wi: new Uint16Array(m), w: new Uint8Array(m) };
  let o = 8;
  for (let i = 0; i < n; i++, o += 5) { msg.c[i] = d.getUint16(o, true); msg.h[i] = d.getInt16(o + 2, true); msg.pk[i] = d.getUint8(o + 4); }
  for (let i = 0; i < m; i++, o += 3) { msg.wi[i] = d.getUint16(o, true); msg.w[i] = d.getUint8(o + 2); }
  return msg;
}
