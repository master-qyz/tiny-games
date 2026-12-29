/** 通知类：toast、拾取、新发现横幅、聊天、自动保存、帧率 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../app';
import { ACTIVE_SLOTS, LOADOUT_SLOTS, type Element, type LoadoutSlot } from '../../../shared/types';
import { getItem, getReaction, getResonance, getSpecies, getWorld } from '../../../shared/data';
import { ELEMENT_INFO, RARITY_INFO } from '../../../shared/data/elements';
import { BeastPic, cx, ItemIcon, rColor } from '../kit';
import { Ico, Key } from '../icons';
import { staging } from './debut';
import { Tips } from './tips';
import { ChatSignals } from './signal';
import { beat, chatOpen, compact, discoveries, loots, phone, portrait, route, toasts, touch, type Discover } from '../local';

/** 正在交战（近处有盯着人的、被打伤的野兽或夺宝者）：横幅改用窄条，别把界主和预警圈挡住 */
const slim = signal(false), fighting = (app: App) => { const s = app.store; for (const e of s.ents.values()) if ((e.v.k === 'raider' || e.v.k === 'beast' && (e.v.mood === 'angry' || e.v.mood === 'alert' || e.hpr < 1)) && e.v.owner === undefined && e.hpr > 0 && !(e.v.boss && e.v.mood === 'sleep') && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 24) return true; return false; };
/** 灵阵里靠下、结算页里靠顶：这两处位置固定，不随屏幕大小与横幅挪动，免得盖住内容 */
export function Toasts({ app }: { app?: App }) { const d = discoveries.value[0], id = route.value?.id, spot = id === 'array' ? 'a' : id === 'realmEnd' ? 'r' : ''; return <div class={cx('toasts', spot || cx(compact.value && 'c', portrait.value && 't', d && (d.kind === 'species' ? 's' : 'b'), slim.value && 'f'))} role="status">{app && !app.trial && <Tips app={app} />}{toasts.value.map(t => <div key={t.id} class={cx('toast', t.kind)}><span>{t.text}{t.n > 1 && <b> ×{t.n}</b>}</span></div>)}</div>; }
export function Loots() { return <div class="loots">{loots.value.map(l => { const d = getItem(l.id); return <div key={l.key} class="loot outline" title={d?.name ?? l.id} aria-label={d?.name ?? l.id}><ItemIcon id={l.id} size={touch.value ? 22 : 35} /><b class="num" key={l.n}>+{l.n}</b></div>; })}</div>; }

// ───── 新发现 ─────
const HEAD: Record<Discover['kind'], string> = { reaction: '初见反应', resonance: '灵息共鸣', combo: '领悟合体技', species: '图鉴新录', world: '新的世界' };
const Orb = ({ e }: { e: Element }) => <i class="orb" style={{ '--c': ELEMENT_INFO[e].color, '--d': ELEMENT_INFO[e].dark }}>{ELEMENT_INFO[e].name}</i>;
/** 阵上与这组共鸣相合的灵兽 */
const kin = (app: App, id: string, slots: readonly LoadoutSlot[]) => { const s = app.store, need = getResonance(id)?.need, lo = s.presets.value[s.profile.value?.preset ?? 0]; return !need || !lo ? [] : slots.flatMap(k => { const b = s.beasts.value.find(b => b.uid === lo[k]), d = b && getSpecies(b.sp); return d && (need.species ? need.species.includes(d.id) : need.element ? d.element === need.element || d.element2 === need.element : d.family === need.family) ? [{ k, d }] : []; }); };
function Banner({ app, d, fight }: { app: App; d: Discover; fight?: boolean }) {
  const [who] = useState(() => d.kind === 'resonance' ? kin(app, d.id, LOADOUT_SLOTS).slice(0, 7) : []);
  const r = d.kind === 'reaction' ? getReaction(d.id) : undefined, s = d.kind === 'resonance' || d.kind === 'combo' ? getResonance(d.id) : undefined, el = s?.need.element, col = r?.color ?? (el ? ELEMENT_INFO[el].color : d.kind === 'world' ? '#8fd3c0' : '#e6bd63');
  if (d.kind === 'species') { const sp = getSpecies(d.id); return <div class="found small" style={{ '--c': rColor(sp?.rarity) }}><BeastPic sp={d.id} size={compact.value ? 44 : 60} /><div><em>{HEAD.species}{sp && <> · {RARITY_INFO[sp.rarity].name}品</>}</em><h3>{d.name}</h3><p>{d.desc}</p></div></div>; }
  return <div class={cx('found', fight && 'fight')} data-kind={d.kind /* 不当样式名用：combo 会撞上合体键的样式，把卡压成一小块 */} style={{ '--c': col }}><div class="ink" /><div class="in">
    <em>{HEAD[d.kind]}</em><h2>{[...d.name].map((c, i) => <span key={i} style={{ animationDelay: 0.12 + i * 0.07 + 's' }}>{c}</span>)}</h2>
    {r && <div class="pair"><Orb e={r.pair[0]} /><Orb e={r.pair[1]} /></div>}{s?.need.species && <div class="pair">{s.need.species.map(x => <BeastPic key={x} sp={x} size={46} />)}</div>}{!s?.need.species && who.length > 1 ? <div class="pair">{who.map(x => <BeastPic key={x.k} sp={x.d.id} size={46} />)}</div> : el && <div class="pair">{Array.from({ length: Math.min(7, s!.need.count ?? 2) }, (_, i) => <Orb key={i} e={el} />)}</div>}
    <p>{d.kind === 'world' ? getWorld(d.id)?.title ?? d.desc : d.desc}</p>
  </div></div>;
}
/** 共鸣初成：参与其中、正化在身上的几式依次亮一遍，看得出是谁和谁应和 */
const chime = (app: App, id: string) => kin(app, id, ACTIVE_SLOTS).forEach(({ k, d }, i) => setTimeout(() => { if (app.store.info) app.store.emit('fx', { f: 'morph', src: app.store.you, slot: k, sp: d.id }); }, 250 + i * 220));
/** species：true 只显示图鉴新录（宽屏放在左栏内，随指引卡依次往下排），false 只显示大横幅，缺省都显示 */
export function Discoveries({ app, species }: { app: App; species?: boolean }) {
  const q = discoveries.value, d = q[0], key = d ? d.kind + d.id : '', mine = !!d && (species === undefined || species === (d.kind === 'species'));
  // 界面盖着、化形特写时先压着，之后再亮：共鸣多半就是在灵阵里凑成的，照常计时等于没亮
  const held = !!route.value || staging.value, [free, setFree] = useState(!held), wait = held || !free; useEffect(() => { if (held) { setFree(false); return; } const t = setTimeout(() => setFree(true), 350); return () => clearTimeout(t); }, [held]);
  const fight = useMemo(() => mine && d!.kind !== 'species' && d!.kind !== 'world' && fighting(app), [key, mine]); useEffect(() => { if (!d || !mine || wait) return; slim.value = fight; app.audio.ui('discover'); if (d.kind === 'resonance' || d.kind === 'combo') chime(app, d.id); const base = d.kind === 'world' ? 4600 : d.kind === 'species' ? 3000 : 4400; const t = setTimeout(() => { discoveries.value = discoveries.value.slice(1); }, q.length > 3 ? base * 0.55 : base); return () => clearTimeout(t); }, [key, mine, wait]);
  return mine && !wait ? <Banner key={key} app={app} d={d} fight={fight} /> : null;
}

