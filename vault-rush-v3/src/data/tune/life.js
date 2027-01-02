// 路人和两轮车。时间用秒、距离用路面上的米；只让街坊自己的种子管出场。
export const LIFE = {
  cast: 116, keep: 14, near: 30, walkNear: 15, far: 83, mirror: 26, modelCost: [22000,26500], leave: 9, enter: 48, parts: 90, grow: 7, scale: 1.45, star: 1.5, stride: 6,
  step: { market: 6.45, downtown: 8.2, suburb: 8.4, quay: 12.6, alley: 8.2, dirt: 15 },
  group: { size: 4, gap: 1.77, jitter: .17, turn: 15, edge: .62, depth: .69, kid: .29, hop: 6, back: 3, furniture: 26, tunnel: -.16, dock: .49 },
  welcome: { row: 5, aisle: 1, between: 1.23, step: 2.04, back: 1.35, front: 3.05, cheer: 22, dock: 30, clear: 7 },
  walkers: 11, wheels: 28, range: [.92,1.08], gait: [.8,1.25], sidewalk: [.61,1.28], verge: .23, minWalk: 3.4, minAct: 4, minPatrol: 5, minStop: 4.8,
  bikeGap: 62, motoGap: 50, walk: 1.55, phone: 2.3, pole: .36, cycle: 7.2, motor: .53, motoChance: .35, wheelRange: [.66,1.38], wheelCap: 2, river: [16,.9] /* 断桥前多少米停车、每米放掉多少速度 */, escort: [4.15,1.5], coast: .38, rush: 6, shout: 23, quiet: .78,
  // 先留路口、大场面和补给，再挑离上一出最远的空位。前后留白按正常车速算。
  acts: [3,5], spacing: 5.2, start: 5, last: 2.8, cross: 2.1, box: 1.28, big: 1.65, block: .76, sample: 5, call: 2.3,
  // 躲车和落点，推车和病床要连前面那截一起让。
  dodge: { step: 1.15, alert: 3, dog: .66, cart: 2.24, bird: .43, bank: 3.4, curb: .21 },
  yield: { foot: 4.6, wheel: 7.5, grab: 12, lean: .27, turn: .32, step: .14, pace: 13, curb: .18, lip: .3, cap: .48, door: 1.05,
    room: .06, swing: .43, look: .46, rush: 9, probe: 10, pinch: 1.55, turnIn: .78, crossing: 5, brake: .65, recover: 4, chase: 14, wait: .26, back: 4, jump: .24, time: .39, length: 1.54 },
  rider: { pull: .72, turn: 12, mood: .32, safe: .24 },
  // 入画先跟跑一段，再在预留的路口附近让车。近处临时换角的从上场处起跑。
  parade: { lead: 4.65, hold: 5.24, start: 34, front: 8, side: 4.55, lane: .78, shift: 3.5, close: .46, brake: .37, stagger: .13, bend: 3.33, fan: 1.16, wag: .48, trot: 1.2, patrol: 4.4, cut: 1.65, rail: .84 },
  // 演员的相对车速、列距、路宽占比。
  line: { chair: .58, skate: .64, club: .84, meal: .63, bed: .56, gang: .69, bike: .86, moto: .34, weave: .31, dogs: 1.65, juggler: .4 },
  extra: { boost: 1.32, sprint: 5, roll: 2, turn: 10, queue: 1.32, robot: .65, hop: .54, flutter: 4, scatter: 3 },
  show: { pace: .22, motor: .48, line: 3.3, gap: 3.6, cart: 1.2, flock: .48, start: 8, lean: .53, save: .88, fade: 7, bed: 4, race: 6, cat: 3, dog: 3.2, goose: 7 },
  leap: .68, lift: .29, ahead: 1.3, land: .86, wind: .84, panic: 1.2, side: .80,
  blockCops: { start: 3, slow: .72, turn: .8, speed: .78, lane: .54, gap: .48 },
  bots: 4, birds: 7, club: 4, gang: 3, goodMood: .68, shield: 1.7, boxPrize: 1.6, skim: 1.48, minSkim: .38,
  chair: { behind: 11, turn: 5, gain: 14, pace: .91, lead: 8, hold: .52, beside: 3.8, width: 3.9, prize: 2.5, life: 5.8, match: 3.2, gainBack: 2.5, cruise: 2.65 },
  camera: { front: 21, room: 1.7, height: 3, air: 1.21, floor: 3.36, ceiling: 4.68, rise: 16, settle: 4, tow: .51, pair: .37, follow: 6 }, board: { grip: .58, follow: 7, turn: 6, pay: .94, leave: .55, tow: 1.7, reach: 1.04, toss: .54, slip: .72 },
  granny: { signal: 53, face: 2.68, drama: .19, pause: 3.58, raise: 1.04, stop: .48, brake: .34, jump: 4.8, kick: 7.6, room: 2.65, tap: 1.65, stamp: .52, min: 9, steer: .18, slow: .45, slip: .45 },
  patrol: { behind: 19, heat: .57, reserve: 2.6, speed: 16, hook: 1.65, drag: 4.4, reach: 4.8, break: 5, peak: 4.3, shake: 5.4, cling: 3.3, rise: .42, shout: .75, turn: 5, aim: 1, catch: 2, gap: .38, spread: 2.2, close: .51, front: .72, side: .57, height: 1.1 },
  spare: 1.45, spin: 7, sneeze: 19, jump: .56, fx: { speed: 4, up: 3, size: .36 }, voice: .58, ambient: .31,
};
