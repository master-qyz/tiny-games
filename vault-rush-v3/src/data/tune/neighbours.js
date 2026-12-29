// 说话用原来的包顶骨。只改嘴在脸上的位置，坐标按模型静止姿势量。
export const LIP_Y = { uncle: 1.376, guard: 1.376, guard2: 1.376, student: 1.34, milk: 1.393, mum: 1.24, guide: 1.34, sales: 1.414, smith: 1.45, kid: 1.2, wang: 1.19, chen: 1.126, bean: 1.13, auntie: 1.184, teller: 1.122, qiang: 1.17, sun: 1.179, bard: 1.2, mei: 1.251, long: 1.31, clerk: 1.121, office: 1.189 };
export const HEM = { start: .56, fall: .22, side: .09, back: -.08, front: .12, base: .3, lift: .5 };
// 固定色号对应烘焙时的衣料。左边是底色，右边是三级换色。
export const NEW_DYES = {
  chen: { '713818': '#de341e' }, bean: { e7a053: '#ffbb22' }, sun: { ffc32a: '#ffac00' }, mei: { ffdfb6: '#a73343' }, qiang: { ad201f: '#ec331c' },
};
export const UNIFORM = { granny: '75336b', teller: '275254', clerk: '39405b', lady: 'a41536', reader: 'da8c44', tourist: '0e969c', courier: 'ff9414' };

export const STREET_DYES = {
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
