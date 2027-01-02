import { HANDS as H } from '../../data/tune/neighbours.js';
// 动作表：每个动作是一组基准姿势，加一个按时间改它的小函数。远处近处的人、银行里借去用的人都读这一份。纯数字，不碰 three。
// 姿势 33 个数：L / R = [肩往前抬, 肩往外张, 肘弯, 走路时甩多少]，其余见 KEYS。角度都是弧度，正数 = 往前、往外、往上弯
const KEYS = ['lean', 'headX', 'headY', 'headZ', 'sit', 'crouch', 'tip', 'hop', 'pitch', 'roll', 'spin', 'tuck', 'kick', 'sway', 'twist', 'hipY', 'gaze', 'wristL', 'wristR', 'swingL', 'swingR', 'kneeL', 'kneeR', 'open', 'shut'];
/**
 * 各个数在第几格。lean 弯腰 · headX 低头 headY 转头 headZ 歪头 · sit 坐下 0–1 · crouch 蹲多低（米）· tip 踮脚 0–1 · hop 离地（米）
 * pitch 往前扑倒 · roll 侧着躺 · spin 原地转 · tuck 坐着时小腿往后收 · kick 踢右腿 · sway 扭胯 · twist 拧上身 · hipY 拧胯 · gaze 自己东张西望 0–1
 * wristL wristR 手腕 · swingL swingR 单条腿往前抬 · kneeL kneeR 单条腿的膝盖 · open 两腿分开 · shut 闭眼 0–1
 */
export const I = Object.fromEntries(KEYS.map((k, i) => [k, i + 8])), N = KEYS.length + 8;

const { sin, cos, PI, abs, max, floor } = Math, S = sin, fr = (x) => x - floor(x), cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
/** p 是 0..1 的一圈：从 a 起花 d 起来，到 b 再花 d 下去 */
const hump = (p, a, b, d = .08) => sm((p - a) / d) * (1 - sm((p - b) / d));
const DOWN = [.05, .14, .35, 1], ACTS = {};
/** m：rate 换到这个动作有多快；sync 一群人同一拍；once 只做一遍，几秒；hold 手里的东西（props.js 的名字） */
const act = (name, L, R, o = {}, f = null, m = {}) => { const b = new Float32Array(N); for (let i = 0; i < 4; i++) { b[i] = L[i] ?? (i === 3 ? 0 : DOWN[i]); b[4 + i] = R[i] ?? (i === 3 ? 0 : DOWN[i]); } b[I.gaze] = 1; for (const k in o) b[I[k]] = o[k]; ACTS[name] = { base: b, f, rate: 9, ...m }; };
const both = (name, A, o, f, m) => act(name, A, A, o, f, m);

