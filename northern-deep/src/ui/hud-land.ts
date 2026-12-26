// 起鱼卡片与断线界面。卡片是手账里的一页：左边鱼像压着一把按真实比例画的尺（手、人、船），右边是登记的数目。
import type { AudioApi } from '../audio/api';
import type { Progress } from '../sim/progress/api';
import type { CatchCardInfo, LossInfo, UiApi } from './api';
import type { ShipId } from '../data/ids';
import type { Species } from '../core/types';
import { SHIPS } from '../data/ids';
import { SPECIES_MAP } from '../data/species';
import { SOULS } from '../data/souls';
import { CLANS } from '../data/clans';
import { MOOD_INFO } from '../sim/fight/api';
import { stars as starOf } from '../sim/progress/economy';
import { clamp } from '../core/math';
import { cn, h, lenText, massText, num, svg, wait } from './dom';
import { btn, fishPic, meter, stars } from './dom-kit';
import { Nav, OK_KEYS, BACK_KEYS } from './dom-nav';
import { icon } from './icons';
import { fishSvg } from './portrait-fish';
import './hud-land.css';
const RANK = ['未见', '识名', '看清招式', '得魄', '魄二阶', '魄三阶'];
/** 参照物剪影：长度米、是否竖立（竖立者长度为高） */
const REF: { id: string; name: string; len: number; up?: boolean; d: string; vb: [number, number] }[] = [
  { id: 'hand', name: '手', len: 0.18, d: 'M4 30C2 24 10 20 18 20L30 18C28 12 24 6 30 4C35 4 38 12 44 17L88 12C94 12 94 18 88 19L62 22L96 21C101 22 100 28 95 28L62 28L90 31C95 33 93 38 88 37L58 34L78 40C82 42 79 46 75 45L46 40C36 44 20 42 12 40Z', vb: [100, 48] },
  { id: 'man', name: '人', len: 1.7, up: true, d: 'M20 4L38 17L31 18C32 24 30 28 27 30L33 36L36 58L31 59L29 46L29 66L31 97L23 97L20 70L17 97L9 97L11 66L11 46L9 59L4 58L7 36L13 30C10 28 8 24 9 18L2 17Z', vb: [40, 100] },
  { id: 'boat', name: '船', len: 5, d: 'M2 22C20 27 74 27 98 16C94 30 84 38 74 38H24C14 38 6 32 2 22ZM48 24V2L50 2V24ZM52 4C64 10 68 16 68 21L52 22Z', vb: [100, 40] },
  { id: 'light', name: '灯塔', len: 26, up: true, d: 'M14 100L18 26H16V22H18V12L25 4L32 12V22H34V26H32L36 100Z', vb: [50, 100] }, { id: 'isle', name: '归岛', len: 460, d: 'M0 40C14 38 20 26 32 20C42 14 48 4 58 8C66 10 70 24 80 28C90 32 94 38 100 40Z', vb: [100, 40] },
];
/** 比例尺：鱼与两样参照物立在同一条基线上 */
function scaleArt(sp: Species, len: number, ship: string) {
  const boat = SHIPS[ship as ShipId] ?? SHIPS.sanban, refs = REF.map((r) => (r.id === 'boat' ? { ...r, name: boat.name, len: boat.len } : r)), pick = refs.filter((r) => { const k = r.len / len; return k > 0.09 && k < 14; }).sort((a, b) => Math.abs(Math.log(a.len / len)) - Math.abs(Math.log(b.len / len))).slice(0, 2).sort((a, b) => a.len - b.len);
  const wOf = (r: (typeof refs)[0]) => (r.up ? (r.len * r.vb[0]) / r.vb[1] : r.len), hOf = (r: (typeof refs)[0]) => (r.up ? r.len : (r.len * r.vb[1]) / r.vb[0]), total = len + pick.reduce((a, r) => a + wOf(r), 0), W = 560, H = 118, gap = 26, k = Math.min((W - gap * pick.length - 20) / total, 92 / Math.max(len * 0.5, ...pick.map(hOf))), base = 100, tw = (t: string) => [...t].reduce((a, q) => a + (q > '\u2e7f' ? 13 : 7.5), 0); let x = 10, s = '';
  const fw = len * k, f0 = Math.max(fw, tw(lenText(len))), fx = x + (f0 - fw) / 2; s += `<g transform="translate(${fx} ${base - fw * 0.44}) scale(${fw / 200})">${fishSvg(sp.look, { sil: true }).replace(/<svg[^>]*>|<\/svg>/g, '')}</g><text x="${x + f0 / 2}" y="${base + 15}">${lenText(len)}</text>`; x += f0 + gap;
  for (const r of pick) { const w = wOf(r) * k, ht = hOf(r) * k, c = Math.max(w, tw(r.name)); s += `<g transform="translate(${x + (c - w) / 2} ${base - ht}) scale(${w / r.vb[0]})"><path d="${r.d}"/></g><text x="${x + c / 2}" y="${base + 15}">${r.name}</text>`; x += c + gap; }
  const step = [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 50, 100, 500, 1000, 5000].find((q) => q * k >= 9) ?? 1000; let tick = ''; for (let i = 0; i * step * k <= W; i++) tick += `M${10 + i * step * k} ${base}v${i % 5 ? 3 : 6}`;
  return svg(`<svg viewBox="0 0 ${W} ${H}" class="scale-art" preserveAspectRatio="xMinYMax meet"><path class="ax" d="M0 ${base}H${W}${tick}"/>${s}</svg>`);
}
interface Live { nav: Nav; done(id: string): void; full(): boolean }
export class Cards {
  readonly el = h('div.cardlayer'); private live: Live | null = null; private t = 0; minT = 0; constructor(private ui: UiApi, private progress: Progress, private audio: AudioApi, private onChange: () => void) {}
  get open() { return !!this.live; }
  catchCard(i: CatchCardInfo): Promise<string> {
    const f = i.fish, sp = SPECIES_MAP.get(f.sp); if (!sp) return Promise.resolve('ok'); const P = this.progress, ms = P.mastery(f.sp), dex = i.events.find((e) => e.k === 'dex'), first = dex?.k === 'dex' && dex.first, ranked = dex?.k === 'dex' && dex.ranked, rec = i.events.some((e) => e.k === 'record'), soul = i.events.find((e) => e.k === 'soul'), xp = i.events.reduce((a, e) => a + (e.k === 'xp' ? e.v : 0), 0), val = i.value ?? P.sellValue({ ...f, q: i.quality }), so = SOULS[f.sp], quick = f.tier <= 3; let full = quick;
    const seals = [first && ['初见', ''], rec && ['新纪录', ''], f.gold && ['金鳞', 'g'], f.big && ['巨物', '']].filter(Boolean) as [string, string][], lenEl = h('b.n', null, quick ? lenText(f.len) : lenText(0));
    const pic = fishPic(this.ui, sp, 560, 280, { gold: f.gold }); pic.style.cssText = ''; const card = h('div.catch', { class: (quick ? 'quick ' : '') + (f.gold ? 'gold ' : '') + (f.tier >= 7 ? 'huge' : '') },
      h('div.ct-art', null, h('div.ct-pic', null, pic), h('div.ct-seals', null, seals.map(([t, c], n) => h('span.ct-seal.brush', { class: c, style: { animationDelay: `${(quick ? 0.1 : 0.9) + n * 0.12}s` } }, t))), scaleArt(sp, f.len, i.ship ?? P.s.ship)),
      h('div.ct-data', null, h('div.ct-name.brush', null, Array.from(sp.name).map((c, n) => h('span', { style: { animationDelay: `${0.12 + n * 0.07}s` } }, c))), h('div.ct-ep', null, sp.epithet), h('div.ct-big', null, lenEl, h('span.n', null, massText(f.mass))), h('dl.kv', null, h('dt', null, '品相'), h('dd', null, stars(starOf(i.quality))), h('dt', null, '族类'), h('dd', null, CLANS[sp.clan]?.name ?? ''), f.mood && [h('dt', null, '脾气'), h('dd', null, MOOD_INFO[f.mood].ch)], h('dt', null, f.tier >= 9 ? '去处' : '估价'), h('dd', null, f.tier >= 9 ? '放归' : num(val)), xp > 0 && [h('dt', null, '经验'), h('dd', null, `+${num(xp)}`)]),
        meter(`精通　${RANK[ms.rank]}`, ms.n, Math.max(ms.next, 1), { right: ms.rank >= 5 ? '已尽知' : `${ms.n} / ${ms.next}`, col: ranked ? 'var(--cin)' : 'var(--sea)' }), i.chain && i.chain.length > 1 && h('div.ct-chain', null, h('span', null, i.chainName ?? `${cn(i.chain.length)}环连钓`), i.chain.map((c) => { const q = SPECIES_MAP.get(c.inst.sp); return q ? svg(fishSvg(q.look)) : null; })), soul?.k === 'soul' && so && h('div.ct-soul', null, h('b.brush', null, /*brush*/ '魄'), h('div', null, h('span', null, `${so.name}${soul.rank > 1 ? ` ${cn(soul.rank)}阶` : ''}`), h('small', null, so.desc(soul.rank))))));
    const acts = i.actions?.length ? i.actions : [{ id: 'ok', label: '收下', main: true }], bar = h('div.ct-bar'); card.append(bar);
    if (!quick) void (async () => { await wait(0.35); const T = performance.now(), d = f.tier >= 7 ? 1500 : 800; const run = () => { const u = full ? 1 : clamp((performance.now() - T) / d); lenEl.textContent = lenText(f.len * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(run); else full = true; }; run(); })();
    this.audio.play(quick ? 'ui.card' : 'ui.card.big'); if (seals.length) setTimeout(() => this.audio.play('ui.stamp'), quick ? 100 : 900);
    return this.show(card, (done) => { for (const a of acts) bar.append(btn(a.label, () => done(a.id), { kind: a.main ?? acts.length === 1 ? 'main' : 'line', first: a.main })); return () => { const was = full; full = true; card.classList.add('full'); return was; }; }, quick ? 0.35 : 0.5, acts.find((a) => a.main)?.id ?? acts[0]!.id);
  }
  loss(i: LossInfo): Promise<'retry' | 'again' | 'leave'> {
    const sp = SPECIES_MAP.get(i.fish.sp), T: Record<string, [string, string]> = { snapped: [/*brush*/ '弦断了', '满弦太久，或连着失手。红的时候放一放。'], unhooked: [/*brush*/ '脱钩了', '弦松过头了。它冲过来时要拼命收。'], spooked: [/*brush*/ '惊走了', '等弦音沉下去的那一下再顿。'], left: [/*brush*/ '它走了', '下一条会来的。'], fled: i.stolen ? [/*brush*/ '饵被偷了', '影子扑上来张嘴的那一下顿竿，大的才上得了钩。'] : [/*brush*/ '放它走了', '海还很大。'] }, [t, tip] = T[i.outcome] ?? T.left!, rival = i.events.some((e) => e.k === 'rival'), known = i.events.find((e) => e.k === 'dex'), lost = i.chain.length;
    const card = h('div.lossc', null, svg('<svg class="ls-str" viewBox="0 0 1000 120" preserveAspectRatio="none"><path d="M0 40H430C470 40 490 44 506 60C520 76 508 92 494 84C484 76 496 66 510 72"/><path d="M1000 40H610C580 40 566 50 556 68C548 88 562 100 574 90"/></svg>'), h('div.ls-in', null, h('h2.brush', null, t), h('p', null, i.tip ?? tip), h('div.ls-rows', null, sp && h('div', null, h('span.ls-pic', null, svg(fishSvg(sp.look, { sil: true }))), h('span', null, `${sp.name}　${lenText(i.fish.len)}`, rival && h('em', null, '它记住你了，嘴边还挂着你的钩'))), lost > 0 && h('div', null, icon('crate'), h('span', null, `一串${cn(lost)}条都散了`, h('em', null, '精通照记，经验留一半'))), !lost && known?.k === 'dex' && h('div', null, icon('book'), h('span', null, '记进了图鉴')))), h('div.ls-bar'));
    const bar = card.querySelector<HTMLElement>('.ls-bar')!; this.audio.play('ui.loss');
    return this.show(card, (done) => { const c = i.checkpoint; if (c) bar.append(btn(`从第${cn(c.phase)}段再战`, () => done('retry'), { kind: 'seal', first: true, note: '前头的不用重打' + (c.hp === undefined || c.hp >= 0.995 ? '' : `，弦韧只剩${Math.round(c.hp * 100) % 10 ? cn(Math.floor(c.hp * 10)) + '成半' : cn(Math.round(c.hp * 10)) + '成'}`) })); bar.append(btn('再抛一竿', () => done('again'), { kind: c ? 'line' : 'main', first: !c }), btn('收竿', () => done('leave'), { kind: 'quiet' })); return () => true; }, 0.5, 'again') as Promise<'retry' | 'again' | 'leave'>;
  }
  /** 名鱼卡（named-card.ts）也借这一套：模态、键盘、点穿防护 */
  show(card: HTMLElement, fill: (done: (id: string) => void) => () => boolean, minT: number, def: string): Promise<string> {
    return new Promise((res) => { const lay = h('div.cl-one', null, card), done = (id: string) => { if (!this.live || this.live.nav !== nav) return; this.live = null; lay.classList.add('bye'); setTimeout(() => lay.remove(), 180); this.audio.play('ui.tap'); this.onChange(); res(id); }, full = fill(done); this.el.append(lay); const nav = new Nav(lay, () => this.audio.play('ui.move')); this.t = 0; this.minT = minT; this.live = { nav, done, full }; this.def = def; nav.fix(); this.onChange(); lay.addEventListener('click', /* 不用 pointerdown：卡片先没了，抬手那一下就点到底下的按钮上 */ (e) => { if (!(e.target as Element).closest('button')) this.tap(); }); });
  }
  private def = 'ok';
  /** 空白处点一下：先把数字跳完；小鱼的卡片再点即收 */
  private tap() { if (this.t < this.minT || !this.live) return; if (this.live.full() && this.el.querySelector('.catch.quick')) this.live.done(this.def); }
  tick(dt: number) { this.t += dt; }
  key(code: string): boolean { const l = this.live; if (!l) return false; if (this.t < this.minT) return true; if (OK_KEYS.has(code) && !l.full()) return true; if (BACK_KEYS.has(code) && this.el.querySelector('.catch')) { l.done(this.def); return true; } l.nav.key(code); return true; }
}
