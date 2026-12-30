/** 一人一张小图集。红是光膜，绿是亮棱，蓝是金纹，元素色和冷却都留到绘制时再给。 */
import * as THREE from 'three';
import { getSpecies } from '../../../../shared/data';
import type { GearModel } from '../gear';

export type Charm = 'armor' | 'wing' | 'relic' | 'core';
export const charms: Charm[] = ['armor', 'wing', 'relic', 'core'];
/** 图集三列两行：前四格是四件法器，最后一格是纯色块(左亮棱、右金纹) */
const COLS = 3, ROWS = 2, CELL = 192;
export const inkUv = (i: number, x: number, y: number): [number, number] => [(i % COLS + .5 + .5 * x) / COLS, ((i / COLS | 0) + .5 - .5 * y) / ROWS];
export const EDGE_UV = inkUv(5, -.5, 0), GOLD_UV = inkUv(5, .5, 0);
export const foldOf = (g: GearModel) => g.wing?.wheel ? 'wheel' : g.wing?.style === 'board' ? 'board' : g.shell || g.wing?.style === 'feet' ? 'boots' : 'wings';

const edge = '#0f0', gold = '#00f', film = '#950000';
type Pen = CanvasRenderingContext2D;
type Drawn = Pick<GearModel, 'sp' | 'kind'> & Partial<Omit<GearModel, 'slot'>> & { slot: GearModel['slot'] | 'core' };
function engrave(c: Pen, g: Drawn) {
  const d = getSpecies(g.sp)!, n = d.no, fox = g.sp === 'leafox';
  const line = (p: number[], w = 4, ink = edge, fill = '') => {
    c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
    if (w) { c.strokeStyle = ink; c.lineWidth = w; c.stroke(); }
  };
  const pair = (f: (s: number) => void) => { for (const s of [-1, 1]) { c.save(); c.scale(s, 1); f(s); c.restore(); } };
  const gem = (x: number, y: number, r: number) => line([x, y - r, x + r * .68, y, x, y + r, x - r * .68, y], 1, gold, gold);
  // 同一只的甲和遁用同一方印。主纹随元素，折角、回钩、点金按图鉴号分开。
  const mark = (x: number, y: number, scale = 1) => {
    c.save(); c.translate(x, y); c.scale(scale, scale);
    const patterns = {
      fire: [6, 30, 6, -5, 24, -27, 22, -4, 43, -12, 34, 16, 19, 22, 22, 9],
      water: [5, 25, 5, -4, 23, -22, 42, -9, 38, 13, 19, 13, 19, -3, 28, -3],
      ice: [6, -28, 6, 27, 38, -3, 38, -24, 22, -8, 22, 1],
      thunder: [7, 30, 24, 4, 9, 4, 18, -23, 42, -23, 28, -5, 43, -5, 22, 23],
      wind: [6, 26, 6, -8, 43, -23, 38, -7, 20, 0, 20, 11, 34, 6],
      rock: [7, 26, 7, -19, 39, -19, 39, 16, 21, 16, 21, -5, 29, -5],
      shadow: [7, -21, 36, -12, 21, 5, 35, 5, 7, 29, 7, 0, 14, -4],
      light: [6, 30, 6, 5, 32, -22, 42, -1, 25, 16, 20, 6],
      wood: [7, 29, 7, -10, 43, -22, 38, 9, 19, 15, 19, -1, 29, -5, 28, 4],
    };
    pair(() => {
      c.transform(1, fox ? 0 : ((n % 5) - 2) * .09, 0, 1, 0, 0);
      line(patterns[d.element], 6, gold); if (!fox && n % 2) line([13, 32, 42, 20], 3, gold);
    });
    gem(0, -22, fox ? 7 : 5 + n % 6); c.restore();
  };
  c.lineJoin = 'bevel'; c.lineCap = 'square';
  if (g.slot === 'core') {
    // 坐骑令：一枚圆令，当中一只马镫，镫里是这只灵兽的印
    const ring = (r: number, w: number, ink: string, fill = '') => { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = ink; c.lineWidth = w; c.stroke(); };
    ring(74, 5, edge, film); ring(62, 2.5, gold);
    for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4); gem(0, -68, 5); c.restore(); }
    c.beginPath(); c.moveTo(-37, 34); c.bezierCurveTo(-46, -8, -28, -44, 0, -46); c.bezierCurveTo(28, -44, 46, -8, 37, 34); c.strokeStyle = edge; c.lineWidth = 7; c.stroke();
    line([-46, 34, 46, 34, 40, 47, -40, 47], 3, edge, '#c00000'); line([-34, 41, 34, 41], 3, gold); gem(0, -50, 9); mark(0, 4, .58);
    return;
  }
  if (g.sp === 'pebblehog') {
    const mountain = () => {
      line([-45,17,-18,-13,-9,-2,6,-26,45,17],7,gold);
      line([-11,21,6,4,24,21],4,gold);
    };
    if (g.slot === 'armor') {
      line([-46,-51,46,-51,65,12,41,54,0,72,-41,54,-65,12],5,edge,film);
      pair(() => {
        line([29,-46,46,-67,70,-57,86,-28,76,-18,44,-24],4,edge,film);
        line([51,-14,79,-8,84,9,58,7],4,edge,film);
      });
      mountain();
    } else if (g.slot === 'wing') pair(s => {
      c.translate(42,20*s); c.scale(.77,.86);
      line([-48,-25,-27,-43,27,-43,48,-25,48,25,29,43,-29,43,-48,25],5,edge,film);
      line([-48,7,-29,25,29,25,48,7],5,gold);
      c.translate(0,-11); c.scale(.69,.69); mountain();
    });
    else {
      line([-60,-32,60,-32,71,51,-71,51],5,edge,film);
      line([-74,48,74,48,74,69,-74,69],5,gold,film);
      line([-29,-33,-34,-52,-13,-76,13,-76,34,-52,29,-33],5,edge,film);
      c.translate(0,10); mountain();
    }
    return;
  }
  if (g.sp === 'mossbun') {
    const petal = (a: number, h: number) => {
      c.save(); c.rotate(a); c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(-36,-h*.24,-29,-h*.81,0,-h);
      c.bezierCurveTo(29,-h*.81,36,-h*.24,0,0);
      c.fillStyle = film; c.fill(); c.strokeStyle = edge; c.lineWidth = 4; c.stroke(); c.restore();
    };
    const moon = () => {
      line([-7,-28,6,-20,10,-6,3,7,-14,12,-29,7,-20,21,-5,27,12,24,22,13,25,-3,17,-20,-7,-28],3,gold,gold);
      line([1,37,35,-22],6,gold); gem(35,-22,6);
    };
    if (g.slot === 'armor') {
      for (const i of [-2,-1,0,1,2]) petal(i*.67,82);
      c.translate(0,17); c.beginPath(); c.arc(0,0,51,0,Math.PI*2);
      c.fillStyle = film; c.fill(); c.strokeStyle = edge; c.lineWidth = 5; c.stroke(); moon();
    } else if (g.slot === 'wing') {
      c.translate(0,32);
      for (const i of [0,-1,1,-2,2]) petal(i*.55,104-Math.abs(i)*7);
      line([-58,36,0,57,58,36],5,gold); gem(0,26,12);
    } else {
      line([4,-13,38,-81,59,-70,28,-13],5,gold,film);
      line([-74,-17,74,-17,60,36,29,66,-29,66,-60,36],5,edge,film);
      line([-78,-24,78,-24],5,gold); c.translate(0,19); c.scale(.88,.88); moon();
    }
    return;
  }
  if (g.sp === 'dewmoth') {
    const banners = () => pair(() => {
      line([-14,32,18,-36],5,gold);
      line([14,-29,43,-11,30,-5,36,11,6,-9],5,gold);
    });
    if (g.slot === 'armor') {
      line([0,-48,52,-77,71,-18,53,39,0,77,-53,39,-71,-18,-52,-77],5,edge,film);
      pair(() => line([51,-52,86,-61,67,-30,51,-26],4,gold,film));
      banners();
    } else if (g.slot === 'wing') pair(() => {
      line([12,-32,39,-19,87,38,56,28,64,56,20,26],5,edge,film);
      line([14,-71,35,-41,14,-12,0,-41,14,-71],4,gold,film);
      line([24,-13,56,28],3,gold);
    });
    else {
      line([-11,-74,11,-74,14,-59,37,-43,39,-21,22,-6,51,21,54,46,32,73,-32,73,-54,46,-51,21,-22,-6,-39,-21,-37,-43,-14,-59],5,edge,film);
      line([-23,-73,23,-73],6,gold);
      pair(() => line([0,-8,48,-16,81,7,62,2,68,19,31,-3],4,gold,film));
      c.translate(0,35); c.scale(.8,.8); banners();
    }
    return;
  }
  if (g.sp === 'verdantstag') {
    const parapet = () => line([-72,-19,-72,-51,-42,-51,-42,-32,-14,-32,-14,-55,14,-55,14,-32,42,-32,42,-51,72,-51,72,-19],5,edge,film);
    if (g.slot === 'armor') {
      line([-58,-21,58,-21,58,53,0,78,-58,53],5,edge,film);
      parapet();
      line([0,53,-28,34,-25,12,-15,19,0,-12,12,21,26,10,31,31,11,51,12,33,-3,20],4,gold,gold);
    } else if (g.slot === 'wing') {
      pair(() => line([43,26,21,-5,27,-32,37,-19,47,-74,72,-25,62,-4,78,-14,72,17],5,gold,film));
      c.translate(0,64); parapet(); line([-72,-17,-72,7,72,7,72,-17],5,edge,film);
    } else {
      line([-49,0,-49,-71,49,-71,49,6,37,61,-35,61],5,edge,film);
      line([-56,-52,56,-52],7,gold);
      for (const r of [51,36,19]) {
        c.beginPath(); c.arc(0,24,r,0,Math.PI*2); c.fillStyle = film; c.fill(); c.strokeStyle = r === 51 ? edge : gold; c.lineWidth = 5; c.stroke();
      }
    }
    return;
  }
  if (g.sp === 'pearlclam') {
    const fan = () => {
      line([0,55,-72,2,-68,-28,-47,-39,-31,-59,-13,-59,0,-72,13,-59,31,-59,47,-39,68,-28,72,2],5,edge,film);
      pair(() => line([47,-37,0,50,15,-57],5,gold));
    };
    if (g.slot === 'armor') { fan(); gem(0,51,18); }
    else if (g.slot === 'wing') pair(s => {
      c.translate(42,22*s);
      line([-38,-30,38,-30,38,28,-38,28],5,edge,film);
      c.beginPath(); c.ellipse(0,-30,38,16,0,0,Math.PI*2); c.stroke();
      for (const x of [-23,0,23]) gem(x,6,7);
    });
    else {
      line([-8,16,8,16,10,81,-10,81],5,gold,film);
      c.beginPath(); c.arc(0,-21,59,0,Math.PI*2); c.fillStyle = film; c.fill(); c.strokeStyle = edge; c.lineWidth = 6; c.stroke();
      c.translate(0,-14); c.scale(.62,.62); fan();
    }
    return;
  }
  if (g.sp === 'inkoct') {
    if (g.slot === 'armor') {
      line([-80,26,-69,-33,-17,-74,17,-42,70,-50,46,-24,84,-8,43,12,10,74,-36,54],5,edge,film);
      c.beginPath(); c.moveTo(-56,26); c.bezierCurveTo(-49,-54,47,-32,25,12); c.bezierCurveTo(9,45,-36,18,-12,-1);
      c.strokeStyle = gold; c.lineWidth = 8; c.stroke();
    } else if (g.slot === 'wing') pair(s => {
      c.translate(0,17*s);
      line([9,51,42,23,52,-13,29,-63,72,-26,81,3,67,30,44,47],5,edge,film);
      line([26,42,60,17,68,-10],4,gold);
    });
    else {
      line([5,11,50,-75,70,-65,28,22],5,edge,film);
      line([6,2,35,19,18,50,-53,76,-24,41,-11,13],5,gold,film);
      line([7,-8,42,11],6,gold);
    }
    return;
  }
  if (g.sp === 'skyqilin') {
    const wheel = (r: number) => {
      for (const k of [1, .8]) {
        c.beginPath(); c.arc(0, 0, k*r, 0, Math.PI*2); c.lineWidth = k === 1 ? 4 : 3; c.strokeStyle = k === 1 ? edge : gold; c.stroke();
      }
      c.scale(r/50, r/50); line([12,-29,-17,3,16,-3,-10,28], 8, gold);
    };
    if (g.slot === 'armor') {
      pair(() => {
        line([0,-54,67,-67,82,-31,56,36,0,78],4,edge,film);
        line([53,-4,72,-41,43,-41,46,-23,57,-23],4,gold);
        line([23,51,60,29,47,55,0,78],3);
      });
      wheel(43);
    } else if (g.slot === 'wing') pair(s => { c.translate(43, s*21); wheel(41); });
    else {
      line([-55,-34,55,-34,65,51,-65,51],5,edge,film);
      line([-68,52,68,52,70,69,-70,69],4,gold,film);
      line([-26,-34,-36,-56,0,-79,36,-56,26,-34],4,edge,film);
      gem(0,-54,12); c.translate(0,7); wheel(36);
    }
    return;
  }
  if (g.sp === 'swordspirit') {
    if (g.slot === 'armor') {
      pair(() => {
        line([0,-57,54,-41,41,24,0,76],4,edge,film);
        for (let j=0; j<3; j++) line([34,-31+j*17,86,-69+j*31,52,-17+j*16],3,edge,film);
        line([8,-26,29,-33,23,6,7,34],3,gold);
      });
      line([0,-57,0,76],4); gem(0,-42,17);
    } else if (g.slot === 'wing') {
      c.rotate(-.48);
      line([-46,-15,49,-13,92,0,49,13,-46,15],4,edge,film);
      line([-89,-6,-46,-6,-46,6,-89,6],3,edge,film);
      line([-58,-34,-25,0,-58,34,-47,0],4,gold,film);
      line([-24,0,80,0],3); gem(34,0,10);
    } else {
      c.rotate(-.25);
      for (let j=-3;j<=3;j++) line([j*9,-18,j*16,-85+Math.abs(j)*10],4);
      line([-38,-29,38,-29,31,76,-31,76],4,edge,film);
      for (const y of [-19,61]) line([-36,y,36,y],6,gold);
      line([0,-15,0,60],3); gem(0,22,17);
    }
    return;
  }
  if (g.slot === 'armor') {
    const cut = fox ? 0 : (n % 4) * 5, top = fox ? 0 : Math.floor(n / 4) % 4 * 5;
    const hard = ['plate', 'shell', 'exo'].includes(g.kind), high = g.kind === 'robe' || g.kind === 'crystal';
    pair(() => {
      if (hard) {
        const t = g.kind === 'exo' ? 12 : 0;
        line([0, -72, 57, -60, 77, -35, 69, 25, 32, 61, 0, 73], 4, edge, film);
        line([0, -55, 42, -49, 58, -31, 54, 18, 30, 46, 0, 57], 2.5);
        line([67, -20, 85, -7, 76, 35, 36 + t, 58, 65, 16], 3, edge, '#c00000');
        line([14, -68, 44, -75 + t, 66, -60], 3, gold);
      } else if (high) {
        line([0, -86, 69, -41, 56, 29, 0, 85], 4, edge, film);
        line([0, -59, 58, -35, 43, 30, 0, 58], 2.5);
        line([62, -31, 82, -56, 68, 22, 36, 53], 3, edge, '#d00000');
        line([0, -72, 38, -51], 3, gold);
      } else {
        line([0, -51, 48 - cut, -74 + top, 73, -60, 66, 4, 48, 42, 0, 80], 4, edge, film);
        line([1, -40, 48 - cut, -62 + top, 62, -53, 55, 1, 44, 24, 1, 51], 2.5);
        line([0, 61, 44, 30, 32, 50, 0, 74], 1.5, edge, '#e00000');
        line([57, -8, 83, -34 + cut, 66, 20, 42, 43], 3, edge, '#c00000');
        line([0, -50, 48 - cut, -74 + top, 72, -61], 4);
      }
      if (!fox) for (let i = 0; i < 1 + n % 3; i++) gem(52 - i * 6, 22 + i * 6, 3);
    });
    mark(0, -5, high ? .91 : 1.02); gem(0, 52, 6);
  } else if (g.slot === 'wing') {
    const kind = foldOf(g as GearModel);
    if (kind === 'board') {
      c.rotate(-.36); c.scale(1, .72);
      line([-82, -14, -62, -30, 64, -30, 88, -14, 62, 34, -63, 34, -82, 16], 5, edge, film);
      line([-82, -14, -58, 21, 56, 21, 87, -14], 3); mark(0, -5, .62);
      pair(() => { line([39, -19, 60, -19, 72, -11, 55, 8, 36, 8], 3); gem(49, -6, 6); });
    } else if (kind === 'wheel') {
      pair(s => {
        c.translate(44, s * 18); c.scale(.91, 1.14);
        for (const r of [40, 32, 18]) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.lineWidth = r === 32 ? 2 : 4; c.strokeStyle = r === 18 ? gold : edge; c.stroke(); }
        for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); line([0, -17, 12, -30], 4); gem(0, -36, 3); }
        gem(0, 0, 9);
      });
    } else if (kind === 'boots') {
      for (const s of [-1, 1]) {
        c.save(); c.translate(39 * s, s * 14); c.rotate(.13);
        line([-13, -44, 28, -54, 17, 12, 25, 27, 22, 43, -30, 45, -44, 38, -42, 26, -15, 12], 4, edge, film);
        line([-42, 34, -29, 38, 22, 35], 3); line([-13, -44, 6, -36, 26, -47], 3);
        line([-13, 11, 2, 24, 19, 12], 3); line([-31, 21, -16, 34, -2, 23], 2);
        line([11, 8, 23, -19, 48, -34, 37, -9, 19, 8], 3, edge, '#e00000');
        if (fox) { line([20, 8, 42, -7, 30, 9, 18, 15], 2.5); line([-7, -27, 13, -22, 4, -7, -4, -11, -1, -17], 4, gold); }
        else mark(3, -17, .31);
        gem(5, 8, 6); c.restore();
      }
    } else {
      const bat = g.kind === 'bat' || g.kind === 'dragon', span = 62 + (n % 6) * 4;
      pair(() => {
        const fan = g.kind === 'butterfly' || g.kind === 'fin';
        if (bat) {
          line([7, 38, 9, -42, 49, -73, 83, -29, 60, 16, 59, 57, 32, 31, 15, 72], 4, edge, film);
          line([14, 4, 51, -11, 77, -29], 3);
          line([51, -11, 32, 31, 10, 46], 3);
          line([51, -11, 59, 48], 2);
        } else if (fan) {
          line([6, 3, 26, -46, 71, -71, 85, -52, 66, 1, 32, 18], 4, edge, film);
          line([11, 13, 56, 13, 63, 38, 26, 70, 10, 61], 4, edge, film);
          line([16, 57, 29, 43, 49, 21, 21, 28, 16, 57], 2); gem(31, 32, 6);
        } else {
          const count = g.kind === 'tails' ? 4 : 3;
          line([6, -21, 32, -52, span, -73, 66, -16, 21, 45, 6, 22], 4, edge, film);
          for (let i = 0; i < count; i++) {
            const x = 26 + (count === 4 ? 14 : 18) * i, y = 73 - i * (count === 4 ? 10 : 18);
            line([x - 16, 21 - i * 11, x + 11, -13 - i * 11, x + 8, 13 - i * 7, x - 6, y, x - 12, 16], 3, edge, i === 1 ? '#d00000' : film);
          }
        }
        c.translate(fan ? 47 : 38, bat ? -32 : -27); c.rotate(-.62); mark(0, 0, .42);
      });
    }
  } else if (g.kind === 'flute') {
    c.rotate(-.6);
    line([-86, -9, 86, -9, 86, 9, -86, 9], 3, edge, film);
    for (let i = -3; i <= 3; i++) gem(i * 15, 0, 3);
    pair(() => { line([69, -9, 69, 9], 3); line([79, -9, 79, 9], 7, gold); });
    line([64, 10, 46, 34, 35, 40], 2, gold); gem(45, 34, 6);
    line([42, 38, 35, 51, 22, 56, 33, 43], 2, gold, gold);
  } else {
    // 器位保留原模型的投影，沿深度跳变勾出外轮廓和叠在前面的小件。
    const geo = g.pieces?.[0]?.inst.bp.ghost;
    if (geo) silhouette(c, geo);
    mark(0, 0, .61);
  }
}