// ---------------------------------------------------------------- 站着、走着
act('idle', DOWN, DOWN);
act('walk', DOWN, DOWN);
act('look', DOWN, [.12, .2, .5, 0], {}, (T, t) => { T[I.headY] = S(t * 1.1) * .7; T[I.headX] = -.12 + S(t * .7) * .1; });
act('phone', [1.05, -.05, 1.35, 0], DOWN, { headX: .34, headZ: -.06 }, (T, t) => { T[I.wristL] = S(t * 7) * .05; }, { hold: 'phone' });
act('basket', [.3, .16, 1.15, .1], DOWN, { headZ: .03 }, null, { hold: 'basket' });
both('crate', [.82, .02, .85, .04], { lean: -.1, headX: -.08 }, null, { hold: 'crate' });
act('carry', [1.02, -.12, 1.35, .04], [.86, -.08, 1.2, .04], { headX: .18, headZ: .12 }, (T, t) => { T[I.sway] = S(t * 2.2) * .04; });
act('balloon', DOWN, [1.9, .15, .5, .1], { headX: -.2 }, (T, t) => { T[5] += S(t * 2) * .08; }, { hold: 'balloon' });
act('skip', [.4, .5, .7, 1.2], [.4, .5, .7, 1.2], { lean: -.05 }, (T, t) => { T[I.hop] = abs(S(t * 7)) * .13; });
act('sweep', [.95, -.25, .7, 0], [.62, .05, .55, 0], { lean: .26, headX: .16 }, (T, t) => { const s = S(t * 3.1); T[I.twist] = s * .34; T[0] += s * .12; T[4] -= s * .16; }, { hold: 'broom' });
act('plank', [.1, .3, .5, .8], [2.35, .34, 1.35, .05], { lean: .08, headZ: .2 }, null, { hold: 'plank' });
act('paperboy', [.35, .3, 1.2, .2], DOWN, { lean: .04 }, null, { hold: 'papers' });
act('throw', [.35, .3, 1.2, 0], [2.7, .25, 1.2, 0], { lean: -.15, twist: -.35 }, (T, t) => { const k = sm((t - .35) / .16); T[4] -= k * 2.0; T[6] -= k; T[I.lean] += k * .5; T[I.twist] += k * .8; }, { once: .9, rate: 22 });
act('tiptoe', [.5, .5, 1.5, .05], [.5, .5, 1.5, .05], { tip: 1, lean: .2, headX: -.1 }, (T, t) => { T[I.hop] = abs(S(t * 5)) * .02; });
act('chat', [.5, .2, 1.2, 0], [.7, .25, 1.1, 0], {}, (T, t) => { T[4] += max(0, S(t * 2.6)) * .5; T[6] += S(t * 3.4) * .25; T[0] += max(0, S(t * 2.1 + 2)) * .3; T[I.headX] = S(t * 3) * .06; });
act('wave', DOWN, [2.75, .5, .45, 0], { headX: -.06 }, (T, t) => { T[5] = .45 + S(t * 9) * .32; });
act('salute', [0, .1, .1, 0], [1.35, 1.05, 2.15, 0], { lean: -.08, gaze: 0 });
act('point', DOWN, [1.62, .1, .08, 0], { twist: .1 }, (T, t) => { T[4] += S(t * 6) * .06; });
both('clap', [1.25, -.12, 1.0, 0], {}, (T, t) => { const s = S(t * 15) * .13; T[1] += s; T[5] += s; T[I.hop] = max(0, S(t * 7.5)) * .015; }, { rate: 14 });
both('cheer', [2.8, .28, .25, 0], { lean: -.08, headX: -.1 }, (T, t) => { const s = S(t * 9); T[0] += s * .24; T[4] -= s * .24; T[I.hop] = abs(s) * .12; }, { rate: 14 });
both('jump', [1.1, .55, .9, 0], {}, (T, t) => { const s = max(0, S(t * 6.2)); T[I.hop] = s * .2; T[I.crouch] = max(0, -S(t * 6.2)) * .07; T[0] += s; T[4] += s; });
both('shrug', [.5, .55, 1.75, 0], { headZ: .16, lean: -.05 });
both('ears', [2.35, .55, 2.25, 0], { crouch: .1, lean: .18, shut: 1, headX: .1 }, null, { rate: 20 });
act('peek', [.35, .35, .8, 0], [2.0, .4, 2.0, 0], { tip: 1, headX: -.3, gaze: .2 }, (T, t) => { T[I.headY] = S(t * 1.6) * .35; });
act('hide', [1.6, -.1, 2, 0], [1.6, -.1, 2, 0], { crouch: .26, lean: .4, headX: -.35 }, (T, t) => { T[I.crouch] = .26 - hump(fr(t / 3), .5, .8) * .16; });
act('bow', [.2, .1, .3, 0], [1.3, -.2, 1.5, 0], {}, (T, t) => { const k = hump(fr(t / 2.4), .1, .6, .2); T[I.lean] = k * .8; T[I.headX] = k * .3; });
act('think', [.7, -.3, 1.4, 0], [1.25, -.1, 2.2, 0], { headX: .12, headZ: .12 });
both('knock', [.4, .15, 1, 0], { lean: .1 }, (T, t) => { const k = max(0, S(t * 13)); T[4] = 1.3 + k * .3; T[6] = 1.3 - k * .5; });
both('stun', [-.1, .5, .25, 0], { lean: .05 }, (T, t) => { T[I.sway] = S(t * 5) * .14; T[I.headZ] = S(t * 5 + 1.6) * .3; });

