import type { Controller, Ctx } from '../contract';
export function createController(_c: Ctx, _el: HTMLCanvasElement): Controller { const k: Controller = { update() {}, aim: () => ({ x: 0, y: 0, z: 0, rot: 0, pitch: 0 }), yaw: 0, pitch: 0.4, dist: 6, setUiOpen() {}, build() {}, building: null, buildRot: 0, focus: { ent: null, label: '', acts: [] }, teleported() {}, dispose() {} }; return k; }
