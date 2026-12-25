// 入口：场景、会话、手感、事件 → 画面/声音/界面
import * as THREE from 'three';
import * as K from '../shared/constants.js';
import { F, ITEMS, WEIGHT, STATS, UPGRADES, UPGRADE_IDS, CHAPTERS, CONTRACTS, HATS, COLORS, TICK, REACH } from '../shared/constants.js';
import { Terrain, raycast } from '../shared/terrain.js';
import { newVehicle, stepVehicle, support } from '../shared/vehicle.js';
import { defOf } from '../shared/items.js';
import { flingDir, flingSpeed, arcPoints, itemValue, itemKg, CLOD_V, PLAYER_V, TAP, BLAST_PITCH, WEDGE } from '../shared/rules.js';
import { clamp, lerp, angDiff } from '../shared/rng.js';
import * as models from './models.js';
import { audio } from './audio.js';
import { createUI } from './ui.js';
import { createFx } from './fx.js';
import { createEnv } from './env.js';
import { TerrainView } from './terrainview.js';
import { LocalNet, RemoteNet } from './net.js';
import { createScreen } from './screen.js';
import { createInput } from './input.js';

const V3 = THREE.Vector3, H2 = Math.hypot;
const params = new URLSearchParams(location.search);
const LAG = +params.get('lag') || 0;
const mem = {};          // 浏览器不让存东西时（隐私模式、沙盒网页）先记在内存里，至少回标题不丢进度
const store = {
  get(k, d) { try { const v = localStorage.getItem('htd.' + k); if (v) return JSON.parse(v); } catch { /* 读不了或坏了 */ } return k in mem ? JSON.parse(mem[k]) : d; },
  set(k, v) { mem[k] = JSON.stringify(v); try { localStorage.setItem('htd.' + k, mem[k]); } catch { /* */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem('htd.' + k); } catch { /* */ } },
};

// ---------------- 渲染底座 ----------------
const canvas = document.getElementById('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  document.getElementById('ui').innerHTML = '<p style="margin:32vh 1.5rem 0;text-align:center;font:700 20px/1.6 sans-serif">浏览器没能打开 3D 画面（WebGL）。<br>请开启硬件加速，或者换个浏览器再试。</p>'; throw e;
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 900);
scene.add(camera);
const env = createEnv(scene, renderer);
const fx = createFx(scene, camera);
env.onEvent = (n, x, y, z) => { if (n === 'tailslap' && G && !G.demo) audio.play('splash', { x: x * 0.4, y, z: z * 0.4 }, { rate: 0.55 }); };
let quality = 'high', pxr = 1;
function resize() {
  const w = innerWidth, h = innerHeight;
  pxr = Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'mid' ? 1.35 : 0.85);
  renderer.setPixelRatio(pxr); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const profile = Object.assign({ name: `挖机${10 + ((Math.random() * 89) | 0)}号`, color: COLORS[(Math.random() * COLORS.length) | 0], hat: 'helmet' }, store.get('profile', {}));
const settings = { master: 0.8, music: 0.5, sfx: 0.9, sens: 1, invert: false, quality: 'high' };
let G = null;           // 当前会话
let online = false, seeking = false, lobby = 0;   // 有没有联机服务器；公共工地里有几个人

// ---------------- 输入 ----------------
const input = createInput(canvas, {
  down: (b) => G?.press(b), up: (b, cancel) => G?.unpress(b, cancel), key: (c) => G?.key(c), keyup: () => {},
  unlock: () => {
    // 自己按键退全屏时 Chrome 会顺手放开鼠标：不是要暂停，锁回来接着玩
    if (screen.leaving && G && !G.paused && !G.down) { setTimeout(() => { if (G && !G.paused && !ui.typing) input.lock(); }, 150); return; }
    if (G && !G.demo && !G.over && !G.down && !ui.typing) G.pause(true);
  },
  lockFail: () => { if (G && !G.lfHint) { G.lfHint = true; ui.toast('这个页面不能锁定鼠标：移动鼠标转视角，贴住屏幕边缘可以一直转', { kind: 'info' }); } },
  touchMode: () => enableTouch(), mouseMode: () => ui.touch(false),
});
function enableTouch() {
  input.touch = true;
  ui.touch(true, (name, v) => {
    if (!G || G.demo) return;
    if (name === 'stick') { input.stick = v; return; }
    if (name === 'look') { input.look(v.dx, v.dy, 0.0062); return; }
    if (name === 'dig') { if (v && !input.dig) { input.dig = true; G.press('dig'); } else if (!v && input.dig) { input.dig = false; G.unpress('dig'); } }
    else if (name === 'fling') { if (v) { input.charge = true; G.press('charge'); } else if (input.charge) { input.charge = false; G.unpress('charge'); } }
    else if (name === 'jump') { input.jumpTouch = !!v; if (v) { input.jumpEdge = true; if (G.buried) G.key('Space'); } }
    else if (v) { if (name === 'honk') G.key('KeyQ'); else if (name === 'dynamite') G.key('KeyE'); else if (name === 'codex') G.key('Tab'); else if (name === 'pause') G.pause(true); }
  });
}

// ---------------- 界面 ----------------
const ui = createUI({
  onSolo: (p) => { saveProfile(p); unlockAudio(); start({ solo: true, cont: p.cont }); },
  onCreateRoom: (p) => { saveProfile(p); unlockAudio(); start({ hello: { t: 'create', ...profile } }); },
  onMatch: (p) => { saveProfile(p); unlockAudio(); start({ hello: { t: 'match', ...profile } }); },
  onJoinRoom: (code, p) => { saveProfile(p); unlockAudio(); start({ hello: { t: 'join', room: code, ...profile } }); },
  onNewGame: () => { store.del('save'); },
  onBuy: (id) => G?.buy(id),
  onChat: (s) => G?.net.send({ t: 'chat', s }),
  onQuick: (i) => G?.net.send({ t: 'quick', i }),
  onRescue: () => G?.rescue(),
  onResume: () => G?.pause(false),
  onQuit: () => { toTitle(G?.net.hello && G.net.down ? G.net.room : ''); },   // 断着网时退出：房间号留着，网好了还能回去
  onFullscreen: () => screen.toggle(),
  onCodexClose: () => { if (G) G.cx = false; },
  onHat: (hat) => { profile.hat = hat; if (G?.net.hello) G.net.hello.hat = hat; store.set('profile', profile); G?.preview?.setHat(hat); G?.net.send({ t: 'hat', id: hat }); },
  onProfile: (p) => { saveProfile(p); G?.preview?.setColor(profile.color); },
  onSettings: (s) => {
    Object.assign(settings, s); audio.setVolume({ master: s.master, music: s.music, sfx: s.sfx });
    input.sens = s.sens; input.invert = !!s.invert;
    if (s.quality !== quality) { quality = s.quality; applyQuality(); }
  },
});
const screen = createScreen({ change: ui.setFullscreen });
if (ui.settings) { Object.assign(settings, ui.settings); audio.setVolume(settings); input.sens = settings.sens; input.invert = settings.invert; quality = settings.quality; }
applyQuality();
function applyQuality() { env.setQuality(quality); G?.tv?.setLow(quality === 'low'); resize(); }
function saveProfile(p) { for (const k of ['name', 'color', 'hat']) if (p && p[k] !== undefined) profile[k] = p[k]; profile.name = String(profile.name || '挖掘机').slice(0, 12); store.set('profile', profile); }
function unlockAudio() { audio.unlock(); }
addEventListener('pointerdown', unlockAudio, { once: true });

const ownedHats = () => new Set(['none', 'helmet', 'straw', 'cone', ...store.get('hats', [])]);

// ---------------- 会话 ----------------
const FROG = '蛤总';
const _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax = new V3();

class Buf { // 快照插值缓冲
  constructor(n) { this.n = n; this.a = []; }
  push(t, v) {
    const a = this.a, L = a.length;
    if (L && t - a[L - 1].t > 0.25) a.push({ t: t - 1 / 15, v: a[L - 1].v });
    if (L && t <= a[L - 1].t) return;
    a.push({ t, v }); if (a.length > 8) a.shift();
  }
  at(t, out, ang) {
    const a = this.a, L = a.length; if (!L) return false;
    if (t <= a[0].t) { for (let i = 0; i < this.n; i++) out[i] = a[0].v[i]; return true; }
    let i = L - 1; while (i > 0 && a[i - 1].t > t) i--;
    const B = a[i]; if (t >= B.t || i === 0) {
      const A = L > 1 ? a[L - 2] : null, e = Math.min(t - B.t, 0.1);
      for (let k = 0; k < this.n; k++) out[k] = B.v[k] + (A && e > 0 && !(ang & (1 << k)) ? ((B.v[k] - A.v[k]) / (B.t - A.t)) * e : 0);
      return true;
    }
    const A = a[i - 1], k = (t - A.t) / (B.t - A.t);
    for (let j = 0; j < this.n; j++) out[j] = ang & (1 << j) ? A.v[j] + angDiff(A.v[j], B.v[j]) * k : A.v[j] + (B.v[j] - A.v[j]) * k;
    return true;
  }
  clear() { this.a.length = 0; }
}

class Game {
  constructor(opt) {
    this.demo = !!opt.demo; this.solo = !!opt.solo; this.over = false; this.ready = false;
    this.group = new THREE.Group(); scene.add(this.group);
    this.pl = new Map(); this.it = new Map(); this.mo = new Map(); this.veins = [];
    this.team = null; this.my = { tips: 0, dyn: 0, soil: 0, slots: 0, max: 3, radar: null, mat: 0 };
    this.me = newVehicle(); this.prev = { x: 0, y: 0, z: 0 }; this.acc = 0; this.epoch = 1; this.id = 0;
    this.b = { x: 0, y: 0, z: 0 }; this.charge = 0; this.charging = false; this.tg = null; this.hi = null;
    this.time = 0; this.off = null; this.hudT = 0; this.shake = 0; this.digT = 0; this.paused = false; this.shopOn = false;
    this.camD = 11; this.cam = new V3(0, 20, 30); this.look = new V3(); this.kick = 0; this.fovK = 0;
    this.hints = store.get('hints', {}); this.stats = { fling: 0, dig: 0, trench: 0, wedge: 0, sold: 0, honk: 0 };
    this.codex = store.get('codex', {}); this.said = {}; this.itch = 0; this.sky = 0; this.reveal = 0; this.cine = null; this.feedT = 0;
    const onMsg = (m) => this.onMsg(m);
    if (opt.hello) this.net = new RemoteNet({ hello: opt.hello, onMsg, onState: (s, why, keep) => this.netState(s, why, keep) });
    else this.net = new LocalNet({ profile, save: opt.save, seed: opt.seed ?? (params.get('seed') ? +params.get('seed') : undefined), onMsg, lag: LAG, demo: this.demo });
  }
  netState(s, why, keep) {
    if (s === 'retry') {
      if (why === 1 && this.id) { clearTimeout(this.cutT); this.cutT = setTimeout(() => { if (this.over || !this.net.down) return; this.down = true; input.unlock(); input.reset(); input.enabled = false; }, 1000); }   // 断了超过一秒就放开鼠标，不然点不到「算了」；接上后 begin() 会锁回去
      ui.setMode('connecting', this.id ? '网络断了一下，正在重新接上……' : '正在连接……');
    }
    else if (s === 'ok') { this.down = false; if (!this.demo && !this.paused) ui.setMode('play'); }
    else if (s === 'err') { toTitle(keep ? this.net.room : ''); ui.toast(why || '连接失败', { kind: 'bad', ms: /^挂机/.test(why) ? 60e3 : 8000 }); }
  }

  // ======== 消息 ========
  onMsg(m) {
    switch (m.t) {
      case 'init': this.init(m); break;
      case 'terr': if (this.tv) { const wasReady = this.ready; this.tv.apply(m); if (m.reset && !wasReady) { this.tv.snapAll(); this.tv.buildDeco(); this.ready = true; this.begin(); } else if (m.reset) { this.morph = 1.4; this.treeT = 1.0; } } break;
      case 'quake': this.t.setBase(m.seed2, m.hub); this.tv.rebase(false); this.moveHub(m.hub); break;
      case 's': this.snap(m); break;
      case 'ev': for (const [n, d] of m.E) this.ev(n, d); break;
      case 'imp': this.impulse(m); break;
      case 'me': this.onMe(m); break;
    }
  }
  init(m) {
    if (this.tv) this.clearWorld();
    this.id = m.you; this.epoch = m.e; this.room = m.room || null; this.open = !!m.open; ui.setPublic(this.open); this.ready = false; this.off = null; this.charging = false; this.charge = 0; this.wr = 0; this.buried = this.flat = false;
    this.t = new Terrain(m.seed);
    if (m.seed2 || m.hub.k) { this.t.setBase(m.seed2, m.hub); this.t.reset(); }
    this.tv = new TerrainView(scene, this.t); this.tv.setLow(quality === 'low');
    this.tv.onTree = (q) => { fx.dust(q.x, q.y + 0.5, q.z, 8); audio.play('land', q, { gain: 0.6, rate: 1.3 }); };
    env.setTerrain?.(this.t); fx.setGround?.((x, z) => this.t.height(x, z));
    const g = this.group;
    this.frog = models.createFrog(); this.frog.group.scale.setScalar(1.35); g.add(this.frog.group);
    this.shop = models.createShop(); g.add(this.shop);
    this.well = models.createWell(); g.add(this.well.group);
    this.hook = models.createHook(); g.add(this.hook.group);
    this.blow = models.createBlowhole(); g.add(this.blow.group);
    this.hook.group.position.set(this.t.hook.x, this.t.height(this.t.hook.x, this.t.hook.z, this.t.h0), this.t.hook.z);
    this.blow.group.position.set(this.t.blow.x, this.t.height(this.t.blow.x, this.t.blow.z, this.t.h0) - 0.15, this.t.blow.z);
    this.moveHub(m.hub, true);
    for (const p of m.players) this.addPlayer(p);
    for (const it of m.items) this.addItem(it, true);
    for (const [id, by, d] of m.stick || []) this.stick(id, by, d);
    this.veins = m.veins; this.sky = m.sky ? 1 : 0; this.skyT = this.sky; this.applyTeam(m.team);
    const [x, y, z, yaw] = m.me; Object.assign(this.me, { x, y, z, vx: 0, vy: 0, vz: 0, yaw, aim: yaw, ground: false });
    Object.assign(this.prev, { x, y, z }); Object.assign(this.b, { x, y: y + 1, z });
    if (!this.demo) { input.yaw = yaw; input.pitch = -0.42; }
  }
  begin() {
    if (this.demo) return;
    env.revealWhale(!!this.team.skin); env.sky(this.sky);
    if (this.paused) { this.pause(true); return; }   // 暂停时断线重连：继续停在暂停菜单
    ui.setMode('play'); input.enabled = true;
    const c = this.team.ch, sv = this.team.earned > 0;
    setTimeout(() => { if (G !== this) return; ui.banner(CHAPTERS[c].title, sv ? '继续开工' : '挖宝 → 修路 → 滚进蛤总嘴里', { ms: 3200, tone: 'chapter' }); audio.play('chapter'); }, 900);
    if (!sv) setTimeout(() => { if (G === this) this.talk('intro', ['新来的？我是蛤总，这儿的老板。', '有货就往我嘴里送。扔得动的扔，扔不动的……你不是挖掘机吗？挖条路，让它自己滚过来。']); }, 4200);
    if (this.room) { history.replaceState(null, '', `?room=${this.room}`); ui.toast(this.open ? `公共工地 ${this.room}：随时会有人开着挖掘机进来` : `房间 ${this.room}：把网址发给朋友就能一起挖`, { kind: 'good' }); }
    canvas.focus(); if (!input.touch) input.lock();
  }
  talk(id, lines, force) { if (this.said[id] && !force) return; this.said[id] = 1; ui.speech(lines, { who: FROG }); audio.play('ribbit'); }