// ---------------------------------------------------------------- 坐着
both('sit', [.95, .02, .5, 0], { sit: 1 });
act('blanket', [1.05, -.1, 1.35, 0], [1.05, 0, 1.3, 0], { sit: 1, lean: .16, headX: .2, gaze: 0 }, (T, t) => { const k = hump(fr(t / 2.6), .1, .5, .12); T[4] += k * .3; T[6] += k * .5; T[I.headX] += k * .12; }, { hold: 'quilt' });
act('eat', [1.05, -.1, 1.25, 0], [1.05, 0, 1.2, 0], { sit: 1, lean: .1, headX: .16, gaze: .2 }, (T, t) => { const k = hump(fr(t / 1.9), .1, .5, .12); T[4] += k * .3; T[6] += k * .6; T[I.lean] += k * .14; }, { hold: 'bowl' });
act('readpaper', [1.05, .14, 1.0, 0], [1.05, .14, 1.0, 0], { sit: 1, headX: .14, gaze: .1 }, (T, t) => { const k = hump(fr(t / 9), .62, .8, .05); T[I.headY] = -k * .8; T[I.headX] = .14 - k * .14; T[0] -= k * .2; T[4] -= k * .2; }, { hold: 'newspaper' }); // 隔一会儿往右边看一眼
act('teacup', [.85, -.12, 1.15, 0], [1.0, -.05, 1.3, 0], { sit: 1, lean: -.03 }, (T, t) => { const k = hump(fr(t / 5.2), .3, .55, .1); T[4] += k * .45; T[6] += k * .62; T[I.headX] = -k * .14; }, { hold: 'cup' });
act('tea', [.9, .02, .7, 0], [1.0, -.05, 1.2, 0], { sit: 1 }, (T, t) => { const k = hump(fr(t / 4), .25, .5, .1); T[4] += k * .45; T[6] += k * .7; T[I.headX] = -k * .12; }, { hold: 'cup' });
act('laugh', [.9, .05, .8, 0], [.9, .05, .9, 0], { sit: 1, lean: -.06 }, (T, t) => { const k = hump(fr(t / 5), .3, .7, .1), s = S(t * 16); T[I.lean] = -.06 - k * .12 + s * .02 * k; T[I.headX] = -.18 * k; T[4] += k * .3 + s * .08 * k; T[I.shut] = k > .5 ? 1 : 0; });
act('talksit', [.9, .1, .9, 0], [1.0, .15, 1, 0], { sit: 1 }, (T, t) => { T[4] += max(0, S(t * 2.4)) * .5; T[6] += S(t * 3.1) * .3; T[I.headX] = S(t * 2.7) * .06; });
act('sew', [1.05, -.16, 1.1, 0], [1.1, -.1, 1.15, 0], { sit: 1, lean: .1, headX: .3, gaze: 0 }, (T, t) => { const k = .5 - .5 * cos(t * 3.6); T[4] += k * .45; T[5] += k * .3; T[6] += k * .4; }, { hold: 'cloth' });
act('sitwave', [.9, .02, .5, 0], [2.6, .4, .4, 0], { sit: 1, headX: -.12 }, (T, t) => { const k = hump(fr(t / 4), .2, .7, .08); T[4] = 1 + 1.7 * k; T[5] = .05 + k * (.35 + S(t * 9) * .25); T[I.swingL] = S(t * 3) * .14; T[I.swingR] = -S(t * 3) * .14; });
act('sitswing', [.7, .35, .3, 0], [.7, .35, .3, 0], { sit: 1, lean: .06 }, (T, t) => { T[I.kneeL] = S(t * 2.6) * .4; T[I.kneeR] = -S(t * 2.6) * .4; });
act('boxcraft', [1.05, -.05, 1.05, 0], [1.1, -.1, 1.0, 0], { sit: 1, lean: .2, headX: .28, gaze: 0 }, (T, t) => { const k = S(t * 6); T[4] += k * .08; T[6] += k * .16; T[I.twist] = S(t * .8) * .12; }, { hold: 'cardboard' });
act('dust', [.9, .1, .6, 0], [2.1, .2, .5, 0], { sit: 1, headX: -.2, twist: .5 }, (T, t) => { T[5] = .2 + S(t * 6.5) * .4; T[I.headY] = .4; }, { hold: 'duster' });
act('measure', [1.0, .5, .4, 0], [2.35, .2, .2, 0], { sit: 1, headX: -.25 }, (T, t) => { T[4] += S(t * 1.6) * .3; }, { hold: 'tape' });
act('glare', [1.0, -.05, 1.1, 0], [1.0, .02, .9, 0], { sit: 1, lean: .06, gaze: 0 }, (T, t) => { const k = hump(fr(t / 5), .55, .8, .06); T[4] += k * .3; T[6] += k * .6; }, { hold: 'bowl' });
act('chess', [.95, .2, 1.6, 0], [1.0, 0, .75, 0], { sit: 1, lean: .16, headX: .24, gaze: .15 }, (T, t) => { const k = hump(fr(t / 6), .66, .8, .06); T[4] += k * .5; T[6] -= k * .45; T[I.lean] += k * .1; });
act('chessB', [1.2, -.1, 2.1, 0], [.95, .1, .7, 0], { sit: 1, lean: .18, headX: .2, gaze: .15 }, (T, t) => { const k = hump(fr(t / 6 + .5), .66, .8, .06); T[4] += k * .5; T[6] -= k * .4; T[I.headZ] = S(t * .8) * .1; });
act('fan', [.9, .05, .5, 0], [1.05, .1, 1.5, 0], { sit: 1, lean: -.1, headX: -.05 }, (T, t) => { T[6] += S(t * 7) * .28; }, { hold: 'fan' });
act('nap', [.7, .05, .7, 0], [.7, .05, .7, 0], { sit: 1, lean: .08, shut: 1, gaze: 0 }, (T, t) => { const p = fr(t / 6); T[I.headX] = .1 + .4 * sm(p / .8) * (p < .84 ? 1 : 0); T[I.headZ] = .16; }); // 越垂越低，猛地一抬
act('ride', [1.25, .02, .4, 0], [1.25, .02, .4, 0], { sit: 1, open: .35 }, (T, t) => { T[I.lean] = S(t * 4.4) * .2; T[I.hop] = max(0, S(t * 4.4)) * .06; });
act('play', [1.15, .05, .75, 0], [1.15, .05, .75, 0], { sit: 1, headX: .1 }, (T, t) => { T[0] += max(0, S(t * 8)) * .16; T[4] += max(0, S(t * 8 + 2.1)) * .16; T[1] = .05 + S(t * 1.3) * .22; T[5] = .05 - S(t * 1.3) * .22; T[I.lean] = S(t * 2) * .06; });
act('weigh', [1.2, .05, 1.1, 0], [1.35, .05, .8, 0], { sit: 1, lean: .1, headX: .16, gaze: 0 }, (T, t) => { const p = fr(t / 3.4); T[4] += hump(p, .3, .6, .12) * .5; T[I.headZ] = S(t * .9) * .12; }, { hold: 'scale' });

