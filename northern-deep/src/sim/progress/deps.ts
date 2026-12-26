// 构筑模块的接入口。成长模块内部只经由这里取注册表与编译函数，测试可换替身；index.ts 负责接上真的。
import type { BuildRegistry, CompileLoadout, Preset } from '../build/api';
export interface BuildDeps { registry: BuildRegistry; compileLoadout: CompileLoadout; defaultPreset(): Preset }
let dep: BuildDeps | null = null;
export const useBuild = (d: BuildDeps) => { dep = d; };
export const build = (): BuildDeps => { if (!dep) throw new Error('成长模块未接入构筑'); return dep; };
