// 小试玩开关。构建或开发时带上 VITE_TRIAL=chase 才打开；平时是 false，构建时相关代码整段删掉，V2 正式版不受影响。
/* global __TRIAL__ */
export const TRIAL = typeof __TRIAL__ !== 'undefined' && __TRIAL__ === 'chase';
