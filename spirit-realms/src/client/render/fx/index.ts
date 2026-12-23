import type { Ctx, FxView } from '../../contract';
export function createFx(_c: Ctx): FxView { return { event() {}, update() {}, clear() {}, burst() {} }; }
