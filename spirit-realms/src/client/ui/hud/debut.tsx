/**
 * 化形亮相：阵图里排好的灵兽，等关上界面、看得见人了，再当面化一次形。
 * 某只灵兽头一回上某个主位时给一段特写：镜头绕到身前，残影化光入手，亮出名号。玩家一有操作就收。
 * 灵纹同理：头一回往纹位放灵兽，看着它的纹光灌进兵器，并写明这一式被改成了什么样；以后每种新纹只亮一张卡。
 */
import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import type { ActiveSlot, CompiledSkill, RuneSlot } from '../../../shared/types';
import { getSpecies } from '../../../shared/data';
import { bladeName, bladeOk } from '../../../shared/data/blades';
import { armOf } from '../../../shared/wear';
import { ELEMENT_INFO, SLOT_INFO } from '../../../shared/data/elements';
import { ACTIVE_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../../../shared/types';
import { adjacentRunes, compileSkillPreview, runeModsOf } from '../../../shared/morph/compile';
import { getLocal, setLocal } from '../../net/saves';
import { Key } from '../icons';
import { cx } from '../kit';
import { nextKey, route, saveId, touch } from '../local';
import { factsOf } from '../panels/spirit/calc';

interface Card { k: number; slot: ActiveSlot; sp: string; /** 灵纹入阵：被改写的那一式与前后变化 */ rune?: { skill: string; host: string; diff: [name: string, was: string, now: string][] } }
/** staging：特写进行中，HUD 其余部分淡出 */
export const staging = signal(false), card = signal<Card | null>(null);
/** 特写只给最要紧的一件，其余照常化形 */
const RANK: ActiveSlot[] = ['weapon', 'wing', 'relic', 'armor'];
const AS: Record<ActiveSlot, string> = { weapon: '兵刃', wing: '遁光', relic: '法器', armor: '护甲' };
const seen = () => getLocal<Record<string, string[]>>('debut', {}), idOf = () => saveId.value || 'net';
/** 化出来的叫什么：兵刃跟着手里那种兵器 */
const called = (app: App, slot: ActiveSlot, sp: string) => slot === 'weapon' ? bladeName(sp, armOf(app.store.profile.peek()?.wear)) : getSpecies(sp)?.forms[slot].name ?? '';
/** 近处没有盯着人的 */
export const calm = (app: App) => { const s = app.store; for (const e of s.ents.values()) if ((e.v.k === 'beast' || e.v.k === 'raider') && e.v.mood === 'angry' && e.v.owner === undefined && e.hpr > 0 && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 20) return false; return true; };

const mul = (n: number) => '×' + (Math.round(n * 10) / 10).toFixed(1), one = (n: number) => String(Math.round(n * 10) / 10), int = (n: number) => String(Math.round(n));
/** 这道纹落在相邻两式上带来的变化；取变化最多的一式 */
function gainOf(app: App, r: RuneSlot): { slot: ActiveSlot; rune: NonNullable<Card['rune']> } | null {
  const s = app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, by = (k: RuneSlot | ActiveSlot) => s.beasts.value.find(b => b.uid === lo[k]), me = by(r), lv = s.profile.value?.lv ?? 1; if (!me) return null;
  let best: ReturnType<typeof gainOf> = null; for (const a of RUNE_LINKS[r]) {
    const h = by(a); if (!h) continue; const near = adjacentRunes(a).filter(x => x !== r).flatMap(x => { const b = by(x); return b ? [runeModsOf(b)] : []; }), was = compileSkillPreview(h, a, near, lv), now = compileSkillPreview(h, a, [...near, runeModsOf(me)], lv), F = factsOf(was), G = factsOf(now), diff: [string, string, string][] = [];
    const put = (n: string, x: number, y: number, fmt: (n: number) => string, unit = '') => { if (fmt(x) !== fmt(y)) diff.push([n, fmt(x), fmt(y) + unit]); }, cd = (k: CompiledSkill) => k.cd;
    put('威力', F.mul, G.mul, mul); put('命中', F.hits, G.hits, int, ' 段'); put('范围', F.area, G.area, one, ' 米'); put('持续', F.dur, G.dur, one, ' 秒'); put('冷却', cd(was), cd(now), one, ' 秒'); put('治疗', F.heal, G.heal, mul); put('护盾', F.shield, G.shield, mul); for (const e of G.infuse) if (!F.infuse.includes(e)) diff.push(['灌注', '', ELEMENT_INFO[e].name]);
    if (!best || diff.length > best.rune.diff.length) best = { slot: a, rune: { skill: now.name, host: called(app, a, h.sp), diff: diff.slice(0, 3) } };
  }
  return best;
}
export function Debut({ app }: { app: App }) {
  const s = app.store, busy = !!route.value;
  useEffect(() => {
    const due = new Map<ActiveSlot, string>(), runes = new Map<RuneSlot, string>(); let own = false, raf = 0, jobs: { at: number; f: () => void }[] = []; const T = app.engine.time;
    // 按画面时间排程：掉帧时动画变慢，镜头、名号跟着一起慢，不会各走各的
    const tick = () => { raf = 0; const now = T.value, go = jobs.filter(j => j.at <= now); jobs = jobs.filter(j => j.at > now); for (const j of go) j.f(); if (staging.peek() && !app.ctl.spotting) staging.value = false; if (jobs.length || staging.peek()) raf ||= requestAnimationFrame(tick); };
    const after = (sec: number, f: () => void) => { jobs.push({ at: T.value + sec, f }); raf ||= requestAnimationFrame(tick); }, show = (slot: ActiveSlot, sp: string, grand: boolean) => { own = true; s.emit('fx', { f: 'morph', src: s.you, slot, sp, grand }); own = false; };
    const off = s.on('fx', e => {
      if (own || e.f !== 'morph' || e.src !== s.you) return; if ((RUNE_SLOTS as readonly string[]).includes(e.slot)) { if (e.sp && route.peek()) runes.set(e.slot as RuneSlot, e.sp); else runes.delete(e.slot as RuneSlot); return; } if (!(ACTIVE_SLOTS as readonly string[]).includes(e.slot)) return;
      if (e.sp && route.peek()) due.set(e.slot as ActiveSlot, e.sp); else due.delete(e.slot as ActiveSlot);
    });
    /** 灵纹入阵；wait：排在化形特写之后 */
    const carve = (wait: number) => {
      const all = seen(), had = new Set(all[idOf()] ?? []), first = ![...had].some(x => x.startsWith('rune:')), list = [...runes].flatMap(([r, sp]) => { const g = had.has('rune:' + sp) ? null : gainOf(app, r); return g ? [{ sp, ...g }] : []; }); runes.clear(); const x = list[0]; if (!x) return;
      for (const y of list) had.add('rune:' + y.sp); setLocal('debut', { ...all, [idOf()]: [...had] });
      after(wait, () => { if (route.peek()) return; const big = first && calm(app) && !!app.ctl.spot?.(4.2, x.slot === 'wing'); if (big) { staging.value = true; if (x.slot === 'weapon') s.hotSel.value = -1; } show(x.slot, x.sp, big);
        after(big ? 2.05 : 0.5, () => { card.value = { k: nextKey(), slot: x.slot, sp: x.sp, rune: x.rune }; app.audio.ui('discover'); after(3, () => { card.value = null; }); }); });
    };
    const play = () => {
      const gear = s.ents.get(s.you)?.v.gear, list = RANK.filter(k => due.has(k) && gear?.[k] === due.get(k)).map(k => [k, due.get(k)!] as const); due.clear(); if (!list.length) return carve(0);
      const all = seen(), had = new Set(all[idOf()] ?? []), star = calm(app) ? list.find(([k, sp]) => !had.has(k + ':' + sp)) : undefined, big = !!star && !!app.ctl.spot?.(4, star[0] === 'wing');
      list.filter(x => !big || x !== star).forEach(([k, sp], i) => after(big ? 0.25 + i * 0.16 : i * 0.14, () => show(k, sp, false))); carve(big ? 5.4 : 0.9); if (!big) return;
      const [slot, sp] = star!; for (const [k, x] of list) had.add(k + ':' + x); setLocal('debut', { ...all, [idOf()]: [...had] }); staging.value = true; if (slot === 'weapon') s.hotSel.value = -1;   // 收起手里的东西，左键才是兵器
      after(0, () => show(slot, sp, true)); after(2.2, () => { if (!staging.peek()) return; s.emit('fx', { f: 'cast', src: s.you, key: slot, anim: slot === 'weapon' ? s.loadout.value?.compiled.skills.weapon?.anim ?? 'raise' : 'raise', dur: slot === 'weapon' ? 1 : 1.3 }); }); after(2.05, () => { card.value = { k: nextKey(), slot, sp }; app.audio.ui('discover'); after(3, () => { card.value = null; }); });
    };
    let was = route.peek(); const un = route.subscribe(r => { if (was && !r) after(0.12, () => { if (!route.peek()) play(); }); was = r; });
    return () => { off(); un(); cancelAnimationFrame(raf); jobs = []; staging.value = false; card.value = null; };
  }, []);
  const c = card.value, d = c && getSpecies(c.sp), f = c && d?.forms[c.slot]; if (!c || !d || !f || busy) return null;
  if (c.rune) return <div class={cx('debut carved', !staging.value && 'lite')} key={c.k} style={{ '--c': ELEMENT_INFO[d.element].color }}><div class="ink" /><div class="in"><em>{d.name}之纹，改写{AS[c.slot]}「{c.rune.host}」</em><h2>{[...d.rune.name].map((x, i) => <span key={i} style={{ animationDelay: 0.08 + i * 0.06 + 's' }}>{x}</span>)}</h2><p>{!touch.value && <Key k={c.slot === 'weapon' ? '右键' : SLOT_INFO[c.slot].key ?? ''} sm />}{c.rune.skill}{!c.rune.diff.length && <i>{d.rune.desc.split(/[。；]/)[0]}</i>}{c.rune.diff.map(([n, a, b]) => <i key={n}>{n} {a && <s>{a}</s>}<b>{b}</b></i>)}</p></div></div>;
  return <div class="debut" key={c.k} style={{ '--c': ELEMENT_INFO[d.element].color }}><div class="ink" /><div class="in"><em>{d.name}{c.slot === 'weapon' && !bladeOk(c.sp, armOf(app.store.profile.peek()?.wear)) ? '照亮' : '化作'}{AS[c.slot]}</em><h2>{[...called(app, c.slot, c.sp)].map((x, i) => <span key={i} style={{ animationDelay: 0.08 + i * 0.06 + 's' }}>{x}</span>)}</h2><p>{!touch.value && <Key k={c.slot === 'weapon' ? '右键' : SLOT_INFO[c.slot].key ?? ''} sm />}{f.skill.name}</p></div></div>;
}
