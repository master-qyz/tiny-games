/** NPC 对话：立绘、逐字台词、任务接取与复命、商铺 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { SMsg } from '../../../shared/protocol';
import type { QuestDef } from '../../../shared/types';
import { getItem, getNpc, getQuest, getSpecies } from '../../../shared/data';
import { BeastPic, Btn, cx, ItemIcon, ItemTip, Page, Dots, Rays, SideTab, rColor, Slot, Stepper, tipProps } from '../kit';
import { Ico, Key } from '../icons';
import { MAX_BEASTS } from '../../../shared/constants';
import { touch } from '../local';
import { HumanStage, PlayerFace } from '../stage';
import { goalNeed } from '../hud/mapdata';

type Msg = Extract<SMsg, { m: 'dialog' }>;
const TAG = { ready: '复命', new: '委托', active: '进行中' } as const;
export function Rewards({ q }: { q: QuestDef }) { const r = q.rewards; return <div class="rew sh-rew">{r.xp ? <span><Ico id="star" />历练 <b>{r.xp}</b></span> : null}{r.insight ? <span><Ico id="bolt" />悟性 <b>{r.insight}</b></span> : null}{r.jade ? <span><Ico id="coin" />灵玉 <b>{r.jade}</b></span> : null}{r.items?.map(i => <span key={i.id} {...tipProps(() => <ItemTip id={i.id} />)}><ItemIcon id={i.id} size={26} />{getItem(i.id)?.name} <b>×{i.n}</b></span>)}{r.beast && <span><BeastPic sp={r.beast.sp} size={34} />{getSpecies(r.beast.sp)?.name} <b>Lv.{r.beast.lv}</b></span>}</div>; }
/** 逐字显示，按真实时间推进（掉帧也不拖慢）；点击立即显示全句 */
function useTyped(text: string): [string, boolean, () => void] { const cs = useMemo(() => [...text], [text]), [n, set] = useState(0); useEffect(() => { set(0); const at = performance.now(), t = setInterval(() => { const k = Math.min(cs.length, Math.ceil((performance.now() - at) / 26)); set(v => Math.max(v, k)); if (k >= cs.length) clearInterval(t); }, 26); return () => clearInterval(t); }, [text]); return [cs.slice(0, n).join(''), n >= cs.length, () => set(cs.length)]; }

export function DialogPanel({ app, data, id, close }: { app: App; data?: Msg; id?: number; close: () => void }) {
  const m = data!, npc = getNpc(m.npc), [i, setI] = useState(0), [pick, setPick] = useState<string | null>(null), [shop, setShop] = useState(false), q = pick ? getQuest(pick) : undefined, st = m.quests.find(x => x.id === pick)?.state, last = i >= m.lines.length - 1, line = q ? q.desc : m.lines[i] ?? '……', [shown, full, skip] = useTyped(line);
  const prog = app.store.quests.value.active.find(x => x.id === pick), next = () => { if (!full) return skip(); if (!q && !last) setI(i + 1); }, ask = (op: 'accept' | 'submit') => { app.send({ c: 'quest', op, id: q!.id }); app.audio.ui('ok'); setPick(null); setTimeout(() => app.send({ c: 'talk', id: id! }), 260); };
  const crowded = !!q?.rewards.beast && app.store.beasts.value.length >= MAX_BEASTS;
  const opts: { t: string; icon: string; tag?: string; f: () => void; cls?: string }[] = q ? [...(st === 'new' ? [{ t: '应下此事', icon: 'talk', cls: 'pri', f: () => ask('accept') }] : st === 'ready' ? [crowded ? { t: '灵兽囊已满，先去放生一只', icon: 'talk', f: () => app.ui.open('beasts') } : { t: '交付复命', icon: 'talk', cls: 'pri', f: () => ask('submit') }] : []), { t: st === 'new' ? '容我想想' : '我再去看看', icon: 'back', f: () => setPick(null) }]
    : [...m.quests.map(x => ({ t: getQuest(x.id)?.name ?? x.id, icon: 'quests', tag: TAG[x.state], cls: x.state, f: () => setPick(x.id) })), ...(m.shop ? [{ t: '看看货物', icon: 'shop', f: () => setShop(true) }] : []), { t: '告辞', icon: 'back', f: close }], ready = full && (!!q || last);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (shop) return; if (e.code === 'KeyF' || e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (!ready) next(); else if (opts.length === 1) opts[0].f(); } else if (/^Digit[1-9]$/.test(e.code) && ready) { opts[+e.code[5] - 1]?.f(); e.stopImmediatePropagation(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); });
  useEffect(() => { if (!npc) close(); }, [npc]); if (!npc) return null; if (shop) return <Shop app={app} id={id!} npc={m.npc} close={() => setShop(false)} />;
  return <div class="talk sh-talk on"><div class="shade" onClick={next}><Dots /><Rays /></div>
    <HumanStage class="port" look={{ hue: npc.look.hue, hair: 0, skin: 0, robe: 0 }} npc={npc.id} bust turn={0.28} />
    <div class="say" onClick={next}><div class="nm"><b>{npc.name}</b><span>{npc.title}</span></div>
      <p>{shown}{!full && <i class="cur" />}</p>
      {q && full && <div class="qd"><h4>{q.name}</h4><ul>{q.goals.map((g, j) => { const n = goalNeed(g.g), v = st === 'ready' ? n : Math.min(n, prog?.prog[j] ?? 0); return <li key={j} class={cx(v >= n && st !== 'new' && 'ok')}>{g.text}{(n > 1 || st !== 'new') && <b>{st === 'new' ? `×${n}` : `${v}/${n}`}</b>}</li>; })}</ul><Rewards q={q} /></div>}
      {!ready && <span class="more">{touch.value ? '轻点继续' : <><Key k="F" sm />继续</>}</span>}</div>
    {ready && <div class="opts"><PlayerFace look={app.store.profile.value?.look} />{opts.map((o, j) => <button key={o.t + j} class={cx(o.cls)} onClick={o.f}>{!touch.value && <em>{j + 1}</em>}<Ico id={o.icon} size={18} /><span>{o.t}</span>{o.tag && <u>{o.tag}</u>}</button>)}</div>}
  </div>;
}

