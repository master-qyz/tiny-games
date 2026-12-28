/** 秘境裂门：择境、定阶、整备、集结 */
import { useEffect, useState } from 'preact/hooks';
import type { RiftData } from '../../../shared/protocol';
import type { RealmId } from '../../../shared/types';
import { getItem, getMutator, getRealm, getSpecies } from '../../../shared/data';
import { getLocal, setLocal } from '../../net/saves';
import { BeastPic, Btn, cx, ItemIcon, ItemTip, Panel, Page, Slot, Rays, Dots, Num, tipProps } from '../kit';
import { Ico } from '../icons';
import { mmss, TIER, toast } from '../local';
import { packable, quickOn } from '../hud/handy';
import { Chip, dur, Empty, Over, type P, Ring, useNear, useSince } from './live/core';
import { Scene } from './live/scene';

const CARRY = new Set(['eat', 'throw', 'heal', 'revive']), MUTS = ['', '一条', '一至两条', '一至两条', '两至三条', '两至三条'];
export function RiftPanel({ app, data, id, close }: P) {
  const r = data as RiftData | undefined, pref = getLocal<{ realm: string; tier: number; pvp: boolean; squad: 'team' | 'solo' }>('rift', { realm: 'tomb', tier: 1, pvp: false, squad: 'team' }), [realm, setRealm] = useState<RealmId>((r?.lobby?.realm ?? r?.stray?.realm ?? pref.realm) as RealmId), [tier, setTier] = useState(r?.stray?.tier ?? Math.min(5, pref.tier)), [pvp, setPvp] = useState(pref.pvp), [squad, setSquad] = useState<'team' | 'solo'>(pref.squad), [mine, setMine] = useState<string[] | null>(null), near = useNear(app), el = useSince(r), s = app.store;
  // 联机时别人随时可能在门前发起集结，而逐秒刷新只发给已加入的人：没加入时自己定时再问一声
  const wait = !s.solo && id !== undefined && !r?.lobby?.joined; useEffect(() => { if (!wait) return; const t = setInterval(() => app.send({ c: 'interact', id: id! }), 1500); return () => clearInterval(t); }, [wait, id]);
  useEffect(() => { setLocal('rift', { realm, tier, pvp, squad }); }, [realm, tier, pvp, squad]);
  if (!r) return <Panel title="秘境裂门" class="sh-small" width={560} onClose={close}><Empty icon="gate" title="裂隙平静">走近裂门再试一次。</Empty></Panel>;
  const L = r.lobby, st = r.stray, on = L ? L.realm : st ? st.realm : realm, tr = L ? L.tier : st ? st.tier : tier, d = getRealm(on)!, info = r.realms.find(x => x.id === on)!, prof = s.profile.value, lv = prof?.lv ?? 1, foe = r.lv[tr - 1] ?? 1, keys = r.keys, need = st ? 0 : tr, short = !L && keys < need, solo = s.solo;
  const bag = s.bag.value, quick = quickOn(app), can = quick ? packable(bag) : [], named = can.filter(id => mine ? mine.includes(id) : can.indexOf(id) < 8).slice(0, 8), pack = [...new Set(quick ? can : s.hot.value)].flatMap(id => { if (!id || !CARRY.has(getItem(id)?.use ?? '')) return []; const n = Math.max(0, ...bag.map(b => b?.id === id ? b.n : 0)); return n ? [{ id, n }] : []; }).slice(0, quick ? 48 : 8), pr = s.presets.value[prof?.preset ?? 0], team = Object.values(pr ?? {}).length, best = info.best;
  const muts = d.mutators.flatMap(m => getMutator(m) ?? []), loot = [...d.loot].filter(x => x.w > 0 && (x.minTier ?? 1) <= tr).sort((a, b) => (getItem(b.item)?.rarity ?? 0) - (getItem(a.item)?.rarity ?? 0)).slice(0, 8);
  const bring = quick ? { pack: named } : {}, pickUp = (id: string) => { if (named.includes(id)) setMine(named.filter(x => x !== id)); else if (named.length < 8) setMine([...named, id]); else toast('最多带八样', 'bad'); app.audio.ui('click'); };
  const go = () => { app.send({ c: 'realm', op: 'enter', realm: on, tier: tr, pvp, squad, ...bring }); app.audio.ui('ok'); };
  return <><Page title={st ? '流浪裂隙' : '秘境裂门'} class="p-rift sh-page" onClose={close}
    chips={<span class="sh-pill" {...tipProps(() => <ItemTip id="realmkey" />)}><ItemIcon id="realmkey" size={30} />符钥 <Num>{keys}</Num></span>}
    left={<div class="realms">{r.realms.map(x => { const lock = (!!st && st.realm !== x.id) || (!!L && L.realm !== x.id); return <button key={x.id} class={cx('rcard', on === x.id && 'act')} disabled={lock} onClick={() => setRealm(x.id)}><Scene id={x.id} dim={lock}><div class="cap"><b>{x.name}</b><em>{x.title}</em></div>{x.best > 0 && <span class="best">最深 {TIER[x.best]} 阶</span>}</Scene></button>; })}</div>}
    right={<div class="sh-prep"><div class="sh-art"><Rays /><Dots /><ItemIcon id="realmkey" size={230} /></div>
      <h2>{info.name}　{TIER[tr]}阶</h2>
      {st && <p>免符钥，约 {mmss(st.left - el)} 后弥合</p>}
      <div class="sh-card">
      <h4 class="sub">随身携带<small>{quick ? `点选要带的，各带一叠（${named.length}/8）` : '快捷栏里的食物、丹药与契符，各带一叠'}</small></h4>{pack.length ? <div class="row wrap">{pack.map(x => quick ? <button key={x.id} class={cx('carry', named.includes(x.id) && 'on')} aria-pressed={named.includes(x.id)} aria-label={getItem(x.id)?.name} onClick={() => pickUp(x.id)}><ItemIcon id={x.id} size={36} /><b class="num outline">{x.n}</b></button> : <Slot key={x.id} s={x} size={46} />)}</div> : <p class="note bad"><Ico id="bag" size={16} />{quick ? '行囊里' : '快捷栏里'}没有可带的补给。<button class="lnk" onClick={() => app.ui.open('bag')}>去行囊整备</button></p>}
      <div class="safeinfo"><span class="cells">{Array.from({ length: 6 }, (_, i) => <i key={i} class={i < (prof?.safe ?? 2) ? 'on' : ''}><Ico id="shield" size={13} /></i>)}</span><p>保险 {prof?.safe ?? 2} 格。倒下或逾时，只有保险格里的收获能带回；上阵灵兽会受灵伤，但不会失去。{(prof?.safe ?? 2) < 6 && <> 参悟「芥子锦囊」可再添几格。</>}</p></div>
      {team === 0 && <p class="note bad"><Ico id="array" size={16} />灵阵空着就闯秘境，无异于送死。</p>}
    {short && <p class="hint keyhint">符钥可在观星台打磨{near.have('crystal') ? '' : '，需备些灵晶'}；界主宝箱与流浪商人处也有。野外偶现的流浪裂隙不需符钥。</p>}
      </div></div>}
    foot={<div class={cx('launch', L && 'sh-lobby')}>{L ? <><Ring v={(L.left - el) / 10} size={48} color="var(--sun)"><b class="cd">{Math.max(0, Math.ceil(L.left - el))}</b></Ring><div class="grow"><b>{L.left - el <= 0 ? '裂门正在成形，稍候片刻' : L.joined ? '集结中，裂门即将开启' : `${L.members[0]?.name ?? '有人'}正在开启裂门`}</b><div class="mates">{L.members.map(m => <span key={m.name}><Ico id={m.squad === 'solo' ? 'sword' : 'party'} size={14} />{m.name}{L.pvp && <em>{m.squad === 'solo' ? '独行' : '结伴'}</em>}</span>)}</div></div>{L.joined ? <Btn onClick={() => app.send({ c: 'realm', op: 'abandon' })}>退出集结</Btn> : <>{L.pvp && <Btn onClick={() => { app.send({ c: 'realm', op: 'enter', squad: 'solo', ...bring }); }}>独自入局</Btn>}<Btn kind="pri" onClick={() => app.send({ c: 'realm', op: 'enter', squad: 'team', ...bring })}>同行</Btn></>}</>
      : <><div class="grow opts">{!solo && <><Chip on={pvp} title="队伍之间可互相争夺，战利品更丰" onClick={() => setPvp(!pvp)}>争锋</Chip>{pvp && <><Chip on={squad === 'team'} onClick={() => setSquad('team')}>结伴</Chip><Chip on={squad === 'solo'} onClick={() => setSquad('solo')}>独行</Chip></>}<span class="mute">{pvp ? '各队相争，夺得者得。门开后收获更丰。' : '同伴十秒内走近裂门即可同行，共闯此境。'}</span></>}{solo && <span class="mute">倒计时与集结只在联机时出现，独自一人会立刻启程。</span>}</div>
        <span class={cx('cost', short && 'bad')}><ItemIcon id="realmkey" size={30} />{st ? '免' : `${keys}/${need}`}</span><Btn kind="pri" class="big" disabled={short} onClick={go}>{short ? '符钥不足' : '踏入裂门'}</Btn></>}</div>}>
    <div class="prep">
      <p class="desc">{info.desc}</p>
      <h4 class="sub">阶位</h4><div class="tiers">{[1, 2, 3, 4, 5].map(t => <button key={t} class={cx(tr === t && 'act', r.lv[t - 1] > lv + 6 && 'hard')} disabled={(!!st || !!L) && tr !== t} onClick={() => setTier(t)}><b>{TIER[t]}</b><em>{r.lv[t - 1]} 级</em></button>)}</div>
      <p class={cx('note', foe > lv + 6 && 'bad')}><Ico id={foe > lv + 6 ? 'skull' : 'eye'} size={16} />{foe > lv + 6 ? `此阶异兽约 ${foe} 级，远在你之上，三思而行。` : `此阶异兽约 ${foe} 级，限时 ${dur(info.dur)}，词缀${MUTS[tr]}。`}</p>
      <div class="pair2"><section><h4 class="sub">可能的词缀</h4><div class="muts">{muts.map(m => <span key={m.id} class={m.good ? 'good' : ''} {...tipProps(() => <><h4 class={m.good ? 'good' : ''}>{m.name}</h4>{m.desc}</>)}>{m.name}</span>)}</div></section>
        <section><h4 class="sub">独有灵兽与珍物</h4><div class="row wrap">{info.exclusive.map(x => <span key={x} {...tipProps(() => <><h4>{getSpecies(x)?.name}</h4>只在秘境出没，常带异变。</>)}><BeastPic sp={x} size={46} dim={!s.codex.value.species[x]?.seen} /></span>)}{loot.map(x => <Slot key={x.item} s={{ id: x.item, n: 1 }} size={54} />)}</div></section></div>
    </div>
  </Page><Over /></>;
}