  moveHub(hub, first) {
    this.hub = hub;
    const face = Math.atan2(hub.shop.x - hub.x, hub.shop.z - hub.z);
    this.frog.group.position.set(hub.x, hub.y, hub.z); this.frog.group.rotation.y = face;
    const pad = hub.y + 1.32;
    this.shop.position.set(hub.shop.x, pad, hub.shop.z); this.shop.rotation.y = Math.atan2(hub.x - hub.shop.x, hub.z - hub.shop.z);
    this.well.group.position.set(hub.well.x, pad, hub.well.z);
    if (!first) { this.frogHop = 1; fx.dust(hub.x, hub.y + 1, hub.z, 30); }
  }

  // ======== 实体 ========
  addPlayer(p) {
    if (this.pl.has(p.id)) return this.pl.get(p.id);
    const v = models.createExcavator(p.color, p.hat); this.group.add(v.group);
    const q = { id: p.id, name: p.name, color: p.color, bot: !!p.bot, hat: p.hat, v, buf: new Buf(9), s: new Array(9).fill(0), f: 0, charge: 0, soil: 0, carry: [], held: p.held || 0, x: p.x / 100, y: p.y / 100, z: p.z / 100, yaw: p.yaw, aim: p.yaw, sp: 0, flingT: 0, honkT: 0, squash: 0, sqV: 0, dizzy: 0, happy: 0, chat: null, chatT: 0, earned: 0, ox: 0, oy: 0, oz: 0, b: { x: p.x / 100, y: p.y / 100 + 1, z: p.z / 100 }, up: { x: 0, y: 1, z: 0 } };
    q.buf.push(-1, [q.x, q.y, q.z, q.yaw, q.aim, q.b.x, q.b.y, q.b.z, 0]);
    this.pl.set(p.id, q);
    for (const id of p.carry || []) q.carry.push(id);
    return q;
  }
  dropPlayer(id) { const q = this.pl.get(id); if (!q) return; this.group.remove(q.v.group); q.v.dispose?.(); ui.floatLabel('n' + id, null); ui.floatLabel('c' + id, null); fx.rope('r' + id, null); audio.engine(id, null); this.pl.delete(id); for (const p of this.pl.values()) { if (p.holds === id) p.holds = 0; if (p.held === id) p.held = 0; } }
  addItem(a, quiet) {
    const [id, type, s, sh, x, y, z, st, by] = a; if (this.it.has(id)) return;
    const def = defOf(type);
    let g, dyn = null;
    if (type === 'dynamite') { dyn = models.createDynamite(); g = dyn.group; } else if (type === 'clod') { g = models.createClod(); g.scale.setScalar(def.r * s); } else { g = models.createItem(type, { shiny: !!sh }); g.scale.setScalar(def.r * s); }
    const o = { id, type, def, s, sh, r: def.r * s, g, dyn, st, by, buf: new Buf(3), p: [x / 100, y / 100, z / 100], e: [0, 0, 0], lp: [x / 100, y / 100, z / 100], sp: 0, m: 0, born: this.time, quiet, fuse: type === 'dynamite' ? this.time : 0 };
    o.buf.push(this.sT || 0, [...o.p]); g.position.set(...o.p); g.rotation.set(0, Math.random() * 6.28, 0);
    this.group.add(g); this.it.set(id, o);
    if (type === 'gold') { o.beacon = true; }
  }
  dropItem(id) { const o = this.it.get(id); if (!o) return; this.group.remove(o.g); ui.floatLabel('m' + id, null); audio.rolling(id, null); if (o.beacon) fx.beacon('gold', 0, 0, null); this.it.delete(id); for (const p of this.pl.values()) { const k = p.carry.indexOf(id); if (k >= 0) p.carry.splice(k, 1); } if (this.hi?.id === id) this.hi = null; }
  stick(id, by, d) { const o = this.it.get(id), g = this.it.get(by); if (!o || !g) return; o.st = 'stuck'; o.by = by; _v.set(...d).applyQuaternion(_q.copy(g.g.quaternion).invert()); o.dir = _v.clone(); g.stuck = (g.stuck || 0) + 1; }

  snap(m) {
    const t = m.k * TICK, now = this.time; this.sT = t;
    const off = t - now; if (this.off === null || Math.abs(off - this.off) > 0.6) this.off = off; else this.off += (off - this.off) * (off > this.off ? 0.2 : 0.04);
    if (m.E) for (const [n, d] of m.E) if (n === 'join' || n === 'item+' || n === 'loose') this.ev(n, d);
    for (const a of m.P) {
      const p = this.pl.get(a[0]); if (!p) continue;
      p.buf.push(t, [a[1] / 100, a[2] / 100, a[3] / 100, a[4] / 100, a[5] / 100, a[6] / 100, a[7] / 100, a[8] / 100, H2(a[12], a[14]) / 100]);
      p.f = a[9]; p.charge = a[10] / 100; p.soil = a[11] / 100;
      if (p.id === this.id) { this.buried = !!(p.f & F.BURIED); this.flat = !!(p.f & F.FLAT); }   // 以服务器为准，免得漏了事件永远动不了
    }
    for (let i = 0; i < m.I.length; i += 5) { const o = this.it.get(m.I[i]); if (o) { o.buf.push(t, [m.I[i + 1] / 100, m.I[i + 2] / 100, m.I[i + 3] / 100]); o.m = m.I[i + 4] / 10; o.mT = now; } }
    if (m.M) {
      const seen = new Set();
      for (let i = 0; i < m.M.length; i += 8) {
        const id = m.M[i]; seen.add(id); let o = this.mo.get(id);
        if (!o) { o = { id, king: !!m.M[i + 1], v: models.createMole(!!m.M[i + 1]), buf: new Buf(4), s: [0, 0, 0, 0], hit: 0, dT: 0 }; this.group.add(o.v.group); this.mo.set(id, o); }
        o.buf.push(t, [m.M[i + 2] / 100, m.M[i + 3] / 100, m.M[i + 4] / 100, m.M[i + 5] / 100]); if (m.M[i + 6] / 100 > o.hit) o.hit = m.M[i + 6] / 100; o.carry = m.M[i + 7];
      }
      for (const [id, o] of this.mo) if (!seen.has(id)) { this.group.remove(o.v.group); fx.dust(o.s[0], this.t.height(o.s[0], o.s[1]) + 0.5, o.s[1], 14); this.mo.delete(id); }
    }
    if (m.T) this.applyTeam(m.T);
    if (m.E) for (const [n, d] of m.E) if (n !== 'join' && n !== 'item+' && n !== 'loose') this.ev(n, d);
  }
  applyTeam(T) {
    const o = this.team; this.team = T; this.phaseAt = this.time;
    if (!o || o.phase !== T.phase) this.phaseChange(T.phase, o?.phase);
    if (T.phase === 'hook' && o && T.hook && o.hook && T.hook[2] > 0) this.strain = T.hook[5];
  }
  phaseChange(p, from) {
    if (this.demo) { env.setMood('day'); return; }
    const calm = this.sky || this.team.ch === 5 ? 'sky' : 'day';
    env.setMood(p === 'inhale' ? 'inhale' : p === 'fever' ? 'fever' : p === 'boss' ? 'boss' : p === 'finale' ? 'finale' : calm);
    audio.music(p === 'fever' ? 'fever' : p === 'inhale' ? null : p === 'boss' || p === 'hook' ? 'boss' : p === 'finale' ? 'finale' : calm === 'sky' ? 'sky' : 'dig');
    if (p === 'hook' && from !== undefined) this.talk('hook', ['我想起来了……这座岛背上，扎着一枚鱼钩。', '怪不得它老打喷嚏。去把钩子周围的土挖开，咱们一起把它拔出来！']);
  }
  onMe(m) { this.my = m; if (m.wr === 0) this.wr = 0; }

  impulse(m) {
    const mp = this.pl.get(this.id); if (mp?.held) { const h = this.pl.get(mp.held); if (h) h.holds = 0; mp.held = 0; }   // 收到冲量就说明已经脱手，不等 ungrab
    const a = this.me; this.epoch = m.e; a.vx = m.vx; a.vy = m.vy; a.vz = m.vz; a.ground = false; a.claw = 0; a.jcd = 0.2;
    if (m.stun) a.stun = m.stun;
    const d = Math.hypot(m.x - a.x, m.y - a.y, m.z - a.z);
    if (d > 0.4) { a.x = m.x; a.y = m.y; a.z = m.z; if (d > 4) { this.prev.x = a.x; this.prev.y = a.y; this.prev.z = a.z; this.camLag = 0.5; } }
    if (['sneeze', 'boom', 'spit', 'king', 'hook', 'finale'].includes(m.why)) { fx.shake(0.8); this.scareT = 1.6; }
    if (m.why === 'thrown') this.scareT = 2;
  }

  pos(id) { const o = this.it.get(id); if (o) return { x: o.p[0], y: o.p[1], z: o.p[2] }; const p = this.pl.get(id); return p ? { x: p.x, y: p.y + 1.2, z: p.z } : null; }
  nameOf(id) { const p = this.pl.get(id); return p ? p.name : '有人'; }

