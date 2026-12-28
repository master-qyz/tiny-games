// 特殊地点的家具模型：art/special/<地点 id>.js 导出 MAKE = { 家具 kind: (参数) => 模型 }，放进来就登记。同一个目录里没有 MAKE 的文件（广场摆设）跳过
let F = {}; try { F = import.meta.glob(['./*.js', '!./index.js'], { eager: true }); } catch { /* node 里没有 glob */ }
export const MAKE = {};
for (const p in F) for (const k in F[p].MAKE || {}) { if (MAKE[k]) throw new Error(`家具 ${k} 登记了两次：${p}`); MAKE[k] = F[p].MAKE[k]; }
