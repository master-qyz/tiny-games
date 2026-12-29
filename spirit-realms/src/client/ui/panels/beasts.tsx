/** 灵兽囊：左筛选 / 中名册 / 右照料与幻化。灵纹刻印也在此完成 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import type { ActiveSlot, BeastInst, ItemStack, Loadout, LoadoutSlot, SpeciesDef, Talents } from '../../../shared/types';
import { ACTIVE_SLOTS } from '../../../shared/types';
import { getBuilding, getItem, getSpecies, getTrait } from '../../../shared/data';
import { SLOT_INFO } from '../../../shared/data/elements';
import { MAX_BEASTS } from '../../../shared/constants';
import { beastStats, MASTERY_NEED, masteryRank } from '../../../shared/formulas';
import { describeStats } from '../../../shared/morph/compile';
import { Page, Num, BeastPic, beastName, Btn, confirmAsk, cx, ElTag, FamTag, ItemIcon, ItemTip, promptAsk, rColor, RarTag, tipProps } from '../kit';
import { Ico } from '../icons';
import { mmss, toast } from '../local';
import { beastXpNeed, isActive, slotOf, unfit } from './spirit/calc';
import { blank, Filters, sift, talSum } from './spirit/filter';
import { equip, presetName } from './spirit/model';
import { elPaint, Hero, SpiritNav, FormRow, Memo, Pasture, RideCard, RuneCard, slotName, UltCard, Works } from './spirit/info';
import { ROLE } from './spirit/ring';
import { BeastStage } from './spirit/stage';
import { Head, Seal } from './spirit/shell';
import './array.css';
import './spirit/beasts.css';

type P = { app: App; data?: { uid?: string; mode?: 'seal'; item?: string }; id?: number; close: () => void };
const picked = signal(''), filter = signal(blank('lv'));
const TAL: [keyof Talents, string][] = [['hp', '生命'], ['atk', '攻击'], ['def', '防御'], ['spi', '灵力']];
/** 资质评语 */
const grade = (n: number) => n >= 90 ? '绝世' : n >= 75 ? '出众' : n >= 50 ? '中上' : n >= 30 ? '寻常' : '平平';
/** 本次游戏内的抚摸时刻：模拟层每分钟只受理一次，在此提前说明 */
const petted = new Map<string, number>();

