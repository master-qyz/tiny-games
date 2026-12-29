/** 大地图：整屏舆图，可缩放拖拽、钉路标、指给队友；侧栏为地标与八界总览。 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { getItem, getSpecies, isRealm, WORLDS } from '../../../shared/data';
import { Btn, cx, ElTag, Tabs } from '../kit';
import { Ico, Key } from '../icons';
import { compact, marks, touch, waypoint } from '../local';
import { arrow, badge, bearing, clockText, shichen, WEATHER_NAME } from '../hud/minimap';
import { MARK } from '../hud/center';
import { aimText, guideAim } from '../hud/guide';
import { FOG_CELL, fogOf, fogRev, mapImg, mapRev, placeKnown, placesOf, questTargets, seenShare, trackedQuest, withWays, type Fog, type Place } from '../hud/mapdata';

/** 云雾层：每格一像素，放大后自然柔化；未探索处为蓝紫色的云雾。浮岛外头就是云海：图外也铺这个底色，云纹到图边渐渐平掉，看不出方框，也不提前露出岛缘 */
const MIST = '#a8b9ef';
function mist(f: Fog, isle: boolean): HTMLCanvasElement {
  const n = f.n, q = Math.min(1, 260 / (n * 4)), cv = document.createElement('canvas'); cv.width = cv.height = n * 4; const c = cv.getContext('2d')!, d = c.createImageData(n * 4, n * 4);
  for (let j = 0; j < n * 4; j++) for (let i = 0; i < n * 4; i++) {
    let a = 0; for (let v = -3; v <= 3; v += 2) for (let u = -3; u <= 3; u += 2) { const x = Math.floor((i + u) / 4), y = Math.floor((j + v) / 4); a += x < 0 || y < 0 || x >= n || y >= n || !f.bits[y * n + x] ? 1 : 0; } a /= 16; a = a * a * (3 - 2 * a);
    const e = isle ? Math.min(1, Math.min(i, j, n * 4 - 1 - i, n * 4 - 1 - j) / 40) : 1, I = i * q, J = j * q, w = Math.sin(I * 0.16 + Math.sin(J * 0.1) * 2.2) * Math.cos(J * 0.13 - I * 0.04) * 0.5 * e + 0.5, o = (j * n * 4 + i) * 4; d.data[o] = 157 + w * 23; d.data[o + 1] = 174 + w * 22; d.data[o + 2] = 227 + w * 24; d.data[o + 3] = a * 255;
  }
  c.putImageData(d, 0, 0); return cv;
}
/** 图标与地名的先后：星门、界主、传送石、人物，其余在后 */
const RANK: Partial<Record<Place['kind'], number>> = { gate: 0, boss: 1, way: 2, npc: 3, altar: 4, spawn: 5 }, order = (p: Place) => (p.dark ? 20 : 0) + (RANK[p.kind] ?? 6);
const KIND: { k: Place['kind'][]; n: string }[] = [{ k: ['way'], n: '传送石' }, { k: ['spawn', 'gate', 'altar', 'rift'], n: '要津' }, { k: ['npc'], n: '人物' }, { k: ['boss', 'raider'], n: '险地' }, { k: ['lock', 'chest', 'ruin'], n: '秘藏' }];

