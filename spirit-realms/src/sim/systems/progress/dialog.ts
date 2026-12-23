/** NPC 对话：台词轮换、可接/进行中/可交任务、商店入口 */
import type { NpcEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { QUESTS, getNpc, getQuest } from '../../../shared/data';
import { svc } from '../../services';
import { alive, every, mark, near } from './priv';
import { open, refresh } from './goals';

export function talk(w: World, p: PlayerEnt, e: NpcEnt) {
  const d = getNpc(e.def); if (!d || !alive(p) || !every(p, 'talk', 0.2)) return; if (!near(p, e)) return svc.toast(p, '距离太远', 'bad');
  w.game.bus.emit('talk', { p, npc: d.id }); refresh(p); const n = mark(p, 'talk:' + d.id) - 1, want = Math.atan2(p.x - e.x, p.z - e.z); if (Math.abs(e.rot - want) > 0.05) { e.rot = want; w.touch(e); }
  const quests = [
    ...p.save.quests.flatMap(s => { const q = getQuest(s.id); return q && (q.npc === d.id || q.goals.some(x => x.g.t === 'talk' && x.g.npc === d.id)) ? [{ id: s.id, state: s.done ? 'ready' as const : 'active' as const }] : []; }),
    ...QUESTS.filter(q => q.npc === d.id && q.chapter !== 'main' && open(p, q)).map(q => ({ id: q.id, state: 'new' as const })),
  ].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const L = d.lines.length, lines = L ? [d.lines[n % L], ...(L > 2 ? [d.lines[(n + 1) % L]] : [])] : ['……'];
  w.game.send(p, { m: 'dialog', npc: d.id, lines, quests, shop: !!d.shop?.sell.length, id: e.id });
}
const ORDER = ['ready', 'new', 'active'];
