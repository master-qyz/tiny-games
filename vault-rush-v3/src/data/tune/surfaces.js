// 人物专用，编号接在 toyShader 的普通表面后面。每行是 [类别、粗糙度、保留的镜面反射、绒边强度]。
// 头发沿用解码器的三个编号，梳向等合批后按曲面重算。
export const RIM_UNIT = 4; // 绒边强度小于它的一半，避免取整时串料
export const FINISH = {
  skin: [12, .62, .3, .06], thin: [13, .59, .34, .1], flock: [14, .97, 0, 1.89],
  hair: [15, .75, .04, .74], hairY: [16, .75, .04, .74], hairZ: [17, .75, .04, .74],
  cotton: [18, .92, .12, .88], canvas: [19, .86, .17, 0.37], wool: [20, .98, .07, 1.38],
  silk: [21, .43, .15, 0.5], hide: [22, .65, .48, 0.45], boot: [23, .57, .62, 0.41], sole: [24, .91, .14, 0.13],
  linen: [27, .89, .12, .48], paper: [28, .93, .09, .12],
  snout: [25, .49, .75, 0.22], wet: [26, .4, .72, 0.15],
};
// 同一部件内先看原色。keep 保留原料。
export const PART_FINISH = {
  face: 'skin', head: 'skin', nose: 'thin', ear: 'thin', ears: 'thin', hands: 'thin', neck: 'skin', blush: 'skin', upper: 'hair', lower: 'skin',
  hair: 'hair', bun: 'hair', curl: 'hair', locks: 'hair', moustache: 'hair', brow: 'hair', spiral: 'hair',
  fang: 'wet', teeth: 'wet', tongue: 'wet', incisors: 'wet', mouth: 'wet', talk: 'wet',
  shirt: 'cotton', arms: 'cotton', skirt: 'cotton', collar: 'cotton', hood: 'cotton', hips: 'canvas', legs: 'canvas', bag: 'canvas',
  gloves: 'hide', belt: 'hide', sole: 'sole', boots: 'hide', pants: 'canvas', backpack: 'canvas', apron: 'cotton', uniform: 'cotton',
  beard: 'hair', brows: 'hair', stache: 'hair', tie: 'silk', bow: 'silk', shawl: 'wool', sweater: 'wool', brim: 'wool',
  straps: 'hide', shoes: 'hide', hat: 'wool', band: 'wool', scarf: 'wool', visor: 'hide', tail: 'flock', tuft: 'flock',
};
export const BARE = 'ffbb86', SOLE_TOP = .075; // 同色鞋底按零件最高点区分，单位米
export const HEAD_FINISH = { '462229': 'hair', '31181b': 'hair', ed8554: 'thin', f5a067: 'thin', '421422': 'wet', '923727': 'wet' };
const animal = { head: 'flock', face: 'flock', ears: 'flock', neck: 'flock', hands: 'flock', lower: 'flock', nose: 'snout', blush: 'flock' };
export const CAST_FINISH = {
  cat: { ...animal, bag: 'hide', 'shoes:ffedc2': 'sole', 'shirt:ffd480': 'keep' },
  // 老板换装。金属、灯和工具还用原料，护腕跟着手套换。
  catWear: { mitt: 'hide', oven: 'wool', boxer: 'hide', rib: 'wool', wool: 'wool', grip: 'sole', shoe: 'hide', 'shoe:ffedc2': 'sole', air: 'hide', jet: 'hide', 'jet:20d6ce': 'sole', sole: 'sole', pocket: 'canvas' },
  catBags: { canvas: 'canvas', patch: 'hide', hike: 'canvas', camp: 'canvas', pouch: 'canvas', roll: 'canvas', belt: 'hide' },
  hacker: { bun: 'hairY', shirt: 'wool', collar: 'wool', arms: 'wool', straps: 'canvas', phones: 'hide', frame: 'hide', 'shoes:ffdda5': 'sole', 'face:db4829': 'wet', 'face:ec6540': 'wet' },
  driver: { brim: 'wool', hands: 'hide', straps: 'wool', 'collar:ffdda0': 'wool', 'shoes:512615': 'sole' },
  rabbit: { ...animal, bag: 'hide', 'shoes:ffcd89': 'sole' },
  bear: { ...animal, badge: 'cotton', 'arms:b95c24': 'flock', 'arms:ed4124': 'wool', 'collar:b95c24': 'flock', 'legs:b95c24': 'flock', 'shoes:f4c485': 'sole' },
  raccoon: { ...animal, shirt: 'wool', arms: 'wool', shoes: 'boot', plume: 'flock', collar: 'silk', 'shoes:241714': 'sole' },
  guard: { light: 'brushed', star: 'brass', shirt: 'wool', arms: 'wool', legs: 'wool', hips: 'wool', hands: 'hide', shoes: 'boot', 'shoes:20191e': 'sole', 'shirt:2a2024': 'hide', 'shirt:211c28': 'silk', 'shirt:ffb528': 'brass', band: 'brass' },
  swat: { shirt: 'sole', arms: 'sole', collar: 'sole', hands: 'hide', neck: 'sole', hips: 'sole', 'legs:30393d': 'sole', 'legs:394348': 'sole', 'shoes:22282c': 'sole' },

  // 街坊把发型、鼻尖、帽子都合在头上。左右手里的道具单列在后面。
  wang: { shoes: 'boot', shirt: 'linen', skirt: 'linen', arms: 'linen', 'head:fff1cc': 'wool', 'head:e03626': 'wool', 'head:ffac71': 'thin', 'head:ec5949': 'wet' },
  chen: { left: 'paper', 'head:aea098': 'hair', 'head:713818': 'hide', 'head:eea327': 'keep', 'shirt:c4823b': 'wool', 'shirt:9b5a2c': 'wool' },
  bean: { 'head:e7a053': 'paper', 'head:cd3827': 'paper', 'head:e55140': 'wet', 'legs:ffb71e': 'wool' },
  auntie: { flower: 'silk', straw: 'canvas', shirt: 'wool', arms: 'wool', 'head:c22629': 'wet', 'head:ffbb26': 'keep', left: 'hide' },
  teller: { 'head:d6891f': 'keep', 'head:337c53': 'wool', 'head:fff1cc': 'wool', 'head:196246': 'hide', 'shirt:e03626': 'silk' },
  qiang: { 'head:2e1923': 'hair', 'shirt:ad201f': 'wool' },
  sun: { 'head:ded3d5': 'hair', 'head:a8a0a9': 'hair', 'head:ee8558': 'thin', 'head:ed5844': 'wet', shirt: 'wool', skirt: 'wool', arms: 'wool' },
  bard: { 'head:65545a': 'hair', 'head:806c70': 'hair', 'head:2b1c25': 'keep', 'head:534352': 'keep', 'head:b3998c': 'keep' },
  mei: { 'head:b71e26': 'wet', 'head:db2137': 'wet', 'head:ffbb26': 'keep', 'shirt:ffdfb6': 'wool', 'shirt:fff1cc': 'keep', skirt: 'silk', 'arms:135646': 'silk' },
  long: { 'head:2b2022': 'hair', 'head:ef783f': 'thin', 'shirt:c91f1a': 'hide' },
  clerk: { 'head:382021': 'hair', 'shirt:565775': 'silk', 'shirt:ce2623': 'silk', 'shirt:ffbb26': 'keep' },
  office: { 'shirt:c22321': 'silk', right: 'hide' },
  lady: { 'head:ad550a': 'hair', 'head:a41536': 'wool', 'head:ffbb26': 'wool', 'head:ce1532': 'wet', 'head:fff1cc': 'keep', 'shirt:ffe0a9': 'wool', 'shirt:ffbb26': 'keep', 'shirt:135169': 'keep' },
  tourist: { 'head:f7bb5e': 'canvas', 'head:e03626': 'canvas', 'head:ed6747': 'thin', 'head:e3453a': 'wet', 'head:fff1cc': 'wet', 'shirt:493438': 'hide', 'shirt:bfb4a1': 'keep', 'shirt:2a4561': 'keep' },
  reader: { 'head:602922': 'wool', 'head:e03626': 'wool', 'head:6c2f20': 'hair', 'head:ef7741': 'thin', 'shirt:682e1f': 'hide', 'shirt:ffbb26': 'keep', 'shirt:166859': 'silk' },
  courier: { bag: 'canvas', 'bag:fff1cc': 'paper', 'bag:ffbb26': 'brass', 'head:166859': 'canvas', 'head:e03626': 'canvas', 'head:fff1cc': 'canvas', 'head:e35542': 'wet', 'shirt:166859': 'canvas', 'shoes:f9e2bf': 'sole' },
  // 新街坊的肤色可能跟领子、上衣甚至脚在同一块。颜色都是换装以前的原色。
  granny: { hair: 'hair', 'head:e4a123': 'brass', 'head:ecaa26': 'brass', 'head:fff2cc': 'keep', 'head:ff996b': 'thin', 'head:bf2827': 'wet', collar: 'silk', shirt: 'linen', skirt: 'wool', shoes: 'boot' },
  butler: { hair: 'hair', 'head:f4a578': 'thin', 'head:5b221b': 'hair', shirt: 'wool', collar: 'linen', 'collar:e03626': 'silk', 'collar:47404d': 'wool', arms: 'wool', 'arms:fff6e4': 'linen', hands: 'linen', legs: 'wool', shoes: 'boot' },
  kid: { hair: 'hair', 'head:e34b48': 'wet', 'head:fff1cc': 'wet', shirt: 'cotton', arms: 'cotton', legs: 'canvas', 'shoes:fff1cc': 'sole' },
  uncle: { hair: 'hair', 'head:e34b48': 'wet', 'head:fff1cc': 'wet', 'head:fb975e': 'thin', shirt: 'linen', apron: 'canvas', trousers: 'wool', shoes: 'boot' },
  milk: { hair: 'hair', hat: 'canvas', 'hat:fff6e4': 'linen', shirt: 'linen', 'shirt:244e87': 'hide', arms: 'linen', legs: 'canvas', shoes: 'boot' },
  student: { hair: 'hair', hairTop: 'hair', shirt: 'cotton', arms: 'cotton', legs: 'canvas', bag: 'canvas', straps: 'hide', lion: 'wool', 'lion:fff1cc': 'flock', 'lion:ffbb26': 'brass', 'lion:31181b': 'wet' },
  mum: { hair: 'hair', babyHair: 'hair', 'head:e03626': 'silk', 'head:ed3443': 'wet', shirt: 'linen', 'shirt:ffbb26': 'cotton', 'shirt:31181b': 'wet', 'shirt:421422': 'wet', arms: 'linen', skirt: 'silk', shoes: 'boot' },
  guide: { 'head:287771': 'wool', 'head:e34b48': 'wet', 'head:f6845a': 'thin', shirt: 'canvas', collar: 'linen', 'collar:ffbb26': 'brass', arms: 'linen', legs: 'canvas', shoes: 'boot' },
  sales: { 'head:c3272e': 'wet', 'head:fff6e4': 'wet', hands: 'linen', shirt: 'wool', collar: 'linen', 'collar:ffbb26': 'brass', skirt: 'wool', arms: 'wool', shoes: 'boot' },
  smith: { hair: 'hair', 'head:e15647': 'wet', 'head:fff1cc': 'wet', 'head:f39762': 'thin', collar: 'linen', shirt: 'canvas', 'shirt:6a3420': 'hide', 'shirt:4b271f': 'hide', 'shirt:ffbb26': 'brass', arms: 'canvas', legs: 'canvas', shoes: 'boot' },
  foreman: { 'head:fff6e4': 'wet', shirt: 'canvas', 'shirt:ffdd14': 'silk', 'arms:6a3420': 'hide', arms: 'canvas', hands: 'hide', legs: 'canvas', 'legs:ffdd14': 'silk', shoes: 'boot', hat: 'keep' },
  chairman: { hair: 'hair', hat: 'wool', tip: 'flock', 'head:eb8959': 'thin', 'head:76321a': 'hair', 'head:af5e2d': 'hair', shirt: 'silk', collar: 'silk', arms: 'silk', legs: 'silk', shoes: 'skin' },
  qin: { hair: 'hair', 'head:642421': 'wet', 'head:f39158': 'thin', arms: 'wool', 'arms:ffbb86': 'wool', hat: 'wool', 'hat:202037': 'hide', 'hat:ffbb26': 'brass', collar: 'wool', 'collar:ffbb26': 'brass', medal: 'wool', 'medal:ffbb26': 'brass', 'medal:2c2029': 'hide' },
  chef: { 'head:f39158': 'thin', hair: 'hair', hat: 'linen' },
  cap: { 'head:f39158': 'thin', hair: 'hair', hat: 'wool', 'hat:eaa34a': 'silk' },
  straw: { 'head:f39158': 'thin', 'head:e84336': 'wet', hair: 'hair', hat: 'canvas', 'hat:db291c': 'silk' },
};
// 高档人物。scatter 是透出来的红光，薄处用第二个强度。band 是顺着发卷的柔光，横向收得快。
export const DOLL_LIGHT = {
  scatter: [1, .55, .44], wrap: [.009, .018], width: .58, floor: .12,
  peach: [1.05, 1.09, 1.28], thin: [1, .92, .96], milk: .048, turn: [.89, .24],
  band: [.061, .065], along: 5.4, across: 47, root: .2, silver: .96, bleach: .73,
  offset: [.06, .29], second: .37, split: .13, glints: 1.28, brown: [.92, 1.07, 1.06], roots: [.009, .008, .006], grey: [.055, .15],
  leather: [.029, .052], polish: 10, skinLight: [.072, .17], warmth: [.98, .93, .9], cheek: [.2, 1.35, .22], rose: [.075, .045],
  velvet: .86, rubber: .89, fill: .83, rimTint: .205, sky: 1.08, sun: .91, lowHair: .32,
};
// 沿用带多级过滤的三维噪声。每行是 [每米重复数、短纤维明暗、微法线]。像素覆盖范围超过 fade 就不再取样。
export const THREAD = {
  fade: [.0023, .011], cotton: [17, .32, .27], canvas: [11, .26, .31], wool: [16, .38, .32],
  flock: [21, .073, .235], nap: .57, hair: [31, .34, .087], comb: .15, hide: [13, .15, .145], skin: [18, .13, .25],
  // 毛圈的相位跑满一周，波峰和波谷相抵，远近切换时底色不会跳亮。
  warp: [96, 78], weft: [80, 67], depth: [.16, .21], twill: .85, filter: [.21, .47], jitter: 1.25, loop: Math.PI, linen: [13, .25, .21],
  soft: 1.08, pale: [.24, .73], edge: 1.75, fuzz: .13, lift: [.87, .92, 1.17], red: [.64, .78, 1.02], felt: [.013, .009, .011], clothTint: [.19, .61], chalk: [.009, .007, .006], soften: [.11, .52], seam: .14, worn: .49,
};

