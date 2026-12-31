/** 「试玩附身」的开场。一次只出现一样东西，先看见用处，再说一句道理。
 *  全场只讲一条规矩：灵兽住进什么，什么就会它的本事。
 *  进度由模拟端推，界面照 beat 决定说哪句、亮哪个键、藏哪些东西。 */
export type Act = 'well' | 'lamp' | 'shot' | 'rob' | 'free';
export type TourKey = 'palm' | 'weapon' | 'attack' | 'tray' | 'move' | 'put';
export interface Beat {
  act: Act;
  /** 屏幕上方那句，手机上不超过两行 */ say: string;
  /** 这一步只要按它：放大、跳动，别的键收起或变淡 */ key?: TourKey;
  /** 场上唯一的箭头指向谁 */ point?: 'well' | 'lamp' | 'dummy' | 'raider' | 'host' | 'spot';
  /** 只看不按的一步停几秒，看完自己往下走 */ look?: number;
}
export const TOUR = {
  wellPut: { act: 'well', say: '手上的露光蛾会下雨。把它放进井里', key: 'palm', point: 'well' },
  wellLook: { act: 'well', say: '井会下雨了！灵兽住进什么，什么就会它的本事', look: 4 },
  lampPut: { act: 'lamp', say: '又来了一只雷鳗，会打雷。走过去放进灯里', key: 'palm', point: 'lamp' },
  lampLook: { act: 'lamp', say: '雨碰上雷，长出了惊雷麦！挨着的两样会自己配合', look: 4.5 },
  shotPlain: { act: 'shot', say: '灵兽也能附到你的招上。先放一招看看', key: 'weapon', point: 'dummy' },
  shotPut: { act: 'shot', say: '青叶狐会一个变三个。附上去，再放一次', key: 'palm', point: 'dummy' },
  shotLook: { act: 'shot', say: '一道变三道！招也会了它的本事', look: 3 },
  robHit: { act: 'rob', say: '他身上有三只你没有的灵兽。打他，抢过来', key: 'attack', point: 'raider' },
  robUse: { act: 'rob', say: '抢到了，归你了！附到招上，还给他', key: 'palm', point: 'raider' },
  robRest: { act: 'rob', say: '还剩两只，全抢过来', key: 'attack', point: 'raider' },
  ownPut: { act: 'free', say: '三只都归你了。石甲豚能砸：放进草人，砸矿石', key: 'palm', point: 'host' },
  ownPick: { act: 'free', say: '点下面的烬尾狸，换到手上', key: 'tray' },
  ownFire: { act: 'free', say: '烬尾狸会点火。放进石灯，烤碎矿', key: 'palm', point: 'host' },
  ownLook: { act: 'free', say: '先砸开，再烤化，炼出了铜锭！', look: 4 },
  moveUp: { act: 'free', say: '灯离树太远。点「搬走」，搬到树旁边', key: 'move', point: 'host' },
  moveDown: { act: 'free', say: '走到亮圈里，放下', key: 'put', point: 'spot' },
  moveLook: { act: 'free', say: '点着树，烧出了木炭！东西搬到哪，本事就用到哪', look: 4 },
  free: { act: 'free', say: '最后一样自己猜：南瓜旁边，和烬尾狸搭谁？' },
} as const satisfies Record<string, Beat>;
/** 自由活动的头一样还领着做：该拿哪只，就说哪句 */
export const RICE = { cindercub: '把烬尾狸放进稻子旁边的草人里', dewmoth: '再点下面「会下雨」那只，也放进草人' } as const;
export type BeatId = keyof typeof TOUR;
export const BEATS = Object.keys(TOUR) as BeatId[];
/** 五样收成，一次只亮一样：图、名字、线索同在一张卡上。前三样教学里做成，第四样照着卡做，最后一样留一只让人自己猜 */
export const GOALS = [
  { item: 'thunderwheat', beasts: ['dewmoth', 'voltel'], near: '麦子', hint: '麦子淋着雨，再挨雷' },
  { item: 'copperbar', beasts: ['pebblehog', 'cindercub'], near: '矿石', hint: '矿石先砸开，再用火烤' },
  { item: 'coal', beasts: ['leafox', 'cindercub'], near: '树', hint: '树先割一下，再用火点' },
  { item: 'firerice', beasts: ['cindercub', 'dewmoth'], near: '稻子', hint: '稻子烤着火，再淋上雨' },
  { item: 'lanternpumpkin', beasts: ['cindercub'], near: '南瓜', hint: '南瓜烤着火，再碰上另一只的本事' },
] as const;
