import * as THREE from 'three';
import { ULT_BEASTS } from '../../../../shared/data/ult-beasts';
import type { SixStyle } from '../../../../shared/data/ult-styles';
import { isCrest } from './shell-crest';
import { ShellBuilder, type P3, type TailMotion } from './shell';

interface Crest { style: SixStyle; color: string; pattern: string; path: string }
const paths: Record<string, string> = {
  mossbun: 'M78 19A31 31 0 1 0 94 64Q53 82 61 42Q62 29 78 19M12 20L44 82',
  pebblehog: 'M7 77L33 38L41 51L55 18L73 50L78 42L94 75M30 77L55 51L74 73',
  dewmoth: 'M44 49L15 22V63ZM56 49L85 22V63ZM50 38V65M18 82L42 58M82 82L58 58',
  verdantstag: 'M50 85V52M12 40L50 61L88 40M31 51V17M69 51V17',
  cindercub: 'M29 79L15 47L36 55L52 13L80 52L69 79H44L50 56',
  glassscarab: 'M11 47L32 19H68L89 47L50 83ZM15 47H85M32 19L50 80L68 19',
  magmadon: 'M10 80L37 36H63L90 80ZM38 13L50 24L65 10',
  frostowl: 'M8 47Q50 4 92 47Q50 96 8 47ZM49 26L61 47L49 69L38 47Z',
  icicrab: 'M37 18L14 36L32 75H68L86 36L63 18M35 40L50 57L65 40',
  auroray: 'M9 44Q35 14 50 34T91 25M9 70Q30 44 50 63T91 51',
  yetimp: 'M50 10V90M15 30L85 70M15 70L85 30M50 28L69 39V61L50 72L31 61V39Z',
  bubblefin: 'M50 9V24A26 26 0 1 0 76 50H91M18 77L31 65M55 44L70 21',
  coralturtle: 'M50 84V17M16 26V48L50 68L84 48V26M50 43L70 25',
  inkoct: 'M61 86C-14 87 6 0 62 19C111 35 73 88 44 63C21 44 56 31 59 48',
  pearlclam: 'M50 84Q43 60 14 54Q4 38 22 33Q21 13 39 18Q50 2 61 18Q79 13 78 33Q96 38 86 54Q57 60 50 84M22 33Q44 47 50 84Q56 47 78 33M39 18L50 84L61 18',
  cloudsheep: 'M50 85V51Q50 13 18 26V51H33M50 51Q50 13 82 26V51H67',
  windkoi: 'M12 27Q50 70 88 27M12 56Q50 99 88 56M50 13V45',
  starbeetle: 'M50 10L60 40L90 50L60 60L50 90L40 60L10 50L40 40Z',
  pinwheel: 'M50 88L14 27L50 13L86 27ZM50 13V88M23 42H77',
  bonewolf: 'M76 24A34 34 0 1 0 76 76Q18 50 76 24Z',
  lanternfungus: 'M50 88V44M14 57Q50 -18 86 57ZM29 71L50 57L71 71',
  mirrorwraith: 'M50 9L88 50L50 91L12 50ZM60 20L39 50H61L40 80',
  ninefox: 'M50 12Q40 42 15 39L24 67L50 85L76 67L85 39Q60 42 50 12ZM50 53V80',
  gearmouse: 'M50 12L78 21L85 57L55 83L20 73L14 37ZM32 55L50 32L68 50L50 67Z',
  dronebee: 'M14 31L50 11L86 31V69L50 89L14 69ZM15 31L50 50L85 31M50 50V89',
  furnagolem: 'M18 16L44 39L31 53L55 84L72 56L59 42L83 17',
  clockowl: 'M16 32Q50 3 84 32M50 19L39 56L50 68L33 81L22 65L39 56',
  mechtitan: 'M13 29H43V15H59V45H86V72H59V86H43V55H13Z',
  chaosmochi: 'M50 13A37 37 0 1 1 49 13M50 13C4 24 96 76 50 87M62 32H69M31 68H38',
  phoenixling: 'M50 86L14 51L50 65L86 51ZM20 21L50 42L80 21M50 13V68',
  jadeserpent: 'M12 36L32 18L68 54L88 36M12 66L32 48L68 84L88 66',
  mimicchest: 'M16 41H84V80H16ZM32 41V26Q50 5 68 26V41M50 53V71',
  dreamtapir: 'M48 45L19 17L14 57L39 51L25 79L50 67L75 79L61 51L86 57L81 17L52 45',
  voidmantis: 'M15 77Q32 23 85 18L65 49L58 36Q34 48 15 77ZM47 82L81 50',
  magmole: 'M12 36L50 12L88 36L50 87ZM19 49L73 26M34 65L78 48',
  snowpaw: 'M20 38L25 17M46 30V9M70 36L78 15M18 74Q50 9 82 74L50 67Z',
  leviakun: 'M50 88V55Q14 53 10 18Q40 20 50 38Q63 20 90 18Q86 53 50 55',
  thunderlark: 'M13 80L36 28L86 12L73 45L46 55L63 55L37 79ZM24 67L67 29',
  soulcat: 'M49 7V21M18 24H82L69 76H31ZM50 33L62 54L50 68L38 54ZM50 76V94',
  taotiecub: 'M12 22H88M18 22Q20 65 43 85L38 22M82 22Q80 65 57 85L62 22',
  galehawk: 'M11 51Q47 5 89 51Q47 98 11 51ZM50 30L62 51L50 72L38 51ZM26 33L12 19M74 33L88 19',
  sandviper: 'M12 27L50 12L88 27L74 57L61 83L59 45H41L39 83L26 57Z',
  frostwyrm: 'M8 54L50 31L92 54L50 77ZM50 15L62 52L50 68L38 52Z',
  voltel: 'M9 43Q27 8 56 31L38 51H62L44 71Q73 94 91 57',
  skyqilin: 'M13 17L16 51L47 77L38 48L27 42L27 30M87 17L84 51L53 77L62 48L73 42L73 30',
  magnetoad: 'M16 18V51A34 34 0 1 0 84 51V18H64V51A14 14 0 1 1 36 51V18ZM16 35H36M64 35H84',
  baize: 'M16 33V15H34M66 15H84V33M16 67V85H34M66 85H84V67M8 50L50 29L92 50L50 71ZM50 32V68',
  ashvulture: 'M25 86L59 22M13 18Q82 0 85 65Q57 30 13 18Z',
  gravebat: 'M8 27L41 42L50 29L59 42L92 27L78 74L57 62L50 79L43 62L22 74Z',
  primordragon: 'M45 29A22 22 0 1 0 45 71A22 22 0 1 0 45 29M61 15Q87 50 61 85Q115 50 61 15',
  swordspirit: 'M50 11L61 44L50 89L39 44ZM13 34L18 55L39 61M87 34L82 55L61 61',
};
const keys = Object.keys(paths);
export const crests: Record<string, Crest> = {};
for (const [id, b] of Object.entries(ULT_BEASTS)) {
  const { style, color, pattern } = b;
  if (style !== 'nine' && style !== 'mark' && style !== 'recall') crests[id] = { style, color, pattern, path: paths[id] };
}
export const crestTile = (id: string) => keys.indexOf(id);
let atlas: THREE.Texture | undefined;
export function paintCrests() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#008000'; g.fillRect(0, 0, 1024, 1024);
  keys.forEach((key, i) => {
    g.save(); g.translate(i % 8 * 128 + 14, (i >> 3) * 128 + 14);
    if (key === 'mossbun') { g.translate(24.5, 14); g.scale(.51, .51); }
    else if (crests[key]?.style === 'bloom') { g.translate(20, 20); g.scale(.6, .6); }
    g.lineJoin = 'round'; g.lineCap = 'round';
    const p = new Path2D(paths[key]);
    g.strokeStyle = '#00caff'; g.lineWidth = key === 'pearlclam' ? 7 : key === 'mossbun' ? 11 : 13; g.stroke(p);
    g.strokeStyle = '#ffff60'; g.lineWidth = key === 'dewmoth' || key === 'pearlclam' ? 4 : key === 'mossbun' ? 5 : 7; g.stroke(p); g.restore();
  });
  atlas = new THREE.CanvasTexture(c); atlas.flipY = false; return atlas;
}

