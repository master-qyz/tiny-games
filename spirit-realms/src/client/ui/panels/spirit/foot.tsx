/** 下栏：面板属性与预演变化、共鸣羁绊、合体技、差一只即成的提示 */
import type { CompiledSkill, ResonanceDef, StatKey } from '../../../../shared/types';
import { getResonance, getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO, STAT_NAME } from '../../../../shared/data/elements';
import { availableCombos } from '../../../../shared/morph/compile';
import { inkTint, BeastPic, cx, statText, tipProps } from '../../kit';
import { Ico, Key } from '../../icons';
import { touch } from '../../local';
import { nearMisses, SHEET_MODS, type Near } from './calc';
import { focusSet, page, presetName, presetUse, type Model } from './model';
import { Delta, ElDot } from './shell';

const USE: Record<'war' | 'farm' | 'trip', StatKey[]> = { war: ['crit', 'critDmg', 'cdr', 'move'], farm: ['farm', 'harvest', 'luck', 'craft'], trip: ['move', 'stamina', 'harvest', 'luck'] };
const fmt = (k: StatKey) => (v: number) => k === 'heatRes' || k === 'coldRes' ? `${v > 0 ? '+' : ''}${Math.round(v)}℃` : `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10}%`;
export function Sheets({ m, all }: { m: Model; all?: boolean }) {
  const a = m.now, b = m.next, use = USE[presetUse(presetName(m.app.store.profile.value?.preset ?? 0))], diff = m.plan ? SHEET_MODS.filter(k => Math.abs((a.mods[k] ?? 0) - (b.mods[k] ?? 0)) > 4e-4) : [], every = [...new Set([...SHEET_MODS, ...(Object.keys(b.mods) as StatKey[])])].filter(k => Math.abs(b.mods[k] ?? 0) > 4e-4 && !['atk', 'def', 'hp', 'spi'].includes(k));
  const show = all ? every : [...diff, ...use.filter(k => !diff.includes(k))].slice(0, diff.length > 4 ? 3 : 4), more = diff.length - 3;
  return <div class={cx('a-sheet', all && 'all')} {...(all || touch.value ? {} : tipProps(() => <div><h4>全部加成</h4>{every.map(k => <div key={k}>{statText(k, b.mods[k]!)}</div>)}{!every.length && '尚无加成'}</div>))}>
    {([['生命', 'hp'], ['攻击', 'atk'], ['防御', 'def'], ['灵力', 'spi']] as const).map(([n, k]) => <span key={k} class="main"><small>{n}</small><Delta a={m.plan ? a[k] : undefined} b={b[k]} /></span>)}
    {show.map(k => <span key={k}><small>{STAT_NAME[k]}</small><Delta a={m.plan ? a.mods[k] ?? 0 : undefined} b={b.mods[k] ?? 0} f={fmt(k)} low={k === 'dmgTaken'} /></span>)}{more > 1 && !all && <span class="more"><small>另有</small>{more} 项</span>}
  </div>;
}
export const resMark = (r: ResonanceDef, size = 20) => r.kind === 'element' && r.need.element ? <ElDot el={r.need.element} size={size} /> : r.kind === 'family' ? <i class="f-dot fam" style={{ '--c': FAMILY_INFO[r.need.family!].color, width: size, height: size, fontSize: size * 0.6 }}>{FAMILY_INFO[r.need.family!].name[0]}</i> : r.kind === 'element' ? <i class="f-dot all" style={{ width: size, height: size }} /> : <span class="f-pair">{r.need.species!.map(s => <BeastPic key={s} sp={s} size={size + 4} />)}</span>;
const Tip = ({ r, extra }: { r: ResonanceDef; extra?: string }) => <div><h4 style={{ color: r.need.element ? inkTint(ELEMENT_INFO[r.need.element].color) : 'var(--gold)' }}>{r.name}</h4>{extra && <div class="gold">{extra}</div>}<div>{r.desc}</div>{r.life && <div class="good">{r.life}</div>}{r.combo && <div>合体技「{r.combo.name}」：{r.combo.desc}</div>}</div>;
const needText = (n: Near) => n.def.kind === 'bond' ? getSpecies(n.sp!)?.name ?? '' : n.def.need.element ? ELEMENT_INFO[n.def.need.element].name + '系' : n.def.kind === 'family' ? FAMILY_INFO[n.def.need.family!].name : '缺的那一系';
export function Bonds({ m, full }: { m: Model; full?: boolean }) {
  const now = new Set(m.now.c.resonances.map(r => r.id)), next = m.next.c.resonances, nid = new Set(next.map(r => r.id)), lost = m.plan ? m.now.c.resonances.filter(r => !nid.has(r.id)) : [], near = m.plan ? [] : nearMisses(m.beasts, m.lo).slice(0, full ? 14 : 5), combos = availableCombos(m.beasts, m.nlo), c = m.next.c.combo;
  const go = (n: Near) => { if (!n.owned.length) return; focusSet.value = { name: n.def.name, uids: n.owned.map(b => b.uid) }; page.value = 'list'; };
  return <div class={cx('a-bonds', full && 'full')}>
    {c && <Combo m={m} c={c} many={combos.length > 1} next={() => { const i = combos.findIndex(x => x.skill.name === c.name); m.app.send({ c: 'combo', id: combos[(i + 1) % combos.length].id }); m.app.audio.ui('click'); }} full={full} />}
    {next.map(r => { const d = getResonance(r.id); if (!d) return null; const add = !!m.plan && !now.has(r.id); return <span key={r.id} class={cx('a-res', add && 'add', d.kind)} {...(full ? {} : tipProps(() => <Tip r={d} />))}>{resMark(d)}<b>{d.name}</b>{full && <em>{d.desc}{d.life}</em>}</span>; })}
    {lost.map(r => { const d = getResonance(r.id)!; return <span key={r.id} class="a-res del">{resMark(d)}<b>{d.name}</b></span>; })}
    {!next.length && !lost.length && <span class="mute">同元素或同家族的灵兽凑足两只，便会生出共鸣。</span>}
    {near.length > 0 && <span class="a-near-h">只差一位</span>}
    {near.map(n => <button key={n.def.id} class={cx('a-res near', !n.owned.length && 'far')} onClick={() => go(n)} {...(full ? {} : tipProps(() => <Tip r={n.def} extra={n.owned.length ? `囊中有 ${n.owned.length} 只可补上，点击查看` : '囊中尚无合适的灵兽'} />))}>{resMark(n.def)}<b>{n.def.name}</b><small>＋{needText(n)}</small>{full && <em>{n.def.desc}</em>}</button>)}
  </div>;
}
function Combo({ m, c, many, next, full }: { m: Model; c: CompiledSkill; many: boolean; next: () => void; full?: boolean }) {
  const r = m.next.c.resonances.map(x => getResonance(x.id)).find(x => x?.combo?.name === c.name), d = r?.combo; void m;
  return <span class={cx('a-combo', full && 'full')} style={{ '--c': ELEMENT_INFO[c.element].color }} {...(full ? {} : tipProps(() => <div><h4 style={{ color: inkTint(ELEMENT_INFO[c.element].color) }}>{c.name}</h4><div class="mute">合体技 · {r?.name} · 冷却 {Math.round(c.cd)} 秒 · 灵力 {Math.round(c.cost)}</div><div>{d?.desc}</div><div class="good">{d?.life}</div></div>))}>{!touch.value && <Key k="Z" sm />}<b>{c.name}</b>{full && <em>{d?.desc}{d?.life}</em>}{many && <button onClick={next} aria-label="换一式合体技" title="换一式合体技"><Ico id="refresh" size={14} w={2.2} /></button>}</span>;
}
