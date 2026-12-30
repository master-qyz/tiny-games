/**
 * 特殊提示：平时不出现，碰上要紧事才在顶部中间亮一条黄签，几秒后或事情过去就消失；一次只亮一条。
 * 灵阵开了新位置也走这里，排在黄签前头：一张大些的横幅，写明开了哪个位、有什么用，点一下就去上阵。交战时先攒着，几个位置并成一张。
 * 「任务该怎么做」不在这里说，那是任务卡（quest.tsx）里的一行。
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { getLocal, setLocal } from '../../net/saves';
import type { LoadoutSlot } from '../../../shared/types';
import { Burst, cx } from '../kit';
import { Ico, Keyed } from '../icons';
import { beat, chatOpen, discoveries, route, touch } from '../local';
import { GLYPH, isRune, roleOf, slotColor } from '../panels/spirit/calc';
import { calm, staging } from './debut';
import { finer, firsts, openIt, use } from './guide';
import { canBurst, ULT_STYLES } from '../../../shared/data/ult-styles';
import { getItem } from '../../../shared/data';
import { quickOn } from './handy';
import { learnt } from './swipe';
import { bossNow, foeNow } from './top';
import { due, idle, seatName, told } from './unlock';

export interface Tip { id: string; icon: string; /** 要命的事，用红签 */ warn?: boolean; when: (a: App) => boolean; text: (a: App) => string; /** 隔多少秒可以再说；缺省只说一次 */ again?: number }
const vit = (a: App) => a.store.vit.value, tk = (a: App) => a.settings.touch.value;
/** 怎么吃：随手键上有吃的就点它，没有就先弄一口 */
const eatHow = (a: App, how: string) => { const bag = a.store.realm.value?.bag ?? a.store.bag.value, any = bag.some(b => b && getItem(b.id)?.food?.hunger); return !any ? '身上没吃的了，先采些灵莓，或猎兽烤肉' : quickOn(a) ? '点右下亮起来的食物键' : `${openIt(a, 'bag')}，${how}`; };
export const slides = (a: App) => tk(a) && !!a.settings.swipe?.value;
const moves = (a: App) => slides(a) ? '按住攻击键往上滑是跳，往左滑是翻滚：有东西扑来，往左一滑就躲开。' : tk(a) ? '右下向上箭头是跳，双箭头是翻滚，有东西扑来就翻滚躲开。' : '空格跳跃，轻点 Shift 翻滚：有东西扑过来，翻滚就能躲开。';
const weak = (a: App) => { const s = a.store; if (!s.bag.value.some(i => i?.id.startsWith('talisman'))) return false; for (const e of s.ents.values()) if (e.v.k === 'beast' && e.v.owner === undefined && e.v.faction !== 'player' && !e.v.boss && e.hpr > 0 && e.hpr < .35 && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 14) return true; return false; };
/** 越靠前越要紧 */
export const TIPS: Tip[] = [
  { id: 'collapse', icon: 'exit', warn: true, again: 300, when: a => { const r = a.store.realm.value; return !!r && r.left > 0 && r.left < 60; }, text: () => '秘境不到一分钟就要塌了：快去撤离点，没带出去的都会丢。' },
  { id: 'starve', icon: 'food', warn: true, again: 240, when: a => (vit(a)?.hunger ?? 99) < 6, text: a => `饿坏了，会一直掉血：${eatHow(a, '吃点东西')}。` },
  { id: 'hungry', icon: 'food', when: a => (vit(a)?.hunger ?? 99) < 25, text: a => `肚子快空了：${eatHow(a, '选中食物吃下去')}。` },
  { id: 'hot', icon: 'temp', warn: true, when: a => (vit(a)?.temp ?? 20) > 33, text: () => '太热了，会一直掉血：喝冰饮、躲到水边，或换上水系、冰系灵兽。' },
  { id: 'cold', icon: 'temp', warn: true, when: a => (vit(a)?.temp ?? 20) < 9, text: () => '太冷了，会一直掉血：靠近火堆、喝碗热汤，或换上焰系灵兽。' },
  { id: 'burst', icon: 'morph', when: a => { const g = vit(a)?.ultOn; return !!g && canBurst(g); }, text: a => `绝技就绪，${tk(a) ? '再点变身键' : '再按 V '}放「${ULT_STYLES[vit(a)?.ultOn?.style ?? 'nine'].name}」，放完还能继续攒。` },
  { id: 'link', icon: 'sword', when: a => !!vit(a)?.follow && !vit(a)?.ultOn, text: a => slides(a) ? '放完幻技，点攻击键接招，上滑接跳、左滑接闪。' : '放完幻技，马上接攻击、跳跃或闪避，招式会变。' },
  { id: 'weak', icon: 'flag', when: weak, text: a => `它快没力气了，可以收服：${tk(a) ? '点攻击键旁带百分数的圆键' : '轻点 T '}，契符会自己飞过去。` },
  { id: 'combo', icon: 'party', when: a => !!a.store.loadout.value?.compiled.combo, text: a => `学会了合体技「${a.store.loadout.value?.compiled.combo?.name ?? ''}」：${tk(a) ? '点画着闪电的圆键' : '按 Z '}放出来。` },
  { id: 'ult', icon: 'flag', when: a => (vit(a)?.ult ?? 0) >= 100 && !!a.store.loadout.value?.compiled.ult, text: firsts.ult },
  { id: 'ride', icon: 'dash', when: a => !a.store.realm.value && !!a.store.presets.value[a.store.profile.value?.preset ?? 0]?.core && !!a.store.loadout.value?.slots.includes('core') && calm(a), text: firsts.ride },
  { id: 'wear', icon: 'bag', when: a => !a.store.realm.value && finer(a) && calm(a), text: firsts.wear },
  { id: 'tired', icon: 'dash', when: a => { const v = vit(a); return !!v && v.maxSt > 0 && v.st / v.maxSt < .06; }, text: a => `体力用光了，跑不动也翻不了：${tk(a) ? '摇杆别推到底' : '松开 Shift '}，歇两秒就回来。` },
  { id: 'full', icon: 'bag', again: 300, when: a => { const b = a.store.realm.value?.bag ?? a.store.bag.value; return b.length > 0 && b.every(Boolean); }, text: a => `行囊满了，再捡会掉在地上：${openIt(a, 'bag')}，丢掉用不着的，或存进箱子。` },
  { id: 'realm', icon: 'gate', when: a => !!a.store.realm.value, text: () => '秘境里捡到的，活着撤出去才算你的。留意上方的时间，撤离点在小地图上。' },
  { id: 'night', icon: 'eye', when: a => !a.store.realm.value && a.store.time.value > .78 && a.store.day.value === 1, text: a => `天黑了，野外会冒出夜里才有的灵兽，别走太远。有床的话，对着床${use(a, '就寝')}能睡到天亮。` },
  { id: 'moves', icon: 'jump', when: a => { const p = a.store.profile.value; return !!p && p.tutorial === 1 && p.lv <= 2 && !slides(a); }, text: moves },
  { id: 'slide', icon: 'jump', when: a => slides(a) && (a.store.profile.value?.tutorial ?? 0) >= 1 && !(learnt.value.jump && learnt.value.dodge), text: moves },   // 改了排法，老玩家没滑过的也说一次
];
/** 亮多久；事情过去也至少亮够 MIN，免得一闪看不清；两条之间隔一会儿 */
const SHOW = 8000, MIN = 2500, GAP = 4000;
const said = new Set(getLocal<{ l: string[] }>('hints', { l: [] }).l), last = new Map<string, number>();
/** 记为说过了 */
const know = (id: string) => { if (said.has(id)) return; said.add(id); setLocal('hints', { l: [...said] }); };
/** 该说哪一条：说过的一次性提示、还没到时候的重复提示都跳过 */
export const pickTip = (a: App, now: number, once: ReadonlySet<string> = said, before: ReadonlyMap<string, number> = last) => TIPS.find(t => (t.again ? now - (before.get(t.id) ?? -1e9) > t.again * 1000 : !once.has(t.id)) && t.when(a));
/** 横幅亮多久；脱战这么久才弹；开打前没亮够 HELD，回头再弹一次 */
const NOVA = 14000, QUIET = 2500, HELD = 3500;
/** 眼前有没有架要打：盯着人的、打伤的、醒着的界主 */
const fighting = (a: App) => !!foeNow(a) || !!bossNow(a) || !calm(a);
interface News { l: LoadoutSlot[]; back: boolean; free: number }
function Nova({ app, n, done }: { app: App; n: News; done: () => void }) {
  const { l, back, free } = n, one = l.length === 1, go = () => { done(); app.ui.open('array', { slot: l[0], fresh: l, pick: free > 0 }); };
  const names = l.length > 3 ? `${l.slice(0, 3).map(seatName).join('、')}等 ${l.length} 个位置` : l.map(seatName).join('、');
  const lesson = (s: LoadoutSlot) => s === 'armor' ? roleOf(s) : s === 'core' ? `放入坐骑，${touch.value ? '点骑乘键' : '按 H '}上下马，出招会自动下来。` : s === 'wing' ? roleOf(s) : s === 'relic' ? roleOf(s) : '';
  const why = !back && l.some(lesson) ? l.map(lesson).filter(Boolean).join('') : one ? roleOf(l[0]) : back ? '放上灵兽就能多出幻技、灵纹与帮手，空着可惜。' : [...new Set(l.map(roleOf))].slice(0, 2).map(t => t.replace(/[：，].*$/, '')).join('；') + '。';
  return <div class="nova note-card on" role="alert" style={{ '--c': slotColor(l[0]) }}><i class="clip"><Burst color="var(--sun2)" count={16} /></i><i class="gl">{l.slice(0, 3).map(k => <b key={k} style={{ '--c': slotColor(k), color: isRune(k) ? 'white' : undefined }}>{GLYPH[k]}</b>)}</i>
    <div><em>{back ? '灵阵里有空位' : '灵阵开了新位置'}</em><h3>{names}</h3></div><button class="page-x x on" aria-label="知道了" onClick={done}><Ico id="close" size={15} /></button>
    <p><Keyed text={why} /><span>{free ? `手头有 ${free} 只灵兽闲着。` : '再收服一只就能放上来。'}</span></p><button class="btn pri go on" onClick={go}>去上阵</button></div>;
}
export function Tips({ app }: { app: App }) {
  const waiting = useRef(new Map<Tip, string>()), v = app.store.vit.value;
  const [cur, set] = useState<{ t: Tip; text: string } | null>(null), [nova, setNova] = useState<News | null>(null), at = useRef(-1e9), fought = useRef(-1e9), born = useRef(0), b = beat.value, d = discoveries.value[0], now = performance.now();
  // 界面、大横幅、化形特写当前都让位；不在世界里也不说
  const busy = !app.store.info || !!route.value || staging.value || chatOpen.value || !!d && (touch.value || d.kind !== 'species') || app.store.vit.value?.downed !== undefined, news = due.value;
  const rode = app.ctl.hud.ride.value.on; useEffect(() => { if (rode) know('ride'); }, [rode]);   // 自己已经骑上去了，就不必再教
  useEffect(() => {
    if (!app.store.info) { waiting.current.clear(); born.current = now; if (nova) setNova(null); return; } if (b % 2 === 0 && (news.l.length || nova) && fighting(app)) fought.current = now;
    // 接招窗比两条提示的间隔短，先记下这次的打法，等当前提示结束再讲。
    for (const t of TIPS) if ((t.id === 'link' || t.id === 'ult' || t.id === 'burst') && !said.has(t.id) && !waiting.current.has(t) && t.when(app))
      waiting.current.set(t, t.text(app));
    if (nova) { const on = now - at.current, hit = now - fought.current < 300; if (busy || hit && on > 900 || on > NOVA) { if (!(hit && on < HELD)) told(nova.l); at.current = now; setNova(null); } return; }
    if (cur) { const on = now - at.current; if (busy || on > SHOW || on > MIN && !cur.t.when(app)) { at.current = now; set(null); } return; }
    if (busy || b % 4 || now - at.current < GAP) return;
    if (news.l.length && !app.store.realm.value && !app.ctl.hud.build.value && now - born.current > 3000) {
      if (now - fought.current > QUIET) { at.current = now; setNova({ l: news.l, back: news.back, free: idle(app) }); app.audio.ui('discover'); return; }
    }
    const next = pickTip(app, now), t = next?.warn ? next : waiting.current.keys().next().value ?? next;
    if (!t) return;
    const text = waiting.current.get(t) ?? t.text(app); waiting.current.delete(t);
    at.current = now; last.set(t.id, now); if (!t.again) know(t.id); set({ t, text }); app.audio.ui('open');
  }, [b, cur, busy, nova, v]);
  if (nova && !busy) return <Nova app={app} n={nova} done={() => { told(nova.l); at.current = performance.now(); setNova(null); }} />;
  return cur && !busy ? <button class={cx('tip on', cur.t.warn && 'warn')} onClick={() => { at.current = performance.now(); set(null); }} aria-label="知道了"><i><Ico id={cur.t.icon} size={18} /></i><span><Keyed text={cur.text} /></span></button> : null;
}