const { sin, cos, PI } = Math;
const motion = (style: SixStyle): TailMotion => {
  let t = 0, spread = 1;
  return (dt, m, out, on, seg) => {
    t += dt;
    spread += ((seg === 9 ? 1 : seg >= 6 ? .86 : .78) - spread) * Math.min(1, dt * 10);
    out.forEach((v, i) => {
      const lotus = style === 'bloom', side = i === 0 ? 0 : i % 2 ? 1 : -1;
      v.set(-Math.min(.18, m.vz * .013), .028 * sin(t * 1.6), .012 * sin(t * 2) + (lotus ? side * (1 - spread) * (i > 4 ? 1.35 : .75) : 0),
        (.54 + .46 * Math.min(1, on * 1.5)) * (lotus ? spread : 1) * (1 + .01 * sin(2 * t - .21 * i)));
    });
  };
};
type Row = [y: number, half: number, v: number, gold?: number, offset?: number];
export function buildSix(sp: string) {
  const b = new ShellBuilder(), { style, color } = crests[sp], tile = keys.indexOf(sp);
  const wheel = style === 'field' || style === 'beat', root: P3 = [0, style === 'beat' ? 1.83 : wheel ? 1.65 : 1.51, -.32];
  // 越肩时钟口、外瓣最接近准星。绕原挂点收小整件，九片的枢轴和开度仍共用。
  const scale = sp === 'pebblehog' ? .91 : sp === 'mossbun' ? .715 : 1;
  const height = sp === 'pebblehog' ? .79 : sp === 'dewmoth' ? .85 : scale;
  // 钟口降到肩线，瓦片贴背，起势仍绕原枢轴展开。
  const bell = sp === 'pebblehog';
  for (let i = 0; i < (style === 'beat' ? 10 : 9); i++) {
    const j = (i + 1) >> 1, side = i % 2 ? j : -j;
    b.piece(style + i, { bone: 'hips', set: 'grand', tail: i === 9 ? 12 : i + 1, root, clean: true, at: i * .09 }, () => {
      const uv: [number, number][] = [];
      let x = 0, y = 0, z = 0, a = 0;
      const pt = (dx: number, dy: number, dz = 0): P3 => [
        scale * (x + dx * cos(a) + dy * sin(a)), root[1] + height * (y + dy * cos(a) - dx * sin(a)), root[2] + scale * (z + dz),
      ];
      const v = (dx: number, dy: number, g = 0, u = 0, t = -1, dz = 0, reach = dy * .72 + .25) => {
        const id = b.v(pt(dx, dy, dz), Math.max(.02, Math.min(1, reach)), g);
        uv[id] = t < 0 ? [.99, .99] : [(tile % 8 + .5 + u * .46) / 8, ((tile >> 3) + .5 + (.5 - t) * .94) / 8];
        return id;
      };
      // 三列共脊，左右独立折面，行间不断开铭纹。
      const sheet = (rows: Row[], bend = 0, slope = 0) => {
        let last: number[] = [];
        rows.forEach(([h, w, t, g, off = 0], r) => {
          const row = [-1, 0, 1].map(s => v(off + s * w, h + (s ? s * slope : bend), g, s, t, s ? 0 : -.026));
          if (r) for (const k of [0, 1]) b.f([last[k], row[k], row[k + 1], last[k + 1]], .22, 0,
            [k ? 0 : 1, r === rows.length - 1 ? 1 : 0, k ? 1 : 0, r === 1 ? 1 : 0]);
          last = row;
        });
      };
      const arc = (r: number, w: number, half: number, n: number, g: number, sy = 1) => {
        let prev: number[] = [];
        for (let k = 0; k <= n; k++) {
          const t = half * (2 * k / n - 1);
          const row = [r, r + w].map(f => v(sin(t) * f, cos(t) * f * sy, g));
          if (k) b.f([prev[0], prev[1], row[1], row[0]], .32);
          prev = row;
        }
      };
      switch (style) {
        case 'brace': {
          const r = i / 3 | 0, s = [0, 1, -1][i % 3];
          x = s * (.318 + r * .091); y = (bell ? .405 : .887) - r * .323 - .064 * Math.abs(s); z = (s ? .055 : -.07) + (bell ? .084 : 0);
          a = -s * (.33 + r * .07);
          const w = .15 + r * .041;
          sheet([[0, w, 0, r === 2 ? 1.1 : 0], [.035, w * .94, .05], [.219, w * .77, .9], [.276, w * (r ? .75 : .52), 1, .32]], .014, -.022 * s);
          if (!r && !s) { y += .28; arc(.106, .032, PI / 2, 12, 1.3); }
          break;
        }
        case 'bloom': {
          // 后五瓣立起，前四瓣从花心两侧向外翻。弧面错开深度，正背视角也能分出两层。
          const front = i > 4, sign = Math.sign(side);
          x = sign * [0, .06, .155, .02, .115][j]; y = front ? .015 : .09;
          z = front ? -.22 - (4 - j) * .072 : .055 * j;
          a = sign * [0, .5, 1.04, .44, 1.34][j];
          const length = [1.22, 1.14, .99, .856, .91][j], width = [.316, .3, .274, .283, .225][j];
          let prev: number[] = [];
          for (let k = 0; k <= 16; k++) {
            const t = k / 16, belly = sin(PI * t), w = width * (.012 + Math.pow(belly, .69) * (.76 + .45 * t));
            const row = [-1, -.55, 0, .55, 1].map(q => {
              const dx = q * w + sign * .08 * t * t, h = length * t + .05 * belly * q * q;
              const dz = (.125 * q * q - .08) * belly - .08 * t ** 4;
              return v(dx, h, Math.max(0, 5 * t - 4.1), q, Math.min(1, Math.max(0, (t - .365) * 1.68)), dz, .16 + t * .84);
            });
            if (k) for (let l = 0; l < 4; l++) b.f([prev[l], row[l], row[l + 1], prev[l + 1]], .22, 0,
              [l === 0 ? 1 : 0, k === 16 ? 1 : 0, l === 3 ? 1 : 0, k === 1 ? 1 : 0]);
            prev = row;
          }
          break;
        }
        case 'pack': {
          const s = [0, 1, -1][i / 3 | 0], k = i % 3;
          a = s * .2; x = s * .484; y = .095 - Math.abs(s) * .15; z = Math.abs(s) * .09;
          const h = .796 - k * .294;
          sheet([[h, .194, 0], [h + .227, .19, 1], [h + .26, .203, 1, 1.25]], .014, -.052);
          if (!k) {
            sheet([[1.066, .247, -1, 1], [1.102, .235, -1, 1.3]], .014, -.052);
            sheet([[1.1, .009, -1, 1], [1.19, .053, -1, 1], [1.314, .002, -1, 1.5]]);
          }
          if (k === 2) for (const d of [-1, 1])
            sheet([[h - .38, .002, -1, 1, d * .22], [h - .19, .046, -1, .25, d * .112], [h - .04, .055, -1, 0, d * .119]]);
          break;
        }
        case 'field':
          a = side * .65; z = .024 * (i % 2);
          sheet([[.454, .095, 0, 1], [.5, .108, .03], [.83, .201, .97], [.881, .186, 1, 1.3]], .023);
          arc(.392, .016, .28, 6, 1.2);
          break;
        case 'beat':
          if (i === 9) {
            z = .09;
            const c = v(0, .16, 0, 0, .5);
            let last = 0;
            for (let k = 0; k <= 48; k++) {
              const dx = sin(PI * k / 24), dy = cos(PI * k / 24);
              const id = v(.36 * dx, .16 + .36 * dy, 0, dx, .5 + .5 * dy);
              const outer = v(.752 * dx, .752 * dy, 0, dx, .5 + .5 * dy);
              if (k) {
                b.f([c, last, id], .16, 0, [0, 0, 0]);
                b.f([last, id, outer, last + 1], .16, 0, [0, 0, 1, 0]);
              }
              last = id;
            }
            z = .045; arc(.761, .02, PI, 48, 0); arc(.455, .009, PI, 40, .6);
          } else {
            a = side * .65;
            arc(.698, .03, .25, 6, .48);
            x = sin(a) * .635; y = cos(a) * .635; z = -.064;
            arc(.075, .018, PI, 14, 1.4);
            const c = v(0, 0, 1.62, 0, -1, -.05);
            for (let k = 0; k < 14; k++) {
              const nail = (t: number) => v(.075 * sin(PI * t / 7), .075 * cos(PI * t / 7), .95);
              b.f([c, nail(k), nail(k + 1)], .42, 0, [0, 1, 0]);
            }
          }
          break;
        case 'shadow': {
          a = side * .32; z = .034 * j;
          const h = 1.37 - .068 * j;
          sheet([[.242, .003, 0], [h * .68, .091, 0], [h * .8, .109, 0], [h * .938, .093, 1], [h, .002, 1, .64, .076]], .015, -.035);
        }
      }
      b.mapUV((_, __, k) => uv[k]);
    }).one();
  }
  const geo = b.build(undefined, { full: '', half: '', paint: paintCrests });
  Object.assign(geo.userData, { motion: () => motion(style), stiff: 1, film: .55, time: [.68, .32], color, style });
  if (isCrest(sp)) geo.userData.crest = sp;
  return geo;
}
