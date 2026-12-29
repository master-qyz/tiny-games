// 只算装配好的本体，不把影子和倒影那套重复算进来。明暗直接乘进顶点色，跟原稿的明暗一样随换色保留。
import { CONTACT as C, HAIR_LOCK as L, THREAD as T, FINISH, DOLL_LIGHT as D } from '../data/tune/surfaces.js';

// 把邻近的小面合成一个有朝向的圆片，按面积加权。再按遮蔽半径分桶，一个点最多找周围 27 桶。
function disks(P, I, start, end) {
  const cells = new Map(), buckets = new Map();
  for (let t = start; t < end; t += 3) {
    const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3;
    const a = P[j] - P[i], b = P[j + 1] - P[i + 1], c = P[j + 2] - P[i + 2], d = P[k] - P[i], e = P[k + 1] - P[i + 1], f = P[k + 2] - P[i + 2];
    const nx = b * f - c * e, ny = c * d - a * f, nz = a * e - b * d, w = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!w) continue;
    const x = P[i] + (a + d) / 3, y = P[i + 1] + (b + e) / 3, z = P[i + 2] + (c + f) / 3, key = cell(x, y, z, C.step);
    let m = cells.get(key);
    if (!m) cells.set(key, m = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, w: 0, next: null });
    m.x += x * w; m.y += y * w; m.z += z * w; m.nx += nx; m.ny += ny; m.nz += nz; m.w += w;
  }
  for (const m of cells.values()) {
    m.x /= m.w; m.y /= m.w; m.z /= m.w; m.nx /= m.w; m.ny /= m.w; m.nz /= m.w; m.w /= 2 * Math.PI;
    const key = cell(m.x, m.y, m.z, C.reach); m.next = buckets.get(key); buckets.set(key, m);
  }
  return buckets;
}
const cell = (x, y, z, r) => Math.floor(x / r) + Math.floor(y / r) * 256 + Math.floor(z / r) * 65536;
const around = [];
for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) around.push(cell(a, b, c, 1));

export function shadeCast({ pos: P, nor: N, idx: I, col, pbr }, first = 0, start = 0, end = I.length, last = P.length) {
  groom(P, N, I, pbr, first, start, end, last);
  const buckets = disks(P, I, start, end), r2 = C.reach * C.reach, dim = new Float32Array(last / 3), sum = new Float32Array(dim.length), count = new Uint16Array(dim.length);
  for (let i = first; i < last; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], key = cell(x, y, z, C.reach), nx = N[i], ny = N[i + 1], nz = N[i + 2];
    let a = 0;
    for (const offset of around) for (let m = buckets.get(key + offset); m; m = m.next) {
      const dx = m.x - x, dy = m.y - y, dz = m.z - z, d = dx * dx + dy * dy + dz * dz;
      if (d >= r2 || !d) continue;
      const receiver = nx * dx + ny * dy + nz * dz - C.bias + C.above * Math.max(0, dy);
      if (receiver <= 0) continue;
      const facing = Math.max(C.back * Math.sqrt(d), -(m.nx * dx + m.ny * dy + m.nz * dz));
      // 头和帽檐对正下方的遮挡，侧面也能收到。
      const top = dy > 0 ? C.overhead * dy * dy * dy / d : 0;
      a += (receiver + top) * facing * (1 - d / r2) * m.w / ((d + m.w) * (d + m.w));
    }
    dim[i / 3] = Math.min(1 - C.darkest, C.strength * a);
  }
  // 在同一片表面上抹掉低面数模型的三角印，硬边两侧不串。
  const bend = new Float32Array(dim.length);
  function edge(a, b) {
    const i = a * 3, j = b * 3, turn = 1 - (N[i] * N[j] + N[i + 1] * N[j + 1] + N[i + 2] * N[j + 2]);
    bend[a] += turn; bend[b] += turn;
  }
  for (let t = start; t < end; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    edge(a, b); edge(b, c); edge(c, a);
    sum[a] += dim[b] + dim[c]; sum[b] += dim[c] + dim[a]; sum[c] += dim[a] + dim[b]; count[a]++; count[b]++; count[c]++;
  }
  for (let i = first; i < last; i += 3) {
    if (pbr[i + 2] > 0) continue;
    const v = i / 3, k = 1 - dim[v] * (1 - C.blend) - C.blend * sum[v] / (2 * count[v] || 1);
    const id = Math.floor(.5 - pbr[i + 2]), leather = id === FINISH.hide[0] || id === FINISH.boot[0];
    if (leather || id === FINISH.linen[0] || id >= FINISH.cotton[0] && id <= FINISH.wool[0]) {
      // 折得急的布边和磨亮的皮，凹下去的地方不提亮。
      const e = Math.max(0, Math.min(1, (bend[v] / (2 * count[v] || 1) - T.soften[0]) / T.soften[1])) * k * (leather ? T.worn : T.seam);
      for (let j = 0; j < 3; j++) col[i + j] += e * (col[i + j] + T.chalk[j]);
    } else if (id === FINISH.skin[0]) {
      const x = (Math.abs(P[i]) - D.cheek[0]) / D.cheek[2], y = (P[i + 1] - D.cheek[1]) / D.cheek[2], blush = Math.max(0, 1 - x * x - y * y) * Math.max(0, N[i + 2]);
      col[i] *= 1 + D.rose[0] * blush; col[i + 1] *= 1 - D.rose[1] * blush;
    }
    col[i] *= k; col[i + 1] *= k; col[i + 2] *= k;
  }
}

