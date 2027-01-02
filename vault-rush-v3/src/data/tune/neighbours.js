// 说话用原来的包顶骨。只改嘴在脸上的位置，坐标按模型静止姿势量。
export const LIP_Y = { uncle: 1.376, guard: 1.376, guard2: 1.376, student: 1.34, milk: 1.393, mum: 1.24, guide: 1.34, sales: 1.414, smith: 1.45, kid: 1.2, wang: 1.19, chen: 1.126, bean: 1.13, auntie: 1.184, teller: 1.122, qiang: 1.17, sun: 1.179, bard: 1.2, mei: 1.251, long: 1.31, clerk: 1.121, office: 1.189 };
export const HEM = { start: .56, fall: .22, side: .09, back: -.08, front: .12, base: .3, lift: .5 };
// 固定色号对应烘焙时的衣料。左边是底色，右边是三级换色。
export const NEW_DYES = {
  chen: { '713818': '#de341e' }, bean: { e7a053: '#ffbb22' }, sun: { ffc32a: '#ffac00' }, mei: { ffdfb6: '#a73343' }, qiang: { ad201f: '#ec331c' },
};
export const UNIFORM = { granny: '75336b', teller: '275254', clerk: '39405b', lady: 'a41536', reader: 'da8c44', tourist: '0e969c', courier: 'ff9414' };

export const OLD_DYES = {
  auntie: { top: '527927', legs: '512a31' }, office: { top: 'f9e2bf', legs: '303347', trim: 'c22321' }, kid: { top: 'ffc728', legs: '38699e', shoe: 'c83129' },
  uncle: { top: 'fff6e4', legs: '384763', shoe: '6a3420', trim: '44a1c7' }, student: { top: 'f96929', legs: '384763', shoe: 'fff6e4', trim: '226451' },
  milk: { top: 'fff6e4', legs: '38699e' }, mum: { top: 'f46582', legs: '6a3420', skirt: 'ac2444' },
};

export const STILL = {
  road: { h: .46, y: 0 }, barber: { h: .49, y: 1.31, z: .02 }, wax: { h: .41, y: .144 }, suit: { sx: 1.24, sy: .86, sz: 1.15 },
};
// 带道具时把袖口和手掌接回原来的手心。依次是向外、向上、从哪儿开始接、到哪儿接完。
export const HAND_FIT = {
  uncle: [-.148, -.088, 1.17, .68], guard: [-.14, -.088, 1.17, .68], milk: [.098, -.15, 1.13, .76], student: [-.02, -.17, 1.16, .79], mum: [0, -.19, 1.1, .79], kid: [-.035, -.09, 1, .71],
  guide: [.017, -.165, 1.13, .79], sales: [.017, -.21, 1.16, .81], smith: [-.07, -.13, 1.23, .77],
};
// 舞扇柄相对手心的偏移，朝外扇开。左右手互为镜像。
export const FAN_GRIP = { out: .119, up: -.008, front: .119, tilt: 2.02, pitch: -.38 };
// 铁匠裤脚伸进靴筒的高度，两档共用。
export const BOOT_CUFF = .18;