  // ======== 事件 ========
  ev(n, d) {
    const mine = d.id === this.id || d.by === this.id;
    switch (n) {
      case 'join': if (d.id !== this.id) { this.addPlayer(d); if (!d.bot) { ui.feed(`${d.name} 开着挖掘机来了`); audio.play('join'); } } break;
      case 'leave': { const p = this.pl.get(d.id); if (p && !p.bot) ui.feed(`${p.name} 下班了`); this.dropPlayer(d.id); break; }
      case 'item+': this.addItem(d); break;
      case 'item-': {
        const o = this.it.get(d.id); if (!o) break;
        if (d.why === 'poof' || d.why === 'gone') { fx.dust(...o.p, 10); }
        if (d.why === 'well') fx.stars(...o.p);
        this.dropItem(d.id); break;
      }
      case 'loose': { const o = this.it.get(d.id); if (!o) break; const w = o.g.position; o.st = 'loose'; o.by = 0; o.buf.clear(); o.from = [w.x, w.y, w.z]; o.fromT = 0.16; for (const p of this.pl.values()) { const k = p.carry.indexOf(d.id); if (k >= 0) p.carry.splice(k, 1); } break; }
      case 'carry': { const o = this.it.get(d.id), p = this.pl.get(d.by); if (!o || !p) break; o.st = 'carried'; o.by = d.by; o.carT = 0; o.cf = [...o.p]; if (!p.carry.includes(d.id)) p.carry.push(d.id); audio.play('scoop', this.pos(d.id)); p.squash = -0.5; p.happy = 1; if (mine) { this.kickCam(0.12); this.mark('scoop'); this.discover(o); } break; }
      case 'pop': { const o = this.it.get(d.id); if (!o) break; const P = this.pos(d.id); fx.dirt(P.x, P.y, P.z, 0x8a5a34, 26, 1.3); fx.ring(P.x, P.y, P.z, 0xffe27a, o.r * 2.4); audio.play('pop', P, { rate: 1.25 - o.r * 0.3 }); if (o.type === 'radish') audio.play('scream', P); if (o.type === 'duck') audio.play('squeak', P); if (o.sh) { fx.stars(P.x, P.y, P.z, 18); if (d.by === this.id) ui.toast(`闪光${o.def.name}！三倍价`, { kind: 'good' }); } if (d.by === this.id) { this.kickCam(0.35); this.discover(o); this.pl.get(this.id).happy = 1.5; } break; }
      case 'hit': { const o = this.it.get(d.id); if (!o) break; const P = this.pos(d.id), g = clamp(d.v / 14, 0.15, 1); audio.play(o.type === 'duck' ? 'squeak' : o.type === 'slime' ? 'boing' : o.def.w === 'H' ? 'land' : 'bounce', P, { gain: g, rate: o.def.w === 'H' ? 0.8 : 1.15 - o.r * 0.2 }); if (d.v > 6) fx.dust(P.x, P.y - o.r, P.z, Math.min(12, d.v | 0)); if (o.type === 'gold' && d.v > 5) this.shakeAt(P, 0.5); break; }
      case 'boing': audio.play('boing', this.pos(d.id), { gain: 0.5 }); break;
      case 'scream': audio.play('scream', this.pos(d.id), { gain: 0.7 }); break;
      case 'break': { const P = { x: d.x / 100, y: d.y / 100, z: d.z / 100 }; if (d.type === 'melon') { audio.play('splat', P); fx.bits(P.x, P.y, P.z, 0xff3b4e, 26); fx.bits(P.x, P.y, P.z, 0x2e8b3a, 12); } else { audio.play('crack', P); fx.bits(P.x, P.y, P.z, 0xf4f8ff, 22); fx.bits(P.x, P.y, P.z, 0x2a5bd7, 10); } if (d.by) ui.feed(`${this.nameOf(d.by)} 摔碎了${ITEMS[d.type].name}`); if (d.type === 'vase') this.talk('vase', ['我的青花瓷！！……下次叫人在下面接着。']); break; }
      case 'fuse': audio.play('fuse', this.pos(d.id)); { const o = this.it.get(d.id); if (o) o.fuse = this.time; } break;
      case 'boom': { const P = { x: d.x / 100, y: d.y / 100, z: d.z / 100 }; fx.explosion(P.x, P.y, P.z, d.r); audio.play('boom', P); this.shakeAt(P, 1.3); break; }
      case 'fling': { const p = this.pl.get(d.id); if (!p) break; p.flingT = 1; p.squash = 0.5; audio.play('fling', { x: p.x, y: p.y + 2, z: p.z }, { rate: 0.8 + d.c * 0.5, gain: 0.4 + d.c * 0.6 }); if (p.soil > 0.1 && !p.carry.length) fx.dirt(p.b.x, p.b.y, p.b.z, 0x9a6a3c, 14, 1.4); break; }
      case 'wedge': fx.dust(d.x, this.t.height(d.x, d.z) + 0.6, d.z, 22); audio.play('land', { x: d.x, y: 0, z: d.z }, { rate: 0.7 }); if (d.id === this.id) { this.mark('wedge'); this.kickCam(0.25); } break;
      case 'relay': { const P = this.pos(d.id); fx.stars(P.x, P.y, P.z); audio.play('mult', P, { rate: 1.3 }); this.pop(P, '接力！'); ui.feed(`${this.nameOf(d.by)} 空中接住了 ${this.nameOf(d.from)} 的货`); break; }
      case 'ramp': { const P = this.pos(d.id); if (!P) break; fx.stars(P.x, P.y, P.z, 6); audio.play('mult', P, { rate: 1.15 }); this.pop(P, '飞坡！'); break; }
      case 'bonk': { const P = this.pos(d.on), p = this.pl.get(d.on); if (!P || !p) break; fx.stars(P.x, P.y + 1.6, P.z, 12); audio.play('bonk', P); p.dizzy = 1.6; p.squash = -1; this.pop({ x: P.x, y: P.y + 1.5, z: P.z }, '砸头！'); if (d.on === this.id) { this.me.stun = 0.35; this.kickCam(0.7); fx.shake(0.4); } break; }
      case 'gulp': { const o = this.it.get(d.id); if (o) { o.st = 'eaten'; o.eatT = 0; o.ef = [...o.p]; o.buf.clear(); this.tongue = o; } this.gulpT = 0.32; break; }
      case 'yuck': ui.toast(d.type === 'dynamite' ? '蛤总：呸！辣！' : '蛤总：我不吃土！', { kind: 'bad' }); this.spitT = 1; audio.play('spit', this.hub3()); break;
      case 'sale': this.sale(d); break;
      case 'contract': { const c = CONTRACTS[d.id]; ui.banner('合同完成', `${c.text}  +¥${d.pay}`, { ms: 2400, tone: 'good' }); audio.play('contract'); break; }
      case 'spit': { const p = this.pl.get(d.id); this.spitT = 1; audio.play('spit', this.hub3()); const h = this.hub; fx.splash(h.x, h.y + 3, h.z, 14); if (p) { ui.feed(`蛤总把${p.name}吐了出来：估价 ¥1`); p.dizzy = 1; } if (d.id === this.id) { this.pop({ x: h.x, y: h.y + 6, z: h.z }, '退货！¥1'); this.talk('spit', ['我只收货，不收挖掘机！开进来的货一律半价。']); } break; }
      case 'grab': { const p = this.pl.get(d.id), q = this.pl.get(d.by); if (!p || !q) break; p.held = d.by; q.holds = d.id; p.carry.length = 0; audio.play('scoop', this.pos(d.id)); audio.play('wriggle', this.pos(d.id)); if (d.id === this.id) { this.epoch = Math.max(this.epoch, d.e || 0); this.wr = 0; this.charging = false; ui.toast(`你被${q.name}铲起来了！连按喇叭挣脱`, { kind: 'bad' }); } if (d.by === this.id) this.mark('grab'); break; }
      case 'ungrab': { const p = this.pl.get(d.id); if (!p) break; const q = this.pl.get(p.held); if (q) q.holds = 0; if (p.held === this.id) this.tg = null; p.held = 0; p.ox = p.v.group.position.x; if (d.thrown) { p.scare = 2; audio.play('scream', this.pos(d.id), { rate: 0.6, gain: 0.5 }); } break; }
      case 'flew': { const P = this.pos(d.id); if (P) this.pop({ x: P.x, y: P.y + 2, z: P.z }, `飞了 ${d.d} 米`); if (mine) audio.play('coin'); break; }
      case 'stun': { const p = this.pl.get(d.id); if (p) p.dizzy = 1; if (d.id === this.id) this.me.stun = d.t; break; }
      case 'honk': { const p = this.pl.get(d.id); if (!p) break; p.honkT = 1; audio.play('honk', { x: p.x, y: p.y + 2, z: p.z }, { rate: p.bot ? 1.5 : 0.8 + (d.id % 5) * 0.12 }); break; }
      case 'chat': { const p = this.pl.get(d.id); if (!p) break; p.chat = d.s; p.chatT = 3 + d.s.length * 0.08; audio.play('chat', this.pos(d.id), { gain: 0.6 }); if (!p.bot && !this.solo) ui.feed(`${p.name}：${d.s}`); break; }
      case 'look': { const p = this.pl.get(d.id); if (p) { p.name = d.name; p.color = d.color; p.hat = d.hat; p.v.setColor(d.color); p.v.setHat(d.hat); } break; }
      case 'hat': case 'gacha': { const p = this.pl.get(d.id); if (!p) break; p.hat = d.hat; p.v.setHat(d.hat); if (n === 'gacha') { const P = this.pos(d.id); fx.confetti(P.x, P.y + 2, P.z, 60); audio.play('gacha', P); ui.feed(`${p.name} 扭到了「${HATS[d.hat].name}」`); if (d.id === this.id) { profile.hat = d.hat; if (this.net.hello) this.net.hello.hat = d.hat; store.set('profile', profile); const s = ownedHats(); s.add(d.hat); store.set('hats', [...s]); ui.toast(`新帽子：${HATS[d.hat].name}`, { kind: 'good' }); } } break; }
      case 'buy': { audio.play('buy'); const nm = UPGRADES[d.id]?.name || '炸药'; ui.toast(`${this.nameOf(d.by)} 买了${nm}${d.lv ? ` ${'★'.repeat(d.lv)}` : ''}  -¥${d.cost}`, { kind: 'good', icon: d.id }); const s = this.hub.shop; fx.confetti(s.x, this.hub.y + 3, s.z, 40); this.mark('buy'); if (d.id === 'drill' && d.lv === 1) this.talk('drill1', this.team.ch < 2 ? [`好钻头。先凑够 ¥${this.team.gate}，底下那层橙色的就有好货了。`] : ['好钻头。黏土层在三米往下，橙色的那层，里面的东西贵得多。']); if (d.id === 'drill' && d.lv === 2) this.talk('drill2', ['连石头都能挖了？那下面……咳，没什么。你挖你的。']); break; }
      case 'deny': audio.play('deny'); ui.toast(d.why, { kind: 'bad' }); break;
      case 'bury': { const p = this.pl.get(d.id); if (!p) break; const P = this.pos(d.id); fx.dirt(P.x, P.y, P.z, 0x8a5a34, 30, 1); audio.play('bury', P); if (d.by) ui.feed(d.by === d.id ? `${p.name} 把自己埋了` : `${this.nameOf(d.by)} 活埋了 ${p.name}`); if (d.id === this.id) { ui.toast('你被埋了！狂按空格钻出来', { kind: 'bad' }); this.buried = true; } break; }
      case 'unbury': if (d.id === this.id) this.buried = false; { const P = this.pos(d.id); if (P) fx.dirt(P.x, P.y, P.z, 0x8a5a34, 24, 1.4); } break;
      case 'flat': { const p = this.pl.get(d.id), P = this.pos(d.id); if (!p) break; fx.dust(P.x, P.y - 1, P.z, 24); audio.play('splat', P, { rate: 0.7 }); this.shakeAt(P, 0.8); ui.feed(`${p.name} 被大金球压成了饼`); if (d.id === this.id) this.flat = true; break; }
      case 'unflat': if (d.id === this.id) this.flat = false; { const p = this.pl.get(d.id); if (p) { p.squash = 1; audio.play('boing', this.pos(d.id)); } } break;
      case 'splat': { const x = d.x / 100, y = d.y / 100, z = d.z / 100; fx.dirt(x, y, z, 0x8a5a34, 36, 1.4); fx.dust(x, y, z, 14); audio.play('bury', { x, y, z }, { rate: 1.2 }); break; }
      case 'hard': if (d.id === this.id || this.near(d.x / 100, d.z / 100, 30)) { const x = d.x / 100, z = d.z / 100, y = this.t.height(x, z); fx.sparks(x, y + 0.3, z, 10); audio.play('clang', { x, y, z }); if (d.id === this.id) { this.hardN = (this.hardN || 0) + 1; if (this.hardN === 4) ui.toast(d.m === 1 ? `黏土太硬了：去商店升级钻头（¥${this.team.price.drill}）` : '石头太硬了：钻头要再升一级', { kind: 'info', icon: 'drill' }); } } break;
      case 'tickle': { const x = d.x / 100, z = d.z / 100; this.tv.tickle(x, z); audio.play('giggle', { x, y: this.t.height(x, z), z }); fx.hearts(x, this.t.height(x, z) + 1, z, 5); this.shakeAt({ x, y: 0, z }, 0.35); this.gig = 1; break; }
      case 'reveal': this.onReveal(d); break;
      case 'thud': { const p = this.pl.get(d.id); if (p) { p.squash = -1; audio.play('land', this.pos(d.id)); fx.dust(p.x, p.y + 0.2, p.z, 10); } break; }
      case 'wave': { const x = d.x / 100, z = d.z / 100; fx.splash(x, 0.4, z, 30); audio.play('splash', { x, y: 0, z }); break; }
      case 'gold': audio.play('siren'); ui.banner('大金球出土！', '铲不动，推不动 —— 给它挖条路，让它滚进去', { ms: 4200, tone: 'gold' }); this.goldId = d.id; this.talk('gold', ['看见那个大金球没有？五吨。谁都搬不动。', '滚起来会粘东西，也会压扁挖掘机。路，你们自己修。']); break;
      case 'goldshake': audio.play('land', this.pos(d.id), { rate: 0.6 }); break;
      case 'stick': this.stick(d.id, d.g, d.d); audio.play('coin', this.pos(d.g)); break;
      case 'well': { const w = this.hub.well, y = this.hub.y + 3; this.wellT = 1; if (d.res === 'bomb') { audio.play('deny'); ui.toast('许愿井：祝你好运（扔回来一颗炸弹）', { kind: 'bad' }); } else if (d.res === 'lose') { audio.play('ribbit', null, { rate: 0.6 }); ui.toast('许愿井：心诚则灵。（没灵）', { kind: 'info' }); } else { audio.play(d.res === 'jackpot' ? 'chapter' : 'gacha'); fx.confetti(w.x, y, w.z, d.res === 'jackpot' ? 140 : 50); ui.toast(d.res === 'jackpot' ? '许愿井：大奖！闪光货！' : '许愿井：灵了！', { kind: 'good' }); } break; }
      case 'mole': audio.play('mole'); ui.toast('地鼠来了：看见移动的土包就追，别让它偷货', { kind: 'bad' }); this.talk('mole', ['地鼠！冒头的时候撞它、砸它、拿铲子拍它。打晕了还能卖钱。']); break;
      case 'moleup': { const o = this.mo.get(d.id); if (o) { fx.dirt(o.s[0], this.t.height(o.s[0], o.s[1]) + 0.4, o.s[1], 0x8a5a34, 18, 1); audio.play('mole', { x: o.s[0], y: 0, z: o.s[1] }); } break; }
      case 'steal': { const o = this.it.get(d.id); if (o) { o.st = 'stolen'; o.by = d.m; } break; }
      case 'stolen': ui.feed(`地鼠偷走了${ITEMS[d.type]?.name || '货'}`); audio.play('deny'); break;
      case 'molehit': { const o = this.mo.get(d.id); if (!o) break; o.hit = 1; const y = this.t.height(o.s[0], o.s[1]) + (o.king ? 3 : 1); fx.stars(o.s[0], y, o.s[1], 14); audio.play('mole_hit', { x: o.s[0], y, z: o.s[1] }, { rate: o.king ? 0.7 : 1 }); this.shakeAt({ x: o.s[0], y, z: o.s[1] }, 0.4); break; }
      case 'crave': { const it = ITEMS[d.type]; audio.play('ribbit'); this.gulpT = 0.3; if (this.said.crave) ui.toast(`蛤总嘴馋：想吃${it.name}，双倍价！`, { kind: 'good', icon: d.type }); else this.talk('crave', [`呱……突然好想吃${it.name}。一分钟内送来，我出双倍价！`]); break; }
      case 'king': audio.play('king_roar'); ui.banner('地鼠王', '冒头时砸它！重货、炸药、队友，都是弹药', { ms: 4200, tone: 'bad' }); fx.shake(0.8); break;
      case 'kingwarn': { const x = d.x / 100, z = d.z / 100, y = this.t.height(x, z); fx.ring(x, y + 0.2, z, 0xff4b2b, 3.6); fx.dirt(x, y, z, 0x8a5a34, 20, 0.8); audio.play('mole', { x, y, z }, { rate: 0.6 }); break; }
      case 'kingup': { const x = d.x / 100, z = d.z / 100, y = this.t.height(x, z); fx.dirt(x, y, z, 0x8a5a34, 60, 2); fx.ring(x, y, z, 0xffc26b, 6); audio.play('king_roar', { x, y, z }); this.shakeAt({ x, y, z }, 1); break; }
      case 'kingdive': { const x = d.x / 100, z = d.z / 100; fx.dirt(x, this.t.height(x, z), z, 0x8a5a34, 30, 1.2); break; }
      case 'kingdown': { const x = d.x / 100, z = d.z / 100, y = this.t.height(x, z); fx.explosion(x, y + 1, z, 4); fx.coins(x, y + 2, z, 50); fx.confetti(x, y + 3, z, 160); audio.play('boom'); audio.play('cash'); fx.shake(1); ui.banner('地鼠王被打飞了', `赏金 ¥${d.bounty}`, { ms: 3600, tone: 'good' }); break; }
      case 'chapter': this.chapter(d.ch); break;
      case 'veins': this.veins = d; break;
      case 'shift': this.veins = d.veins; break;
      case 'report': this.report(d); break;
      case 'inhale': audio.play('inhale'); audio.music(null); ui.banner('鲸……岛在吸气！', '要打喷嚏了：趁现在修好通往蛤总的路', { ms: 4200, tone: 'alert' }); this.talk('inhale', ['岛又要打喷嚏了！每次都会喷出一大堆宝贝，落地就往我这儿赶，双倍价！', '路修得越多，滚进来得越多！']); break;
      case 'sneeze': { const y = this.t.height(d.x, d.z); fx.sneeze(d.x, y + 1, d.z); audio.play('sneeze'); fx.shake(1.2); ui.banner('阿——嚏！！！', '宝贝雨 · 双倍价', { ms: 3000, tone: 'fever' }); this.blowT = 3; for (const p of this.pl.values()) p.scare = 2.5; break; }
      case 'jolt': fx.shake(1); audio.play('boom', null, { gain: 0.5, rate: 0.6 }); for (const p of this.pl.values()) p.scare = 1.5; break;
      case 'rescue': { const p = this.pl.get(d.id); if (p) { audio.play('spit', this.pos(d.id)); fx.dust(p.x, p.y + 1, p.z, 16); } break; }
      case 'tug': ui.banner('钩子松了！', '对着它按住左键挂绳，往外开！它瞪眼就松手', { ms: 5000, tone: 'chapter' }); audio.play('contract'); break;
      case 'hookwarn': audio.play('tension', { x: this.t.hook.x, y: 6, z: this.t.hook.z }); this.warnT = d.t; ui.banner('快松手！', '它要抖了', { ms: 1200, tone: 'alert' }); break;
      case 'hookshake': fx.shake(1.1); audio.play('whale', null, { rate: 1.4 }); this.tv.tickle(this.t.hook.x, this.t.hook.z); break;
      case 'hookpull': fx.shake(0.7); audio.play('snap'); audio.play('contract'); fx.dirt(this.t.hook.x, this.hook.group.position.y, this.t.hook.z, 0xff8fa3, 40, 1.6); ui.banner(`拔出来一截！ ${d.n}/3`, d.n === 2 ? '最后一下！' : '再来！', { ms: 2200, tone: 'good' }); break;
      case 'finale': this.finale(d); break;
    }
  }
  hub3() { return { x: this.hub.x, y: this.hub.y + 3, z: this.hub.z }; }
  near(x, z, r) { return H2(x - this.me.x, z - this.me.z) < r; }
  shakeAt(P, k) { const d = H2(P.x - this.me.x, P.z - this.me.z); if (d < 45) fx.shake(k * (1 - d / 45)); }
  kickCam(k) { this.kick = Math.min(1, this.kick + k); }
  pop(P, text) { const id = 'x' + (this.popN = ((this.popN || 0) + 1) % 12); (this.pops || (this.pops = new Map())).set(id, { x: P.x, y: P.y, z: P.z, text, t: 0 }); }
  mark(k) { this.stats[k] = (this.stats[k] || 0) + 1; this.hints[k] = (this.hints[k] || 0) + 1; if (this.hints[k] <= 3) store.set('hints', this.hints); }
  discover(o) {
    if (this.codex[o.type] || !ITEMS[o.type]) return;
    this.codex[o.type] = { n: 0, kg: 0, m: 0 }; store.set('codex', this.codex);
    ui.toast(`新发现：${o.def.name} —— ${o.def.desc}`, { kind: 'story' });
  }
  sale(d) {
    const h = this.hub, mine = d.by === this.id, def = ITEMS[d.type];
    fx.coins(h.x, h.y + 4, h.z, Math.min(50, 6 + (d.total / 14) | 0)); if (d.mult >= 3) fx.confetti(h.x, h.y + 5, h.z, 70); if (d.mult >= 5) { fx.shake(0.6); fx.ring(h.x, h.y + 1, h.z, 0xffd23e, 9); }
    audio.play('gulp', this.hub3()); audio.play('cash', null, { rate: clamp(0.9 + d.mult * 0.08, 0.9, 1.7) }); if (d.mult >= 2) for (let i = 0; i < Math.min(5, d.mult | 0); i++) setTimeout(() => audio.play('mult', null, { rate: 1 + i * 0.16 }), 90 * i);
    this.gulpT = 0.3; this.frogHappy = 1;
    const who = this.pl.get(d.by); if (who) { who.earned += d.total; who.happy = 2; }
    const c = this.codex[d.type] || (this.codex[d.type] = { n: 0, kg: 0, m: 0 });
    if (def && d.type !== 'gold') { c.n++; if (d.kg > c.kg) c.kg = d.kg; if (d.mult > c.m) c.m = d.mult; store.set('codex', this.codex); }
    const kn = d.s >= 1.45 ? '巨型' : ''; 
    ui.sale({ name: `${d.sh ? '闪光' : ''}${kn}${def?.name || ''} ${d.kg}kg`, base: d.base, mult: d.mult, total: d.total, tags: d.tags, by: who ? who.name : this.team.phase === 'fever' ? '鲸喷' : '滑道', engineers: d.eng.filter((e) => e.amt > 0).map((e) => ({ name: `${e.name}的路`, amt: e.amt })), shiny: !!d.sh, fever: !!d.fever, mine, small: !!d.app });
    if (d.chain >= 3) { ui.feed(`连锁 ${d.chain} 件！`); audio.play('mult', null, { rate: 1 + d.chain * 0.12 }); }
    if (mine) { this.mark('sold'); this.movedT = 0; }
    if (mine && this.stats.sold === 1) this.talk('first', [d.mult > 1.3 ? '呱！好手艺。花样越多，我给的倍率越高。' : '呱！收下了。扔得远、滚得久、有人接力，倍率更高。']);
  }
  onReveal(d) {
    env.revealWhale(true); const x = d.x / 100, z = d.z / 100; fx.shake(0.9); audio.play('whale');
    ui.reveal('……这块粉色的东西，在抖。'); 
    setTimeout(() => { if (G === this) this.talk('flesh', [`${this.nameOf(d.id)}，你挖到什么了？粉色的？还会动？`, '……我在这儿坐了三十年。我一直以为这是座岛。'], true); }, 3600);
  }
  chapter(ch) {
    const c = CHAPTERS[ch]; audio.play('chapter');
    ui.banner(c.title, { 2: '橙色的黏土层里有更贵的货 —— 但有人盯上了你们', 3: '岩石层解锁：越往下，越值钱，也越不对劲', 4: '它不是在生气，它是在疼', 5: '想挖多久挖多久' }[ch] || '', { ms: 4200, tone: 'chapter' });
    if (ch === 2) this.talk('ch2', ['干得不错！去商店把钻头升一级，挖下面那层橙色的。', '对了，那边有口许愿井，扔件货进去试试手气。亏了别找我。'], true);
    if (ch === 3) this.talk('ch3', ['地鼠王都让你们打跑了！', '再升一级钻头，去挖岩石层。挖到底看看……我也好奇，这岛底下到底是什么。'], true);
    if (ch === 5) { this.sky = 1; ui.ending({ rows: this.fin?.rows || [], stats: this.fin || {} }); }
  }
  finale(d) {
    this.fin = d.stats; this.cine = { t: 0, x: d.x, z: d.z }; fx.shake(1.2); audio.play('snap'); audio.play('whale');
    const y = this.hook.group.position.y; fx.explosion(d.x, y, d.z, 5); fx.confetti(d.x, y + 5, d.z, 200); this.hookFly = 0.01;
    ui.banner('拔出来了！！！', '', { ms: 3000, tone: 'good' });
    setTimeout(() => { if (G === this) ui.reveal('它不疼了。'); }, 3200);
    setTimeout(() => { if (G === this) this.talk('fly', ['等等……海怎么在往下掉？', '不对，是我们在往上飞！！！'], true); }, 7000);
  }
  report(d) {
    const T = this.team, left = Math.max(0, T.gate - T.earned);
    ui.report({ shift: d.shift, rows: d.rows.map((r) => ({ ...r, dug: r.dug })), next: T.gate ? (left > 0 ? `距离下一章还差 ¥${left}` : '下一章就要开始了') : '无尽模式：打破最贵一单' });
    ui.toast('地形被抖平了，蛤总也搬了家：新的班次，新的路', { kind: 'info' }); this.movedT = 12;
  }

