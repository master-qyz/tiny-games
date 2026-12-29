// 第三关 排队栏杆：绒绳栏杆弯弯绕绕三道，每道中间夹着一块玻璃挡板，拐角立着“请耐心等候”。
//   带炸药：搁一发，三块一起炸开；带铁锤：一锤一块。响得很，可只会让下一间屋里睡着的翻个身，不扣钟。
//   陈伯：点着大礼花筒轰过去。
//   笨办法：老老实实排队，来回绕三趟。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { KIT } from '../../data/tune.js';
import { L } from '../../i18n.js';
import { glassPane, popper, queueRail, waitSign } from '../../art/zeroSet.js';
import { Gate, gate } from './base.js';

const K = FINALE.queue, W = 2, T = 0.12, _v = new THREE.Vector3();

export class Queue extends Gate {
  constructor(S, A, cfg) { super(S, A, cfg); this.used = 0; this.lastT = -99; S.bus.on('tool', (id) => { if (id === 'dyna') { this.used++; this.lastT = S.t; } }); S.bus.on('noise', (n) => { if (n.kind === 'blast' && this.panes?.some((p) => !p.gone && Math.hypot(p.x - n.x, p.z - n.z) < K.boom)) this._all('kit', 0.1); }); }
  build() {
    const { S, A, cfg } = this, G = S.grid, up = S.level.root; this.panes = cfg.smash.map((c, i) => {
      const r = A.low['rail' + (i + 1)], x = G.X(c[0]), z = (r.z0 + r.z1) / 2, a = x - W / 2, b = x + W / 2; for (const [x0, x1] of [[r.x0, a], [b, r.x1]]) { if (x1 - x0 < 0.3) continue; const m = queueRail(x1 - x0); m.position.set((x0 + x1) / 2, 0, z); up.add(m); G.solidBox(x0, z - T, x1, z + T, { tag: 'low', id: 'rail' + i, h: 1 }); }
      const g = glassPane(W - 0.14); g.root.position.set(x, 0, z); up.add(g.root); const p = { i, x, z, g, gone: false, at: -1, solid: G.solidBox(a, z - T, b, z + T, { tag: 'low', id: 'glass' + i, h: 1.2 }) };
      if (!A.still) p.tgt = S.interact.add({ x, z, y: 1.7, r: 1.5, kind: 'zglass', ic: 'hammer', near: (px, pz) => Math.hypot(Math.max(0, Math.abs(px - x) - 0.8), pz - z), ready: (t) => { if (p.gone || !this.on || !S.run.kit.items.includes('hammer')) return 0; t.verb = L('玻璃挡板', 'Glass panel'); t.sub = L('按住抡一锤', 'Hold to swing'); t.val = 0; return 2; }, break: () => { this._smash(p, 'kit'); return true; } }); return p;
    });
    const s = waitSign(), q = G.X(11.6), z0 = this.panes[0].z; s.position.set(q, 0, z0 - 1.3); s.rotation.y = -0.5; up.add(s); G.solidBox(q - 0.2, z0 - 1.5, q + 0.2, z0 - 1.1, { tag: 'prop', id: 'waitsign', h: 1.6 });
    const f = this.pt(cfg.friend); this.gun = popper(); this.gun.position.set(f.x - 0.75, 0, f.z + 0.1); this.gun.rotation.y = 0.0; this.gun.visible = false; S.scene.add(this.gun); S.warm.push(this.gun); this.end = this.panes[2].z + 0.55; this.turn = 0; this.how2 = null;
  }
  /** 炸药扔光了、最后一发也响过了，又没带锤子：带了等于没带 */
  kitOk() { const k = this.S.run.kit; return k.items.includes('hammer') || (k.items.includes('dyna') && (this.used < KIT.dyna.n || this.S.t - this.lastT < KIT.dyna.fuse + 0.4)); }
  hint() { return this.way === 'kit' && this.S.run.kit.items.includes('hammer') ? L('抡锤子，把三块玻璃砸开', 'Swing the hammer. Three panes') : this.way === 'kit' ? L('贴着玻璃放一发炸药', 'Drop a charge by the glass') : this.way === 'friend' ? L('走到陈伯跟前，他带了礼花筒', 'Get to Uncle Chen. He brought a cannon') : null; }
  goal() {
    if (this.way === 'slow') { const G = this.S.grid, z = this.S.player.pos.z, i = z < this.panes[0].z ? 0 : z < this.panes[1].z ? 1 : 2; if (this.how2) return { x: this.panes[2].x, z: this.end + 0.6, y: 1.6 }; return { x: G.X([12, 1, 12][i]), z: this.panes[i].z, y: 1.7 }; }
    if (this.way === 'friend') { const p = this.pt(this.cfg.friend); return { x: p.x, z: p.z, y: 2.4 }; } const p = this.panes.find((o) => !o.gone) || this.panes[2]; return { x: p.x, z: p.z - 0.4, y: 1.9, ic: this.S.run.kit.items.includes('hammer') ? 'hammer' : 'dyna' };
  }
  /** 响是响，钟不往前跑：只有睡着的翻个身 */
  noise(n) { if (n.kind === 'blast' || n.kind === 'hammer') { n.sec = 0; this.rung = true; } }
  _all(how, gap) { this.how2 ||= how; let d = 0; for (const p of this.panes) if (!p.gone && p.at < 0) { p.at = d; d += gap; } }
  _smash(p, how) {
    if (p.gone) return; const S = this.S; p.gone = true; this.how2 ||= how; p.solid.on = false; p.g.shatter(); S.refreshPaths(); S.audio.play('glass'); S.engine.shake(0.3); _v.set(p.x, 0.8, p.z); S.fx.emit('glass', _v, 26, { speed: 4.5, up: 3 }); S.fx.emit('spark', _v, 8, { speed: 3, up: 2 }); const n = this.panes.filter((o) => o.gone).length; this.say(p.x, 2, p.z, n < 3 ? `${n}/3` : L('一条直路！', 'Straight through!'), 'gold', 1.4);
    if (n === 3 && !this.done && this.on) this.pass(this.how2);
  }
  update(dt) {
    const S = this.S, P = S.player.pos; for (const p of this.panes) if (p.at >= 0 && !p.gone && (p.at -= dt) < 0) this._smash(p, this.how2); if (this.A.still) return; const H = this.A.helpers.find((h) => h.g === this); this.gun.visible = !!H?.show; if (!this.on || S.phase !== 'play') return;
    const k = P.z > this.panes[1].z ? 2 : P.z > this.panes[0].z ? 1 : 0; if (k > this.turn) { this.turn = k; if (!this.how2) { S.floatP(k === 1 ? L('前面还有两位', 'Two ahead of you') : L('前面还有一位', 'One ahead of you'), 'info', 1.2); S.audio.play('zding'); } }
    if (P.z > this.end) { if (!this.how2) { S.floatP(L('下一位！', 'Next!'), 'gold', 1.4); S.audio.play('zding', { rate: 1.3 }); } this.pass(this.how2 || 'slow'); }
  }
  /** 陈伯：弯腰点火，捂耳朵，轰 */
  help(u, dt, H) {
    const S = this.S, g = this.gun; H.face(g.position, dt); if (u < 0.5) { H.act = u < 0.3 ? 'bow' : 'shrug'; if (S.rng() < dt * 40) S.fx.emit('spark', _v.set(g.position.x, 0.55, g.position.z - 0.5), 1, { speed: 1, up: 1.4 }); if (!this.fuse) { this.fuse = true; S.audio.play('zfuse'); } return; }
    H.act = 'cheer'; if (this.shot) return; this.shot = true; _v.set(g.position.x, 0.9, g.position.z + 0.6); S.audio.play('zpopper'); S.engine.shake(0.7); S.hitStop(0.05); S.light.burst(_v.x, _v.z, 1, 4.5, 5, 0.8, '#ffc060'); S.fx.emit('smoke', _v, 10, { size: 0.8, speed: 3, up: 1.4 }); for (const p of this.panes) S.fx.emit('confetti', _v.set(p.x, 1, p.z), 34, { speed: 5, up: 5 }); this._all('friend', 0.14); this.rung = true;
  }
  dispose() { for (const p of this.panes || []) p.g.dispose(); }
}
gate('queue', Queue);
