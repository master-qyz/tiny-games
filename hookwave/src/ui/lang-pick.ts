// 语言选择。换语言要重新载入页面，点一下就换，进度在切走前已存好；真正的切换归 i18n/boot.ts。
import { LANGS, lang, t, type Lang } from '../i18n';
import { HAVE, setLang } from '../i18n/boot';
import { h } from './dom';
import { registerPanel } from './dom-panel';
import './title.css';
export const langName = () => LANGS.find((l) => l.id === lang())?.name ?? 'English';
/** 有译文的才列出来 */
const have = () => LANGS.filter((l) => HAVE.includes(l.id));
/** 这一页存得住东西吗（沙盒 iframe 里碰一下就抛错） */
const keeps = () => { try { localStorage.setItem('hookwave.probe', '1'); localStorage.removeItem('hookwave.probe'); return true; } catch { return false; } };
registerPanel('lang', (c) => {
  c.title(t('Language')); const go = async (l: Lang) => { if (l === lang()) { c.close(); return; } if (!keeps() && c.progress.s.flags.opening_done && !(await c.confirm({ title: t('Start over in a new language?'), text: t('This page cannot save. Changing the language loads the game again, and you lose this run.'), ok: t('Change it'), danger: true }))) return; setLang(l); };
  c.body.append(h('div.lg-g', null, have().map((l) => h('button.lg-b', { class: l.id === lang() ? 'on' : '', lang: l.id, 'data-f': l.id, 'data-first': l.id === lang(), onclick: () => void go(l.id) }, l.name)))); return { size: 'small' };
});
