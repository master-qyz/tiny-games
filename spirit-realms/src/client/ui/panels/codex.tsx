/** 图鉴：灵兽 / 元素反应 / 共鸣羁绊 / 灵纹 四卷。未得见者只给线索 */
import { useMemo } from 'preact/hooks';
import type { App } from '../../app';
import { focus, tab, useCodex, type CodexTab } from './spirit/codex-core';
import { SpeciesBook } from './spirit/codex-species';
import { ReactionBook } from './spirit/codex-react';
import { BondBook } from './spirit/codex-bonds';
import { RuneBook } from './spirit/codex-runes';
import './array.css';
import './spirit/beasts.css';
import './spirit/codex.css';

type P = { app: App; data?: { tab?: CodexTab; sp?: string; id?: string }; id?: number; close: () => void };
const BOOK = { species: SpeciesBook, react: ReactionBook, bond: BondBook, rune: RuneBook };
export function CodexPanel({ app, data, close }: P) {
  useMemo(() => { if (data?.sp) focus('species', data.sp); else if (data?.tab) focus(data.tab, data.id); }, []);
  const c = useCodex(app, close), B = BOOK[tab.value];
  return <B c={c} />;
}
