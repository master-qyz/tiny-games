/** 命令形状校验：联机时客户端不可信，任何字段类型不符直接丢弃。n=有限数 i=整数 s=字符串(≤64) S=长文本(≤200) b=布尔 a=Aim ?=可选 */
import type { Cmd } from '../shared/protocol';
const T: Record<Cmd['c'], Record<string, string>> = {
  setLook: { look: 'o' },
  join: { name: 's', pid: 's', look: 'o', room: 's?', password: 's?' }, ping: { t: 'n' },
  move: { warp: 'i?', x: 'n', y: 'n', z: 'n', rot: 'n', a: 's', seq: 'i', jump: 'a?' }, attack: { aim: 'a' }, cast: { press: 'i?', at: 'n?', queued: 'n?', key: 's', aim: 'a' }, dodge: { rot: 'n' },
  attach: { to: 'i?', aim: 'a?' }, tourSkip: {}, palm: { uid: 's' }, detach: { from: 'v', uid: 's?' }, knock: { id: 'i' }, carry: { id: 'i' }, place: { x: 'n?', z: 'n?' }, part: { id: 'i', uid: 's0' },
  interact: { id: 'i', act: 's?', arg: 'v?' }, useItem: { slot: 'i', aim: 'a' }, tool: { item: 's', aim: 'a' },
  inv: { op: 's', a: 'i', b: 'i?', n: 'i?' }, hot: { i: 'i', item: 's0' }, chest: { id: 'i', op: 's', slot: 'i?', n: 'i?' }, craft: { recipe: 's', n: 'i', station: 'i?' },
  build: { bld: 's', x: 'n', y: 'n', z: 'n', rot: 'i' }, demolish: { id: 'i' },
  wear: { slot: 's', from: 'I' }, wearLook: { plain: 'b' }, ride: { on: 'b' },
  loadout: { slot: 's', uid: 's0' }, preset: { i: 'i' }, combo: { id: 's' }, beast: { op: 's', uid: 's', arg: 's?' }, station: { bld: 'i', uid: 's0' }, breed: { bld: 'i', a: 's', b: 's' }, hatch: { bld: 'i' }, command: { mode: 's', target: 'i?' },
  tech: { id: 's' }, quest: { op: 's', id: 's' }, talk: { id: 'i' }, shop: { id: 'i', op: 's', item: 's', n: 'i' }, offer: { world: 's' }, attune: { world: 's' }, travel: { world: 's' }, way: { id: 's' },
  realm: { op: 's', realm: 's?', tier: 'i?', pvp: 'b?', squad: 's?' }, safe: { slot: 'i' }, respawn: {}, reviveAlly: { id: 'i' }, chat: { text: 'S' }, emote: { id: 's' }, ping3d: { x: 'n', y: 'n', z: 'n', kind: 's' }, tutorial: { step: 'i' }, seek: { item: 's' }, save: {}, cheat: { cmd: 'S' },
};
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const str = (v: unknown, n: number) => typeof v === 'string' && v.length <= n;
function ok(t: string, v: unknown): boolean {
  if (t.endsWith('?')) { if (v === undefined || v === null) return true; t = t.slice(0, -1); }
  switch (t) {
    case 'n': return num(v); case 'i': return num(v) && Number.isInteger(v); case 's': return str(v, 64); case 'S': return str(v, 200); case 's0': return v === null || str(v, 64); case 'b': return typeof v === 'boolean'; case 'I': return v === null || num(v) && Number.isInteger(v); case 'v': return num(v) || str(v, 64);
    case 'o': return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length < 9 && Object.entries(v).every(([k, x]) => k === 'av' || num(x));
    case 'a': { const a = v as Record<string, unknown>; return !!a && typeof a === 'object' && num(a.x) && num(a.y) && num(a.z) && num(a.rot) && num(a.pitch) && (a.target === undefined || a.target === null || num(a.target)); }
  }
  return false;
}
export function validCmd(c: unknown): c is Cmd {
  if (!c || typeof c !== 'object') return false; const o = c as Record<string, unknown>; const t = typeof o.c === 'string' && Object.hasOwn(T, o.c) ? T[o.c as Cmd['c']] : undefined; if (!t) return false;
  for (const k in t) if (!ok(t[k], o[k])) return false; return true;
}
