import { DT } from '../../shared/constants';
import { ULT_STYLES } from '../../shared/data/ult-styles';
import type { PlayerEnt } from '../ents';
import type { World } from '../world';
import type { ArtState } from './ultimate';

const B = ULT_STYLES.beat, grace = .32 + DT;
export interface Press { press?: number; at?: number; queued?: number }
export interface Drum {
  start: number; at?: number; queued: number; mask: number; last: number; strike: (n: number) => void;
}
// 单机渲染卡顿时按下沿会排在主线程里，送进 Worker 时可能连到两拍。联机不能采信对端自报的排队时长。
const queued = (w: World, p: PlayerEnt, key: Press) => w.game.opts.solo && !p.conn?.remote ? Math.min(2, Math.max(0, key.queued ?? 0)) : 0;
export function openDrum(w: World, p: PlayerEnt, a: ArtState, key: Press, strike: Drum['strike']) {
  a.drum = { start: w.time, at: key.at, queued: queued(w, p, key), mask: 0, last: 0, strike };
  a.gauge.beatTime = 0; w.touch(p);
}
function judge(w: World, p: PlayerEnt, d: Drum, n: number, ok: boolean) {
  if (d.mask & 1 << n) return;
  d.mask |= 1 << n;
  w.fx({ f: 'ultburst', style: 'beat', src: p.id, x: p.x, y: p.y, z: p.z, rot: p.rot, n, ok, radius: B.radius });
  if (ok) d.strike(n);
}
export function tickDrum(w: World, p: PlayerEnt, a: ArtState) {
  const d = a.drum!, t = w.time - d.start, window = a.set.tolerance ?? B.tolerance;
  a.gauge.beatTime = t;
  for (let i = 1; i <= B.beats; i++) {
    if (t > i * B.period + window + (d.at === undefined ? 0 : grace) + 1e-6) judge(w, p, d, i, false);
  }
  if (t + 1e-6 >= B.period * B.beats + window && d.mask === (2 << B.beats) - 2) {
    delete a.gauge.beatTime; a.drum = undefined; w.touch(p);
  }
}
export function tapDrum(w: World, p: PlayerEnt, a: ArtState, key: Press) {
  const d = a.drum!, elapsed = w.time - d.start;
  // 开鼓和击拍共用客户端单调钟，固定延迟相消。差值最多偏移一段网络延迟加一帧。
  const t = d.at === undefined ? elapsed : (key.at ?? -Infinity) - d.at;
  const sent = t + queued(w, p, key) - d.queued;
  if (t < d.last || Math.abs(sent - elapsed) > grace + 1e-6) return;
  d.last = t;
  const n = Math.min(B.beats, Math.max(1, Math.floor(t / B.period + .5 + 1e-6)));
  for (let i = 1; i < n; i++) judge(w, p, d, i, false);
  judge(w, p, d, n, Math.abs(t - B.period * n) <= (a.set.tolerance ?? B.tolerance) + 1e-6);
}
