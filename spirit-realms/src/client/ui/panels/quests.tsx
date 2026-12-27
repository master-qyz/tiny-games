/** 任务：主线、支线、诸界委托；进度、奖励、提示、追踪与提交 */
import { useMemo, useState } from 'preact/hooks';
import type { QuestDef, QuestGoal } from '../../../shared/types';
import { getNpc, getQuest, getWorld, QUESTS } from '../../../shared/data';
import { Btn, cx, ItemIcon, Page, SideTab, Rays, Dots, BeastPic } from '../kit';
import { Ico, Keyed } from '../icons';
import { savePrefs, ui } from '../local';
import { goalNeed, trackedQuest } from '../hud/mapdata';
import { Rewards } from './dialog';
import { Empty, Over, type P } from './live/core';

type Tab = 'main' | 'side' | 'world' | 'done';
const TABS: [Tab, string][] = [['main', '主线'], ['side', '支线'], ['world', '诸界'], ['done', '往事']];
const itemOf = (g: QuestGoal) => g.t === 'gather' || g.t === 'have' || g.t === 'craft' ? g.item : undefined;
export function QuestsPanel({ app, data, close }: P) {
  const s = app.store, { active, done } = s.quests.value, on = new Map(active.map(q => [q.id, q])), over = new Set(done), track = trackedQuest(s)?.id;
  // 可接的委托：前置已了、尚未接下
  const open = useMemo(() => QUESTS.filter(q => !on.has(q.id) && !over.has(q.id) && (q.req ?? []).every(r => over.has(r))), [active, done]);
  const firstTab = (getQuest(data?.focus ?? track ?? '')?.chapter ?? 'main') as Tab, [tab, setTab] = useState<Tab>(firstTab), [sel, setSel] = useState<string>(data?.focus ?? track ?? ''), rows = tab === 'done' ? [...done].reverse().flatMap(x => getQuest(x) ?? []) : [...active.flatMap(q => getQuest(q.id) ?? []).filter(q => q.chapter === tab).sort((a, b) => +!!on.get(b.id)?.done - +!!on.get(a.id)?.done), ...open.filter(q => q.chapter === tab)];
  const cur = rows.find(q => q.id === sel) ?? rows[0], st = cur && on.get(cur.id), ready = !!st?.done, npc = getNpc(cur?.npc ?? ''), where = npc && getWorld(npc.world)?.name, remote = !!cur && (cur.chapter === 'main' || !cur.npc), mark = (q: QuestDef) => { ui.tracked.value = q.id; savePrefs(); app.audio.ui('click'); };
  const count = (t: Tab) => t === 'done' ? done.length : active.filter(q => getQuest(q.id)?.chapter === t).length, state = (q: QuestDef) => over.has(q.id) ? ['old', '已了结'] : on.get(q.id)?.done ? ['ok', '可复命'] : on.has(q.id) ? ['', q.goals.length > 1 ? `${q.goals.filter((g, i) => (on.get(q.id)!.prog[i] ?? 0) >= goalNeed(g.g)).length}/${q.goals.length}` : '进行中'] : ['new', '可接'];
  const icons = ['dragonvein', 'paper', 'crystal', 'feather'];
  const pic = (q: QuestDef) => q.goals.map(g => itemOf(g.g)).find(Boolean) ?? q.rewards.items?.[0]?.id ?? icons[TABS.findIndex(([k]) => k === tab)];
  return <><Page title="任务" class="p-quest sh-page" onClose={close}
    left={TABS.map(([k,n],i) => <SideTab key={k} icon={<ItemIcon id={icons[i]} size={52} />} active={tab === k} count={count(k)} onClick={() => { setTab(k); setSel(''); }}>{n}</SideTab>)}
    right={cur ? <div key={cur.id} class="qd">
      <div class="sh-art"><Rays /><Dots />{cur.rewards.beast ? <BeastPic sp={cur.rewards.beast.sp} size={220} /> : <ItemIcon id={pic(cur)} size={240} />}</div>
      <h2>{cur.name}</h2><div class="sh-card"><p class="lore">{cur.desc}</p>
      <h4 class="sub">目标</h4><ul class="goals">{cur.goals.map((g, i) => { const n = goalNeed(g.g), v = over.has(cur.id) ? n : Math.min(n, st?.prog[i] ?? 0), it = itemOf(g.g); return <li key={i} class={cx(v >= n && 'ok')}><i class="box" />{it && <ItemIcon id={it} size={24} />}<span>{g.text}</span>{n > 1 && <><div class="bar"><i style={{ transform: `scaleX(${v / n})` }} /></div><b>{v}/{n}</b></>}</li>; })}</ul>
      {cur.tip && !over.has(cur.id) && <p class="tipnote"><Ico id="help" size={16} /><span><Keyed text={cur.tip} /></span></p>}
      <h4 class="sub">酬谢</h4><Rewards q={cur} />
      {cur.goals.some(g => g.g.t === 'have') && st && !ready && <p class="hint">标有数量的物品需在复命时交付，请留在行囊里。</p>}
      </div>{over.has(cur.id) && <div class="stamp">已了结</div>}
    </div> : null}
    foot={cur && !over.has(cur.id) && <div class="acts">{st ? <>{ready && remote ? <Btn kind="pri" onClick={() => { app.send({ c: 'quest', op: 'submit', id: cur.id }); app.audio.ui('ok'); }}>复命</Btn> : ready && npc ? <p class="note"><Ico id="talk" size={16} />回去见{where !== s.info?.def.name ? `「${where}」的` : ''}{npc.name}复命</p> : null}<Btn kind={!ready && cur.id !== track ? 'pri' : undefined} disabled={cur.id === track} onClick={() => mark(cur)}>{cur.id === track ? '追踪中' : '追踪此事'}</Btn>{(!ready || !remote) && <Btn kind={cur.id === track ? 'pri' : undefined} onClick={() => { mark(cur); app.ui.open('map'); }}>在地图上看</Btn>}</>
        : <p class="note"><Ico id="talk" size={16} />{npc ? `去${where !== s.info?.def.name ? `「${where}」` : '营地'}找${npc.title}${npc.name}接下此事` : '时机到了自会开始'}</p>}</div>}>
    <div class="qlist">{rows.map(q => { const [c, t] = state(q); return <button key={q.id} class={cx('qrow sh-row', c, cur?.id === q.id && 'act')} onClick={() => setSel(q.id)}><ItemIcon id={pic(q)} size={82} /><span class="grow"><b>{q.name}</b><em>{getNpc(q.npc ?? '')?.name ?? (q.chapter === 'main' ? '幻灵师之路' : '天地所托')}</em></span>{q.id === track && tab !== 'done' && <Ico id="pin" size={16} />}<u>{t}</u></button>; })}
      {!rows.length && <div class="sh-no-quest"><BeastPic sp="mossbun" size={220} /><Empty icon="quests" title={tab === 'done' ? '尚无往事' : '此处暂无任务'}>{tab === 'side' ? '营地里头顶有卷轴的人，多半有事相求。' : tab === 'world' ? '每踏入一界，便会有当地人托付新的委托。' : tab === 'main' ? '主线已了，天地辽阔，任君来去。' : '完成的任务会记在这里。'}</Empty></div>}</div>
  </Page><Over /></>;
}
