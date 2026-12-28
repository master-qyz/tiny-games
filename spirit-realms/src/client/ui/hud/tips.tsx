/**
 * 特殊提示：平时不出现，碰上要紧事才在顶部中间亮一条黄签，几秒后或事情过去就消失；一次只亮一条。
 * 「任务该怎么做」不在这里说，那是任务卡（quest.tsx）里的一行。
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { getLocal, setLocal } from '../../net/saves';
import { cx } from '../kit';
import { Ico, Keyed } from '../icons';
import { beat, chatOpen, discoveries, route, touch } from '../local';
import { staging } from './debut';
import { openIt, use } from './guide';

export interface Tip { id: string; icon: string; /** 要命的事，用红签 */ warn?: boolean; when: (a: App) => boolean; text: (a: App) => string; /** 隔多少秒可以再说；缺省只说一次 */ again?: number }
const vit = (a: App) => a.store.vit.value, tk = (a: App) => a.settings.touch.value;
const weak = (a: App) => { const s = a.store; if (!s.bag.value.some(i => i?.id.startsWith('talisman'))) return false; for (const e of s.ents.values()) if (e.v.k === 'beast' && e.v.owner === undefined && e.v.faction !== 'player' && !e.v.boss && e.hpr > 0 && e.hpr < .35 && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 14) return true; return false; };
/** 越靠前越要紧 */
export const TIPS: Tip[] = [
  { id: 'collapse', icon: 'exit', warn: true, again: 300, when: a => { const r = a.store.realm.value; return !!r && r.left > 0 && r.left < 60; }, text: () => '秘境不到一分钟就要塌了：快去撤离点，没带出去的都会丢。' },
  { id: 'starve', icon: 'food', warn: true, again: 240, when: a => (vit(a)?.hunger ?? 99) < 6, text: a => `饿坏了，会一直掉血：${openIt(a, 'bag')}吃点东西。` },
  { id: 'hungry', icon: 'food', when: a => (vit(a)?.hunger ?? 99) < 25, text: a => `肚子快空了：${openIt(a, 'bag')}，选中食物吃下去。` },
  { id: 'hot', icon: 'temp', warn: true, when: a => (vit(a)?.temp ?? 20) > 33, text: () => '太热了，会一直掉血：喝冰饮、躲到水边，或换上水系、冰系灵兽。' },
  { id: 'cold', icon: 'temp', warn: true, when: a => (vit(a)?.temp ?? 20) < 9, text: () => '太冷了，会一直掉血：靠近火堆、喝碗热汤，或换上焰系灵兽。' },
  { id: 'weak', icon: 'flag', when: weak, text: a => `它快没力气了，可以收服：${tk(a) ? '点攻击键旁带百分数的圆键' : '轻点 T '}，契符会自己飞过去。` },
  { id: 'combo', icon: 'party', when: a => !!a.store.loadout.value?.compiled.combo, text: a => `学会了合体技「${a.store.loadout.value?.compiled.combo?.name ?? ''}」：${tk(a) ? '点画着闪电的圆键' : '按 Z '}放出来。` },
  { id: 'ult', icon: 'flag', when: a => (vit(a)?.ult ?? 0) >= 100 && !!a.store.loadout.value?.compiled.ult, text: a => `真气满了：${tk(a) ? '点右下发光的圆键' : '按 V '}变身成阵眼灵兽。` },
  { id: 'tired', icon: 'dash', when: a => { const v = vit(a); return !!v && v.maxSt > 0 && v.st / v.maxSt < .06; }, text: a => `体力用光了，跑不动也翻不了：${tk(a) ? '摇杆别推到底' : '松开 Shift '}，歇两秒就回来。` },
  { id: 'full', icon: 'bag', again: 300, when: a => { const b = a.store.realm.value?.bag ?? a.store.bag.value; return b.length > 0 && b.every(Boolean); }, text: a => `行囊满了，再捡会掉在地上：${openIt(a, 'bag')}，丢掉用不着的，或存进箱子。` },
  { id: 'realm', icon: 'gate', when: a => !!a.store.realm.value, text: () => '秘境里捡到的，活着撤出去才算你的。留意上方的时间，撤离点在小地图上。' },
  { id: 'night', icon: 'eye', when: a => !a.store.realm.value && a.store.time.value > .78 && a.store.day.value === 1, text: a => `天黑了，野外会冒出夜里才有的灵兽，别走太远。有床的话，对着床${use(a, '就寝')}能睡到天亮。` },
  { id: 'moves', icon: 'jump', when: a => { const p = a.store.profile.value; return !!p && p.tutorial === 1 && p.lv <= 2; }, text: a => tk(a) ? '右下向上箭头是跳，双箭头是翻滚，有东西扑来就翻滚躲开。' : '空格跳跃，轻点 Shift 翻滚：有东西扑过来，翻滚就能躲开。' },
];
/** 亮多久；事情过去也至少亮够 MIN，免得一闪看不清；两条之间隔一会儿 */
const SHOW = 8000, MIN = 2500, GAP = 4000;
const said = new Set(getLocal<{ l: string[] }>('hints', { l: [] }).l), told = new Map<string, number>();
/** 该说哪一条：说过的一次性提示、还没到时候的重复提示都跳过 */
export const pickTip = (a: App, now: number, once: ReadonlySet<string> = said, last: ReadonlyMap<string, number> = told) => TIPS.find(t => (t.again ? now - (last.get(t.id) ?? -1e9) > t.again * 1000 : !once.has(t.id)) && t.when(a));
export function Tips({ app }: { app: App }) {
  const [cur, set] = useState<{ t: Tip; text: string } | null>(null), at = useRef(-1e9), b = beat.value, d = discoveries.value[0], now = performance.now();
  // 界面、大横幅、化形特写当前都让位；不在世界里也不说
  const busy = !app.store.info || !!route.value || staging.value || chatOpen.value || !!d && (touch.value || d.kind !== 'species') || app.store.vit.value?.downed !== undefined;
  useEffect(() => {
    if (cur) { const on = now - at.current; if (busy || on > SHOW || on > MIN && !cur.t.when(app)) { at.current = now; set(null); } return; }
    if (busy || b % 4 || now - at.current < GAP) return; const t = pickTip(app, now); if (!t) return;
    at.current = now; told.set(t.id, now); if (!t.again) { said.add(t.id); setLocal('hints', { l: [...said] }); } set({ t, text: t.text(app) }); app.audio.ui('open');
  }, [b, cur, busy]);
  return cur && !busy ? <button class={cx('tip on', cur.t.warn && 'warn')} onClick={() => { at.current = performance.now(); set(null); }} aria-label="知道了"><i><Ico id={cur.t.icon} size={18} /></i><span><Keyed text={cur.text} /></span></button> : null;
}
