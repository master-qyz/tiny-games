/** 坐骑：召来骑上、按一下下来、动手先下来、挨重的摔下来。走法与快慢见 shared/ride.ts，移动校验见 progress/move.ts */
import type { System, World } from '../world';
import type { PlayerEnt } from '../ents';
import { RIDE, UNSEAT, dismounts, holds, rideWhy } from '../../shared/ride';
import { svc } from '../services';
import { futile, pinned } from '../combat/player';
import { instOfUid } from './ai/loadout';
import { alive, clock, priv } from './progress/priv';

/** 坐骑位上此刻能骑的那只 */
const steed = (p: PlayerEnt) => { const i = instOfUid(p, p.save.presets[p.save.preset]?.core); return i && !(i.wound! > 0) && !i.at.startsWith('bld:') ? i : undefined; };
const held = (p: PlayerEnt) => p.statuses.some(s => s.left > 0 && UNSEAT.has(s.id));
export const banLeft = (p: PlayerEnt) => Math.max(0, (p.rideBan ?? 0) - clock(p));

function mount(w: World, p: PlayerEnt) {
  if (p.ride) return; const i = steed(p), why = rideWhy({ sp: i?.sp, lv: p.save.lv, realm: !!w.tier || !!p.realm, ban: banLeft(p), held: held(p), down: !alive(p) });
  if (why) return svc.toast(p, why, 'info'); const v = priv(p); v.sleeping = undefined; p.way = undefined;
  p.ride = { uid: i!.uid, sp: i!.sp, shiny: i!.shiny || undefined, at: clock(p) + RIDE.mount }; w.touch(p); w.game.bus.emit('ride', { p, sp: i!.sp });
}
function unride(w: World, p: PlayerEnt, why?: string) {
  const r = p.ride; if (!r) return; const v = priv(p); if (clock(p) >= r.at) v.rode = { sp: r.sp, until: clock(p) + RIDE.grace }; p.ride = undefined; w.touch(p);
  if (why !== undefined) { p.rideBan = clock(p) + RIDE.ban; svc.toast(p, `${why}，从坐骑上摔了下来，${RIDE.ban} 秒后才能再骑`, 'bad'); }
}
Object.assign(svc, { unride });

export const rideSystem: System = {
  id: 'ride',
  register(g) {
    g.on('ride', (p, c, w) => c.on ? mount(w, p) : unride(w, p));
    g.before = (p, c, w) => { if (pinned(w, p) && holds(c)) return true; if (p.ride && !(c.c === 'cast' ? futile(p, c.key) : c.c === 'dodge' && futile(p, 'dodge')) && dismounts(c, c.c === 'useItem' ? (p.realm?.bag ?? p.save.bag)[c.slot]?.id : undefined)) unride(w, p); };
    g.bus.on('damage', ({ w, tgt, lost }) => { if (tgt.kind === 'player' && tgt.ride && lost > tgt.stats.maxHp * RIDE.jolt) unride(w, tgt, '挨了一记重的'); });
    g.bus.on('leaveWorld', ({ p, w }) => { unride(w, p); priv(p).rode = undefined; });
  },
  /** 倒下、进秘境、坐骑换了人或离了阵、被控住：都骑不成了 */
  tick(w) { for (const p of w.players.values()) { if (!p.ride) continue; if (!alive(p) || w.tier || p.realm || steed(p)?.uid !== p.ride.uid) unride(w, p); else if (held(p)) unride(w, p, '身不由己'); } },
};