  // ======== 操作 ========
  canAct() { const p = this.pl.get(this.id); return this.ready && p && !p.held && !this.buried && !this.flat && !this.paused; }
  press(b) {
    if (this.demo || !this.ready || this.paused) return;
    if (b === 'dig') {
      const h = this.hi; this.tg = h ? (h.k === 'h' ? ['h', 0] : [h.k, h.id]) : null; this.digHold = 0; this.tgT = 0;
    } else if (b === 'charge' && this.canAct()) { this.charging = true; this.charge = 0; this.full = false; }
  }
  unpress(b, cancel) {
    if (b === 'dig') this.tg = null;
    if (b === 'charge' && this.charging) {
      this.charging = false; const c = this.charge; this.charge = 0; if (cancel || !this.canAct()) return;
      const me = this.pl.get(this.id), d = flingDir(input.yaw, input.pitch); this.net.send({ t: 'fling', c, d }); this.mark('fling'); this.kickCam(0.2 + c * 0.4);
      if (!me.carry.length && !me.holds && this.my.soil > 0.2 && input.pitch < BLAST_PITCH && c > 0.4) { // 土火箭跳
        this.me.vy = Math.max(this.me.vy, 0) + 9 + 9 * c; this.me.vx -= d[0] * 6; this.me.vz -= d[2] * 6; this.me.ground = false; this.mark('rocket'); fx.dirt(this.me.x, this.me.y, this.me.z, 0x9a6a3c, 50, 2.2); fx.shake(0.5); audio.play('boom', this.me, { gain: 0.4, rate: 1.6 }); this.my.soil = 0;
      }
    }
  }
  key(c) {
    if (this.demo || !this.ready) return;
    if (c === 'Escape' || c === 'KeyP') { this.pause(!this.paused); return; }
    if (this.paused) return;
    if (c === 'KeyQ') { this.net.send({ t: 'honk' }); this.mark('honk'); if (this.pl.get(this.id)?.held) { this.wr = (this.wr || 0) + 1; audio.play('wriggle'); } }
    else if (c === 'KeyE') { if (this.shopOn) return; if (this.my.dyn > 0) { if (this.canAct()) { this.net.send({ t: 'dyn', d: flingDir(input.yaw, input.pitch) }); this.mark('dyn'); this.pl.get(this.id).flingT = 1; } } else { ui.toast('没有炸药了：去商店买', { kind: 'bad' }); audio.play('deny'); } }
    else if (c === 'KeyR') this.rescue();
    else if (c === 'Space' && this.buried) { this.net.send({ t: 'mash' }); audio.play('dig'); fx.dirt(this.me.x, this.me.y + 1, this.me.z, 0x8a5a34, 8, 0.8); }
    else if (c === 'Tab') { this.cx = !this.cx; this.showCodex(); }
    else if (/^Digit[1-7]$/.test(c)) { const n = +c[5]; if (this.shopOn) this.buy([...UPGRADE_IDS, 'dynamite', 'gacha'][n - 1]); else if (n <= 4) this.net.send({ t: 'quick', i: n - 1 }); }
  }
  buy(id) { this.net.send({ t: 'buy', id }); }
  rescue() { if (this.time - (this.rsT || -9) < 8) { ui.toast('蛤总的舌头还没歇过来', { kind: 'info' }); return; } this.rsT = this.time; this.net.send({ t: 'rescue' }); }
  pause(on) {
    if (this.demo || !this.ready || this.over) return; this.paused = on;
    if (this.net.local) { this.net.paused = on; if (on) { audio.stop?.('inhale'); audio.stop?.('siren'); } }
    if (on) { input.unlock(); input.reset(); input.enabled = false; ui.setMode('pause', this.room ? `${location.origin}${location.pathname}?room=${this.room}` : ''); }
    else { ui.setMode('play'); input.enabled = true; canvas.focus(); if (!input.touch) input.lock(); }
  }
  showCodex() {
    const T = this.team;
    ui.codex(this.cx, { entries: Object.keys(ITEMS).map((k) => { const c = this.codex[k]; return { type: k, name: ITEMS[k].name, desc: ITEMS[k].desc, found: !!c, count: c?.n || 0, bestKg: c?.kg || 0, bestMult: c?.m || 0 }; }), contracts: T.contract ? [{ text: CONTRACTS[T.contract].text, pay: T.cp }] : [], players: [...this.pl.values()].map((p) => ({ name: p.name, color: p.color, earned: p.earned, ping: p.id === this.id ? this.net.rtt || 0 : 0, bot: p.bot })) });
  }

