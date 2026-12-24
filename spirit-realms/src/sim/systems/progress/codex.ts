/** 图鉴与悟性：首次目击/结契/幻化/反应/共鸣/踏足新界，以及界主与图鉴里程碑奖励 */
import type { Game } from '../../game';
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import type { SMsg } from '../../../shared/protocol';
import { ACTIVE_SLOTS, type ActiveSlot } from '../../../shared/types';
import { getReaction, getResonance, getSpecies, getWorld } from '../../../shared/data';
import { MILESTONES } from '../../../shared/constants';
import { gameOf, svc } from '../../services';
import { bump, mark, marked, playerOf } from './priv';

export const SEE_R = 24;
export const INSIGHT = { see: 1, form: 1, reaction: 3, resonance: 2, bond: 4, world: 6, boss: 12, bossAgain: 2, extract: (tier: number) => 2 + tier * 2 };
export { MILESTONES };
type Discover = Extract<SMsg, { m: 'discover' }>;
const tell = (p: PlayerEnt, kind: Discover['kind'], id: string, name: string, desc: string, insight: number) => { gameOf(p).send(p, { m: 'discover', kind, id, name, desc }); if (insight) svc.addInsight(p, insight); };
const entry = (p: PlayerEnt, sp: string) => p.save.codex[sp] ??= { seen: false, caught: 0, forms: [] };

export function registerCodex(g: Game) {
  const b = g.bus;
  b.on('see', ({ p, sp }) => { const d = getSpecies(sp); if (!d || marked(p, 'see:' + sp)) return; mark(p, 'see:' + sp); entry(p, sp).seen = true; g.dirty(p, 'codex'); tell(p, 'species', sp, d.name, `${d.title}　${d.capture.hint}`, INSIGHT.see); });
  b.on('capture', ({ p, inst }) => {
    if (!getSpecies(inst.sp)) return; const c = entry(p, inst.sp); c.seen = true; if (c.caught < 1) c.caught = 1; if (!marked(p, 'see:' + inst.sp)) mark(p, 'see:' + inst.sp);   // 首次结契的悟性与发现消息由 giveBeast 给出
    const n = Object.values(p.save.codex).filter(x => x.caught > 0).length;
    for (const m of MILESTONES) if (n >= m.n && !marked(p, 'mile:' + m.n)) { mark(p, 'mile:' + m.n); svc.addInsight(p, m.insight); svc.addJade(p, m.jade); svc.toast(p, `图鉴收录 ${m.n} 种！悟性 +${m.insight}　灵玉 +${m.jade}`, 'epic'); }
    g.dirty(p, 'codex');
  });
  const form = (p: PlayerEnt, slot: ActiveSlot, sp: string) => { const c = entry(p, sp), k = `form:${sp}.${slot}`; if (!c.forms.includes(slot)) { c.forms.push(slot); g.dirty(p, 'codex'); } if (!marked(p, k)) { mark(p, k); svc.addInsight(p, INSIGHT.form); } };
  b.on('morphed', ({ p, slot, sp }) => form(p, slot, sp)); b.on('equip', ({ p, slot, inst }) => { if (inst && (ACTIVE_SLOTS as string[]).includes(slot)) form(p, slot as ActiveSlot, inst.sp); });
  b.on('reaction', ({ w, id, src }) => { const p = playerOf(w, src), d = getReaction(id); if (!p || !d || p.save.reactions.includes(id)) return; p.save.reactions.push(id); g.dirty(p, 'codex'); tell(p, 'reaction', id, d.name, `${d.desc}　${d.life}`, INSIGHT.reaction); });
  b.on('resonance', ({ p, id }) => { const d = getResonance(id); if (!d || p.save.resonances.includes(id)) return; p.save.resonances.push(id); g.dirty(p, 'codex'); tell(p, d.combo ? 'combo' : 'resonance', id, d.combo?.name ?? d.name, d.combo?.desc ?? d.desc, d.kind === 'bond' ? INSIGHT.bond : INSIGHT.resonance); });
  b.on('enterWorld', ({ p, w }) => { if (w.tier || p.realm || marked(p, 'visit:' + w.def.id)) return; mark(p, 'visit:' + w.def.id); const d = getWorld(w.def.id)!; tell(p, 'world', d.id, d.name, d.title, w.def.id === 'verdant' ? 0 : INSIGHT.world); if (d.lv[0] > 1) svc.addXp(p, 60 * d.lv[0]); });
  b.on('kill', ({ victim, players }) => { if (victim.kind !== 'beast' || victim.mode !== 'boss') return; const d = getSpecies(victim.sp); for (const p of players) { const n = marked(p, 'boss:' + victim.sp) ? INSIGHT.bossAgain : INSIGHT.boss; mark(p, 'boss:' + victim.sp); svc.addInsight(p, n); svc.toast(p, `击败界主「${d?.name ?? victim.name}」　悟性 +${n}`, 'epic'); } });
  b.on('extract', ({ p, tier }) => { svc.addInsight(p, INSIGHT.extract(tier)); bump(p, 'extractTier', 0); if (tier > (p.save.stats.extractTier ?? 0)) p.save.stats.extractTier = tier; });
}
/** 视野内首次目击的灵兽（每秒一次，错峰） */
export function lookAround(w: World, p: PlayerEnt) { w.eachUnit(p.x, p.z, SEE_R, e => { if (e.kind === 'beast' && (e.mode === 'wild' || e.mode === 'boss') && !p.save.codex[e.sp]?.seen) w.game.bus.emit('see', { p, sp: e.sp }); }); }
