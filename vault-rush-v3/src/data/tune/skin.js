// 带贴图的新角色（猫老板、兔子）：关节、表情幅度、换色。
export const SKIN = {
  parts: ['head', 'head', 'head', 'vest', 'pants', 'shoes', 'gloves', 'tail'],
  // 皮毛、兜帽、耳朵、上衣、裤子、鞋、手、尾巴各有多糙。布纹和毛绒图上已经画好，不再叠一层颗粒
  rough: [.88, .84, .88, .84, .86, .6, .84, .88],
  talk: { each: .16, secs: [.5, 2], beat: [15, 6.7] }, // 说话：一个字多久、最短最长、嘴开合的两个快慢
  root: { from: .9, span: 1.6 }, // 抬到多高开始耸肩、再过多少耸足；耸多高、收多少看各人的 root，out 是猫头大、手要多让开的
  // 护肩：胳膊往旁边抬时外沿掀多少弧度、抬高多少米、越往上再多几成；举过头时竖起多少弧度、往外挪多少米；胳膊多竖时从掀换成竖。雷达杆绕哪一点、往后让多少弧度
  guard: { tilt: .9, rise: .09, more: .7, hang: .8, push: .1, swap: [.3, .38], pole: [.158, 1.034, -.114], dodge: .5 },
  // 背带离衣服多远、多厚；从中轴哪里往外找，肩下多深开始往上拐；袖子占多少就不算躯干；比原来远出 near 以上的不贴，肩头再往上 collar 是立领，也不贴（猫的肩头高，只有兔子用得着）
  hug: { gap: .017, thick: .01, axis: .55, drop: .1, arm: 1.2, near: .035, collar: { player: .3, runner: .1 } },
  wet: .4, // 嘴唇、牙、舌头
  // 眼睛闭上时眼皮的三根骨头往前让一点，睁开时缩到脸皮后面
  lid: { out: .005, in: .06 }, sway: .2, droop: .78,
  // squint：眯得比这浅就当没眯，眼皮只露一条边不好看
  player: { hug: [1.5, .62], root: { in: .06, up: .13, out: .2 }, squint: .3, jaw: 5.2, open: .2, brow: .55, up: .016, down: -.018, arch: .5, turn: .2, lip: .22, lift: .007, wide: .3 },
  runner: { root: { in: .06, up: .13 }, squint: .5, jaw: 7.6, open: .3, brow: .35, up: .006, down: -.006, arch: .4, turn: .18, lip: .18, lift: .006, wide: .25,
    // 抱大件、捧金条：肩前抬、外展、肘、后仰；大件多一个离身多远
    two: [.84, -.06, .3, .06, .37], stack: [.56, .02, .5, .16],
    // 挎包和背带沿用原来的件，照新身材收窄、抬高
    wear: { bag: { s: 1.16, x: .012, z: .012 }, straps: { s: 1.16, sx: .97, sz: .86, z: -.004 } } },
  // 低面那一批共用一份。肩膀是整件的圆头，转起来不拧衣服，抬手时只稍微往上耸；who 里写各人不一样的：
  // spread 举过肩时往外撇多少弧度（大头、大帽子要多撇），hug 抱头的 [屈肘, 外展, 抬肩]，wear 手电、盾牌握在拳心要挪多少米
  lite: { root: { in: 0, up: .05 }, squint: .4, jaw: 6, open: .25, brow: .35, up: .008, down: -.008, arch: .4, turn: .2, lip: .15, lift: .005, wide: .2 },
  who: {
    muscle: { brow: .5, up: .012, down: -.01, turn: .25 }, smith: { spread: .8 }, teller: { spread: .72 }, courier: { spread: .6 }, lady: { spread: .95, hug: [1.75, .55, 1.75] },
    tourist: { spread: .55 }, wang: { spread: .55 }, reader: { spread: .5 },
    guard: { wear: { light: { x: -.009, y: .009, z: .072 } } },
    chen: { spread: .5 }, mei: { spread: .5 }, qiang: { spread: .5 }, bard: { spread: .6 }, sun: { spread: .5 }, bean: { spread: 1 }, kid: { spread: .9 }, auntie: { spread: .7 }, office: { spread: .55 },
    swat: { wear: { shield: { x: -.01, y: .086, z: -.075 } } },
  },
  // 换色只认几种原色：[红, 绿, 蓝]，按离谁近来染
  keep: [218, 146, 78], // 裤子的土黄，挨着上衣，换色时不动它
  mixed: { bias: 60, lean: .36, light: [165, 225] }, // light：多暗算深棕、多亮算耳窝。 一种颜色就说得通的别硬拆成两种（颜色差的平方）；少的那种不到 lean 成就不算
  dye: { red: [205, 38, 30], cream: [246, 220, 178], brown: [112, 58, 36], inner: [236, 142, 84] },
};
