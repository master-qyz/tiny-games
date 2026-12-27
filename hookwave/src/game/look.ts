// 参赛证：选肤色、发型、发色。人就站在船上，镜头转到正面，点一下当场换。存成旗标，不动存档结构。
import { T, t } from '../i18n';
import { SKINS, TINTS } from '../render/boat/dude';
import { h } from '../ui/dom';
import { btn } from '../ui/dom-kit';
import { registerPanel } from '../ui/dom-panel';
import './look.css';

export interface Looks { skin: number; hair: number; tint: number }
export const lookOf = (F: Readonly<Record<string, number>>): Looks => ({ skin: F.look_skin ?? 2, hair: F.look_hair ?? 0, tint: F.look_tint ?? 1 });
const HAIR = () => [t('Messy crop|~hair'), t('Bob|~hair'), t('Curls|~hair'), t('Braids|~hair'), t('Ponytail|~hair'), t('Head wrap|~hair'), t('Shaved|~hair'), t('Locs|~hair')];
/** 面板开着：镜头转到船头，照着人的正脸 */ export const looking = { on: false };
/** 只有头巾和光头不看发色 */ const PLAIN = new Set([6]);

registerPanel('look', (c) => {
  const first = !!(c.arg as { first?: boolean } | undefined)?.first; c.title(t('Tour pass'), first ? t('Smile. This goes on the badge.') : t('New photo, same rod.'));
  const F = () => c.progress.s.flags as Record<string, number>, set = (k: keyof Looks, v: number) => { c.progress.run({ c: 'flag', id: 'look_' + k, v }); draw(); };
  const row = (name: string, k: keyof Looks, list: HTMLElement[]) => { const g = h('div.lk-r', { role: 'radiogroup', 'aria-label': name }, list); g.dataset.k = k; return h('section', null, h('h4.lb', null, name), g); };
  const dot = (k: keyof Looks, col: string, i: number, name: string) => { const b = h('button.lk-d', { role: 'radio', 'aria-label': name, 'data-f': `${k}-${i}`, onclick: () => set(k, i) }); b.style.setProperty('--c', col); return b; };
  const names = HAIR(), hair = row(t('Hair'), 'hair', names.map((n, i) => h('button.lk-h', { role: 'radio', 'data-f': `hair-${i}`, onclick: () => set('hair', i) }, n))), skin = row(t('Skin'), 'skin', SKINS.map((s, i) => dot('skin', s, i, T`Skin ${i + 1}`))), tint = row(t('Hair color'), 'tint', TINTS.map((s, i) => dot('tint', s, i, T`Hair color ${i + 1}`)));
  const draw = () => { const l = lookOf(F()); for (const s of [hair, skin, tint]) { const g = s.lastElementChild as HTMLElement, v = l[g.dataset.k as keyof Looks]; [...g.children].forEach((b, i) => { if (s === skin) b.toggleAttribute('data-first', i === v); /* 一路按着确认跳过对话的人，头一下落在眼下这一格上，不会莫名换了样子 */ b.classList.toggle('on', i === v); b.setAttribute('aria-checked', String(i === v)); }); } tint.classList.toggle('off', PLAIN.has(l.hair)); };
  draw(); c.body.append(h('div.lk', null, skin, hair, tint)); c.foot.append(btn(t('Surprise me'), () => { const r = (n: number, not: number) => { const v = Math.floor(Math.random() * (n - 1)); return v >= not ? v + 1 : v; }, l = lookOf(F()); set('skin', r(6, l.skin)); set('hair', r(8, l.hair)); set('tint', r(8, l.tint)); }, { kind: 'line', id: 'dice' }), btn(first ? t('Print it') : t('Done'), () => c.close(), { kind: 'main', id: 'ok' }));
  looking.on = true; return { size: 'side', veil: 0.72, close() { looking.on = false; } };
});
