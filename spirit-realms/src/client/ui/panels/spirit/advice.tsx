/** 一键搭配：战斗 / 农耕两套推荐，附逐位理由与属性变化，确认后才布阵 */
import { useEffect, useState } from 'preact/hooks';
import type { LoadoutSlot } from '../../../../shared/types';
import { LOADOUT_SLOTS } from '../../../../shared/types';
import { getResonance } from '../../../../shared/data';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { BeastPic, Btn, cx } from '../../kit';
import { toast } from '../../local';
import { sheetOf, slotOf, type Sheet } from './calc';
import { hover, type Model } from './model';
import { advise, type Advice, type Mode } from './recommend';
import { resMark } from './foot';
import { Delta, Head, pct, Seal } from './shell';

const TITLE: Record<Mode, [string, string]> = { war: ['征伐之阵', '以本命、输出与护身为先'], farm: ['稼穑之阵', '浇水、催熟、收割样样顾到'] };
export function AdviceSheet({ m, close }: { m: Model; close: () => void }) {
  const [l, set] = useState<Partial<Record<Mode, Advice>>>({}), [mode, setMode] = useState<Mode>('war');
  useEffect(() => { let on = true; (async () => { for (const k of ['war', 'farm'] as const) { const a = await advise(k, m.beasts, m.slots, m.lv, m.lo, m.realm); if (!on) return; set(x => ({ ...x, [k]: a })); } })().catch(e => { console.warn('推演', e); if (on) toast('推演失败，请再试一次', 'bad'); }); return () => { on = false; }; }, []);
  const apply = (a: Advice) => { hover.value = null; for (const s of LOADOUT_SLOTS) if (m.slots.includes(s)) { const u = a.lo[s]; if (u ? m.lo[s] !== u : m.lo[s] && !Object.values(a.lo).includes(m.lo[s]!)) m.app.send({ c: 'loadout', slot: s, uid: u ?? null }); } m.app.audio.ui('equip'); toast(`已布下${TITLE[a.mode][0]}`, 'good'); close(); };
  return <div class="a-adv" onClick={close}><div class="box" onClick={e => e.stopPropagation()} role="dialog" aria-label="推荐搭配">
    <header><h3>推荐搭配</h3><p>按你囊中现有的灵兽推演，已计入本命、灵纹、共鸣与羁绊。</p><button class="f-x" onClick={close} aria-label="关闭">×</button></header>
    <div class="tabs f-only-s">{(['war', 'farm'] as const).map(k => <button key={k} class={mode === k ? 'act' : ''} onClick={() => setMode(k)}>{TITLE[k][0]}</button>)}</div>
    <div class="cols">{(['war', 'farm'] as const).map(k => <Column key={k} m={m} a={l[k]} mode={k} off={mode !== k} apply={apply} />)}</div>
  </div></div>;
}
function Column({ m, a, mode, off, apply }: { m: Model; a?: Advice; mode: Mode; off: boolean; apply: (a: Advice) => void }) {
  const sp = (s: LoadoutSlot) => { const u = a?.lo[s]; return u ? m.by.get(u) : undefined; };
  if (!a) return <section class={cx(off && 'f-only-l')}><Title mode={mode} /><p class="mute wait">正在推演…</p></section>;
  const n: Sheet = sheetOf(m.beasts, a.lo, m.lv, m.app.store.progress.value.tech, undefined, m.app.store.profile.value?.wear), o = m.now, same = m.slots.every(s => m.lo[s] === a.lo[s]), rows: [string, number, number, (v: number) => string][] = [['生命', o.hp, n.hp, v => String(Math.round(v))], ['攻击', o.atk, n.atk, v => String(Math.round(v))], ['灵力', o.spi, n.spi, v => String(Math.round(v))], ...(mode === 'war' ? [['暴击率', o.mods.crit ?? 0, n.mods.crit ?? 0, pct]] : [['种植产量', o.mods.farm ?? 0, n.mods.farm ?? 0, pct]]) as [string, number, number, (v: number) => string][]];
  return <section class={cx(off && 'f-only-l')}><Title mode={mode} />
    <div class="line">{LOADOUT_SLOTS.filter(s => m.slots.includes(s)).map(s => { const b = sp(s); return <span key={s} class={cx(b && slotOf(m.lo, b.uid) === s && 'keep')} title={SLOT_INFO[s].full}>{b ? <BeastPic sp={b.sp} shiny={b.shiny} size={44} /> : <i class="nil" />}<Seal s={s} size={18} /></span>; })}</div>
    <div class="nums">{rows.map(([t, x, y, f]) => <span key={t}><small>{t}</small><Delta a={x} b={y} f={f} /></span>)}</div>
    <div class="why scroll"><Head>缘由</Head><ul>{a.why.map((w, i) => <li key={i}><b>{w.title}</b>{w.text}</li>)}</ul>{a.res.length > 0 && <><Head>激活共鸣</Head><div class="a-bonds">{a.res.map(id => { const r = getResonance(id)!; return <span key={id} class={cx('a-res', r.kind)}>{resMark(r)}<b>{r.name}</b></span>; })}</div></>}{a.combo && <p class="cb">可施展合体技「{a.combo}」</p>}</div>
    <Btn kind="pri" disabled={same} onClick={() => apply(a)}>{same ? '已是此阵' : '依此布阵'}</Btn>
  </section>;
}
const Title = ({ mode }: { mode: Mode }) => <div class="tt"><h4>{TITLE[mode][0]}</h4><p>{TITLE[mode][1]}</p></div>;
