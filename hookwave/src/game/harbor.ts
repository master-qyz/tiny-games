// 靠港：人物站位、清单、说话。人是主角，面板从人身上点进去；归岛另有过夜、建设、鱼塘与渡口。
import { P as count, T, t as tr } from '../i18n';
import type { RegionId } from '../core/types';
import { chapterOf, FINDS, idleOf, sameHarbor } from '../data/quests/index';
import type { NpcDef } from '../data/quests/types';
import { NPCS } from '../data/npcs';
import { REGIONS } from '../data/regions';
import { contractNeed } from '../sim/progress';
import { createNpc, type Npc } from '../render/land/parts/index';
import type { HarborView } from '../render/api';
import type { FrameInfo } from '../render/engine';
import type { HarborHudInfo } from '../ui/api';
import type { Game } from './game';

const PANEL: Record<string, string> = { fishshop: tr('Buy and sell'), gear: tr('Look at gear'), forge: tr('Tune up and rebuild'), school: tr('Learn Styles'), ship: tr('Boats and parts'), dex: tr('Open the Fish-dex'), board: tr('See the Gigs'), soul: tr('Swap Samples'), chart: tr('Open the Tour map'), pond: tr('Visit the fish') };
const MET = ['biscuit'];
interface Stand { def: NpcDef; v: Npc; x: number; y: number; z: number; yaw: number }
type Item = HarborHudInfo['items'][number];
export class Harbor {
  view: HarborView | null = null; private folk: Stand[] = []; private talking: Stand | null = null; private near = 0; private rev = -1; private items: Item[] = []; private busy = false; private T = 0;
  constructor(private g: Game) {}
  get id() { return this.view?.id ?? null; }
  get focus() { const t = this.talking; return t ? { x: t.x, y: t.y + t.v.height * 0.62 - 1.0, z: t.z, yaw: t.yaw } : null; }
  enter(h: HarborView) { this.view = h; this.rev = -1; this.place(); }
  leave() { for (const f of this.folk) { f.v.object.removeFromParent(); f.v.dispose(); } this.folk = []; this.view = null; this.talking = null; }
  /** 摆人。旗标变了（有人搬走、回来）就重摆 */
  place() {
    const g = this.g, h = this.view; if (!h) return; for (const f of this.folk) { f.v.object.removeFromParent(); f.v.dispose(); } this.folk = []; const list = g.story.peopleAt(g.st.region.id, h.id);
    list.forEach((def, i) => { const n = h.spots.length, s = h.spots[i % n]!, k = Math.floor(i / n), v = createNpc(def.face, { seed: i + 3, shadow: true }), x = s.x + k * 1.3 * Math.cos(s.yaw), z = s.z - k * 1.3 * Math.sin(s.yaw); v.object.position.set(x, s.y, z); v.object.rotation.y = s.yaw; g.st.engine.scene.add(v.object); this.folk.push({ def, v, x, y: s.y, z, yaw: s.yaw }); });
  }
  frame(f: FrameInfo, rdt: number) {
    const g = this.g; this.T += rdt; for (const p of this.folk) p.v.update(f, p === this.talking ? f.camera.position : null, p === this.talking && g.ui.modal ? 1 : 0);
    if (g.progress.rev !== this.rev) { this.rev = g.progress.rev; this.items = this.build(); } if (!g.ui.modal && !this.busy) this.talking = null;
    const e = g.env.s, s = g.progress.s; g.ui.harbor({ name: this.view!.name, sub: T`Day ${s.day}`, env: e, items: this.items });
  }
  refresh() { this.rev = -1; }
  private build(): Item[] {
    const g = this.g, P = g.progress, s = P.s, home = sameHarbor(this.id, 'home'), out: Item[] = [], taken = s.board.filter((b) => b.taken).length, quest = this.finds();
    for (const q of quest) out.push({ act: 'find:' + q.id, label: q.text, note: tr('Right here on the dock'), badge: 'quest' });
    const G = g.sailing.giantAt(this.id ?? undefined); if (G) out.push({ act: 'giant:' + G.sp, label: G.text, badge: 'quest' });
    for (const f of this.folk) { const t = P.talkable(f.def.id), badge = t.ready.length ? 'ready' : t.open.length ? 'quest' : null; out.push({ act: 'talk:' + f.def.id, label: f.def.name, note: f.def.title, npc: f.def.id, badge }); }
    out.sort((a, b) => +(b.badge === 'ready') - +(a.badge === 'ready'));
    const lv = (id: string) => s.home[id] ?? 0; out.push({ act: 'rest', label: tr('Sleep'), note: home ? tr('In your own bed') : tr('On the boat') });
    if (home) { const p = P.pending(), got = p.coin > 0 || Object.keys(p.mats).length > 0; if (s.lv >= 2) out.push({ act: 'open:home', label: tr('Build at home'), note: got ? tr('The Merch Stand has money for you') : tr('Backbeat could use some work'), badge: got ? 'ready' : null }); if (lv('aquarium')) out.push({ act: 'open:pond', label: tr('Aquarium'), note: tr('Pip is calling the roll') }); out.push({ act: 'open:look', label: tr('Tour pass'), note: tr('Retake your photo') }); }
    if (s.lv >= 2) out.push({ act: 'open:board', label: tr('Gigs'), note: taken ? count(taken, '{0} Gig taken', '{0} Gigs taken') : tr('Somebody needs a fish'), badge: s.board.some((b) => b.taken && b.prog >= contractNeed(b.want)) ? 'ready' : null });
    if (P.fx('exp') && home) out.push({ act: 'open:expedition', label: tr('Tour Pier'), note: tr('Freestyle, the endless run') });
    out.push({ act: 'open:loadout', label: tr('Loadout'), note: tr('Rod, line, bait, skills') }); out.push({ act: 'open:chart', label: tr('Tour map'), note: tr('Find spots, change seas') }); out.push({ act: 'leave', label: tr('Set sail'), note: count(s.hold.length, '{0} fish on board', '{0} fish on board') }); return out;
  }
  /** 就在这座港口要找的东西（如井里的瓶子） */
  private finds() { const g = this.g; return g.progress.quests().flatMap((q) => { const st = q.state === 'active' ? q.def.steps[q.step] : null; return st && st.goal.g === 'find' && st.at?.harbor && sameHarbor(st.at.harbor, this.id) && (sameHarbor(this.id, 'home') || st.at.region === g.st.region.id) ? [{ id: st.goal.id, text: st.text }] : []; }); }
  act(a: string): boolean {
    const g = this.g, i = a.indexOf(':'), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? '' : a.slice(i + 1); if (this.busy) return true;
    switch (k) { case 'talk': void this.talk(v); return true; case 'rest': void this.rest(); return true; case 'leave': void g.leaveHarbor(); return true; case 'giant': { const h = this.view!; void g.sailing.callGiant(v, () => { const o = g.offing(h.id, 80); g.sail.place(o.x, o.z, o.yaw + Math.PI); }); return true; } case 'open': if (v !== 'expedition' || !g.story.talk('first_expedition', { after: () => g.ui.open('expedition') })) g.ui.open(v as 'home'); return true;
      case 'find': { const d = FINDS[v]; g.audio.play('gain.item'); if (d) g.ui.toast(d.text, 'info'); g.apply(g.progress.arrive({ kind: 'find', id: v })); return true; } } return false;
  }
  async talk(id: string) {
    const g = this.g, P = g.progress, me = this.folk.find((x) => x.def.id === id); if (!me || this.busy) return; this.busy = true; this.talking = me; g.cam.to('talk:' + id, 0.7); const n = me.def, cat = !!n.face.cat;
    try {
      if (cat) g.audio.play('cat.meow', { v: 0.7 }); const F = () => P.s.flags as Record<string, number>;
      for (let round = 0, said = ''; round < 40; round++) {
        const t = P.talkable(id); if (t.ready.length) { const before = P.rev; const ev = P.run({ c: 'talk', npc: id }); await this.play(ev); if (P.rev === before) break; continue; }
        const lines = idleOf(n, chapterOf(F()), F()); let line = lines[Math.floor(Math.random() * lines.length)] ?? '……'; if (line === said && lines.length > 1) line = lines[(lines.indexOf(line) + 1) % lines.length]!; said = line; if (id === 'quill' && !round && F()['bet_ch'] !== chapterOf(F()) && F().ch2) { const l = g.story.lines('quill_bet'); P.run({ c: 'flag', id: 'bet_ch', v: chapterOf(F()) }); if (l.length) await g.story.play(l); }
        const opts: { text: string; note?: string; go: () => Promise<boolean> }[] = [];
        for (const q of t.open) { const d = g.questDef(q); if (d) opts.push({ text: d.name, note: tr('Take this quest'), go: async () => { await this.play(P.run({ c: 'accept', id: q })); return false; } }); }
        for (const p of n.panels ?? []) opts.push({ text: PANEL[p] ?? p, go: async () => { g.ui.open(p as 'gear'); await g.closed(); return false; } });
        opts.push({ text: tr('Just chat'), go: async () => false }, { text: tr('See you'), go: async () => true });
        const c = await g.ui.dialog([{ who: id, text: line, choices: opts.map((o) => o.text), notes: opts.map((o) => o.note), esc: opts.length - 1 }]); if (await (opts[c] ?? opts[opts.length - 1]!).go()) break;
      }
    } finally { this.busy = false; this.talking = null; this.refresh(); if (g.mode === 'harbor') { this.place(); g.cam.to('harbor', 0.9); } g.save('talk'); }
  }
  /** 把一批事件里的对白当场放完，其余交给界面 */
  private async play(ev: import('../sim/progress/api').PEvent[]) { const g = this.g; for (const e of ev) { if (e.k === 'dialog') { const l = g.progress.dialog(e.id); if (l.length) await g.story.play(l); } } g.story.events(ev.filter((e) => e.k !== 'dialog')); g.show(ev); }
  async rest() {
    const g = this.g, now = g.progress.s.time, opt = [{ t: tr('Until morning'), next: tr('Until tomorrow morning'), h: 6 }, { t: tr('Until noon'), next: tr('Until tomorrow at noon'), h: 11.5 }, { t: tr('Until sunset'), next: tr('Until tomorrow at sunset'), h: 17.2 }, { t: tr('Until night'), next: tr('Until tomorrow night'), h: 20.5 }]; this.busy = true;
    try { const c = await g.ui.dialog([{ text: g.env.say(), choices: [...opt.map((o) => (o.h <= now ? o.next : o.t)), tr('Stay up')], esc: opt.length }]); const o = opt[c]; if (!o) return; g.audio.play('ui.close'); await g.ui.fade(1, 0.8); g.env.skipTo(o.h); g.settle(); const ev = g.progress.run({ c: 'rest', until: o.h }); await new Promise((r) => setTimeout(r, 350)); await g.ui.fade(0, 1); g.apply(ev); g.save('rest'); } finally { this.busy = false; }
  }
  /** 头一回见面时喊一声（猫） */
  greet() { for (const id of MET) if (this.folk.some((f) => f.def.id === id) && Math.random() < 0.6) this.g.audio.play(Math.random() < 0.5 ? 'cat.short' : 'cat.purr', { v: 0.45, delay: 0.8 }); }
  static nameOf(r: RegionId, id: string) { const d = REGIONS[r].islands.find((i) => i.id === id); return d?.harbor?.name ?? d?.name ?? id; }
  npcName(id: string) { return NPCS[id]?.name ?? id; }
}
