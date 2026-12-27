/** 一键收服：从场上与背包取数，交给 snare.ts 判断，把结果发布成信号；按下时给出投向谁、用哪张 */
import { signal } from '@preact/signals';
import type { Ctx, SnareView } from '../contract';
import type { CEnt } from '../state';
import type { FxEvent } from '../../shared/protocol';
import type { ItemDef, ItemStack } from '../../shared/types';
import { MAX_BEASTS } from '../../shared/constants';
import { getItem, getSpecies } from '../../shared/data';
import { capturable, unitH, type Aimer } from './aim';
import { odds } from './arc';
import { charmsIn, Chooser, pickCharm, SNARE, type Charm, type Prey } from './snare';

/** 没有契符时按最普通的那种估成功率 */
const PLAIN = 'talisman1', bonus = (id: string) => getItem(id)?.talisman?.bonus;
export class Catcher {
  readonly view = signal<SnareView | null>(null);
  private who = new Chooser(); private keep: string | null = null; private t = 0; /** 我（与随从）打中各单位的时刻 */ private hits = new Map<number, number>();
  /** 我的契符正飞向它或正在摇动：step=0 在途，1~3 摇动次数 */ private busy = new Map<number, { until: number; step: number }>();
  constructor(private c: Ctx, private aimer: Aimer, private bag: () => (ItemStack | null)[]) {}
  reset() { this.who.reset(); this.hits.clear(); this.busy.clear(); this.t = 0; if (this.view.value) this.view.value = null; }
  event(e: FxEvent) {
    const s = this.c.store, now = s.now(); if (e.f === 'dmg') { if (e.heal || e.n <= 0 || e.src === undefined || (e.src !== s.you && s.ents.get(e.src)?.v.owner !== s.you)) return; if (this.hits.size > 80) for (const [k, t] of this.hits) if (now - t > SNARE.fresh) this.hits.delete(k); this.hits.set(e.id, now); return; }
    if (e.f !== 'capture' || e.src !== s.you) return; this.t = 0; if (e.stage === 'throw') { if (e.id) this.busy.set(e.id, { until: now + (e.n ?? 1) + 0.8, step: 0 }); } else if (e.stage === 'shake') this.busy.set(e.id, { until: now + 1.4, step: e.n ?? 1 });
    else if (e.id) this.busy.delete(e.id); else for (const [k, b] of this.busy) if (!b.step) this.busy.delete(k);   // 落空或退回
  }
  /** 刚发出投掷：不等服务端回音就先当作「在途」，连点不会再发 */
  sent(id: number) { this.busy.set(id, { until: this.c.store.now() + 1.1, step: 0 }); this.refresh(); }
  /** 每帧调用，约 0.1 秒算一次；on=false（倒地、营造、开着界面）时收起 */
  update(dt: number, on: boolean) { if (!on) { if (this.view.value) this.view.value = null; return; } if ((this.t -= dt) > 0) return; this.t = 0.1; this.refresh(); }
  /** 对某一只该用哪张；没有契符时 item=null，按最普通的估 */
  best(e: CEnt, l = this.charms()): { item: ItemDef | null; n: number; odds: number } {
    const of = (c: Charm) => odds(this.c, e, getItem(c.id)!), c = pickCharm(l, of, this.keep); return c ? { item: getItem(c.id)!, n: c.n, odds: of(c) } : { item: null, n: 0, odds: odds(this.c, e, getItem(PLAIN)!) };
  }
  charms() { return charmsIn(this.bag(), bonus); }
  full() { const s = this.c.store; return s.beasts.value.length + (s.realm.value?.caught?.length ?? 0) >= MAX_BEASTS; }
  refresh() {
    const c = this.c, s = c.store, now = s.now(), me = s.me, l = this.charms(), list: Prey[] = [], { target, lock } = this.aimer; let mine: CEnt | undefined; for (const [k, b] of this.busy) if (b.until < now) this.busy.delete(k);
    for (const e of s.ents.values()) {
      if (e.v.k !== 'beast') continue; const dist = Math.hypot(e.x - me.x, e.z - me.z); if (dist > SNARE.rangeOff + 6) continue; if (this.busy.has(e.id)) { mine ??= e; continue; }
      const boss = !!e.v.boss; if (dist > (e.id === this.who.cur ? SNARE.rangeOff : SNARE.range) || !capturable(e) || (!boss && e.hpr > SNARE.full)) continue; list.push({ id: e.id, hp: e.hpr, dist, odds: this.best(e, l).odds, boss, locked: e === lock, aimed: e === target, ago: now - (this.hits.get(e.id) ?? -1e9) });
    }
    const p = this.who.next(now, list, id => { const e = s.ents.get(id)!; return this.aimer.visible(me.x, me.y, me.z, e, unitH(c, e)); }), e = p && s.ents.get(p.id);
    if (e) { const b = this.best(e, l); this.keep = b.item?.id ?? null; this.put({ id: e.id, name: nameOf(e), state: this.full() ? 'full' : b.item ? 'ready' : 'none', odds: Math.round(b.odds * 100) / 100, item: b.item?.id ?? null, n: b.n, step: 0 }); }
    else if (mine) { const o = this.view.value, same = o?.id === mine.id ? o : null; this.put({ id: mine.id, name: nameOf(mine), state: 'busy', odds: same?.odds ?? 0, item: same?.item ?? null, n: same?.n ?? 0, step: this.busy.get(mine.id)!.step }); } else if (this.view.value) this.view.value = null;
  }
  private put(v: SnareView) { const o = this.view.value; if (!o || (Object.keys(v) as (keyof SnareView)[]).some(k => o[k] !== v[k])) this.view.value = v; }
}
const nameOf = (e: CEnt) => e.v.name ?? getSpecies(e.v.sp ?? '')?.name ?? '灵兽';
