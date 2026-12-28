// 街上的演出：street/show/<名>.js 默认导出一段 { id, pri, secs, run(ctx), settle() }，combine/<套>.js 是四套拼装。settle 必写：跳过或出错时直接摆到结束的样子
let S = {}, C = {}; try { S = import.meta.glob(['./*.js', '!./index.js'], { eager: true }); C = import.meta.glob('./combine/*.js', { eager: true }); } catch { /* node 里没有 glob */ }
const byId = (F) => { const t = {}; for (const p in F) if (F[p].default) t[p.match(/([^/]+)\.js$/)[1]] = F[p].default; return t; };
export const SHOWS = byId(S), COMBINE = byId(C);
