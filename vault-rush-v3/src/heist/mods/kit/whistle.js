// 工头哨子：按道具键吹一声，什么意思看你面前是什么，按次序命中第一条。冷却 3 秒；抱着、推着东西也能吹。
//   被追（铃响了、10 米内有人追）→ 能走路的伙计一人抱一条保安腿，4 秒，一晚一次
//   面前有扇没探的门 → 离得最近的伙计冲进去翻开；里面有巡逻，他尖叫着把人引出来追他。锁着的摇头，不耗冷却
//   3 米内有货 → 全体来搬你脚边 4 米内的，什么货都搬，最多 20 秒，手脚快两成
//   都没有 → 全回车尾
// 伙计怎么跑、怎么抱、怎么搬都在 heist/crew.js，这里只管判断、叫、声音和画面。
import * as THREE from 'three';
import { toolKey } from '../../../data/kit.js';
import { L } from '../../../i18n.js';
import { BTN, TEXT } from '../../../data/kit.js';
import { KIT } from '../../../data/tune.js';
import { clamp, damp, money } from '../../../core/util.js';
import { keyText } from '../../../core/keys.js';
import { wear } from '../../../art/kitHero.js';
import { waveRing, whistleProp } from '../../../art/kitCrew.js';
import { Once } from './teach.js';

const K = KIT.whistle, _v = new THREE.Vector3(), CHASE = new Set(['chase', 'windup', 'lunge', 'recover']), FACE = 0.5; // 面前左右各 60 度
const CHEST = [0.02, -0.02, 0.2], MOUTH = [0, 0.5, 0.36]; // 哨子平时垂在胸前，吹的时候举到嘴边（相对胸口那根骨头）
/** 四种意思：按钮字、喊什么、哪一声、白圈传多远 */
const DO = {
  hug: { btn: L('抱大腿', 'Leg hug'), say: L('抱住他！', 'Grab his leg!'), snd: 'whistle3', r: K.chase },
  door: { btn: L('去探路', 'Scout'), say: L('去看看！', 'Have a look!'), snd: 'whistle2', r: K.door },
  pile: { btn: L('全来搬', 'All hands'), say: L('全体都有！', 'All hands!'), snd: 'whistle1', r: K.area },
  back: { btn: L('回车尾', 'Fall back'), say: L('先回车上！', 'Back to the van!'), snd: 'whistle1', r: 6 },
  none: { btn: L('没人', 'Nobody') }, away: { btn: L('都在忙', 'All busy') },
};

export default class Whistle {
  static order = 430;
  constructor(S) {
    this.S = S; this.cd = 0; this.used = false; this.puff = 0; this.ring = 0; this.R = 1; this.job = null; this.haul = null; this.lb = { text: BTN.whistle, ic: 'whistle', n: undefined, busy: false }; this.hot = [];
    /** 给剧本对数用：四种各吹了几回、抱上几条腿、叫来搬了多少钱 */
    this.n = { hug: 0, door: 0, pile: 0, back: 0, legs: 0, sum: 0 };
  }
  build() {
    const S = this.S; this.o = wear(S.player.ch, 'chest', whistleProp(), { x: CHEST[0], y: CHEST[1], z: CHEST[2] }); this.wave = waveRing(); this.wave.visible = false; S.scene.add(this.wave); S.warm.push(this.wave);
    if (S.api.crew.list.length) this.teach = new Once(S, { key: 'whistle', ic: 'whistle', title: TEXT.whistle.name, text: L('站到货旁边按 {tool}，伙计全来帮你搬', 'Stand by the loot and press {tool}. The whole crew comes running'), at: () => this._goal(), ok: () => this.n.pile > 0, say: L('对着门吹是探路，被追时吹是抱大腿', 'At a door it sends a scout. When you\'re chased, it\'s a leg hug.') });
  }

