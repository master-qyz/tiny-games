/** 玩家：移动校验、生存、经验等级、倒地复活、就寝、统计 */
import type { System } from '../world';
import type { Game } from '../game';
import type { PlayerEnt } from '../ents';
import { onInteract } from '../registry';
import { svc } from '../services';
import { REALM_SAFE_BASE } from '../../shared/constants';
import { bump, playerOf, priv } from './progress/priv';
import { onMove, resetMove, tickMove } from './progress/move';
import { tickSurvival } from './progress/survival';
import { giveUp, leaveDowned, startRevive, tickDeath, tickSleep } from './progress/death';
import './progress/xp';

/** 保险格 = 基础 + 「tech_safeN」科技数 */
export const syncSafe = (g: Game) => { const n = REALM_SAFE_BASE + g.save.tech.filter(t => t.startsWith('tech_safe')).length; for (const p of g.players.values()) if (p.save.safe !== n) { p.save.safe = n; g.dirty(p, 'profile'); } };

onInteract('player', (w, p, e: PlayerEnt, act) => { if (e.downed !== undefined && (!act || act === 'revive')) startRevive(w, p, e.id); });

export const playerSystem: System = {
  id: 'player',
  register(g) {
    g.on('move', (p, c, w) => onMove(w, p, c));
    g.on('respawn', (p, _c, w) => giveUp(w, p));
    g.on('reviveAlly', (p, c, w) => startRevive(w, p, c.id));
    g.bus.on('enterWorld', ({ p }) => { resetMove(p); priv(p).sleeping = undefined; priv(p).store = undefined; priv(p).revive = undefined; });
    g.bus.on('join', () => syncSafe(g));
    g.bus.on('leave', ({ p }) => leaveDowned(p));
    g.bus.on('tech', () => syncSafe(g));
    g.bus.on('damage', ({ w, src, tgt, n }) => { const p = playerOf(w, src); if (p && p !== tgt) { const d = (p.save.stats.dmg ?? 0) + n; p.save.stats.dmg = Math.round(d); if (n > (p.save.stats.topHit ?? 0)) p.save.stats.topHit = Math.round(n); } });
    g.bus.on('kill', ({ victim, players }) => { if (victim.kind === 'player') return; for (const p of players) bump(p, victim.kind === 'raider' ? 'raiders' : victim.kind === 'beast' && victim.mode === 'boss' ? 'bosses' : 'kills'); });
    g.bus.on('capture', ({ p }) => bump(p, 'captures')); g.bus.on('breed', ({ p }) => bump(p, 'breeds')); g.bus.on('reaction', ({ w, src }) => { const p = playerOf(w, src); if (p) bump(p, 'reactions'); });
    g.bus.on('harvest', ({ p, n }) => { if (p) bump(p, 'harvests', n); }); g.bus.on('build', ({ p }) => bump(p, 'builds')); g.bus.on('nodeBroken', ({ p }) => { if (p) bump(p, 'nodes'); }); g.bus.on('extract', ({ p }) => bump(p, 'extracts'));
  },
  tick(w, dt) {
    for (const p of [...w.players.values()]) {
      if (!p.conn) continue; const v = priv(p);
      if (v.god && p.hp > 0) { p.hp = p.stats.maxHp; p.stamina = 100; }
      tickDeath(w, p, dt); if (!w.players.has(p.id)) continue;           // 复活可能换世界
      if (p.downed === undefined) { tickMove(w, p, dt); tickSurvival(w, p, dt); }
    }
    tickSleep(w);
  },
};
