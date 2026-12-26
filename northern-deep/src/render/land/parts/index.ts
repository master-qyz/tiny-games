// 岛上部件的唯一出口。land/index.ts 按这四个名字动态装载。
export { buildFlora } from './flora';
export { buildRocks } from './rocks';
export { buildHarbor, type HarborPart } from './harbor';
export { buildLandmark } from './landmark';
export { getLib } from './mat';
export { createNpc, type Npc } from './npc';
