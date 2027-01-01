// 信用社第一单。沿用六个存档节点和成交对勾，一次只说眼下能做的那一个动作。
// 兔子先带路，等老板学会投篮才去搬货。第一趟只认老板亲手送进车的那一捆。
import { L } from '../../../i18n.js';
import { money, damp } from '../../../core/util.js';
import { COACH as K } from '../../../data/tune/story.js';
import { Cue } from '../../../ui/coach.js';
import { Trail } from './trail.js';

const GROUP = { money:1, van:1, exit:1, walk:1, scoop:1, bag:2, run:2, unload:2, clock:3, space:3, door:3, gold:4, stack:4, return:4, sack:5, lift:5, line:5, toss:5, stars:6, dodge:6, choice:6, extra:6, more:6, leave:6, drive:6 };
const STEPS = [{learn:'bag'},{},{},{learn:'stack'},{learn:'toss'},{}];
const TOUR = ['money','van','exit'], point = (x,z,ic,y=K.height) => ({x,z,y,ic}), dist = (p,q) => Math.hypot(p.x-q.x,p.z-q.z);
const hide = (el,on) => el?.classList.toggle('coach-off',on);
export default class FirstDay {
  static order = 1100;
  constructor(S) {
    this.S = S; S.mods.provide('coach',this); this.spin = this.tall = this.gold = 0;
    S.bus.on('room:open',e=>{ if (this.vault?.id === e.id) this.opened = true; });
    S.bus.on('hoop',()=>{ this.scored = true; });
    S.bus.on('loaded',c=>{
      if (c.by !== 'me') return;
      if (c.type === 'gold') this.gold++;
      if (this.active && !this.armed && c.type === 'cash') { this.armed = true; this.go('clock',true); S.hud.armed(); S.hud.e.clock.classList.add('coach-hit'); }
    });
    S.bus.on('tool',k=>{ if (k === 'flash') { this.flashed = true; S.state.d.seen['kit.flash'] = S.run.no || 1; } });
  }
  get step() { return this.active ? GROUP[this.stage] : 0; }
  start() {
    const S = this.S, T = S.tut, v = S.grid.van;
    if (T.seen.skipCoach) return;
    this.active = T.on = true; T.i = 0; T.doneT = 0; S.hud.tut(null);
    this.cue = new Cue(S); this.trail = new Trail(S); this.warned = new Set();
    this.dockAt = point(v.x,v.rear+K.near,'tab_van'); this.dockAt.dock = true;
    this.pitch = point(v.x,v.rear+K.aim,'toss'); this.seat = point(v.door.x,v.door.z,'tab_van');
    const bar = S.level.shelves.find(q=>q.type === 'gold'); this.vault = bar && S.areas.at(bar.x,bar.z);
    this.till = S.level.shelves.find(q=>q.kind === 'till'); this.helper = S.crew.list.find(w=>!w.in); this.keys = S.hud.e.keys.children;
    S.ui.root.classList.add('teaching'); S.ui.bannerEl.hidden = true;
    this.tour = true; this.go('money'); this.tap = e=>{ if (!S.game.paused && !e.repeat && e.code !== 'Escape' && !e.target?.closest?.('button,.modal')) this.cut = true; };
    addEventListener('pointerdown',this.tap,true); addEventListener('keydown',this.tap,true);
  }
  unhook() { if (!this.tap) return; removeEventListener('pointerdown',this.tap,true); removeEventListener('keydown',this.tap,true); this.tap = null; }
  // 演出已经让出镜头。只动机位和标记，银行里的人和钟先不动。
  look(dt) {
    const S = this.S, I = S.input, C = S.cam; this.age += dt;
    if (this.age >= K.shot || this.cut || (this.age > K.ready && I.btn('action').pressed)) {
      const next = TOUR[TOUR.indexOf(this.stage)+1];
      if (this.cut || I.btn('action').pressed || !next) { this.unhook(); this.tour = false; this.go('walk'); C.home(); return; }
      this.go(next);
    }
    const g = this.goal; C.t.x = damp(C.t.x,g.x,K.pan,dt); C.t.z = damp(C.t.z,g.z,K.pan,dt); C.d = damp(C.d,C.base()*K.zoom,K.pan,dt); C._put(C.t.x,K.near,C.t.z,C.d);
    S.tut.mark(g); if (S.player.held) S.hud._labels(dt,null,S.player.held); S.light.update(dt);
  }
  clock() { return this.active && !this.armed; }
  noise(n) { if (this.clock()) n.mute = true; }
  // 动作键在可拿的时候才亮。车门始终能用，想空车走也能走。
  prompt(t) {
    if (!this.active || t.kind === 'leave' || this.step === 6 || !t.rd) return;
    const H = this.S.player.held;
    if (t.kind === 'gold' && this.step === 4) { if (H && H.bars?.length+H.pend >= K.tall) t.rd = 0; return; }
    if (t.kind === 'sack' && this.step === 5 && !H || t.sh?.type === 'cash' && this.step <= 2) return;
    t.rd = 0;
  }
  dock() { return this.active && this.step === 5 && this.S.player.held?.kind === 'sack'; }
  _door() {
    const S = this.S; let b, bd = Infinity;
    for (const r of S.areas.rooms) if ((!this.vault || r === this.vault) && r.hid && r.lid && !r.go) for (const d of r.doors) {
      if (d.kind === 'arch' || d.state === 'locked') continue;
      const w = dist(d,S.player.pos) - (d.kind === 'round' ? K.show : 0); if (w < bd) { b = d; bd = w; }
    }
    return b && point(b.x-b.nx*K.near,b.z-b.nz*K.near,'intel');
  }
  find(type) {
    const S = this.S, p = S.player.pos; let best, cost = Infinity;
    for (const a of type === 'coin' ? S.items.loose : S.level.shelves) {
      if (a.type !== type || a.gone || a.n === 0 || a.rest === false || S.areas.under(a.x,a.z) && !S.areas.under(a.x,a.z).go) continue;
      const d = dist(p,a)+(type === 'cash' && a.kind !== 'cash' ? K.trail.max : 0); if (d < cost) { best = a; cost = d; }
    }
    this.target = best;
    return best && point(best.x,best.z+(best.kind === 'cash' ? K.front : 0),type === 'coin' ? 'toss' : type === 'gold' ? 'stack' : 'bag');
  }
  targetOf(s) {
    switch (s) {
      case 'money': case 'walk': case 'extra': return this.find('cash');
      case 'van': case 'run': case 'unload': case 'return': case 'toss': return this.dockAt;
      case 'exit': case 'leave': case 'choice': case 'drive': return this.seat;
      case 'door': return this._door();
      case 'gold': return this.find('gold');
      case 'sack': return this.find('coin');
      case 'line': return this.pitch;
      case 'scoop': case 'stack': case 'lift': case 'more': {
        const c = this.S.interact.cur; return c && this.goal && dist(c,this.goal) > K.near ? point(c.x,c.z,this.goal.ic) : this.goal;
      }
    }
    return null;
  }
  go(s,good=false) {
    const S = this.S, T = S.tut, prev = this.step, next = GROUP[s];
    if (good && next > prev) { T._done(STEPS[prev-1]); T.doneT = 0; }
    else if (good) S.audio.play('stepdone');
    this.age = this.idle = this.warnT = 0; this.help = 0; this.best = Infinity; this.good = good;
    this.stage = s; T.i = next-1; this.goal = this.targetOf(s); this.trail.update(0,null);
    if (s === 'stars' && this.helper?.state === 'post') { this.helper.focus = this.helper.path = null; this.helper.state = 'idle'; this.helper.t = 0; }
    if (s === 'dodge' && !S.alarm && !this.called) { this.called = true; S.guards.call(1,'coach'); S.guards.queue.at(-1).extra = false; }
    if (s === 'dodge') this.dx = S.player.pos.x;
    if (s === 'choice') this.value = money(S.van.value,true);
    if (s === 'extra') this.again = true;
    if (s === 'more') this.had = S.player.bag.length;
    this.redraw();
  }
  redraw() {
    const S = this.S, I = S.input, e = S.hud.e, a = this.stage, n = this.step, t = I.touch, at = this.atSeat;
    this.device = I.device; this.mouse = I.aimBy === 'mouse';
    const bag = n >= 2, run = bag && a !== 'bag', load = this.armed && a !== 'clock', stars = n === 6;
    this.canToss ||= a === 'toss'; this.action ||= a === 'scoop' || bag;
    const act = this.action || at;
    S.ui.root.classList.toggle('running',run); S.ui.root.classList.toggle('no-clock',!this.armed);
    hide(I.zone,this.tour); hide(this.keys[0],this.tour); hide(this.keys[1],!run); hide(this.keys[2],!act); hide(this.keys[3],!this.canToss);
    hide(I.tb.action,!act); hide(I.tb.throw,!this.canToss);
    hide(e.clock,!this.armed); hide(e.left,!stars); hide(e.right,!this.armed); hide(e.stat,!bag); hide(e.load,!load); hide(e.sta,!run);
    let line, key, how = 'tap', ring;
    switch (a) {
      case 'money': line = L('吞金吞的钱，咱搬回街！',"Let's take that cash back for our street!"); break;
      case 'van': line = L('车尾入账，兜里不算！','Only cash in the van counts!'); break;
      case 'exit': line = L('保安打卡前，咱先下班！','Drive off before the guards clock in!'); break;
      case 'walk': key = 'move'; how = 'drag'; line = t ? L('拖摇杆跟脚印找钱','Drag the stick along the footprints') : L('用 {move} 跟脚印找钱','Follow the footprints with {move}'); break;
      case 'scoop': key = 'action'; how = 'hold'; line = L('按住 {action:bag} 扫钞票','Hold {action:bag} to scoop up cash'); break;
      case 'bag': ring = e.hold; line = L('背包条满了就装不下啦','This bar shows how full your bag is'); break;
      case 'run': key = 'run'; how = t ? 'drag' : 'hold'; line = t ? L('拖出虚线圈，跑回车尾','Drag past the ring to sprint back') : L('按住 {run} 跑回车尾','Hold {run} to sprint to the van'); break;
      case 'unload': line = L('进黄圈自动卸，装车才算钱','Unload in yellow. Only loaded cash counts'); break;
      case 'clock': ring = e.clock; line = L('钟归零，保安就到！','Guards arrive when this hits zero!'); break;
      case 'space': ring = e.load; line = L('车厢条满了就得换货','Van full? Swap for better loot'); break;
      case 'door': line = L('走到门口掀蓝图，里面更贵','Reach the door to uncover pricier loot'); break;
      case 'gold': line = L('跟脚印找金条','Follow the footprints to the gold'); break;
      case 'stack': key = 'action'; how = 'hold'; line = L('按住 {action:stack} 叠三根金条','Hold {action:stack} to stack three gold bars'); break;
      case 'return': line = L('抱稳金条送到车尾','Walk the gold back to the van'); break;
      case 'sack': line = L('这趟找个钱袋','Follow the footprints to a sack'); break;
      case 'lift': key = 'action'; line = L('点按 {action:toss} 扛一袋','Tap {action:toss} to lift one sack'); break;
      case 'line': line = L('站到车尾前的投篮点','Stand on the throwing mark behind the van'); break;
      case 'toss': key = 'throw'; line = this.mouse && !t ? L('瞄准车厢点右键','Aim at the van and right-click') : L('点按 {throw:arm} 把钱袋投进车','Tap {throw:arm} to toss it into the van'); break;
      case 'stars': ring = e.stars; line = L('星越多，追兵越凶','More stars mean tougher guards'); break;
      case 'dodge': key = 'move'; how = 'drag'; line = L('横着躲，扑到也不输！','Dodge sideways. Getting caught is safe here!'); break;
      case 'choice': ring = e.right; line = S.time > K.extra ? L(`车上${this.value}，再搬或走？`,`${this.value} aboard. Another trip or drive away?`) : L(`车上${this.value}，快走！`,`${this.value} aboard. Drive off now!`); break;
      case 'extra': line = L('跟脚印再搬一趟','Follow the footprints for one more trip'); break;
      case 'more': key = 'action'; how = 'hold'; line = L('再扫一包，按住 {action:bag}','Hold {action:bag} for one more bag'); break;
      case 'leave': line = L('跟脚印到驾驶座','Follow the footprints to the driver’s door'); break;
      case 'drive': key = 'action'; how = 'hold'; line = L('按住 {action:tab_van} 上车开溜','Hold {action:tab_van} to drive away'); break;
    }
    if (at && a !== 'drive') { key = 'action'; how = 'hold'; line = !S.run.cargo.length ? L('空车也走？按住 {action:tab_van}','Leave empty? Hold {action:tab_van}') : S.player.bag.length || S.player.held ? L('手里的带不走，按住 {action:tab_van} 离开','Held loot stays behind. Hold {action:tab_van} to leave') : L('按住 {action:tab_van} 上车开溜','Hold {action:tab_van} to drive away'); }
    if (!key && this.help && this.goal) { key = 'move'; how = 'drag'; }
    if (this.flashHint > 0) { ring = null; how = 'tap'; key = 'flash'; line = t ? L('按这里闪他','Tap here to stun him!') : L('按 {flash} 闪他','Press {flash} to stun him!'); }
    this.ring?.classList.remove('coach-ring'); this.ring = ring; ring?.classList.add('coach-ring');
    this.cue.say(this.warnT > 0 && !this.flashHint ? this.warning : line,this.good && !this.flashHint); this.cue.demo(key,how,this.help >= 2);
    this.cue.el.classList.toggle('done',this.good && !this.flashHint);
  }
  warn(text) {
    if (this.warnT > 0 || this.warned.has(text)) return;
    this.warned.add(text); this.warning = text; this.warnT = K.warn; this.redraw();
  }
  // 只看离目的地还有多少路和手上的货。撞墙、原地转圈不算有进展。
  assist(dt) {
    const S = this.S, p = S.player.pos, g = this.goal, w = this.helper, a = this.stage;
    if (!g) return;
    const d = g ? dist(g,p) : 0;
    if (d < this.best-K.line) { this.idle = 0; this.best = d; }
    this.idle += dt;
    if (this.help < 1 && (this.idle >= K.show || this.age >= K.big)) {
      this.help = 1;
      if (w && g && !w.in && (this.step < 6 || w.state === 'idle')) { const q = this.trail.path?.at(-1) || g; S.crew._go(w,q.x,q.z,'post'); w.focus = {end:Infinity}; }
      this.redraw();
    }
    if (this.help < 2 && (this.idle >= K.big || this.age >= K.big+K.read)) { this.help = 2; this.redraw(); }
    if (S.input.btn('action').pressed && !S.player.room('cash') && a !== 'drive') this.warn(L('满了，先送上车','Bag full. Load the van first'));
    if (S.player.held?.kind === 'stack' && S.input.run) this.warn(L('抱着东西跑不快','Carrying gold slows you down'));
    if (g && this.till && Math.abs(p.z-this.till.z) < K.line+K.near && Math.abs(p.x) < Math.abs(this.till.x)+K.aim && g.z > this.till.z && p.z < this.till.z && (this.idle > K.ready || S.input.btn('action').pressed)) this.warn(L('绕到柜台里面去','Go around the counter'));
  }
  tick(dt) {
    const S = this.S, I = S.input, P = S.player, H = P.held, p = P.pos, cur = S.interact.cur, a = this.stage, t = this.age += dt, ready = cur && !cur.dim;
    const at = cur?.kind === 'leave'; 
    if (this.good && t >= K.stamp) { this.good = false; this.cue.check.hidden = true; this.cue.el.classList.remove('done'); }
    if (this.atSeat !== at || I.device !== this.device || a === 'toss' && (I.aimBy === 'mouse') !== this.mouse || this.warnT > 0 && (this.warnT -= dt) <= 0) { this.atSeat = at; this.redraw(); }
    // 只借兔子的对话框一会儿，不加教学步骤。提前扔过、已经提醒过（包括重来）都不用再讲。
    if (this.flashHint > 0) {
      if (this.flashed || (this.flashHint -= dt) <= 0) { this.flashHint = 0; this.redraw(); }
    } else if (!S.tut.seen['kit.flash'] && S.haz.flashes > 0 && S.guards.list.some(g => (g.state === 'chase' || g.state === 'windup' || g.state === 'lunge') && dist(g,p) < K.flash)) {
      S.tut.seen['kit.flash'] = S.run.no || 1; this.flashHint = K.read; P.inv = Math.max(P.inv,K.safe); this.redraw();
    }
    if ((S.alarm || S.time < K.late && this.armed) && (this.step < 6 || a === 'dodge')) return this.go('leave');
    switch (a) {
      case 'walk': if (ready && cur.sh?.type === 'cash' || P.bag.length && !P.room('cash')) return this.go('scoop',true); break;
      case 'scoop':
        if (P.bag.length >= K.scoop || !P.room('cash') || P.bag.length && (!ready || !I.btn('action').down && t > K.ready)) return this.go('bag',true);
        if (!ready && t > K.ready) return this.go('walk'); break;
      case 'bag': if (t > K.read) return this.go('run'); break;
      case 'run': if (t > K.read || P.running && t > K.ready) return this.go('unload',true); break;
      case 'unload': if (!P.bag.length && !this.armed) return this.go('walk'); if (this.again && !P.bag.length) return this.go('leave',true); break;
      case 'clock': if (t > K.read) return this.go('space'); break;
      case 'space': if (t > K.read) return this.go('door'); break;
      case 'door': if (this.opened || !this.goal) return this.go('gold',true); break;
      case 'gold': if (ready && cur.kind === 'gold' || H?.kind === 'stack' && H.bars.length >= K.tall) return this.go('stack',true); if (!this.goal) return this.go('sack'); break;
      case 'stack':
        if (H?.bars?.length >= K.tall || H?.bars?.length && !ready && !H.pend && !this.target?.n) return this.go('return',true);
        if (!ready && !H?.pend) return this.go('gold'); break;
      case 'return': if (!H) return this.gold ? this.go('sack',true) : this.go('gold'); break;
      case 'sack': if (H?.kind === 'sack' || ready && cur.kind === 'sack') return this.go('lift',true); if (!this.goal || this.target.gone) this.goal = this.find('coin'); break;
      case 'lift': if (H?.kind === 'sack') return this.go('line',true); if (!ready || cur.kind !== 'sack') return this.go('sack'); break;
      case 'line': if (this.scored) return this.go('stars',true); if (!H) return this.go('sack'); if (dist(p,this.pitch) < K.line && !H.lift) return this.go('toss',true); break;
      case 'toss': if (this.scored) return this.go('stars',true); if (!H && S.tut.thrown) return this.go('sack'); if (H && dist(p,this.pitch) > K.near) return this.go('line'); break;
      case 'stars': if (t > K.read) return this.go('dodge'); break;
      case 'dodge': if (!this.flashHint && (t > K.show || this.flashed || S.guards.near(p.x,p.z,K.flash) && (t > K.dodge || Math.abs(p.x-this.dx) > K.near))) return this.go('choice',true); break;
      case 'choice': if (!this.again && S.time > K.extra && p.z > this.pitch.z+K.near && !S.alarm) return this.go('extra'); if (t > K.read || at || S.alarm) return this.go('leave'); break;
      case 'extra':
        if (!P.room('cash') || !this.goal || S.time < K.late) return this.go(P.bag.length ? 'unload' : 'leave');
        if (ready && cur.sh?.type === 'cash') return this.go('more',true); break;
      case 'more':
        if (!P.room('cash') || S.time < K.late || P.bag.length > this.had && (!I.btn('action').down || !ready)) return this.go('unload',true);
        if (!ready) return this.go('extra'); break;
      case 'leave': if (at) return this.go('drive',true); if (!this.again && S.time > K.extra && p.z > this.pitch.z+K.near && !S.alarm) return this.go('extra'); break;
      case 'drive': if (!at) return this.go('leave'); break;
    }
    this.trail.update(dt,this.goal); this.assist(dt);
  }
  update(dt) {
    const P = this.S.player; if (this.active && this.atSeat) P.inv = Math.max(P.inv,K.safe); if (P.held?.kind === 'stack') this.tall = Math.max(this.tall,P.held.bars.length);
    if (this.spin > 0) { this.spin -= dt; P.yaw += dt*Math.PI*2/K.spin; P.ch.root.rotation.y = P.yaw; if (this.spin <= 0 && P.busy === this.lock) P.busy = null; }
  }
  caught(g) {
    const S = this.S, P = S.player, l = dist(g,P.pos) || 1; S.cancelBusy(); if (P.held) S.carry.release();
    this.spin = K.spin; P.vx = P.vz = 0; P.inv = Math.max(P.inv,K.safe); P.busy = this.lock = {lock:true,action:'none'}; S.guards.down(g,K.rest,'free',(g.x-P.pos.x)/l*K.slide,(g.z-P.pos.z)/l*K.slide,K.bounce);
    S.audio.play('coachspin'); S.engine.shake(K.shake); S.fx.emit('star',{x:P.pos.x,y:K.height,z:P.pos.z},K.sparks,{speed:K.bounce,up:K.bounce}); if (this.active) this.warn(L('他摔了，咱没输！',"He fell! You're safe!")); return true;
  }
  skip() {
    this.S.tut.skip(); this.dispose(); this.S.cam.home();
  }
  leave() { this.dispose(); }
  dispose() {
    if (!this.active) return;
    const S = this.S, w = this.helper; this.active = this.tour = false; this.unhook(); this.cue.close();
    this.trail.mesh.visible = false; S.ui.root.classList.remove('teaching','running','no-clock');
    for (const el of S.ui.root.querySelectorAll('.coach-off,.coach-ring,.coach-hit')) el.classList.remove('coach-off','coach-ring','coach-hit');
    if (w?.state === 'post') { w.focus = w.path = null; w.state = 'idle'; w.t = 0; }
  }
}
