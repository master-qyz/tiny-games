// 定稿的摆位，游戏坐标，单位米。纸箱猫的脸比原来的箱盖靠前，眼睛和吸管跟着新脸走。
export const PAPER_FIT = {
  eye: { x: .337, y: 1.505, z: .76 }, whisker: { x: 1.09, y: 1.29, z: .92 },
  coin: { x: .205, y: .62, z: .955, rx: -.1 }, bell: { x: -.395, z: 1.03 },
  hug: { rx: -.65, rz: -.12 }, tape: .335,
};
// 灯笼杆按街坊的手心摆，菜摊和原来一样要给盖着蓝布的礼花筒让路。
export const PROP_FIT = {
  pole: { x: .22, y: 1.38, z: .115, rz: -.2, rx: .16 }, stall: { x: -.04, z: .86 }, hook: .44,
  grip: { y: .2, z: -.14 },
  pool: { duck: { y: -.04, z: 2.1 }, foam: .52 },
  post: { dx: -.036, sx: .81 }, sign: { w: 1.1, h: .5, lift: .006 },
};