interface Ctx { app: App; beasts: BeastInst[]; by: Map<string, BeastInst>; lo: Loadout; presets: Loadout[]; preset: number; slots: LoadoutSlot[]; realm: boolean; bag: (ItemStack | null)[]; seal: string; setSeal: (id: string) => void }
export function BeastsPanel({ app, data, close }: P) {
  const s = app.store, prof = s.profile.value, beasts = s.beasts.value, presets = s.presets.value, preset = prof?.preset ?? 0, lo = presets[preset] ?? {}, realm = !!s.realm.value;
  const [seal, setSeal] = useState(data?.mode === 'seal' ? data.item ?? '' : '');
  const by = useMemo(() => new Map(beasts.map(b => [b.uid, b])), [beasts]), used = useMemo(() => new Set(presets.flatMap(l => Object.values(l ?? {}))), [presets]);
  useEffect(() => { if (data?.uid || seal) filter.value = blank(filter.value.sort); if (data?.uid) picked.value = data.uid; }, []);
  const l = sift(beasts, filter.value, used), cur = l.find(b => b.uid === picked.value) ?? l.find(b => b.uid === lo.weapon) ?? l[0];
  const c: Ctx = { app, beasts, by, lo, presets, preset, slots: s.loadout.value?.slots ?? ['weapon', 'f1'], realm, bag: s.realm.value?.bag ?? s.bag.value, seal, setSeal };
  const sealed = seal ? getSpecies(getItem(seal)?.seal?.species ?? '') : undefined, pick = (b: BeastInst) => { picked.value = b.uid; setJoy(0); setTray(''); app.audio.ui('click'); };
  const wounded = beasts.filter(b => (b.wound ?? 0) > 0).length;
  const left = sealed ? <div class="b-seal"><ItemIcon id={seal} size={42} /><div><b>刻印「{sealed.rune.name}」</b><p>{sealed.rune.desc}</p></div><button class="f-x" onClick={() => setSeal('')} aria-label="不刻了"><Ico id="close" size={18} /></button></div> : <Filters f={filter} sorts={['lv', 'rare', 'tal', 'bond', 'no']} search states count={`${l.length === beasts.length ? '' : l.length + ' / '}${beasts.length} 只`} />;
  const list = <div class="b-grid">{l.map(b => <Card key={b.uid} b={b} on={cur?.uid === b.uid} at={slotOf(lo, b.uid)} other={used.has(b.uid)} no={sealed && (b.sp === sealed.id ? '本就是它' : b.rune2 === sealed.id ? '已刻过' : '')} pick={pick} />)}
      {!l.length && <div class="b-nil"><p>{beasts.length ? '没有合乎条件的灵兽。' : '囊中尚无灵兽。'}</p><p class="mute">{beasts.length ? '换个条件，或清除筛选再看。' : '野外遇见灵兽，先打到血条过半，出现「收服」就投出契符；喂它爱吃的东西直到亲近，也能结缘。'}</p></div>}</div>
  const [joy, setJoy] = useState(0), [tray, setTray] = useState('');
  const pet = (b: BeastInst) => { const now = Date.now(), left = 60 - (now - (petted.get(b.uid) ?? 0)) / 1000; setJoy(n => n + 1); if (left > 0) { toast(`${beastName(b)} 还沉浸在方才的抚摸里`); return; } petted.set(b.uid, now); app.send({ c: 'beast', op: 'pet', uid: b.uid }); app.audio.ui('ok'); };
  const cap = <span class="sr-pill"><Ico id="paw" /><Num>{beasts.length} / {MAX_BEASTS}</Num></span>;
  return <Page class="sr p-beasts" title="灵兽" onClose={close} left={left} chips={cap} tabs={<SpiritNav app={app} page="beasts" />}
    style={{ '--pc': cur ? elPaint[getSpecies(cur.sp)!.element] : 'var(--mint)' }}
    right={cur ? <Body key={cur.uid + ':' + seal} c={c} b={cur} joy={joy} pet={() => pet(cur)} /> :
      <Hero art={<ItemIcon id="talisman1" size={260} />} title={beasts.length ? '没有合乎条件的灵兽' : '尚无灵兽相伴'}><p>与灵兽结契之后，便能在这里照料它、看清它的四种幻化。</p></Hero>}
    foot={cur ? seal ? <Engrave c={c} b={cur} d={getSpecies(cur.sp)!} /> : <Actions c={c} b={cur} pet={() => pet(cur)} fed={() => setJoy(n => n+1)} tray={tray === cur.uid} toggle={() => setTray(tray === cur.uid ? '' : cur.uid)} /> : beasts.length
      ? <Btn kind="pri" onClick={() => { filter.value = blank(filter.value.sort); }}>清除筛选</Btn>
      : <Btn kind="pri" onClick={() => app.ui.open('codex')}>看图鉴里的线索</Btn>}>
    {wounded > 0 && <button class="f-lnk bad" onClick={() => { filter.value = { ...blank(filter.value.sort), st: 'wound' }; }}>{wounded} 只有灵伤</button>}{list}
  </Page>;
}
/** 格中一只：阵位朱印、伤病与驻守一眼可见 */
function Card({ b, on, at, other, no, pick }: { b: BeastInst; on: boolean; at?: LoadoutSlot; other: boolean; no?: string; pick: (b: BeastInst) => void }) {
  const d = getSpecies(b.sp); if (!d) return null; const bad = unfit(b), rank = masteryRank(b.mastery), low = !bad && b.hunger < 20;
  return <Memo k={[b.sp, b.nick, b.lv, b.shiny, b.mut, b.rune2, on, at, other, no, bad, rank, low].join('|')}>{() => <button class={cx('b-card', on && 'act', (bad || no) && 'dim')} style={{ '--c': 'var(--r' + d.rarity + ')' }} aria-pressed={on} onClick={() => pick(b)}>
    <span class="pic"><BeastPic sp={b.sp} shiny={b.shiny} size={108} />{at ? <Seal s={at} size={20} /> : other && <i class="ot" title="在别的阵谱中">阵</i>}<span class="lv">{b.lv}</span>{(no || bad || low) && <span class={cx('st', bad === '灵伤' && 'red')}>{no || bad || '饥饿'}</span>}</span>
    <b>{beastName(b)}</b><small>{b.shiny && <em>异色</em>}{b.mut && <em class="mu">异变</em>}{rank > 1 && <em>{rank === 3 ? '三阶' : '二阶'}</em>}{b.rune2 && <em class="ki">传承</em>}</small>
  </button>}</Memo>;
}

