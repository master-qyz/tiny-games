/** 各界「光与空气」：在 WorldTheme / Art 的基色之上定调。暖阳配冷影，近处浓、远处蓝；天空、雾、水面、材质都从这里取色。 */
export interface Look {
  /** 天顶、天际、远雾 */ sky: [string, string, string]; /** 晨昏时的天顶与远雾 */ dusk: [string, string];
  /** 阳光色与强度 */ sun: [string, number]; /** 天光(决定阴影冷暖)与强度 */ amb: [string, number]; /** 夜里月光与天光的倍率 */ night?: [number, number];
  /** 向阳雾色与强度 */ glow: [string, number]; /** 贴地岚气 0..1 */ mist: number; /** 晴天雾距倍率：起、止 */ far: [number, number]; /** 高处剩余雾量、每米衰减 */ up: [number, number];
}
export const LOOK: Record<string, Look> = {
  verdant: { sky: ['#2f88ea', '#b4e2f6', '#b5dcec'], dusk: ['#5a62b8', '#d99aa8'], sun: ['#ffebc0', 3.25], amb: ['#8ab4f4', 1.22], glow: ['#ffeeb8', 0.5], mist: 0.42, far: [0.5, 2.5], up: [0.42, 0.024] },
  ember: { sky: ['#2f98cc', '#cdeadf', '#e6b08a'], dusk: ['#5a4a94', '#e07a5a'], sun: ['#ffe6c4', 2.75], amb: ['#9a9ae0', 1.1], glow: ['#ffe9b8', 0.26], mist: 0.26, far: [0.55, 2.4], up: [0.5, 0.022] },
  frost: { sky: ['#3f82d6', '#cdeafc', '#c6def4'], dusk: ['#6a70c0', '#e8a8bc'], sun: ['#ffeed4', 2.5], amb: ['#7aa4f2', 1.12], glow: ['#fff8ea', 0.42], mist: 0.4, far: [0.55, 2.4], up: [0.42, 0.024] },
  tide: { sky: ['#1b86ea', '#a6e6f6', '#aee0f0'], dusk: ['#4a62c0', '#f0a090'], sun: ['#fff0c8', 3.2], amb: ['#84c0f2', 1.22], glow: ['#fff6da', 0.45], mist: 0.22, far: [0.55, 2.5], up: [0.5, 0.02] },
  sky: { sky: ['#3f78ee', '#ffe0ee', '#dcd8f8'], dusk: ['#6a58c8', '#f49ab0'], sun: ['#ffecd0', 3.05], amb: ['#a4aef8', 1.28], glow: ['#fff2e0', 0.5], mist: 0.12, far: [0.55, 2.4], up: [0.6, 0.02] },
  shade: { sky: ['#1a1248', '#54438e', '#3c3268'], dusk: ['#3a2a78', '#5a4080'], sun: ['#b4b0ff', 1.45], amb: ['#5a60a0', 1.6], glow: ['#8a78d8', 0.4], mist: 0.5, far: [0.6, 2.2], up: [0.4, 0.03] },
  gear: { sky: ['#3f8fba', '#d8e8dc', '#ccb192'], dusk: ['#5a4a7a', '#d8824e'], sun: ['#ffeacb', 2.7], amb: ['#7c9ede', 1.25], glow: ['#ffe8b4', 0.34], mist: 0.45, far: [0.55, 2.3], up: [0.45, 0.022] },
  primal: { sky: ['#33248a', '#ffac90', '#d08cb8'], dusk: ['#4a2a8a', '#e87a70'], sun: ['#ffdeac', 2.9], amb: ['#ac8cf2', 1.3], glow: ['#ffdca8', 0.55], mist: 0.35, far: [0.55, 2.4], up: [0.5, 0.022] },
  tomb: { sky: ['#2c3e54', '#97a29c', '#6c7c7a'], dusk: ['#3a4058', '#8a7a68'], sun: ['#f4e2b8', 2.1], amb: ['#7f9cb8', 1.36], glow: ['#e8dcb4', 0.4], mist: 0.5, far: [0.8, 1.2], up: [0.45, 0.06] },
  mirage: { sky: ['#5f78e2', '#ffc2dc', '#c4aaea'], dusk: ['#6a58c0', '#f09ab8'], sun: ['#ffe8e0', 2.3], amb: ['#b0a8f6', 1.5], glow: ['#fff0ea', 0.5], mist: 0.45, far: [0.8, 1.3], up: [0.4, 0.05] },
  maw: { sky: ['#3a1420', '#7a2a34', '#662834'], dusk: ['#3a1420', '#7a3038'], sun: ['#ffa488', 1.9], amb: ['#a8546a', 1.6], glow: ['#ff9a78', 0.3], mist: 0.35, far: [0.8, 1.25], up: [0.6, 0.05] },
};
