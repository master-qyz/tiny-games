// 无画面的“真人”客户端：和浏览器一样自己跑车辆物理、上报姿态、服从 imp
import { newVehicle, stepVehicle } from '../public/shared/vehicle.js';
import { World } from '../public/shared/sim.js';
import { F, TICK } from '../public/shared/constants.js';

export function makeWorld(opt = {}) {
  const log = [], inbox = new Map();
  const w = new World({ ...opt, onSend: (id, m) => { if (m.t === 's') for (const e of m.E || []) log.push({ t: w ? w.time : 0, n: e[0], d: e[1] }); if (id !== null) inbox.get(id)?.(m); } });
  w.log = log; w.inbox = inbox;
  w.count = (n) => log.reduce((a, e) => a + (e.n === n), 0);
  return w;
}

export class Human {
  constructor(w, id = 1, name = '真人') {
    this.w = w; this.id = id; this.v = newVehicle(); this.inp = { mx: 0, mz: 0, aim: 0, jump: false, slow: 0 }; this.f = 0; this.th = 0; this.tg = null; this.b = null; this.me = null; this.held = false;
    w.inbox.set(id, (m) => this.on(m)); w.addPlayer(id, { name, color: 0xffb800, hat: 'helmet' }); this.on(w.initMsg(id));
  }
  on(m) {
    if (m.t === 'init') { this.e = m.e; [this.v.x, this.v.y, this.v.z, this.v.yaw] = m.me; }
    if (m.t === 'imp') { this.e = m.e; Object.assign(this.v, { x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, ground: false }); if (m.stun) this.v.stun = m.stun; }
    if (m.t === 'me') this.me = m;
  }
  step() {
    const v = this.v, i = this.inp;
    if (this.w.players.get(this.id)?.heldBy) this.e = this.w.players.get(this.id).epoch; else stepVehicle(v, i, TICK, this.w.t, []);
    const b = this.b || [v.x + Math.sin(i.aim) * 4, this.w.t.height(v.x + Math.sin(i.aim) * 4, v.z + Math.cos(i.aim) * 4), v.z + Math.cos(i.aim) * 4];
    this.w.onMessage(this.id, { t: 'p', e: this.e, a: i.aim, i: -0.4, f: this.f | (v.ground ? F.GROUND : 0), th: this.th, c: 0, g: this.tg, v: [v.x, v.y, v.z, v.vx, v.vy, v.vz, v.yaw], b });
  }
  face(x, z, drive = 1) { const a = Math.atan2(x - this.v.x, z - this.v.z); this.inp.aim = a; this.inp.mx = Math.sin(a) * drive; this.inp.mz = Math.cos(a) * drive; this.th = Math.abs(drive); return Math.hypot(x - this.v.x, z - this.v.z); }
  stop() { this.inp.mx = this.inp.mz = 0; this.th = 0; }
  tp(x, z) { const p = this.w.players.get(this.id); Object.assign(p, { x, z, y: this.w.t.height(x, z) }); Object.assign(this.v, { x, z, y: p.y, vx: 0, vy: 0, vz: 0, ground: true }); }
}
export const run = (w, sec, each) => { for (let k = 0; k < sec / TICK; k++) { if (each && each(k * TICK) === false) return true; w.step(); } return false; };
