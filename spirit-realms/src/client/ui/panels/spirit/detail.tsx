/** 右栏：当前阵位的详情——幻技最终数值、战斗与生活说明、逐条来源、觉醒进度；纹位显示对相邻两式的改写 */
import type { ComponentChildren } from 'preact';
import type { ActiveSlot, BeastInst, CompiledSkill, LoadoutSlot, RuneSlot, WorldFx } from '../../../../shared/types';
import { RUNE_LINKS } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { bladeName } from '../../../../shared/data/blades';
import { armOf } from '../../../../shared/wear';
import { ELEMENT_INFO, SLOT_INFO, WORK_INFO } from '../../../../shared/data/elements';
import { MASTERY_NEED, masteryRank } from '../../../../shared/formulas';
import { GAIT_NAME, RIDE, rideOf } from '../../../../shared/ride';
import { adjacentRunes, compileSkillPreview, describeMod, describeStats, runeModsOf, STATUS_NAME, WORLD_NAME } from '../../../../shared/morph/compile';
import { inkTint, BeastPic, beastName, Dots, Rays, cx, ElTag, GearPic, RarTag, tipProps } from '../../kit';
import { Ico, Key } from '../../icons';
import { touch } from '../../local';
import { factsOf, isActive, isRune, lockText, roleOf, selfReactions, unfit, type Facts } from './calc';
import { choose, pinned, sel, type Model } from './model';
import { color, paint, ROLE } from './ring';
import { Delta, ElDot, Head, n1, pct, Seal } from './shell';
import { KIND } from './names';
import { ToolSoul } from '../../toolkit';
import { MORPH } from '../../../../shared/constants';
import { BladeNote } from '../live/wear';
import { ArtCard, FormNote, GAIT, RideFacts, UltGain } from './info';