  // ======== 每帧 ========
  frame(dt) {
    this.time += dt;
    this.net.update(dt); if (G !== this) return;
    if (!this.ready) return;
    const dt2 = this.paused && this.net.local ? 0 : dt;
    input.update(dt);
    this.tv.update(dt2, this.time, this.morph > 0); if (this.morph > 0) { this.morph -= dt; }
    if (this.treeT && (this.treeT -= dt) <= 0) { this.treeT = 0; this.tv.buildDeco(); }
    if (!this.demo && dt2) this.drive(dt2);
    this.players(dt2); this.items(dt2); this.moles(dt2); this.props(dt2);
    if (this.demo) this.demoCam(dt); else { this.camera(dt); this.target(); this.hud(dt); }
    env.update(dt, this.time, camera.position, this.look);
    env.whaleMood(this.itch, this.blowT > 0 ? 'sneeze' : this.team.phase === 'inhale' ? 'inhale' : this.warnT > 0 ? 'pain' : this.team.phase === 'finale' ? 'joy' : 'calm');
    fx.update(dt2); fx.applyShake(camera);
    audio.listener(camera.position.x, camera.position.y, camera.position.z, input.yaw);
  }

  drive(dt) {
    const me = this.me, mp = this.pl.get(this.id); if (!mp) return;
    const T = this.team, held = mp.held && this.pl.get(mp.held);
    me.speed = STATS.speed[T.up.engine]; me.jump = STATS.jump[T.up.spring];
    if (this.charging) { const c0 = this.charge; this.charge = Math.min(1, this.charge + dt / 0.85); if (this.charge >= 1 && c0 < 1) audio.play('charge_full'); if (!this.canAct()) { this.charging = false; this.charge = 0; } }
    const dig = input.dig && this.canAct() && !mp.holds, rope = dig && this.tg?.[0] === 'h' && T.hook?.[1];
    if (dig && this.tg?.[0] === 'p' && (this.tgT += dt) > 0.5) this.tg = null;   // 半秒还没举起来：抓不了，改挖土
    // 相机方向 → 世界方向
    const s = Math.sin(input.yaw), c = Math.cos(input.yaw), lock = !!held || this.buried || this.flat || this.cine;
    const mx = lock ? 0 : s * input.my - c * input.mx, mz = lock ? 0 : c * input.my + s * input.mx;
    let slow = 0; for (const id of mp.carry) { const o = this.it.get(id); if (o) slow = Math.max(slow, WEIGHT[o.def.w].slow); }
    if (mp.holds) slow = Math.max(slow, 0.35);
    // 连点时两下之间也算还在挖：斗不弹回去再砸下来，车速也不一顿一顿
    if (dig && !this.dgP) this.chain = this.dgT > 0; this.dgP = dig;
    if (dig && !this.tg) this.dgT = 0.26; else if (dig || this.charging || mp.flingT > 0.35 || mp.holds || !this.canAct()) this.dgT = 0; else this.dgT = Math.max(0, (this.dgT || 0) - dt);
    const D0 = mp.v.dig, free = !dig && !this.charging && mp.flingT <= 0.35 && !mp.holds && this.canAct();
    const work = this.dgT > 0 || (free && !D0.end && D0.w > 0.3 && D0.u > 0.02 && D0.u < 0.6), moving = H2(mx, mz) > 0.3, trench = work && moving && me.ground;
    if (trench && (dig || this.chain && this.dgT > 0)) { const sp = STATS.drill[T.up.drill][Math.min(3, this.my.mat || 0)]; slow = Math.max(slow, sp < 0.25 ? 1.15 : sp < 0.9 ? 0.75 : 0.5); }
    if (rope) slow = Math.max(slow, 0.9);
    if (held) { const a = held.v.bucketAnchor.getWorldPosition(_v); me.x = a.x; me.y = a.y - 0.3; me.z = a.z; me.vx = me.vy = me.vz = 0; Object.assign(this.prev, { x: me.x, y: me.y, z: me.z }); }
    const others = []; for (const p of this.pl.values()) if (p.id !== this.id && !p.held) others.push(p);
    this.acc = Math.min(this.acc + dt, TICK * 4);
    while (this.acc >= TICK) {
      this.acc -= TICK;
      this.prev.x = me.x; this.prev.y = me.y; this.prev.z = me.z;
      if (!held) {
        const e = stepVehicle(me, { mx, mz, aim: input.yaw, jump: input.jump && !lock, slow: Math.min(1.3, slow) }, TICK, this.t, others);
        if (e.jumped) { audio.play('jump', me); fx.dust(me.x, me.y + 0.2, me.z, 8); mp.squash = 0.9; this.mark('jump'); input.jumpEdge = false; }
        if (e.landed > 4) { mp.squash = -clamp(e.landed / 16, 0.3, 1); audio.play('land', me, { gain: clamp(e.landed / 18, 0.25, 1) }); fx.dust(me.x, me.y + 0.2, me.z, 6 + e.landed); if (e.landed > 11) { fx.shake(0.35); this.kickCam(0.4); } }
        if (rope) { const h = this.t.hook, dx = me.x - h.x, dz = me.z - h.z, d = H2(dx, dz); if (d > 14.5) { me.x = h.x + dx / d * 14.5; me.z = h.z + dz / d * 14.5; } }
      }
      this.bucket(TICK, dig || work, trench, rope, mx, mz);
      const fl = (dig ? F.DIG : 0) | (this.charging ? F.CHARGE : 0) | (me.ground ? F.GROUND : 0) | (me.float ? F.FLOAT : 0) | (me.claw > 0.8 ? F.CLAW : 0);
      const R = (v) => Math.round(v * 1000) / 1000;
      this.net.send({ t: 'p', e: this.epoch, a: R(input.yaw), i: R(input.pitch), f: fl, th: R(H2(mx, mz)), c: R(this.charge), g: this.tg, v: [me.x, me.y, me.z, me.vx, me.vy, me.vz, me.yaw].map(R), b: [this.b.x, this.b.y, this.b.z].map(R) });
    }
    const k = this.acc / TICK;
    mp.x = lerp(this.prev.x, me.x, k); mp.y = lerp(this.prev.y, me.y, k); mp.z = lerp(this.prev.z, me.z, k); mp.yaw = me.yaw; mp.aim = input.yaw;
    mp.sp = H2(me.vx, me.vz); mp.localF = (dig ? F.DIG : 0) | (this.charging ? F.CHARGE : 0) | (me.ground ? F.GROUND : 0) | (me.float ? F.FLOAT : 0) | (me.claw > 0.8 ? F.CLAW : 0); mp.localC = this.charge;
    mp.mode = rope || this.charging || mp.flingT > 0.35 ? '' : trench ? 'trench' : dig && this.tg || work && this.grab ? 'grab' : work ? 'dig' : '';
    // 挖掘的声光：只在斗齿啃土的那一段出，跟着动作一铲一铲来
    this.digT -= dt;
    if (work && !this.tg && !this.grab && this.digT <= 0) {
      const x = trench ? me.x + me.vx / (mp.sp || 1) * 2.8 : this.b.x, z = trench ? me.z + me.vz / (mp.sp || 1) * 2.8 : this.b.z, y = this.t.height(x, z), D = mp.v.dig;
      if ((trench || this.b.y - y < 1.4) && (D.w < 0.3 || (D.u > 0.1 && D.u < 0.58))) {
        this.digT = 0.11; const m = this.my.mat || 0; mp.digCol = [0x8a5a34, 0xd9854a, 0x8a90a6, 0xff8fa3][m];
        audio.play('dig', { x, y, z }, { rate: [1, 0.9, 1.25, 0.7][m], gain: 0.75 }); this.crumbs(mp, trench ? 5 : 3, trench ? 1 : 0.7, 0); this.mark('dig'); this.kickCam(0.02);
        if (trench) { fx.dust(x, y + 0.2, z, 2); this.trN = (this.trN || 0) + 0.2; if (this.trN > 2.2) { this.trN = 0; this.mark('trench'); } }   // 一铲里约一半时间在出声，所以每次按 0.2 秒算
      }
    }
    mp.b.x = this.b.x; mp.b.y = this.b.y; mp.b.z = this.b.z;
    audio.engine(this.id, { x: mp.x, y: mp.y, z: mp.z }, clamp(mp.sp / 12, 0, 1), dig ? 0.8 : this.charging ? 0.6 : 0.1);
  }

  bucket(dt, dig, trench, rope, mx, mz) {
    const me = this.me, b = this.b, s = Math.sin(input.yaw), c = Math.cos(input.yaw); let x, y, z, k = 13;
    const mp = this.pl.get(this.id); this.grab = false;
    if (this.charging) { const q = this.charge; x = me.x + s * (2.6 - q * 2.2); z = me.z + c * (2.6 - q * 2.2); y = me.y + 2.4 + q * 2.6; k = 16; }
    else if (mp.flingT > 0.35) { x = me.x + s * 5.2; z = me.z + c * 5.2; y = me.y + 3.6; k = 26; }
    else if (rope) { const h = this.t.hook, a = Math.atan2(h.x - me.x, h.z - me.z); x = me.x + Math.sin(a) * 4; z = me.z + Math.cos(a) * 4; y = me.y + 1.6; }
    else if (trench) { const l = H2(mx, mz) || 1; x = me.x + mx / l * 3.1; z = me.z + mz / l * 3.1; y = this.t.height(x, z) - 0.15; k = 20; }
    else if (dig) {
      let P = null; const T = this.tg;
      if (T?.[0] === 'i') { const o = this.it.get(T[1]); if (o && o.st === 'loose') P = { x: o.p[0], y: o.p[1] - 0.2, z: o.p[2] }; }
      else if (T?.[0] === 'p') { const q = this.pl.get(T[1]); if (q && !q.held) P = { x: q.x, y: q.y + 0.8, z: q.z }; }
      if (!P) { let bd = 5.5; for (const o of this.it.values()) if (o.st === 'loose' && o.m > 0 && ITEMS[o.type] && o.type !== 'gold' && this.time - (o.myT || -9) > 0.7) { const d = Math.hypot(o.p[0] - me.x, o.p[1] - me.y - 1.5, o.p[2] - me.z); if (d < bd && o.p[1] - this.t.height(o.p[0], o.p[2]) > o.r + 0.5) { bd = d; P = { x: o.p[0], y: o.p[1] - 0.3, z: o.p[2] }; } } if (P) { k = 24; this.grab = true; } }
      if (!P) { const A = this.aim; P = { x: A.x, z: A.z, y: null }; }
      let dx = P.x - me.x, dz = P.z - me.z, d = H2(dx, dz) || 1; const q = clamp(d, 2.3, REACH) / d; x = me.x + dx * q; z = me.z + dz * q;
      y = P.y !== null ? P.y : this.t.height(x, z) - 0.15;
    } else { x = me.x + s * 3.5; z = me.z + c * 3.5; y = me.y + 1.7 + clamp(input.pitch + 0.4, -0.5, 0.9) * 1.6 + (mp.sp > 1 ? Math.sin(this.time * 9) * 0.06 : 0); }
    if (y !== undefined) y = Math.max(y, this.t.height(x, z) - 0.35);
    const e = 1 - Math.exp(-dt * k); b.x += (x - b.x) * e; b.y += (y - b.y) * e; b.z += (z - b.z) * e;
    const dx = b.x - me.x, dz = b.z - me.z, d = H2(dx, dz); if (d > REACH + 0.6) { b.x = me.x + dx / d * (REACH + 0.6); b.z = me.z + dz / d * (REACH + 0.6); } b.y = clamp(b.y, me.y - 7, me.y + 7);
  }

