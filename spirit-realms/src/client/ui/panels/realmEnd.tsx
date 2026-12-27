/** 秘境结算：逐件揭示带出之物，或清点遗失 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { RealmResult } from '../../../shared/protocol';
import { getItem, getSpecies, getTrait, getWorld } from '../../../shared/data';
import { Rays, Dots, BeastPic, Btn, cx, ItemIcon, ItemTip, rColor, tipProps } from '../kit';
import { mmss, num, TIER } from '../local';

const MUT = (id?: string) => id ? getTrait(id)?.name ?? '异变' : '';
export function RealmEndPanel({ app, data, close }: { app: App; data?: RealmResult; close: () => void }) {
  const r = data!, items = [...r.items].sort((a, b) => worth(a) - worth(b)), total = r.beasts.length + items.length, [n, set] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (n >= total) return; const next = n < r.beasts.length ? 700 : (getItem(items[n - r.beasts.length]?.id)?.rarity ?? 1) >= 4 ? 520 : Math.max(70, 240 - n * 9); const t = setTimeout(() => { set(n + 1); const d = n >= r.beasts.length ? getItem(items[n - r.beasts.length].id) : undefined; app.audio.ui(!d || d.rarity >= 4 ? 'discover' : 'coin'); box.current?.scrollTo(0, 1e6); }, n ? next : 900); return () => clearTimeout(t); }, [n]);
  const got = items.slice(0, Math.max(0, n - r.beasts.length)), sum = got.reduce((a, i) => a + worth(i), 0), shown = n >= total ? r.value : Math.min(r.value, sum), done = n >= total;
  return <div class={cx('sh-result rend on', r.ok ? 'win' : 'lose')} onClick={() => !done && set(total)}>
    <header><Rays /><Dots /><em>{getWorld(r.realm)?.name}　{TIER[r.tier]}阶</em><h1>{[...(r.ok ? '满载而归' : '秘境折戟')].map((c, i) => <span key={i} style={{ animationDelay: 0.15 + i * 0.1 + 's' }}>{c}</span>)}</h1>{r.reason && <p>{r.reason}</p>}</header>
    <div class="sum"><div><span>{r.ok ? '带出价值' : '保住价值'}</span><b class="gold">{num(shown)}</b></div><div><span>历时</span><b>{mmss(r.time)}</b></div><div><span>击破</span><b>{r.kills}</b></div><div><span>结契</span><b>{r.beasts.length}</b></div></div>
    <div class="haul scroll" ref={box}>
      {r.beasts.slice(0, n).map((b, i) => { const d = getSpecies(b.sp); return <div key={'b' + i} class="it bst" style={{ '--c': rColor(d?.rarity) }}><BeastPic sp={b.sp} size={78} /><b>{d?.name}</b>{b.mut && <em>{MUT(b.mut)}</em>}</div>; })}
      {got.map((s, i) => { const d = getItem(s.id); return <div key={i} class={cx('it', (d?.rarity ?? 1) >= 4 && 'rare')} style={{ '--c': rColor(d?.rarity) }} {...tipProps(() => <ItemTip id={s.id} q={s.q} />)}><ItemIcon id={s.id} size={76} /><b>{d?.name}</b>{s.n > 1 && <u>×{s.n}</u>}</div>; })}
      {!total && <p class="none">{r.ok ? '两手空空，却也平安归来。' : '什么也没能带出来。把最贵重的放进保险格，下次就不会这样了。'}</p>}
    </div>
    {r.lost.length > 0 && done && <div class="lost"><h4>遗落在秘境中的</h4><div class="scroll">{[...r.lost].sort((a, b) => worth(b) - worth(a)).slice(0, 24).map((s, i) => <span key={i} {...tipProps(() => <ItemTip id={s.id} q={s.q} />)}><ItemIcon id={s.id} size={26} />{getItem(s.id)?.name}{s.n > 1 && ' ×' + s.n}</span>)}{r.lost.length > 24 && <span>……等 {r.lost.length} 件</span>}</div></div>}
    <footer>{done ? <Btn kind="pri" onClick={close}>收好行囊</Btn> : <span class="mute">点击画面全部揭示</span>}</footer>
  </div>;
}
const worth = (s: { id: string; n: number; q?: number }) => (getItem(s.id)?.value ?? 0) * s.n;
