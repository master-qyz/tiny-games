/** 任务卡：任务名、目标与进度、眼下这一步「怎么做」合在一张里，默认展开。特殊提示另见 tips.tsx */
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import type { QuestDef } from '../../../shared/types';
import { getNpc, getQuest } from '../../../shared/data';
import { cx } from '../kit';
import { Ico, Keyed } from '../icons';
import { beat, compact, saveId, savePrefs, touch, ui, vh, vw } from '../local';
import { bossNow, foeNow } from './top';
import { guideAim, guideOf, type Guide } from './guide';
import { goalNeed, questTargets, trackedQuest } from './mapdata';
import { learnt, urged } from './swipe';

const CH = { main: '主线', side: '支线', world: '支线' } as const;
type State = { id: string; prog: number[]; done?: boolean };
/** 收起只对当前这一桩任务有效：换了任务、换了存档都重新展开 */
const foldKey = (id: string) => saveId.value + ':' + id;
export const folded = (id: string) => !ui.tracker.value || ui.fold.value === foldKey(id);
const fold = (id: string, v: boolean) => { ui.fold.value = v ? foldKey(id) : ''; if (!v) ui.tracker.value = true; savePrefs(); };

/** 手机与竖屏地方小：交战时任务卡让成一行，打完两秒多再展开 */
function useFight(app: App) {
  const hot = touch.value && (compact.value || vh.value > vw.value) && !!(bossNow(app) || foeNow(app)), [v, set] = useState(false);
  useEffect(() => { if (hot) return set(true); const t = setTimeout(() => set(false), 2500); return () => clearTimeout(t); }, [hot]); return v;
}
/** 刚达成的目标（i 为序号）或刚了结的整桩任务（i=-1）：亮两秒多 */
function useWin(app: App, st?: State, q?: QuestDef) {
  const ok = q && st ? q.goals.map((g, i) => (st.prog[i] ?? 0) >= goalNeed(g.g)) : [], last = useRef<{ id: string; ok: boolean[] } | undefined>(undefined), [win, set] = useState<{ i: number; text: string } | null>(null);
  useEffect(() => {
    const l = last.current; last.current = st && { id: st.id, ok }; if (!l || !st || !q) return;
    if (l.id === st.id) { const i = ok.findIndex((v, k) => v && !l.ok[k]); if (i >= 0) { set({ i, text: q.goals[i].text }); app.audio.ui('ok'); } }
    else if (app.store.quests.value.done.includes(l.id)) set({ i: -1, text: getQuest(l.id)?.name ?? '' });
  }, [(st?.id ?? '') + ok.map(Number).join('')]);
  useEffect(() => { if (!win) return; const t = setTimeout(() => set(null), 2600); return () => clearTimeout(t); }, [win]); return win;
}

// ───── 头两步：会走、会看 ─────
/** 当前环境锁不住鼠标（嵌在别的网页里时常见）：改为按住右键拖动转镜头 */
const dragLook = signal(false); document.addEventListener('pointerlockerror', () => { dragLook.value = true; });
/** 全新的玩家先学会走与看，写法仍是「怎么做成这个目标」；会了、或已经动手采集便不再说。返回空串表示不必教 */
function useBasics(app: App, g: Guide | null): string {
  const s = app.store, p = s.profile.value, m01 = s.quests.value.active.find(q => q.id === 'm01'), teach = !!p && p.tutorial < 1 && p.lv <= 2, from = useRef<{ x: number; z: number; yaw: number; turn: number; at: number } | undefined>(undefined), [walked, setWalked] = useState(false), [looked, setLooked] = useState(false);
  if (teach && !from.current) from.current = { x: s.me.x, z: s.me.z, yaw: app.ctl.yaw, turn: 0, at: performance.now() };
  useEffect(() => {
    if (!teach) return; const k = (e: PointerEvent) => { if ((e.target as HTMLElement).id === 'gl' && !touch.value) setTimeout(() => { if (!document.pointerLockElement && !app.ctl.hud.locked.value) dragLook.value = true; }, 900); };
    addEventListener('pointerdown', k, true); return () => removeEventListener('pointerdown', k, true);
  }, [teach]);
  useEffect(() => { const f = from.current; if (!teach || !f) return; if (Math.hypot(s.me.x - f.x, s.me.z - f.z) > 3) setWalked(true); f.turn += Math.abs(app.ctl.yaw - f.yaw); f.yaw = app.ctl.yaw; if (f.turn > .5) setLooked(true); });   // 左看右看又转回来也算会了
  const t = touch.value, sw = t && app.settings.swipe.value ? learnt.value : { jump: true, dodge: true }, on = from.current ? performance.now() - from.current.at : 0, turned = looked || on > 40000, flick = teach && walked && turned && g?.i === 0 && on < 90000 ? !sw.jump ? 'jump' : !sw.dodge ? 'dodge' : null : null;
  useEffect(() => { urged.value = flick; return () => { urged.value = null; }; }, [flick]);
  const past = teach && (walked && turned && !flick || !m01 || m01.prog.some(n => n > 2)); useEffect(() => { if (past) app.send({ c: 'tutorial', step: 1 }); }, [past]);
  if (!teach || past || g?.i !== 0) return ''; const drag = dragLook.value;
  if (!walked) return t ? '推左边的摇杆走路，顺着上面的箭头走到树旁。' : '按 WASD 走路，顺着上面的箭头走到树旁。';
  if (flick) return flick === 'jump' ? '手指按住右下的攻击键，往上一滑就跳起来，试一下。' : '再按住攻击键往左一滑，就能翻滚躲开扑来的东西。';
  return t ? '手指按住画面空处拖动，就能转头看，找找那棵树。' : drag ? '按住 右键 拖动，就能转头看，找找那棵树。' : app.ctl.hud.locked.value ? '移动鼠标就能转头看，找找那棵树。' : '先在画面上点一下，再移动鼠标就能转头看（按 Esc 放开鼠标）。';
}

