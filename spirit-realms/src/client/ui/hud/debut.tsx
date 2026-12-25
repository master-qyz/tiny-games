/**
 * 化形亮相：阵图里排好的灵兽，等关上界面、看得见人了，再当面化一次形。
 * 某只灵兽头一回化作某件灵装时给一段特写：镜头绕到身前，残影化光入手，亮出名号。玩家一有操作就收。
 */
import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import type { ActiveSlot } from '../../../shared/types';
import { getSpecies } from '../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO } from '../../../shared/data/elements';
import { ACTIVE_SLOTS } from '../../../shared/types';
import { getLocal, setLocal } from '../../net/saves';
import { Key } from '../icons';
import { nextKey, route, saveId, touch } from '../local';

interface Card { k: number; slot: ActiveSlot; sp: string }
/** staging：特写进行中，HUD 其余部分淡出 */
export const staging = signal(false), card = signal<Card | null>(null);
/** 特写只给最要紧的一件，其余照常化形 */
const RANK: ActiveSlot[] = ['weapon', 'wing', 'relic', 'armor'];
const AS: Record<ActiveSlot, string> = { weapon: '兵器', wing: '灵翼', relic: '法器', armor: '护甲' };
const seen = () => getLocal<Record<string, string[]>>('debut', {}), idOf = () => saveId.value || 'net';
const calm = (app: App) => { const s = app.store; for (const e of s.ents.values()) if ((e.v.k === 'beast' || e.v.k === 'raider') && e.v.mood === 'angry' && e.v.owner === undefined && e.hpr > 0 && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 20) return false; return true; };

export function Debut({ app }: { app: App }) {
  const s = app.store, busy = !!route.value;
  useEffect(() => {
    const due = new Map<ActiveSlot, string>(); let own = false, raf = 0, jobs: { at: number; f: () => void }[] = []; const T = app.engine.time;
    // 按画面时间排程：掉帧时动画变慢，镜头、名号跟着一起慢，不会各走各的
    const tick = () => { raf = 0; const now = T.value, go = jobs.filter(j => j.at <= now); jobs = jobs.filter(j => j.at > now); for (const j of go) j.f(); if (staging.peek() && !app.ctl.spotting) staging.value = false; if (jobs.length || staging.peek()) raf ||= requestAnimationFrame(tick); };
    const after = (sec: number, f: () => void) => { jobs.push({ at: T.value + sec, f }); raf ||= requestAnimationFrame(tick); }, show = (slot: ActiveSlot, sp: string, grand: boolean) => { own = true; s.emit('fx', { f: 'morph', src: s.you, slot, sp, grand }); own = false; };
    const off = s.on('fx', e => { if (own || e.f !== 'morph' || e.src !== s.you || !(ACTIVE_SLOTS as readonly string[]).includes(e.slot)) return; if (e.sp && route.peek()) due.set(e.slot as ActiveSlot, e.sp); else due.delete(e.slot as ActiveSlot); });
    const play = () => {
      const gear = s.ents.get(s.you)?.v.gear, list = RANK.filter(k => due.has(k) && gear?.[k] === due.get(k)).map(k => [k, due.get(k)!] as const); due.clear(); if (!list.length) return;
      const all = seen(), had = new Set(all[idOf()] ?? []), star = calm(app) ? list.find(([k, sp]) => !had.has(k + ':' + sp)) : undefined, big = !!star && !!app.ctl.spot?.(4, star[0] === 'wing');
      list.filter(x => !big || x !== star).forEach(([k, sp], i) => after(big ? 0.25 + i * 0.16 : i * 0.14, () => show(k, sp, false))); if (!big) return;
      const [slot, sp] = star!; for (const [k, x] of list) had.add(k + ':' + x); setLocal('debut', { ...all, [idOf()]: [...had] }); staging.value = true; if (slot === 'weapon') s.hotSel.value = -1;   // 收起工具，兵器才拿得出来
      after(0, () => show(slot, sp, true)); after(2.2, () => { if (!staging.peek()) return; s.emit('fx', { f: 'cast', src: s.you, key: slot, anim: slot === 'weapon' ? s.loadout.value?.compiled.skills.weapon?.anim ?? 'raise' : 'raise', dur: slot === 'weapon' ? 1 : 1.3 }); }); after(2.05, () => { card.value = { k: nextKey(), slot, sp }; app.audio.ui('discover'); after(3, () => { card.value = null; }); });
    };
    let was = route.peek(); const un = route.subscribe(r => { if (was && !r) after(0.12, () => { if (!route.peek()) play(); }); was = r; });
    return () => { off(); un(); cancelAnimationFrame(raf); jobs = []; staging.value = false; card.value = null; };
  }, []);
  const c = card.value, d = c && getSpecies(c.sp), f = c && d?.forms[c.slot]; if (!c || !d || !f || busy) return null;
  return <div class="debut" key={c.k} style={{ '--c': ELEMENT_INFO[d.element].color }}><div class="ink" /><div class="in"><em>{d.name}化作{AS[c.slot]}</em><h2>{[...f.name].map((x, i) => <span key={i} style={{ animationDelay: 0.08 + i * 0.06 + 's' }}>{x}</span>)}</h2><p>{!touch.value && <Key k={c.slot === 'weapon' ? '右键' : SLOT_INFO[c.slot].key ?? ''} sm />}{f.skill.name}</p></div></div>;
}