  players(dt) {
    const rt = this.time + (this.off ?? 0) - (this.net.local ? 0.075 : 0.11), up = new V3();
    for (const p of this.pl.values()) {
      const mine = p.id === this.id, holder = p.held && this.pl.get(p.held);
      if (!mine) {
        if (p.buf.at(rt, p.s, 0b11000)) { const s = p.s; p.x = s[0]; p.y = s[1]; p.z = s[2]; p.yaw = s[3]; p.aim = s[4]; p.b.x = s[5]; p.b.y = s[6]; p.b.z = s[7]; p.sp = s[8]; }
        if ((p.f & F.GROUND) && !holder) { const g = support(this.t, p.x, p.z); p.y += clamp(g - p.y, -0.9, 0.9); }
        p.vx = 0;
      }
      const f = mine ? (p.f & ~(F.DIG | F.CHARGE | F.GROUND | F.FLOAT | F.CLAW)) | (p.localF || 0) : p.f;
      const G3 = p.v.group;
      if (p.bot && !this.demo) { const L = this.look, C = camera.position, ax = L.x - C.x, ay = L.y + 1.5 - C.y, az = L.z - C.z, l = Math.hypot(ax, ay, az) || 1, bx = p.x - C.x, by = p.y + 1.6 - C.y, bz = p.z - C.z, k = (bx * ax + by * ay + bz * az) / l, off = Math.hypot(bx - ax / l * k, by - ay / l * k, bz - az / l * k); G3.visible = !(k < l - 2.2 && k > -2 && off < 2.4) || !!p.holds || !!holder; }   // 小铲挡在镜头前就先隐身
      if (holder) { holder.v.bucketAnchor.getWorldPosition(_v); G3.position.set(_v.x, _v.y - 0.35, _v.z); G3.rotation.set(Math.sin(this.time * 9) * 0.25, G3.rotation.y + dt * 1.2, Math.cos(this.time * 7) * 0.3); if (!mine) { p.x = _v.x; p.y = _v.y - 0.35; p.z = _v.z; } }
      else { G3.position.set(p.x, f & F.BURIED ? this.t.height(p.x, p.z) : p.y, p.z); G3.rotation.set(0, 0, 0); }
      // 地面法线 → 车身倾斜
      if ((f & F.GROUND) && !holder) { const [gx, gz] = this.t.grad(p.x, p.z, 1.2); up.set(-gx, 1, -gz).normalize(); } else up.set(Math.sin(p.yaw) * 0.12, 1, Math.cos(p.yaw) * 0.12).normalize();
      const e = 1 - Math.exp(-dt * ((mine ? p.mode === 'trench' : f & F.TRENCH) ? 5 : 10)); p.up.x += (up.x - p.up.x) * e; p.up.y += (up.y - p.up.y) * e; p.up.z += (up.z - p.up.z) * e;
      p.flingT = Math.max(0, p.flingT - dt * 3.2); p.honkT = Math.max(0, p.honkT - dt * 3); p.dizzy = Math.max(0, p.dizzy - dt); p.happy = Math.max(0, p.happy - dt); p.scare = Math.max(0, (p.scare || 0) - dt);
      p.sqV += (-p.squash * 190 - p.sqV * 13) * dt; p.squash = clamp(p.squash + p.sqV * dt, -1, 1);
      const flat = !!(f & F.FLAT), buried = !!(f & F.BURIED), charge = mine ? p.localC || 0 : f & F.CHARGE ? p.charge : 0, air = !(f & (F.GROUND | F.FLOAT));
      const mood = p.dizzy > 0 || flat ? 'dizzy' : holder || p.scare > 0 && air ? 'scared' : charge > 0.1 || (f & (F.CLAW | F.ROPE)) ? 'strain' : p.happy > 0 ? 'happy' : 'normal';
      let mode = mine ? p.mode : !(f & F.DIG) || f & F.ROPE ? '' : f & F.TRENCH ? 'trench' : f & F.GRAB || p.b.y - this.t.height(p.b.x, p.b.z) > 2.6 ? 'grab' : 'dig';
      if (!mine) { // 别人连点时，两下之间也算还在挖（和自己的车一样）
        if (mode === 'dig' || mode === 'trench') { p.mL = mode; p.mT = 0.26; } else if (!mode && !(f & F.CHARGE) && p.flingT <= 0.35 && !p.holds && !holder && (p.mT = (p.mT || 0) - dt) > 0) mode = p.mL; else p.mT = 0;
      }
      p.v.update(dt, { yaw: p.yaw, aim: p.aim, bucket: p.b, up: p.up, speed: p.sp, digging: mode, held: mine ? input.dig : !!mode, ground: (x, z) => this.t.height(x, z), loaded: p.carry.length > 0, charge, fling: p.flingT, soil: p.carry.length ? 0 : mine ? this.my.soil : p.soil, mood, honk: p.honkT, squash: -p.squash, bucketScale: 1 + this.team.up.bucket * 0.11, flat, float: !!(f & F.FLOAT), buried, claw: !!(f & F.CLAW) });
      if (p.v.dig.cut) this.crumbs(p, 7, 1, 2);
      if (p.v.dig.dump) this.crumbs(p, 5, 0.45, 0, true);
      if (!mine && !this.demo) {
        const D = p.v.dig; if (D.w > 0.3 && D.u > 0.1 && D.u < 0.58 && this.time - (p.dgT || 0) > 0.13) { p.dgT = this.time; this.crumbs(p, 3, 0.7, 0); audio.play('dig', p.b, { gain: 0.45 }); }
        audio.engine(p.id, this.near(p.x, p.z, 40) ? { x: p.x, y: p.y, z: p.z } : null, clamp(p.sp / 12, 0, 1), f & F.DIG ? 0.7 : 0);
      }
      if (f & F.FLOAT && Math.random() < dt * 5) fx.splash(p.x, 0.2, p.z, 3);
      if (f & F.ROPE) { const h = this.hook.group.position; fx.rope('r' + p.id, { x: p.x, y: p.y + 1.6, z: p.z }, { x: h.x, y: h.y + 1.9, z: h.z }, this.strain || 0); p.roped = true; } else if (p.roped) { fx.rope('r' + p.id, null); p.roped = false; }
      if (!this.demo) {
        p.chatT -= dt; const S = this.screen(p.x, p.y + (holder ? 2.6 : 3.5), p.z), S2 = p.chatT > 0 ? this.screen(p.x, p.y + 4.4, p.z) : null;
        if (!mine && S && S.d < 90) ui.floatLabel('n' + p.id, S.x, S.y, p.f & F.AWAY ? `${p.name}（挂机）` : p.name, 'name'); else ui.floatLabel('n' + p.id, null);
        if (S2) ui.floatLabel('c' + p.id, S2.x, S2.y, p.chat, 'chat'); else ui.floatLabel('c' + p.id, null);
      }
    }
  }

  // 斗边掉的土渣；air=从半空的斗里甩出来
  crumbs(p, n, power, puffs, air) { if (!G || this.demo) return; p.v.bucketAnchor.getWorldPosition(_v); const y = this.t.height(_v.x, _v.z); fx.dirt(_v.x, air ? _v.y : y + 0.15, _v.z, p.digCol || 0x8a5a34, n, power, puffs); }

  items(dt) {
    const rt = this.time + (this.off ?? 0) - (this.net.local ? 0.075 : 0.11), out = this._o || (this._o = [0, 0, 0]);
    let rollN = 0;
    for (const o of this.it.values()) {
      const g = o.g, p = o.p; o.lp[0] = p[0]; o.lp[1] = p[1]; o.lp[2] = p[2];
      if (o.st === 'carried') {
        const q = this.pl.get(o.by); if (!q) continue; const i = Math.max(0, q.carry.indexOf(o.id));
        q.v.bucketAnchor.getWorldPosition(_v); o.carT = (o.carT || 0) + dt; const k = clamp(o.carT / 0.14, 0, 1);
        const oy = o.r * 0.55 + (i > 0 ? 0.55 * i : 0), ox = i ? Math.cos(i * 2.2) * 0.4 : 0, oz = i ? Math.sin(i * 2.2) * 0.4 : 0;
        p[0] = lerp(o.cf ? o.cf[0] : _v.x, _v.x + ox, k); p[1] = lerp(o.cf ? o.cf[1] : _v.y, _v.y + oy, k); p[2] = lerp(o.cf ? o.cf[2] : _v.z, _v.z + oz, k); o.m = 0; if (o.by === this.id) o.myT = this.time;
      } else if (o.st === 'eaten') {
        o.eatT += dt; const k = clamp(o.eatT / 0.28, 0, 1), m = this.frog.mouth.getWorldPosition(_v), e = o.ef; p[0] = lerp(e[0], m.x, k * k); p[1] = lerp(e[1], m.y, k * k) + Math.sin(k * 3.14) * 0.8; p[2] = lerp(e[2], m.z, k * k); g.scale.setScalar((ITEMS[o.type] ? o.r : 1) * (1 - k * 0.5));
      } else if (o.st === 'stuck') {
        const G2 = this.it.get(o.by); if (!G2 || !o.dir) continue; _v.copy(o.dir).applyQuaternion(G2.g.quaternion).multiplyScalar(G2.r + o.r * 0.45); p[0] = G2.p[0] + _v.x; p[1] = G2.p[1] + _v.y; p[2] = G2.p[2] + _v.z;
      } else if (o.st === 'stolen') { const m = this.mo.get(o.by); if (m) { p[0] = m.s[0]; p[2] = m.s[1]; p[1] = this.t.height(p[0], p[2]) + 1.7 * m.s[3] - (1 - m.s[3]) * 1.2; } }
      else if (o.buf.at(rt, out, 0)) {
        p[0] = out[0]; p[1] = out[1]; p[2] = out[2];
        if (o.fromT > 0) { o.fromT -= dt; const k = clamp(o.fromT / 0.16, 0, 1); if (o.from) { p[0] = lerp(p[0], o.from[0], k); p[1] = lerp(p[1], o.from[1], k); p[2] = lerp(p[2], o.from[2], k); } }
        const gy = this.t.height(p[0], p[2]) + o.r * 0.82; if (p[1] < gy) p[1] = gy;
      }
      g.position.set(p[0], p[1], p[2]);
      const dx = p[0] - o.lp[0], dy = p[1] - o.lp[1], dz = p[2] - o.lp[2], dh = H2(dx, dz), sp = dt > 0 ? Math.hypot(dx, dy, dz) / dt : 0; o.sp += (Math.min(sp, 50) - o.sp) * Math.min(1, dt * 12);
      if (o.st === 'loose' && dh > 0.0006 && o.def.roll > 0.03 && o.type !== 'ufo') { _ax.set(dz / dh, 0, -dx / dh); _q.setFromAxisAngle(_ax, Math.min(0.6, dh / o.r)); g.quaternion.premultiply(_q); }
      else if (o.st === 'carried' || o.type === 'ufo') { _q.set(0, 0, 0, 1); g.quaternion.slerp(_q, Math.min(1, dt * 6)); if (o.type === 'ufo') g.rotateY(dt * 2); }
      else if ((o.type === 'radish' || o.type === 'mole') && o.sp > 2) { _q.setFromAxisAngle(_ax.set(0, 1, 0), Math.atan2(dx, dz)); g.quaternion.slerp(_q, Math.min(1, dt * 10)); }
      if ((o.type === 'radish' || o.type === 'mole') && o.st === 'loose' && o.sp > 2) { _q.setFromAxisAngle(_ax.set(0, 1, 0), Math.atan2(dx, dz)); g.quaternion.copy(_q); }
      g.userData.animate?.(this.time, o.sp);
      if (o.dyn) o.dyn.update(dt, clamp(1 - (this.time - o.fuse) / K.DYNAMITE.fuse, 0, 1));
      else if (o.fuse) { const k = (this.time - o.fuse) * 14; g.scale.setScalar(o.r * (1 + Math.max(0, Math.sin(k)) * 0.16)); if (Math.random() < dt * 30) fx.sparks(p[0], p[1] + o.r, p[2], 2); }
      if (o.sh && o.st !== 'eaten' && Math.random() < dt * 3) fx.stars(p[0], p[1] + o.r, p[2], 1);
      const live = o.st === 'loose' && o.m > 1.04 && this.time - (o.mT || 0) < 0.4;
      if (o.st === 'loose' && o.sp > 7) fx.trail(o.id, p[0], p[1], p[2], o.m >= 5 ? 0xff4b2b : o.m >= 3 ? 0xff9a1f : o.m >= 1.8 ? 0xffe14a : 0xffffff, o.r * 0.6);
      if (live) { const S = this.screen(p[0], p[1] + o.r + 0.7, p[2]); if (S) { ui.floatLabel('m' + o.id, S.x, S.y, '×' + o.m.toFixed(1), 'mult'); const n = Math.floor(o.m * 2); if (n > (o.mn || 2)) audio.play('mult', this.pos(o.id), { rate: 0.8 + n * 0.09, gain: 0.5 }); o.mn = n; } else ui.floatLabel('m' + o.id, null); o.lab = true; } else if (o.lab) { ui.floatLabel('m' + o.id, null); o.lab = false; o.mn = 0; }
      if ((o.def.w === 'H' || o.def.w === 'X' || o.type === 'melon') && o.st === 'loose' && o.sp > 1.5 && p[1] - this.t.height(p[0], p[2]) < o.r + 0.4 && rollN < 4) { rollN++; o.rl = true; audio.rolling(o.id, { x: p[0], y: p[1], z: p[2] }, o.sp, o.def.w === 'X' ? 1 : 0.45); if (Math.random() < dt * o.sp) fx.dust(p[0], p[1] - o.r * 0.8, p[2], 1); if (o.type === 'gold') this.shakeAt({ x: p[0], y: 0, z: p[2] }, Math.min(0.12, o.sp * 0.02)); } else if (o.rl) { o.rl = false; audio.rolling(o.id, null); }
      if (o.beacon) fx.beacon('gold', p[0], p[1], p[2], 0xffd23e);
    }
  }

  moles(dt) {
    const rt = this.time + (this.off ?? 0) - 0.1;
    for (const o of this.mo.values()) {
      if (!o.buf.at(rt, o.s, 0b100)) continue; const [x, z, yaw, up] = o.s, y = this.t.height(x, z); o.hit = Math.max(0, o.hit - dt * 2.5);
      o.v.group.position.set(x, y, z); o.v.group.rotation.y = yaw; o.v.update(dt, { up, stunned: false, carrying: !!o.carry, hit: o.hit });
      if (up < 0.5) { o.dT -= dt; if (o.dT < 0) { o.dT = 0.07; fx.dirt(x, y + 0.2, z, 0x8a5a34, o.king ? 7 : 3, o.king ? 0.9 : 0.5); } }
    }
  }

