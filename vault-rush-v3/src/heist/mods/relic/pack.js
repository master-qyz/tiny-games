// 抱着走的老物件身上有好几块会动的（水、鱼、头、帽子）：各画各的，一块就要两次绘制。这里把它们收成一批，画面一次、影子一次。
// 不进全场那一批：抱在身前的东西要排在主角剪影之后画。做法同 skill/count.js 里身上挂的那几件。
import { ToyBatch } from '../../batch.js';
import { FRONT } from '../../items.js';

/** 在 hud() 里叫，不能更早：build 之后引擎才装剔除，会把先挂上的“渲染前抄位置”顶掉，东西就看不见了。root 底下的玩具材质网格全收进去，照样各动各的。返回这一批，离场时叫 dispose() */
export function packed(S, root) {
  if (new URLSearchParams(location.search).has('nobatch')) return null; const all = []; root.traverse((o) => { if (o.isMesh) { o.userData.solo = false; o.renderOrder = 0; all.push(o); } });
  const B = new ToyBatch(S); B.build(root); if (B.mesh) { B.mesh.name = 'relic'; B.mesh.renderOrder = FRONT; } for (const o of all) { o.userData.solo = true; o.renderOrder = FRONT; } return B;
}