// ───── 聊天 ─────
export function Chat({ app }: { app: App }) {
  const s = app.store, open = chatOpen.value, [text, set] = useState(''), box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null); beat.value; const hist = useRef<string[]>([]), hi = useRef(-1);
  useEffect(() => { if (open) { inp.current?.focus(); box.current?.scrollTo(0, 1e6); app.ctl.setUiOpen(true); return () => { if (!route.value) app.ctl.setUiOpen(false); }; } }, [open]);
  useEffect(() => { if (open) box.current?.scrollTo(0, 1e6); }, [s.chat.value.length]);
  const now = Date.now(), l = open ? s.chat.value : s.chat.value.filter(m => now - m.at < 9000).slice(compact.value ? -2 : -5); if (!open && !l.length) return null;
  const send = () => { const t = text.trim(); if (t) { app.send({ c: 'chat', text: t.slice(0, 200) }); hist.current.push(t); } set(''); hi.current = -1; chatOpen.value = false; };
  return <div class={cx('chat', open && 'open on')}><div class="msgs scroll" ref={box}>{l.map((m, i) => <p key={m.at + ':' + i} class={cx(m.sys && 'sys')}>{!m.sys && <b>{m.from}</b>}{m.text}</p>)}</div>
    {open && <ChatSignals app={app} />}{open && <div class="row"><input ref={inp} class="input" value={text} maxLength={200} placeholder={s.solo ? '输入 /help 查看调试命令' : '说点什么…'} onInput={e => set((e.target as HTMLInputElement).value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) send(); else if (e.key === 'Escape') chatOpen.value = false; else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const h = hist.current; if (!h.length) return; e.preventDefault(); hi.current = e.key === 'ArrowUp' ? (hi.current < 0 ? h.length - 1 : Math.max(0, hi.current - 1)) : Math.min(h.length - 1, hi.current + 1); set(h[hi.current] ?? ''); } }} /><button class="btn pri sm" onClick={send}>发送</button>{touch.value && <button class="btn ghost sm" aria-label="关闭" onClick={() => { chatOpen.value = false; }}><Ico id="close" size={16} /></button>}</div>}</div>;
}
/** 就寝：合眼、天亮再睁开，把时辰的跳变藏进一次黑场；联机等同伴时只暗下一半 */
export function Slumber({ app }: { app: App }) { const s = app.store, on = !!s.vit.value?.rest && !route.value, wait = !s.solo && s.party.value.length > 1; return <div class={cx('slumber', on && 'on', wait && 'wait')}><span>{wait ? '等同伴一同歇下……' : '一夜好眠'}</span></div>; }
export function Status({ app }: { app: App }) {
  beat.value; const s = app.store, saved = s.savedAt.value, [show, set] = useState(false); useEffect(() => { if (!saved) return; set(true); const t = setTimeout(() => set(false), 1800); return () => clearTimeout(t); }, [saved]);
  return <div class="status">{show && <span class="saved"><Ico id="save" size={14} />已存档</span>}{!s.solo && (s.quiet.value ? <span class="bad">等待服务器回应 {s.quiet.value} 秒</span> : <span class={cx(s.ping.value > 160 && 'bad')}>{s.ping.value} ms</span>)}{app.settings.showFps.value && <span>{Math.round(app.fps)} 帧</span>}</div>;
}
export const ChatHint = () => touch.value ? null : <span class="mute"><Key k="Enter" sm />聊天</span>;
