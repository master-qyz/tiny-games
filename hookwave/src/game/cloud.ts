// 云端副本：作为 Claude 页面打开时，三册存档另抄一份到只有本人读得到的库里。浏览器清了本地数据、换了设备，都能接着玩。
// 别处打开（GitHub Pages、本地文件、未登录）取不到那座库，这里就什么也不做，存档照旧只在本机。
import { P, t as tr } from '../i18n';
import { SLOTS, raw, store } from './saves';
interface Snap { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface Doc { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
interface Db { collection(p: string): { doc(id: string): Doc; get(): Promise<{ docs: Snap[]; metadata: { fromCache: boolean } }> } }
interface Host { use(n: string): Promise<unknown> }
/** l、r：上回两边一致时，本机与云端各自的落笔时刻。对不上就说明那一边后来动过 */
interface Mark { l: number; r: number }
export type CloudState = 'off' | 'wait' | 'ok' | 'bad';
const KEY = (n: number) => `hookwave.sync${n}`, GAP = 45e3, num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const late = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('等太久')), ms))]);

export class Cloud {
  state: CloudState = 'off'; at = 0; /** 拉回来的内容动了本机存档 */ onChange: ((note: string) => void) | null = null;
  private box: ReturnType<Db['collection']> | null = null; private dirty = new Set<number>(); private busy = false; private last = 0; private timer = 0; private gone = new Set<number>(); private playing: () => number | null;
  readonly ready: Promise<void>;
  /** playing：正在玩的那一册（标题画面时为 null），它在本机的内容不许被换掉 */
  constructor(playing: () => number | null) {
    this.playing = playing; const host = (globalThis as { claude?: Partial<Host> }).claude; if (typeof host?.use !== 'function') { this.ready = Promise.resolve(); return; } this.state = 'wait'; this.ready = this.open(host as Host);
  }
  private async open(host: Host) {
    try {
      const [db, user] = (await Promise.all([host.use('db'), host.use('user')])) as [Db | null, { id(): Promise<string | null> } | null], id = db && user ? await user.id() : null; if (!db || !id) { this.state = 'off'; return; }
      this.box = db.collection('data/users/' + id); await this.pull(); this.state = 'ok'; void this.flush();
    } catch { this.state = this.box ? 'bad' : 'off'; if (this.box) this.later(60e3); }
  }
  private mark(n: number): Mark { try { const m = JSON.parse(raw.get(KEY(n)) ?? '') as Mark; return { l: num(m.l), r: num(m.r) }; } catch { return { l: 0, r: 0 }; } }
  private keep(n: number, m: Mark) { try { raw.set(KEY(n), JSON.stringify(m)); } catch { /* 记不下顶多多抄一遍 */ } }
  private local(n: number) { try { return store(n).load(); } catch { return null; } }
  private take(n: number, text: string, r: number): boolean { try { const s = store(n).importText(text); if (store(n).write(s)) return false; this.keep(n, { l: this.local(n)?.at ?? 0, r }); return true; } catch { return false; } }
  /** 两边对账。没读到确切答案之前绝不往云端写，免得空档盖掉旧档 */
  private async pull() {
    const q = await late(this.box!.get(), 12e3); if (q.metadata.fromCache && !q.docs.length) throw new Error('还没有确切答案'); let moved = 0, kept = 0;
    const far = new Map(q.docs.flatMap((d) => { const m = /^slot(\d)$/.exec(d.id), x = m && d.exists ? d.data() : null; return m && x && typeof x.text === 'string' ? [[+m[1]!, { at: num(x.at), play: num(x.play), text: x.text }] as const] : []; }));
    for (const n of SLOTS) {
      const f = far.get(n), me = this.local(n), m = this.mark(n); if (this.gone.has(n)) { if (!me) { if (f) await this.box!.doc('slot' + n).delete(); this.gone.delete(n); continue; } this.gone.delete(n); }
      if (!f) { if (me) this.dirty.add(n); continue; } if (!me) { if (this.take(n, f.text, f.at)) moved++; continue; }
      const mine = me.at !== m.l, theirs = f.at !== m.r; if (!theirs) { if (mine) this.dirty.add(n); continue; }
      if (!mine && this.playing() !== n) { if (this.take(n, f.text, f.at)) moved++; continue; }
      // 两边都写过：玩得久的留在原处，另一份挪去空册；没有空册就留在云端的旧档里
      const stay = this.playing() === n || me.save.playtime >= f.play, spare = SLOTS.find((k) => k !== n && !this.local(k) && !far.has(k)), other = stay ? f.text : store(n).exportText(me.save);
      if (spare !== undefined) { if (this.take(spare, other, 0)) this.dirty.add(spare); kept++; } else await this.box!.doc('old' + n).set({ at: stay ? f.at : me.at, play: stay ? f.play : me.save.playtime, text: other });
      if (stay) { this.keep(n, { l: 0, r: f.at }); this.dirty.add(n); } else if (this.take(n, f.text, f.at)) moved++;
    }
    this.at = Date.now(); if (moved || kept) this.onChange?.(kept ? tr('You played in two places. The other game is on an empty tape now.') : tr('Your cloud save is here.'));
  }
  /** 本机刚写过第 n 册。轻一点抄：隔一阵一次，离开页面时立刻 */
  touch(n: number, now = false) { if (this.state === 'off') return; this.dirty.add(n); if (now) void this.flush(); else this.later(Math.max(1500, this.last + GAP - Date.now())); }
  /** 撕掉的那册，云端也撕 */
  drop(n: number) { if (this.state === 'off') return; this.dirty.delete(n); this.keep(n, { l: 0, r: 0 }); this.gone.add(n); void this.flush(); }
  private later(ms: number) { if (this.timer) return; this.timer = setTimeout(() => { this.timer = 0; void this.flush(); }, ms) as unknown as number; }
  private async flush() {
    if (this.busy || !this.box || this.state === 'wait') return; this.busy = true; let n: number | undefined;
    try {
      if (this.state === 'bad') { await this.pull(); this.state = 'ok'; }
      for (const g of [...this.gone]) { await this.box.doc('slot' + g).delete(); this.gone.delete(g); }
      while ((n = [...this.dirty][0]) !== undefined) { this.dirty.delete(n); const r = this.local(n); if (!r) continue; const doc = this.box.doc('slot' + n), f = await late(doc.get(), 12e3); if (f.exists && !f.metadata.fromCache && num(f.data()?.at) !== this.mark(n).r) { this.dirty.add(n); await this.pull(); continue; } // 别的设备刚写过，先对账
        const text = store(n).exportText(r.save); await doc.set({ at: r.at, play: Math.round(r.save.playtime), lv: r.save.lv, text }); this.keep(n, { l: r.at, r: r.at }); this.at = this.last = Date.now(); }
    } catch { if (n !== undefined) this.dirty.add(n); this.state = 'bad'; this.later(60e3); } finally { this.busy = false; }
  }
  get note() { const s = this.state; if (s === 'off') return null; if (s === 'wait') return tr('Looking for your cloud copy…'); if (s === 'bad') return tr("Can't reach the cloud. Saving on this device for now."); const m = Math.floor((Date.now() - this.at) / 60e3); return m < 1 ? tr('Backed up to the cloud just now. Open this page on another device to keep playing.') : P(m, 'Backed up to the cloud {0} minute ago. Open this page on another device to keep playing.', 'Backed up to the cloud {0} minutes ago. Open this page on another device to keep playing.'); }
}
