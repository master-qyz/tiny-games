// 银行里的家具：每件的占地、高度与模型工厂。maps.js 的 props 用这里的名字摆放，level.js 负责落位与碰撞。
// w 左右宽、d 进深、h 高（米），原点在底部中心，正面朝 +Z。h ≤ 1.1 的家具扔出去的钱袋能从上方飞过。
// 工厂用 props.js 的 cachedMesh 方式建模，返回 Group；同一件重复摆放共用几何体并进静态批。
import { box as box0, cachedMesh } from '../art/kit.js';
import * as THREE from 'three';

const stub = (w, d, h, c) => () => { const g = new THREE.Group(); g.add(cachedMesh(`furn_stub_${w}_${d}_${h}_${c}`, (k) => k.add(box0(w, h, d, 0.03), c, 'satin', { y: h / 2 }))); return g; };
const F = (w, d, h, c, o = {}) => ({ w, d, h, make: stub(w, d, h, c), ...o });
export const FURN = {
  // 营业厅
  counter:   F(2, 0.7, 1.05, '#8a4e2c'),            // 柜台段，可首尾相接
  glass:     F(2, 0.7, 1.9, '#9fd0dc'),             // 带防弹玻璃的柜台段（挡人挡抛物，不挡视线观感）
  rope:      F(2, 0.24, 0.95, '#e0a63a'),           // 排队绒绳，两头立柱
  stand:     F(0.8, 0.8, 1.05, '#1f6f6b'),          // 填单台
  atm:       F(0.95, 0.7, 1.75, '#1f6f6b'),         // 取款机
  sofa:      F(2, 0.85, 0.8, '#b0402c'),
  armchair:  F(0.9, 0.9, 0.8, '#b0402c'),
  tea:       F(1.1, 0.6, 0.45, '#a9683c'),          // 茶几
  bench:     F(1.6, 0.5, 0.45, '#a9683c'),
  planter:   F(2, 0.6, 0.95, '#3f8f55'),            // 长条绿植槽
  pillar:    F(0.9, 0.9, 2.2, '#fff3d8'),           // 大厅立柱（截到不挡镜头的高度）
  kiosk:     F(1.8, 1, 1.05, '#1f6f6b'),            // 大堂经理台
  security:  F(2.2, 0.9, 1.05, '#30568f'),          // 安检台
  scanner:   F(1.6, 0.3, 2, '#9db0b4', { gate: 1.1 }), // 安检门：中间净宽 1.1m 可以穿过，只有两根立柱是实心
  vending:   F(1, 0.8, 1.85, '#ef4a2a'),
  // 办公区
  workdesk:  F(1.7, 0.8, 0.8, '#a9683c'),           // 办公桌（带电脑、椅子朝 −Z）
  boss:      F(2.2, 1, 0.8, '#5f2f1c'),             // 行长大班台
  meeting:   F(2.6, 1.2, 0.78, '#a9683c'),
  screen:    F(2, 0.14, 1.3, '#d9c08d'),            // 办公隔断
  cabinet:   F(0.9, 0.5, 1.3, '#9db0b4'),           // 文件柜
  bookcase:  F(1.8, 0.45, 1.9, '#8a4e2c'),
  copier:    F(0.9, 0.7, 1.1, '#e8e2d2'),
  cooler:    F(0.42, 0.42, 1.3, '#9fd0dc'),         // 饮水机
  // 金库与后勤
  cage:      F(2, 0.12, 1.7, '#9db0b4'),            // 铁丝网隔断
  counting:  F(1.9, 0.9, 0.86, '#6d8086'),          // 点钞台（点钞机、散钞）
  archive:   F(1.8, 0.5, 1.6, '#6d8086'),           // 金属档案架
  trolley:   F(1.1, 0.62, 0.9, '#ffc23d'),          // 空推车
  crates:    F(1.1, 1.1, 1.3, '#b07a45'),           // 木箱垛
  generator: F(1.8, 1, 1.4, '#3f6a72'),             // 配电柜 / 机柜
  // 博物馆 / 珠宝行
  plinth:    F(0.7, 0.7, 1.3, '#fff3d8'),           // 展台上的花瓶 / 半身像
  sculpture: F(1.2, 1.2, 2.1, '#d9c9a8'),           // 大件雕塑
  panel:     F(2.4, 0.26, 1.9, '#efe0c0'),          // 展墙
};