// 在静止姿势下，拿相邻小面的面积估计顶点能看见多少天光。半径和避开自身的距离用米。
export const CONTACT = { reach: .215, bias: .003, strength: 1.43, darkest: .4, blend: .46, back: .12, above: .43, overhead: .43, step: .039 };
// 发髻和卷发的梳向。长条的两端往下收，球形的发卷绕着偏斜的轴收束。
export const HAIR_LOCK = { wide: 1.19, flat: 1.64, bend: .46, curl: .52, twist: .43, rake: .23, depth: .32 };
// 手上、身后的随身件用原有的木纹或金属。布和皮仍走人物分支。
export const PERSONAL = {
  wang: { left: 'wood', upgrade: 'brass' }, sun: { right: 'wood', 'right:e8a441': 'brass', 'head:867584': 'brushed', 'head:ae9097': 'brushed' },
  teller: { left: 'wood', 'left:b6251f': 'sole' }, qiang: { right: 'brushed' }, long: { left: 'wood', right: 'wood' },
  bard: { right: 'paper', 'right:845123': 'wood' }, mei: { right: 'paper', 'right:74351d': 'wood' },
  granny: { loose: 'hide', 'loose:ffbb26': 'brass' }, lady: { loose: 'hide', 'loose:ffbb26': 'brass', 'loose:c5873a': 'brass' },
  chairman: { mask: 'silk', slipper: 'flock', 'slipper:31181b': 'wet', 'slipper:ef3629': 'silk' },
  butler: { loose: 'brass', 'loose:fff1cc': 'matte', 'loose:ffab22': 'keep' }, foreman: { loose: 'brushed', 'loose:ce2f20': 'sole' },
};
