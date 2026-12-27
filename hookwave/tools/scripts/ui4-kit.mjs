// 界面实测的家底：一份什么都有一点的存档、页面里的量具（__U）、要看的每一屏。
export async function stock({ enter, ev, step, calm }) {
  await enter({ r: 'sunny', t: 10, lv: 34, coin: 98210, flags: ['ch2', 'ch3', 'ch4', 'ch5', 'ending', 'seen:ending_roll', 'named_open', 'nm_sunny_1', 'sunny_flag', 'sea:sunny', 'sea:stacks'], patch: { unlocked: ['sunny', 'stacks', 'ember', 'rustwater', 'voltage'], ship: 'sunrunner', ships: ['skiff', 'sunrunner', 'roadie'], pearl: 14, home: { tourpier: 3, studio: 3, beacon: 2, market: 3, workshop: 3, juicebar: 2, aquarium: 2 }, mats: { wood: 140, iron: 132, silk: 120, 'core:sunny': 6, 'core:stacks': 4 } } });
  await ev(async () => {
    const G = __game, P = G.progress, s = P.s, [{ SPECIES }, { SOULS }, { samplePreset }, { GEAR_MAP }, { BAITS }, { makeFish }, { Rng }, Q] = await Promise.all(['/src/data/species/index.ts', '/src/data/souls/index.ts', '/src/sim/build/index.ts', '/src/data/gear.ts', '/src/data/baits.ts', '/src/sim/fight/index.ts', '/src/core/rng.ts', '/src/data/quests/index.ts'].map((u) => import(u))), rng = new Rng(3);
    G.story.mute = true; const near = SPECIES.filter((x) => x.regions.some((r) => ['sunny', 'stacks', 'ember'].includes(r)) && x.tier < 9);
    const fake = (sp, i) => { const inst = makeFish(sp, rng, { region: sp.regions[0], mood: null }); P.addCatch({ outcome: 'landed', time: 40 + i, links: [{ inst, quality: 55 + (i * 7) % 45 }], quality: 55 + (i * 7) % 45, perfects: 5, goods: 2, misses: 1, maxCombo: 6, techs: { oppose: { perfect: 3, good: 1, miss: 0 } }, minLineHp: 60, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, songs: 0, crashes: 0, breaks: 1, earlies: 1, strings: 1, stageTimes: [20], end: { hp: 90, hpMax: 100, jin: 30, res: {}, store: {} } }, { region: sp.regions[0], env: G.env.s }); };
    near.filter((_, i) => i % 4).forEach(fake); for (const x of near.filter((x) => SOULS[x.id]).slice(0, 14)) { s.souls ??= {}; if (!s.souls[x.id]) s.souls[x.id] = 1; }
    const b = samplePreset('heavy', 34), p = s.presets[s.preset]; p.nodes = { ...b.nodes }; p.actives = [...b.actives]; p.hearts = [...b.hearts]; p.ult = b.ult; p.bond = b.bond;
    for (const d of GEAR_MAP.values()) if (d.tier <= 6 && !s.gear[d.id] && !/^(.*7|.*8)$/.test(d.id)) s.gear[d.id] = { plus: d.tier % 4 }; for (const [i, x] of BAITS.entries()) if (i % 3 === 0) s.baits[x.id] = 5 + i;
    for (const q of Q.QUESTS.filter((q) => q.kind === 'main' && q.chapter < 3)) if (!s.done.includes(q.id)) s.done.push(q.id); s.taught = [...new Set([...(s.taught ?? []), 'oppose', 'give', 'bow', 'hoist', 'pluck', 'pump', 'unwind', 'still', 'rhythm', 'track'])]; s.rev++; P.load(s); G.apply?.([]);
  });
  await step(0.5); await calm(); await ev((id) => __game.enterHarbor(id, true), 'home'); await step(1); await calm(); await ev(() => { globalThis.__stock = JSON.stringify(__game.progress.s); });
}