// 每列一整身。第一套留原画，用肤色、发色和上衣一起换，鞋和胸前的印花不跟着换。
export const CLOSET = {
  skin: ['#ffa464', '#efaa75', '#e08a51', '#ffb680', '#f09b5d'],
  uncle:   ['#ffefe8', '#98c8d6', '#f5cb78', '#92c5a2', '#d59b87'],
  auntie:  ['#749226', '#d8508a', '#319a91', '#da7336', '#8661bd'],
  office:  ['#ffdcaf', '#91badc', '#e49776', '#92c9ae', '#bf9dd3'],
  milk:    ['#2b59aa', '#b53735', '#288575', '#714a9a', '#bd7022'],
  student: ['#fb6b13', '#3a8ac8', '#5aae5a', '#d64147', '#855cc0'],
  mum:     ['#ff597a', '#41a999', '#e79732', '#9167ad', '#6699cb'],
  kid:     ['#ffbe04', '#ef5a3a', '#47a8d8', '#80bb46', '#ea6298'],
};
// 新贴图的布料、头发、皮肤原色。限制部位，免得白鞋和眼白也跟背心换色。
export const STREET_DYES = {
  uncle:   { top: 'ffede8', hair: '652f1c', skin: 'ffa362', face: [.03, 1.7, .26], shades: ['#60331b', '#5a4040', '#492924', '#817069', '#8e4b2c'] },
  auntie:  { top: '77911f', hair: '652815', skin: 'ffa464', face: [.16, 1.37, .23], shades: ['#652815', '#6a3a24', '#716069', '#41241e', '#873518'] },
  office:  { top: 'ffdab0', hair: '602914', skin: 'fb995a' },
  milk:    { top: '2553aa', hair: '3d2520', skin: 'ffab78' },
  student: { top: 'ff6812', hair: '452325', skin: 'ffa86c' },
  mum:     { top: 'ff577e', hair: '4b2a21', skin: 'ffb07b' },
  kid:     { top: 'ffbf0a', hair: '282422', skin: 'ffad77', face: [.06, 1.32, .24], shades: ['#282422', '#462a22', '#523221', '#212020', '#392322'] },
};
// 三级的小变化。第三项为 3 的只改眼镜、猫耳，其余只改衣服。
export const KEEPER_DYES = {
  chen: ['713818', '#dd321f', 3], mei: ['ffcf93', '#c84554'], long: ['b61510', '#e39316'],
  qiang: ['b8201b', '#e88315'], sun: ['ffc32a', '#ff9a00'], bard: ['372d50', '#275575'], bean: ['e7a053', '#ffcd29', 3],
};
// 沿用老街的扮相。零件名、身上哪根骨、缩放、偏移。
export const COSTUME = {
  chef: [['chef', 'hat', 'head', 1, 0, .02, -.04], ['uncle', 'apron', 'chest', 1.08, 0, -.17, .07]],
  apron: [['uncle', 'apron', 'chest', 1.08, 0, -.17, .07]],
  straw: [['straw', 'hat', 'head', 1, 0, 0, -.04]], cap: [['cap', 'hat', 'head', 1, 0, 0, -.04]],
  florist: [['auntie', 'straw', 'head', 1, 0, .07, 0]],
  dance: [['auntie', 'flower', 'head', 1, -.03, -.015, .045]],
  lion: [['student', 'lion', 'head', 1, 0, 0, 0]],
  student: [['student', 'bag', 'chest', .78, 0, .115, -.04], ['student', 'straps', 'chest', .81, 0, .085, -.01]],
  long: [['long', 'upgrade', 'chest', 1, 0, -.08, -.005]],
};

// 旧版头顶离地高度，单位米。新骨架按这个高度缩放，省去解开整套旧网格的时间。
export const HEIGHT = { chen: 1.6176, mei: 1.7196, long: 1.6644, qiang: 1.782, bard: 1.6824, sun: 1.7976, sales: 1.6836, guide: 1.6806, bean: 1.7325, wang: 1.806, clerk: 1.6872, teller: 1.7736 };
export const STREET_PRINT = { edge: 8, cell: 256, side: 2048, far: 1040, share: 24, head: 350, dark: .22, trim: .045, ears: 1.405, glasses: .16, rim: 153, hair: 178, red: 1.45, fringe: 86, max: 1500, slice: 10, keep: 40 };

// 握报纸时肘放松、双手往前伸。拍照时手掌夹住机身两侧。长柄和鼓槌的偏移按道具原点记。
// 鼓和身后的门框错开，小豆往台阶外沿坐。揭幕和扑面粉袋由演出自己取偏移。
export const STAND = { drum: [-.54, 0], tell: [0, .07], step: .064, doze: .2, chess: .71, curtain: { tea: .55, club: .99 }, sacks: { bean: .24, qiang: .18 }, photo: [.34, .38], push: .32, queue: 1.12, box: .24, toe: .25, kerb: [[9.8, -4.2], [9.56, -1.12], [10.56, .4], [10.76, 4.5], [10.55, 10.9]] };
export const HANDS = {
  erhu: { left: [1.55, -.13, .68, 0], right: [.94, -.12, .31, 0], lean: .08, tilt: .14, tempo: 4.2, bow: .27, rod: .018, body: .09, hide: '#eed296', extra: .23, tip: .28, string: .005 },
  scale: { side: .2, arm: .56, drop: .21, radius: .075, grip: .1, handle: .011 },
  paper: { bend: .46, reach: .13, out: -.03, lower: -.085, front: -.012 },
  camera: { half: .089, bend: .88, lift: 1.28 }, balloon: .54, sweep: .28, fan: .38,
  drum: { radius: .019, length: .48, angle: .84, inward: .36, tip: .038, lift: .84, bend: .68, side: -.22 },
  cloth: { side: .2, front: .055 }, crate: { lift: .05, front: .06 }, brush: .024,
  broom: { handle: .22, straw: -.5, tie: -.37 },
  baby: { wrap: [.11, .16], face: [.1, .13, .1], bun: [.045, .16, .18], at: [0, .91, .198], tilt: .93, size: .82, cloth: '#ffe2aa', skin: '#f6caa4', hair: '#5a3220' },
};