// ---------------------------------------------------------------- 干活
act('cook', [.8, .1, 1.05, 0], [1.15, .1, .8, 0], { lean: .12, headX: .14 }, (T, t) => { const c = t * 5; T[4] += S(c) * .16; T[5] += cos(c) * .2; const k = hump(fr(t / 7), .8, .92, .04); T[4] += k * .7; T[I.headX] -= k * .3; }, { hold: 'chopsticks' });
act('serve', [1.0, .02, 1.0, .05], [1.0, .02, 1.0, .05], { lean: -.04 }, null, { hold: 'tray' });
act('serveput', [1.0, .02, 1.0, 0], [1.0, .02, 1.0, 0], {}, (T, t) => { const k = hump(t / 1.4, .15, .7, .2); T[I.lean] = k * .42; T[2] -= k * .4; T[6] -= k * .4; });
act('erhu', H.erhu.left, H.erhu.right, { lean: H.erhu.lean }, (T, t) => { const k = S(t * H.erhu.tempo); T[5] += H.erhu.bow * k; T[I.wristR] = -T[4] - T[6]; T[I.headZ] = H.erhu.tilt * k; }, { hold: 'erhu' });
act('tell', [.35, .25, 1.1, 0], [1.6, .3, 1.0, 0], { lean: .03 }, (T, t) => { const p = fr(t / 4.4), k = hump(p, .74, .82, .04); T[4] += S(t * 1.9) * .4; T[5] += S(t * 1.3) * .25; T[4] += k * .9; T[I.lean] += sm((p - .84) / .03) * (1 - sm((p - .9) / .05)) * .3; T[I.twist] = S(t * 1.3) * .22; }, { hold: 'foldfan' }); // 说到要紧处，扇子当醒木一拍
act('flap', [1.35, .3, .5, 0], [1.35, .3, .5, 0], {}, (T, t) => { const p = fr(t / 2.6), k = hump(p, .1, .3, .08), s = p > .4 && p < .8 ? S(t * 20) * .18 : 0; T[0] += k * 1.1 + s; T[4] += k * 1.1 + s; T[I.lean] = -k * .12; }, { hold: 'sheet' });
act('drum', [1.15, .15, 1.2, 0], [1.15, .15, 1.2, 0], { lean: .12 }, (T, t) => { const a = max(0, S(t * 10)), b = max(0, S(t * 10 + PI)); T[0] += a * .75; T[4] += b * .75; T[I.twist] = (a - b) * .16; T[I.hop] = abs(S(t * 5)) * .02; }, { hold: 'drum' });
act('paint', [.75, .1, 1.45, 0], [1.35, .1, .7, 0], { headX: -.02, gaze: .1 }, (T, t) => { T[5] += S(t * 1.7) * .3; T[4] += S(t * 2.9) * .2; T[I.headZ] = S(t * .6) * .16; }, { hold: 'brush' });
act('shopkeep', [.4, .55, 1.6, 0], [.9, .2, .9, 0], {}, (T, t) => { const k = hump(fr(t / 5), .3, .7, .08); T[4] += k * 1.0; T[5] += k * .7; T[6] += k * .9; T[I.headZ] = -k * .2; T[I.lean] = k * .12; }); // 听不清，把手拢到耳朵上
act('guard', [-.2, .28, .9, 0], [-.2, .28, .9, 0], { lean: -.08, gaze: .6 }, (T, t) => { T[I.tip] = hump(fr(t / 4), .4, .6, .06) * .7; });
act('show', [.95, .4, 1.0, 0], [1.2, .15, .95, 0], { lean: .05 }, (T, t) => { T[I.twist] = S(t * .9) * .3; T[0] += S(t * 1.6) * .16; T[I.headX] = .06; }, { hold: 'loupe' });
act('count', [.95, -.08, 1.2, 0], [1.05, -.08, 1.15, 0], { headX: .3, gaze: 0 }, (T, t) => { T[4] += S(t * 34) * .09; T[6] += S(t * 34 + 1) * .2; }, { hold: 'greens' }); // 数菜叶子也用数钞票的手法
act('guide', [.3, .3, 1.4, 0], [2.5, .3, .2, 0], {}, (T, t) => { T[5] += S(t * 3) * .1; T[0] += max(0, S(t * 1.2)) * 1.2; T[1] += max(0, S(t * 1.2)) * .3; T[2] -= max(0, S(t * 1.2)) * .9; }, { hold: 'flag' });
act('water', [.4, .15, .6, 0], [1.05, .1, .5, 0], { lean: .22, headX: .16 }, (T, t) => { T[I.twist] = S(t * 1.2) * .35; T[I.wristR] = -.2 + S(t * 1.2) * .1; }, { hold: 'can' });
act('grill', [.6, .1, 1.2, 0], [1.1, .15, .8, 0], { lean: .12, headX: .14 }, (T, t) => { const s = S(t * 8); T[5] += s * .24; T[I.headZ] = S(t * .9) * .08; const k = hump(fr(t / 6), .7, .82, .05); T[4] += k * .5; T[I.wristR] = -k * 1.2; }, { hold: 'skewers' });
act('eatstand', [.6, .1, .9, 0], [1.15, -.1, 1.6, 0], { headX: .06 }, (T, t) => { const k = hump(fr(t / 2.4), .2, .5, .1); T[4] += k * .3; T[6] += k * .32; T[5] -= k * .1; }, { hold: 'skewer' });
act('hawk', [.5, .8, 1.25, 0], [2.0, .5, 1.9, 0], { lean: -.06, headX: -.12 }, (T, t) => { const k = hump(fr(t / 5), .1, .5, .06); T[4] = .5 + 1.5 * k; T[6] = .8 + 1.1 * k; T[I.lean] = -.1 * k; }, { hold: 'candied' });
act('wind', [1.0, -.02, 1.2, 0], [1.05, .05, 1.1, 0], { headX: .3, gaze: 0 }, (T, t) => { T[I.wristR] = S(t * 7) * .5; T[4] += S(t * 7) * .06; }, { hold: 'toy' });
act('watch', [-.2, .16, .9, 0], [-.2, .16, .9, 0], { lean: .22, headX: .1, gaze: .2 }, (T, t) => { T[I.headZ] = S(t * .8) * .14; });
act('flag', [.2, .3, .5, 0], [2.4, .35, .2, 0], {}, (T, t) => { T[5] += S(t * 3.2) * .55; T[I.twist] = S(t * 3.2) * .2; }, { hold: 'pigeonflag' });
act('ladder', [2.3, .1, .4, 0], [2.6, .15, .5, 0], { headX: -.3, hop: .82 }, (T, t) => { T[4] += S(t * 2.4) * .16; T[5] += S(t * 1.6) * .14; T[I.swingR] = .5; T[I.kneeR] = .9; }, { hold: 'ladder' });
act('lookup', [1.4, .1, .6, 0], [1.7, .1, .6, 0], { headX: -.42, tip: .5 }, (T, t) => { T[I.hop] = max(0, S(t * 5)) * .05; T[4] += S(t * 5) * .2; });
act('squat', [.9, .05, .9, 0], [1.2, .05, .4, 0], { crouch: .3, lean: .2, headX: .1 }, (T, t) => { T[4] += S(t * 3) * .14; });
act('fandance', [2.3, .5, .3, 0], [2.3, .5, .3, 0], {}, (T, t) => { const b = t * 3.0, s = S(b), c = cos(b * .5); T[0] = 1.6 + s * .9; T[4] = 1.6 - s * .9; T[1] = .6 + c * .3; T[5] = .6 - c * .3; T[I.sway] = S(b) * .12; T[I.twist] = s * .3; T[I.hipY] = -s * .2; T[I.hop] = abs(cos(b)) * .04; T[I.headZ] = s * .1; }, { hold: 'fans', sync: true });
act('push', [1.35, .02, .3, 0], [1.35, .02, .3, 0], {}, (T, t) => { const k = hump(fr(t / 2.8), .1, .24, .06); T[I.lean] = .12 + k * .4; T[2] -= k * .28; T[6] -= k * .28; });
act('dragonstep', [1.7, .25, 1.0, 0], [2.3, .25, .6, 0], { open: .16 }, (T, t) => { const s = S(t * 6); T[I.crouch] = .08 + max(0, s) * .08; T[I.swingL] = max(0, s) * .7; T[I.kneeL] = max(0, s) * .8; T[I.swingR] = max(0, -s) * .7; T[I.kneeR] = max(0, -s) * .8; T[4] += s * .3; T[0] -= s * .3; }, { sync: true });
act('queue', [.1, .1, .3, .6], [.1, .1, .3, .6], {}, (T, t) => { T[I.sway] = S(t * .9) * .04; T[I.tip] = hump(fr(t / 7), .6, .75, .04); T[I.headY] = T[I.tip] * .4; });
act('cupstand', [.4, .2, 1.2, 0], [1.0, -.05, 1.35, 0], {}, (T, t) => { const k = hump(fr(t / 4.6), .25, .5, .1); T[4] += k * .4; T[6] += k * .55; }, { hold: 'cup' });
act('photo', [1.35, .05, 1.5, 0], [1.35, .05, 1.5, 0], { gaze: 0 }, (T, t) => { T[I.crouch] = hump(fr(t / 4), .3, .6, .08) * .16; }, { hold: 'camera' });
act('listen', [.85, -.25, 1.5, 0], [.85, -.25, 1.5, 0], { shut: 1, gaze: 0 }, (T, t) => { T[I.sway] = S(t * 2) * .07; T[I.headZ] = S(t * 2) * .12; });
act('bounce', [1.4, .7, .5, 0], [1.4, .7, .5, 0], {}, (T, t) => { const p = fr(t / .9), y = 4 * p * (1 - p); T[I.hop] = y * .62; T[I.crouch] = (1 - sm(y * 4)) * .16; T[0] += y; T[4] += y; T[I.open] = y * .3; T[I.spin] = floor(t / .9) % 4 === 3 ? p * PI * 2 : 0; }, { rate: 30 });
act('polish', [.3, .2, .5, 0], [1.4, .1, .5, 0], { lean: .12 }, (T, t) => { T[5] += S(t * 6) * .35; T[4] += cos(t * 6) * .22; }, { hold: 'rag' });
act('coffee', [.2, .2, .4, 0], [.95, -.05, 1.35, 0], { lean: -.05, headX: .02 }, (T, t) => { const k = hump(fr(t / 5), .3, .55, .1); T[4] += k * .4; T[6] += k * .6; }, { hold: 'icecup' });
act('pick', [1.12, -.18, .85, 0], [1.2, -.14, .75, 0], { lean: .3, headZ: .3, crouch: .05, gaze: 0 }, (T, t) => { T[2] += S(t * 9) * .07; T[6] += S(t * 13) * .12; }, { hold: 'picks' });
act('hang', [2.5, .25, .3, 0], [2.5, .25, .3, 0], { headX: -.3, tip: .5 }, (T, t) => { T[I.twist] = S(t * 1.1) * .3; const k = hump(fr(t / 4), .6, .85, .1); T[I.lean] = k * .6; T[0] -= k * 1.6; T[4] -= k * 1.6; T[I.headX] += k * .4; }, { hold: 'laundry' });
act('stack', [1.2, .1, .7, 0], [1.2, .1, .7, 0], { crouch: .12, lean: .2 }, (T, t) => { const k = hump(fr(t / 1.4), .2, .6, .15); T[I.crouch] = .22 - k * .22; T[0] += k * .5; T[4] += k * .5; T[I.lean] = .3 - k * .3; });
act('dive', [2.7, .15, .1, 0], [2.7, .15, .1, 0], {}, (T, t) => { const k = sm(t / .4), d = cl(t / .5); T[I.pitch] = k * 1.4; T[I.hop] = 4 * d * (1 - d) * .4; T[I.headX] = -.5 * k; }, { once: 1.6, rate: 30 });
act('sleep', [.7, -.1, 1.2, 0], [.5, -.1, 1.4, 0], { roll: PI / 2, crouch: .2, headX: .3, shut: 1, gaze: 0, open: .05 });
act('perch', DOWN, DOWN, {}, (T, t) => { T[I.headZ] = S(t * .7) * .3; });

