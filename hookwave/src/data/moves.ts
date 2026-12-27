// 招式库：近 50 招 × 16 种手法。鱼种用 id 引用，参数可覆写。
// 数值是起点，由搏鱼模块调校；id 与 tech 已被鱼种数据引用，不要改名。
import type { MoveDef } from '../sim/fight/api';
import type { MoveId, Tech } from '../core/types';
type A = MoveDef['anim'];
const m = (id: MoveId, name: string, tech: Tech, anim: A, tell: number, dur: number, cd: number, posture: [number, number], fail: MoveDef['fail'], p: Record<string, number>, desc: string, answer: string, tags: MoveDef['tags'] = [], minStage?: 1 | 2 | 3): MoveDef => ({ id, name, tech, anim, tell, dur, cd, posture, fail, p, desc, answer, tags, minStage });

export const MOVES: MoveDef[] = [
  // Counter oppose —— p: hold 需压住的占比, flip 中途换向次数, force 横向力
  m('cut', 'Side Step', 'oppose', 'turn', 0.9, 1.8, 3, [24, 14], { hurt: 12, run: 5 }, { hold: 0.55, flip: 0, force: 1 }, 'Tips onto its side and slices off to the left or right.', 'Lean the other way and hold until its head comes around.', ['lateral']),
  m('zigzag', 'Shuffle', 'oppose', 'turn', 0.8, 3, 6, [30, 16], { hurt: 14, run: 6 }, { hold: 0.5, flip: 2, force: 0.9 }, 'Left, right, left. Made to catch slow hands.', 'Every time it switches sides, you switch too. Always lean against it.', ['lateral']),
  m('sweep', 'Big Swing', 'oppose', 'slam', 1.1, 1.6, 7, [34, 18], { hurt: 22, run: 8, hook: 10 }, { hold: 0.7, flip: 0, force: 1.6 }, 'Winds up its whole tail. The water dents before it lands.', "Lean to the far side early and don't let up until it's past.", ['lateral', 'heavy'], 2),
  // Give give —— p: dist 冲出米数, turnWin 扭头窗口秒
  m('dash', 'Breakaway', 'give', 'dash', 0.8, 2, 4, [24, 13], { hurt: 16, run: 8 }, { dist: 14, turnWin: 0.45 }, 'One hard burst, straight away from you.', 'Give while it runs. Strike the moment it slows down.'),
  m('bolt', 'Marathon', 'give', 'dash', 1, 4.2, 10, [34, 18], { hurt: 20, run: 20 }, { dist: 45, turnWin: 0.4 }, 'Runs, and runs, and runs. Your reel starts to scream.', "Give and stay calm, there's plenty of line. Strike when it stops for breath.", ['heavy']),
  m('skyrun', 'Wave Skim', 'give', 'leap', 0.7, 2.6, 7, [30, 16], { hurt: 14, run: 18, hook: 12 }, { dist: 30, turnWin: 0.4, air: 1 }, 'Spreads its fins and skims along the wave tops.', 'Give while it flies. Strike the second it touches down.', ['air']),
  // Dip bow —— p: air 滞空秒, height 高度系数, hops 连跳数, landWin 落水窗口
  m('leap', 'Big Air', 'bow', 'leap', 0.9, 1.7, 5, [28, 15], { hurt: 18, hook: 22 }, { air: 1, height: 1, hops: 1, landWin: 0.35 }, 'Comes right out of the water and twists.', "Lean down, hands off while it's up. Strike on the splash.", ['air']),
  m('triple', 'Hat Trick', 'bow', 'leap', 0.9, 4.2, 11, [40, 22], { hurt: 18, hook: 22 }, { air: 0.85, height: 0.9, hops: 3, landWin: 0.32 }, 'Three jumps in a row, each one somewhere new.', 'Lean down for every jump. Save your Strike for the last splash.', ['air'], 2), /* tl: 一场连进三球（帽子戏法） */
  m('hookthrow', 'Headbanger', 'bow', 'shake', 0.7, 1.3, 6, [26, 14], { hurt: 10, hook: 34 }, { air: 0.7, height: 0.6, hops: 1, landWin: 0.28, shake: 1 }, 'Half out of the water, shaking like the chorus just hit.', "Don't fight it. Lean down, let the line go soft, then Strike.", ['air']), /* tl: 像听摇滚那样狂甩头 */
  m('burnline', 'Hot Wire', 'bow', 'glow', 1, 2.4, 8, [28, 15], { hurt: 20, status: 'heat' }, { air: 0, height: 0, hops: 0, landWin: 0.4, dip: 1 }, 'The fish glows, and the heat climbs your line.', 'Lean down and dip the line in the sea. Strike when the glow fades.', ['heat']),
  // Lift hoist —— p: depth 目标深度米, speed 下潜速度
  m('dive', 'Nosedive', 'hoist', 'dive', 0.9, 2.2, 5, [24, 14], { hurt: 14, run: 8 }, { depth: 12, speed: 1 }, 'Head down, tail up, straight for the bottom.', 'Lean up and Reel. Lift its head before it gets there.', ['deep']),
  m('reefrun', 'Home Run', 'hoist', 'dive', 0.8, 2, 7, [30, 16], { hurt: 18, run: 4, status: 'burrowed' }, { depth: 10, speed: 1.35, hole: 1 }, 'Spots a gap in the rocks and sprints for it.', "Lean up and Reel hard. One beat late and it's inside.", ['deep']), /* tl: 棒球的本垒打，同时是「往家跑」 */
  m('sounding', 'Elevator', 'hoist', 'dive', 1.3, 4.5, 14, [40, 22], { hurt: 24, run: 30 }, { depth: 60, speed: 1.5 }, 'Tail in the air, then the whole body goes down like an elevator.', "Lean up, Reel, and hold on. Don't let it ride to the ground floor.", ['deep', 'heavy'], 2), /* tl: 电梯，一沉到底 */
  // Pluck pluck —— p: n 次数, gap 间隔秒
  m('burrow', 'Stuck Door', 'pluck', 'cling', 0.8, 3, 9, [32, 18], { hurt: 8 }, { n: 3, gap: 0.55 }, "Wedged in a crack with its gills puffed out. It won't budge.", 'Keep the line tight and Strike with each buzz until it pops out.'),
  m('wallcling', 'Wallflower', 'pluck', 'cling', 0.9, 2.6, 8, [30, 17], { hurt: 10, run: 4 }, { n: 4, gap: 0.42 }, 'Presses flat to the rock and acts like part of it.', 'Keep the line tight. Steady Strikes, no rushing.'), /* tl: 舞会上靠墙站着不跳舞的人，它真的贴在墙上 */
  m('armor', 'Lockdown', 'pluck', 'coil', 0.8, 3.2, 9, [36, 20], { hurt: 8 }, { n: 3, gap: 0.7, armor: 1 }, 'Tucks away every soft part. Pulling does nothing.', 'Knock on the shell. Strike on the beat until it opens.'), /* tl: 篮球里的严防死守；也指把自己锁起来 */
  // Pump pump —— p: n 往返次数
  m('suction', 'Floor Work', 'pump', 'cling', 0.9, 4, 8, [30, 17], { hurt: 10 }, { n: 4 }, 'Sucks itself flat to the seabed. Feels like you hooked the planet.', 'Lean up, then down, then up again. Peel it off bit by bit.', ['deep']), /* tl: 街舞里的地板动作，它贴着海底不起来 */
  m('deadweight', 'Sandbag', 'pump', 'limp', 1.1, 5, 12, [38, 22], { hurt: 16, run: 8 }, { n: 6 }, 'Stops swimming and lets its weight do the work.', "Don't haul. Lean up, lean down, keep pumping.", ['deep', 'heavy'], 2), /* tl: 沙袋；也指故意不出力 */
  // Spin unwind —— p: turns 圈数, flip 中途反向
  m('roll', 'Barrel Roll', 'unwind', 'roll', 0.8, 2.6, 6, [28, 16], { hurt: 16, status: 'snarl' }, { turns: 2, flip: 0 }, 'Rolls along the line and wraps itself up like a burrito.', 'Lean in circles, the opposite way it rolls.'),
  m('twist', 'Double Twist', 'unwind', 'roll', 0.8, 4, 10, [38, 20], { hurt: 20, status: 'snarl' }, { turns: 3, flip: 1 }, 'Rolls one way, then flips and rolls the other.', 'Watch which way it turns. When it flips, you flip.', [], 2),
  m('frostline', 'Cold Snap', 'unwind', 'glow', 1, 2.8, 8, [28, 16], { hurt: 14, status: 'ice' }, { turns: 2, flip: 0, frost: 1 }, 'Frost creeps up the line and turns it brittle.', 'Lean in quick circles and shake the ice off.', ['cold']),
  // Wait still —— p: pulses 次数, gap 间隔, dur1 每次时长
  m('shock', 'Zap', 'still', 'glow', 1, 1.8, 6, [28, 15], { hurt: 22, status: 'numb' }, { pulses: 1, gap: 0, dur1: 1 }, "Rings of light run down its body. It's about to go off.", "Hands off, right now. Come back when it's over.", ['electric']),
  m('stormshock', 'Triple Zap', 'still', 'glow', 0.9, 4, 11, [40, 22], { hurt: 20, status: 'numb' }, { pulses: 3, gap: 0.6, dur1: 0.7 }, 'Three zaps, with a gap between each one.', 'Hands off when it lights up. Reel when it goes dark.', ['electric'], 2),
  m('listen', 'Sound Check', 'still', 'swim', 0.8, 2.2, 8, [26, 15], { hurt: 8, run: 16 }, { pulses: 1, gap: 0, dur1: 2 }, 'Freezes on the spot and listens to your line.', "Hands off. Don't even sneeze."), /* tl: 演出前的试音 */
  m('feign', 'Fake Nap', 'still', 'limp', 0.6, 2.8, 12, [36, 18], { hurt: 18, run: 14 }, { pulses: 1, gap: 0, dur1: 1.8, glint: 1 }, 'Rolls belly-up and floats. So tired. So very tired.', 'Hands off. When its eye moves, Strike.', ['fake']),
  // Beat rhythm —— p: n 拍数, bpm, off 反拍
  m('pulse', 'Four on the Floor', 'rhythm', 'sing', 1.2, 3, 8, [32, 18], { hurt: 12 }, { n: 4, bpm: 96, off: 0 }, 'Hums a steady beat with its belly.', 'Strike on every beat.', ['music']), /* tl: 四四拍，每拍一下底鼓 */
  m('drum', 'Drum Solo', 'rhythm', 'puff', 1.1, 3.6, 9, [36, 20], { hurt: 16 }, { n: 6, bpm: 120, off: 0 }, 'Thumps its belly, and it keeps speeding up.', "Strike with the thumps. Don't rush ahead.", ['music']),
  m('offbeat', 'Offbeat', 'rhythm', 'sing', 1.2, 3.6, 11, [40, 22], { hurt: 14 }, { n: 5, bpm: 104, off: 1 }, 'Leaves a hole right where the beat should be.', 'Strike in the gaps between its thumps.', ['music'], 2), /* tl: 落在两拍之间 */
  // Tune tune —— p: targets 目标数, hold 每个需稳住秒数, tol 容差
  m('song', 'Long Note', 'tune', 'sing', 1.2, 3.6, 9, [32, 18], { hurt: 10 }, { targets: 1, hold: 1.4, tol: 0.09 }, 'Holds one long note, and your line hums along.', 'Reel to go higher, Give to go lower. Match the note and stay on it.', ['music']),
  m('glide', 'Slide', 'tune', 'sing', 1.2, 4.6, 11, [38, 20], { hurt: 12 }, { targets: 1, hold: 2.4, tol: 0.1, drift: 0.16 }, "One note that slides up, or down. It won't say which.", 'Follow it with small Reels and small Gives.', ['music'], 2),
  m('chord', 'Harmony', 'tune', 'sing', 1.3, 6, 14, [46, 26], { hurt: 14 }, { targets: 3, hold: 0.9, tol: 0.09 }, 'Three notes in a row, each one harder than the last.', 'Match them one at a time.', ['music'], 3),
  // Track track —— p: n 假身数, swaps 换位次数
  m('ink', 'Blackout', 'track', 'vanish', 0.8, 3, 9, [32, 18], { hurt: 12, run: 8 }, { n: 2, swaps: 0 }, 'One cloud of ink, and shadows run every way.', 'Only one of them shakes your line. Lean toward it.'),
  m('mirage', 'Backup Dancers', 'track', 'vanish', 0.8, 3.6, 11, [38, 20], { hurt: 14, run: 10 }, { n: 4, swaps: 1 }, 'One fish becomes five, and they swap places.', 'Forget your eyes. Lean toward the one your line feels.', [], 2), /* tl: 主唱身后的伴舞 */
  m('blink', 'Quick Change', 'track', 'vanish', 0.6, 2.2, 8, [32, 18], { hurt: 14, run: 6 }, { n: 0, swaps: 1, jump: 1 }, "Gone. Then it's back, on your other side.", 'Listen. Lean toward the side the line sings from.'),
  m('mingle', 'Crowd Surf', 'track', 'swim', 0.9, 3.4, 10, [30, 17], { hurt: 8, run: 10 }, { n: 4, swaps: 0 }, 'Dives into its own school. They all look the same.', 'Lean toward the one swimming badly. It has a hook in its mouth.'), /* tl: 演唱会里被观众举着传的人 */
  // Chase chase —— p: speed 逼近速度, dodge 是否需要侧身
  m('charge', 'Head-On', 'chase', 'charge', 0.9, 2.2, 7, [30, 16], { hurt: 14, hook: 26 }, { speed: 1, dodge: 1 }, 'Turns around and comes straight at you. The line goes slack.', "Reel like mad. When it's on top of you, let go and lean aside."), /* tl: 迎面撞来 */
  m('ram', 'Shoulder Check', 'chase', 'charge', 1.2, 2.8, 12, [42, 22], { hurt: 26, hook: 16 }, { speed: 1.3, dodge: 1 }, "Forget running away. This one wants the boat.", 'Reel fast. At the last second, lean to the side that lights up.', ['heavy'], 2), /* tl: 冰球里的肩撞 */
  m('rebound', 'U-Turn', 'chase', 'dash', 0.7, 3.2, 10, [36, 19], { hurt: 14, hook: 26, run: 6 }, { speed: 1.2, dodge: 0, feint: 1 }, 'Two steps out, then it spins and comes right back.', 'Give, then Reel. Switch fast.', [], 2),
  // Breathe breath —— p: cycles 轮数, inT 吸气秒, outT 呼气秒
  m('gulp', 'Deep Breath', 'breath', 'breathe', 1, 4, 8, [32, 18], { hurt: 14, run: 6 }, { cycles: 2, inT: 1, outT: 1 }, 'Gills open, gills shut. Breathing in makes it strong.', 'Give when it breathes in. Reel when it breathes out.'),
  m('puffup', 'Balloon', 'breath', 'puff', 0.9, 4.2, 10, [36, 20], { hurt: 16 }, { cycles: 3, inT: 0.7, outT: 0.7 }, 'Blows itself up into a ball, then goes flat.', "Give while it's big. Reel while it's small."),
  m('headshake', 'Hard No', 'breath', 'shake', 0.6, 2.4, 4, [22, 13], { hurt: 10, hook: 16 }, { cycles: 2, inT: 0.55, outT: 0.55 }, "Thud, thud, thud. It's shaking its head at you.", 'Give on the pull, Reel on the rest.'), /* tl: 一口回绝，它正在摇头 */
  // Weave arc —— p: n 弧上点数, gap 每点限时
  m('wrap', 'Victory Lap', 'arc', 'turn', 0.9, 3.2, 9, [32, 18], { hurt: 20, status: 'snarl' }, { n: 3, gap: 0.9 }, 'Runs laps around a rock until your line squeaks.', 'Lean along the curve, point by point, and walk the line off.', ['lateral']), /* tl: 夺冠后绕场一圈 */
  m('weedwrap', 'Salad Bar', 'arc', 'turn', 0.9, 4, 10, [36, 20], { hurt: 14, status: 'weed' }, { n: 4, gap: 0.85 }, 'Dives into the weeds and leaves with a whole salad.', 'Lean along the curve. The weeds drop off leaf by leaf.', ['lateral']), /* tl: 自助沙拉台，它带走一大把海草 */
  m('serpentine', 'Conga Line', 'arc', 'coil', 1, 4.6, 12, [42, 22], { hurt: 20, status: 'snarl' }, { n: 5, gap: 0.75 }, 'A long body winding around your line, loop after loop.', 'Lean along its body, from head to tail.', ['heavy'], 2),
  // Steer steer —— p: speed 拖行速度 m/s, dense 礁石密度
  m('tow', 'Water Ski', 'steer', 'dash', 1.2, 7, 16, [44, 24], { hurt: 10, run: 18 }, { speed: 9, dense: 1, turnEvery: 1.9, align: 0.31 }, 'It runs, your boat runs too, and it keeps turning.', "Steer the bow to where it's going. Lined up? Reel and ride.", ['tow']),
  m('vortex', 'Spin Cycle', 'steer', 'spin', 1.3, 6, 16, [44, 24], { hurt: 10 }, { speed: 6, dense: 0, swirl: 1 }, 'Circles your boat until the sea looks like a sink.', 'Steer for the outside edge. Stay out of the middle.', ['tow'], 2), /* tl: 洗衣机的甩干档 */
  m('wavewall', 'Stadium Wave', 'steer', 'slam', 1.4, 3, 12, [40, 22], { hurt: 24 }, { speed: 0, dense: 0, wave: 1 }, 'One slap of the tail sends you a wall of water.', 'Point the bow at the wave and ride straight over it.', ['tow', 'heavy'], 2), /* tl: 体育场里的人浪 */
  // Fake-out doubt —— 假相：从该鱼其余招式里抽一招真打，move.tech 是真招，shown 是假手法；反钓：什么都别碰
  m('falsecue', 'Mixed Signals', 'doubt', 'glow', 1, 1.6, 7, [30, 16], { hurt: 18, run: 6 }, { lure: 0 }, 'The sign says one thing. The body says another.', "When the sign shivers, it's lying. Watch which way the body pulls.", ['fake']), /* tl: 嘴上一套身上一套 */
  m('counterlure', 'Free Snack', 'doubt', 'open', 1.2, 2.4, 11, [40, 20], { hurt: 26, hook: 10 }, { lure: 1 }, "It dangles a little bait of its own. Now who's fishing?", "Don't touch anything until it puts the bait away.", ['fake'], 2), /* tl: 白送的小零食，其实是饵 */
];
export const MOVE_MAP: Map<MoveId, MoveDef> = new Map(MOVES.map((x) => [x.id, x]));
