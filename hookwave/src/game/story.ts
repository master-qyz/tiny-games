// 剧情触发：把 docs/STORY.md §7~9 的清单落到主循环上。对白排队放，搏鱼时只出字幕；每个节点用旗标 seen:<id> 只放一次。
import type { RegionId, SpeciesId, Tech } from '../core/types';
import { BANNERS, say } from '../data/dialogs';
import { CHAPTERS, chapterOf, npcAt, playLines, sameHarbor } from '../data/quests/index';
import type { Line } from '../data/quests/types';
import { NPCS } from '../data/npcs';
import { REGIONS } from '../data/regions';
import { SPECIES_MAP } from '../data/species';
import type { FightEvent, FightState } from '../sim/fight/api';
import type { PEvent } from '../sim/progress/api';
import type { Game } from './game';

const LORDS = new Set<SpeciesId>(Object.values(REGIONS).map((r) => r.lord).filter((x): x is string => !!x)); LORDS.add('feedback');
const GIANTS = new Set<SpeciesId>(['mossback', 'caldera', 'lighthouse', 'longwave', 'nebula', 'whiteout', 'atlas', 'crescendo']);
export const isLord = (sp: string) => LORDS.has(sp) && !GIANTS.has(sp), isGiant = (sp: string) => GIANTS.has(sp);
type Job = { run(): Promise<void> | void; fight?: boolean };
export class Story {
  private q: Job[] = []; private busy = false; private lastLose = 0; private phase = 0;
  constructor(private g: Game) {}
  get idle() { return !this.busy && !this.q.length; }
  /** 搏鱼里要说的话还没说完：Headliner 等它说完再登场 */ get talking() { return this.busy || !!this.q[0]?.fight; }
  get flags() { return this.g.progress.s.flags as Record<string, number>; }
  flag(id: string, v = 1) { this.g.apply(this.g.progress.run({ c: 'flag', id, v })); }
  seen(id: string) { return !!this.flags['seen:' + id]; }
  /** 头一次则记下并返回真 */
  first(id: string) { if (this.seen(id)) return false; this.g.progress.run({ c: 'flag', id: 'seen:' + id, v: 1 }); return true; }
  push(run: Job['run'], fight = false) { this.q.push({ run, fight }); }
  clear() { this.q.length = 0; }
  /** 头一次有点数可点、人又在岸上：把三张大卡摆出来让他挑一派（docs/UI.md §4），不必自己去翻面板 */
  private offer() {
    const g = this.g; if (this.seen('style_pick') || g.mode !== 'harbor' || !g.canTalk() || g.progress.points().total < 1) return; this.first('style_pick'); if (g.progress.points().used > 0) return;
    this.push(async () => { g.ui.open('school', 'pick'); await g.closed(); });
  }
  pump() { if (!this.busy && !this.q.length) this.offer(); if (this.busy || !this.q.length) return; const j = this.q[0]!; if (!j.fight && !this.g.canTalk()) return; if (j.fight && this.g.ui.modal) return; this.q.shift(); this.busy = true; void Promise.resolve(j.run()).catch((e) => console.error(e)).finally(() => { this.busy = false; }); }

  // ───── 三种放法 ─────
  play(lines: Line[]) { return playLines(lines, this.flags, (b) => this.g.ui.dialog(b), (id, v) => this.flag(id, v)); }
  /** 对话框：停下来逐句点 */
  /** 远航与梦里：剧情一概不出声，也不算说过 */
  mute = false;
  talk(id: string, o: { always?: boolean; fight?: boolean; after?: () => void } = {}) { if (this.mute || (!o.always && this.seen(id))) return false; const l = say(id); if (!l.length) { o.after?.(); return false; } this.push(async () => { if (!o.always) this.first(id); await this.play(l); o.after?.(); }, o.fight); return true; }
  /** 字幕：不停战 */
  /** now：这一句等不得，把排着的都撤了；tail：最后一句轮到时若已不成立就不说（人都抛出去了，别再催他抛） */
  sub(id: string, o: { always?: boolean; sec?: number; now?: boolean; tail?: () => boolean } = {}) {
    if (this.mute || (!o.always && !this.first(id))) return false; const l = this.live(say(id)); if (!l.length) return false; if (o.now) void this.g.ui.subtitle([]);
    const last = o.tail && l.length > 1 ? l.pop()! : null, p = this.g.subtitle(l, o.sec); if (last) void p.then(() => { if (o.tail!()) this.g.subtitle([last], o.sec); }); return true;
  }
  lines(id: string) { return say(id); }
  live(l: Line[]): { who?: string; text: string }[] { const f = this.flags; return l.filter((x) => !x.if || x.if.split(' ').every((k) => (k[0] === '!' ? !f[k.slice(1)] : !!f[k]))).map((x) => ({ who: x.who, text: x.text })); }
  banner(id: string) { if (this.mute) return false; const b = BANNERS[id]; if (b) this.g.ui.banner(b.title, b.sub, b.kind); return !!b; }

