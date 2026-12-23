/** 右侧任务追踪与左侧教学引导 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { getQuest, getNpc } from '../../../shared/data';
import { getLocal, setLocal } from '../../net/saves';
import { cx } from '../kit';
import { Ico, Key, Keyed } from '../icons';
import { beat, compact, route, savePrefs, touch, ui } from '../local';
import { bearing } from './minimap';
import { bossNow } from './top';
import { goalNeed, questTargets, trackedQuest } from './mapdata';

const CH = { main: '主线', side: '支线', world: '门径' } as const;
export function Tracker({ app }: { app: App }) {
  const s = app.store, st = trackedQuest(s); beat.value; if (!st || s.realm.value) return null; const q = getQuest(st.id); if (!q) return null;
  const w = s.info, t = w ? questTargets(s, w).find(x => x.quest === q.id) : undefined, d = t ? Math.hypot(t.x - s.me.x, t.z - s.me.z) : 0, open = ui.tracker.value;
  return <div class={cx('track', !open && 'shut')}><button class="on hd" onClick={() => { ui.tracker.value = !open; savePrefs(); }} aria-expanded={open}><em>{CH[q.chapter]}</em><b>{q.name}</b></button>
    {open && <ul>{q.goals.map((g, i) => { const n = goalNeed(g.g), v = Math.min(n, st.prog[i] ?? 0); return <li key={i} class={cx(v >= n && 'ok')}><span>{g.text}</span>{n > 1 && <b>{v}/{n}</b>}</li>; })}{st.done && q.npc && <li class="turn">去找{getNpc(q.npc)?.name}复命</li>}{t && <li class="dist"><Ico id="flag" size={13} />{bearing(t.x - s.me.x, t.z - s.me.z)} {Math.round(d)} 米</li>}</ul>}
  </div>;
}

// ───── 教学 ─────
/** 初始身法练习：做到即打勾 */
const BASIC = [['WASD', '移动', '左侧摇杆'], ['鼠标', '转动镜头', '拖动画面'], ['空格', '跳跃', '跳跃键'], ['Shift', '点按闪避，按住疾跑', '闪避键']] as const;
function Basics({ app }: { app: App }) {
  const [ok, set] = useState([false, false, false, false]), from = useRef({ x: app.store.me.x, z: app.store.me.z, yaw: app.ctl.yaw }), done = (i: number) => set(o => o[i] ? o : o.map((v, j) => v || j === i)); beat.value;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space') done(2); if (e.key === 'Shift') done(3); }, p = (e: PointerEvent) => { const t = e.target as HTMLElement; if (t.closest?.('.jump')) done(2); if (t.closest?.('.dodge')) done(3); }; addEventListener('keydown', k, true); addEventListener('pointerdown', p, true); return () => { removeEventListener('keydown', k, true); removeEventListener('pointerdown', p, true); }; }, []);
  useEffect(() => { const f = from.current; if (Math.hypot(app.store.me.x - f.x, app.store.me.z - f.z) > 3) done(0); if (Math.abs(app.ctl.yaw - f.yaw) > 0.5) done(1); });
  const all = ok.every(Boolean); useEffect(() => { if (!all) return; const t = setTimeout(() => app.send({ c: 'tutorial', step: 1 }), 900); return () => clearTimeout(t); }, [all]);
  return <div class="coach basics"><h4>舒展筋骨</h4>{BASIC.map(([k, t, m], i) => <div key={k} class={cx('b', ok[i] && 'ok')}>{touch.value ? <b>{m}</b> : <Key k={k} sm />}<span>{t}</span></div>)}</div>;
}
/** 情境提示：条件首次满足时出现一次 */
type Hint = [id: string, when: (a: App) => boolean, text: string];
const HINTS: Hint[] = [
  ['hungry', a => (a.store.vit.value?.hunger ?? 99) < 25, '腹中空空，生命将缓缓流失。按 Tab 打开行囊食用料理，或把食物拖入快捷栏，按 1-8 选中后左键享用。'],
  ['hot', a => (a.store.vit.value?.temp ?? 20) > 33, '酷热难耐，会持续受伤。换上水系、冰系的幻化可以耐热，冰饮与夜色也能解暑。'],
  ['cold', a => (a.store.vit.value?.temp ?? 20) < 9, '寒气侵骨，会持续受伤。换上焰系幻化、喝碗热汤，或靠近火盆与暖炉。'],
  ['weak', a => { const s = a.store; if (!s.bag.value.some(i => i?.id.startsWith('talisman'))) return false; for (const e of s.ents.values()) if (e.v.k === 'beast' && e.v.owner === undefined && !e.v.boss && e.hpr > 0 && e.hpr < 0.35 && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 14) return true; return false; }, '它已气力不支——按 T 投出契符，正是结契的好时机。沉睡、冻结与泡牢中的灵兽更易成功。'],
  ['ult', a => (a.store.vit.value?.ult ?? 0) >= 100 && !!a.store.loadout.value?.compiled.ult, '真气已满！按 V 化为阵眼灵兽的真身。'],
  ['combo', a => !!a.store.loadout.value?.compiled.combo, '羁绊相合，领悟了合体技——按 Z 施放。'],
  ['realm', a => !!a.store.realm.value, '秘境之中，唯有带出去的才算自己的。按 Tab 整理灵囊，把最贵重的放进保险格；留意上方的时辰与撤离点。'],
  ['night', a => !a.store.realm.value && a.store.time.value > 0.78 && a.store.day.value === 1, '入夜了，有些灵兽只在此时现身。对着床按 F 可以睡到天明。'],
];
const shown = new Set(getLocal<{ l: string[] }>('hints', { l: [] }).l);
function useHint(app: App): [string | null, () => void] {
  const [cur, set] = useState<string | null>(null), b = beat.value; const at = useRef(0);
  useEffect(() => { if (cur) { if (performance.now() - at.current > 14000) set(null); return; } if (b % 8) return; for (const [id, when, text] of HINTS) if (!shown.has(id) && when(app)) { shown.add(id); setLocal('hints', { l: [...shown] }); at.current = performance.now(); set(text); return; } }, [b, cur]);
  return [cur, () => set(null)];
}
export function Coach({ app }: { app: App }) {
  const s = app.store, p = s.profile.value, [hint, shut] = useHint(app), st = trackedQuest(s), q = st && getQuest(st.id), small = compact.value, [peek, setPeek] = useState(true), on = small ? peek : ui.coach.value;
  useEffect(() => { if (!small) return; setPeek(true); const t = setTimeout(() => setPeek(false), 14000); return () => clearTimeout(t); }, [q?.id, small]);   // 小屏：新任务露面片刻后自行收起
  if (!p || route.value) return null;
  if (hint) return <div class="coach hint"><p><Keyed text={hint} /></p><button class="on x" onClick={shut} aria-label="知道了"><Ico id="close" size={15} /></button></div>;
  if (s.realm.value || bossNow(app)) return null; if (p.tutorial < 1 && p.lv <= 2) return <Basics app={app} />; if (!q?.tip || q.chapter !== 'main') return null; const toggle = () => { if (small) return setPeek(!on); ui.coach.value = !on; savePrefs(); };
  if (!on) return <button class="coach-tab on" onClick={toggle} aria-label="展开指引">{touch.value ? <Ico id="help" size={18} /> : <Key k="H" sm />}指引</button>;
  return <div class="coach"><h4>{q.name}</h4><p><Keyed text={q.tip} /></p><button class="on x" onClick={toggle} aria-label="收起指引">{touch.value ? <Ico id="close" size={15} /> : <Key k="H" sm />}</button></div>;
}