// ───── 商铺 ─────
function Shop({ app, id, npc, close }: { app: App; id: number; npc: string; close: () => void }) {
  const s = app.store, d = getNpc(npc)!, [tab, setTab] = useState<'buy' | 'sell'>('buy'), [sel, setSel] = useState<string | null>(d.shop?.sell[0]?.id ?? null), [n, setN] = useState(1), jade = s.profile.value?.jade ?? 0, bag = s.bag.value, have = (x: string) => bag.reduce((a, b) => a + (b?.id === x ? b.n : 0), 0);
  const mine = [...new Set(bag.flatMap(b => b && (getItem(b.id)?.value ?? 0) > 0 && !precious(b.id) ? [b.id] : []))], list = tab === 'buy' ? d.shop!.sell : mine.map(x => ({ id: x, price: getItem(x)!.value })), cur = list.find(x => x.id === sel), it = cur && getItem(cur.id), max = cur ? tab === 'buy' ? Math.max(1, Math.min(99, Math.floor(jade / cur.price))) : have(cur.id) : 1, k = Math.min(n, max), poor = !!cur && tab === 'buy' && jade < cur.price * k;
  const go = () => { app.send({ c: 'shop', id, op: tab, item: cur!.id, n: k }); setN(1); };
  return <Page title={d.name + '的货担'} class="sh-page sh-shop shop" onClose={close}
    chips={<span class="sh-pill"><Ico id="coin" />{jade} 灵玉</span>}
    left={(['buy','sell'] as const).map(t => <SideTab key={t} icon={<ItemIcon id={t === 'buy' ? 'berry' : 'pearl'} size={48} />} active={tab === t} onClick={() => { setTab(t); setSel(t === 'buy' ? d.shop!.sell[0]?.id : mine[0] ?? null); setN(1); }}>{t === 'buy' ? '购入' : '售出'}</SideTab>)}
    right={it ? <div class="deal" key={it.id}><div class="sh-art"><Rays /><Dots /><ItemIcon id={it.id} size={240} /></div>
      <div class="sh-card"><ItemTip id={it.id} /><p class="mute">行囊中已有 {have(it.id)}</p></div></div> : <div class="sh-art"><Rays /><BeastPic sp="mossbun" size={240} /></div>}
    foot={it && <><div class="row wrap"><Stepper v={k} set={setN} max={max} /><p class="tot">共 <b class={cx(poor && 'bad')}>{cur!.price * k}</b> 灵玉</p></div>
      <Btn kind="pri" disabled={poor} onClick={go}>{poor ? '灵玉不足' : tab === 'buy' ? '买下' : '卖出'}</Btn></>}>
    <div class="goods">{list.map(x => { const i = getItem(x.id); return <button key={x.id} class={cx(sel === x.id && 'act', tab === 'buy' && jade < x.price && 'poor')} onClick={() => { setSel(x.id); setN(1); }}><Slot s={{ id: x.id, n: 1 }} size={64} /><span style={{ color: rColor(i?.rarity) }}>{i?.name}</span><b>{x.price}</b>{tab === 'sell' && <em>持有 {have(x.id)}</em>}</button>; })}{!list.length && <p class="mute">行囊里没有可以出手的东西。</p>}</div>
  </Page>;
}
const precious = (id: string) => id.startsWith('core_') || id === 'netherpass';
