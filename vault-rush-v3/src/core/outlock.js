// 同一个浏览器开了两页：第二页开机时存档里也写着“出门了”。是上一单中途关了网页，还是另一页正打着？光看存档分不出来。
// 出门时占一把浏览器的锁，回街就放；关网页、浏览器崩了，锁自动没了。开机时锁还在 = 另一页正打着，那一单别去收尾。
// 几页都能占（shared）。旧浏览器、沙箱里没有锁：照老办法当成关了网页
const NAME = 'vault-rush-v3-out', AGAIN = 250; // 刷新网页时旧页那把锁可能还没来得及放：隔多少毫秒再看一眼
let free = null;
const locks = () => { try { return globalThis.navigator?.locks || null; } catch { return null; } };

export function holdOut() {
  const K = locks(); if (free || !K) return; let mine; const until = new Promise((r) => { mine = r; }); free = mine;
  try { K.request(NAME, { mode: 'shared' }, () => until)?.catch?.(() => {}); } catch { /* 沙箱不让用 */ }
}
export function dropOut() { free?.(); free = null; }
const held = async (K) => { try { return !!(await K.query()).held?.some((l) => l.name === NAME); } catch { return false; } };
/** 另一页是不是正打着一单 */
export async function outElsewhere() { const K = locks(); if (!K || !(await held(K))) return false; await new Promise((r) => { setTimeout(r, AGAIN); }); return held(K); }