  props(dt) {
    const h = this.hub, m = this.frog.mouth.getWorldPosition(_w); let look = null, bd = 34, open = 0.15;
    for (const o of this.it.values()) if (o.st === 'loose' && ITEMS[o.type] && o.sp > 1.5) { const d = H2(o.p[0] - h.x, o.p[2] - h.z); if (d < bd) { bd = d; look = { x: o.p[0], y: o.p[1], z: o.p[2] }; } }
    if (look) open = clamp(1.25 - bd / 22, 0.2, 1);
    if (!look && !this.demo && H2(this.me.x - h.x, this.me.z - h.z) < 26) look = { x: this.me.x, y: this.me.y + 1.5, z: this.me.z };
    const mp = this.pl.get(this.id); if (this.charging && mp?.carry.length) open = 1;
    this.gulpT = Math.max(0, (this.gulpT || 0) - dt); this.spitT = Math.max(0, (this.spitT || 0) - dt * 2); this.frogHappy = Math.max(0, (this.frogHappy || 0) - dt * 0.7);
    const T = this.tongue, tg = T && T.st === 'eaten' && this.it.has(T.id) ? { x: T.p[0], y: T.p[1], z: T.p[2] } : null; if (!tg) this.tongue = null;
    if (this.frogHop > 0) { this.frogHop = Math.max(0, this.frogHop - dt * 1.1); this.frog.group.position.y = h.y + Math.sin(this.frogHop * Math.PI) * 9; if (!this.frogHop) { audio.play('land', this.hub3(), { rate: 0.6 }); fx.dust(h.x, h.y + 0.5, h.z, 30); fx.shake(0.4); audio.play('ribbit', this.hub3()); } }
    this.frog.update(dt, { mouthOpen: tg ? 1 : this.gulpT > 0 ? 0 : open, lookAt: look, happy: this.frogHappy, spit: this.spitT, tongue: tg });
    this.wellT = Math.max(0, (this.wellT || 0) - dt * 0.7); this.well.update(dt, { busy: this.wellT }); this.well.group.visible = this.team.ch >= 2;
    const hk = this.team.hook, inh = this.team.phase === 'inhale' ? clamp(1 - (this.team.pt - (this.time - this.phaseAt)) / K.SHIFT.inhale, 0, 1) : 0;
    this.blowT = Math.max(0, (this.blowT || 0) - dt); this.blow.update(dt, { inhale: inh, blow: clamp(this.blowT, 0, 1) }); this.warnT = Math.max(0, (this.warnT || 0) - dt); this.gig = Math.max(0, (this.gig || 0) - dt);
    if (!this.demo && this.team.phase === 'dig' && Math.random() < dt * (0.2 + this.itch * 2)) fx.steam(this.t.blow.x, this.blow.group.position.y + 1.6, this.t.blow.z);
    this.hook.update(dt, { reveal: hk ? hk[0] : 0, strain: hk ? clamp(hk[5] + (this.warnT > 0 ? 0.6 : 0), 0, 1) : 0 });
    const HG = this.hook.group, hy = this.t.height(HG.position.x, HG.position.z, this.t.h0);
    if (this.hookFly) { this.hookFly += dt; const q = this.hookFly; HG.position.y += (26 - q * 9) * dt; HG.position.x += 9 * dt; HG.rotation.z -= dt * 1.7; if (q > 5) { HG.visible = false; this.hookFly = 0; this.hookGone = true; } }
    else if (this.team.ch >= 5) HG.visible = false; else HG.position.y = hy + (hk ? hk[3] * 1.4 + hk[2] * 1.1 : 0);
    // 结局：整座岛起飞
    const goal = this.team.ch >= 5 ? 1 : this.cine && this.cine.t > 6 ? clamp((this.cine.t - 6) / 9, 0, 1) : 0; if (Math.abs(goal - (this.skyP || 0)) > 0.001) { this.skyP = goal; env.sky(goal * goal * (3 - 2 * goal)); }
    if (this.cine) { this.cine.t += dt; if (this.cine.t > 6 && this.cine.t < 15) { fx.shake(dt * 1.2); if (Math.random() < dt * 8) fx.dust(this.me.x + (Math.random() - 0.5) * 30, this.t.height(this.me.x, this.me.z) + 1, this.me.z + (Math.random() - 0.5) * 30, 5); } if (this.cine.t > 15.5) this.cine = null; }
    const rem = this.team.pt - (this.time - this.phaseAt); this.itch += ((this.team.phase === 'inhale' ? 1 : this.team.phase === 'fever' ? 0.2 : this.team.itch) - this.itch) * Math.min(1, dt * 3); this.phaseLeft = Math.max(0, rem);
    // 矿脉冒泡
    const tier = 1 + this.team.up.drill;
    if (!this.demo) { const seen = this._vs || (this._vs = new Set()); const cur = new Set(); for (const [id, x, z, tr] of this.veins) { cur.add(id); fx.bubbles('v' + id, x, this.t.height(x, z), z, tr > tier ? 0x8a90a6 : tr === 1 ? 0xffc24a : tr === 2 ? 0xff7a3c : 0x7ab8ff); } for (const id of seen) if (!cur.has(id)) { fx.bubbles('v' + id, null); seen.delete(id); } for (const id of cur) seen.add(id); }
    if (this.team.phase === 'hook') { const p = HG.position; fx.beacon('hook', p.x, p.y + 1, p.z, 0xff6f8b); this.hb = true; } else if (this.hb) { fx.beacon('hook', 0, 0, null); this.hb = false; }
    if (this.pops) for (const [id, q] of this.pops) { q.t += dt; const S = q.t < 1.1 ? this.screen(q.x, q.y + 1 + q.t * 2.2, q.z) : null; if (S) ui.floatLabel(id, S.x, S.y, q.text, 'mult'); else { ui.floatLabel(id, null); if (q.t >= 1.1) this.pops.delete(id); } }
  }

