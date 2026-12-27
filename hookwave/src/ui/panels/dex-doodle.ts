// Pip 的蜡笔画：同一条鱼，她画错的那一版。颜色取真鱼的，形状按体型归成几种小孩会画的样子，再多画一样海里没有的东西；底下一句是她的解说。
// 全部由鱼的 id 定死：同一条鱼每次翻到都是同一张画。
import type { RGB, Species } from '../../core/types';
import { clamp } from '../../core/math';
import { hash } from '../../core/rng';
import { t } from '../../i18n';

/** 三维鱼的颜色当蜡笔用要更艳：线性转 sRGB，拉饱和、托亮 */
const wax = (c: RGB, k = 1): string => { const v = c.map((q) => Math.pow(clamp(q * k), 1 / 2.2)), m = (v[0]! + v[1]! + v[2]!) / 3, lift = m < 0.42 ? 0.42 - m : 0; return `rgb(${v.map((q) => Math.round(255 * clamp(m + (q - m) * 1.7 + lift))).join(',')})`; };
const INK = '#232a45', RED = '#e8433c', SUN = '#ffb400', BLUE = '#2f8fe0', GREEN = '#3aa655', PINK = '#ff6fae', BROWN = '#8a5a34';
const ln = (d: string, c = INK, w = 6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const blob = (d: string, c: string, w = 5) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${w}"/>`;
/** 来回涂：一笔不断的之字 */
function scrawl(x0: number, y0: number, x1: number, y1: number, step: number, c: string, w: number, tilt = 26) { let d = '', k = 0; for (let x = x0 - tilt; x < x1 + tilt; x += step) d += `${d ? 'L' : 'M'}${(x + (k % 3)).toFixed(0)} ${k % 2 ? y1 : y0}L${(x + tilt).toFixed(0)} ${k++ % 2 ? y1 : y0}`; return ln(d, c, w); }

type Shape = { d: string; head: [number, number]; top: [number, number]; low: [number, number]; tail: [number, number]; more?: string; box: [number, number, number, number] };
const OVAL: Shape = { d: 'M96 158C104 108 172 92 226 104C270 114 290 138 292 154C288 178 258 206 206 208C142 212 100 194 96 158Z', head: [132, 144], top: [196, 100], low: [200, 208], tail: [290, 154], box: [92, 94, 296, 212] };
const TAIL = 'M288 154L344 108L332 156L346 204Z';
function shape(s: Species): Shape & { tailD?: string } {
  switch (s.look.body) {
    case 'eel': case 'ribbon': case 'dragon': case 'gar': return { d: 'M56 128C84 92 122 100 146 134C168 166 190 172 214 142C238 110 276 104 304 134C322 154 336 160 354 150C352 178 330 192 300 178C276 160 256 158 236 182C206 210 164 208 134 176C116 152 98 146 80 156C62 160 50 146 56 128Z', head: [82, 130], top: [260, 118], low: [186, 204], tail: [350, 160], box: [48, 94, 358, 206] };
    case 'puffer': case 'disc': case 'sunfish': case 'angler': case 'box': return { d: 'M112 150C112 96 156 70 204 72C254 74 288 106 288 154C288 204 250 236 200 236C150 236 112 204 112 150Z', head: [148, 134], top: [200, 72], low: [200, 236], tail: [286, 154], box: [108, 70, 292, 238], tailD: 'M284 152L334 118L324 156L336 192Z' };
    case 'ray': case 'flat': return { d: 'M92 150L198 72L304 146L204 226Z', head: [140, 146], top: [198, 76], low: [204, 226], tail: [302, 148], more: ln('M302 148C330 138 336 170 372 156', INK, 6), box: [90, 72, 306, 228] };
    case 'squid': case 'octo': case 'jelly': case 'nautilus': return { d: 'M122 168C112 102 152 64 202 64C254 64 290 104 280 168C240 180 160 180 122 168Z', head: [168, 118], top: [202, 64], low: [204, 176], tail: [276, 130], more: ln('M136 172C120 200 146 212 128 246M164 176C150 204 178 216 160 252M194 178C186 208 208 216 196 254M226 178C236 206 214 222 232 252M256 172C274 198 246 214 270 246', INK, 7), box: [116, 62, 286, 178] };
    case 'crab': return { d: 'M112 168C116 124 156 106 200 106C248 106 286 126 290 168C284 202 246 218 200 218C152 218 116 202 112 168Z', head: [166, 142], top: [200, 106], low: [200, 218], tail: [286, 170], more: ln('M118 150C84 138 74 112 84 92M84 92L62 104M84 92L100 78M284 150C318 138 330 112 318 92M318 92L342 104M318 92L302 78M132 208L112 236M166 216L156 246M236 216L246 246M270 208L292 236', INK, 7), box: [110, 104, 292, 220] };
    case 'turtle': return { d: 'M104 178C112 116 154 92 206 92C258 92 296 122 300 178C240 190 164 190 104 178Z', head: [78, 172], top: [206, 92], low: [204, 186], tail: [300, 178], more: `<path d="M106 176C84 146 54 152 52 176C52 196 84 200 108 186Z" fill="none" stroke="${INK}" stroke-width="6"/>` + ln('M132 188L124 232H150L154 190M252 190L258 232H284L278 188', INK, 6), box: [102, 90, 302, 190] };
    case 'whale': case 'shark': return { d: 'M64 168C64 108 136 84 210 92C272 98 300 130 306 158C300 186 262 208 196 212C120 214 66 206 64 168Z', head: [112, 150], top: [200, 92], low: [196, 212], tail: [304, 158], box: [62, 88, 308, 214], tailD: 'M300 158C318 128 338 108 366 106C358 130 348 150 346 160C352 180 360 196 364 212C338 206 316 190 300 158Z' };
    case 'horse': return { d: 'M170 76C206 60 244 84 236 122C228 150 250 172 236 204C222 236 178 238 172 210C176 196 196 204 202 192C212 168 184 158 180 132C160 130 134 132 126 118C128 100 152 92 170 76Z', head: [188, 100], top: [206, 70], low: [204, 232], tail: [182, 214], box: [122, 64, 246, 238] };
    default: return { ...OVAL, tailD: TAIL };
  }
}

type Feat = { draw: (s: Shape) => string; say: string[] };
const at = (p: [number, number], x = 0, y = 0) => `translate(${p[0] + x} ${p[1] + y})`, G = (p: string, s: string) => `<g transform="${p}">${s}</g>`;
/** 多画的那一样。say 三句随鱼取一句：她只说事实 */
const FEATS: Feat[] = [
  { draw: (s) => G(at(s.low, -44, -8), ln('M0 0V40H-18M34 0V40H16M68 0V40H50', INK, 7)), say: [t('It has three legs. The other one is behind.'), t("It walks home after. How else would it get there?"), t('These are its running legs. The swimming ones are in the wash.')] },
  { draw: (s) => G(at(s.top, -10, 4), blob('M-34 0H34L24 -10V-52H-24V-10Z', INK, 5) + ln('M-24 -16H24', RED, 8)), say: [t('That is its good hat.'), t('It takes the hat off when Nana Jo goes by.'), t('No hat, no fish. Everybody knows that.')] },
  { draw: (s) => G(at(s.head, -6, 34), ln('M-34 -8Q0 30 44 -6', INK, 5) + blob('M-32 -7Q0 26 42 -5L40 4Q2 40 -28 4Z', '#ffffff', 4) + ln('M-18 2V16M-4 8V22M12 8V22M27 2V14', INK, 3)), say: [t('It brushes twice a day.'), t('I counted the teeth. I ran out of numbers.'), t('Those are grown-up teeth. It got them early.')] },
  { draw: (s) => G(at(s.head, -4, 20), ln('M0 0C-14 -12 -30 -8 -36 6M0 0C14 -12 30 -8 36 6', BROWN, 9)), say: [t('The mustache is real. I asked.'), t('It looks like Old Gus. I told him. He said thank you.'), t('It grew that in one weekend.')] },
  { draw: (s) => G(at(s.low, -40, 6), [0, 78].map((x) => `<circle cx="${x}" cy="14" r="19" fill="${SUN}" stroke="${INK}" stroke-width="6"/><circle cx="${x}" cy="14" r="4" fill="${INK}"/>`).join('')), say: [t('Wheels. For the flat parts.'), t('It goes faster downhill.'), t("It's allowed to drive. It's older than it looks.")] },
  { draw: (s) => G(at(s.top, 34, 12), blob('M0 0C-10 -58 30 -78 62 -70C52 -48 48 -20 34 2Z', '#ffffff', 5) + ln('M14 -40L48 -56M10 -24L42 -34', INK, 4)), say: [t('It only uses the wings when nobody looks.'), t("It can fly, but it doesn't like to brag."), t('The other wing is on the other side. That is how sides work.')] },
  { draw: (s) => G(at(s.head, 2, -8), `<circle cx="-14" cy="0" r="19" fill="${INK}"/><circle cx="28" cy="0" r="19" fill="${INK}"/>` + ln('M4 0H10M46 -4L70 -14', INK, 6)), say: [t('It got the sunglasses from Biscuit. Biscuit wants them back.'), t('It has to wear those. It looked at the sun once.'), t("You can't see its eyes, but it can see yours.")] },
  { draw: (s) => G(at(s.top, -14, 8), blob('M-26 0L-30 -40L-12 -22L0 -50L14 -22L32 -40L26 0Z', SUN, 5)), say: [t("It's the king of that rock. Just the one rock."), t('It won the crown. I was the judge.'), t('Do not bow. It makes it worse.')] },
  { draw: (s) => G(at(s.top, 8, 6), ln('M0 0V-34', INK, 6) + blob('M0 -34C-44 -58 -56 -28 0 -34C44 -10 56 -40 0 -34Z', RED, 5)), say: [t('That is the propeller. It keeps the bugs away too.'), t('One push and it goes all the way to Skysea.'), t('It hums. That part is true, ask Juno.')] },
  { draw: (s) => G(at(s.head, 6, -34), ln('M-36 6L-6 -4M18 -4L48 6', INK, 9)), say: [t('It is mad about something. Not me.'), t("It's not angry. That's just its face."), t('Its eyebrows are why the other fish let it go first.')] },
  { draw: (s) => G(at(s.top, 20, 6), blob('M-16 0V-40H16V0Z', RED, 5) + ln('M0 -50C-18 -60 14 -72 -4 -84C-20 -92 10 -100 4 -112', '#8f98ad', 7)), say: [t('Somebody is cooking in there.'), t('Tuesday is fish. The rest of the week is toast.'), t('The smoke means it is home.')] },
  { draw: (s) => G(at(s.tail, 10, -4), blob('M0 0L-26 -22V22ZM0 0L26 -22V22Z', PINK, 5)), say: [t('I gave it the bow. It asked first.'), t('It was somebody\'s birthday.'), t('The bow is so you can tell which end is the end.')] },
  { draw: (s) => G(at(s.head, 30, -46), ln('M-40 26C-40 -26 34 -26 34 26', INK, 8) + blob('M-52 16H-30V48H-52ZM24 16H46V48H24Z', RED, 5)), say: [t('It is listening to 111.1. Shh.'), t('Same headphones as yours. It had them before you.'), t("It didn't hear me. It never hears me.")] },
  { draw: (s) => G(at(s.head, 44, 30), blob('M-26 -34Q0 -20 26 -34L30 -16Q0 -2 -30 -16Z', GREEN, 5) + blob('M8 -12L26 -14L34 34L14 36Z', GREEN, 5)), say: [t('It gets cold down there. Odile knitted that.'), t('It loses the scarf every winter and finds it every spring.'), t('That is a scarf. Fish do have necks. That is the neck.')] },
  { draw: (s) => G(at(s.top, 4, 6), ln('M-20 0C-28 -30 -46 -34 -52 -52M-40 -30L-58 -28M20 0C28 -30 46 -34 52 -52M40 -30L58 -28', BROWN, 8)), say: [t('It is part moose. On its dad\'s side.'), t('It hangs its keys on them.'), t('You can hold on to those. It lets you.')] },
  { draw: (s) => G(at(s.head, 0, 6), `<circle cx="-22" cy="-30" r="13" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="-22" cy="-30" r="4" fill="${INK}"/><circle cx="40" cy="-32" r="11" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="42" cy="-32" r="4" fill="${INK}"/>`), say: [t('Three eyes. One for each direction.'), t('It winks with the extra one.'), t('It sleeps in turns. Eye one, eye two, eye three.')] },
  { draw: (s) => G(at(s.top, 30, 2), ln('M0 0C6 -30 -8 -52 4 -76', INK, 4) + `<ellipse cx="6" cy="-98" rx="24" ry="29" fill="${RED}" stroke="${INK}" stroke-width="5"/>`), say: [t('The balloon is so it doesn\'t sink on its day off.'), t('It bought the balloon with its own clams.'), t('I tied the balloon. It is a very good knot.')] },
  { draw: (s) => G(at(s.low, -30, -10), blob('M0 0V34H-24Q-26 18 -8 16V0ZM62 0V34H38Q36 18 54 16V0Z', RED, 5)), say: [t('Rain boots. It hates getting wet.'), t('Left boot, left boot. It only had lefts.'), t('One of those is Watts\'s boot. I am not telling him.')] },
];
/** 有名有姓的大家伙，她画得一点没错，只是没人信 */
const TRUE_ONES: Record<string, string> = {
  gulliver: t("They said the mouth's too big. It is exactly that big."), mossback: t('The island has feet. I saw one.'), fogmachine: t('It breathes out clouds. I ran out of gray.'), overdrive: t('There is an oven in its tummy. The door is on the left.'), caldera: t('This mountain breathes. In. Out. You have to wait for it.'),
  heavymetal: t('It wears a ship like a jacket.'), lighthouse: t('A lighthouse with teeth. Halvard gave me a cookie.'), kickdrum: t('When its tummy goes boom, count to three.'), longwave: t('I had to fold the paper six times.'), mirrorball: t('It has the moon in its mouth. It is being careful.'), nebula: t('Stars can swim. One of them wagged its tail.'),
  icebreaker: t('The horn is for doors.'), whiteout: t('The iceberg has eyes. Two. One on each side, like normal.'), feedback: t('It looked like me. So I drew me.'), atlas: t('Its tail is around the corner. It did not fit.'), crescendo: t('I drew the wings first. Everybody laughed.'),
};
let uid = 0;
export interface Doodle { svg: string; say: string }
export function doodle(s: Species): Doodle {
  const n = hash('pip:' + s.id), k = `pd${++uid}`, B = shape(s), l = s.look.col, side = wax(l.side), back = wax(l.back), spot = wax(s.look.pat?.col ?? l.accent ?? l.fin, 1.2), big = TRUE_ONES[s.id], f = FEATS[n % FEATS.length]!, [x0, y0, x1, y1] = B.box, [hx, hy] = B.head;
  const pat = n % 3 === 0 ? Array.from({ length: 7 }, (_, i) => `<circle cx="${x0 + 70 + ((i * 53 + n) % Math.max(60, x1 - x0 - 90))}" cy="${y0 + 26 + ((i * 37 + (n >>> 3)) % Math.max(30, y1 - y0 - 50))}" r="${8 + (i % 3) * 3}" fill="${spot}"/>`).join('') : n % 3 === 1 ? ln(Array.from({ length: 4 }, (_, i) => `M${x0 + 84 + i * 30} ${y0}L${x0 + 72 + i * 30} ${y1}`).join(''), spot, 10) : scrawl(x0, (y0 + y1) / 2 + 10, x1, y1, 15, spot, 9, 14);
  // 天上、水里：太阳总在左上或右上，海是一条蓝波浪
  const sx = n & 4 ? 362 : 38, sun = `<circle cx="${sx}" cy="34" r="29" fill="${SUN}"/>` + ln(Array.from({ length: 7 }, (_, i) => { const a = (n & 4 ? 1.75 : 0.05) + i * 0.26, c = Math.cos(a), q = Math.sin(a); return `M${(sx + c * 40).toFixed(0)} ${(34 + q * 40).toFixed(0)}L${(sx + c * 64).toFixed(0)} ${(34 + q * 64).toFixed(0)}`; }).join(''), SUN, 6);
  const sea = ln('M4 362Q24 342 44 362T84 362T124 362T164 362T204 362T244 362T284 362T324 362T364 362T404 362', BLUE, 8) + ln('M-10 386Q14 368 34 386T74 386T114 386T154 386T194 386T234 386T274 386T314 386T354 386T394 386', BLUE, 6);
  const tail = (B as { tailD?: string }).tailD, eye = `<circle cx="${hx}" cy="${hy - 8}" r="17" fill="#fff" stroke="${INK}" stroke-width="6"/><circle cx="${hx - 3}" cy="${hy - 6}" r="6" fill="${INK}"/>`, mouth = ln(`M${hx - 30} ${hy + 30}Q${hx - 6} ${hy + 50} ${hx + 22} ${hy + 32}`, INK, 6);
  const extra = big ? (s.id === 'gulliver' ? blob(`M${hx - 40} ${hy + 14}L${hx + 60} ${hy}L${hx + 56} ${hy + 56}L${hx - 30} ${hy + 62}Z`, RED, 6) + G(at([hx, hy], -78, 46), blob('M-24 0H24L14 20H-14Z', BROWN, 4) + ln('M0 0V-26L16 -8H0', INK, 4)) : FEATS[s.id.length % 9]!.draw(B)) : f.draw(B);
  const out = `<svg viewBox="0 0 400 400" class="dx-doodle" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><defs><filter id="${k}" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="${n % 50}" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="7" result="g"/><feColorMatrix in="g" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  6 0 0 0 -2.05" result="m"/><feComposite in="d" in2="m" operator="in"/></filter><clipPath id="${k}c"><path d="${B.d}" transform="translate(4 3)"/></clipPath></defs><g filter="url(#${k})">${sun}${sea}<g transform="translate(200 212) rotate(${(n % 9) - 4}) scale(1.24) translate(-200 -158)">${tail ? `<path d="${tail}" fill="${back}" stroke="${INK}" stroke-width="7"/>` : ''}<g clip-path="url(#${k}c)">${scrawl(x0, y0 - 6, x1, y1 + 6, 11, side, 13)}${scrawl(x0, y0 - 6, x1, (y0 + y1) / 2, 17, back, 9, -20)}${pat}</g><path d="${B.d}" fill="none" stroke="${INK}" stroke-width="7"/><path d="${B.d}" fill="none" stroke="${INK}" stroke-width="3" transform="translate(-4 -3)"/>${B.more ?? ''}${eye}${mouth}${extra}</g></g></svg>`;
  return { svg: out, say: big ?? f.say[(n >>> 5) % f.say.length]! };
}