// ---------------------------------------------------------------- 演出里用的
both('hold', [.95, .1, .85, .03], { lean: -.08, headX: -.05 });                     // 抱着一件老物件（东西挂在 hands 上）
act('rope', [1.5, -.1, .9, 0], [1.75, -.1, .9, 0], { lean: .06 }, null, { hold: 'rope' });   // 拉着布绳等着
act('yank', [1.0, .3, 1.9, 0], [1.0, .3, 2.0, 0], { lean: -.34, swingL: .5, kneeL: .3 }, null, { rate: 26 }); // 一拽
both('give', [1.45, .02, .35, 0], { lean: .14, headX: .04 });                       // 两手递过来
both('heave', [1.0, .2, .4, 0], { crouch: .16, lean: .4 }, (T, t) => { const k = sm(t / .4); T[I.crouch] *= 1 - k; T[I.lean] -= k * .55; T[0] += k * .9; T[4] += k * .9; }, { rate: 18 }); // 一二三，抬
both('shove', [1.35, .05, .25, 0], { lean: .42, headX: -.3 });
act('shout', [.3, .5, 1.6, 0], [2.6, .3, .3, 0], { lean: -.1, headX: -.2 }, (T, t) => { T[I.hop] = max(0, S(t * 8)) * .04; }, { rate: 16 });
act('hammer', [.7, .1, .8, 0], [1.6, .1, .9, 0], { lean: .15, headX: .12 }, (T, t) => { const p = fr(t / .55), k = p < .6 ? sm(p / .6) : 1 - sm((p - .6) / .16); T[4] = .9 + k * 1.7; T[6] = .3 + k * .8; }, { rate: 26 });
act('gong', [.9, .1, .8, 0], [2.2, .3, .9, 0], { twist: -.3 }, (T, t) => { const k = sm((t - .35) / .1); T[4] -= k * 1.0; T[6] -= k * .8; T[I.twist] += k * .55; T[I.lean] = k * .22; }, { rate: 24 });
act('kick', [.3, .6, .6, 0], [.3, .6, .6, 0], {}, (T, t) => { const p = t / .5; T[I.kick] = p < .4 ? -.7 * sm(p / .4) : 1.5 * sm((p - .4) / .16) * (1 - sm((p - .7) / .6)); T[I.lean] = -T[I.kick] * .15; }, { once: .7, rate: 28 });
both('catch', [1.6, .25, .6, 0], { headX: -.2, crouch: .05 });
both('proud', [-.25, .62, 1.35, 0], { lean: -.12, headX: -.06 });                   // 叉腰，得意

