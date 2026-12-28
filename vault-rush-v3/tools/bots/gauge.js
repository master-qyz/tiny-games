// 撤离的量表：贴在场景外面只看不动，数一趟里有多紧张。第二版的场景也认得（tools/bot-wind.mjs --root=… 拿它做新旧对比）。
//   const g = __gauge(E); 每步 g.step(dt); 跑完 g.report()
//   同屏警车 cops（平均）copM（最多）：车后 14 米到车前 80 米之间、还在追的　被夹 pinch：两辆贴在两侧或一前一后，连着 0.3 秒算一次
//   提示 warns：险情牌、侧撞箭头、红飘带一共亮了几次　要躲的事 things：真开到跟前的（同类挨着的算一件，空档按最后一件算）；kinds 有几种；calm 最长几秒一件都没有（从第 6 秒数到终局开始：抢火车、飞吊桥、钻车库门本身就是一整件）
const HARD = { barricade: '路障', barrier: '路障', arrowL: '路障', arrowR: '路障', crate: '杂物', barrel: '杂物', stall: '货摊', cont: '集装箱', rock: '落石', fallrock: '落石', spikes: '钉刺带', ramp: '坡道' }, abs = Math.abs;
// 第三版自己起的险情名（escape/beats.js、bigs.js 的 tag）
const TAG = { crash: '车祸', bus: '抛锚大巴', spill: '一地货', brake: '急刹', cut: '抢道', wrong: '逆行', drop: '掉货', pileup: '连环车祸', slide: '滑坡', drop5: '掉箱子', jam: '拦路车' };
const TEAM = { relay: '轮流撞', pincer: '前后夹', squeeze: '贴边挤', cage: '三面包夹' };
globalThis.__gauge = (E) => {
  const M = { fin: 0, n: 0, rams: 0, h0: 0, cops: 0, copM: 0, pinch: 0, warns: 0, big: '', log: [], ts: [] }, seen = new WeakSet(), wrap = (o, k, f) => { const was = o[k].bind(o); o[k] = (...a) => { if (!E.over) f(a); return was(...a); }; };
  if (!E.say) wrap(E, 'warn', () => M.warns++); wrap(E, 'ramWarn', () => { M.warns++; add('侧撞'); }); if (E.say) wrap(E.hud, 'sign', () => M.warns++); else wrap(E.hud, 'call', () => M.warns++); // 第三版的牌子排队（say.js），真亮出来才算
  const by = {}; { const was = E.crash.bind(E); E.crash = (o) => { const h = E.van.hp, r = was(o), d = h - E.van.hp, w = (o.what || 'hit') + (o.o?.tag ? ':' + o.o.tag : o.what === 'hit' && o.o?.kind ? ':' + o.o.kind : ''); if (d > 0) by[w] = (by[w] || 0) + d / E.van.maxHp; return r; }; } // 车况是被什么磨掉的
  let pt = 0, pn = 0, lock = false, team = null; const ph = new WeakMap(); const last = {};
  const add = (k) => { const t = E.t; M.ts.push(t); if (E.over || t - (last[k] ?? -9) < 1.4) { last[k] = t; return; } last[k] = t; M.log.push([+t.toFixed(2), k]); };
  return { M, step(dt) {
    if (E.over || E.t < 2) return; const v = E.van; if (E.fin.on && !M.fin) { M.fin = E.t; add('终局'); } let n = 0, L = 0, R = 0, F = 0, B = 0; M.n++;
    for (const p of E.police.list) {
      const ds = p.s - v.s, dx = p.x - v.x; if (p.mode === 'parked') { if (ds < 5 && !seen.has(p)) { seen.add(p); add('封路'); } continue; } if (p.mode === 'wreck') continue; const h0 = ph.get(p) || 0; ph.set(p, p.hit); if (p.hit > h0 + .2 && abs(ds) < 7 && E.count.hits > M.h0) M.rams++;
      if (ds > -14 && ds < 80) n++; if (p.mode === 'front' && p.told && ds < 16) add('别车');
      if (abs(ds) < 4.5 && abs(dx) < 4.4 && abs(dx) > 1.2) { if (dx < 0) L = 1; else R = 1; } if (abs(dx) < 3.2 && ds > 2 && ds < 13) F = 1; if (abs(dx) < 3.2 && ds < -2 && ds > -11) B = 1;
    }
    M.h0 = E.count.hits; const q = E.police.squad; if (q?.kind && q.go && q.kind !== team) { team = q.kind; add(TEAM[team]); } else if (q && !q.kind) team = null;
    M.cops += n; M.copM = Math.max(M.copM, n); if ((L && R) || (F && B) || (F && (L || R))) { pt += dt; pn = 0; if (pt >= .3 && pt - dt < .3) { M.pinch++; } } else if ((pn += dt) > .8) pt = 0;
    for (const o of E.obs.list) if (HARD[o.kind] && !seen.has(o) && o.s - v.s < 5) { seen.add(o); add(TAG[o.tag] || HARD[o.kind]); }
    for (const c of E.traffic.list) if (!seen.has(c)) { const ds = c.s - v.s; if (c.cross && !c.tail && ds < 7) { seen.add(c); add('横穿车'); } else if (c.wreck && ds > 0 && ds < 7 && abs(c.x - v.x) < 4) { seen.add(c); add('残骸'); } else if (c.tag && ds < 12) { seen.add(c); add(TAG[c.tag] || c.tag); } }
    if (E.heli.on && E.heli.lock > .35) { if (!lock) add('探照灯'); lock = true; } else if (!E.heli.on || E.heli.lock < .15) lock = false;
  }, report() {
    const T = E.t, ts = [2, ...M.ts, T].filter((t) => t <= (M.fin || T)), from = 6; let calm = 0, at = 0; for (let i = 1; i < ts.length; i++) { const a = Math.max(from, ts[i - 1]); if (ts[i] - a > calm) { calm = ts[i] - a; at = a; } }
    const kinds = [...new Set(M.log.map((x) => x[1]))]; return { cops: +(M.cops / Math.max(1, M.n)).toFixed(2), copM: M.copM, pinch: M.pinch, rams: M.rams, warns: M.warns, things: M.log.length, kinds: kinds.length, names: kinds.join(' '), by, calm: +calm.toFixed(1), calmAt: +at.toFixed(1), log: M.log };
  } };
};
