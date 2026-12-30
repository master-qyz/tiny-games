export const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; if (id) e.id = id; e.innerHTML = html; root.append(e); return e; };
/** 浪边按钮。y 是黄的那种，留给最该点的 */
export const btn = (text: string, c = '', icon = '') => `<button type="button" class="btn${c ? ` ${c}` : ''}">${icon}<span>${text}</span></button>`;
