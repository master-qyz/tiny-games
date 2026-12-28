// 探图逐段试：走遍每间房看提示、翻开、货归位，钻一扇、用钥匙开一扇，叫醒值班的，铃响弹锁，每扇门踢一遍，乱踢几百次。剧本写在 tools/bots/scout.js 的 scripts 里。
//   node tools/bot-rooms.mjs [tour,nap,bell,crack,kick,crowd|all] [--place=corner,…|all] [--seeds=4] [--n=60 乱踢几次] [--lang=en]
//   node tools/bot-rooms.mjs hitch --place=central      翻开那一秒半最长一帧（要画出来，机器空着再量）。软件渲染太慢，默认小窗口 480×300，--w --h --q 可改
// 退出码 0 = 全过
import { openGame, BANKS } from './bot-heist.mjs';

const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), first = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all';
const ids = first === 'all' ? ['tour', 'nap', 'bell', 'crack', 'kick', 'crowd'] : first.split(','), draw = ids.includes('hitch'), places = !arg.place || arg.place === 'all' ? BANKS : arg.place.split(',');
const g = await openGame({ params: `debug&fresh&q=${draw ? arg.q || 'mid' : 'low'}&noloop${draw ? '' : '&norender'}`, lang: arg.lang, ...(draw && { w: +(arg.w || 480), h: +(arg.h || 300) }) }); let n = 0, bad = 0; const sum = { rooms: 0, items: 0, slams: 0, doors: 0 };
try {
  await g.page.evaluate(() => import('/tools/bots/scout.js').then(() => true));
  for (const id of ids) for (const place of places) for (let seed = 1; seed <= (id === 'tour' ? +arg.seeds || 4 : id === 'crowd' ? +arg.seeds || 1 : 1); seed++) {
    if (id === 'nap' && place === 'corner') continue; // 信用社没有值班椅的机会太少，另外五家够了
    g.errors.length = 0; n++; const r = await g.page.evaluate(([i, o]) => __scout.play(i, o), [id, { place, seed, ...(arg.n && { n: +arg.n }) }]).catch((e) => ({ id, place, seed, pass: false, fail: [String(e).slice(0, 500)] })), err = [...new Set(g.errors)].slice(0, 3), ok = r.pass && !err.length; if (!ok) bad++;
    if (id === 'tour') { sum.rooms += r.rooms || 0; sum.items += r.items || 0; } sum.slams += r.slams || 0; sum.doors += r.doors || 0; const { pass, fail, id: _i, place: _p, seed: _s, ...rest } = r; console.log(`${ok ? '过  ' : '没过'} ${id} ${place} ${seed}${fail?.length ? '  × ' + fail.join('、') : ''}  ${JSON.stringify(rest)}${err.length ? '  报错 ' + err.join(' | ') : ''}`);
  }
} finally { await g.close(); }
console.log(`${n} 段，${bad} 段没过。翻开 ${sum.rooms} 间，核对 ${sum.items} 件货，踢门 ${sum.doors} 扇，乱踢 ${sum.slams} 次`); process.exit(bad ? 1 : 0);