  // ---------------------------------------------------------------- 现在吹是什么意思
  /** 面前那扇还没探的门。锁着的记在 this.shut，先看别的 */
  _door() {
    const R = this.S.api.rooms, P = this.S.player, p = P.pos; this.shut = false; if (!R) return null; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let b = null, bd = K.door;
    for (const r of R.list) if (r.hid && !R.isOpen(r.id)) for (const d of r.doors) {
      const dx = clamp(p.x, d.x0, d.x1) - p.x, dz = clamp(p.z, d.z0, d.z1) - p.z, l = Math.hypot(dx, dz); if (l >= K.door || (l > 0.3 && (dx * fx + dz * fz) / l < FACE)) continue; if (d.state === 'locked') this.shut = true; else if (l < bd) { bd = l; b = d; }
    } return b;
  }
  /** 正在追你的那几个，近的在前。狗腿太短，抱不住 */
  _chasers() {
    const S = this.S, p = S.player.pos, out = this.hot; out.length = 0; if (!S.alarm || this.used) return out;
    for (const g of S.guards.list) if (CHASE.has(g.state) && !(g.stun > 0) && !(g.pin > 0) && g.kind !== 'dog' && !g.lure && (g.far = Math.hypot(g.x - p.x, g.z - p.z)) < K.chase) out.push(g); return out.sort((a, b) => a.far - b.far);
  }
  /** 填好 this.at（门）、this.hot（保安），返回四种之一，或者 none 没带人 · away 都腾不出手 · shut 锁着 */
  what() {
    const S = this.S, C = S.api.crew, p = S.player.pos; this.at = null; if (!C.list.some((w) => !w.guest)) return 'none'; if (!C.free) return 'away'; if (this._chasers().length) return 'hug'; if ((this.at = this._door())) return 'door'; if (C.any(p.x, p.z, K.pile)) return 'pile'; return this.shut ? 'shut' : 'back';
  }
  /** 头一回带：指着看得见的、最近的那架货 */
  _goal() { const S = this.S, p = S.player.pos; let b = null, bd = 1e9; for (const s of S.level.shelves) if (s.n > 2 && (s.type === 'cash' || s.type === 'gold') && !S.areas?.under(s.x, s.z)) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; b = s; } } return b && { x: b.x, z: b.z, y: 2.6, ic: 'whistle' }; }

  // ---------------------------------------------------------------- 吹
  tool() {
    const S = this.S, P = S.player, C = S.api.crew, no = (t) => { S.audio.play('deny'); if (t) S.floatP(t, 'info', 0.9); return false; }; if (S.phase !== 'play' || P.grab || P.hidden || this.cd > 0) return no(this.cd>0 ? L(`再等 ${Math.ceil(this.cd)} 秒吹哨`,`Whistle ready in ${Math.ceil(this.cd)}s`) : L('先出来再吹哨','Step out to whistle'));
    const k = this.what(), D = DO[k], p = P.pos, crew = C.list.filter((w) => !w.in); if (k === 'shut') return no(L('锁着呢，先开门', "It's locked. Open it first.")); if (k === 'away') return no(L('伙计都在忙，等一等','Crew busy. Try again soon.'));
    if (k === 'none') { this.cd = 1; this._blow('whistle1', 2.5); S.floatP(L('……没人', '…Nobody.'), 'info', 0.95); return false; }
    if (k === 'hug') { this.used = true; this.n.legs += C.hug(this.hot, K.hug); S.engine.shake(0.18); this.job = null; }
    if (k === 'door' && !C.scout(this.at)) return no(L('过不去，换扇门','Path blocked. Try another door.'));
    if (k === 'pile') { C.focus(p.x, p.z, K.focus); this._report(); this.job = { x: p.x, z: p.z, end: S.t + K.focus, sum: 0, t: 0 }; }
    if (k === 'back') { this._report(); C.recall(); }
    if (k !== 'hug') for (const w of crew) if (k !== 'door' || w.state === 'scout') C.hop(w); this.n[k]++; this.cd = K.cd; this._blow(D.snd, D.r); S.floatP(D.say, k === 'hug' ? 'gold' : 'good', 1.15); return true;
  }
  _blow(snd, r) { const S = this.S, P = S.player; this.puff = 0.45; this.ring = 1; this.R = r; this.x = P.pos.x; this.z = P.pos.z; S.audio.play(snd); P.act('wave', 0.4); S.fx.emit('dust', _v.set(P.pos.x + Math.sin(P.yaw) * 0.5, 1.4, P.pos.z + Math.cos(P.yaw) * 0.5), 4, { speed: 1.6, up: 0.8, size: 0.12, color: '#ffffff' }); }
  /** 搬完报个总数 */
  _report() { const J = this.job; this.job = null; if (!J || !(J.sum > 0)) return; this.n.sum += J.sum; this.S.floatP(L(`伙计搬来 +${money(J.sum)}`, `Your crew grabbed +${money(J.sum)}`), 'gold', 1.15); this.S.audio.play('cash'); }
  took(it, by) { if (this.job && String(by).startsWith('crew:')) { this.job.sum += this.S.take.worth(it); this.job.t = 0; } }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, J = this.job; this.cd = Math.max(0, this.cd - dt); this.teach?.update(dt); if (S.phase === 'play') this._hint();
    if (J && (S.t >= J.end || !S.api.crew.list.some((w) => w.focus))) this._report();
    this.puff = Math.max(0, this.puff - dt); const o = this.o, k = this.puff > 0 ? 1 : 0; this.up = damp(this.up || 0, k, k ? 26 : 9, dt); o.position.set(CHEST[0] + (MOUTH[0] - CHEST[0]) * this.up, CHEST[1] + (MOUTH[1] - CHEST[1]) * this.up, CHEST[2] + (MOUTH[2] - CHEST[2]) * this.up); o.scale.setScalar(1 + (k ? Math.sin(S.t * 60) * 0.12 : 0));
    // 白圈传出去；叫来搬的那一圈留在地上，伙计散了才收
    const w = this.wave, stay = J ? 0.3 + Math.sin(S.t * 5) * 0.06 : 0; if (this.ring > 0) this.ring = Math.max(0, this.ring - dt / 0.55); w.visible = this.ring > 0 || !!J; if (!w.visible) return;
    const u = 1 - this.ring; w.position.set(this.x, 0.07, this.z); w.scale.setScalar(this.R * (1 - (1 - u) ** 3) + 0.01); w.material.opacity = Math.max(stay, 0.95 * (1 - u * u)); w.rotation.y = J ? S.t * 0.25 : 0;
  }
  /** 头一回能抱大腿：喊一声该按哪个键 */
  _hint() {
    if (this.S.api.coach?.active || !this.S.alarm || this.used || this.told) return; if ((this.look = (this.look || 0) - 1) > 0) return; this.look = 12; const S = this.S, seen = S.state.d.seen; if (seen['kit.hug']) { this.told = true; return; }
    if (this.what() !== 'hug' || this.hot[0].far > 6) return; this.told = true; seen['kit.hug'] = S.run.no || 1; S.floatP(L(`按 ${keyText(toolKey(S.run.kit,'whistle'))}，叫伙计抱住他！`, `${keyText(toolKey(S.run.kit,'whistle'))}: get your crew on him!`), 'gold', 1.1); S.audio.play('tick');
  }
  label(k) {
    if (k !== 'tool') return null; const q = this.lb, w = this.what(), n = Math.ceil(this.cd); q.text = w === 'shut' ? L('锁着呢', 'Locked') : DO[w].btn; q.n = n > 0 ? n : undefined; q.busy = n > 0 || w === 'shut' || w === 'none' || w === 'away'; return q;
  }
  alarm() { this.teach?.shut(); }
  leave() { this.teach?.shut(); this._report(); }
}
