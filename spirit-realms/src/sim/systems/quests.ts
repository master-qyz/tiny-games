/** 任务、NPC 对话、科技、图鉴 */
import type { System } from '../world';
import type { PlayerEnt } from '../ents';
import { getSpecies } from '../../shared/data';
import { onInteract } from '../registry';
import { svc } from '../services';
import { playerOf } from './progress/priv';
import { advance, questCmd, refresh, tally } from './progress/goals';
import { talk } from './progress/dialog';
import { research } from './progress/tech';
import { lookAround, registerCodex } from './progress/codex';

onInteract('npc', (w, p, e) => talk(w, p, e));
export const questSystem: System = {
  id: 'quests',
  register(g) {
    g.on('quest', (p, c) => questCmd(p, c.op, c.id));
    g.on('talk', (p, c, w) => { const e = w.get(c.id); if (e?.kind === 'npc') talk(w, p, e); });
    g.on('tech', (p, c) => research(p, c.id));
    registerCodex(g); const b = g.bus, n1 = (ok: boolean, n = 1) => ok ? n : 0;
    b.on('join', ({ p }) => { p.save.marks ??= {}; refresh(p); relief(p); });
    b.on('capture', ({ p, inst, how }) => { if (how === 'breed' || how === 'reward') return refresh(p); const d = getSpecies(inst.sp); tally(p, 'capture', inst.sp); advance(p, g => n1(g.t === 'capture' && (!g.sp || g.sp === inst.sp) && (!g.element || d?.element === g.element || d?.element2 === g.element))); });
    b.on('kill', ({ victim, players }) => { if (victim.kind !== 'beast' && victim.kind !== 'raider') return; const sp = victim.kind === 'beast' ? victim.sp : undefined, boss = victim.kind === 'beast' && victim.mode === 'boss'; for (const p of players) { tally(p, 'kill', sp); advance(p, g => n1((g.t === 'kill' && (!g.sp || g.sp === sp)) || (g.t === 'boss' && boss && g.sp === sp))); } });
    b.on('gather', ({ p, item, n }) => { tally(p, 'gather', item, n); advance(p, g => n1(g.t === 'gather' && g.item === item, n)); });
    b.on('craft', ({ p, item, n }) => { tally(p, 'craft', item, n); advance(p, g => n1(g.t === 'craft' && g.item === item, n)); });
    b.on('build', ({ p, bld }) => { tally(p, 'build', bld); advance(p, g => n1(g.t === 'build' && g.bld === bld)); });
    b.on('cast', ({ p, key }) => { tally(p, 'cast', key); advance(p, g => n1(g.t === 'cast' && g.key === key)); });
    b.on('ride', ({ p }) => { tally(p, 'ride'); advance(p, g => n1(g.t === 'ride')); });
    b.on('reaction', ({ w, id, src }) => { const p = playerOf(w, src); if (!p) return; tally(p, 'reaction', id); advance(p, g => n1(g.t === 'reaction' && (!g.id || g.id === id))); });
    b.on('resonance', ({ p, id }) => { tally(p, 'resonance', id); advance(p, g => n1(g.t === 'resonance' && (!g.id || g.id === id))); });
    b.on('harvest', ({ p, crop, n }) => { if (!p) return; tally(p, 'harvest', crop, n); advance(p, g => n1(g.t === 'harvest' && (!g.crop || g.crop === crop), n)); });
    b.on('breed', ({ p }) => { tally(p, 'breed'); advance(p, g => n1(g.t === 'breed')); });
    b.on('station', ({ p, inst }) => { if (!inst) return; tally(p, 'station'); advance(p, g => n1(g.t === 'station')); });
    b.on('extract', ({ p, realm, tier }) => { tally(p, 'extract', `${realm}@${tier}`); advance(p, g => n1(g.t === 'extract' && (!g.realm || g.realm === realm) && tier >= (g.tier ?? 1))); });
    b.on('talk', ({ p, npc }) => advance(p, g => n1(g.t === 'talk' && g.npc === npc)));
    for (const k of ['tech', 'equip', 'level', 'enterWorld'] as const) b.on(k, ({ p }: { p: PlayerEnt }) => { if (p.save.marks) refresh(p); });
    b.on('day', () => { for (const p of g.players.values()) relief(p); });
  },
  tick(w) { for (const p of w.players.values()) if (p.conn && w.game.tickN % 20 === (p.id * 3) % 20) { refresh(p); lookAround(w, p); } },
};
/** 防卡死：既无灵兽也无契符的玩家，上线与每日清晨补发两张结契符 */
function relief(p: PlayerEnt) { if (p.save.marks?.starter && p.conn && !p.save.beasts.length && !p.realm && !svc.count(p, 'talisman1')) { svc.giveOrDrop(p, 'talisman1', 2); svc.toast(p, '师尊隔空送来两张结契符：莫急，再试一次', 'good'); } }
