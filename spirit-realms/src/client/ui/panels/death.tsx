/** 倒地：等待救援或自行返回；坠入云海则无人可救，点一下或稍候片刻便醒来 */
import { useEffect, useState } from 'preact/hooks';
import type { App } from '../../app';
import { ItemIcon, Rays, Dots, Btn, cx } from '../kit';
export function DeathPanel({ app }: { app: App; data?: any; close: () => void }) {
  const s = app.store, left = s.vit.value?.downed ?? 0, realm = !!s.realm.value, [fell] = useState(() => !!s.vit.peek()?.fell), mates = fell ? [] : s.party.value.filter(p => p.id !== s.you && !p.downed && p.world === s.world.value?.key), [t0] = useState(() => performance.now()), [ok, set] = useState(false), full = mates.length ? 20 : 3;
  useEffect(() => { const t = setTimeout(() => set(true), 1100); return () => clearTimeout(t); }, [t0]);
  return <div class="sh-result death on"><Rays /><Dots /><ItemIcon id="iceheart" size={112} /><h1>{[...(realm ? '灵息将散' : fell ? '坠入云海' : '力竭倒地')].map((c, i) => <span key={i} style={{ animationDelay: i * 0.12 + 's' }}>{c}</span>)}</h1>
    <p>{s.attaching.value ? '在院子里醒来，手上的灵兽和摆好的家什都会保留。' : realm ? (mates.length ? '若来不及相救，' : '') + '灵囊中保险格以外的一切都会留在秘境，上阵灵兽也会受灵伤。' : `${fell ? '脚下一空，云海没过了头顶。' : mates.length ? '若来不及相救，' : ''}你会在床榻或星门旁醒来。行囊与灵兽都在，只遗落一成灵玉。`}</p>
    <div class="count"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="44" class="k" stroke-dasharray={`${Math.min(1, left / full) * 276.5} 276.5`} /></svg><b>{Math.ceil(left)}</b></div>
    {mates.length ? <p class="good">{mates.map(m => m.name).join('、')} 仍在附近，正在等待救援……</p> : null}
    <div class={cx('acts', ok && 'show')}><Btn kind="pri" onClick={() => app.send({ c: 'respawn' })}>{mates.length ? '放弃等待，' : ''}{realm ? '离开秘境' : s.attaching.value ? '回院子' : '回到归处'}</Btn></div></div>;
}
