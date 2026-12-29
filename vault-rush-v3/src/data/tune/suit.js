// 袖山最上端留在肩窝，抬臂时内侧不会离开衣身。单位米。
export const SLEEVE = { start: .88, span: .094, inner: .09, width: .096 };
// 举手时向外让开下巴。扛袋时分别调右肩前后、外展、屈肘，让手掌兜在袋底。
// stack 是捧金条时双肩前后、外展、屈肘和身体前倾。seated 是坐下时的缩放，给车顶留空。扛袋时 sackTilt 让耳朵、帽檐向另一侧歪，sackZ 让袋口避开后脑。
export const SUIT_POSE = {
  runner: { seated: .784, sackTilt: -.14, spread: .62, sack: [3.2, .44, .96], stack: [.71, -.14, .28, .06] },
  muscle: { seated: .79, spread: .31, sack: [2.51, .35, 1.16], stack: [.49, -.52, .42, -.13] },
  smith: { seated: .68, sackTilt: -.2, sackZ: -.48, spread: .46, sack: [2.99, .47, 1.42], stack: [.78, -.26, .28, 0] },
  hacker: { seated: .82, spread: .59, sack: [3.57, .40, .44], stack: [.78, -.32, .68, .30] },
  driver: { seated: .83, spread: .43, sack: [2.63, .59, 1.28], stack: [.64, -.20, .68, .12] },
};
// 盾牌握在左手，抵消抬臂，随步子轻轻晃。
export const SHIELD_SWAY = .17;
// 图纸总高 / 建模时的整图高度，含头饰。装配时抵消角色的体型缩放，骨骼和挂点不动。
export const SUIT_HEIGHT = { runner: 1.94 / 1.8, muscle: 2.02 / 1.66, smith: 1.99 / 1.99, hacker: 1.85 / 1.615, driver: 1.78 / 1.59, swat: 1.92 / 1.58 };
// 腰上沿跟着胯骨，转身或坐下时裤腿仍接在腰上。
export const TROUSERS = { start: .47, span: .18 };
