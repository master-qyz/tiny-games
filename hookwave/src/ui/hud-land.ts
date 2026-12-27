// 上岸的那一刻：小卡、球星卡、断线。小鱼一张窄卡自己来自己走；值得记住的鱼是一张满版海报，名字压满屏宽，鱼盖在名字上。
import type { AudioApi } from '../audio/api';
import type { FightEvent, FightState } from '../sim/fight/api';
import type { Progress } from '../sim/progress/api';
import type { CatchCardInfo, LossInfo, UiApi } from './api';
import { TECH_INFO, type Species, type Tech } from '../core/types';
import { SPECIES_MAP } from '../data/species';
import { SOULS } from '../data/souls';
import { REGIONS } from '../data/regions';
import { stars as starOf } from '../sim/progress/economy';
import { clamp } from '../core/math';
import { P, T, t } from '../i18n';
import { cls, h, lenText, massText, num, pctText, svg, wait } from './dom';
import { btn, fishPic, gl, iconBtn, meter, rich, stars, sticker, type StickerKind } from './dom-kit';
import { Nav, OK_KEYS, BACK_KEYS, DIRS } from './dom-nav';
import { hasPanel } from './dom-panel';
import { ghost } from './ghost';
import { icon, techIcon } from './icons';
import { fishSvg } from './portrait-fish';
import { scaleArt } from './scale-art';
import { lead } from './lead';
import { live } from './string';
import './hud-land.css';

const RANK = [t('Spotted|~mastery'), t('Named|~mastery'), t('Moves learned|~mastery'), t('Sample I|~mastery'), t('Sample II|~mastery'), t('Sample III|~mastery')];
/** 鲸与鲸鲨不上钩：它们叼着浮球跟你合奏，赢了不叫抓到 */
const JAM = new Set(['beluga', 'orca', 'graywhale', 'spermwhale', 'quietwhale', 'whaleshark', 'atlas', 'crescendo']);
interface Live { nav: Nav; done(id: string): void; full(): boolean; /** 自收还剩几秒；null 不自收 */ auto: number | null; hold(): void }
/** 把一行大字撑到宽 w：一行放得下就一行，字太小就拆两行，不小于 28px */
export function fitName(e: HTMLElement, name: string, w: number, max: number, two = 0.5) {
  const set = (lines: string[]) => { e.replaceChildren(...lines.map((s) => h('span', null, s))); e.style.fontSize = '100px'; const m = Math.max(1, ...[...e.children].map((x) => (x as HTMLElement).offsetWidth)) /* 不用包围盒：大字砸下来的动画正放大着 */; return (100 * w) / m; };
  let s = set([name]); const words = name.split(/\s+/); if (s < max * two && words.length > 1) { let best = s, cut: string[] = [name]; for (let i = 1; i < words.length; i++) { const l = [words.slice(0, i).join(' '), words.slice(i).join(' ')], q = set(l); if (q > best) { best = q; cut = l; } } s = set(cut); }
  const lines = e.childElementCount; e.style.fontSize = `${Math.max(28, Math.min(max / (lines > 1 ? 1.75 : 1), s)).toFixed(1)}px`; return lines;
}
/** 贴纸：字越多字号越小，译文再长也不盖住下面的数目 */
const stamp = (k: StickerKind) => { const e = sticker(k); e.style.setProperty('--n', String(e.textContent!.length)); return h('div.sc-tag', null, e); };
/** 大小全归样式管的鱼像 */
const art = (ui: UiApi, sp: Species, o: { gold?: boolean } = {}) => { const e = fishPic(ui, sp, 800, 440, o); e.removeAttribute('style'); return e; };
export class Cards {
  readonly el = h('div.cardlayer'); private live: Live | null = null; private t = 0; minT = 0; private def = 'ok';
  constructor(private ui: UiApi, private progress: Progress, private audio: AudioApi, private onChange: () => void) {}
  get open() { return !!this.live; }

