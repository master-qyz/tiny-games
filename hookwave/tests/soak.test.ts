// 长跑检查的小样：全量四百场跑 npx tsx tools/soak.ts。这里只取三十场，防有人改了公共件之后随手就能打出非数、卡死或存档走样。
import { describe, expect, it } from 'vitest';
import { run } from '../tools/soak';

describe('随机流派 × 鱼 × 天气', () => {
  // 单步太慢不在这里判：机器忙的时候会误报
  it('三十场都打得完，数值有限，入账与存档往返一致', () => { for (let i = 0; i < 30; i++) { const r = run(i); expect(r.bad.filter((x) => !/毫秒/.test(x)), `第 ${i} 场 ${r.what} ${r.hand}`).toEqual([]); expect(r.t).toBeGreaterThan(0); } }, 120_000);
});