// 沿三角形找出每一绺，刘海、鬓角、眉毛和胡子各有自己的中心。
function groom(P, N, I, pbr, first, start, end, last) {
  const parent = new Int32Array(last / 3).fill(-1), boxes = new Map();
  const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = first; i < last; i += 3) {
    const k = Math.floor(.5 - pbr[i + 2]);
    if (k >= FINISH.hair[0] && k <= FINISH.hairZ[0]) parent[i / 3] = i / 3;
  }
  for (let t = start; t < end; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (parent[a] < 0 || parent[b] < 0 || parent[c] < 0) continue;
    const r = root(a); parent[root(b)] = r; parent[root(c)] = r;
  }
  for (let i = first; i < last; i += 3) if (parent[i / 3] >= 0) {
    const r = root(i / 3); let box = boxes.get(r);
    if (!box) boxes.set(r, box = [[], [Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]);
    box[0].push(i);
    for (let j = 0; j < 3; j++) { box[1][j] = Math.min(box[1][j], P[i + j]); box[2][j] = Math.max(box[2][j], P[i + j]); }
  }
  for (const [indices, lo, hi] of boxes.values()) {
    const [x0, y0, z0] = lo.map((l, i) => (l + hi[i]) / 2), w = hi[0] - x0, h = hi[1] - y0, r = Math.max(w, h, hi[2] - z0) || 1;
    const wide = w > h * L.wide && w > (hi[2] - z0) * L.flat, sign = x0 < 0 ? -1 : 1;
    for (const i of indices) {
      const x = P[i] - x0, y = P[i + 1] - y0, z = P[i + 2] - z0;
      // 发丝是曲面上相位相同的线。梯度叉乘法线即切向，弧顶也不会突然换成另一根轴。
      const phase = wide ? y + L.bend * x * x / r + L.depth * z : x + sign * (L.curl * y * y / r + L.rake * y) + L.twist * y * z / r;
      const a = wide ? 2 * L.bend * x / r : 1, b = wide ? 1 : sign * (2 * L.curl * y / r + L.rake) + L.twist * z / r, c = wide ? L.depth : L.twist * y / r;
      const u = b * N[i + 2] - c * N[i + 1], v = c * N[i] - a * N[i + 2], t = a * N[i + 1] - b * N[i], s = 127 / (Math.sqrt(u * u + v * v + t * t) || 1);
      // 三种头发的粗糙度和反射率相同，顶点着色器还原。空出来的两个浮点数正好放三个有符号字节和发丝相位。
      pbr[i] = Math.round(u * s) + 128 + 256 * (Math.round(v * s) + 128) + 65536 * (Math.round(t * s) + 128);
      pbr[i + 1] = phase;
    }
  }
}