const stamps = new WeakMap<THREE.BufferGeometry, ImageData>();
function silhouette(c: Pen, geo: THREE.BufferGeometry) {
  let stamp = stamps.get(geo);
  if (!stamp) {
    const pos = geo.attributes.position, idx = geo.index!, N = 160, depth = new Float32Array(N * N), pts = new Float32Array(pos.count * 3);
    geo.computeBoundingBox(); const b = geo.boundingBox!, o = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()), k = 144 / Math.max(size.x, size.y);
    for (let i = 0; i < pos.count; i++) pts.set([80 + k * (pos.getX(i) - o.x), 80 - k * (pos.getY(i) - o.y), 100 + k * (pos.getZ(i) - o.z)], i * 3);
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i) * 3, m = idx.getX(i + 1) * 3, e = idx.getX(i + 2) * 3, x = pts[a], y = pts[a + 1], u = pts[m] - x, v = pts[m + 1] - y, r = pts[e] - x, s = pts[e + 1] - y, det = u * s - v * r;
      if (Math.abs(det) < .01) continue;
      for (let j = Math.ceil(y + Math.min(0, v, s)); j <= y + Math.max(0, v, s); j++) for (let h = Math.ceil(x + Math.min(0, u, r)); h <= x + Math.max(0, u, r); h++) {
        const p = ((h - x) * s - (j - y) * r) / det, q = ((j - y) * u - (h - x) * v) / det;
        if (p >= 0 && q >= 0 && p + q <= 1) depth[j * N + h] = Math.max(depth[j * N + h], pts[a + 2] * (1 - p - q) + pts[m + 2] * p + pts[e + 2] * q);
      }
    }
    stamp = c.createImageData(N, N);
    for (let i = 0; i < depth.length; i++) if (depth[i]) {
      const j = 4 * i, d = depth[i] - Math.min(depth[i - 3], depth[i + 3], depth[i - 3 * N], depth[i + 3 * N]);
      stamp.data[j] = 162; stamp.data[j + 1] = d > 18 ? 255 : d > 9 ? 105 : 0; stamp.data[j + 3] = 255;
    }
    stamps.set(geo, stamp);
  }
  c.putImageData(stamp, CELL * 2 + 16, 16);
}

/** mount=坐骑位上的灵兽 */
export function atlas(gear: (sl: Charm) => GearModel | undefined, mount?: string) {
  const cv = document.createElement('canvas'); cv.width = CELL * COLS; cv.height = CELL * ROWS;
  const c = cv.getContext('2d')!;
  charms.forEach((sl, i) => {
    const g: Drawn | undefined = sl === 'core' ? mount && getSpecies(mount) ? { sp: mount, slot: 'core', kind: '' as GearModel['kind'] } : undefined : gear(sl); if (!g) return;
    c.save(); c.translate(CELL * (i % COLS + .5), CELL * ((i / COLS | 0) + .5)); engrave(c, g); c.restore();
  });
  const x = CELL * 2, y = CELL; c.fillStyle = edge; c.fillRect(x + 32, y + 80, 32, 32); c.fillStyle = gold; c.fillRect(x + 128, y + 80, 32, 32);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; return t;
}
