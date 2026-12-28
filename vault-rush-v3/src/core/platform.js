// 网页和桌面版的分界：桌面壳在 globalThis.desktop 上放一个对象，这里是游戏里唯一认它的地方（prefs、i18n、pad 为了能先跑，各自直接看了一眼）
const D = globalThis.desktop;
/** 只活在内存里的假 localStorage：沙箱里连碰一下真的都会抛错 */
export const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, memory: true }; };
const local = () => { try { const s = globalThis.localStorage; s.getItem('x'); return s; } catch { return memory(); } };

export const isDesk = !!D, isDeck = !!D?.deck;
export const storage = D?.storage || local();              // 存档放哪：给 new State(storage)
export const quit = () => D?.quit?.();
export const setWindow = (w) => D?.setWindow?.(w);         // 'full' 或 '1280x720'
export const lastWindow = () => D?.lastWindow?.() || '1280x800'; // 上次选的窗口大小
export const onFull = (f) => D?.onfull?.(f);                // 不是在游戏里点的：F11、Alt+Enter、苹果的绿灯
export const achieve = (id) => D?.steam?.achieve?.(id);    // 现在 steam 恒为空；以后只改桌面壳一处
export const shareFile = async ({ name, text }) => {       // 导出存档文件：桌面版写盘；iPad 走分享菜单；其余下载
  if (D?.saveFile) return D.saveFile(name, text);
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e?.name === 'AbortError') return false; }
  const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return true;
};
if (isDeck && globalThis.document) document.documentElement.dataset.deck = '';
