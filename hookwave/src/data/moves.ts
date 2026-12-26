// 招式库：近 50 招 × 16 种手法。鱼种用 id 引用，参数可覆写。
// 数值是起点，由搏鱼模块调校；id 与 tech 已被鱼种数据引用，不要改名。
import type { MoveDef } from '../sim/fight/api';
import type { MoveId, Tech } from '../core/types';
type A = MoveDef['anim'];
const m = (id: MoveId, name: string, tech: Tech, anim: A, tell: number, dur: number, cd: number, posture: [number, number], fail: MoveDef['fail'], p: Record<string, number>, desc: string, answer: string, tags: MoveDef['tags'] = [], minStage?: 1 | 2 | 3): MoveDef => ({ id, name, tech, anim, tell, dur, cd, posture, fail, p, desc, answer, tags, minStage });

export const MOVES: MoveDef[] = [
  // 逆 oppose —— p: hold 需压住的占比, flip 中途换向次数, force 横向力
  m('cut', '横切', 'oppose', 'turn', 0.9, 1.8, 3, [24, 14], { hurt: 12, run: 5 }, { hold: 0.55, flip: 0, force: 1 }, '身子一侧，横着往一边切。', '竿往反方向压住，直到它掉头。', ['lateral']),
  m('zigzag', '之字', 'oppose', 'turn', 0.8, 3, 6, [30, 16], { hurt: 14, run: 6 }, { hold: 0.5, flip: 2, force: 0.9 }, '左一下右一下，专晃反应慢的。', '跟着它换边，每次都压在反方向。', ['lateral']),
  m('sweep', '扫尾', 'oppose', 'slam', 1.1, 1.6, 7, [34, 18], { hurt: 22, run: 8, hook: 10 }, { hold: 0.7, flip: 0, force: 1.6 }, '尾巴抡满了横扫，水面都会凹下去。', '提前把竿压到反侧，整段都别松。', ['lateral', 'heavy'], 2),
  // 让 give —— p: dist 冲出米数, turnWin 扭头窗口秒
  m('dash', '直窜', 'give', 'dash', 0.8, 2, 4, [24, 13], { hurt: 16, run: 8 }, { dist: 14, turnWin: 0.45 }, '突然发力往外冲一段。', '它冲就放线，冲势一尽就顿，扭过它的头。'),
  m('bolt', '远遁', 'give', 'dash', 1, 4.2, 10, [34, 18], { hurt: 20, run: 20 }, { dist: 45, turnWin: 0.4 }, '一口气跑出几十米，轮子会叫。', '稳稳地放，别怕线少，等它换气那一下再顿。', ['heavy']),
  m('skyrun', '贴浪飞', 'give', 'leap', 0.7, 2.6, 7, [30, 16], { hurt: 14, run: 18, hook: 12 }, { dist: 30, turnWin: 0.4, air: 1 }, '张开胸鳍，贴着浪尖滑出去。', '放线让它飞，落水的一刻顿住。', ['air']),
  // 躬 bow —— p: air 滞空秒, height 高度系数, hops 连跳数, landWin 落水窗口
  m('leap', '跃水', 'bow', 'leap', 0.9, 1.7, 5, [28, 15], { hurt: 18, hook: 22 }, { air: 1, height: 1, hops: 1, landWin: 0.35 }, '整条鱼冲出水面，在空中扭身。', '出水就压低竿、松开手，落水的瞬间再顿。', ['air']),
  m('triple', '三连跃', 'bow', 'leap', 0.9, 4.2, 11, [40, 22], { hurt: 18, hook: 22 }, { air: 0.85, height: 0.9, hops: 3, landWin: 0.32 }, '一跃接一跃，每次都换个方向。', '每次出水都躬身，最后一次落水顿死它。', ['air'], 2),
  m('hookthrow', '甩钩', 'bow', 'shake', 0.7, 1.3, 6, [26, 14], { hurt: 10, hook: 34 }, { air: 0.7, height: 0.6, hops: 1, landWin: 0.28, shake: 1 }, '半身出水猛甩头，想把钩子甩掉。', '别较劲，压低竿让线软下来。', ['air']),
  m('burnline', '灼线', 'bow', 'glow', 1, 2.4, 8, [28, 15], { hurt: 20, status: 'heat' }, { air: 0, height: 0, hops: 0, landWin: 0.4, dip: 1 }, '鱼身发红，热沿着线往上爬。', '把竿压低，让线浸进水里，等红光退下去再顿。', ['heat']),
  // 提 hoist —— p: depth 目标深度米, speed 下潜速度
  m('dive', '扎底', 'hoist', 'dive', 0.9, 2.2, 5, [24, 14], { hurt: 14, run: 8 }, { depth: 12, speed: 1 }, '头一沉，笔直往下扎。', '抬高竿、收紧线，抢在它到底之前把头拉起来。', ['deep']),
  m('reefrun', '钻礁', 'hoist', 'dive', 0.8, 2, 7, [30, 16], { hurt: 18, run: 4, status: 'burrowed' }, { depth: 10, speed: 1.35, hole: 1 }, '认准一道石缝，拼命往里钻。', '抬竿猛收，慢一步它就进洞了。', ['deep']),
  m('sounding', '沉渊', 'hoist', 'dive', 1.3, 4.5, 14, [40, 22], { hurt: 24, run: 30 }, { depth: 60, speed: 1.5 }, '尾巴竖起来，整个身子垂直沉下去。', '抬竿收线，一口气顶住，别让它一沉到底。', ['deep', 'heavy'], 2),
  // 挑 pluck —— p: n 次数, gap 间隔秒
  m('burrow', '藏洞', 'pluck', 'cling', 0.8, 3, 9, [32, 18], { hurt: 8 }, { n: 3, gap: 0.55 }, '卡在石缝里撑开鳃，拽不动。', '弦绷紧，按着弦的颤动连顿三下，把它震出来。'),
  m('wallcling', '贴壁', 'pluck', 'cling', 0.9, 2.6, 8, [30, 17], { hurt: 10, run: 4 }, { n: 4, gap: 0.42 }, '侧身贴住礁壁，像一块石头。', '绷紧弦，稳着节奏连顿。'),
  m('armor', '缩壳', 'pluck', 'coil', 0.8, 3.2, 9, [36, 20], { hurt: 8 }, { n: 3, gap: 0.7, armor: 1 }, '把软的地方全收起来，怎么拉都不疼。', '隔着壳按节拍敲三下，敲开它。'),
  // 抽 pump —— p: n 往返次数
  m('suction', '贴底', 'pump', 'cling', 0.9, 4, 8, [30, 17], { hurt: 10 }, { n: 4 }, '整个身子吸在海底，重得像挂了底。', '竿抬起来，再放下去，一寸寸把它揭开。', ['deep']),
  m('deadweight', '沉压', 'pump', 'limp', 1.1, 5, 12, [38, 22], { hurt: 16, run: 8 }, { n: 6 }, '不游了，就用体重往下坠。', '上下抽提，别一直死拉。', ['deep', 'heavy'], 2),
  // 绕 unwind —— p: turns 圈数, flip 中途反向
  m('roll', '翻滚', 'unwind', 'roll', 0.8, 2.6, 6, [28, 16], { hurt: 16, status: 'snarl' }, { turns: 2, flip: 0 }, '绕着线打滚，把自己裹成一团。', '反着它的旋向画圈，一圈圈解开。'),
  m('twist', '绞缠', 'unwind', 'roll', 0.8, 4, 10, [38, 20], { hurt: 20, status: 'snarl' }, { turns: 3, flip: 1 }, '滚到一半会突然反着转。', '盯住旋向，它一变你就变。', [], 2),
  m('frostline', '结霜', 'unwind', 'glow', 1, 2.8, 8, [28, 16], { hurt: 14, status: 'ice' }, { turns: 2, flip: 0, frost: 1 }, '冷气顺着线爬上来，线会变脆。', '快速画圈，把冰碴子抖掉。', ['cold']),
  // 静 still —— p: pulses 次数, gap 间隔, dur1 每次时长
  m('shock', '放电', 'still', 'glow', 1, 1.8, 6, [28, 15], { hurt: 22, status: 'numb' }, { pulses: 1, gap: 0, dur1: 1 }, '身上亮起一圈圈光，要放电了。', '立刻松开所有动作，电过去了再说。', ['electric']),
  m('stormshock', '连雷', 'still', 'glow', 0.9, 4, 11, [40, 22], { hurt: 20, status: 'numb' }, { pulses: 3, gap: 0.6, dur1: 0.7 }, '一亮一灭连放三次，中间有空当。', '亮就松手，暗就抓紧收线。', ['electric'], 2),
  m('listen', '听音', 'still', 'swim', 0.8, 2.2, 8, [26, 15], { hurt: 8, run: 16 }, { pulses: 1, gap: 0, dur1: 2 }, '它停住不动，在听弦上的动静。', '别动。连呼吸都轻一点。'),
  m('feign', '诈死', 'still', 'limp', 0.6, 2.8, 12, [36, 18], { hurt: 18, run: 14 }, { pulses: 1, gap: 0, dur1: 1.8, glint: 1 }, '突然翻白肚漂着，像是没力气了。', '先别收。等它眼睛一转，立刻顿。', ['fake']),
  // 合 rhythm —— p: n 拍数, bpm, off 反拍
  m('pulse', '合鸣', 'rhythm', 'sing', 1.2, 3, 8, [32, 18], { hurt: 12 }, { n: 4, bpm: 96, off: 0 }, '它有节奏地震动鱼鳔。', '跟着它的拍子顿竿。', ['music']),
  m('drum', '鼓腹', 'rhythm', 'puff', 1.1, 3.6, 9, [36, 20], { hurt: 16 }, { n: 6, bpm: 120, off: 0 }, '肚皮敲得咚咚响，越敲越快。', '跟紧拍子，别抢。', ['music']),
  m('offbeat', '错拍', 'rhythm', 'sing', 1.2, 3.6, 11, [40, 22], { hurt: 14 }, { n: 5, bpm: 104, off: 1 }, '故意错开半拍，听着别扭。', '落在它两声之间的空当里。', ['music'], 2),
  // 定 tune —— p: targets 目标数, hold 每个需稳住秒数, tol 容差
  m('song', '定音', 'tune', 'sing', 1.2, 3.6, 9, [32, 18], { hurt: 10 }, { targets: 1, hold: 1.4, tol: 0.09 }, '唱一个长长的音，弦会跟着发颤。', '收放之间把弦调到同一个音，稳住。', ['music']),
  m('glide', '滑音', 'tune', 'sing', 1.2, 4.6, 11, [38, 20], { hurt: 12 }, { targets: 1, hold: 2.4, tol: 0.1, drift: 0.16 }, '音越唱越高，或越唱越低。', '跟着它慢慢收、慢慢放。', ['music'], 2),
  m('chord', '三叠', 'tune', 'sing', 1.3, 6, 14, [46, 26], { hurt: 14 }, { targets: 3, hold: 0.9, tol: 0.09 }, '连唱三个音，一个比一个难。', '一个个对上去。', ['music'], 3),
  // 辨 track —— p: n 假身数, swaps 换位次数
  m('ink', '喷墨', 'track', 'vanish', 0.8, 3, 9, [32, 18], { hurt: 12, run: 8 }, { n: 2, swaps: 0 }, '一团墨遮住一切，几个影子往不同方向跑。', '看哪根弦在震，把竿指过去。'),
  m('mirage', '分身', 'track', 'vanish', 0.8, 3.6, 11, [38, 20], { hurt: 14, run: 10 }, { n: 4, swaps: 1 }, '一条变五条，还会换位置。', '别信眼睛，信弦。', [], 2),
  m('blink', '瞬移', 'track', 'vanish', 0.6, 2.2, 8, [32, 18], { hurt: 14, run: 6 }, { n: 0, swaps: 1, jump: 1 }, '忽然不见了，再出现已在另一边。', '听弦音从哪边来，竿就往哪边指。'),
  m('mingle', '归群', 'track', 'swim', 0.9, 3.4, 10, [30, 17], { hurt: 8, run: 10 }, { n: 4, swaps: 0 }, '一头扎进鱼群里，谁都长一个样。', '找那条游得最别扭的。'),
  // 追 chase —— p: speed 逼近速度, dodge 是否需要侧身
  m('charge', '冲船', 'chase', 'charge', 0.9, 2.2, 7, [30, 16], { hurt: 14, hook: 26 }, { speed: 1, dodge: 1 }, '掉头朝你冲来，弦一下子就松了。', '拼命收线别让弦软下去，到眼前时松手侧身。'),
  m('ram', '撞舷', 'chase', 'charge', 1.2, 2.8, 12, [42, 22], { hurt: 26, hook: 16 }, { speed: 1.3, dodge: 1 }, '不是要跑，是要撞翻你。', '猛收线，最后一刻把竿甩向亮起的那侧。', ['heavy'], 2),
  m('rebound', '回马', 'chase', 'dash', 0.7, 3.2, 10, [36, 19], { hurt: 14, hook: 26, run: 6 }, { speed: 1.2, dodge: 0, feint: 1 }, '先往外窜两步，忽然掉头冲回来。', '先放后收，变招要快。', [], 2),
  // 息 breath —— p: cycles 轮数, inT 吸气秒, outT 呼气秒
  m('gulp', '吐纳', 'breath', 'breathe', 1, 4, 8, [32, 18], { hurt: 14, run: 6 }, { cycles: 2, inT: 1, outT: 1 }, '鳃一张一合，吸气时力大无穷。', '它吸气你就放，它呼气你就收。'),
  m('puffup', '鼓身', 'breath', 'puff', 0.9, 4.2, 10, [36, 20], { hurt: 16 }, { cycles: 3, inT: 0.7, outT: 0.7 }, '一口气把自己吹成球，再瘪下去。', '胀的时候放，瘪的时候收。'),
  m('headshake', '甩头', 'breath', 'shake', 0.6, 2.4, 4, [22, 13], { hurt: 10, hook: 16 }, { cycles: 2, inT: 0.55, outT: 0.55 }, '咚、咚、咚，一下下拽着线甩头。', '跟着它的劲一松一紧。'),
  // 引 arc —— p: n 弧上点数, gap 每点限时
  m('wrap', '缠礁', 'arc', 'turn', 0.9, 3.2, 9, [32, 18], { hurt: 20, status: 'snarl' }, { n: 3, gap: 0.9 }, '绕着石头转圈，线磨得吱吱响。', '顺着弧线一段段扫竿，把线绕出来。', ['lateral']),
  m('weedwrap', '绕藻', 'arc', 'turn', 0.9, 4, 10, [36, 20], { hurt: 14, status: 'weed' }, { n: 4, gap: 0.85 }, '钻进海藻里，拖着一大把草跑。', '沿着弧线扫，草会一片片掉下来。', ['lateral']),
  m('serpentine', '蟠游', 'arc', 'coil', 1, 4.6, 12, [42, 22], { hurt: 20, status: 'snarl' }, { n: 5, gap: 0.75 }, '长身子盘着线游，一圈接一圈。', '跟着它的身子走一遍。', ['heavy'], 2),
  // 驭 steer —— p: speed 拖行速度 m/s, dense 礁石密度
  m('tow', '拖舟', 'steer', 'dash', 1.2, 7, 16, [44, 24], { hurt: 10, run: 18 }, { speed: 9, dense: 1, turnEvery: 1.9, align: 0.31 }, '它跑，你的船也跟着跑，还不停地拐弯。', '打舵让船头一直对准它跑的方向，对正了就收线，像骑浪一样。', ['tow']),
  m('vortex', '漩涡', 'steer', 'spin', 1.3, 6, 16, [44, 24], { hurt: 10 }, { speed: 6, dense: 0, swirl: 1 }, '它绕着船急转，转出一个漩涡。', '往漩涡外侧打舵，别被卷进去。', ['tow'], 2),
  m('wavewall', '推浪', 'steer', 'slam', 1.4, 3, 12, [40, 22], { hurt: 24 }, { speed: 0, dense: 0, wave: 1 }, '尾巴一拍，推来一堵水墙。', '把船头对准浪头，正面骑过去。', ['tow', 'heavy'], 2),
  // 疑 doubt —— 假相：从该鱼其余招式里抽一招真打，move.tech 是真招，shown 是假手法；反钓：什么都别碰
  m('falsecue', '假相', 'doubt', 'glow', 1, 1.6, 7, [30, 16], { hurt: 18, run: 6 }, { lure: 0 }, '嘴上一套，身上一套。', '字发青发颤的时候别信字，看它身子往哪使劲。', ['fake']),
  m('counterlure', '反钓', 'doubt', 'open', 1.2, 2.4, 11, [40, 20], { hurt: 26, hook: 10 }, { lure: 1 }, '它垂下自己的饵，钓的是你。', '什么都别碰，等它收回去。', ['fake'], 2),
];
export const MOVE_MAP: Map<MoveId, MoveDef> = new Map(MOVES.map((x) => [x.id, x]));
