// 那张老照片：谁站哪、拍成一张图。开场用旧的那张（old），结局拍新的那张（all，中间多出六位员工、五个伙计和你）。
//   PAST_CAST / NEW_CAST 站位（folk.cast 的 list 格式）；frame(S, { look, people }) → canvas（4:3，带相纸边）；yellow(ctx) 把一张图弄旧
// 小人的外形、阿龙手里的龙头都是现成的；猫和小猫由 stage.past 摆。
import { STAND as POST } from '../../data/tune/neighbours.js';
import { L } from '../../i18n.js';
import { h } from '../../core/util.js';
import { FIXED, SHOTS } from '../../data/town.js';

const [CX, , CZ] = FIXED.cat.at, face = (x, z) => Math.atan2(SHOTS.photo.pos[0] - x, SHOTS.photo.pos[2] - z), man = (id, look, act, x, z, o) => ({ id, who: look, look, act, x, z, yaw: face(x, z), ...o });
const ROW = Array.from({ length: 7 }, (_, i) => man('past' + i, `n:${['auntie', 'office', 'uncle', 'mum', 'milk', 'uncle', 'student'][i]}:${41 + i * 3}`, ['wave', 'idle', 'photo', 'wave', 'idle', 'wave', 'idle'][i], -.6 + i, 3.4));
const KIDS = Array.from({ length: 6 }, (_, i) => man('kid' + i, `n:kid:${61 + i * 5}`, ['squat', 'wave', 'squat', 'squat', 'wave', 'squat'][i], .6 + i * .8, 5.2));
/** 24 个人，照 D 稿 14.3 的表；都看镜头 */
export const PAST_CAST = [
  man('chen', 'chen', 'idle', 1, 4.4), man('mei', 'mei', 'wave', 1.55, 4.4), man('wang', 'wang', 'serve', 3.7, 4.5), man('sun', 'sun', 'idle', 4.4, 4.2), man('qiang', 'qiang', 'wave', 5, 3.8), man('bard', 'bard', 'fan', .2, 4), man('long', 'long', 'wave', 4.7 + POST.photo[0], 1.9 + POST.photo[1]),
  man('gardener', 'n:uncle:31:straw', 'idle', -.5, 3.5), man('chessA', 'n:uncle:32', 'idle', -1.1, 3), man('chessB', 'n:uncle:33:cap', 'wave', -1.6, 2.4), man('candy', 'n:uncle:34:apron', 'idle', 5.7, 3.2), ...ROW, ...KIDS,
];
/** 金猫肚子底下蜷着的那只小猫 */
export const KITTEN = { id: 'kitten', who: 'player', look: 'player', act: 'sleep', x: CX - 1.25, z: CZ + 1.12, yaw: .1, size: .55 };
/** 结局那张：同一套站位，你站正中，伙计围着，六位员工在后排两头 */
export const NEW_CAST = [
  ...PAST_CAST.map((e) => (e.id.startsWith('past') ? { ...e, z: 2.9 } : e)), man('player', 'player', 'wave', 2.6, 4.9), ...['rabbit', 'bear', 'raccoon', 'hacker', 'driver'].map((id, i) => man(id, id, i % 2 ? 'wave' : 'idle', [2.1, -.1, 3.15, -1.2, 5.9][i], [4.6, 4.8, 4.6, 4, 4][i])), ...['teller', 'guard2', 'sales', 'clerk', 'guide', 'smith'].map((id, i) => man(id, id, i % 2 ? 'idle' : 'wave', [-2.2, -1.7, 6.5, 6.9, -2.5, 7.3][i], [3.2, 3.9, 3.4, 2.6, 2.4, 3.9][i])),
];