  // ───── 进度事件 ─────
  /** 把任务对白排进队列；其余提示交给界面 */
  events(ev: PEvent[]) {
    for (const e of ev) {
      if (e.k === 'dialog') { const l = this.g.progress.dialog(e.id); if (l.length) this.push(() => this.play(l)); }
      if (e.k === 'home') this.g.worldFlags();
      if (e.k === 'flag') { if (/^ch\d$/.test(e.id) || e.id === 'home_north' || e.id === 'sky_open') this.g.worldFlags(); if (e.id === 'ending' && !this.seen('ending_roll')) this.push(() => this.g.finale()); }
      if (e.k === 'pond' && e.lv === 1 && !this.seen('first_pond')) this.talk('first_pond');
    }
  }
  /** 读档进来：最后一竿之后没等到片尾就关了页面，收尾的话和片尾补上 */
  resume() { if (!this.flags.ending || this.seen('ending_roll')) return; const l = this.g.progress.dialog('m9_6:outro'); if (l.length) this.push(() => this.play(l)); this.push(() => this.g.finale()); }
  chapter() { return chapterOf(this.flags); }
  enterRegion(r: RegionId) { this.banner('region_' + r) || this.g.ui.banner(REGIONS[r].name, REGIONS[r].sub, 'region'); if (!this.seen('region_enter_' + r)) this.push(() => new Promise<void>((ok) => setTimeout(ok, 3000))); this.talk('region_enter_' + r); }
  docked(harbor: string) { if (!sameHarbor(harbor, 'home')) return; const c = this.chapter(); if (c >= 2 && !this.seen('home_ch' + c)) this.talk('home_ch' + c); }
  /** 此刻在这座港口能见到的人。行踪不明的人，任务写明在哪儿等你，就在哪儿 */
  peopleAt(region: RegionId, harbor: string) { const wait = new Map(this.g.progress.quests().flatMap((q) => { const st = q.state === 'active' ? q.def.steps[q.step] : null; return st?.goal.g === 'talk' && st.at?.harbor && st.at.region ? [[st.goal.npc, { region: st.at.region, harbor: st.at.harbor }] as const] : []; })); return Object.values(NPCS).filter((n) => { const a = npcAt(n, this.flags) ?? wait.get(n.id); return !!a && sameHarbor(a.harbor, harbor) && (sameHarbor(harbor, 'home') || a.region === region); }); }

  // ───── 搏鱼里的节点 ─────
  fightStart(sp: SpeciesId) { this.phase = 0; if (isLord(sp) || isGiant(sp)) this.meet(sp); }
  /** 海主、天物露面 */
  meet(sp: SpeciesId) { const name = (id: string) => { if (this.banner(id)) this.g.angling.awe = 2.9; }; const k = isGiant(sp) ? 'giant' : 'lord'; this.g.audio.scene(sp === 'atlas' ? 'atlas' : sp === 'crescendo' ? 'crescendo' : k); if (k === 'lord') { if (this.first('first_lord_sign')) { const l = say('first_lord_sign'); if (l.length) this.g.subtitle(this.live(l)); } this.talk('lord_intro_' + sp, { fight: true, after: () => name('lord_' + sp) }) || name('lord_' + sp); } else this.talk('giant_intro_' + sp, { fight: true, after: () => name('giant_' + sp) }) || name('giant_' + sp); }
  private lesson: Tech | null = null;
  fight(e: FightEvent, s: FightState) {
    const sp = s.fish.sp.id; if (this.g.prologue) return; // 开场有自己的几句，旁人的指点留到之后头一回再遇见时说
    switch (e.k) {
      case 'stage': if (e.stage > 1 && isLord(sp)) this.sub(`lord_phase_${sp}_${e.stage}`); break;
      case 'teach': this.lesson = e.tech; break;
      case 'tell': if (this.lesson) this.lesson = null; else if (!e.fake) this.sub('tech_' + (e.tech as Tech)); break; // 教学条亮着的那一下已经写明白了，老师的话留到再遇见时说，不然中间叠成一堵字墙
      case 'counter': if (e.grade === 'perfect') this.sub('first_perfect'); break;
      case 'song': this.sub('first_song'); break;
      case 'chain': if (e.n >= 3) this.sub('first_chain3'); { const n = s.fish.sp; if (isLord(n.id)) this.meet(n.id); } break;
      case 'bite': if (e.state === 'hooked' || e.state === 'perfect') { if (s.fish.inst.gold) this.sub('first_gold'); if (s.fish.inst.scar) this.sub('first_scar'); } break;
    }
  }
  /** 天物阶段推进：读 state.giant.phase */
  phases(s: FightState) { const p = s.giant?.phase ?? 0; if (p > this.phase) { this.phase = p; if (isGiant(s.fish.sp.id)) this.sub(`giant_phase_${s.fish.sp.id}_${p}`); } }
  /** 起鱼卡片之后：海主、天物的后话与横幅 */
  landed(sp: SpeciesId) {
    const g = isGiant(sp), id = (g ? 'giant_after_' : 'lord_after_') + sp; if (!g && !isLord(sp)) return;
    const end = () => { if (g) for (let i = 0; i < 3; i++) setTimeout(() => this.g.audio.note(([0, 2, 0] as const)[i]!, 0.8), 500 + i * 620); this.banner('done_' + sp); };
    this.talk(id, { after: end }) || end(); if (sp === 'atlas' && !this.flags['sea:skysea']) this.push(async () => { await this.g.travel('skysea', 'home_s'); this.enterRegion('skysea'); });
  }
  lost(sp: SpeciesId, snapped: boolean) {
    if (isGiant(sp)) { this.sub('giant_lose_' + sp, { always: true }); return; } if (isLord(sp)) { this.sub('lord_lose_' + sp, { always: true }); return; }
    if (this.sub('first_escape') || !snapped) return; let n = 1 + Math.floor(Math.random() * 8); if (n === this.lastLose) n = (n % 8) + 1; if ((n === 3 || n === 7) && !this.flags.hj_home) n = n === 3 ? 4 : 8; this.lastLose = n; this.sub('lose_' + n, { always: true });
  }
  get chapterName() { return CHAPTERS[this.chapter() - 1]; }
  spName(id: string) { return SPECIES_MAP.get(id)?.name ?? ''; }
}