/** 把动作 name 在第 t 秒的姿势写进 T（33 个数），还那条动作本身 */
export function pose(name, t, T, frame = null) {
  const a = ACTS[name] || ACTS.idle; T.set(a.base); if (a.f) a.f(T, t);
  if (frame && name === 'clap') {
    // 胳膊越粗、肩越宽，鼓掌时越要往里合。拍到一起时掌沿相碰，不让两只手交叉。
    const e = T[2] / 2, x = frame.palm[0] - frame.arm, l = frame.up + frame.low * cos(e), gap = frame.hand + (1 + S(t * 15)) * frame.hand;
    T[0] = T[4] = PI / 2 - e / 2; T[2] = T[6] = e;
    T[1] = T[5] = Math.asin(Math.max(-1, Math.min(1, (gap - frame.arm) / Math.hypot(l, x)))) - Math.atan2(x, l);
    // 特警一只手拿着盾，两边的前臂并不等长。长臂多弯一点，拍到同一个点上。
    if (frame.right && frame.palm[1] !== frame.right[1]) {
      const u = frame.up, r = frame.abs[22] - frame.right[1], d = Math.min(frame.low, r), reach = d * d + 2 * u * d * cos(e);
      for (let i = 0; i <= 4; i += 4) {
        const v = i ? r : frame.low, bend = Math.acos((reach - v * v) / (2 * u * v)), len = u + v * cos(bend);
        T[i + 1] = Math.asin((gap - frame.arm) / len); T[i + 2] = bend;
        T[i] = Math.atan2(len * cos(T[i + 1]), v * S(bend));
      }
    }
  }
  if (frame) {
    if (name === 'readpaper') { T[0] += H.paper.reach; T[4] += H.paper.reach; T[1] = T[5] = H.paper.out; T[2] = T[6] = H.paper.bend; }
    if (name === 'photo') {
      const e = H.camera.bend, l = frame.up + frame.low * cos(e), x = frame.palm[0] - frame.arm;
      T[0] = T[4] = H.camera.lift; T[2] = T[6] = e;
      T[1] = T[5] = Math.asin(cl((H.camera.half + frame.hand - frame.arm) / Math.hypot(l, x) / 2 + .5) * 2 - 1) - Math.atan2(x, l);
    }
    if (name === 'balloon') T[5] += H.balloon;
    if (name === 'sweep') T[5] += H.sweep;
    if (name === 'tell') T[5] += H.fan;
    if (name === 'flap') T[1] = T[5] = H.cloth.side;
    if (name === 'drum') for (const i of [0, 4]) { T[i] -= a.base[i] - H.drum.lift; T[i + 1] = H.drum.side; T[i + 2] = H.drum.bend; }
  }
  if (frame && name === 'salute') { T[4] = PI - T[4]; T[6] /= 2; T[5] = Math.max(frame.spread || 0, Math.atan2(frame.temple, frame.up + frame.low * cos(T[6]))); }
  return a;
}
/** 走路时上半身该是什么样：站着干活的动作边走边做太怪，除了这些，走起来一律换成 walk */
export const WALKABLE = new Set(['walk', 'phone', 'basket', 'crate', 'carry', 'balloon', 'skip', 'sweep', 'plank', 'paperboy', 'serve', 'tiptoe', 'hold', 'give', 'shove', 'cheer', 'wave', 'guide', 'shout', 'clap']);
export { ACTS };
