/** 占位：等待对应模块实现 */
import type { App } from '../../app';
import { Panel } from '../kit';
type P = { app: App; data?: any; id?: number; close: () => void };
export function PillarPanel({ close }: P) { return <Panel title="灵枢柱" onClose={close}><p class="mute">此处正在修葺。</p></Panel>; }
export function RunePillarPanel({ close }: P) { return <Panel title="纹柱" onClose={close}><p class="mute">此处正在修葺。</p></Panel>; }
