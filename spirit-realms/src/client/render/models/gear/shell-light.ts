import { ShellBuilder, type P3 } from './shell';

/** 薄披风和袖口从背后只露一截截短线。改用离衣服一指的折板，火羽上扬、电纹错层、蝠翼下垂。 */
export function lightArmor(sp: 'phoenixling' | 'voltel' | 'gravebat', loose: boolean) {
  const b = new ShellBuilder(), w = loose ? 1.08 : 1, fire = sp === 'phoenixling', volt = sp === 'voltel', lift = fire ? .085 : volt ? .02 : -.065;
  for (const s of [-1, 1]) b.piece(s < 0 ? 'back' : 'breast', { bone: 'chest', out: [0, 0, s * .18], clean: true }, () => {
    const row = (y: number, x: number, h: number): P3[] => [-1, 0, 1].map(i => [s * i * x * w, y + (i ? h : 0), s * w * ((s > 0 ? .185 : .166) - (i ? .047 : 0))]);
    const q = b.sheet([row(1.08, .106, .074), row(1.212, .13, .048), row(1.318, .115, .052)], { solid: () => .55 });
    b.crease(q[1], .8);
    for (const i of [-1, 1]) {
      const x = i * (volt ? .038 : .055);
      b.glyph([[[.006 * i, 1.25], [x, 1.291], [.096 * i, 1.29 + lift * .55], [x, 1.27], [.006 * i, 1.23]]], { back: s < 0, gold: 1 });
    }
  }).one();
  for (let i = 0; i < (fire ? 3 : 2); i++) b.piece('pad' + i, { bone: 'padL', out: [.12, .06, 0], clean: true, at: .12 * i }, () => {
    const y = 1.38 - i * .065, x = (.31 - i * .022) * w;
    b.sheet([[[x, y + lift - .04, -.056], [x - .055, y - .105, -.102], [.131, y - .08, -.124]], [[x - .078, y - .02, -.05], [.112, y, -.055]]]);
  }).both();
  b.piece('skirt', { bone: 'hips', out: [.14, -.03, -.06], at: .25, thin: .8, clean: true }, () => {
    b.sheet([[[.256, .685 + lift, -.138], [.111, .781, -.166]], [[.148, 1.024, -.086], [.034, 1.032, -.155]]]);
  }).both();
  for (const arm of [false, true]) b.piece(arm ? 'bracer' : 'greave', { bone: arm ? 'foreL' : 'shinL', out: [.08, 0, .09], at: arm ? .38 : .08, thin: .9, clean: true }, () => {
    const ring = (y: number, r: number, h: number): P3[] => Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI * i / 4;
      return [(arm ? .156 : .082) + r * w * Math.sin(a), y + h * Math.cos(a) - (i === 4 ? .028 : 0), r * w * Math.cos(a) * 1.1];
    });
    const [lo, hi] = b.loft(arm ? [ring(.844, .063, .012), ring(1.04, .08, .034)] : [ring(.158, .056, -.016), ring(.427, .079, .06)], { stagger: false });
    for (const i of [1, 3, 5, 7]) b.crease([lo[i], hi[i]], .96);
  }).both();
  return b.build();
}
