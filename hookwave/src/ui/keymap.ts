// 键位重设。做法：最早挂一个捕获监听，把按键事件的 code 换成游戏认得的标准键，后面各处照旧读标准键，谁也不用改。
// 只在界面没开着时换：菜单里方向、回车、Esc 永远是老样子，不会把自己锁在外面。
import type { UiSettings } from './api';
import { t } from '../i18n';

/** 可以改的动作：id → [标准键, 名字, 分组]。标准键就是 game/input.ts 里写死的那一颗 */
export const KEYS = {
  up: ['KeyW', t('Rod up / faster'), 'move'], left: ['KeyA', t('Left|~direction'), 'move'], down: ['KeyS', t('Rod down / slower'), 'move'], right: ['KeyD', t('Right|~direction'), 'move'],
  reel: ['KeyJ', t('{reel} Reel'), 'fight'], give: ['KeyK', t('{give} Give'), 'fight'], strike: ['Space', t('{strike} Strike / cast'), 'fight'], live: ['KeyC', t('Go Live (hold)'), 'fight'],
  s1: ['KeyQ', t('Skill 1'), 'skill'], s2: ['KeyE', t('Skill 2'), 'skill'], s3: ['KeyR', t('Skill 3 / back'), 'skill'], s4: ['KeyF', t('Skill 4 / interact'), 'skill'], drop: ['KeyX', t('The Drop / anchor'), 'skill'],
  map: ['KeyM', t('Tour map'), 'menu'], quest: ['KeyJ', t('Quests'), 'menu'], bag: ['KeyB', t('Loadout'), 'menu'], dex: ['KeyG', t('Fish-dex'), 'menu'], eye: ['KeyV', t('Split View'), 'menu'], photo: ['KeyP', t('Photo'), 'menu'],
} as const satisfies Record<string, readonly [string, string, string]>;
export type KeyId = keyof typeof KEYS;
/** 收线与任务本共用 J（一个在搏鱼、一个在航行），改键时一起走，所以界面上只列前者 */
export const KEY_IDS = (Object.keys(KEYS) as KeyId[]).filter((k) => k !== 'quest');
/** 不许占用：菜单与系统要用 */
const FIXED = new Set(['Escape', 'Tab', 'Enter', 'NumpadEnter', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
let map: Partial<Record<KeyId, string>> = {}, /** 物理键 → 标准键 */ swap = new Map<string, string>();
/** 由设置算出换键表。被占走的标准键若自己没有新去处，就成了空键，不再触发原来的事 */
export function setKeys(s: Pick<UiSettings, 'keys'>) {
  map = { ...(s.keys as typeof map) }; swap = new Map(); const taken = new Set<string>();
  for (const id of KEY_IDS) { const std = KEYS[id][0], to = map[id]; if (to && to !== std) { swap.set(to, std); taken.add(std); } }
  for (const std of taken) if (!swap.has(std)) swap.set(std, 'Unbound');
}
export const keyOf = (id: KeyId): string => map[id] ?? (id === 'quest' ? map.reel : undefined) ?? KEYS[id][0];
/** 改一颗键。与别人撞上就两家对换。返回新的 keys 设置；这颗键不许用时返回 null */
export function bind(id: KeyId, code: string): Partial<Record<string, string>> | null {
  if (FIXED.has(code) || !code) return null; const now = keyOf(id), other = KEY_IDS.find((k) => k !== id && keyOf(k) === code), n: Partial<Record<string, string>> = { ...map, [id]: code }; if (other) n[other] = now;
  for (const k of KEY_IDS) if (n[k] === KEYS[k][0]) delete n[k]; return n;
}
const NAME: Record<string, string> = { Space: t('Space|~key'), Enter: t('Enter|~key'), Escape: 'Esc', Backspace: '⌫', ShiftLeft: '⇧', ShiftRight: '⇧', CapsLock: '⇪', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
/** 键的样子：KeyQ → Q，Digit1 → 1 */
export const codeName = (c: string) => NAME[c] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
/** 某个动作此刻的键帽字，HUD 里的提示都该用它，改了键才跟着变 */
export const keyName = (id: KeyId) => codeName(keyOf(id));
/** 游戏层报来的标准键帽字（'F'、'X'）→ 玩家改过之后的样子；不归这里管的原样返回 */
export const capOf = (std: string): string => { const id = KEY_IDS.find((k) => codeName(KEYS[k][0]) === std); return id ? keyName(id) : std; };
/** 正在等玩家按新键：下一颗键交给它，谁也听不到 */
let grab: ((code: string) => void) | null = null; export const grabKey = (f: typeof grab) => { grab = f; };
if (typeof addEventListener === 'function') for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e: KeyboardEvent) => {
  if (!e.isTrusted) return; if (grab && type === 'keydown') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { const f = grab; grab = null; f(e.code); } return; }
  if (!swap.size || /^(INPUT|TEXTAREA)$/.test((e.target as Element | null)?.tagName ?? '')) return; const to = swap.get(e.code); if (!to) return; if (type === 'keydown' && document.querySelector('.hw.is-modal')) return; Object.defineProperty(e, 'code', { value: to, configurable: true });
}, true);
