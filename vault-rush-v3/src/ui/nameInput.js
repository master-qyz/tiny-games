// 起名和输短码。手柄打不了字：起名给一个“换一个”按钮随机换，短码在手柄或方向键时下面摆一张 8 列的字母格
import { h } from '../core/util.js';
import { L } from '../i18n.js';

/** 起名。pool：现成的名字，写成字或 ['中','英'] 都行；max 最多几个字。返回节点，node.value 随时是现在的名字 */
export function nameInput({ value = '', max = 12, pool = [], label = L('名字', 'Name'), onchange = () => {} } = {}) {
  const names = pool.map((n) => (Array.isArray(n) ? L(...n) : n)), say = () => onchange(input.value.trim());
  const input = h('input', { type: 'text', value, maxLength: max, 'aria-label': label, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done', oninput: say, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.blur(); } } }); // 拼音选字时的回车不算“写好了”
  const next = () => { const rest = names.filter((n) => n !== input.value); if (!rest.length) return; input.value = rest[Math.floor(Math.random() * rest.length)]; say(); };
  const el = h('div.name-in', input, names.length ? h('button.btn.ghost', { type: 'button', onclick: next }, L('换一个', 'Another One')) : null);
  Object.defineProperty(el, 'value', { get: () => input.value.trim(), set: (v) => { input.value = v; } }); el.input = input; return el;
}

/**
 * 输短码。len 几位；alphabet 可用的字（32 个以内）；onchange(码, 够不够长)；ondone(码) 手柄按 Menu、键盘按回车时叫。
 * 返回节点：node.value 现在的码；node.nav(close) 是给 ui.modal / focus.scope 用的一份 { back, keys }：B 退一格、退空了才关，Menu 完成
 */
export function codeInput({ len, alphabet, value = '', onchange = () => {}, ondone = () => {} }) {
  const clean = (s) => [...s.toUpperCase()].filter((c) => alphabet.includes(c)).join('').slice(0, len), done = () => { if (input.value.length === len) ondone(input.value); };
  const put = (s) => { const v = clean(s); if (v !== input.value) input.value = v; onchange(v, v.length === len); };
  const input = h('input', { type: 'text', value: clean(value), 'aria-label': L('短码', 'Code'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, enterKeyHint: 'done', oninput: () => put(input.value), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); done(); } } });
  const el = h('div.code-in', input, h('div.code-grid', [...alphabet].map((c) => h('button', { type: 'button', 'data-focus': 'code-' + c, onclick: () => put(input.value + c) }, c))));
  Object.defineProperty(el, 'value', { get: () => input.value, set: put }); el.input = input; el.pop = () => put(input.value.slice(0, -1));
  el.nav = (close) => ({ back: () => (input.value ? el.pop() : close?.()), keys: { MENU: done, X: el.pop } }); return el;
}