// ───────── 展台与照料 ─────────
function Body({ c, b, joy, pet }: { c: Ctx; b: BeastInst; joy: number; pet: () => void }) {
  const { app } = c, d = getSpecies(b.sp)!, wound = (b.wound ?? 0) > 0;
  const rename = () => promptAsk(`为${d.name}取个名字（至多十字，留空则用本名）`, b.nick ?? '', v => { app.send({ c: 'beast', op: 'rename', uid: b.uid, arg: v }); });
  return <>
    <Hero art={<BeastStage sp={b.sp} shiny={b.shiny} mut={b.mut} beat={joy} onPoke={pet} />}
      title={<>{beastName(b)}<button onClick={rename} aria-label="改名" title="改名"><Ico id="edit" /></button></>} badge={<Num class="sr-big">Lv.{b.lv}</Num>}>
      <div class="tags"><ElTag el={d.element} />{d.element2 && <ElTag el={d.element2} />}<FamTag f={d.family} /><RarTag r={d.rarity} /><span class="tag">{b.sex ? '雄' : '雌'}</span>{b.shiny && <span class="tag gold">异色</span>}{b.gen > 0 && <span class="tag mute">第 {b.gen + 1} 代</span>}</div>
    </Hero>
    {c.seal && <div class="sr-panel"><p>为{beastName(b)}刻入「{getSpecies(getItem(c.seal)?.seal?.species ?? '')?.rune.name}」</p>天生 · {d.rune.name}　传承 · {getSpecies(b.rune2 ?? '')?.rune.name ?? '空'}<p>在纹位或纹柱上，两道灵纹一同生效；放在主位则用不上。</p></div>}
      <div class="b-care"><Meter n="亲密" v={b.bond} c="#e88aa0" tip={`随抚摸、喂食与并肩作战增长，使面板至多提高 10%（现为 ${Math.round(b.bond) / 10}%）。`} /><Meter n="饱食" v={b.hunger} c="#e6bd63" tip="随阵出战会慢慢消耗。低于 20 时心情下滑。" /><Meter n="心情" v={b.mood} c="#74d3a4" tip="影响驻守与牧场的产出，心情够好方能繁育。" />{wound ? <span class="mt bad"><small>灵伤<em>{mmss(b.wound!)}</em></small><div class="bar"><i style={{ background: 'var(--hp)', transform: `scaleX(${Math.min(1, b.wound! / 600)})` }} /></div></span> : <Meter n="气血" v={b.hp * 100} c="var(--hp)" tip="随行时受伤会减少，歇息或进食便慢慢恢复。" />}</div>
    <Sheet c={c} b={b} />
  </>;
}
function Growth({ c, b }: { c: Ctx; b: BeastInst }) {
  const { app } = c, d = getSpecies(b.sp)!, st = beastStats(b, d), need = beastXpNeed(b.lv), cap = Math.min(60, (app.store.profile.value?.lv ?? 1) + 3);
  return <div class="sr-panel">
      <p>{b.nick && <b>{d.name}　</b>}{d.title}</p><Where c={c} b={b} />
      <div class="b-xp"><b>{b.lv}<small>级</small></b><div class="grow"><div class="bar"><i style={{ background: 'var(--pc)', transform: `scaleX(${Math.min(1, b.xp / need)})` }} /></div><span class="mute">{b.lv >= cap ? (cap >= 60 ? '已至化境' : `已达上限，待你升至 ${cap - 2} 级再长`) : `经验 ${Math.floor(b.xp)} / ${need}`}</span></div>
        <div class="b-pow">{TAL.map(([k, n]) => <span key={k}><small>{n}</small><b>{Math.round(st[k])}</b></span>)}</div></div>
    </div>;
}
function Actions({ c, b, tray, toggle, pet, fed }: { c: Ctx; b: BeastInst; tray: boolean; toggle: () => void; pet: () => void; fed: () => void }) {
  const { app } = c, d = getSpecies(b.sp)!, wound = (b.wound ?? 0) > 0;
  const salve = c.bag.reduce((n, x) => n + (x && getItem(x.id)?.use === 'heal' ? x.n : 0), 0), heal = () => { const it = c.bag.find(x => x && getItem(x.id)?.use === 'heal'); if (it) { app.send({ c: 'beast', op: 'heal', uid: b.uid, arg: it.id }); app.audio.ui('ok'); fed(); } };
  return <>{tray && <div class="b-pop"><Tray c={c} b={b} d={d} fed={fed} /></div>}
      <div class="b-acts">{wound ? <Btn kind="pri" onClick={heal} disabled={!salve} title={salve ? '' : '可在丹炉炼制灵愈膏，或去医馆'}>{salve ? `敷灵愈膏（${salve}）` : '缺灵愈膏'}</Btn> : <Btn kind="pri" disabled={!!unfit(b)} title={unfit(b) ? '先将它召回，方能上阵' : ''} onClick={() => app.ui.open('array', { uid: b.uid })}><Ico id="array" />{slotOf(c.lo, b.uid) ? '在灵阵中查看' : '编入灵阵'}</Btn>}
        <Btn onClick={() => toggle()} class={tray ? 'on-b' : ''}>喂食</Btn><Btn onClick={pet}>抚摸</Btn><span class="sp" /><Btn kind="red" onClick={() => release(c, b, d)}>放生</Btn></div>
  </>;
}
const Meter = ({ n, v, c, tip }: { n: string; v: number; c: string; tip: string }) => <span class={cx('mt', v < 20 && 'low')} {...tipProps(() => <div><h4>{n} {Math.round(v)}</h4>{tip}</div>)}><small>{n}<em>{Math.round(v)}</em></small><div class="bar"><i style={{ background: c, transform: `scaleX(${Math.min(1, v / 100)})` }} /></div></span>;
/** 喂食：只列出它肯吃的，最爱在前 */
function Tray({ c, b, d, fed }: { c: Ctx; b: BeastInst; d: SpeciesDef; fed: () => void }) {
  const m = new Map<string, number>(); for (const x of c.bag) if (x) m.set(x.id, (m.get(x.id) ?? 0) + x.n);
  const l = [...m].map(([id, n]) => { const it = getItem(id), like = d.ranch.likes.includes(id) || id === 'feed_royal'; return { id, n, it, like, v: it?.feed?.value ?? it?.food?.hunger ?? 20, ok: like || (!!it?.feed && d.ranch.feed.includes(it.feed.tag)) }; }).filter(x => x.it && x.ok).sort((x, y) => +y.like - +x.like || x.it!.value - y.it!.value), full = b.hunger >= 98;
  return <div class="b-tray">{l.length ? <div class="its">{l.map(x => <button key={x.id} class={cx(x.like && 'like')} disabled={full && !x.like} onClick={() => { c.app.send({ c: 'beast', op: 'feed', uid: b.uid, arg: x.id }); c.app.audio.ui('ok'); fed(); }} {...tipProps(() => <ItemTip id={x.id} extra={<div class="good">喂食：饱食 +{x.v}　亲密 +{x.like ? 3 : 1}{x.like ? '　它的最爱' : ''}</div>} />)}><ItemIcon id={x.id} size={34} /><span>{x.n}</span>{x.like && <i>爱</i>}</button>)}</div> : <p class="mute">背包里没有它肯吃的东西。</p>}{full && l.length > 0 && <p class="mute">它已经吃饱了，只肯再尝尝最爱的。</p>}<Pasture d={d} /></div>;
}
/** 它此刻在哪儿 */
function Where({ c, b }: { c: Ctx; b: BeastInst }) {
  const { app } = c, at = b.at.startsWith('bld:') ? b.at.slice(4) : '', rows = c.presets.flatMap((l, i) => { const s = l && slotOf(l, b.uid); return s ? [{ i, s }] : []; });
  const post = at ? [...app.store.ents.values()].find(e => e.v.k === 'bld' && e.v.data?.uid === at) : undefined, bd = post && getBuilding(post.v.def ?? ''), me = app.store.me, far = post ? Math.hypot(post.v.x - me.x, post.v.z - me.z) : 0, ranch = bd?.func.t === 'ranch';
  return <div class="b-at">{at ? <span><Ico id="home" size={15} />{bd ? <>{ranch ? '放养于' : '驻守'}{bd.name}</> : '在远处的基地驻守'}{post && (far < 6.5 ? <button class="f-lnk act" onClick={() => { app.send({ c: 'station', bld: post.id, uid: ranch ? b.uid : null }); app.audio.ui('click'); }}>召回</button> : <em>{Math.round(far)} 米外，走近可召回</em>)}</span> : null}
    {rows.map(({ i, s }) => <button key={i} class={cx('r', i === c.preset && 'act')} onClick={() => { if (i === c.preset) app.ui.open('array', { uid: b.uid }); }} disabled={i !== c.preset} title={i === c.preset ? '去灵阵' : '在另一套阵谱中'}><Seal s={s} size={18} />{presetName(i)}阵 · {isActive(s) ? SLOT_INFO[s].name + '位' : s === 'core' ? '坐骑' : s[0] === 'f' ? '随行' : SLOT_INFO[s].full.replace('灵纹 · ', '') + '之间的纹位'}</button>)}
    {!at && !rows.length && <span class="mute">在囊中歇息</span>}</div>;
}
function release(c: Ctx, b: BeastInst, d: SpeciesDef) {
  const { app } = c, no = (t: string) => { toast(t, 'bad'); app.audio.ui('error'); }; if (b.at.startsWith('bld:')) return no('它正在驻守，先将它召回'); if (c.realm) return no('秘境中不能放生'); if (c.beasts.length <= 1) return no('至少要留下一位伙伴');
  const gift = d.drops.slice(0, 2).map(q => { const it = getItem(q.item); return it && `${it.name} ×${q.n[1]}`; }).filter(Boolean).join('、'), dear = [b.shiny && '它是异色', b.mut && '它是异变', b.rune2 && `带有传承灵纹「${getSpecies(b.rune2)?.rune.name}」`, masteryRank(b.mastery) > 1 && '已经觉醒', d.rarity >= 4 && '世间罕见', c.presets.some(l => l && slotOf(l, b.uid)) && '正在你的阵谱之中'].filter(Boolean).join('、');
  confirmAsk(`放${beastName(b)}（${b.lv} 级）归山？此去不再回来。\n${dear ? `留意：${dear}。\n` : ''}临别留下：灵玉 ${4 * d.rarity + b.lv * 2}${gift ? '、' + gift : ''}`, () => { app.send({ c: 'beast', op: 'release', uid: b.uid }); app.audio.ui('click'); picked.value = ''; }, '放它走');
}

