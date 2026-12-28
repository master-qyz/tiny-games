// 前三家二、三档规矩逐条试：每条先走一遍“避得开”的（一声不响），再故意碰一次（只响一次，等级、秒数对），三档那晚两条都在、每间房照样走得到。
//   node tools/bot-tiers.mjs [clerk,shutter,dummy,dog,fakeart,tiles,first,both|all] [--lang=en]
//   只经 input.bot 操作；为了省路，开头把人摆到要试的那一段路口。退出码 0 = 全过
import { openGame } from './bot-heist.mjs';
import { isMain } from './drive.mjs';

/** 在页面里跑：装好 __tiers.play(id) */
async function install() {
  const { Hand } = await import('/tools/bots/kit.js'), { Body } = await import('/tools/bots/core.js'), { TIER, RULE } = await import('/src/data/tune.js'), { TIER_RULES, BEATS } = await import('/src/data/chapters.js'), { TIERS } = await import('/src/data/spots.js');
  const V = () => globalThis.__vr, r2 = (v) => Math.round(v * 100) / 100;
  class T extends Hand {
    constructor() { super(); this.log = []; this.hits = []; const S = this.S; this.body = new Body(S, { skill: 'good', seed: 3 }); S.bus.on('noise', (n) => this.log.push({ kind: n.kind, lv: n.lv, sec: r2(n.sec), text: n.text })); S.bus.on('rule:hit', (e) => this.hits.push({ ...e })); }
    /** 走过去，绕着墙走 */
    go(x, z, { near = 0.3, sec = 25, run = false, until } = {}) { let ok = false; this.sec(sec, () => { const b = { move: { x: 0, y: 0 }, run: false }; this.body.t += 1 / 30; ok = this.body.go(b, x, z, { near, run }); if (!run) b.run = false; return b; }, () => ok || until?.()); return ok; }
    of(kind) { return this.log.filter((n) => n.kind === kind); }
    rule(id) { return this.plug('tier/' + id) || this.S.mods.list.find((m) => m.id?.endsWith('/' + id)); }
    dist(x, z) { const G = this.S.grid, p = this.S.player.pos; return G.dist(G.distField(p.x, p.z, 0.42), x, z); }
    enter(o) { this.begin({ calm: false, time: 400, ...o }); this.S.time = this.S.run.time = this.S.run.quiet0 = 400; this.log.length = this.hits.length = this.said.length = 0; return this; }
  }
  const start = (place, tier, plan = {}, more = {}) => V().debug.start({ place, tier, ch: 7, gear: 'fair', seed: 5, plan: { on: TIER_RULES[place].slice(0, tier - 1), beat: null, say: null, locks: 0, ...plan }, ...more });
  const G2 = (S, [cx, cz]) => [S.grid.X(cx), S.grid.Z(cz)];
  const scripts = {
    // ---------------- 押钞员：等他背过身，从身后过去；再走到他跟前让他看见；再砸倒他
    async clerk() {
      await start('corner', 2); const t = new T().enter(), S = t.S, g = t.rule('clerk').g, way = TIERS.corner.clerk.ways[0].map((p) => G2(S, p)), west = way[0], ok = [];
      t.at(west[0] - 0.4, west[1] - 7.5); let slept = 0; t.sec(60, {}, () => g.wait > 0 && Math.hypot(g.x - way[1][0], g.z - way[1][1]) < 1 && (slept = 1)); // 他走到东头背过身，趁这时候从西头过
      t.step(); const fanOff = !g.fan.mesh.visible, side = t.go(S.level.shelves.find((s) => s.kind === 'till').x, west[1] - 0.2, { sec: 12 }); ok.push(['等得到他背过身', !!slept && fanOff], ['趁这时走到柜台前', side], ['没人看见、一声不响', !t.log.length && !t.hits.length]);
      const t0 = S.time; let runT = 0, puffed = false, back = false;
      t.sec(25, () => { const dx = g.x + Math.sin(g.yaw) * 2.6 - S.player.pos.x, dz = g.z + Math.cos(g.yaw) * 2.6 - S.player.pos.z, l = Math.hypot(dx, dz) || 1; return { move: { x: dx / l, y: -dz / l } }; }, () => t.of('spotted').length > 0); // 走到他面前去
      const seen = t.of('spotted')[0]; ok.push(['看见了：2 级、2 秒、只响一次', !!seen && seen.lv === 2 && Math.abs(seen.sec - RULE.clerk.sec * S.run.stats.noise) < 0.01 && /押钞员|clerk/.test(seen.text)]);
      t.at(S.van.at.x, S.van.at.rear + 6); S.player.inv = 99; t.sec(20, () => { runT += 1 / 30; return {}; }, () => (puffed ||= g.state === 'puff') && (back = g.state === 'patrol')); ok.push(['追一会儿就喘、接着巡逻', puffed && back && runT < RULE.clerk.chase + RULE.clerk.puff + 4], ['只看见这一回', t.of('spotted').length === 1]);
      const coin = () => S.items.loose.filter((l) => l.type === 'coin').length, n0 = coin(), box = t.rule('clerk').box.visible; S.guards.down(g, 3, 'throw'); t.sec(1.2); const n1 = coin() - n0; S.guards.down(g, 3, 'throw'); t.sec(1); S.guards.down(g, 2, 'ram'); t.sec(1);
      ok.push(['抱着箱子', box], ['砸倒掉两袋，只有一回', n1 === RULE.clerk.sacks && coin() - n0 === n1], ['占一个保安名额', g.inCap === true && S.guards._taken() === 1]);
      return { ok, seen, runT: r2(runT), dt: r2(t0 - S.time) };
    },
    // ---------------- 卷帘：落之前扫空；落下以后外头够不着、里头够得着；铁锤砸开；先响铃就不落
    async shutter() {
      const ok = []; await start('corner', 3); let t = new T().enter(), S = t.S, m = t.rule('shutter'); const G = S.grid, q = m.q, tills = m.tills, away = (x, z) => t.at(x, z); S.guards.list.length && t.calm();
      const out = (k) => [k.x, q.z0 - 0.4]; away(...out(tills[0])); S.time = S.run.quiet0 - (TIER.shutter.at - TIER.shutter.warn - 0.5); t.sec(0.4); const quiet = m.t < 0 && !m.told; t.sec(1); const told = m.told && m.t < 0; let sees = false; t.sec(1.2, { action: true }, () => (sees ||= S.interact.cur?.kind === 'till')); 
      ok.push(['提前 5 秒闪灯', quiet && told], ['落之前外头拿得到', sees]); const T0 = S.t; t.sec(8, {}, () => m.down); const el = S.run.quiet0 - S.time; ok.push(['到点落下', m.down && Math.abs(el - TIER.shutter.at - RULE.shutter.fall) < 0.25], ['落下不扣钟、不算响声', !t.log.length], ['记了一次规矩', t.hits.length === 1]);
      let reach = false; for (const k of tills) { away(...out(k)); t.sec(0.3, {}, () => (reach ||= S.interact.cur?.kind === 'till')); } ok.push(['外头够不着', !reach]);
      const blocked = !G.los(m.x, q.z0 - 0.8, m.x, q.z1 + 0.8, 0.1); let inside = 0; for (const k of tills) { away(k.x, k.z + 1.0); t.sec(0.4, {}, () => S.interact.cur?.kind === 'till') < 0.4 && inside++; } ok.push(['帘子挡得住人', blocked], ['里头拿得到', inside === tills.filter((k) => k.n > 0).length]);
      away(...out(tills[0])); const walk = t.go(tills[0].x, tills[0].z + 1.0, { sec: 25 }); ok.push(['走得进柜台里面', walk], ['全程没响过', !t.log.length]);
      await start('corner', 3, {}, { kit: 'hammer' }); t = new T().enter(); S = t.S; m = t.rule('shutter'); t.calm(); S.time = S.run.quiet0 - TIER.shutter.at + 0.1; t.at(m.x, m.q.z0 - 3); t.sec(3, {}, () => m.down); t.at(m.x, m.q.z0 - 0.5, 0); t.sec(0.3); const bar = S.interact.cur?.kind === 'bar'; t.sec(1.4, { action: true }, () => m.broke); t.sec(0.6, {}, () => m.broke); const los = S.grid.los(m.x, m.q.z0 - 0.8, m.x, m.q.z1 + 0.05, 0.1); ok.push(['带铁锤：看得到、砸得开', bar && m.broke && los]);
      await start('corner', 3); t = new T().enter(); S = t.S; m = t.rule('shutter'); t.calm(); S.run.quiet0 = 20; S.time = 0.05; t.sec(1); const rang = S.alarm; t.sec(3); ok.push(['铃先响就不落', rang && m.t < 0 && !m.solid.on]);
      await start('corner', 3); t = new T().enter(); S = t.S; m = t.rule('shutter'); t.calm(); for (const k of m.tills) while (k.n > 0) S.items.kill(k.h[--k.n]); t.sec(0.3); ok.push(['提前扫空有夸奖', m.swept && t.said.some((s) => /卷帘|shutter/i.test(s))]);
      return { ok, el: r2(el), sec: r2(S.t - T0) };
    },
    // ---------------- 假箱子：真的全开一声不响；假的响一次；听诊器、铁锤、放大镜
    async dummy() {
      const ok = [], nums = []; for (let seed = 1; seed <= 6; seed++) { await start('savings', 2, {}, { seed }); const S = V().cur, all = S.level.boxes.filter((b) => !b.safe), f = all.filter((b) => b.fake), by = {}; for (const b of all) (by[b.wall] ||= []).push(b); nums.push(`${f.length}/${all.length}`); if (f.length !== Math.max(TIER.dummy.min, Math.round(all.length * TIER.dummy.part)) || Object.values(by).some((w) => w.filter((b) => b.fake).length > w.length / 2) || S.level.boxes.some((b) => b.safe && b.fake)) ok.push([`种子 ${seed} 假箱子数不对`, false]); }
      await start('savings', 2); let t = new T().enter(), S = t.S, m = t.rule('dummy'); t.calm(); const walls = [...m.walls.values()], w = walls.find((k) => k.some((b) => b.fake)); for (const b of w) if (!b.fake) S.crack.force(b, { quiet: true }); t.sec(1.5);
      ok.push(['真的全开：一声不响、夸一句', !t.log.length && m.n.clean === 1], ['记号对得上', m.marks.every((k) => k.shine.visible === (!!k.b.fake && !S.areas.under(k.b.x, k.b.z)) && !(k.shine.visible && k.real.visible))]);
      const b = w.find((k) => k.fake), n0 = S.run.boxes, bag = S.player.bag.length, loose = S.items.loose.length; t.at(b.x + Math.sin(b.yaw) * 0.6, b.z + Math.cos(b.yaw) * 0.6, b.yaw + Math.PI); t.sec(0.3); const hum = t.sfx.tick || 0; S.crack.start(b); S.crack.lock.pin = S.crack.lock.pins - 1; for (let i = 0; i < 300 && !b.done; i++) { const k = S.crack.lock; t.step({ action: !!k && Math.abs(Math.atan2(Math.sin(k.ang - k.c), Math.cos(k.ang - k.c))) < k.w * 0.3 && i % 4 === 0 }); } const fist = m.fist.visible; t.sec(2.6);
      const box = t.of('fakebox'); ok.push(['走近了嗡嗡响', hum > 0], ['撬开假的：2 级、5 秒、只响一次', box.length === 1 && box[0].lv === 2 && Math.abs(box[0].sec - TIER.dummy.sec * S.run.stats.noise) < 0.01], ['弹出拳头又缩回去', fist && !m.fist.visible], ['什么都没给', S.player.bag.length === bag && S.items.loose.length === loose], ['照样算开了一只', S.run.boxes === n0 + 1]);
      await start('savings', 2, {}, { kit: 'loupe' }); S = V().cur; m = S.mods.list.find((k) => k.marks && k.fist); const clash = m.marks.filter((k) => k.b.fake && k.b.src.real).length; ok.push(['放大镜的真品不会是假箱子', clash === 0 && m.n.fakes >= TIER.dummy.min]);
      return { ok, nums, box: box[0] };
    },
    // ---------------- 狗：走路过去不醒；跑醒；哈欠时跑开又睡；咬住三下甩开；叼东西；铃响；不占名额
    async dog() {
      const ok = []; await start('savings', 3); let t = new T().enter(), S = t.S, m = t.rule('dog'), g = m.g; for (const q of S.guards.list) if (q !== g) { q.state = 'gone'; q.x = q.z = 99; if (q.fan) q.fan.mesh.visible = false; } const cap = S.guards._taken();
      t.at(g.x + 7.5, g.z); t.go(g.x + 1.7, g.z, { sec: 12 }); const near = Math.hypot(S.player.pos.x - g.x, S.player.pos.z - g.z); t.sec(1); ok.push(['走到两米内不醒、不响', near < 2.2 && g.state === 'sleep' && !t.log.length]); t.sec(0.25, { run: true, move: { x: 1, y: 0 } }); const ears = m.ear; ok.push(['跑两步耳朵先竖起来', ears > 0.2 && g.state === 'sleep']);
      t.sec(1.2, {}); t.at(g.x + 3, g.z); let woke = false; t.sec(1.5, (k) => ({ run: true, move: { x: k % 0.6 < 0.3 ? 1 : -1, y: 0 } }), () => (woke = g.state === 'yawn')); ok.push(['跑动攒够就醒、先打哈欠', woke]); t.at(g.x + 9, g.z); t.sec(1.3); ok.push(['哈欠时跑开八米又睡了', g.state === 'sleep' && m.n.dozed === 1], ['到这儿一声都没算在你头上', !t.of('spotted').length && t.log.every((n) => n.sec === 0)]);
      t.at(g.x + 4, g.z); S.noise(3, '', { x: g.x + 3, z: g.z }, 'smash'); ok.push(['二级响声吵得醒', g.state === 'yawn']); const h0 = S.player.hearts, grabs = S.run.grabs; t.sec(8, {}, () => g.state === 'bite'); t.step(); const slow = S.mult.get('move'), cur = S.interact.cur?.kind, held = S.player.no.has('dog');
      ok.push(['追上来咬住裤腿', g.state === 'bite'], ['走得慢、跑不动', Math.abs(slow - TIER.dog.slow) < 0.01 && held], ['提示是甩开狗', cur === 'dog']); for (let i = 0; i < 3; i++) t.tap('action'); ok.push(['三下甩开', g.state === 'sit' && S.mult.get('move') === 1 && !S.player.no.has('dog')], ['不算被抓', S.player.hearts === h0 && S.run.grabs === grabs]);
      const it = t.make('coin'), l = S.items.drop(it.it, g.x + 3, 0.5, g.z, 0, 0, 0, { h: it.h, thrown: true }); let st = new Set(); t.sec(14, {}, () => { st.add(g.state); return m.n.fetched > 0; }); const back = S.items.loose.find((q) => q.it === it.it), dz = back && Math.hypot(back.x - S.player.pos.x, back.z - S.player.pos.z); ok.push(['扔东西它去叼', st.has('fetch') && st.has('bring')], ['叼回脚边、还是那一件', m.n.fetched === 1 && !!back && dz < 2.2, r2(dz)]);
      t.at(S.van.at.x, S.van.at.rear + 6); t.sec(20, {}, () => g.state === 'sleep'); ok.push(['没响铃：回窝接着睡', g.state === 'sleep' && Math.hypot(g.x - m.home.x, g.z - m.home.z) < 0.5]);
      t.at(g.x + 5, g.z); S.time = 0.05; t.sec(3); ok.push(['铃响就醒', S.alarm && g.state !== 'sleep'], ['不占名额、不算身边有保安', cap === 0 && g.inCap === false && S.guards.near(g.x, g.z, 0.5) !== g]); t.at(g.x + 7, g.z); if (g.state === 'bite') for (let i = 0; i < 3; i++) t.tap('action'); t.at(S.van.at.x, S.van.at.rear + 4); let yardIn = false; t.sec(9, {}, () => { yardIn ||= S.grid.isYard(g.x, g.z); return false; }); ok.push(['不进院子', !yardIn && g.state !== 'sleep']);
      return { ok, log: t.log.slice(0, 5), st: [...st] };
    },
    // ---------------- 假画：真的有包角；抱走不响；抱起来知道是假的，价钱掉到半成
    async fakeart() {
      const ok = []; await start('jewel', 2); const t = new T().enter(), S = t.S, A = S.level.arts, f = A.filter((a) => a.fake), r = A.filter((a) => !a.fake), has = (a) => a.mesh.children.some((c) => c.name === 'tier:corners'); t.calm();
      ok.push(['有真有假，真的不少于两幅', f.length >= TIER.fakeart.min && r.length >= 2], ['真的有铜包角、假的没有', r.every(has) && !f.some(has)], ['假的歪着', f.every((a) => Math.abs(a.mesh.rotation.z) > 0.05)]);
      for (const r of S.areas.rooms) S.api.rooms.reveal(r.id, 'walk'); t.sec(3); const grab = (a) => { S.carry.release?.(); t.at(a.x + Math.sin(a.yaw) * 0.55, a.z + Math.cos(a.yaw) * 0.55, a.yaw + Math.PI); t.sec(3, { action: true }, () => a.taken && S.player.held); const it = S.player.held?.item, v = it && S.take.worth(it); return { it, v }; };
      const a = grab(r[0]); t.sec(0.3); t.at(S.van.at.x, S.van.at.rear + 7); if (S.player.held) S.carry.release(); t.sec(1); const b = grab(f[0]); t.sec(0.4); ok.push(['抱得起来', !!a.it && !!b.it], ['假的认得出来', !!b.it?.m.fake && t.said.some((s) => /昨天刚画|yesterday/.test(s))], ['假的只值半成', b.v > 0 && b.v < a.v * 0.12], ['一声不响', !t.log.length], ['记了一次规矩', t.hits.length === 1]);
      return { ok, n: `${f.length}/${A.length}`, v: [a.v, b.v] };
    },
    // ---------------- 地板：绕着走不响；踩上去响一次，站着不重复；推车压上去也算；铃响全灭
    async tiles() {
      const ok = []; await start('jewel', 3); const t = new T().enter(), S = t.S, m = t.rule('tiles'); t.calm(); const L = m.list, q = L.reduce((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) < (a.x1 - a.x0) * (a.z1 - a.z0) ? b : a); ok.push(['五块', L.length === TIERS.jewel.tiles.rects.length]);
      const edge = [[q.x0 - 0.5, q.z], [q.x1 + 0.5, q.z], [q.x, q.z0 - 0.5], [q.x, q.z1 + 0.5]].map(([x, z]) => ({ x, z, p: S.player.pos.clone().set(x, 0, z) })).filter((e) => { S.grid.resolve(e.p, 0.36); return Math.hypot(e.p.x - e.x, e.p.z - e.z) < 0.05; }); t.at(edge[0].x, edge[0].z); t.sec(1); ok.push(['站在边上不响', edge.length > 0 && !t.log.length]);
      const into = () => { const p = S.player.pos, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1; return l < 0.3 ? {} : { move: { x: dx / l, y: -dz / l } }; }; const t0 = S.time; t.sec(3.2, into); const one = t.of('tile'); ok.push(['踩上去：2 级、5 秒', one.length === 1 && one[0].lv === 2 && Math.abs(one[0].sec - TIER.tiles.sec * S.run.stats.noise) < 0.01], ['站着只响一次', one.length === 1]);
      t.at(edge[0].x, edge[0].z); t.sec(1.6); t.sec(1.2, into); ok.push(['下来再踩算第二次', t.of('tile').length === 2]); t.at(edge[0].x, edge[0].z); t.sec(1.6); const g = S.guards.spawn('guard', q.x, q.z, { state: 'pinned' }); t.sec(1); ok.push(['保安踩了不算', t.of('tile').length === 2]); g.state = 'gone'; g.x = g.z = 99;
      S.time = 0.05; t.sec(1.5); const n = t.of('tile').length; t.sec(1.5, into); ok.push(['铃响全灭、随便踩', S.alarm && t.of('tile').length === n && m.mat.uniforms.uOn.value < 0.2]); return { ok, one: one[0], dt: r2(t0 - S.time) };
    },
    // ---------------- 头一次露面：一句话、一支箭头；看清了就收；存档里不留教程记号；不是那一晚不出现
    async first() {
      const ok = [], at = { clerk: ['corner', 2], shutter: ['corner', 3], dummy: ['savings', 2], dog: ['savings', 3], fakeart: ['jewel', 2], tiles: ['jewel', 3] }, secs = {}; for (const [id, [place, tier]] of Object.entries(at)) {
        const beat = `${place}.tier${tier}`; V().state.d.seen.heist = true; await start(place, tier, { beat, say: BEATS[beat] }); const t = new T(), S = t.S; t.sec(12, {}, () => S.phase === 'play'); t.sec(1); for (const g of S.guards.list) if (!['clerk', 'dog'].includes(g.kind)) { g.state = 'gone'; g.x = g.z = 99; } const m = t.rule(id), F = m.first, E = S.hud.e.tut, on = F.on && S.tut.on && !!E, txt = E?.textContent || '', a = F.at(), seen0 = JSON.stringify(V().state.d.seen ?? {});
        ok.push([`${id} 说了那一句`, on && BEATS[beat].some((s) => txt.includes(s))], [`${id} 有箭头指着`, !!a && isFinite(a.x)]); if (!a) continue; S.time = 400; const T0 = S.t; let shut = false; for (let k = 0; k < 3 && !shut; k++) { const q = F.at(); if (!q) break; const p = [[0, 0.1], [0, 1.5], [0, -1.5], [1.5, 0], [-1.5, 0]].map(([dx, dz]) => [q.x + dx, q.z + dz]).filter(([x, z]) => t.dist(x, z) < 200)[0]; t.go(...p, { sec: 30, near: 0.7, until: () => (shut = !F.on) }); t.sec(4, {}, () => (shut = !F.on)); } secs[id] = r2(S.t - T0); ok.push([`${id} 看清了就收走`, shut && !S.tut.on], [`${id} 没记成教程，讲解卡也没抢着弹`, JSON.stringify(V().state.d.seen ?? {}) === seen0]);
      }
      await start('corner', 2); const t = new T(); t.sec(12, {}, () => t.S.phase === 'play'); t.sec(0.6); ok.push(['平常的晚上不说', !t.rule('clerk').first.on]); return { ok, secs };
    },
    // ---------------- 三档那晚：两条都在，每间房走得到，每件货够得着；地板当墙走也行
    async both() {
      const ok = []; for (const [place, ids] of Object.entries(TIER_RULES).slice(0, 3)) for (let seed = 1; seed <= 3; seed++) {
        await start(place, 3, {}, { seed }); const t = new T().enter(), S = t.S, G = S.grid; if (!ids.every((id) => t.rule(id))) { ok.push([`${place} 两条没到齐`, false]); continue; } t.at(S.van.at.x, S.van.at.rear + 5); if (place === 'corner') { t.calm(); S.time = S.run.quiet0 - TIER.shutter.at + 0.1; t.sec(1.5); if (!t.rule('shutter').down) ok.push(['corner 卷帘没落', false]); }
        const shut = place === 'jewel' ? t.rule('tiles').list.map((q) => G.solidBox(q.x0, q.z0, q.x1, q.z1, { tag: 'probe', h: 9 })) : []; if (shut.length) S.refreshPaths(); const f = G.distField(S.player.pos.x, S.player.pos.z, 0.42), far = (x, z) => G.dist(f, x, z), bad = []; for (const r of S.areas.rooms) { let b = 1e9; for (let x = r.x0 + 0.5; x < r.x1; x += 0.5) for (let z = r.z0 + 0.5; z < r.z1; z += 0.5) b = Math.min(b, far(x, z)); if (!(b < 200)) bad.push(r.id); }
        for (const s of shut) s.on = false; if (shut.length) S.refreshPaths(); ok.push([`${place} 种子 ${seed}：每间房都走得到`, !bad.length, bad.join()]);
      }
      return { ok };
    },
  };
  globalThis.__tiers = { scripts, async play(id) { const V0 = V(), keep = [V0.finishHeist, V0.finishEscape]; V0.finishHeist = V0.finishEscape = () => {}; try { const r = await scripts[id](); const fail = r.ok.filter((o) => !o[1]).map((o) => o[0] + (o[2] !== undefined ? ` (${o[2]})` : '')); return { ...r, n: r.ok.length, ok: undefined, fail, pass: !fail.length }; } finally { [V0.finishHeist, V0.finishEscape] = keep; V0.input.bot = null; } } };
}

export const IDS = ['clerk', 'shutter', 'dummy', 'dog', 'fakeart', 'tiles', 'first', 'both'];
if (isMain(import.meta.url)) {
  const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), first = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all', ids = first === 'all' ? IDS : first.split(',');
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', lang: arg.lang }); let bad = 0, all = 0; try {
    await g.page.evaluate(install); for (const id of ids) { g.errors.length = 0; const r = await g.page.evaluate((i) => __tiers.play(i), id).catch((e) => ({ pass: false, n: 0, fail: [String(e).slice(0, 700)] })), err = [...new Set(g.errors)].slice(0, 4), ok = r.pass && !err.length; if (!ok) bad++; all += r.n; const { pass, fail, n, ...rest } = r; console.log(`${ok ? '过  ' : '没过'} ${id} ${n} 项 ${JSON.stringify(rest)}`); for (const f of fail) console.log('     × ' + f); for (const e of err) console.log('     ! ' + String(e).slice(0, 400)); }
  } finally { await g.close(); }
  console.log(`${ids.length} 条，${all} 项，${bad} 条没过`); process.exit(bad ? 1 : 0);
}
