import { render } from 'preact';
import type { App } from '../app';
import type { PanelId, UiApi } from '../contract';
export function createUi(_app: App, root: HTMLElement): UiApi { render(<div class="hint">界面建设中</div>, root); return { open(_p: PanelId) {}, close() {}, current: null, toast() {}, hotkey: () => false, loot() {} }; }