/** 每一屏：[名字, 面板, 参数, 页签, 开之前在页面里跑的一段] */
export const pages = [
  ['harbor'], ['pause', 'pause'],
  ['chart', 'chart'], ['chart-spot', 'chart', null, null, 'pinZone'], ['chart-far', 'chart', { region: 'stacks' }], ['chart-shut', 'chart', { region: 'skysea' }], ['chart-tour', 'chart', null, 'tour'],
  ['quest', 'quest'], ['quest-side', 'quest', null, 'side'], ['quest-board', 'quest', null, 'board', 'takeGig'], ['quest-done', 'quest', null, 'done'], ['board', 'board'],
  ['dex', 'dex'], ['dex-chain', 'dex', null, 'chain'], ['dex-named', 'dex', 'named'], ['records', 'records'], ['records-ach', 'records', 'ach'], ['records-size', 'records', 'size'],
  ['gear', 'gear', 'rod'], ['gear-line', 'gear', 'line'], ['gear-hook', 'gear', 'hook'], ['gear-mirage', 'gear', { at: 'mirage' }], ['forge', 'forge', 'rod'],
  ['school', 'school', 'desk'], ['school-heart', 'school', null, null, 'nodeHeart'], ['school-bond', 'school', 'bond'], ['school-song', 'school', 'song'], ['school-pick', 'school', 'pick'],
  ['soul', 'soul'], ['loadout', 'loadout'], ['loadout-bait', 'loadout', { slot: 'bait' }],
  ['ship', 'ship', 'ship'], ['ship-mod', 'ship', 'mod'], ['ship-paint', 'ship', 'paint'], ['fishshop', 'fishshop', 'sell'], ['fishshop-bait', 'fishshop', 'bait'], ['fishshop-mat', 'fishshop', 'mat'],
  ['home', 'home'], ['home-tea', 'home', 'tea'], ['home-build', 'home', 'build'], ['home-night', 'home', null, null, 'night'], ['pond', 'pond', null, null, 'pondFish'],
  ['expedition', 'expedition'], ['expedition-token', 'expedition', null, 'token'], ['help', 'help'], ['soundcheck', 'soundcheck'], ['save', 'save'],
  ['settings', 'settings', 'play'], ['settings-ctrl', 'settings', 'ctrl'], ['settings-look', 'settings', 'look'], ['settings-sound', 'settings', 'sound'], ['settings-ease', 'settings', 'ease'], ['lang', 'lang'], ['calib', 'calib'], ['pads', 'pads'], ['look', 'look'],
];

