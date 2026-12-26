// 名鱼规矩的画面：世界里的记号（marks）与多出来的身子（echoes）。规矩只写数据，这里照着画。
import type { FightState } from '../sim/fight/api';
import type { FrameInfo } from './engine';
export interface NamedView { update(f: FrameInfo, s: FightState): void; dispose(): void }
export interface NamedViewDeps { engine: import('./api').ViewDeps['engine']; ocean: import('./api').OceanApi; fx: import('./api').FxApi; createFish: import('./api').CreateFish; species(id: string): import('../core/types').Species }
export function createNamedView(_d: NamedViewDeps): NamedView { return { update() {}, dispose() {} }; }
