// 五动作即五音：取音、去重、按尾部匹配成曲。
import type { Note } from './api';
import type { Sim } from './sim';

/** 从本步输入里取音：收、放按下记一次，持续每 0.9 秒再记；倾过线或转向过直角记角；半秒不动记羽 */
export function listen(S: Sim, dt: number) {
  if (S.state.phase === 'bite') return; const i = S.inp, q = S.songs, lx = i.lean[0], ly = i.lean[1], m = lx * lx + ly * ly;
  if (i.reel) { if (q.reelT <= 0) { S.note(0); q.reelT = 0.9; } q.reelT -= dt; } else q.reelT = 0;
  if (i.give) { if (q.giveT <= 0) { S.note(1); q.giveT = 0.9; } q.giveT -= dt; } else q.giveT = 0;
  if (m > 0.36) { if (!q.leaning || lx * q.lx + ly * q.ly < 0) { q.leaning = true; q.lx = lx; q.ly = ly; S.note(2); } } else if (m < 0.2) q.leaning = false;
  if (i.reel || i.give || S.stun > 0 || m > 0.36) { q.idle = 0; q.idleN = 0; } else if ((q.idle += dt) >= 0.5 && q.idleN < 3) { q.idle = 0; q.idleN++; S.note(4); }
  if (S.state.notes.length && (q.quiet += dt) > 3) { S.state.notes.length = 0; q.quiet = 0; }
}
listen.push = (S: Sim, n: Note) => {
  const s = S.state, q = S.songs; if (n === q.last && s.t - q.lastT < 0.25) return; q.last = n; q.lastT = s.t; q.quiet = 0; s.notes.push(n); if (s.notes.length > 8) s.notes.shift();
  S.emit({ k: 'note', n }); S.ctxs.fire1('note', n); if ((n === 3 || n === 4) && (s.phase === 'fight' || s.phase === 'broken')) match(S);
};
function match(S: Sim) {
  const a = S.state.notes; let best = -1, len = 0; const L = S.loadout.songs;
  for (let i = 0; i < L.length; i++) { const q = L[i]!.seq, d = a.length - q.length; if (d < 0 || q.length <= len) continue; let ok = true; for (let k = 0; k < q.length; k++) if (a[d + k] !== q[k]) { ok = false; break; } if (ok) { best = i; len = q.length; } }
  if (best < 0) return; a.length = 0; S.ctxs.run(() => playSong(S, L[best]!.id, 1, false));
}
/** echo：余韵或技能引出来的曲，不算自己弹的 */
export function playSong(S: Sim, id: string, power: number, echo: boolean) {
  const d = S.loadout.songs.find((x) => x.id === id); if (!d) return; S.rs.songs++; S.songs.n++; S.emit({ k: 'song', id, name: d.name });
  const v = S.ctxs.skill('song:' + id); d.play(v, power); S.ctxs.fire1('song', { id, n: S.songs.n, echo });
}