/** 键名画成键帽；「」里的按钮名、东西名标白，短的不拆行 */
const How = ({ text }: { text: string }) => <>{text.split(/(「[^」]+」)/).map((x, i) => i % 2 ? <b key={i} class={cx('it', x.length < 10 && 'nb')}>{x}</b> : <Keyed key={i} text={x} />)}</>;
export function Tracker({ app }: { app: App }) {
  const s = app.store, st = trackedQuest(s) as State | undefined, q = st && getQuest(st.id), fight = useFight(app), [peek, setPeek] = useState(false), win = useWin(app, st, q), g = guideOf(app), basics = useBasics(app, g); beat.value;
  useEffect(() => setPeek(false), [fight, st?.id]);
  if (!st || !q || s.realm.value) return null;
  const npc = st.done && q.npc ? getNpc(q.npc) : undefined, aim = guideAim(app), to = aim ?? (s.info ? questTargets(s, s.info).find(x => x.quest === q.id) : undefined), dx = to ? to.x - s.me.x : 0, dz = to ? to.z - s.me.z : 0, d = Math.hypot(dx, dz);
  const shut = folded(q.id), open = !shut && (!fight || peek), now = Math.max(0, q.goals.findIndex((x, i) => (st.prog[i] ?? 0) < goalNeed(x.g))), val = (i: number) => Math.min(goalNeed(q.goals[i].g), Math.max(0, st.prog[i] ?? 0));
  const num = (i: number) => { const n = goalNeed(q.goals[i].g), v = val(i); return n > 1 ? <b class="num">{v}/{n}</b> : null; }, back = `回去找${npc?.name}复命`;
  const how = basics || (aim?.wait ? `最近的一处${aim.label}还没长好（约 ${aim.wait} 秒），先往那边走。` : g?.text), tag = <em class={q.chapter}>{CH[q.chapter]}</em>;
  // 箭头按镜头朝向转：朝上就是正前方
  const far = to && d > 1.5 && <span class="dist num"><i style={{ rotate: app.ctl.yaw - Math.atan2(dx, dz) + 'rad' }}><Ico id="aim" size={13} /></i>{Math.round(d)}米</span>;
  const done = win && <span class="win" key={win.text}><Ico id="check" size={15} />{win.i < 0 ? '任务完成' : '完成'}：{win.text}</span>;
  if (!open) return <button class="track line on" onClick={() => fight ? setPeek(true) : fold(q.id, false)} aria-expanded={false} aria-label={`展开任务：${q.name}`}><span class="hd">
    {tag}<span class="nm">{fight && g?.war ? g.war : npc ? back : q.goals[now].text}</span>{!npc && !(fight && g?.war) && num(now)}{far}<Ico id="down" size={14} />{done}</span></button>;
  return <div class="track open on" onClick={() => app.ui.open('quests')} title="点开看全部任务">
    <div class="hd">{tag}<b class="nm">{q.name}</b>{q.goals.length > 1 && <small class="num">{q.goals.filter((_, i) => val(i) >= goalNeed(q.goals[i].g)).length}/{q.goals.length}</small>}{far}{done}</div>
    {q.goals.map((x, i) => { const ok = val(i) >= goalNeed(x.g); return <div key={i} class={cx('goal', ok ? 'ok' : i === now && !npc && 'now', win?.i === i && 'just')}><i>{ok && <Ico id="check" size={12} />}</i><span>{x.text}</span>{num(i)}</div>; })}
    {npc && <div class="goal now"><i /><span>{back}</span></div>}
    {ui.coach.value && how && <p class="how" key={q.id + now}><b><Ico id="bulb" size={13} />怎么做</b><How text={how} /></p>}
    <button class="on fold" onClick={e => { e.stopPropagation(); if (fight) setPeek(false); else fold(q.id, true); }} aria-expanded aria-label="收起任务"><Ico id="up" size={15} /></button>
  </div>;
}