/** 开场那一段的机位：比合影那张低一点、宽一点，前排蹲着的小孩也进得来 */
const OLD = { ...SHOTS.photo, at: [2.6, 1.95, .2], fov: 41 }, HALF = Math.tan(OLD.fov * Math.PI / 360) * .74;
/** 相框在横屏占屏高的 74%，竖屏只有屏宽的 69% 那么高（street.css 的 .op-photo）：镜头跟着放宽，框里装下的一样多 */
export const oldShot = (W, H) => ({ ...OLD, fov: Math.atan(HALF / Math.min(.74, .69 * W / H)) * 360 / Math.PI });
/** 直接拍成一张用的机位：frame() 从画面正中截一块，框里装下的和开场那张一样多，新旧两张才对得上 */
export const cardShot = (W, H) => ({ ...OLD, fov: Math.atan(HALF / Math.min(1, W / H / FACE)) * 360 / Math.PI });
/** 相纸里头那块画面的宽高比 */
const FACE = (1 - .07) / (.75 - .112);
/**
 * 照 list 给街上现在的人派位置：有名字的站自己那格，多出来的格子由路人挨个补上。front 里的几位往前站半步
 * → [[人, 那一格], …]，走过去、摆姿势由叫的人管
 */
export function seats(folk, list = NEW_CAST, front = []) {
  const free = new Map(folk.people.filter((p) => !p.gone && !p.spec.ghost && !(p.e.y > 1.7)).map((p) => [p.id, p])), out = [], rest = []; for (const e of list) { const p = free.get(e.id) || [...free.values()].find((q) => q.key.split('#')[0].replace('+3', '') === e.look); if (p) { free.delete(p.id); out.push([p, front.includes(e.id) ? { ...e, z: e.z + .45, act: 'proud' } : e]); } else rest.push(e); }
  const kid = (p) => p.e.look.includes(':kid'), spare = [...free.values()].filter((p) => !p.named && !p.e.seat); for (const e of rest) { const want = e.look.includes(':kid'), i = spare.findIndex((p) => kid(p) === want), p = spare.splice(i < 0 ? 0 : i, 1)[0]; if (!p) break; if (!kid(p) && e.z > 5) continue; out.push([p, e]); } return out;
}

/** 弄旧：发黄、四角发暗、几点白斑、边上一道折痕 */
export function yellow(g, w, hh) {
  g.save(); g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(176,122,58,.62)'; g.fillRect(0, 0, w, hh); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffe9c4'; g.fillRect(0, 0, w, hh);
  const v = g.createRadialGradient(w / 2, hh / 2, hh * .3, w / 2, hh / 2, w * .66); v.addColorStop(0, 'rgba(255,240,210,0)'); v.addColorStop(1, 'rgba(96,58,24,.62)'); g.globalCompositeOperation = 'source-over'; g.fillStyle = v; g.fillRect(0, 0, w, hh);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = 'rgba(255,246,224,.5)'; for (let i = 0; i < 46; i++) { const a = r() * 1.6 + .3; g.fillRect(r() * w, r() * hh, a, a * (1 + r() * 5)); } g.strokeStyle = 'rgba(255,240,210,.4)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(w * .86, 0); g.lineTo(w, hh * .2); g.stroke(); g.restore();
}

/**
 * 拍一张。look 'old' 弄旧、'new' 原色；people 'old' | 'all' 只记在边上那行字里，人由叫的人先摆好（stage.past / folk.cast）。
 * 当场画一帧再抄下来：画完马上读，不用留着画布的缓冲。返回 4:3 的 canvas，四边是相纸
 */
export function frame(S, { look = 'old', people = look === 'old' ? 'old' : 'all', w = 800 } = {}) {
  const { engine, scene, camera } = S, W = w, H = Math.round(w * .75), m = Math.round(w * .035), c = h('canvas', { width: W, height: H }), g = c.getContext('2d'); engine.render(scene, camera); const src = engine.canvas, iw = W - m * 2, ih = H - m * 3.2, k = Math.max(iw / src.width, ih / src.height), sw = iw / k, sh = ih / k;
  g.fillStyle = look === 'old' ? '#efe0bd' : '#fffaf0'; g.fillRect(0, 0, W, H); g.save(); g.translate(m, m); g.beginPath(); g.rect(0, 0, iw, ih); g.clip(); g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, iw, ih); if (look === 'old') yellow(g, iw, ih); g.restore();
  g.fillStyle = look === 'old' ? '#7a5a34' : '#3a2a24'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${Math.round(m * 1.1)}px "ZCOOL KuaiLe", "Lilita One", sans-serif`; g.fillText(people === 'old' ? L('猫猫老街 全体合影', 'Cat Street, everyone') : L('猫猫老街 又是全体', 'Cat Street, everyone again'), W / 2, H - m * 1.1); return c;
}
