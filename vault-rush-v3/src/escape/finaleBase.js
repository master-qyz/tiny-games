// 终局的底子：每种终局都从这里长出来，没写的就是“照常跑”。四种在 finale.js（车库、火车、吊桥）和 finaleHome.js（老街牌坊）
import * as THREE from 'three';

export class Finale {
  constructor(g) { this.g = g; this.on = false; this.t = 0; this.root = new THREE.Group(); g.scene.add(this.root); }
  ground() { return 0; }
  pitch() { return 0; }
  margin() { return null; }
  /** 警车是否正撞在终局机关上：返回原因文字或 null */
  blocks() { return null; }
  /** 收队距离：警车最多追到哪个 s；null 表示照常缠斗 */
  leash() { return null; }
  /** 残骸和警车穿不过去的地方（墙、卷帘门、火车）：分离碰撞时每一轮都会问一遍 */
  fence() {}
  /** 需要刹停的位置 */
  stopAt() { return null; }
  /** 车毁之后残骸与围上来的警车最多滑到哪里（卷帘门、火车、断桥） */
  barrier() { return Infinity; }
  begin() { this.on = true; }
  hud() { return null; }
}
