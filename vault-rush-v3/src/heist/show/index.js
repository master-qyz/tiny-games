// 进场演出：heist/show/<地点 id>.js 默认导出一个类（写法同 breakin.js 的那个），放进来就登记。没有自己演出的地点照老样子破门
let F = {}; try { F = import.meta.glob(['./*.js', '!./index.js'], { eager: true }); } catch { /* node 里没有 glob */ }
export const SHOWS = {}; for (const p in F) if (F[p].default) SHOWS[p.slice(2, -3)] = F[p].default;
