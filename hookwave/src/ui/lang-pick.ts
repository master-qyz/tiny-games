// 语言选择。换语言要重新载入页面，所以先问清楚再动手；真正的切换归 i18n/boot.ts，没有它时只记下选择。
import { LANGS, lang, t, type Lang } from '../i18n';
import { h } from './dom';
import { registerPanel } from './dom-panel';
import './title.css';
const BOOT = import.meta.glob<{ setLang?: (l: Lang) => void; HAVE?: readonly Lang[] }>('../i18n/boot.ts', { eager: true }), boot = Object.values(BOOT)[0];
export const langName = () => LANGS.find((l) => l.id === lang())?.name ?? 'English';
/** 有译文的才列出来；还没有 boot 时全列 */
const have = () => LANGS.filter((l) => !boot?.HAVE || l.id === 'en' || boot.HAVE.includes(l.id));
registerPanel('lang', (c) => {
  c.title(t('Language')); const go = (l: Lang) => { if (l === lang()) { c.close(); return; } if (boot?.setLang) boot.setLang(l); else { try { localStorage.setItem('hookwave.lang', l); } catch { /* 存不了就只管这一次 */ } location.reload(); } };
  c.body.append(h('div.lg-g', null, have().map((l) => h('button.lg-b', { class: l.id === lang() ? 'on' : '', lang: l.id, 'data-f': l.id, 'data-first': l.id === lang(), onclick: () => go(l.id) }, l.name)))); return { size: 'small' };
});