// ───────── 右栏 ─────────
function Sheet({ c, b }: { c: Ctx; b: BeastInst }) {
  const { app } = c, d = getSpecies(b.sp)!, rank = masteryRank(b.mastery), [open, setOpen] = useState<ActiveSlot | ''>(''), kin = b.rune2 ? getSpecies(b.rune2) : undefined, here = slotOf(c.lo, b.uid), mut = b.mut ? getTrait(b.mut) : undefined;
  const seals = [...new Set(c.bag.flatMap(x => x && x.id.startsWith('seal:') ? [x.id] : []))], m = { by: c.by, slots: c.slots, lo: c.lo, realm: c.realm }, k = b.mastery >= 600 ? 1 : b.mastery >= 150 ? 0.4 + (b.mastery - 150) / 450 * 0.6 : b.mastery / 150 * 0.4;
  return <div class="b-sheet d-body">

    <div class="i-forms">{ACTIVE_SLOTS.map(s => <FormRow key={s} d={d} slot={s} shiny={b.shiny} open={open === s} toggle={() => setOpen(open === s ? '' : s)} rank={rank} action={here === s ? <span class="gold">正在这一位上</span> : c.slots.includes(s) ? <Btn sm onClick={() => equip(app, m, s, b.uid)}>放入{slotName(s)}{c.lo[s] ? `，替下${beastName(c.by.get(c.lo[s]!) ?? b)}` : ''}</Btn> : <span class="mute">{slotName(s)}尚未解锁</span>} />)}</div>
    <Head right={rank < 3 ? `熟练 ${Math.floor(b.mastery)} / ${MASTERY_NEED[rank]}` : '已臻化境'}>四种幻化</Head>
    <div class="d-awk"><div class="d-rail"><i style={{ transform: `scaleX(${k})` }} /><u class={rank >= 2 ? 'on' : ''} style={{ left: '40%' }} /><u class={rank >= 3 ? 'on' : ''} style={{ left: '100%' }} /></div><p class="mute">以幻化之身施展幻技便长熟练，二阶、三阶时四种形态一同觉醒。</p></div>
    <Growth c={c} b={b} />
    <Head>变身</Head><UltCard d={d} />
    <Head>坐骑</Head><RideCard d={d} />
    <Head>灵纹</Head>
    <RuneCard r={d.rune} el={d.element} tag="天生"><button class="f-lnk" onClick={() => app.ui.open('codex', { tab: 'rune', id: d.id })}>详解</button></RuneCard>
    {kin ? <RuneCard r={kin.rune} el={kin.element} tag={`传承自${kin.name}`} /> : <p class="b-kin0">第二道灵纹还空着：育灵巢繁育可由父母传承，秘境里带出的灵纹刻印也能刻入。</p>}
    {!c.seal && seals.length > 0 && <div class="b-seals"><span class="mute">囊中刻印</span>{seals.map(x => { const q = getItem(x)!.seal!.species, no = q === b.sp || q === b.rune2; return <button key={x} disabled={no} onClick={() => { filter.value = blank(filter.value.sort); c.setSeal(x); }} {...tipProps(() => <ItemTip id={x} />)}><ItemIcon id={x} size={24} />{getSpecies(q)!.rune.name}</button>; })}</div>}
    <Head right={`合计 ${talSum(b)}，${grade(talSum(b) / 4)}`}>资质</Head>
    <div class="b-tal">{TAL.map(([t, n]) => <span key={t} class={b.tal[t] >= 90 ? 'top' : ''}><small>{n}</small><div class="bar"><i style={{ background: b.tal[t] >= 90 ? 'var(--gold)' : b.tal[t] >= 50 ? 'var(--jade)' : '#5b8577', transform: `scaleX(${b.tal[t] / 100})` }} /></div><b>{b.tal[t]}</b></span>)}</div>
    <Head>特性</Head>
    <ul class="b-trait">{mut && <li class="mut"><b>{mut.name}</b><small>异变</small>{mut.desc}</li>}{b.traits.map(t => { const q = getTrait(t); return q && <li key={t}><b style={{ color: rColor(q.rarity) }}>{q.name}</b>{q.desc}</li>; })}{!mut && !b.traits.length && <li class="mute">并无特别之处</li>}</ul>
    <Head>营生</Head><Works d={d} />
    <p class="d-stat b-role"><b>随行 · {ROLE[d.companion.role]}</b>{d.companion.desc}{Object.keys(d.companion.aura).length > 0 && <span class="good">　光环：{describeStats(d.companion.aura)}</span>}</p>
    <Pasture d={d} />
    <Head right={<button class="f-lnk" onClick={() => app.ui.open('codex', { sp: d.id })}>翻看图鉴</button>}>来历</Head><p class="d-lore mute">{d.desc}</p>
  </div>;
}
/** 刻印确认：写明得到什么、覆盖什么 */
function Engrave({ c, b, d }: { c: Ctx; b: BeastInst; d: SpeciesDef }) {
  const s = getSpecies(getItem(c.seal)?.seal?.species ?? ''), have = c.bag.reduce((n, x) => n + (x?.id === c.seal ? x.n : 0), 0); if (!s) return null; const old = b.rune2 ? getSpecies(b.rune2) : undefined, why = b.sp === s.id ? '这正是它天生的灵纹，刻入无益。' : b.rune2 === s.id ? '它已刻有同样的灵纹。' : c.realm ? '秘境中灵气紊乱，无法刻印。' : !have ? '囊中已没有这枚刻印。' : '';
  const go = () => { const f = () => { c.app.send({ c: 'beast', op: 'seal', uid: b.uid, arg: c.seal }); c.app.audio.ui('discover'); if (have <= 1) c.setSeal(''); }; old ? confirmAsk(`${beastName(b)} 现有的传承灵纹「${old.rune.name}」会被抹去，改刻「${s.rune.name}」。`, f, '改刻') : f(); };
  return <div class="b-engr">{why ? <p class="sr-panel bad">{why}</p> : <Btn kind="pri" onClick={go}>刻入{have > 1 ? `（余 ${have} 枚）` : ''}</Btn>}</div>;
}