const mul = (v: number) => '×' + (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
/** 生活作用量按「徒手一击」折算，分档显示 */
export function WorldChips({ w, was }: { w: WorldFx; was?: WorldFx }) {
  const l = (Object.keys(w) as (keyof WorldFx)[]).filter(k => w[k]! > 0.25).sort((a, b) => SCALE(b, w[b]!) - SCALE(a, w[a]!)).slice(0, 5); if (!l.length) return null;
  return <div class="d-life">{l.map(k => { const lv = SCALE(k, w[k]!), old = was && SCALE(k, was[k] ?? 0); return <span key={k} class={cx(old !== undefined && old !== lv && (lv > old ? 'up' : 'down'))}>{WORLD_NAME[k]}<i>{[1, 2, 3, 4, 5].map(i => <u key={i} class={i <= lv ? 'on' : ''} />)}</i></span>; })}</div>;
}
const UNIT: Partial<Record<keyof WorldFx, number>> = { water: 0.5, grow: 14, till: 1 };
const SCALE = (k: keyof WorldFx, v: number) => { const x = v / (UNIT[k] ?? 1); return x < 0.2 ? 0 : x < 2 ? 1 : x < 6 ? 2 : x < 14 ? 3 : x < 30 ? 4 : 5; };

export function Figures({ s, was, f, wf, only }: { s: CompiledSkill; was?: CompiledSkill; f: Facts; wf?: Facts; only?: boolean }) {
  const c: [string, number | undefined, number, (n: number) => string, boolean?, string?][] = [];
  if (f.mul > 0.05 || (wf?.mul ?? 0) > 0.05) c.push(['总倍率', wf?.mul, f.mul, mul]); c.push(['冷却', was?.cd, s.cd, n1, true, '秒'], ['灵力', was?.cost, s.cost, n => String(Math.round(n)), true]);
  if (f.hits > 1 || (wf?.hits ?? 0) > 1) c.push(['命中', wf?.hits, f.hits, n => String(Math.round(n)), false, '段']); if (f.area >= 1) c.push(['范围', wf?.area, f.area, n1, false, '米']); if (f.dur >= 1) c.push(['持续', wf?.dur, f.dur, n1, false, '秒']);
  if (f.heal > 0.02 || (wf?.heal ?? 0) > 0.02) c.push(['治疗', wf?.heal, f.heal, mul]); if (f.shield > 0.02 || (wf?.shield ?? 0) > 0.02) c.push(['护盾', wf?.shield, f.shield, mul]);
  const l = only ? c.filter(([, a, b, fn]) => fn(a ?? 0) !== fn(b)) : c; if (!l.length) return null;
  return <div class={cx('d-figs', only && 'only')}>{l.slice(0, 8).map(([n, a, b, fn, low, unit]) => <span key={n}><small>{n}</small><Delta a={a} b={b} f={fn} low={low} unit={unit} /></span>)}</div>;
}
export function Detail({ m }: { m: Model }) {
  const s = m.plan?.slot ?? sel.value, u = m.nlo[s], b = u ? m.by.get(u) : undefined, open = m.slots.includes(s);
  if (!open || !b) return <div class="d-body">
    <div class="d-top"><div class="d-hero" style={{ '--c': '#d9cff8' }}><Rays /><Dots />{open ? SLOT_INFO[s].name : <Ico id="lock" />}</div>
      <div><h3>{SLOT_INFO[s].full}</h3><p>{!open ? lockText(s).long : '还没有灵兽'}</p></div></div>
    <div class="d-card"><p>{roleOf(s)}</p>{s === 'core' && <p>四条腿的跑得稳，会跳的翻坎，会飞会浮的掠水滑翔，水里的游得最快。</p>}{isActive(s) ? <NearRunes m={m} s={s} /> : isRune(s) ? <p>此位连着「{SLOT_INFO[RUNE_LINKS[s][0]].name}」与「{SLOT_INFO[RUNE_LINKS[s][1]].name}」两式。</p> : null}</div>
    {s === 'weapon' && <BladeNote app={m.app} lo={m.nlo} onSwap={m.rearm} />}
    {open && <p>{!m.beasts.length ? '到野外把灵兽打到虚弱，出现「收服」就投出契符，便能与它结契。' : touch.value ? '轻点空位，选一只灵兽预演，再点「放入」。' : '悬停左侧灵兽可预演，点击定住，再点一次放入。也可直接拖到阵位上。'}</p>}</div>;
  return <div class="d-body">{isActive(s) ? <Active m={m} s={s} b={b} /> : isRune(s) ? <Rune m={m} s={s} b={b} /> : s === 'core' ? <Core m={m} b={b} /> : <Follow m={m} s={s} b={b} />}</div>;
}
function Top({ m,s,b,title,sub,pic }: { m: Model; s: LoadoutSlot; b: BeastInst; title: string; sub?: ComponentChildren; pic: ComponentChildren }) {
  const d = getSpecies(b.sp)!;
  return <div class="d-top"><div class="d-hero" style={{ '--c':isRune(s) ? paint[d.element] : color(s) }}><Rays count={26} /><Dots />{pic}
    {isActive(s) && <BeastPic sp={b.sp} shiny={b.shiny} size={110} />}</div>
    <div><h3>{title}</h3><p class="d-who"><button onClick={() => m.app.ui.open('beasts',{uid:b.uid})}>{beastName(b)}</button><b>{b.lv}级</b>
      {d.signature === s && <i class="a-tag">本命</i>}{m.plan && <i class="a-tag pv">预演</i>}</p>{sub && <p class="d-sub">{sub}</p>}</div></div>;
}
function Active({ m, s, b }: { m: Model; s: ActiveSlot; b: BeastInst }) {
  const d = getSpecies(b.sp)!, F = d.forms[s], k = m.next.c.skills[s]; if (!k) return null; const was = m.plan ? m.now.c.skills[s] : undefined, f = factsOf(k), wf = was && factsOf(was), re = selfReactions(k.element, f.infuse), hard = f.status.slice(0, 6), rank = masteryRank(b.mastery), wear = m.app.store.profile.value?.wear ?? {};
  return <>
    <Top m={m} s={s} b={b} title={s === 'weapon' ? bladeName(b.sp, armOf(wear)) : F.name} pic={<GearPic key={b.sp} defer={!!m.plan && !pinned.value} sp={b.sp} slot={s} shiny={b.shiny} size={268} wear={wear} />} />
    {s === 'weapon' && <BladeNote app={m.app} lo={m.nlo} onSwap={m.rearm} />}
    <div class="d-card">
      {was && <h3 class="d-swap"><s>{was.name}</s> → {k.name}</h3>}
      <div class={cx('d-skill', k.name.length > 4 && 'long')}>{!was && <h3>{k.name}</h3>}<span><Ico id="clock" />{was && n1(was.cd) !== n1(k.cd) && <s>{n1(was.cd)}</s>}{n1(k.cd)}</span>
        <span><Ico id="drop" />{was && was.cost !== k.cost && <s>{Math.round(was.cost)}</s>}{Math.round(k.cost)}</span>{!touch.value && <kbd>{SLOT_INFO[s].key}</kbd>}</div>
      <dl class="d-use"><dt>战</dt><dd>{F.skill.desc}</dd><dt class="life">生</dt><dd>{F.skill.life}</dd></dl>
    </div>
    <FormNote sp={b.sp} slot={s} />
    {s === 'armor' && <ArtCard sp={b.sp} />}
    <Lines m={m} s={s} k={k} was={was} />
    <Head>{KIND[s === 'weapon' ? armOf(wear) : F.kind] ?? F.kind} · {F.skill.name}<ElTag el={k.element} />{f.infuse.map(e => <ElTag key={e} el={e} />)}</Head>
    <Figures s={k} was={was} f={f} wf={wf} /><WorldChips w={f.world} was={wf?.world} />
    {(re.length > 0 || hard.length > 0 || k.hpCost || k.refund || k.ramp || k.prism) && <p class="d-extra">{re.map(r => <span key={r.id} style={{ color: inkTint(r.color) }} {...tipProps(() => <div><h4 style={{ color: inkTint(r.color) }}>{r.name}</h4>{r.desc}<div class="good">{r.life}</div></div>)}>自成反应「{r.name}」</span>)}{hard.length > 0 && <span>附带 {hard.map(x => STATUS_NAME[x]).join('、')}</span>}{k.ramp && <span>连施递增，至多 {k.ramp.max} 层</span>}{k.refund ? <span>{pct(k.refund)} 返还</span> : null}{k.prism && <span>元素轮转</span>}{k.hpCost ? <span class="bad">耗 {pct(k.hpCost)} 生命</span> : null}</p>}
    <Morph m={m} s={s} b={b} />
    <Head>此式由来</Head><p>{F.skill.name} · 此形态的本来招式，{k.lines.length} 处加持</p>
    <Head right={rank < 3 ? `熟练 ${Math.floor(b.mastery)} / ${MASTERY_NEED[rank]}` : '已臻化境'}>觉醒</Head><Awaken b={b} s={s} />
    <Head>随身之利</Head><p class="d-stat">{describeStats(F.stats)}{F.passive && <><br />{F.passive.desc}</>}</p>{s === 'weapon' && <ToolSoul b={b} />}<p class="mute d-lore">{F.desc}</p>
  </>;
}
/** 变身：它的奥义，以及变身那阵子它这一位强在哪 */
function Morph({ m, s, b }: { m: Model; s: ActiveSlot; b: BeastInst }) {
  const U = getSpecies(b.sp)!.ult, c = m.next.c.ult, lead = c?.slot === s;
  return <><Head right={touch.value ? undefined : <Key k="V" sm />}>变身 · {U.name}</Head>
    <div class="d-morph"><p>{U.desc}</p><p class="d-stat">{lead ? `由它领头：真气满了按变身键，先放这一下。` : c ? `现在由「${SLOT_INFO[c.slot].name}」位的「${getSpecies(c.lead)!.name}」领头，开场放的是它那一式。` : '四个主位放上两只灵兽就能变身。'}</p>
      <h4>变身 {MORPH.sec} 秒里，它让你</h4><UltGain u={U} slot={s} /></div></>;
}
export function Awaken({ b, s }: { b: BeastInst; s: ActiveSlot }) {
  const F = getSpecies(b.sp)!.forms[s], rank = masteryRank(b.mastery), k = b.mastery >= 600 ? 1 : b.mastery >= 150 ? 0.4 + (b.mastery - 150) / 450 * 0.6 : b.mastery / 150 * 0.4;
  return <div class="d-awk"><div class="d-rail"><i style={{ transform: `scaleX(${k})` }} /><u class={rank >= 2 ? 'on' : ''} style={{ left: '40%' }} /><u class={rank >= 3 ? 'on' : ''} style={{ left: '100%' }} /></div>{F.awaken.map((a, i) => <p key={i} class={rank >= i + 2 ? '' : 'mute'}><b>{['二阶', '三阶'][i]}</b>{a.desc}</p>)}</div>;
}
/** 逐条来源：灵纹附上灵兽头像，点击跳到该纹位；预演时标出新增与失去 */
function Lines({ m, s, k, was }: { m: Model; s: ActiveSlot; k: CompiledSkill; was?: CompiledSkill }) {
  const rs = adjacentRunes(s), rb = rs.map(r => m.nlo[r] ? m.by.get(m.nlo[r]!) : undefined);
  // 编译器按相邻纹位顺序输出主纹、传承与纹传；同名灵纹也要跳到各自的阵位。
  const occupied = rs.filter((_, i) => rb[i]); let cursor = -1;
  const old = new Set(was ? was.lines.map(l => l.from + l.text) : []);
  return <div class="d-card"><h4>受到加持</h4><ul class="d-lines">
    {k.lines.map((l, i) => { const [kind, name] = l.from.split('·'), rune = /灵纹/.test(kind) || /纹传/.test(l.from); if (kind === '灵纹') cursor++; const target = occupied[cursor], b = rune && target ? m.by.get(m.nlo[target]!) : undefined, add = was && !old.has(l.from + l.text); return <li key={i} class={cx(add && 'add')}>{b ? <button class="k pic" onClick={() => { choose(target); }} aria-label={beastName(b)}><BeastPic sp={b.sp} shiny={b.shiny} size={44} /></button> : <i class={cx('k', kind === '共鸣' && 'res', kind === '本命' && 'own')}>{LINE[kind] ?? kind[0]}</i>}<div><b>{name ? name.replace('（纹传）', '') : kind}</b>{kind === '传承灵纹' && <small>传承</small>}{/纹传/.test(l.from) && <small>纹传</small>}{l.text}</div></li>; })}
    {was && was.lines.filter(l => !k.lines.some(x => x.from + x.text === l.from + l.text)).slice(0, 4).map((l, i) => <li key={'x' + i} class="del"><i class="k">失</i><div><b>{l.from.split('·')[1] ?? l.from}</b>{l.text}</div></li>)}
    {rs.map((r, i) => !rb[i] && <li key={r} class="gap"><button class="k" onClick={() => { choose(r); }}>{m.slots.includes(r) ? '+' : <Ico id="lock" size={13} />}</button><div>{m.slots.includes(r) ? <>相邻纹位空着，<button class="f-lnk act" onClick={() => { choose(r,true); }}>去补一道灵纹</button></> : `相邻纹位未通：${lockText(r).short}`}</div></li>)}
  </ul></div>;
}
const LINE: Record<string, string> = { 本命: '★', 觉醒: '醒', 特性: '性', 异变: '异', 共鸣: '鸣', 变身: '变', 羁绊: '绊' };
function NearRunes({ m, s }: { m: Model; s: ActiveSlot }) { const l = adjacentRunes(s).map(r => m.nlo[r] && m.by.get(m.nlo[r]!)).filter(Boolean) as BeastInst[]; return l.length ? <p>相邻灵纹 {l.map(b => `「${getSpecies(b.sp)!.rune.name}」`).join('')} 正候着它。</p> : null; }

function Rune({ m, s, b }: { m: Model; s: RuneSlot; b: BeastInst }) {
  const d = getSpecies(b.sp)!, d2 = b.rune2 ? getSpecies(b.rune2) : undefined, mods = runeModsOf(b), rs = RUNE_LINKS[s];
  return <>
    <Top m={m} s={s} b={b} title={`灵纹 · ${d.rune.name}`} sub={<>同时改写「{SLOT_INFO[rs[0]].name}」与「{SLOT_INFO[rs[1]].name}」两式</>} pic={<BeastPic sp={b.sp} shiny={b.shiny} size={240} />} />
    <dl class="d-use"><dt>战</dt><dd>{d.rune.desc}</dd><dt class="life">生</dt><dd>{d.rune.life}</dd></dl>
    {d2 && <p class="d-kin"><ElDot el={d2.element} /><b>传承 · {d2.rune.name}</b>{d2.rune.desc}</p>}
    <Head>落在两式上</Head>
    {rs.map(a => { const u = m.nlo[a], h = u ? m.by.get(u) : undefined, k = m.next.c.skills[a]; if (!h || !k) return <div key={a} class="d-eff none"><Seal s={a} size={24} /><span class="mute">{m.slots.includes(a) ? `${SLOT_INFO[a].name}位还空着，灵纹无处可落` : `${SLOT_INFO[a].name}位未解锁`}</span></div>;
      // 与「抽掉这枚灵纹」的同一式比较，直接看见它带来了什么
      const o = adjacentRunes(a).filter(r => r !== s).map(r => m.nlo[r] && m.by.get(m.nlo[r]!)).filter(Boolean).map(x => runeModsOf(x as BeastInst)), off = compileSkillPreview(h, a, o, m.lv), on = compileSkillPreview(h, a, [...o, mods], m.lv), F0 = factsOf(off), F1 = factsOf(on);
      return <div key={a} class="d-eff"><button class="d-et" onClick={() => { choose(a); }}><Seal s={a} size={24} /><b>{k.name}</b><ElTag el={k.element} sm />{F1.infuse.filter(e => !F0.infuse.includes(e)).map(e => <span key={e} class="good">＋{ELEMENT_INFO[e].name}</span>)}<span class="sp" /><Ico id="flag" size={14} /></button><Figures s={on} was={off} f={F1} wf={F0} only /><WorldChips w={F1.world} was={F0.world} /></div>; })}
    <Head>纹理</Head><ul class="d-mods">{mods.map((x, i) => <li key={i}>{describeMod(x)}</li>)}</ul>
  </>;
}
function Core({ m, b }: { m: Model; b: BeastInst }) {
  const r = rideOf(b.sp);
  return <>
    <Top m={m} s="core" b={b} title={'坐骑 · ' + GAIT_NAME[r.gait]} sub={<>{touch.value ? '点骑乘键' : <Key k="H" sm />} 骑上，再按一下下来</>} pic={<BeastPic sp={b.sp} shiny={b.shiny} size={240} />} />
    <div class="d-card"><p>{GAIT[r.gait]}</p></div>
    <RideFacts sp={b.sp} />
    <p class="mute">骑着不耗体力。出招、翻滚、采集会先下来；挨重击会摔下来，过 {RIDE.ban} 秒才能再骑。秘境里骑不了。</p>
  </>;
}
function Follow({ m, s, b }: { m: Model; s: LoadoutSlot; b: BeastInst }) {
  const d = getSpecies(b.sp)!, w = (Object.entries(d.work) as [keyof typeof WORK_INFO, number][]).sort((x, y) => y[1] - x[1]); return <>
    <Top m={m} s={s} b={b} title={beastName(b)} sub={<>随行 · {ROLE[d.companion.role]}　<RarTag r={d.rarity} /></>} pic={<BeastPic sp={b.sp} shiny={b.shiny} size={240} />} />
    <dl class="d-use"><dt>战</dt><dd>{d.companion.desc}</dd><dt class="life">生</dt><dd>下令「采集」时，会以{w.length ? w.map(([k, n]) => `${WORK_INFO[k].name} ${n} 级`).join('、') : '一双巧爪'}的本事替你干活。</dd></dl>
    <Head>光环</Head><p class="d-stat">{describeStats(d.companion.aura) || '无'}</p>
    <Head>拿手招式</Head><ul class="d-mods">{d.attacks.slice(0, 4).map(a => <li key={a.id}>{a.name}</li>)}</ul>{unfit(b) && <p class="bad">当前{unfit(b)}，无法出战</p>}
  </>;
}
