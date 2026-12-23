/** 占位：等待对应模块实现 */
import type { App } from '../../app';
import { Panel } from '../kit';
type P = { app: App; data?: any; id?: number; close: () => void };
export function HealerPanel({ close }: P) { return <Panel title="灵泉" onClose={close}><p class="mute">此处正在修葺。</p></Panel>; }