export const helpers = () => {
  const G = __game, vis = (e) => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getClientRects().length > 0, sleep = (n) => new Promise((r) => setTimeout(r, n)), ui = document.querySelector('#ui') ?? document.querySelector('.hw');
  const swallow = /^(goto|dock|travel|beacon|expedition:(fight|home)|practice|replay|quit|photo)/, orig = G.act.bind(G), toast = G.ui.toast.bind(G.ui);
  const U = globalThis.__U = {
    acts: [], toasts: [], real: false, padB: new Set(), padAxes: [0, 0, 0, 0],
    kind(k) { const mk = (t) => ui.dispatchEvent(new PointerEvent('pointerdown', { pointerType: t, pointerId: 77, bubbles: true, clientX: 1, clientY: 1 })) && ui.dispatchEvent(new PointerEvent('pointerup', { pointerType: t, pointerId: 77, bubbles: true, clientX: 1, clientY: 1 })); mk(k); U.kindNow = k; },
    put(set) { Object.assign(G.ui.settings, set); dispatchEvent(new Event('resize')); },
    /** 存档回到刚捏好的样子，手柄松开 */
    reset() { G.progress.load(JSON.parse(globalThis.__stock)); U.acts.length = U.toasts.length = 0; U.padB.clear(); G.apply?.([]); },
    pad(i, on) { on ? U.padB.add(i) : U.padB.delete(i); U.padOn = true; },
    PREP: {
      pinZone() { const p = [...document.querySelectorAll('.mp-p.z:not(.far)')].filter(vis).find((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.mp-p') === e; }); p?.click(); },
      nodeHeart() { const e = [...document.querySelectorAll('.panel [data-f]')].find((x) => /heart|core/i.test(x.className)); e?.click(); },
      takeGig() {}, night() {}, pondFish() {},
    },
    async open(p, arg, tab, prep) {
      __H.quiet(); if (!p) return G.mode === 'harbor' ? '' : '不在港里'; if (prep === 'takeGig') { const P = G.progress; for (const b of P.s.board.slice(0, 2)) if (!b.taken && !P.can({ c: 'accept', id: b.id })) P.run({ c: 'accept', id: b.id }); }
      if (prep === 'pondFish') { const P = G.progress; for (const f of P.s.hold.slice(0, 4)) if (!P.can({ c: 'keep', uid: f.uid })) P.run({ c: 'keep', uid: f.uid }); }
      if (prep === 'night') { U.t0 = G.progress.s.time; G.progress.s.time = 22; if (G.env?.s) { U.h0 = G.env.s.hour; G.env.s.hour = 22; } }
      try { G.ui.open(p, arg ?? undefined); } catch (e) { return String(e.stack ?? e); } if (!G.ui.modal) return '没打开'; await sleep(60);
      if (tab) { const b = document.querySelector(`.panel:not(.under):not(.bye) [data-f="tab-${tab}"]`); if (!b) return p === 'chart' ? '' : '没有页签 ' + tab; b.click(); } for (let i = 0; i < 40 && document.querySelector('.panel .ch-w'); i++) await sleep(50); if (prep) { await sleep(120); U.PREP[prep]?.(); }
      if (prep === 'night') { G.progress.s.time = U.t0; if (G.env?.s) G.env.s.hour = U.h0; } return '';
    },
    top: () => document.querySelector('.ask') ?? [...document.querySelectorAll('.panels .panel')].filter((e) => !e.classList.contains('under') && !e.classList.contains('bye')).at(-1) ?? (U.nav && G.mode === 'harbor' ? document.querySelector('.hud-harbor') : null) ?? ui,
    /** 把这一屏的英文临时换成日文或韩文，只为看字重与行高：长度按两种字的疏密折算 */
    sub(l) {
      const S = { ja: '糸をゆるめて魚が走るのを待つ。動きが止まったら合わせて、拍に乗って一気に巻く。夜の港で次の大物が鳴いている', ko: '줄을 풀고 물고기가 달리게 둔다. 멈추는 순간 챔질하고 박자에 맞춰 단숨에 감는다. 밤 항구에서 다음 대물이 운다 ' }[l]; if (!S) return; document.documentElement.lang = l; dispatchEvent(new Event('resize')); let k = 0;
      const w = document.createTreeWalker(U.top(), NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) L.push(w.currentNode); for (const n of L) { const t = n.data.trim(); if (t.length < 3 || !/[a-z]{3}/i.test(t)) continue; const m = Math.max(2, Math.round(t.length * (l === 'ja' ? 0.52 : 0.6))); let o = ''; while (o.length < m) { o += S[k++ % S.length]; } n.data = o.trim(); }
    },
    ids: () => [...U.top().querySelectorAll('[data-f]')].filter(vis).map((e) => e.dataset.f),
    el: (f) => { const t = U.top(); return [...t.querySelectorAll('[data-f]')].find((e) => e.dataset.f === f && vis(e)) ?? (f.startsWith('.') || f.startsWith('#') ? [...t.querySelectorAll(f)].find(vis) : null) ?? null; },
    /** 这一点上最上面的是不是它（或它里头的） */
    spot(f) {
      const e = U.el(f); if (!e) return null; const inV = () => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }; if (!inV() || e.closest('.scroll')) e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = e.getBoundingClientRect(), own = (n) => !!n && (e.contains(n) || (n.tagName === 'LABEL' && n.contains(e))); for (const [u, v] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.25], [0.5, 0.75]]) { const x = r.left + r.width * u, y = r.top + r.height * v; if (own(document.elementFromPoint(x, y))) return { x, y, w: r.width, h: r.height, hit: true }; }
      const n = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, hit: false, who: n ? `${n.tagName}.${n.getAttribute('class') ?? ''}` : '屏外' };
    },
    /** 沿着方向键的邻接图找下一步：'' 已在，null 走不到 */
    async graph() { const { Nav } = await import('/src/ui/dom-nav.ts'); U.Nav = Nav; },
    toward(f) {
      const t = U.top(), e = U.el(f); if (!e) return null; const n = new U.Nav(t), l = n.list(), cur = t.querySelector('.foc') ?? l.find((x) => x.hasAttribute('data-first')) ?? l[0]; if (cur === e) return ''; const from = new Map([[cur, null]]), q = [cur], D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      for (let i = 0; i < q.length; i++) { n.cur = q[i]; for (const [k, d] of Object.entries(D)) { if (k.slice(5) in { Left: 1, Right: 1 } && q[i].classList.contains('sld')) continue; const m = n.near(d); if (m && !from.has(m)) { from.set(m, [q[i], k]); q.push(m); if (m === e) { let c = m, k2 = ''; while (from.get(c)) { [c, k2] = from.get(c); } return k2; } } } }
      return null;
    },
    /** 从最先聚焦的那个出发，方向键走不到的 */
    lost() { const t = U.top(); if (!U.Nav || t === ui) return []; const n = new U.Nav(t), l = n.list(); if (!l.length) return []; const s = t.querySelector('.foc') ?? l.find((x) => x.hasAttribute('data-first')) ?? l[0], seen = new Set([s]), q = [s]; for (let i = 0; i < q.length; i++) { n.cur = q[i]; for (const d of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const m = n.near(d); if (m && !seen.has(m)) { seen.add(m); q.push(m); } } } return l.filter((e) => !seen.has(e) && !e.matches('.mp-p.j') /* 任务钉压在港口正中；侧栏里有同一条，走得到 */).map((e) => e.dataset.f); },
    audit() {
      const T = U.top(), root = T === ui ? ui : [...T.querySelectorAll('.sh-pop')].find(vis) ?? T /* 面板里又弹出一层时只看那一层 */, W = innerWidth, V = innerHeight, phone = !!document.querySelector('.bp-phone') || ui.classList.contains('bp-phone'), out = { 出界: [], 截字: [], 热区: [], 小字: [], 相压: [], 走不到: [], 中文: [] }, name = (e) => `${(e.getAttribute('class') ?? e.tagName).split(' ').slice(0, 2).join('.')}`, say = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 26);
      const clipOf = (e) => { let r = { l: 0, t: 0, r: W, b: V }, sc = false; for (let p = e; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (p !== e && c.position === 'fixed') break; if (p !== e && (c.overflowX !== 'visible' || c.overflowY !== 'visible')) { const b = p.getBoundingClientRect(), f = (k) => parseFloat(c[`border${k}Width`]) || 0; /* 有的面板拿粗边框当页头页脚，裁剪只到边框里沿 */ r = { l: Math.max(r.l, b.left + f('Left')), t: Math.max(r.t, b.top + f('Top')), r: Math.min(r.r, b.right - f('Right')), b: Math.min(r.b, b.bottom - f('Bottom')) }; if (/auto|scroll/.test(c.overflowX + c.overflowY)) sc = true; } } return { r, sc }; };
      const decor = (e) => !!e.closest('[aria-hidden="true"], svg, .portrait-lock');
      // 字：每一行的框、实际字号、有没有被剪掉
      const tx = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode()); ) {
        if (!n.data.trim()) continue; const e = n.parentElement; if (!e || decor(e) || !vis(e) || e.closest('.under, .bye')) continue; const cs = getComputedStyle(e), k = e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1, px = parseFloat(cs.fontSize) * (Math.abs(k - 1) > 0.04 && k > 0.3 && k < 3 && !/rotate|matrix/.test(cs.transform) ? k : 1), rg = document.createRange(); rg.selectNodeContents(n);
        if (px < 11.9) out.小字.push(`${name(e)}「${say(n.data)}」${px.toFixed(1)}`); if (/[\u4e00-\u9fff]/.test(n.data) && !U.zhOk && !e.closest('.lg-b') /* 语言单里各写各的名字 */) out.中文.push(`${name(e)}「${say(n.data)}」`); const { r: c, sc } = clipOf(e);
        for (const r of rg.getClientRects()) { if (r.width < 2) continue; const a = { l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b) }, vw = a.r - a.l, vh = a.b - a.t; if (!sc && (vw < r.width - 3 || vh < r.height * 0.62)) out.截字.push(`${name(e)}「${say(n.data)}」${Math.round(vw)}/${Math.round(r.width)}×${Math.round(vh)}/${Math.round(r.height)}`); if (vw > 2 && vh > 5) { const cut = (vh * 0.2); tx.push({ e, s: say(n.data), l: a.l, t: a.t + cut, r: a.r, b: a.b - cut }); } }
      }
      for (let i = 0; i < tx.length; i++) for (let j = i + 1; j < tx.length; j++) { const a = tx[i], b = tx[j]; if (a.e === b.e || a.e.contains(b.e) && a.e.closest('button') === b.e || b.e.contains(a.e) && false) continue; const m = [a, b].map((x) => !!x.e.closest('.mp')); if (m[0] !== m[1] && (m[0] ? b : a).e.closest('button')) continue; /* 图上的地名钻到实心的钮底下，拖一下就出来 */ const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (x > 3 && y > 2 && x * y > 0.12 * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t))) out.相压.push(`${name(a.e)}「${a.s}」压 ${name(b.e)}「${b.s}」`); }
      // 钮：出界、实际能点中的宽高
      for (const e of root.querySelectorAll('[data-f], button')) {
        if (!vis(e) || e.closest('.under, .bye, .ghost')) continue; const r = e.getBoundingClientRect(), { r: c, sc } = clipOf(e), id = e.dataset.f ?? name(e); if (!sc && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > V + 2)) out.出界.push(`${id} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
        const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; if (cx < c.l || cx > c.r || cy < c.t || cy > c.b || (sc && (r.top < c.t - 1 || r.bottom > c.b + 1 || r.left < c.l - 1 || r.right > c.r + 1))) continue; const mine = (x, y) => { const n = document.elementFromPoint(x, y); return !!n && (e.contains(n) || (n.closest('[data-f]') === e)); };
        if (!mine(cx, cy)) { const n = document.elementFromPoint(cx, cy); if (!e.closest('.mp, .aq-w')) out.相压.push(`钮 ${id} 正中被 ${n ? name(n) : '?'} 盖住`); continue; } const run = (dx, dy) => { let i = 0; while (i < 40 && mine(cx + dx * (i + 1), cy + dy * (i + 1))) i++; return i; }, ww = run(-1, 0) + run(1, 0) + 1, hh = run(0, -1) + run(0, 1) + 1; const min = e.closest('.mp') ? 28 : 47.5 /* 海图上挨着的图钉只能分地方，放大了就够 */; if (ww < min || hh < min) out.热区.push(`${id} ${ww}×${hh}`);
      }
      for (const e of root.querySelectorAll('*')) { if (e.scrollWidth <= e.clientWidth + 3 || !e.clientWidth || !vis(e) || decor(e)) continue; const c = getComputedStyle(e); if (/hidden|clip/.test(c.overflowX) && e.textContent.trim() && !e.matches('.p-body, .panel, .mp, .scrim, .hm, .rc-s')) { if (![...e.querySelectorAll('*')].some((k) => k.getBoundingClientRect().right > e.getBoundingClientRect().right + 3 && k.textContent.trim() && !decor(k))) continue; out.截字.push(`${name(e)} 横向 ${e.scrollWidth}>${e.clientWidth}`); } if (/auto|scroll/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 3 && !e.matches(".hooks, .strip, [data-x], .gr-rail, .scroll, .dx-l, .aq-fd, .h-strip, .h-places")) out.出界.push(`${name(e)} 可横滚 ${e.scrollWidth}>${e.clientWidth}`); }
      out.走不到 = U.lost(); for (const k in out) out[k] = [...new Set(out[k])].slice(0, 14); return out;
    },
  };
  G.act = (a) => { U.acts.push(a); if (U.real || !swallow.test(a)) return orig(a); if (/^(goto|dock|travel|beacon|expedition|practice|replay)/.test(a)) return; };
  // 界面自己拦下的（灰钮说为什么不行）不经过 G.ui.toast，直接看条子有没有贴出来
  void toast; new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.textContent) U.toasts.push(n.textContent); }).observe(document.querySelector('.toasts'), { childList: true });
  const fakePad = () => (U.padOn ? [{ connected: true, id: 'fake', index: 0, mapping: 'standard', axes: U.padAxes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: U.padB.has(i), value: U.padB.has(i) ? 1 : 0, touched: false })) }] : []); Object.defineProperty(navigator, 'getGamepads', { value: fakePad, configurable: true });
  return U.graph();
};