  catchCard(i: CatchCardInfo): Promise<string> {
    const f = i.fish, sp = SPECIES_MAP.get(f.sp); if (!sp) return Promise.resolve('ok'); const dex = i.events.find((e) => e.k === 'dex'), first = dex?.k === 'dex' && dex.first, rec = i.events.some((e) => e.k === 'record');
    return first || rec || f.gold || f.big || f.tier >= 5 || (i.chain?.length ?? 0) > 1 ? this.star(i, sp, first ? 'new' : f.gold ? 'golden' : f.big ? 'xxl' : rec ? 'record' : null) : this.small(i, sp);
  }
  private acts(i: CatchCardInfo) { return i.actions?.length ? i.actions : [{ id: 'ok', label: t('Keep it'), main: true }]; }
  private mastery(sp: Species, i: CatchCardInfo) { const m = this.progress.mastery(sp.id), dex = i.events.find((e) => e.k === 'dex'), up = dex?.k === 'dex' && dex.ranked; return meter(h('span', null, t('Mastery'), h('b', { class: up ? 'up' : '' }, RANK[m.rank])), m.rank >= 5 ? 1 : m.n, m.rank >= 5 ? 1 : Math.max(m.next, 1), { right: m.rank >= 5 ? t('MAX|~level') : undefined }); }
  /** 小鱼：右侧滑进来，自己走。鼠标停上去或按方向键就留住，露出几个去处 */
  private small(i: CatchCardInfo, sp: Species): Promise<string> {
    const f = i.fish, val = i.value ?? this.progress.sellValue({ ...f, q: i.quality }), bar = h('div.qc-bar'), card = h('div.qc', null, h('div.qc-art', null, art(this.ui, sp, { gold: f.gold })), h('div.qc-in', null, h('div.qc-n.tt', null, sp.name), h('div.qc-r', null, h('b.tt.n', null, lenText(f.len)), h('span.n', null, massText(f.mass)), h('span.n.qc-v', null, gl('clam'), num(val))), h('div.qc-r', null, stars(starOf(i.quality))), this.mastery(sp, i), bar)), acts = this.acts(i), def = acts.find((a) => a.main)?.id ?? acts[0]!.id;
    this.audio.play('ui.card'); return this.show(card, (done) => { for (const a of acts) bar.append(btn(a.label, () => done(a.id), { kind: a.main ? 'line' : 'quiet', id: a.id, first: a.main })); return () => true; }, 0.25, def, 1.7);
  }
  /** 球星卡：满版海域色，名字撑满屏宽、鱼盖在名字上；长度滚上去，星一颗颗砸；连钓的鱼从大鱼嘴里一条条弹出来 */
  private star(i: CatchCardInfo, sp: Species, tag: StickerKind | null): Promise<string> {
    const f = i.fish, short = this.ui.root.clientHeight < 480, calm = this.ui.settings.calm, val = i.value ?? this.progress.sellValue({ ...f, q: i.quality }), xp = i.events.reduce((a, e) => a + (e.k === 'xp' ? e.v : 0), 0), soul = i.events.find((e) => e.k === 'soul'), so = SOULS[f.sp], chain = i.chain && i.chain.length > 1 ? i.chain : null, nStar = starOf(i.quality);
    const jam = JAM.has(f.sp), over = f.tier >= 9 && !jam ? t('Headliner|~fish rank') : jam ? t('JAMMED WITH') : f.tier >= 5 ? t('Caught and let go') : t('Caught|~fish card'), name = h('h2.sc-name.tt'), len = h('b.tt.n', null, lenText(calm ? f.len : 0)), st = stars(nStar), s = live({ pin: false, amp: 0.4, gain: 1.4 }), acts = this.acts(i), main = acts.find((a) => a.main) ?? acts[0]!, bar = h('div.sc-bar');
    const big = art(this.ui, sp, { gold: f.gold }); big.classList.add('sc-fish');
    const facts = [h('div', null, h('small', null, t('Length')), len), h('div', null, h('small', null, t('Weight')), h('b.tt.n', null, massText(f.mass))), h('div', null, h('small', null, t('Quality')), st), f.tier < 9 ? h('div', null, h('small', null, f.tier >= 5 ? t('Prize money') : t('Worth|~price')), h('b.tt.n.sc-v', null, gl('clam'), num(val))) : null, xp > 0 && !short ? h('div', null, h('small', null, t('XP')), h('b.tt.n', null, `+${num(xp)}`)) : null];
    const card = h('div.sc', { class: `${f.gold ? 'gold ' : ''}${f.tier >= 9 ? 'lord ' : ''}${chain ? 'chain' : ''}` }, h('div.sc-dots'), h('div.sc-over.lb', null, over, h('span', null, REGIONS[this.progress.s.region]?.name ?? '')), name, h('div.sc-stage', null, big, tag && stamp(tag), chain && this.russian(chain.slice(0, -1).map((c) => c.inst.sp))),
      h('div.sc-low', null, h('div.sc-str', null, s.el), h('div.sc-facts', null, facts), h('div.sc-more', null, chain ? h('div.sc-chain', null, h('b.tt', null, i.chainName ?? P(chain.length, '{0} fish chain', '{0} fish chain')), h('b.hero', null, T`×${chain.length}`)) : soul?.k === 'soul' && so ? h('div.sc-soul', null, icon('pads'), h('div', null, h('b.tt', null, so.name), h('span', null, rich(lead(so.desc(soul.rank), short ? 70 : 120))))) : scaleArt(sp, f.len), this.mastery(sp, i))), bar);
    let full = false; const t0 = performance.now(), dur = f.tier >= 7 ? 1500 : 900, roll = () => { const u = full || calm ? 1 : clamp((performance.now() - t0 - 420) / dur); len.textContent = lenText(f.len * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(roll); else if (!full) { full = true; slam(); } };
    const slam = () => { s.pluck(0.5, 1.6); [...st.children].forEach((e, n) => { if (n < nStar) setTimeout(() => { e.classList.add('hit'); this.audio.play('ui.tick'); }, calm ? 0 : n * 110); }); card.classList.add('rolled'); };
    this.audio.play('ui.card.big'); if (tag) setTimeout(() => this.audio.play('ui.stamp'), 700);
    const r = this.show(card, (done) => { for (const a of [...acts].sort((a, b) => +!!a.main - +!!b.main)) bar.append(btn(a.label, () => done(a.id), { kind: a === main ? 'main' : 'line', id: a.id, first: a === main, key: a === main ? ['Space', 'A'] : undefined })); return () => { const was = full; if (!full) { full = true; len.textContent = lenText(f.len); slam(); } return was; }; }, 0.4, main.id);
    const fit = () => {
      const W = this.ui.root.clientWidth, H = this.ui.root.clientHeight; cls(card, 'sc2', fitName(name, sp.name, W * (short ? 0.86 : 0.92), H * 0.4) > 1); cls(name, 'acc', /\p{M}/u.test(sp.name.normalize('NFD'))); // 带变音符的大写字母比行高还高，往下让一点，别撞页眉
      // 右下按钮的宽窄随语言变，说明只用剩下的地方
      if (!short) card.querySelector<HTMLElement>('.sc-more')!.style.maxWidth = `${bar.offsetLeft - name.parentElement!.querySelector<HTMLElement>('.sc-facts')!.offsetLeft - 32}px`;
      // 手机上数目和按钮同在一排：译文长了就把数目折成两行、不写项目名，还不够才缩小，不许钻到按钮底下
      const row = card.querySelector<HTMLElement>('.sc-facts')!, room = bar.offsetLeft - row.offsetLeft - 14, wide = () => Math.max(...[...row.children].map((e) => (e as HTMLElement).offsetLeft + (e as HTMLElement).offsetWidth)) - row.offsetLeft; cls(row, 'two', false); if (short && wide() > room) cls(row, 'two', true); const w = wide(); row.style.scale = short && w > room ? (room / w).toFixed(3) : '';
    }; this.keep(card, fit, r); requestAnimationFrame(roll); return r;
  }
  /** 按实际宽度量字号：开卡、字体到齐、转屏改窗口时各量一次，收卡就停 */
  private keep(card: HTMLElement, fit: () => void, till: Promise<unknown>) { fit(); void document.fonts?.ready.then(fit); const o = new ResizeObserver(fit); o.observe(card); void till.then(() => o.disconnect()); }
  /** 套娃：前面几环的鱼从大鱼嘴里依次弹出来，在它头前排成一队 */
  private russian(sps: string[]) { const l = sps.slice(-4); return h('div.sc-pop', null, l.map((id, n) => { const q = SPECIES_MAP.get(id); return q && h('i', { style: { '--n': l.length - 1 - n, animationDelay: `${0.75 + (l.length - 1 - n) * 0.26}s` } }, art(this.ui, q)); })); }

  // ───── 断线 ─────
  private hurt = new Map<Tech, number>(); private last: { stam: number; need: [number, number]; tech: Tech | null } = { stam: 1, need: [1, 0], tech: null };
  /** index.ts 每帧喂进来：记住哪一招最伤人，断线卡上要教的就是它 */
  watch(s: FightState, ev: FightEvent[]) {
    this.last.stam = clamp(s.fish.stamina / Math.max(1, s.fish.staminaMax)); const m = s.move; if (m) { this.last.tech = m.tech; }
    for (const e of ev) if (e.k === 'counter' && e.grade === 'miss') this.hurt.set(e.tech, (this.hurt.get(e.tech) ?? 0) + 4); else if (e.k === 'hurt' && this.last.tech && e.src !== 'crash') this.hurt.set(this.last.tech, (this.hurt.get(this.last.tech) ?? 0) + e.v);
  }
  watchStart() { this.hurt.clear(); this.last = { stam: 1, need: [1, 0], tech: null }; }
  private worst(): Tech | null { let b: Tech | null = null, m = 0; for (const [k, v] of this.hurt) if (v > m) { m = v; b = k; } return b; }
  loss(i: LossInfo): Promise<'retry' | 'again' | 'leave'> {
    const sp = SPECIES_MAP.get(i.fish.sp), W: Record<string, [string, string]> = { snapped: [t('SNAPPED'), t('Too long in the Red. When the line turns red, {give} until it is Sweet again.')], unhooked: [t('SLIPPED'), t('The line went slack. When it swims at you, {reel} fast.')], spooked: [t('SPOOKED'), t('Wait for the float to go all the way under, then {strike}.')], left: [t('GONE|~fish left'), t('There will be another one.')], fled: i.stolen ? [t('STOLEN'), t('When a shadow opens its mouth, {strike}. That hooks the big one.')] : [t('LET GO'), t('The sea is still big.')] }, [word, tip] = W[i.outcome] ?? W.left!;
    const rival = i.events.some((e) => e.k === 'rival'), lost = i.chain.length, tech = i.worst ?? (i.outcome === 'snapped' || i.outcome === 'unhooked' ? this.worst() : null), stam = i.stam ?? this.last.stam, c = i.checkpoint, g = tech ? ghost(tech, i.need ?? this.last.need) : null, icn = tech ? techIcon(tech, { x: 1, y: 0, t: 0 }) : null;
    const a = live({ pin: false, amp: 0.5, gain: 1.5 }), b = live({ pin: false, amp: 0.5, gain: 1.5 }), big = h('h2.ls-w.hero', null, h('span', null, word)), bar = h('div.ls-bar'), mid = h('div.ls-mid'), top = h('div.ls-top', null, h('div.ls-l', null, a.el), big, h('div.ls-r', null, b.el));
    const card = h('div.ls', { class: i.outcome }, h('div.ls-back', null, iconBtn('back', t('Back to the boat'), () => this.live?.done('leave'))), top, mid, bar); mid.append(...([
      sp && h('div.ls-fish', { class: rival ? 'shot' : '' }, h('div.ls-pic', null, art(this.ui, sp)), h('div.ls-cap', null, h('b.tt', null, sp.name), h('span.n', null, lenText(i.fish.len))), rival && h('p.ls-riv', null, icon('eye'), h('span', null, t('It will remember you. It still has your hook.')))),
      h('div.ls-why', null, i.outcome === 'snapped' || i.outcome === 'unhooked' ? h('div.ls-st', null, meter(t('{stam} Stamina it had left'), stam, 1, { right: pctText(stam) })) : null, h('div.ls-tip', null, icn && h('div.ls-ic', null, icn), g && g.el, h('p', null, tech && !i.tip ? [h('b', null, t('This hurt you the most.')), ' ', ...rich(TECH_INFO[tech].tip)] : rich(i.tip ?? tip)))), lost > 1 && h('p.ls-ch', null, P(lost, 'A chain of {0} fish got away', 'A chain of {0} fish got away'), h('small', null, t('You keep half the XP')))] as (HTMLElement | false | undefined)[]).filter((e) => !!e));
    this.audio.play('ui.loss'); setTimeout(() => { a.pluck(0.96, 2); b.pluck(0.04, 2); }, 120); let T0 = 0; this.ticker = (dt) => { T0 += dt; icn?.set({ t: T0 }); g?.tick(T0); };
    const r = this.show(card, (done) => {
      if (c) bar.append(btn(t('Cast again'), () => done('again'), { id: 'again' }), btn(T`Back to Verse ${c.phase}`, () => done('retry'), { kind: 'main', first: true, id: 'retry', key: ['Space', 'A'], note: c.hp === undefined || c.hp >= 0.995 ? undefined : T`{line} Line at ${pctText(c.hp)}` }));
      else bar.append(...(tech ? [btn(t('Practice this'), () => this.ui.open((hasPanel('soundcheck') ? 'soundcheck' : 'help') as 'help', tech), { id: 'practice', icon: 'headphones' })] : []), btn(t('Cast again'), () => done('again'), { kind: 'main', first: true, id: 'again', key: ['Space', 'A'] }));
      return () => true;
    }, 0.5, c ? 'retry' : 'again') as Promise<'retry' | 'again' | 'leave'>;
    // 译文可能长一倍：大字最多占屏宽七成五，两头总得露出断弦
    const fit = () => { big.style.fontSize = ''; const w = big.offsetWidth, m = this.el.clientWidth * 0.75; if (w > m) big.style.fontSize = `${(parseFloat(getComputedStyle(big).fontSize) * m) / w}px`;
      // 中间这块夹在大字与按钮之间：放得下就居中，译文长到放不下就整块缩小，不许钻到按钮底下
      const y = top.offsetTop + top.offsetHeight + 10, room = bar.offsetTop - y - 14, k = Math.min(1, room / Math.max(1, mid.offsetHeight)); mid.style.top = `${Math.round(y + (room - mid.offsetHeight * k) / 2)}px`; mid.style.scale = k < 1 ? k.toFixed(3) : ''; }; this.keep(card, fit, r); return r;
  }
  private ticker: ((dt: number) => void) | null = null;

  /** Legends 见面卡（named-card.ts）也借这一套：模态、键盘、点穿防护。auto 秒后自己收（缺省不收） */
  show(card: HTMLElement, fill: (done: (id: string) => void) => () => boolean, minT: number, def: string, auto: number | null = null): Promise<string> {
    this.live?.done(this.def); /* 上一张还没收就来了新的：按缺省收掉，别让等它的人一直等 */
    return new Promise((res) => {
      const lay = h('div.cl-one', { class: auto === null ? '' : 'thru' }, card), done = (id: string) => { if (!this.live || this.live.nav !== nav) return; this.live = null; this.ticker = null; lay.classList.add('bye'); void wait(0.2).then(() => lay.remove()); this.audio.play('ui.tap'); this.onChange(); res(id); }, full = fill(done); this.el.append(lay);
      const nav = new Nav(lay, () => this.audio.play('ui.move')), hold = () => { if (this.live?.nav === nav && this.live.auto !== null) { this.live.auto = null; card.classList.add('stay'); } }; this.t = 0; this.minT = minT; this.live = { nav, done, full, auto, hold }; this.def = def; nav.fix(); this.onChange();
      card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold(); });
      lay.addEventListener('click', /* 不用 pointerdown：卡片先没了，抬手那一下就点到底下的按钮上 */ (e) => { if ((e.target as Element).closest('button')) return; if (auto !== null && (e.target as Element).closest('.qc') && this.live?.auto !== null) hold(); else this.tap(); });
    });
  }
  /** 空白处点一下：先把数字跳完；小卡点空白即收 */
  private tap() { const l = this.live; if (this.t < this.minT || !l) return; if (l.full() && this.el.querySelector('.qc')) l.done(this.def); }
  tick(dt: number) { this.t += dt; this.ticker?.(dt); const l = this.live; if (l && l.auto !== null && this.t > l.auto) l.done(this.def); }
  key(code: string): boolean {
    const l = this.live; if (!l) return false; if (this.t < this.minT) return true; if (OK_KEYS.has(code) && !l.full()) return true;
    if (BACK_KEYS.has(code)) { l.done(this.el.querySelector('.ls') ? 'leave' : this.def); return true; } if (l.auto !== null) { if (DIRS[code]) l.hold(); else l.done(this.def); return true; } l.nav.key(code); return true;
  }
}
