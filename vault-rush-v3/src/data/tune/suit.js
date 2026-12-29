// 袖山最上端留在肩窝，抬臂时内侧不会离开衣身。单位米。
export const SLEEVE = { start: .88, span: .094, inner: .09, width: .096 };
// 举手时向外让开下巴。扛袋时分别调右肩前后、外展、屈肘，让手掌兜在袋底。
// stack 是捧金条时双肩前后、外展、屈肘和身体前倾。seated 是坐下时的缩放，sink 和 nod 让戴高帽的坐低、点头。扛袋时 sackTilt 让耳朵、帽檐向另一侧歪，sackZ 让袋口避开后脑。
export const SUIT_POSE = {
  swat: { seated: .81, sack: [2.79, .46, .95], stack: [.83, -.42, .33, .08] },
  guard: { sackY: .48, sack: [3.2, .45, .82], stack: [.75, -.31, .55, .06] },
  runner: { seated: .784, sackY: .51, sackZ: -.385, sackTilt: -.14, spread: .62, sack: [3.24, .38, .81], stack: [.79, -.14, .28, .16] },
  muscle: { seated: .79, spread: .31, sack: [2.73, .35, 1.08], stack: [.49, -.52, .42, -.13] },
  smith: { seated: .765, sink: .1, nod: .135, sackTilt: -.2, sackY: .51, sackZ: -.46, spread: .46, sack: [3.07, .47, 1.26], stack: [.78, -.26, .28, 0] },
  hacker: { seated: .82, sackY: .465, sackZ: -.375, spread: .59, sack: [3.4, .34, .45], stack: [.79, -.32, .68, .33] },
  driver: { seated: .83, sackY: .53, spread: .43, sack: [2.78, .59, 1.16], stack: [.64, -.20, .68, .12] },
};
// 双手抱画和大件：[抬肩，外展，屈肘，前倾，怀抱点前后，捧金条前后]。前后用人物局部的米。
export const HOLD = {
  player: [1.08, -.28, .44, -.05, .42, .44], guard: [1.03, -.22, .44, 0, .45, .43],
  runner: [1.09, -.1, .38, .06, .32, .39], muscle: [1.02, -.52, .34, -.06, .46, .46],
  smith: [1.06, -.22, .32, .02, .46, .48], hacker: [1.04, -.1, .43, .09, .28, .38],
  driver: [1.08, -.14, .42, .03, .42, .46], swat: [1.06, -.38, .34, .02, .46, .49],
};
// 货车侧窗的挂点修正 [往车里收、往下坐]。高处给举起的手和帽子留空，低处让短胳膊留在门里。甩手时再抬起、往车头挪。
export const VAN_WINDOW = { lift: .72, shift: .21, fit: { runner: [.12, .175], muscle: [.17, .28], smith: [.205, .19], hacker: [.1, .04], swat: [.02, .025] } };
// 盾牌握在左手，抵消抬臂，随步子轻轻晃。
export const SHIELD_SWAY = .17;
// 图纸总高 / 建模时的整图高度，含头饰。装配时抵消角色的体型缩放，骨骼和挂点不动。
export const SUIT_HEIGHT = { runner: 1.94 / 1.8, muscle: 2.02 / 1.66, smith: 1.99 / 1.99, hacker: 1.85 / 1.615, driver: 1.78 / 1.59, swat: 1.92 / 1.58 };
// 腰上沿跟着胯骨，转身或坐下时裤腿仍接在腰上。
export const TROUSERS = { start: .47, span: .18 };
