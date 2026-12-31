// 只收发牌条件或碰撞盒。可走格和到车尾的距离直接交回主线程，不复制两遍。
import { build } from '../game/deal.js';
import { Grid } from './grid.js';

onmessage = ({ data: { request, map } }) => {
  if (request) { postMessage({ hand: build(...request) }); return; }
  const grid = Object.assign(Object.create(Grid.prototype), map, { navs: new Map() });
  const field = grid.distField(grid.van.x, grid.van.rear + 1.4), nav = field.nav;
  postMessage({ field, nav }, [field.buffer, nav.free.buffer]);
};
