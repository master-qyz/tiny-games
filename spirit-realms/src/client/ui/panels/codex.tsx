/** 图鉴：灵兽 / 元素反应 / 共鸣羁绊 / 灵纹 四卷。未得见者只给线索 */
import { useEffect, useMemo } from 'preact/hooks';
import type { App } from '../../app';
import { compact, portrait } from '../local';
import { Tabs, tipProps } from '../kit';
import { focus, pageOpen, tab, TAB_NAME, useCodex, type CodexTab } from './spirit/codex-core';
import { SpeciesBook } from './spirit/codex-species';
import { ReactionBook } from './spirit/codex-react';
import { BondBook } from './spirit/codex-bonds';
import { RuneBook } from './spirit/codex-runes';
import { Folio, pct } from './spirit/shell';
import './array.css';
import './spirit/beasts.css';
import './spirit/codex.css';

type P = { app: App; data?: { tab?: CodexTab; sp?: string; id?: string }; id?: number; close: () => void };
const BOOK = { species: SpeciesBook, react: ReactionBook, bond: BondBook, rune: RuneBook };
export function CodexPanel({ app, data, close }: P) {
  useMemo(() => { pageOpen.value = false; if (data?.sp) focus('species', data.sp); else if (data?.tab) focus(data.tab, data.id); }, []);
  const narrow = portrait.value || (compact.value && innerWidth < 960), c = useCodex(app, narrow), B = BOOK[tab.value];
  useEffect(() => () => { pageOpen.value = false; }, []);
  const go = (t: CodexTab) => { pageOpen.value = false; tab.value = t; app.audio.ui('click'); }, count = (Object.keys(TAB_NAME) as CodexTab[]).map(k => [k, <>{TAB_NAME[k]}<small>{c.sum[k][0]}<i>/{c.sum[k][1]}</i></small></>] as [CodexTab, any]);
  return <Folio app={app} page="codex" close={close} class={narrow ? 'narrow' : ''} head={<div class="c-tabs"><Tabs items={count} value={tab.value} onChange={go} /></div>}
    tools={<span class="c-all" {...tipProps(() => <div><h4>收集进度</h4>{c.parts.map(([n, a, b]) => <div key={n} class="c-tipr"><span>{n}</span><b>{a} / {b}</b></div>)}</div>)}><svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true"><circle cx="18" cy="18" r="15" class="t" /><circle cx="18" cy="18" r="15" class="v" pathLength="100" stroke-dasharray={`${c.all * 100} 100`} /></svg><span>收集<b>{pct(c.all).replace(/\.\d/, '')}</b></span></span>}>
    <B c={c} />
  </Folio>;
}
