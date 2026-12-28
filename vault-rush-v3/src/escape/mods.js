// 撤离场景的插件：钩子总表。写法、三种叫法和银行一样（见 heist/mods.js 头上），文件放进 escape/mods/，modlist.js 自动登记。场景在插件里叫 E。
//   order：拖斗、拖板 200 · 大活 240 · 招牌的路上本事 500 · 突发 700
// 名字和银行里相同、意思不同的：drive（这里是改驾驶输入）、tool、hurt、near
export const HOOKS = {
  plan: 'fold',      // (sections)      路段刚编排好 → 换过的段落（夜市、修路、借板车）
  build: 'call',     // ()              布景预热之后、剔除之前：建模型。之后不许再新建材质
  hud: 'call',       // (root)          HUD 建好之后
  start: 'call',     // ()              开场演出结束
  drive: 'call',     // (ctl, dt)       改 ctl.x / ctl.y / ctl.nitro
  act: 'first',      // ()              撒钱键 → 真 = 用掉了，不撒钱、不扣钱
  tool: 'first',     // ()              道具键 → 真 = 用掉了
  buttons: 'first',  // ()              → { action, tool } 换按钮字；建好后和 E.relabel() 时叫
  update: 'call',    // (dt, raw)       警车动完、碰撞结算之前
  hurt: 'fold',      // (dmg, H)        扣车况之前，返回新伤害。H = { what, v, side, o }
  dying: 'first',    // (kind)          车要报废 → 真 = 救回来了，插件自己把 van.hp 改回去
  lose: 'fold',      // (frac, label)   这一下掉几成货
  spikes: 'first',   // (o)             轧上钉刺带 → 真 = 没事
  near: 'call',      // (n)             擦车
  threw: 'call',     // (s, x)          撒钱以后
  flung: 'call',     // (o)             撞飞一件障碍
  ram: 'call',       // (p, H)          和警车撞上、算伤害之前：可改 H.me H.it H.mass
  police: 'first',   // (p, dt)         每辆警车每帧想事情之前 → 真 = 这一帧归我开
  wreck: 'call',     // (p, why)        一辆警车报废
  jump: 'call',      // ()              起飞
  land: 'call',      // (air)           落地，飞了几秒
  win: 'call',       // ()              逃掉了
  end: 'call',       // (ok)            出结果之前
  dispose: 'call',   // ()              离场
};
/** E.mult 的键。另有 E.lead（秒，正 = 警察早到）、van.tail（车尾多伸出几米）、van.fit（碰撞半宽半长） */
export const MULTS = ['hurt', 'loss', 'near', 'speed', 'turn', 'grip', 'nitro', 'police'];
