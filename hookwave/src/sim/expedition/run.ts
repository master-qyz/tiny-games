// 一趟远航：状态机本体。全部状态都在 RunState 里（纯 JSON），随机数按「种子 + 第几次掷」现取，读档重来结果一样。
import type { MoveRef, SchoolId, SpeciesId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { Rng, hash } from '../../core/rng';
import { createEnv } from '../../world/env';
import { BASE_SOULS, CURSES, EXP_ROD_MAP, nodeBoons, kindOfNode, spName } from '../../data/boons';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';
import { registry, PLANS } from '../build';
import type { FightResult, FightSetup, Loadout } from '../fight/api';
import { giantModule } from '../giants';
import { P, T, t } from '../../i18n';
import type { BoonView, Card, ExpFight, Expedition, Foe, Gift, MapNode, Offer, RunState, StartOpt, Verdict, Ware } from './api';
import { GEAR, activesIn, compileRun, drop, honeable, kindOf, levelOf, rarityOf, rollCards, rulesOf, take, viewCard } from './deck';
import { EVENT_MAP, eventsFor, type Fx } from './events';
import { TUNE, comers, makeFoe, pickRegions, sceneOf } from './foes';
import { makeMap } from './map';
import { TIER_MAX, heatOf, tierToken } from './tiers';

/** 钱粮账。全是自动跑局调出来的 */
export const ECON = {
  coin: { fish: [18, 22, 26], elite: [34, 40, 46], lord: [60, 72, 80], giant: [0, 0, 0] } as Record<Foe['kind'], number[]>, clean: 10, link: 0.6, giftCoin: 32, giftHp: 14,
  price: [0, 34, 48, 68, 92, 118], mend: 32, mendHp: 0.25, swap: 36, wash: 28, skip: 14,
  /** 跑鱼与割线折的弦韧 */ flee: 15, /** 修整补多少 */ rest: 0.38,
};
/** 角标与日志里怎么叫对手 */
const KIND = { fish: () => t('Fishing spot'), elite: () => /* tl: 精英鱼，脾气大的大牌 */ t('Diva'), lord: () => t('Headliner'), giant: () => t('Titan') };
/** 一趟三片海，像一晚演三场 */
export const layerName = (l: number) => (l < 3 ? /* tl: 演出的第几场，不是「设置」 */ T`Set ${l + 1}` : t('The End'));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export class Run implements Expedition {
  readonly s: RunState; rev = 0; private L: { rev: number; l: Loadout } | null = null;
  constructor(s: RunState) { this.s = s; }
  private roll(tag: string) { return new Rng(hash(`${this.s.seed}/${this.s.n++}/${tag}`)); }
  private bump() { this.rev++; const s = this.s; s.hp = Math.max(0, Math.min(this.hpMax, Math.round(s.hp * 10) / 10)); s.coin = Math.max(0, Math.round(s.coin)); }
  private rule() { return rulesOf(this.s); }
  get heat() { return heatOf(this.s.tier); }
  get gear() { return GEAR[this.s.layer]!; }
  get hpMax() { return this.loadout().stats.lineHp; }
  loadout() { if (this.L?.rev !== this.rev) this.L = { rev: this.rev, l: compileRun(this.s) }; return this.L!.l; }
  node(id: string | null): MapNode | undefined { return this.s.map.find((n) => n.id === id); }
  choices(): MapNode[] { const s = this.s; if (s.phase !== 'map') return []; const at = this.node(s.at); return at ? at.next.map((id) => this.node(id)!) : s.map.filter((n) => n.row === 0); }
  view(c: Card): BoonView { return viewCard(this.s, c); }
  current(): BoonView[] { const s = this.s, o = s.offers[0]; return o ? o.cards.map((c) => viewCard(s, c, !!this.rule().blind)) : []; }

  // ───── 走 ─────
  choose(id: string) {
    const s = this.s, n = this.choices().find((x) => x.id === id); if (!n) throw new Error('expedition: no way to ' + id); s.at = id; s.path.push(id); n.done = true;
    if (n.foe) { s.foe = n.foe; s.foeGift = n.gift; s.phase = 'fight'; }
    else if (n.kind === 'shop') { this.openShop(); s.phase = 'shop'; }
    else if (n.kind === 'rest') { s.rest = {}; s.phase = 'rest'; this.log('rest', t('Pulled over for a rest')); }
    else { const e = this.roll('event').pick(eventsFor(s)); s.event = { id: e.id }; s.tally.events.push(e.id); s.phase = 'event'; this.log('event', e.name); }
    this.bump();
  }
  /** 三选一、奇遇、海市都了结之后：约好的架先打，海主过了就换一片海 */
  private next() {
    const s = this.s, n = this.node(s.at); delete s.shop; delete s.event; delete s.rest;
    if (s.offers.length) s.phase = 'pick'; else if (s.foe) s.phase = 'fight'; else if (n?.kind === 'lord' && s.layer < 2) this.cross(); else if (n?.kind === 'giant') this.finish('win'); else s.phase = 'map';
  }
  private cross() { const s = this.s; s.layer++; s.at = null; s.map = makeMap(s.layer, s.regions[s.layer]!, new Rng(hash(`${s.seed}/map/${s.layer}`)), this.heat); s.phase = 'map'; this.L = null; this.rev++; if (!this.rule().noMend) s.hp += this.hpMax * this.heat.cross; this.log('rest', T`Sailed into ${REGIONS[s.regions[s.layer]!].name}`); }

  // ───── 打 ─────
  /** 奇物添的招与体型在开打时才加上，星图上的鱼不变 */
  private dress(f: Foe): Foe {
    const r = this.rule(), out = clone(f); if (f.kind === 'fish' && r.bigFish && !out.fish.big) { out.fish.big = true; out.fish.len *= 1.35; out.fish.mass *= 2.4; }
    if (r.foeMoves) { const x = makeFoe(f.kind, new Rng(f.seed ^ 0x5bd1), { layer: this.s.layer, region: this.s.regions[this.s.layer]!, heat: { ...this.heat, fish: 0, elite: 0, lord: 0 }, moves: r.foeMoves + 2 }), has = new Set<string>([...movesOf(f.sp), ...out.moves.map((m) => m.id)]); out.moves.push(...x.moves.filter((m) => !has.has(m.id)).slice(0, r.foeMoves)); }
    return out;
  }
  fightReady() { return this.s.phase === 'fight' && !!this.s.foe; }
  /** 眼前这条，已算上奇物的影响；界面和搏鱼看到的是同一条 */
  foe(): Foe | null { return this.s.foe ? this.dress(this.s.foe) : null; }
  fightSetup(): ExpFight {
    const s = this.s; if (s.phase !== 'fight' || !s.foe) throw new Error('expedition: no fight waiting'); const f = this.dress(s.foe), region = s.regions[s.layer]!, scene = sceneOf(f, region), big = f.kind === 'lord' || f.kind === 'giant', env = createEnv(region, f.seed); env.setTime(f.time); env.setWeather(f.weather, 0);
    const loadout = compileRun(s, f.thin, TUNE.soft[f.kind][s.layer]), out = 12 + Math.min(14, f.fish.len * 1.5), mod = f.kind === 'giant' ? giantModule(f.sp) : null;
    const setup: FightSetup = {
      fish: f.fish, loadout, env: clone(env.s), region, seed: f.seed + (s.retry ?? 0) * 7919, boat: { x: scene.at.x, z: scene.at.z, yaw: 0 }, hook: { x: scene.at.x + 2, z: scene.at.z - out, depth: Math.min(6, scene.depth * 0.5) }, floor: scene.depth, moves: f.moves as MoveRef[], hints: f.fog || this.rule().hush ? 'none' : 'half',
      carry: { hp: s.hp, jin: s.jin, res: { ...s.res }, store: clone(s.store) }, ...(big ? { skipBite: true } : {}), ...(mod ? { modules: [mod] } : {}),
      ...(f.kind === 'fish' ? { predators: (chain, rng) => (chain.length > 3 ? [] : comers(chain[chain.length - 1]!.inst.sp, region, rng, f.fish.pow + 0.25 * chain.length)) } : {}),
    };
    return { setup, scene, kind: f.kind, note: [layerName(s.layer), KIND[f.kind]()].join(' · '), music: f.kind === 'lord' || f.kind === 'giant' ? f.kind : 'expedition' };
  }
  afterFight(r: FightResult) {
    const s = this.s, f = s.foe; if (s.phase !== 'fight' || !f) return; const q = s.tally, rule = this.rule(), win = r.outcome === 'landed' || r.outcome === 'released';
    q.fights++; q.sec += r.time; q.perfects += r.perfects; q.misses += r.misses; s.hp = Math.min(this.hpMax, r.end.hp); s.jin = r.end.jin; s.res = { ...r.end.res }; s.store = { ...s.store, ...clone(r.end.store) };
    if (r.outcome === 'snapped') { s.hp = 0; this.log(f.kind, t('The line snapped'), f, r.time); this.finish('snapped', f.sp); return; }
    if (!win) {
      q.lost++; s.hp -= ECON.flee; this.log(f.kind, T`${spName(f.sp)} got away`, f, r.time); if (s.hp <= 0) { s.hp = 0; this.finish('snapped', f.sp); return; }
      if ((f.kind === 'lord' || f.kind === 'giant') && (s.retry = (s.retry ?? 0) + 1) < 3) { this.bump(); return; } // 海主与影子不让绕：原地再战，三回还不成影子就散了
      delete s.foe; delete s.foeGift; delete s.retry; if (f.kind === 'giant') { this.finish('quit'); return; } this.next(); this.bump(); return;
    }
    const chain = Math.max(1, r.links.length), gift = s.foeGift, layer = s.layer; delete s.foe; delete s.foeGift; delete s.retry; if (f.kind === 'elite') q.elites++; if (f.kind === 'lord') q.lords++; q.chain = Math.max(q.chain, chain); if (f.fish.big) q.big++;
    const coin = Math.round((ECON.coin[f.kind]![layer]! * (1 + ECON.link * (chain - 1)) + (r.misses === 0 ? ECON.clean : 0) + (gift === 'qian' ? ECON.giftCoin : 0)) * rule.coin); s.coin += coin; q.coin += coin; if (gift === 'xian' && !rule.noMend) s.hp += ECON.giftHp; s.hp += rule.winHeal; this.rev++;
    this.log(f.kind, chain > 1 ? T`A chain of ${chain}, up to ${spName(r.links[chain - 1]!.inst.sp)}` : T`Landed ${spName(f.sp)}`, f, r.time);
    if (f.kind === 'giant') { this.finish('win'); return; }
    this.offer(f.kind === 'lord' ? t('The Headliner left you this') : f.kind === 'elite' ? t('The Diva was sitting on this') : t('Look what floated up'), 'win', (f.kind === 'fish' ? 0 : f.kind === 'elite' ? 0.6 : 1) + 0.35 * (chain - 1), gift, f.kind === 'lord' ? 1 : 0); this.next(); this.bump();
  }

  // ───── 三选一 ─────
  private offer(title: string, from: Offer['from'], rar: number, gift?: Gift, relics = 0) {
    const s = this.s, rule = this.rule(), hum = s.hum; s.hum = 0; const n = Math.max(2, 3 + rule.choices + (hum ? 1 : 0)), lift = rar + rule.rar + 0.4 * hum + this.heat.rar + 0.12 * s.layer;
    const cards = rollCards(s, this.roll('offer'), n, lift, gift, { relics }); s.offers.push({ cards, left: Math.min(cards.length, 1 + (from === 'win' ? rule.picks : 0)), title, from, rar: lift, ...(gift ? { gift } : {}) });
  }
  pick(i: number) { const s = this.s, o = s.offers[0], c = o?.cards[i]; if (s.phase !== 'pick' || !o || !c) return; take(s, c, this.roll('take')); s.tally.picks++; o.cards.splice(i, 1); o.left--; if (o.left <= 0 || !o.cards.length) this.close(); this.rev++; this.bump(); }
  private close() { const s = this.s; s.offers.shift(); if (!s.offers.length) this.next(); }
  skip() { const s = this.s; if (s.phase !== 'pick' || !s.offers.length) return; if (this.rule().abstain) { const v = (s.store['r:fangsheng'] ??= {}); v.vow = (v.vow ?? 0) + 1; } else s.coin += ECON.skip; this.close(); this.rev++; this.bump(); }
  reroll() { const s = this.s, o = s.offers[0]; if (s.phase !== 'pick' || !o) return t('Nothing to reroll right now.'); if (s.rerolls <= 0) return t('No rerolls left.'); s.rerolls--; o.rerolled = (o.rerolled ?? 0) + 1; o.cards = rollCards(s, this.roll('reroll'), o.cards.length, o.rar, o.gift, { relics: o.cards.every((c) => c.id[0] === 'r') ? o.cards.length : 0, skip: o.cards.map((c) => c.id) }); this.bump(); return null; }
  equip(slot: number, id: string) { const s = this.s; if (s.phase === 'over' || slot < 0 || slot > 3 || !activesIn(s.deck).includes(id)) return; const at = s.slots.indexOf(id), old = s.slots[slot]; if (at >= 0) { if (old) s.slots[at] = old; else s.slots.splice(at, 1); } if (slot < s.slots.length) s.slots[slot] = id; else s.slots.push(id); this.bump(); }

  // ───── 海市 ─────
  private openShop() {
    const s = this.s, g = this.roll('shop'), rule = this.rule(), k = this.heat.price * rule.price, cards = [...rollCards(s, g, 4, 0.35 + 0.15 * s.layer + this.heat.rar), ...rollCards(s, g, 1, 1, 'qi', { relics: 1 })], seen = new Set<string>();
    const wares: Ware[] = cards.filter((c) => !seen.has(c.id) && seen.add(c.id)).map((c) => ({ ...c, price: Math.round((ECON.price[rarityOf(c.id, c.lv)]! * k * g.range(0.88, 1.12)) / 2) * 2 })); if (rule.ticket) s.hp = Math.max(1, s.hp - rule.ticket);
    s.shop = { wares, mend: Math.round(ECON.mend * k), swap: Math.round(ECON.swap * k), wash: Math.round(ECON.wash * k), ...(rule.freeFirst ? { ticket: true } : {}) }; this.log('shop', t('Found the Afterparty'));
  }
  private pay(n: number): string | null { if (this.s.coin < n) return t('Not enough tickets.'); this.s.coin -= n; return null; }
  buy(i: number) { const s = this.s, w = s.shop?.wares[i]; if (!s.shop || !w || w.sold) return t("That's not for sale."); const no = this.pay(s.shop.ticket ? 0 : w.price); if (no) return no; delete s.shop.ticket; w.sold = true; take(s, w, this.roll('take')); this.rev++; this.bump(); return null; }
  mend() { const s = this.s; if (!s.shop) return t("You're not at the Afterparty."); if (this.rule().noMend) return t('No repairs. You brought the Potluck.'); if (s.shop.mended) return t('Already fixed once. The repair desk is closed.'); if (s.hp >= this.hpMax - 0.5) return t('Your line is fine.'); const no = this.pay(s.shop.mend); if (no) return no; s.shop.mended = true; s.hp += this.hpMax * ECON.mendHp; this.bump(); return null; }
  /** 换一张：同等稀罕的换一张。换来的摆在面前，三选一 */
  swap(id: string) {
    const s = this.s, d = s.deck.find((x) => x.id === id); if (!s.shop || !d) return t("You don't have that one."); if (kindOf(id) === 'curse') return t("Nobody wants to swap a Jinx. Wash it off."); const acts = activesIn(s.deck); if (id[0] === 'n' && acts.includes(id.slice(2)) && acts.length <= 1) return t('You need at least one active skill.'); const no = this.pay(s.shop.swap); if (no) return no; s.shop.swap = Math.round(s.shop.swap * 1.5);
    const g = this.roll('swap'), r = rarityOf(id, d.lv); drop(s, id); const c = rollCards(s, g, 8, r - 2, undefined, { skip: [id] }).sort((a, b) => Math.abs(rarityOf(a.id, a.lv) - r) - Math.abs(rarityOf(b.id, b.lv) - r))[0]; if (c) take(s, c, g); s.shop.wares = s.shop.wares.map((w) => (levelOf(s.deck, w.id) >= w.lv ? { ...w, sold: true } : w)); this.rev++; this.bump(); return null;
  }
  wash(id: string) { const s = this.s; if (!s.shop) return t("You're not at the Afterparty."); if (kindOf(id) !== 'curse' || !levelOf(s.deck, id)) return t("You don't have that Jinx."); const no = this.pay(s.shop.wash); if (no) return no; drop(s, id); this.rev++; this.bump(); return null; }

  // ───── 奇遇 ─────
  answer(i: number) {
    const s = this.s, ev = s.event, c = ev && EVENT_MAP.get(ev.id)?.choices[i]; if (!ev || !c || ev.out) return t("You can't pick that now."); if (c.need?.coin && s.coin < c.need.coin) return t('Not enough tickets.'); if (c.need?.hp && s.hp <= c.need.hp) return t('Not enough Line.'); if (c.need?.curse && !s.deck.some((d) => d.id[0] === 'c')) return t("You don't have a Jinx.");
    const g = this.roll('answer'), o = g.weighted(c.out, (x) => x.w)!; ev.out = o.text; Object.assign(ev, this.apply(o.fx, g)); this.rev++; this.bump(); return null;
  }
  /** 把一段结果落到身上，返回给人看的账目 */
  private apply(f: Fx, g: Rng): { got: string[]; bad: boolean[] } {
    const s = this.s, got: string[] = [], bad: boolean[] = [], say = (x: string, no = false) => { got.push(x); bad.push(no); }, sign = (n: number) => (n > 0 ? '+' + n : '−' + -n);
    if (f.coin) { const n = Math.max(-s.coin, f.coin); s.coin += n; if (n) say(T`Tickets ${sign(n)}`, n < 0); } if (f.hpAdd) { s.hpAdd += f.hpAdd; say(T`Max Line ${sign(f.hpAdd)}`, f.hpAdd < 0); this.rev++; }
    if (f.hp) { const max = this.hpMax, to = Math.max(1, Math.min(max, s.hp + f.hp)), d = Math.round(to - s.hp); s.hp = to; if (d) say(T`Line ${sign(d)}`, d < 0); }
    if (f.lose) { const acts = activesIn(s.deck), list = s.deck.filter((d) => d.id[0] !== 'c' && !(d.id[0] === 'n' && acts.includes(d.id.slice(2)) && acts.length <= 2)); if (list.length) { const d = g.pick(list), v = viewCard(s, d); drop(s, d.id); say(T`Lost: ${v.name}`, true); } }
    for (let k = 0; k < (f.up ?? 0); k++) { const list = honeable(s); if (!list.length) { s.coin += 25; say(T`Tickets ${sign(25)}`); continue; } const c = g.pick(list); take(s, c, g); say(T`Level up: ${viewCard(s, c).name}`); }
    if (f.wash) { const c = s.deck.find((d) => d.id[0] === 'c'); if (c) { say(T`Washed off: ${viewCard(s, c).name}`); drop(s, c.id); } } if (f.curse) { const n = this.curse(g); if (n) say(T`Jinxed: ${n}`, true); }
    if (f.hum) { s.hum += f.hum; say(t('Next Loop pick: 1 more to choose from')); } if (f.reroll) { s.rerolls += f.reroll; say(T`Rerolls ${sign(f.reroll)}`); }
    if (f.offer) { this.offer(t('Left for you'), 'event', f.offer.rar, f.offer.gift, f.offer.relics ?? 0); say(t('A Loop pick')); }
    if (f.fight) { s.foe = makeFoe(f.fight.kind, g, { layer: s.layer, region: s.regions[s.layer]!, heat: this.heat }); s.foeGift = f.fight.gift; if (f.fight.coin) { s.coin += f.fight.coin; say(T`Tickets ${sign(f.fight.coin)}`); } say(f.fight.kind === 'elite' ? t('A Diva is waiting down there') : t('Something is waiting down there')); }
    return { got, bad };
  }
  private curse(g: Rng): string | null { const list = CURSES.filter((c) => !levelOf(this.s.deck, c.id)); if (!list.length) return null; const c = g.pick(list); this.s.deck.push({ id: c.id, lv: 1 }); return c.name; }

  // ───── 修整 ─────
  rest(what: 'mend' | 'hone' | 'hum' | 'wash', id?: string) {
    const s = this.s, r = s.rest; if (!r) return t("You're not at a rest stop."); if (r.used) return t('Rested enough. Time to go.');
    if (what === 'mend') { if (this.rule().noMend) return t('No repairs. You brought the Potluck.'); if (s.hp >= this.hpMax - 0.5) return t('Your line is fine.'); s.hp += this.hpMax * ECON.rest * this.heat.mend; }
    else if (what === 'hum') s.hum += 2; else if (what === 'hone') { const c = honeable(s).find((x) => x.id === id); if (!c) return t("That one can't level up."); take(s, c, this.roll('hone')); } else { if (!id || kindOf(id) !== 'curse' || !levelOf(s.deck, id)) return t("You don't have that Jinx."); drop(s, id); }
    r.used = what; this.rev++; this.bump(); return null;
  }
  leave() { const s = this.s; if (s.phase === 'shop' || s.phase === 'rest' || (s.phase === 'event' && s.event?.out)) { this.next(); this.bump(); } }

  // ───── 收场 ─────
  end() { if (this.s.phase !== 'over') { this.finish('quit'); this.bump(); } }
  private finish(why: Verdict['why'], killer?: SpeciesId) {
    const s = this.s, q = s.tally, wins = q.fights - q.lost - (why === 'snapped' ? 1 : 0), k = tierToken(s.tier), lines: Verdict['lines'] = [], add = (name: string, n: number) => { if (n > 0) lines.push({ name, n: Math.round(n * 10) / 10 }); };
    add(P(Math.max(0, wins), '{0} fish landed', '{0} fish landed'), Math.max(0, wins) * 0.4); add(P(q.elites, '{0} Diva', '{0} Divas'), q.elites * 0.4); add(P(q.lords, '{0} Headliner', '{0} Headliners'), q.lords * 2); if (why === 'win') add(t('Made it to the end'), 7); const base = lines.reduce((a, l) => a + l.n, 0);
    s.phase = 'over'; s.offers = []; delete s.foe; delete s.shop; delete s.event; delete s.rest; s.over = { win: why === 'win', why, token: Math.floor(base * k * (s.mul ?? 1) + 0.35), layer: s.layer, steps: s.path.length, lines, ...(killer ? { killer } : {}) }; this.rev++; this.bump();
  }
  private log(kind: MapNode['kind'], text: string, f?: Foe, sec?: number) { this.s.log.push({ layer: this.s.layer, kind, text, ...(f ? { sp: f.sp } : {}), ...(sec ? { sec: Math.round(sec) } : {}), hp: Math.round(this.s.hp) }); }
  serialize(): RunState { return clone(this.s); }
  /** 开局：本派核心送到手，再学头四步；百鳞另带一条沙丁 */
  static start(o: StartOpt): Run {
    const seed = o.seed >>> 0, g = new Rng(hash(`${seed}/start`)), tier = Math.max(1, Math.min(TIER_MAX, o.tier ?? 1)), heat = heatOf(tier), rod = EXP_ROD_MAP.get(o.rod ?? '') ?? EXP_ROD_MAP.get('qingzhu')!, others = g.shuffle(SCHOOLS.filter((x) => x !== o.school && x !== o.second)), side: SchoolId[] = others.slice(0, 2); if (o.second && o.second !== o.school) side.push(o.second);
    const own = g.shuffle([...new Set(o.souls ?? [])].filter((x) => registry.souls.has(x))), base = g.shuffle(BASE_SOULS.filter((x) => registry.souls.has(x) && !own.includes(x))), fit = (x: SpeciesId) => (registry.souls.get(x)!.sig?.for === o.school ? 0 : 1);
    const souls = [...own.sort((a, b) => fit(a) - fit(b)).slice(0, 8), ...g.shuffle(own.slice(8)), ...base].slice(0, 30), regions = pickRegions(g, o.unlocked);
    const s: RunState = { v: 1, seed, n: 0, school: o.school, side, tier, rod: rod.id, layer: 0, regions, map: [], at: null, path: [], phase: 'map', hp: 0, coin: 30 + (rod.coin ?? 0), deck: [], slots: [], hpAdd: 0, jin: 30, res: {}, store: {}, souls, extra: [...(o.extra ?? [])], offers: [], rerolls: (o.rerolls ?? 0) + (rod.reroll ?? 0), hum: 0, tally: { fights: 0, elites: 0, lords: 0, sec: 0, perfects: 0, misses: 0, chain: 0, big: 0, coin: 0, picks: 0, events: [], lost: 0 }, log: [], ...(o.tokenMul && o.tokenMul !== 1 ? { mul: o.tokenMul } : {}) };
    for (const id of firstSteps(o.school)) take(s, { id: 'n:' + id, lv: 1 }, g); if (o.second) { const a = PLANS[o.second].act[0]; if (a) take(s, { id: 'n:' + a, lv: 1 }, g); } if (o.school === 'crew') s.deck.push({ id: 'm:sardine', lv: 1 });
    const r = new Run(s); if (heat.curse) r.curse(g); s.map = makeMap(0, regions[0]!, new Rng(hash(`${seed}/map/0`)), heat); r.rev++; s.hp = Math.round(r.hpMax * heat.startHp); for (let i = 0; i < (o.startBoons ?? 0) + (rod.boon ?? 0); i++) r.offer(t('One for the road'), 'start', 0.3); if (s.offers.length) s.phase = 'pick'; r.log('rest', T`Set off from ${REGIONS[regions[0]!].name}`); return r;
  }
}
/** 开局送的四手：两个主动、两个被动，照该派的样板路数取 */
export function firstSteps(s: SchoolId): string[] {
  const steps = [...new Set(PLANS[s].steps.map((x) => (Array.isArray(x) ? String(x[0]) : String(x))))].filter((x) => nodeBoons(s).includes(x)), a = steps.filter((x) => kindOfNode(x) === 'active').slice(0, 2), p = steps.filter((x) => kindOfNode(x) === 'passive').slice(0, 2); return [...a, ...p];
}
const movesOf = (sp: SpeciesId) => SPECIES_MAP.get(sp)?.moves.map((m) => m.id as string) ?? [];
