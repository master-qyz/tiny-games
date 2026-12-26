// 显卡上下文丢失后的重烤。iPad 切后台太久或内存紧张时，浏览器会收走显卡上下文再还回来：普通贴图和模型 three 会自己重传，
// 但“在显卡上画出来的贴图”（环境反射、天空、地砖、灯光图、细节纹理）没有原稿，不重画就是一片黑。谁烤的，谁在这里登记怎么重烤。
const jobs = new Map();
/** 登记或（fn 为 null 时）注销。同名覆盖 */
export const onRebake = (name, fn) => { if (fn) jobs.set(name, fn); else jobs.delete(name); };
export function rebakeAll(renderer) { for (const [k, f] of jobs) try { f(renderer); } catch (e) { console.warn('重烤失败', k, e); } }