export function MapPanel({ app, data, close }: { app: App; /** way=从这块传送石打开 */ data?: { way?: string }; close: () => void }) {
  const s = app.store, w = s.world.value!, cvs = useRef<HTMLCanvasElement>(null), [tab, setTab] = useState<'here' | 'worlds' | 'party'>('here'), [side, setSide] = useState(!compact.value), realm = isRealm(w.def.id);
  const lit = s.ways.value, places = useMemo(() => withWays(placesOf(w), w, lit), [w, lit]), [to, setTo] = useState<Place | null>(null), f = fogOf(w), isle = w.terrain.void !== null, rev = fogRev.value, cloud = useMemo(() => mist(f, isle), [w, rev]), live = useRef({ cloud, places, to }); live.current = { cloud, places, to };
  const view = useRef({ x: s.me.x, z: s.me.z, k: 0 }), known = places.filter(p => placeKnown(f, p)), seenPct = useMemo(() => Math.round(seenShare(w, f) * 100), [rev]);
  /** 点中一块亮着的传送石：先选中，再点一次或按「传送过去」就走 */
  const pick = (p: Place) => { app.audio.ui('click'); if (live.current.to?.id === p.id) go(p); else { waypoint.value = null; setTo(p); } }, go = (p: Place) => { app.send({ c: 'way', id: p.id! }); close(); };
  const minK = () => Math.min(innerWidth, innerHeight) / w.terrain.size * 0.92, focus = (x: number, z: number) => { const v = view.current; v.x = x; v.z = z; v.k = Math.max(v.k, minK() * 2.4); if (compact.value) setSide(false); };
  useEffect(() => {
    const cv = cvs.current!, c = cv.getContext('2d')!; let raf = 0; const v = view.current, boxes: [number, number, number, number][] = []; const off = () => side && !compact.value ? Math.min(510, Math.max(320, innerWidth * .26)) / 2 : 0;
    if (!v.k) v.k = Math.max(minK(), realm ? 3 : compact.value ? 2.5 : 4.5);
    const draw = () => {
      raf = requestAnimationFrame(draw); const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } mapRev.value;
      const m = mapImg(w)!, h = w.terrain.half, shift = off(), X = (x: number) => W / 2 + shift + (x - v.x) * v.k, Y = (z: number) => H / 2 + (z - v.z) * v.k, { cloud, places, to } = live.current, now = performance.now();
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = isle ? MIST : '#c5edff'; c.fillRect(0, 0, W, H); const S = w.terrain.size * v.k; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(m.cv, X(-h), Y(-h), S, S); c.drawImage(cloud, X(-h), Y(-h), f.n * FOG_CELL * v.k, f.n * FOG_CELL * v.k); if (!isle) { c.strokeStyle = '#fff'; c.globalAlpha = 0.55; c.lineWidth = 2; c.strokeRect(X(-h) - 5, Y(-h) - 5, S + 10, S + 10); c.lineWidth = 0.8; c.strokeRect(X(-h) - 10, Y(-h) - 10, S + 20, S + 20); c.globalAlpha = 1; }
      const rm = s.realm.value; if (rm) { c.beginPath(); c.rect(X(-h), Y(-h), S, S); c.arc(X(rm.cx), Y(rm.cz), rm.r * v.k, 0, 6.2832, true); c.fillStyle = 'rgba(130,60,170,.38)'; c.fill('evenodd'); c.beginPath(); c.arc(X(rm.cx), Y(rm.cz), rm.r * v.k, 0, 6.2832); c.strokeStyle = '#e4b8ff'; c.lineWidth = 2; c.stroke(); }
      const fs = compact.value ? 14 : 18; c.font = '400 ' + fs + 'px ' + getComputedStyle(cv).fontFamily; c.textAlign = 'center'; const text = (t: string, x: number, y: number, col = '#fff8e2') => { c.lineWidth = 3.5; c.strokeStyle = '#17153b'; c.lineJoin = 'round'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
      /* 图标、提示与地名共用避让区(中心 x、y 与半宽、半高)。地名先试图标下方，再试上、右、左，都挤就先不写，放大或看名单都能找到 */
      const q = trackedQuest(s), goals = questTargets(s, w), aim = guideAim(app), hint = aim ? aimText(app, aim, bearing(aim.x - s.me.x, aim.z - s.me.z)) : '', hh = fs * 0.55, wide = (t: string) => c.measureText(t).width / 2 + 4;
      boxes.length = 0; const hit = (x: number, y: number, hw: number, h: number) => boxes.some(b => Math.abs(b[0] - x) < b[2] + hw && Math.abs(b[1] - y) < b[3] + h);
      const label = (name: string, x: number, y: number, r: number, color?: string, must = false) => {
        const hw = wide(name), side = r + 5 + hw, at = [[x, y + r + 3 + hh], [x, y - r - 3 - hh], [x + side, y], [x - side, y]], k = at.find(([a, b]) => !hit(a, b, hw, hh)) ?? (must ? at[0] : null);
        if (k) { boxes.push([k[0], k[1], hw, hh]); text(name, k[0], k[1] + fs * 0.35, color); }
      };
      const sel = to && places.find(p => p.kind === 'way' && p.id === to.id), size = (p: Place) => p.dark ? 11 : p.kind === 'way' ? 15 : 13, pin = (p: Place, r = size(p)) => badge(c, X(p.x), Y(p.z), r, p.icon, p.color);
      // 人、任务与指路的字先占住位置；图标按要紧程度排，挤在一处时次要的缩成小点
      boxes.push([X(s.me.x), Y(s.me.z), 11, 11]); for (const t of goals) { const x = X(t.x), y = Y(t.z) - 26; boxes.push([x, y, 13, 16]); if (t.quest === q?.id) boxes.push([x, y - 22, wide(t.label), hh]); } if (aim) { const x = X(aim.x), y = Y(aim.z) - 16; boxes.push([x, y, 12, 14], [x, y - 20, wide(hint), hh]); }
      const pins = places.filter(p => p !== sel && placeKnown(f, p)).sort((a, b) => order(a) - order(b)), big: [number, number, number][] = sel ? [[X(sel.x), Y(sel.z), 21]] : []; if (sel) boxes.push([X(sel.x), Y(sel.z), 23, 23]);
      const show = pins.map(p => { const x = X(p.x), y = Y(p.z), r = size(p), on = !big.some(b => Math.hypot(b[0] - x, b[1] - y) < b[2] + r - 7); if (on) { big.push([x, y, r]); boxes.push([x, y, r, r]); } return on; });
      for (let i = pins.length - 1; i >= 0; i--) if (show[i]) pin(pins[i]); else { c.beginPath(); c.arc(X(pins[i].x), Y(pins[i].z), 5, 0, 6.2832); c.fillStyle = pins[i].color; c.fill(); c.lineWidth = 2; c.strokeStyle = '#17153b'; c.stroke(); }
      if (sel) label(sel.name, X(sel.x), Y(sel.z), 23, undefined, true); // 选中的石头先占住字的位置，最后再画，不会被别的盖住
      pins.forEach((p, i) => { if (show[i] && !p.dark && (v.k >= 1 || p.kind === 'gate' || p.kind === 'boss' || p.kind === 'way')) label(p.name, X(p.x), Y(p.z), size(p)); });
      if (sel) { c.beginPath(); c.arc(X(sel.x), Y(sel.z), 21 + Math.sin(now / 190) * 2, 0, 6.2832); c.fillStyle = '#ffdc20'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#17153b'; c.stroke(); pin(sel); }
      for (const t of goals) { const on = t.quest === q?.id, b = on ? Math.abs(Math.sin(now / 380)) * 5 : 0; badge(c, X(t.x), Y(t.z) - 24 - b, on ? 13 : 10, 'flag', on ? '#ffd98a' : '#c9d3bf'); if (on) text(t.label, X(t.x), Y(t.z) - 43 - b, '#ffe2a0'); }
      if (rm) for (const e of rm.extracts) { badge(c, X(e.x), Y(e.z), 14, 'exit', e.state === 'open' ? '#74d3a4' : '#a9b8ae'); text(e.name, X(e.x), Y(e.z) + 30); text(e.note, X(e.x), Y(e.z) + 48, '#d8dccb'); }
      for (const e of s.ents.values()) { const o = e.v; if (o.k === 'portal') badge(c, X(e.x), Y(e.z), 11, 'eye', '#d59bff'); else if (o.k === 'grave') badge(c, X(e.x), Y(e.z), 10, 'flag', '#c9d3bf'); else if (o.k === 'beast' && o.boss) badge(c, X(e.x), Y(e.z), 15, 'skull', '#ff5b3c'); else if (o.k === 'node' && s.want?.ids.includes(o.def ?? '') && (o.hpp ?? 1) > 0) { c.beginPath(); c.arc(X(e.x), Y(e.z), 3, 0, 6.2832); c.fillStyle = '#8ff0c4'; c.fill(); c.lineWidth = 1; c.strokeStyle = 'rgba(10,24,26,.8)'; c.stroke(); } }
      if (aim) { const x = X(aim.x), y = Y(aim.z) - 14 - Math.abs(Math.sin(now / 380)) * 5; badge(c, x, y, 12, 'down', '#8ff0c4'); text(hint, x, y - 18, '#c9ffe6'); }
      for (const k of marks.value) { const i = MARK(k.kind, k.by); badge(c, X(k.x), Y(k.z), 12, i.icon, i.color); text(i.label, X(k.x), Y(k.z) + 28); }
      const wp = waypoint.value; if (wp?.key === w.key) { c.setLineDash([5, 6]); c.lineWidth = 2; c.strokeStyle = '#ff5a4d'; c.beginPath(); c.moveTo(X(s.me.x), Y(s.me.z)); c.lineTo(X(wp.x), Y(wp.z)); c.stroke(); c.setLineDash([]); badge(c, X(wp.x), Y(wp.z), 13, 'pin', '#ff5a4d'); text(Math.round(Math.hypot(wp.x - s.me.x, wp.z - s.me.z)) + ' 米', X(wp.x), Y(wp.z) + 29); }
      for (const p of s.party.value) if (p.id !== s.you && p.world === w.key) { const e = s.ents.get(p.id), x = X(e?.x ?? p.x), y = Y(e?.z ?? p.z); c.beginPath(); c.arc(x, y, 7, 0, 6.2832); c.fillStyle = p.downed ? '#ff5a4d' : '#7cc7ff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke(); label(p.name, x, y, 9, '#d6eeff', true); }
      const pr = (now / 1600) % 1; c.beginPath(); c.arc(X(s.me.x), Y(s.me.z), 10 + pr * 18, 0, 6.2832); c.strokeStyle = `rgba(255,246,214,${0.7 * (1 - pr)})`; c.lineWidth = 2; c.stroke(); arrow(c, X(s.me.x), Y(s.me.z), s.me.rot, 12, '#ff5a4d');
    };
    raf = requestAnimationFrame(draw);
    // 手势
    const ps = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0; const at = (x: number, y: number): [number, number] => [v.x + (x - innerWidth / 2 - off()) / v.k, v.z + (y - innerHeight / 2) / v.k];
    const zoom = (k: number, x: number, y: number) => { const [a, b] = at(x, y); v.k = Math.max(minK() * 0.8, Math.min(8, v.k * k)); const [c1, d1] = at(x, y); v.x += a - c1; v.z += b - d1; clampV(); }, clampV = () => { const h = w.terrain.half; v.x = Math.max(-h, Math.min(h, v.x)); v.z = Math.max(-h, Math.min(h, v.z)); };
    const down = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); ps.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ps.size === 1) moved = 0; else { moved = 99; pinch = 0; } }, move = (e: PointerEvent) => {
      const p = ps.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (ps.size >= 2) { const [a, b] = [...ps.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; return; } moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) { v.x -= dx / v.k; v.z -= dy / v.k; clampV(); }
    }, up = (e: PointerEvent) => { if (!ps.delete(e.pointerId) || moved > 5 || ps.size) return; let [x, z] = at(e.clientX, e.clientY); const st = live.current.places.find(p => p.kind === 'way' && !p.dark && Math.hypot(p.x - x, p.z - z) * v.k < 24); if (st) return pickRef.current(st); setTo(null); const wp = waypoint.value; if (wp && wp.key === w.key && Math.hypot(wp.x - x, wp.z - z) * v.k < 16) { waypoint.value = null; return; } const near = live.current.places.find(p => placeKnown(f, p) && Math.hypot(p.x - x, p.z - z) * v.k < 16); if (near) { x = near.x; z = near.z; } if (Math.max(Math.abs(x), Math.abs(z)) < w.terrain.half) { waypoint.value = { key: w.key, x, z }; app.audio.ui('click'); } };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * 0.0028), e.clientX, e.clientY); };
    const cancel = (e: PointerEvent) => ps.delete(e.pointerId); cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel); cv.addEventListener('wheel', wheel, { passive: false }); return () => {
      cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', cancel); cv.removeEventListener('wheel', wheel);
    };
  }, [w, side]);
  const pickRef = useRef(pick); pickRef.current = pick;
  const wp = waypoint.value, mine = wp?.key === w.key, near = mine && Math.hypot(wp.x - s.me.x, wp.z - s.me.z) < 240, mates = s.party.value.length > 1, row = (p: Place, i: number) => { const d = Math.hypot(p.x - s.me.x, p.z - s.me.z); return <button key={i} class={cx('pl', to && to.id === p.id && p.kind === 'way' && 'act')} onClick={() => { focus(p.x, p.z); if (p.kind === 'way' && !p.dark) return pick(p); setTo(null); waypoint.value = { key: w.key, x: p.x, z: p.z }; app.audio.ui('click'); }}><i style={{ color: p.color }}><Ico id={p.icon} size={17} /></i><span><b>{p.name}</b>{p.note && <em>{p.note}</em>}</span><u>{bearing(p.x - s.me.x, p.z - s.me.z)} {Math.round(d)}米</u></button>; };
  return <div class="sh-atlas atlas on"><canvas ref={cvs} data-raw style={{ fontFamily: 'var(--title)' }} />
    {side && <aside class="scroll"><div class="hd"><h2>{w.def.name}</h2><p>{w.def.title}</p></div>
      <div class="facts"><span>{realm ? '秘境' : `第 ${s.day.value} 日　${shichen(s.time.value)} ${clockText(s.time.value)}`}</span>{!realm && <span>{WEATHER_NAME[s.weather.value]}</span>}<span>灵兽 Lv.{w.def.lv[0]}~{w.def.lv[1]}</span><span>已探明 {seenPct}%</span></div>
      <Tabs items={realm ? [['here', '此地'], ['party', '队友']] : [['here', '此地'], ['worlds', '八界'], ['party', '队友']]} value={tab} onChange={setTab} />
      {tab === 'party' ? <section><h4>队友</h4>{s.party.value.filter(p => p.id !== s.you).map(p => <button key={p.pid} class="pl" disabled={p.world !== w.key} onClick={() => focus(p.x, p.z)}><Ico id="party" /><b>{p.name}</b><u>{p.world !== w.key ? '别处' : p.downed ? '倒地' : Math.round(Math.hypot(p.x - s.me.x, p.z - s.me.z)) + ' 米'}</u></button>)}{!mates && <p>此刻独行</p>}</section> : tab === 'here' || realm ? <>{KIND.map(g => { const l = known.filter(p => g.k.includes(p.kind)), all = places.filter(p => g.k.includes(p.kind)).length; return all > 0 && <section key={g.n}><h4>{g.n}<span>{l.length}/{all}</span></h4>{l.map(row)}{!l.length && <p class="mute">尚未寻得，去雾中走走吧。</p>}</section>; })}</> : <Worlds app={app} />}
    </aside>}
    <div class={cx('ctl', !side && 'wide')}>{!side && <b class="nm">{w.def.name}</b>}<button class="ib" aria-expanded={side} onClick={() => setSide(!side)} aria-label={side ? '收起侧栏' : '地标列表'}><Ico id={side ? 'back' : 'map'} /></button><button class="ib" onClick={() => { const v = view.current; v.x = s.me.x; v.z = s.me.z; }} aria-label="回到自身"><Ico id="party" /></button><button class="ib" onClick={() => { view.current.k = Math.min(8, view.current.k * 1.4); }} aria-label="放大"><Ico id="plus" /></button><button class="ib" onClick={() => { view.current.k = Math.max(minK() * 0.8, view.current.k / 1.4); }} aria-label="缩小"><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14" /></svg></button><button class="ib" onClick={close} aria-label="关闭地图"><Ico id="close" /></button></div>
    <div class="foot">{to ? <><Btn sm onClick={() => setTo(null)}>算了</Btn><Btn kind="pri" onClick={() => go(to)}><Ico id="way" size={18} />传送到「{to.name}」</Btn></> : mine ? <><Btn sm onClick={() => { waypoint.value = null; }}>撤去路标</Btn>{mates && <Btn sm kind="pri" disabled={!near} title={near ? '' : '太远了，仅能指示 240 米内的地点'} onClick={() => { app.send({ c: 'ping3d', x: wp.x, y: w.terrain.height(wp.x, wp.z), z: wp.z, kind: 'go' }); close(); }}>指给队友</Btn>}</> : <span>{data?.way ? '点一块亮着的传送石，就能过去' : touch.value ? '轻点钉下路标　双指缩放' : <>左键钉下路标　滚轮缩放　拖动平移　<Key k="M" sm />关闭</>}</span>}</div>
  </div>;
}
function Worlds({ app }: { app: App }) {
  const p = app.store.progress.value, cur = app.store.world.value?.def.id;
  return <section class="worlds">{WORLDS.map(w => { const open = p.worlds.includes(w.id as never), b = w.boss && getSpecies(w.boss.sp), dead = b && p.bossKills[b.id]; return <div key={w.id} class={cx('wd', !open && 'shut', cur === w.id && 'cur')}>
    <h3>{w.name}<em>{w.title}</em></h3><div class="row wrap" style={{ gap: 6 }}><span class="mute">Lv.{w.lv[0]}~{w.lv[1]}</span>{b && <><ElTag el={b.element} sm /><span class={dead ? 'good' : ''}>{open || dead ? b.name : '界主未明'}{dead ? `　已胜 ${dead} 次` : ''}</span></>}</div>
    {!open && w.unlock.map((g, i) => <p key={i} class="cond">{i > 0 && <i>或</i>}{g.map(c => c.text).join('，并')}{g.some(c => c.t === 'offer') && <span class="mute">（持有 {g.flatMap(c => c.t === 'offer' ? c.items : []).map(x => `${getItem(x.id)?.name} ${app.store.bag.value.reduce((a, b) => a + (b?.id === x.id ? b.n : 0), 0)}/${x.n}`).join('、')}）</span>}</p>)}{cur === w.id && <span class="here">身在此界</span>}
  </div>; })}<p class="mute">在星门按 F 可往来于已开启的世界。</p></section>;
}
