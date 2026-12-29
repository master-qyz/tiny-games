// 存档里只记数字。每个场合单独掷一次，不消耗发牌、掉落、巡逻或战书的随机序列。
import { makeRng } from '../core/util.js';
import { GAG } from '../data/tune/gags.js';

export function pickGag(seen, key, seed, prefer = -1) {
  const name = 'gag.' + key, count = seen[name] || 0, list = GAG[key], last = seen[name + '.last'] || 0;
  const rnd = makeRng(seed ^ Math.imul(count + 1, 0x45d9f3b) ^ Math.imul(key.charCodeAt(0), 0x9e3779b1));
  seen[name] = count + 1;
  const i = !list ? 1 : prefer >= 0 ? prefer + 1 : last ? 3 - last : 1 + Math.floor(rnd() * list.length);
  const id = list ? list[i - 1] : key, mark = 'gag.seen.' + id;
  if (i === last || seen[mark] && rnd() < GAG.chance) { if (!list || prefer >= 0) seen[name + '.last'] = 0; return null; }
  seen[name + '.last'] = i; seen[mark] = 1; return id;
}