  camera(dt) {
    const mp = this.pl.get(this.id), g = mp.v.group.position, T = this.t; if (!mp) return;
    this.kick *= Math.exp(-dt * 7);
    const s = Math.sin(input.yaw), c = Math.cos(input.yaw), cp = Math.cos(input.pitch), sp = Math.sin(input.pitch);
    const lag = 1 - Math.exp(-dt * (this.camLag > 0 ? 6 : 22)); this.camLag = Math.max(0, (this.camLag || 0) - dt);
    this.look.x += (g.x - this.look.x) * lag; this.look.y += (g.y - this.look.y) * (1 - Math.exp(-dt * 12)); this.look.z += (g.z - this.look.z) * lag;
    if (H2(g.x - this.look.x, g.z - this.look.z) > 25) { this.look.x = g.x; this.look.y = g.y; this.look.z = g.z; }
    this.so = (this.so ?? 0.9) + (0.9 + this.charge * (innerWidth < innerHeight ? 0.9 : 1.8) - (this.so ?? 0.9)) * (1 - Math.exp(-dt * 6)); const so = this.so, px = this.look.x - c * so, py = this.look.y + 3.7, pz = this.look.z + s * so;   // 蓄力时往旁边让，别让铲斗挡住蛤总
    let want = 10.5 + clamp(mp.sp - 9, 0, 12) * 0.22 + (mp.held ? 4 : 0) + (this.me.y - T.height(this.me.x, this.me.z) > 6 ? 5 : 0) - this.charge * 1.6; if (innerWidth < innerHeight) want *= 1.25;
    // 地形遮挡：缩短并抬高
    let d = want; for (let q = 1.5; q <= want; q += 0.5) if (py - sp * q < T.height(px - s * cp * q, pz - c * cp * q) + 0.55) { d = Math.max(2.2, q - 0.5); break; }
    this.camD += (d - this.camD) * (d < this.camD ? 1 - Math.exp(-dt * 24) : 1 - Math.exp(-dt * 3.5));
    let x = px - s * cp * this.camD, y = py - sp * this.camD, z = pz - c * cp * this.camD; y = Math.max(y, T.height(x, z) + 0.7);
    if (this.cine) { const k = clamp(this.cine.t / 3, 0, 1) * clamp((15.5 - this.cine.t) / 1.5, 0, 1), a = input.yaw + 3.4 + this.cine.t * 0.05, R = 24 + this.cine.t * 3.4, e = k * k * (3 - 2 * k); x = lerp(x, this.look.x + Math.sin(a) * R, e); y = lerp(y, this.look.y + 16 + this.cine.t * 1.2, e); z = lerp(z, this.look.z + Math.cos(a) * R, e); camera.position.set(x, y, z); _v.set(px + s * cp, py + sp, pz + c * cp); _w.set(lerp(x + s * cp, this.look.x, e), lerp(y + sp, this.look.y + 3, e), lerp(z + c * cp, this.look.z, e)); camera.lookAt(_w); }
    else { camera.position.set(x, y, z); camera.lookAt(x + s * cp, y + sp - this.kick * 0.03, z + c * cp); }
    const fov = (innerWidth < innerHeight ? 74 : 62) + clamp(mp.sp - 9, 0, 14) * 0.7 - this.charge * 5 + this.kick * 2; if (Math.abs(fov - camera.fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 9); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    // 准星落点
    const from = Math.max(2, this.camD * 0.72), hit = raycast(T, x + s * cp * from, y + sp * from, z + c * cp * from, s * cp, sp, c * cp, 60, 0.4), D = hit < 0 ? 26 : hit + from;
    this.aim = { x: x + s * cp * D, y: y + sp * D, z: z + c * cp * D, hit: hit >= 0 };
    this.ray = { x, y, z, dx: s * cp, dy: sp, dz: c * cp };
  }

  target() {
    const me = this.me, R = this.ray, mp = this.pl.get(this.id); let best = null, bs = 0; const T = this.team;
    const test = (x, y, z, r, k, id) => { const vx = x - R.x, vy = y - R.y, vz = z - R.z, al = vx * R.dx + vy * R.dy + vz * R.dz; if (al < 2) return; const px = vx - R.dx * al, py = vy - R.dy * al, pz = vz - R.dz * al, s = Math.hypot(px, py, pz) - r + (k === 'p' ? 0.25 : 0); if (s < bs) { bs = s; best = { k, id, x, y, z, r }; } };
    if (!mp.holds && !mp.held) {
      if (T.phase === 'hook' && T.hook?.[1]) { const h = this.hook.group.position, d = H2(h.x - me.x, h.z - me.z); if (d < 17) { bs = 2.6; test(h.x, h.y + 1.6, h.z, 0, 'h', 0); if (!best) { const ang = Math.abs(angDiff(input.yaw, Math.atan2(h.x - me.x, h.z - me.z))); if (ang < 0.5) best = { k: 'h', id: 0, x: h.x, y: h.y, z: h.z, r: 2 }; } } }
      if (!best) { bs = 0.75; const A = this.aim; for (const o of this.it.values()) { if (o.st !== 'loose' || !ITEMS[o.type] || o.type === 'gold') continue; const d = H2(o.p[0] - me.x, o.p[2] - me.z); if (d > REACH + 1.6 || Math.abs(o.p[1] - me.y) > 7) continue; test(o.p[0], o.p[1], o.p[2], o.r, 'i', o.id); if (H2(o.p[0] - A.x, o.p[2] - A.z) < o.r + 0.7 && Math.abs(o.p[1] - A.y) < 2) { const s = H2(o.p[0] - A.x, o.p[2] - A.z) - o.r; if (s < bs) { bs = s; best = { k: 'i', id: o.id, x: o.p[0], y: o.p[1], z: o.p[2], r: o.r }; } } } }
      if (!best && !mp.carry.length) { bs = 0.5; for (const p of this.pl.values()) if (p.id !== this.id && !p.held && H2(p.x - me.x, p.z - me.z) < REACH + 1.8) test(p.x, p.y + 1.2, p.z, 1.5, 'p', p.id); }
    }
    this.hi = best;
    const kind = best ? (best.k === 'i' ? 'item' : best.k === 'p' ? 'player' : 'rope') : this.aim.hit && H2(this.aim.x - me.x, this.aim.z - me.z) < REACH + 2.5 ? 'dig' : 'far';
    ui.setCrosshair(this.cine || this.paused ? 'none' : kind, this.charging ? this.charge : 0);
    // 高亮
    if (best && best.k !== 'h' && !input.dig) { this.hlT = (this.hlT || 0) - 1; if (this.hlT < 0) { this.hlT = 26; fx.ring(best.x, best.y - best.r * 0.6, best.z, best.k === 'i' ? 0xffe14a : 0x7ad8ff, best.r * 1.7); } }
    // 抛物线
    let pts = null, land = null;
    if (this.charging) {
      const b = this.b, y = Math.max(b.y + 0.5, this.t.height(b.x, b.z) + 0.9), d = flingDir(input.yaw, input.pitch), arm = T.up.arm; let v = 0, grav = 1;
      if (mp.holds) { v = this.charge < TAP ? 0 : PLAYER_V * (0.4 + 0.6 * this.charge) * STATS.arm[arm]; } else if (mp.carry.length) { const o = this.it.get(mp.carry[0]); if (o) { v = this.charge < TAP ? 0 : flingSpeed(o.def.w, this.charge, arm); grav = o.def.grav || 1; } } else if (this.my.soil > 0.05 && this.charge >= 0.3 && input.pitch > BLAST_PITCH) v = CLOD_V * STATS.arm[arm] * (0.3 + 0.7 * this.charge);
      if (v) { pts = arcPoints(this.t, b.x, y, b.z, d[0] * v, d[1] * v, d[2] * v, grav, this._arc || (this._arc = [])); const e = pts[pts.length - 1]; const hit = H2(e[0] - this.hub.x, e[2] - this.hub.z) < K.DISH_R; land = { x: e[0], y: e[1], z: e[2], hit, color: hit ? 0x3ccf6d : 0xffb800 }; }
    }
    fx.arc(pts, land);
  }

  screen(x, y, z) { if (this.cine) return null; _w.set(x, y, z); const d = _w.distanceTo(camera.position); _w.project(camera); if (_w.z > 1 || _w.x < -1.1 || _w.x > 1.1 || _w.y < -1.1 || _w.y > 1.1) return null; return { x: (_w.x * 0.5 + 0.5) * innerWidth, y: (-_w.y * 0.5 + 0.5) * innerHeight, d }; }

  hud(dt) {
    // 雷达
    const me = this.me, T = this.team, mp = this.pl.get(this.id); let r = this.my.radar, lab = null; const far = H2(this.hub.x - me.x, this.hub.z - me.z); if (this.movedT > 0 && !this.paused) this.movedT -= dt;
    if (T.phase === 'hook') { r = [this.t.hook.x, this.t.hook.z, 3, 0]; lab = '鱼钩'; }
    else if (T.phase === 'boss') { r = null; for (const o of this.mo.values()) if (o.king) { r = [o.s[0], o.s[1], 2, 0]; lab = '地鼠王'; } }
    else if (mp.carry.length && far > 16 && !(r && r[3] && this.my.slots < this.my.max && (this.hints.fling || 0) >= 2)) { r = [this.hub.x, this.hub.z, 1, 0]; lab = FROG; }   // 有货：指回蛤总（脚下就有矿时先让人装满）
    else if (this.movedT > 0) { r = [this.hub.x, this.hub.z, 1, 0]; lab = '蛤总搬到这儿了'; }
    if (r && !this.cine) {
      const dx = r[0] - me.x, dz = r[1] - me.z, d = H2(dx, dz); ui.setRadar({ dist: d, ang: -angDiff(input.yaw, Math.atan2(dx, dz)), tier: r[2], label: lab || (r[3] && d < 3 ? '就在脚下！' : K.TIER_NAME[r[2]]) });
      this.bpT = (this.bpT || 0) - dt; if (this.bpT < 0 && d < 24) { this.bpT = clamp(d / 16, 0.12, 1.5); if (!lab && !mp.carry.length && !this.charging) audio.play('beep', null, { gain: 0.25 + 0.3 * (1 - d / 24), rate: 1.5 - d / 40 }); }
    } else ui.setRadar(null);
    if ((this.hudT -= dt) > 0) return; this.hudT = 0.1;
    if (this.solo && this.time - (this.svT || 0) > 8) { this.svT = this.time; this.saveGame(); }
    const near = !mp.held && H2(me.x - this.hub.shop.x, me.z - this.hub.shop.z) < this.hub.shop.r + 0.8;
    this.shopOn = near && !this.cine;
    ui.setShop(this.shopOn ? { near: true, money: T.money, tips: this.my.tips, items: [...UPGRADE_IDS.map((id) => { const lv = T.up[id], c = T.price[id]; return { id, name: UPGRADES[id].name, desc: UPGRADES[id].desc[Math.min(lv, 2)], cost: c, level: lv, max: 3, afford: c >= 0 && T.money >= c }; }), { id: 'dynamite', name: '炸药', desc: `随身最多 ${K.DYNAMITE.max} 根`, cost: T.dynPrice, level: this.my.dyn, max: K.DYNAMITE.max, afford: T.money >= T.dynPrice && this.my.dyn < K.DYNAMITE.max }, { id: 'gacha', name: '帽子扭蛋', desc: '用你的小费', cost: K.GACHA_COST, level: 0, max: 0, afford: this.my.tips >= K.GACHA_COST }] } : null);
    if (this.shopOn) this.mark('shop');
    const H = T.hook, ch = CHAPTERS[T.ch]; let goal = ch.goal.replace('{gate}', T.gate.toLocaleString()), earned = T.earned, gate = T.gate;
    if (T.ch === 2 && T.earned >= T.gate && T.up.drill < 1) goal = '去商店升级钻头，引地鼠王出来'; if (T.ch === 3 && !T.skin && T.up.drill >= 2) goal = `累计 ¥${T.gate.toLocaleString()}，并且挖到最底下看看`; if (T.ch === 3 && T.up.drill < 2 && T.earned >= T.gate) goal = '升级钻头，挖穿岩石层';
    if (T.phase === 'boss') { goal = '打倒地鼠王！'; if (T.king) { earned = T.king[1] - T.king[0]; gate = T.king[1]; } }
    if (H) { if (!H[1]) { goal = '把鱼钩周围的土挖开'; earned = Math.round(H[0] * 100); gate = 100; } else { goal = `对着鱼钩按住左键，往外开！（${H[3]}/3）`; earned = Math.round(H[2] * 100); gate = 100; } }
    if (T.phase === 'finale') { goal = '……它不疼了'; gate = 0; }
    if (T.ch === 5) { goal = `最贵一单 ¥${T.best.toLocaleString()}${T.bestName ? `（${T.bestName}）` : ''}`; gate = 0; }
    const phase = T.phase === 'dig' && T.ch === 5 ? 'sky' : T.phase;
    ui.setHud({ money: T.money, earned, gate, chapterTitle: ch.title, goal, contract: T.contract ? { text: CONTRACTS[T.contract].text, pay: T.cp, prog: T.ct / K.CONTRACT_T } : null, crave: T.crave ? { type: T.crave[0], text: `蛤总想吃${ITEMS[T.crave[0]].name}`, prog: T.crave[1] / K.CRAVE.t, mult: K.CRAVE.mult } : null, itch: this.itch, phase, phaseTime: this.phaseLeft, tips: this.my.tips, dynamite: this.my.dyn, upgrades: T.up, soil: mp.carry.length ? 0 : this.my.soil, slots: { used: this.my.slots, max: this.my.max }, carry: mp.carry.map((id) => this.it.get(id)).filter(Boolean).map((o) => ({ name: (o.sh ? '闪光' : '') + o.def.name, value: itemValue(o.type, o.s) * (o.sh ? 3 : 1), weight: WEIGHT[o.def.w].name })), held: !!mp.held, wriggle: this.wr || 0, buried: !!this.buried });
    this.hintTick(mp, near);
  }

  // 一次只教一件事；做成两次后永久不再出现
  hintTick(mp, near) {
    const n = (k) => this.hints[k] || 0, me = this.me; let h = null; const T = this.team;
    const o = mp.carry.length ? this.it.get(mp.carry[0]) : null, far = H2(this.hub.x - me.x, this.hub.z - me.z);
    let near0 = null;
    if (n('scoop') < 1) { // 盯住一个目标不换；开场优先小黄鸭，别让新手去追萝卜精
      const okI = (q) => q && q.st === 'loose' && H2(q.p[0] - me.x, q.p[2] - me.z) < 32; near0 = this.it.get(this.h0); let nd = 1e9;
      if (!okI(near0)) { near0 = null; for (const q of this.it.values()) if (okI(q) && ITEMS[q.type] && !q.def.critter && WEIGHT[q.def.w].size < 3) { const d = H2(q.p[0] - me.x, q.p[2] - me.z) - (q.type === 'duck' ? 40 : 0); if (d < nd) { nd = d; near0 = q; } } this.h0 = near0?.id; }
    }
    const hs = this.hs || (this.hs = {}), fresh = (k, s) => (hs[k] || 0) < s;   // 一条提示挂太久就让位给后面的
    if (this.time < 3 || this.cine) h = null;
    else if (mp.held) h = ['held', '连按喇叭挣脱', ['Q']];
    else if (this.buried) h = ['bur', '狂按空格钻出来', ['Space']];
    else if (T.phase === 'hook' && T.hook?.[1] && !mp.roped) h = ['rope', '靠近鱼钩，按住左键挂绳，再往外开', ['LMB', 'S']];
    else if (T.phase !== 'dig' && T.phase !== 'fever') h = null;
    else if (n('scoop') < 1) h = this.hi?.k === 'i' ? ['s1', '按住左键：铲起来', ['LMB']] : near0 ? ['s0' + near0.type, `开到${near0.def.name}旁边，用准星对准它`, ['W', 'A', 'S', 'D']] : ['s2', '跟着指针走到冒泡的地方，按住左键往下挖', ['LMB']];
    else if (o && n('fling') < 2) h = o.def.w === 'H' ? ['f2', '太重了扔不远：放进滑道里让它滚，或者运到凹盘边倒进去', ['RMB']] : far > 24 ? ['f0', '开近一点，对着蛤总', ['W']] : ['f1', '按住右键蓄力，松开抛出去；抬高镜头扔得更高', ['RMB']];
    else if (!o && n('sold') > 0 && n('trench') < 2 && fresh('t1', 25)) h = ['t1', '按住左键往前开 = 挖滑道。重货会自己沿着滑道滚', ['LMB', 'W']];
    else if (T.up.bucket < 1 && n('buy') < 1 && T.money >= T.price.bucket && fresh('b1', 30)) h = near ? ['b2', input.touch ? '点卡片买升级' : '按数字键买升级', input.touch ? [] : ['1']] : ['b1', '钱够了！开到商店的黄黑圈里买大铲斗', ['W']];
    else if (T.ch === 2 && T.up.drill < 1 && T.money >= T.price.drill && fresh('b3', 30)) h = near ? ['b4', '买钻头，才挖得动下面的黏土层', input.touch ? [] : ['2']] : ['b3', '去商店升级钻头：黏土层的货贵得多', ['W']];
    else if (!o && n('trench') >= 2 && n('wedge') < 1 && (this.my.sm || this.stats.trench > 1) && fresh('w1', 25)) h = this.my.sm ? ['w2', '一斗土轻点右键 = 铺一块飞坡', ['RMB']] : ['w1', '停下来按住左键：装一斗土', ['LMB']];
    else if (n('honk') < 1 && this.stats.sold > 2 && this.solo && fresh('q1', 25)) h = ['q1', '按喇叭叫小铲过来；再按一次，它会把你扔出去', ['Q']];
    else if (this.my.dyn > 0 && n('dyn') < 1 && this.stats.sold > 4 && fresh('e1', 25)) h = ['e1', '扔炸药：一次炸开一个大坑', ['E']];
    else if (!o && this.my.sm && n('rocket') < 1 && this.stats.sold > 6 && fresh('rk', 20)) h = ['rk', '低头看脚下，蓄满右键把土喷出去 = 土火箭', ['RMB']];
    if (me.claw > 0.8) h = ['cl', '扒住了！继续踩油门就能爬上去', ['W']];
    if (h && !this.paused) { const k = h[0] === 'w2' ? 'w1' : h[0]; hs[k] = (hs[k] || 0) + 0.1; }
    ui.hint(h ? h[0] : null, h?.[1], h?.[2]);
  }
  saveGame() { if (!this.solo || !this.ready || this.demo) return; store.set('save', { ...this.net.save(), at: Date.now() }); }

  // ======== 标题场景 ========
  demoCam(dt) {
    const wide = innerWidth > innerHeight, h = this.hub, t = this.time;
    if (!this.preview) {
      this.preview = models.createExcavator(profile.color, profile.hat); this.group.add(this.preview.group);
      const a = Math.atan2(h.shop.x - h.x, h.shop.z - h.z) - 0.75, x = h.x + Math.sin(a) * 21, z = h.z + Math.cos(a) * 21;
      this.pv = { x, z, y: support(this.t, x, z), a }; this.preview.group.position.set(x, this.pv.y, z); this.pb = { x, y: this.pv.y, z }; this.tv.clearDeco(x, z, 12);
    }
    // 近景是自己的挖掘机，背后是蛤总
    const p = this.pv, ang = p.a + (wide ? -0.38 : -0.15) + Math.sin(t * 0.13) * 0.1, R = wide ? 10.5 : 14, cx = p.x + Math.sin(ang) * R, cz = p.z + Math.cos(ang) * R;
    camera.position.set(cx, Math.max(p.y + 3.4, this.t.height(cx, cz) + 1.6), cz);
    const rx = Math.cos(ang), rz = -Math.sin(ang), off = wide ? -1.5 : 0; camera.lookAt(p.x + rx * off, p.y + (wide ? 2.0 : 0.2), p.z + rz * off); this.look.set(p.x, p.y, p.z); camera.updateMatrixWorld();
    const toCam = Math.atan2(cx - p.x, cz - p.z), wave = Math.sin(t * 1.3) > 0.55, an = toCam + 0.75 + Math.sin(t * 0.7) * 0.25, e = 1 - Math.exp(-dt * 7);
    const bx = p.x + Math.sin(an) * 3.6, bz = p.z + Math.cos(an) * 3.6, by = p.y + (wave ? 4.1 + Math.sin(t * 13) * 0.5 : 1.6 + Math.sin(t * 2) * 0.3);
    this.pb.x += (bx - this.pb.x) * e; this.pb.y += (by - this.pb.y) * e; this.pb.z += (bz - this.pb.z) * e;
    this.preview.update(dt, { yaw: toCam + 0.35, aim: an - 0.35, bucket: this.pb, up: { x: 0, y: 1, z: 0 }, speed: 0, digging: false, charge: 0, fling: 0, soil: 0.5, mood: wave ? 'happy' : 'normal', honk: 0, squash: Math.sin(t * 2.6) * 0.06 });
  }

  clearWorld() {
    for (const id of [...this.pl.keys()]) this.dropPlayer(id); for (const id of [...this.it.keys()]) this.dropItem(id); for (const o of this.mo.values()) this.group.remove(o.v.group); this.mo.clear();
    for (const [id] of this.veins) fx.bubbles('v' + id, null); this._vs?.clear(); if (this.pops) for (const id of this.pops.keys()) ui.floatLabel(id, null); this.pops = null; ui.floatLabel('hub', null); fx.arc(null, null); fx.beacon('hook', 0, 0, null); fx.beacon('gold', 0, 0, null);
    this.tv?.dispose(); this.tv = null; this.group.clear(); this.preview = null;
  }
  dispose() { this.over = true; this.saveGame(); this.net.close(); this.clearWorld(); scene.remove(this.group); fx.clear?.(); audio.engine(this.id, null); ui.hint(null); ui.setShop(null); ui.setRadar(null); ui.setCrosshair('none', 0); ui.codex(false, { entries: [], contracts: [], players: [] }); }
}

// ---------------- 流程 ----------------
function start(opt) {
  const save = opt.solo && opt.cont ? store.get('save', null) : null; if (opt.solo && !opt.cont) store.del('save');
  G?.dispose(); ui.hideTitle(); env.sky(0); env.revealWhale(false);
  if (!opt.solo) ui.setMode('connecting', '正在连接……');
  G = new Game({ solo: opt.solo, save, hello: opt.hello });
}
function toTitle(room) {
  G?.dispose(); input.enabled = false; input.unlock(); input.reset(); env.sky(0); env.revealWhale(false); env.setMood('day'); history.replaceState(null, '', room ? `?room=${encodeURIComponent(room)}` : location.pathname);
  G = new Game({ demo: true, seed: 20240817 }); title();
  if (online) probe().then(() => { if (G?.demo) title(); });
}
function title() {
  const s = store.get('save', null), url = new URLSearchParams(location.search).get('room');
  ui.showTitle({ hasSave: !!s, lobby, seeking, saveText: s ? `${CHAPTERS[s.ch]?.title || ''} · ¥${(s.money || 0).toLocaleString()}` : '', online, roomFromUrl: url ? url.toUpperCase().slice(0, 6) : '', profile, hats: [...ownedHats()].filter((h) => HATS[h]) });
  audio.music('title');
}
// 问一声有没有联机服务器：true 有，false 没有（单机网页版），null 暂时连不上
async function probe() { if (!location.protocol.startsWith('http')) return false; try { const r = await fetch('./api/health', { cache: 'no-store' }); if (r.status >= 500) return null; const j = r.ok && await r.json(); if (j?.game !== 'how-to-dig') return false; lobby = j.open | 0; return true; } catch (e) { return e instanceof SyntaxError ? false : null; } }

G = new Game({ demo: true, seed: 20240817 });
title();
(async function find(n) { const o = await probe(); online = !!o; seeking = o === null && n < 8; if (G?.demo) title(); if (seeking) setTimeout(find, 1500 + n * 1000, n + 1); })(0);   // 服务器正在更新时，过几秒自己再问
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) enableTouch();

let last = performance.now(), slowT = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!G) return;
  G.frame(dt); renderer.render(scene, camera);
  // 太卡就自动降画质
  frames++; if (dt > 0.045) slowT += dt; else slowT = Math.max(0, slowT - dt * 0.5);
  if (slowT > 5 && !params.has('q')) { slowT = -20; if (quality !== 'low') { quality = quality === 'high' ? 'mid' : 'low'; applyQuality(); ui.setQuality?.(quality); } }
}
requestAnimationFrame(loop);
addEventListener('pagehide', () => G?.saveGame());
document.addEventListener('visibilitychange', () => { if (document.hidden) { G?.saveGame(); G?.net.send({ t: 'away' }); if (G?.solo && !G.paused) G.pause(true); } });
if (params.has('debug')) Object.assign(window, { game: () => G, input, ui, fx, env, audio, scene, camera, renderer });
