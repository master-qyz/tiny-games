// 人物专用，编号接在 toyShader 的普通表面后面。每行是 [类别、粗糙度、保留的镜面反射、绒边强度]。
// 三种头发的方向按每个发卷的长轴挑，保留和木纹相同的 X、Y、Z 顺序。
export const RIM_UNIT = 4; // 绒边强度小于它的一半，避免取整时串料
export const FINISH = {
  skin: [12, .62, .3, 0.25], thin: [13, .59, .34, 0.32], flock: [14, .97, 0, 1.44],
  hair: [15, .75, .04, .74], hairY: [16, .75, .04, .74], hairZ: [17, .75, .04, .74],
  cotton: [18, .92, .12, 0.52], canvas: [19, .86, .17, 0.37], wool: [20, .98, .07, 1.16],
  silk: [21, .43, .15, 0.5], hide: [22, .65, .48, 0.45], boot: [23, .57, .62, 0.41], sole: [24, .91, .14, 0.13],
  snout: [25, .49, .75, 0.22], wet: [26, .4, .72, 0.15],
};
// 先按部件认，再认同一部件内的原色。keep 保留原料，包括手持道具。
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
  cat: { ...animal, 'shoes:ffedc2': 'sole', 'shirt:ffd480': 'keep' },
  // 老板换装。金属、灯和工具还用原料，护腕跟着手套换。
  catWear: { mitt: 'hide', oven: 'wool', boxer: 'hide', rib: 'wool', wool: 'wool', grip: 'sole', shoe: 'hide', 'shoe:ffedc2': 'sole', air: 'hide', jet: 'hide', 'jet:20d6ce': 'sole', sole: 'sole', pocket: 'canvas' },
  catBags: { canvas: 'canvas', patch: 'hide', hike: 'canvas', camp: 'canvas', pouch: 'canvas', roll: 'canvas', belt: 'hide' },
  hacker: { bun: 'hairY', shirt: 'wool', collar: 'wool', arms: 'wool', straps: 'canvas', phones: 'hide', frame: 'hide', 'shoes:ffdda5': 'sole', 'face:db4829': 'wet', 'face:ec6540': 'wet' },
  driver: { brim: 'wool', hands: 'hide', straps: 'wool', 'collar:ffdda0': 'wool', 'shoes:512615': 'sole' },
  rabbit: { ...animal, bag: 'hide', 'shoes:ffcd89': 'sole' },
  bear: { ...animal, badge: 'cotton', 'arms:b95c24': 'flock', 'arms:ed4124': 'wool', 'collar:b95c24': 'flock', 'legs:b95c24': 'flock', 'shoes:f4c485': 'sole' },
  raccoon: { ...animal, plume: 'flock', collar: 'silk', 'shoes:241714': 'sole' },
  guard: { hands: 'hide', shoes: 'boot', 'shoes:20191e': 'sole', 'shirt:2a2024': 'hide', 'shirt:211c28': 'silk', 'shirt:ffb528': 'keep', band: 'keep' },
  swat: { shirt: 'sole', arms: 'sole', collar: 'sole', hands: 'hide', neck: 'sole', hips: 'sole', 'legs:30393d': 'sole', 'legs:394348': 'sole', 'shoes:22282c': 'sole' },

  // 街坊把发型、鼻尖、帽子都合在头上。左右手里的道具单列，只有随身皮包按皮革做。
  wang: { 'head:fff1cc': 'wool', 'head:e03626': 'wool', 'head:ffac71': 'thin', 'head:ec5949': 'wet' },
  chen: { 'head:aea098': 'hair', 'head:713818': 'hide', 'head:eea327': 'keep', 'shirt:c4823b': 'wool', 'shirt:9b5a2c': 'wool' },
  bean: { 'head:e7a053': 'canvas', 'head:cd3827': 'canvas', 'head:e55140': 'wet', 'legs:ffb71e': 'wool' },
  auntie: { shirt: 'wool', arms: 'wool', 'head:c22629': 'wet', 'head:ffbb26': 'keep', left: 'hide' },
  teller: { 'head:d6891f': 'keep', 'head:337c53': 'wool', 'head:fff1cc': 'wool', 'head:196246': 'hide', 'shirt:e03626': 'silk' },
  qiang: { 'head:2e1923': 'hair', 'shirt:ad201f': 'wool' },
  sun: { 'head:ded3d5': 'hair', 'head:a8a0a9': 'hair', 'head:ee8558': 'thin', 'head:ed5844': 'wet', 'head:867584': 'keep', 'head:ae9097': 'keep', shirt: 'wool', skirt: 'wool', arms: 'wool' },
  bard: { 'head:65545a': 'hair', 'head:806c70': 'hair', 'head:2b1c25': 'keep', 'head:534352': 'keep', 'head:b3998c': 'keep' },
  mei: { 'head:b71e26': 'wet', 'head:db2137': 'wet', 'head:ffbb26': 'keep', 'shirt:ffdfb6': 'wool', 'shirt:fff1cc': 'keep', skirt: 'silk', 'arms:135646': 'silk' },
  long: { 'head:2b2022': 'hair', 'head:ef783f': 'thin', 'shirt:c91f1a': 'hide' },
  clerk: { 'head:382021': 'hair', 'shirt:565775': 'silk', 'shirt:ce2623': 'silk', 'shirt:ffbb26': 'keep' },
  office: { 'shirt:c22321': 'silk', right: 'hide' },
  lady: { 'head:ad550a': 'hair', 'head:a41536': 'wool', 'head:ffbb26': 'wool', 'head:ce1532': 'wet', 'head:fff1cc': 'keep', 'shirt:ffe0a9': 'wool', 'shirt:ffbb26': 'keep', 'shirt:135169': 'keep' },
  tourist: { 'head:f7bb5e': 'canvas', 'head:e03626': 'canvas', 'head:ed6747': 'thin', 'head:e3453a': 'wet', 'head:fff1cc': 'wet', 'shirt:493438': 'hide', 'shirt:bfb4a1': 'keep', 'shirt:2a4561': 'keep' },
  reader: { 'head:602922': 'wool', 'head:e03626': 'wool', 'head:6c2f20': 'hair', 'head:ef7741': 'thin', 'shirt:682e1f': 'hide', 'shirt:ffbb26': 'keep', 'shirt:166859': 'silk' },
  courier: { 'head:166859': 'canvas', 'head:e03626': 'canvas', 'head:fff1cc': 'canvas', 'head:e35542': 'wet', 'shirt:166859': 'canvas', 'shoes:f9e2bf': 'sole' },
};
// 高档人物。scatter 是透出来的红光，薄处用第二个强度。band 是顺着发卷的柔光，横向收得快。
export const DOLL_LIGHT = {
  scatter: [1, .24, .09], wrap: [.048, .098], width: .52, floor: .12,
  band: [.093, .082], along: 4.5, across: 26, root: .32, silver: .82, bleach: .33,
  velvet: .81, rubber: .89, fill: .83, rimTint: .25, sky: .83, sun: .9, lowHair: .32,
};
// 沿用 32³ 噪声。每行是 [每米重复数、明暗、微法线]；经纬是每米根数，后面是深浅。
// fade 是一个像素盖住的模型长度（米），超过上限时所有细纹归零。
export const THREAD = {
  filter: [.25, .5], fade: [.0016, .0074], cotton: [14, .14, .12], canvas: [8.2, .16, .13], wool: [19, .2, .14],
  warp: [148, 89], weft: [131, 74], depth: [.057, .089], twill: .47,
  flock: [25, .135, .065], nap: .64, hair: [28, .31, .045], comb: .046, sweep: .15, hide: [9, .16, .15], skin: [22, .065, .055],
};
