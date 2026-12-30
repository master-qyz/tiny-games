import { Game } from '../../src/sim/game';
import '../../src/server/main';

// 每秒合写一次，避免日志开销计入模拟帧。
const tick = Game.prototype.tick, frames: number[] = [];
Game.prototype.tick = function () {
  const t = performance.now();
  tick.call(this);
  frames.push(performance.now() - t);
  if (frames.length === 20) console.log('ticks', JSON.stringify(frames.splice(0)));
};
