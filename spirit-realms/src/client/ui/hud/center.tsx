/** 画面中央：准星、命中反馈、交互提示、建造提示、世界标记（投影到屏幕） */
import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import * as THREE from 'three';
import type { App } from '../../app';
import type { WeaponType } from '../../../shared/types';
import { getBuilding, getItem, getNode } from '../../../shared/data';
import { unitH, hostile } from '../../input/aim';
import { cx } from '../kit';
import { Ico, icoSvg, Key } from '../icons';
import { marks, portrait, route, touch, waypoint, ui } from '../local';
import { HousePrompt } from './attach';
import { chest } from '../../input/array';
import { perch } from '../../input/attach';
import { guideAim } from './guide';
import { questTargets, trackedQuest } from './mapdata';
import { folded } from './quest';
import { holdProps, released } from '../press';
import { press } from './skills';

// ───── 准星 ─────
type Aim = 'melee' | 'shot' | 'heavy' | 'cast' | 'throw';
const KIND: Record<WeaponType, Aim> = { sword: 'melee', greatsword: 'melee', dagger: 'melee', spear: 'melee', hammer: 'melee', scythe: 'melee', fist: 'melee', whip: 'melee', umbrella: 'melee', bow: 'shot', gun: 'shot', cannon: 'heavy', staff: 'cast', fan: 'cast', ring: 'cast', lute: 'cast' };
const SHAPE: Record<Aim, preact.JSX.Element> = {
  melee: <><circle cx="24" cy="24" r="1.800" class="f" /><path d="M24 11v6M24 31v6M11 24h6M31 24h6" /></>, shot: <><circle cx="24" cy="24" r="1.400" class="f" /><path d="M24 11v6M24 31v6M11 24h6M31 24h6" /></>,
  heavy: <><path d="M12 17v-5h5M31 12h5v5M36 31v5h-5M17 36h-5v-5" /><circle cx="24" cy="24" r="2" class="f" /></>, cast: <><circle cx="24" cy="24" r="9" stroke-dasharray="9.500 4.640" /><circle cx="24" cy="24" r="1.600" class="f" /></>, throw: <><path d="M15 20l9-9 9 9M24 33v2M24 28v2" /><circle cx="24" cy="24" r="1.600" class="f" /></>,
};
const hit = signal<{ k: number; crit: boolean; kill: boolean }>({ k: 0, crit: false, kill: false });
export function Crosshair({ app }: { app: App }) {
  const s = app.store, H = app.ctl.hud, h = hit.value, w = s.loadout.value?.compiled.basic.type ?? 'fist', mode = H.mode.value, [x, y] = H.cursor.value, odds = H.odds.value;
  useEffect(() => s.on('fx', e => { if (e.f === 'dmg' && !e.heal && e.src === s.you && e.id !== s.you && e.n > 0) { const t = s.ents.get(e.id); hit.value = { k: hit.value.k + 1, crit: !!e.crit, kill: !!t && t.hpr <= 0.001 }; } }), []);
  if (route.value || H.build.value) return null; const t = H.target.value ? s.ents.get(H.target.value) : undefined, foe = t && (t.v.faction === 'wild' || t.v.faction === 'raider' || t.v.k === 'beast' && t.v.owner === undefined);
  const mark = SHAPE[mode === 'throw' ? 'throw' : mode !== 'normal' ? 'melee' : KIND[w]];
  return <div data-free class={cx('aim', !!foe && 'enemy', !foe && !!H.focus.value && 'use')} style={{ transform: `translate(${x}px,${y}px)` }}><svg viewBox="0 0 48 48">{mark}<g class="fine">{mark}</g></svg>
    {h.k > 0 && <svg key={h.k} class={cx('hit', h.crit && 'crit', h.kill && 'kill')} viewBox="0 0 48 48"><path d="M14 14l5 5M34 14l-5 5M14 34l5-5M34 34l-5-5" /></svg>}
    {odds !== null && <span class="odds" style={{ color: odds > 0.6 ? 'var(--jade)' : odds > 0.25 ? 'var(--gold)' : 'var(--verm)' }}><em>结契</em>{Math.round(odds * 100)}%</span>}</div>;
}
// ───── 交互与建造提示 ─────
/** 排不下时只在两字词之间折行，末尾不甩单字：领取|成品|×12、投喂|灵莓干 */
const words = (t: string) => (t.match(/\S{2}(?!\S(?:\s|$))|\S+|\s/g) ?? []).flatMap((w, i) => i ? [<wbr />, w] : [w]);
export function Prompt({ app }: { app: App }) {
  const H = app.ctl.hud, f = H.focus.value, b = H.build.value, tch = touch.value; if (route.value) return null;
  if (b) { const wreck = b.def === 'demolish', d = getBuilding(b.def); return <div class={cx('prompt build', !b.ok && 'no')}><b>{wreck ? '拆除' : d?.name ?? '营造'}</b>{!b.ok && b.why && <span class="why">{b.why}</span>}{!tch && <><span><Key k="左键" sm />{wreck ? '拆下' : '放置'}</span>{!wreck && <><span><Key k="R" sm />旋转</span><span><Key k="Q" sm /><Key k="E" sm />升降{b.lift ? ` ${b.lift > 0 ? '+' : ''}${b.lift}` : ''}</span></>}<span><Key k="X" sm />{wreck ? '营造' : '拆除'}</span><span><Key k="右键" sm />退出</span></>}</div>; }
  const a = app.store.attaching.value ? app.store.trial.value : undefined;
  if (a?.aim) return null;
  if (a && app.store.carried.value !== undefined) return <HousePrompt app={app} />;
  if (!f) return null; const hold = H.hold.value, no = H.act.value.warn && H.act.value.id === f.id && 'why';
  const v = app.store.ents.get(f.id)?.v;
  // 焦点每 0.1 秒更新一次，受击那帧直接收起旧提示。
  if (a && v && (perch(v) || chest(v))) return <HousePrompt app={app} />;
  if (a?.fighting && !v?.data?.gong) return null;
  // 触屏：以攻击键为原点，主动作压在它左下，次动作与名字叠在外侧（位置都在 phone.css）
  if (tch) return <div class="prompt tap">{f.acts.slice(0, 3).map((a, i) => { const t = (i === 0 && a.key !== 'F' ? '按住' : '') + a.label; return <button key={i} class={cx('on', t.length > 4 && 'long')} {...holdProps((d, e) => { if (i === 0) press(app, 'interact', d); else if (released(e)) app.ctl.doAct(i); })}>{i === 0 && <Ico id="hand" size={22} />}<span>{words(t)}</span>{i === 0 && hold > 0 && <i class="hold" style={{ transform: `scaleX(${hold})` }} />}</button>; })}{!(a && v?.data?.gong) && <b>{words(f.label)}{f.note && <small class={no || undefined}>{f.note}</small>}</b>}</div>;
  return <div class="prompt"><b>{f.label}</b>{f.note && <span class={cx('note', no)}>{f.note}</span>}{f.acts.map((a, i) => <span key={i}><Key k={a.key} sm />{a.label}</span>)}{hold > 0 && <i class="hold" style={{ transform: `scaleX(${hold})` }} />}</div>;
}
// ───── 世界标记 ─────
interface Pin { id: string; x: number; y: number; z: number; icon: string; color: string; label: string; near: number; /** 在画面里且近于此距离时，头顶名牌已经说清，不再叠一个标记 */ tag?: number; /** 队友亲手标的：叠在别的标记上时往上挪，不隐藏 */ say?: boolean }
/** 玩家之间的招呼；其余种类是幻技探出来的宝物、矿点 */
const SAY = ['go', 'enemy', 'loot', 'help', 'mine'];
const v3 = new THREE.Vector3();
/** 每帧投影；DOM 节点按 id 复用，屏外贴边并带箭头 */
export function Pins({ app }: { app: App }) {
  const box = useRef<HTMLDivElement>(null), lock = useRef<SVGSVGElement>(null);
  const corners = 'M12 36V12H36M114 12h24v24M138 114v24h-24M36 138H12v-24';
  useEffect(() => {
    const nodes = new Map<string, HTMLDivElement>(); let raf = 0, list: Pin[] = [], n = 0, card: DOMRect | undefined;
    const gather = (): Pin[] => {
      const s = app.store, w = s.info, out: Pin[] = []; if (!w) return out; const gy = (x: number, z: number) => Math.max(w.terrain.height(x, z), w.terrain.water ?? -1e9) + 2.6, me = s.me;
      const a = s.trial.peek();
      if (a?.tour === 'free' && !a.aim && !document.querySelector('.hud .attach-guide')) for (const { v } of s.ents.values()) {
        const gong = v.data?.gong, well = v.def === 'well' && !v.hosts?.length;
        if (gong || well) out.push({ id: 'yard' + v.id, x: v.x, y: v.y + (gong ? 1.7 : 2.8), z: v.z, icon: 'down', color: gong ? '#ffd98a' : '#8ff0c4', label: gong ? '再来一个对手' : '青石灵井', near: 3.4 });
      }
      // 任务卡收起时只由小地图和任务行指路，展开着才在场景里也立标记
      const tq = trackedQuest(s), guiding = !app.trial && !!tq && ui.coach.value && !folded(tq.id), q = guiding && tq; if (q) for (const t of questTargets(s, w)) if (t.quest === q?.id) out.push({ id: 'q' + t.x + t.z, x: t.x, y: gy(t.x, t.z), z: t.z, icon: 'flag', color: '#ffd98a', label: t.label, near: 7 });
      const gm = guiding && guideAim(app); if (gm) { const v = gm.e?.v, h = v?.k === 'plot' ? 0.9 : v?.k === 'beast' ? 1.9 : Math.min(3.2, (getNode(v?.def ?? '')?.height ?? getBuilding(v?.def ?? '')?.size[1] ?? 1.4) + 0.7); out.push({ id: 'guide', x: gm.x, y: gm.e ? gm.e.y + h : gy(gm.x, gm.z), z: gm.z, icon: 'down', color: '#8ff0c4', label: gm.label, near: 1.6 }); }
      const wp = waypoint.value; if (wp && wp.key === w.key) { if (Math.hypot(wp.x - me.x, wp.z - me.z) < 5) waypoint.value = null; else out.push({ id: 'wp', x: wp.x, y: gy(wp.x, wp.z), z: wp.z, icon: 'pin', color: '#ff8f78', label: '路标', near: 5 }); }
      const now = performance.now(); for (const m of marks.value) if (m.until > now) out.push({ id: 'm' + m.key, x: m.x, y: m.y + 1.6, z: m.z, ...MARK(m.kind, m.by), near: 0, say: SAY.includes(m.kind) });
      const r = s.realm.value; if (r) for (const e of r.extracts) out.push({ id: 'e' + e.id, x: e.x, y: gy(e.x, e.z), z: e.z, icon: 'exit', color: e.state === 'open' ? '#74d3a4' : '#9fb0a6', label: e.name, near: 6 });
      for (const p of s.party.value) if (p.id !== s.you && p.world === w.key) { const e = s.ents.get(p.id); out.push({ id: 'p' + p.id, x: e?.x ?? p.x, y: (e ? e.y : gy(p.x, p.z) - 2.6) + 2.4, z: e?.z ?? p.z, icon: p.downed ? 'help' : 'party', color: p.downed ? '#ff8f78' : '#8fd3ff', label: p.name, near: p.downed ? 0 : 14, tag: p.downed && e ? 20 : 0 }); }
      // 标记叠在一起时让近的、要紧的先占位（见下）
      const rank = (p: Pin) => p.id[0] === 'm' ? (p.say ? 0.5 : 1) : 0; return out.sort((a, b) => rank(a) - rank(b) || Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    };
    const loop = () => {
      raf = requestAnimationFrame(loop); const el = box.current; if (!el || !app.playing) return; if (n++ % 12 === 0) { list = gather(); card = document.querySelector('.hud .track')?.getBoundingClientRect(); } const cam = app.engine.camera, W = innerWidth, H = innerHeight, me = app.store.me, live = new Set<string>(), hide = !!route.value, put: [number, number][] = [];
      // 与标记共用一次投影更新。按模型高度估算框宽，屏幕后方的目标不画。
      const h = app.ctl.hud, ring = lock.current, id = h.lockId?.value || h.snare?.value?.id, target = app.store.ents.get(id || h.target.value);
      if (ring) {
        let on = false;
        if (!hide && !h.build.value && target && target.hpr > 0 && (id || (hostile(app, target) && (target.hpr < .999 || target.v.mood === 'angry')))) {
          const { x, y, z } = target, base = v3.set(x, y, z).project(cam).y;
          v3.set(x, y + unitH(app, target), z).project(cam);
          if (v3.z < 1) {
            const side = Math.max(touch.value ? 78 : 104, Math.min(H * .39, (v3.y - base) * H * .94));
            ring.style.width = (app.store.vit.peek()?.ultOn && !id ? side * .72 : side) + 'px';
            ring.style.transform = `translate(${(v3.x + 1) * W / 2}px,${(1 - (base + v3.y) / 2) * H / 2}px)`;
            on = true;
          }
        }
        ring.style.display = on ? '' : 'none';
      }
      const rx = W * (portrait.value ? .3 : .36), ry = H * .35, tk = touch.value, up = H > W, rr = tk && !up ? W * .175 : rx, rb = (r: boolean) => tk ? H * (up ? r ? .02 : .17 : H < 600 ? .12 : .18) : ry;   // 触屏右下与底部是按键，标记停在外面
      for (const p of list) {
        const d = Math.hypot(p.x - me.x, p.z - me.z); if (hide || d < p.near) continue; live.add(p.id); let e = nodes.get(p.id);
        if (!e) { e = document.createElement('div'); e.className = p.id === 'guide' ? 'pin guide' : 'pin'; e.innerHTML = '<i></i><span></span><em></em><s></s>'; nodes.set(p.id, e); el.appendChild(e); }
        v3.set(p.x, p.y, p.z).project(cam); const behind = v3.z > 1; let dx = v3.x * (behind ? -1 : 1) * W / 2, dy = -v3.y * (behind ? -1 : 1) * H / 2; if (behind && dy < 1) dy = Math.max(1, Math.abs(dx) * 0.4); const l = Math.max(.001, Math.abs(dx / (dx > 0 ? rr : rx)), Math.abs(dy / (dy > 0 ? rb(dx > 0) : ry))), off = behind || l > 1;
        if (off) { dx /= l; dy /= l; e.style.setProperty('--a', Math.atan2(dy, dx) + 'rad'); } const sx = W / 2 + dx; let sy = H / 2 + dy; /* 别钻到任务卡底下，挪到卡的下沿 */ if (card && sx > card.left - 26 && sx < card.right + 26 && sy > card.top - 40 && sy < card.bottom + 34) sy = card.bottom + 34; const hit = () => put.some(([x, y]) => Math.abs(x - sx) < 34 && Math.abs(y - sy) < 40); if (off || p.say) for (let i = 0; i < 4 && hit(); i++) sy += sy < H * .35 ? 44 : -44; const over = !off && d < (p.tag ?? 0) || !p.say && (off || p.id[0] === 'm') && hit(); e.style.display = over ? 'none' : ''; if (over) continue; put.push([sx, sy]);
        e.classList.toggle('off', off); e.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; const lb = p.label, ds = d < 1000 ? Math.round(d) + 'm' : '';
        const sp = e.children[1] as HTMLElement, em = e.children[2] as HTMLElement; if (sp.textContent !== lb) sp.textContent = lb; if (em.textContent !== ds) em.textContent = ds; e.style.setProperty('--c', p.color); if (e.dataset.i !== p.icon) { e.dataset.i = p.icon; e.children[0].innerHTML = icoSvg(p.icon); }
      }
      for (const [k, e] of nodes) if (!live.has(k)) { e.remove(); nodes.delete(k); }
    };
    raf = requestAnimationFrame(loop); return () => { cancelAnimationFrame(raf); nodes.clear(); };
  }, []);
  return <div class="pins" ref={box}><svg class="lock" viewBox="0 0 150 150" ref={lock} data-free>
    <path d={corners} vector-effect="non-scaling-stroke" stroke-width={touch.value ? 3.6 : 6} />
    <path d={corners} vector-effect="non-scaling-stroke" stroke="var(--sun)" stroke-width={touch.value ? 1.8 : 3} />
  </svg></div>;
}
export const MARK = (kind: string, by: string): { icon: string; color: string; label: string } => {
  const t: Record<string, [string, string, string]> = { go: ['pin', '#8fd3ff', '前往此处'], enemy: ['skull', '#ff7a5e', '小心敌人'], loot: ['chest', '#e6bd63', '这里有好东西'], help: ['help', '#ff8f78', '需要支援'], mine: ['pin', '#c9d3bf', '归我'], chest: ['chest', '#e6bd63', by], lock: ['lock', '#9fe0c4', by], ore: ['pin', '#8fe0ff', by], exit: ['exit', '#74d3a4', by] };
  const m = t[kind] ?? t.go; return { icon: m[0], color: m[1], label: SAY.includes(kind) ? `${by}：${m[2]}` : m[2] };
};
