// 老街的店和广场摆设（空壳：总装由老街那个包写进来）：street/shops/<店 id>.js、street/decor/<摆设 id>.js 各默认导出一份，放进来就登记
let S = {}, D = {}; try { S = import.meta.glob('./shops/*.js', { eager: true }); D = import.meta.glob('./decor/*.js', { eager: true }); } catch { /* node 里没有 glob */ }
const byId = (F) => { const t = {}; for (const p in F) if (F[p].default) t[p.match(/([^/]+)\.js$/)[1]] = F[p].default; return t; };
export const SHOP_ART = byId(S), DECOR_ART = byId(D);
