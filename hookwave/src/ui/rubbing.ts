// 旧名垫片：拓片与印章都没有了，改用 pass.ts 的后台通行证。留着只为 panels/named.ts 改写之前还能编译，改完即可删掉本文件。
import type { Species } from '../core/types';
import type { UiApi } from './api';
import { h } from './dom';
import { fishPic } from './dom-kit';
export const rubbing = (ui: Pick<UiApi, 'portrait' | 'portraitInto'>, sp: Species, w: number, ht: number): HTMLElement => fishPic(ui, sp, w, ht);
export const sealOf = (s: string, c = '') => h('span.tt', { class: c, 'aria-hidden': true }, Array.from(s).slice(0, 2).join(''));
