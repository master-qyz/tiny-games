/** 客户端装配：创建各模块、会话管理、主循环。 */
import * as THREE from 'three';
import type { Ctx } from './contract';
import type { Cmd, SMsg } from '../shared/protocol';
import type { GameSave, PlayerSave, WorldDef } from '../shared/types';
import { Store } from './state';
import { settings } from './settings';
import { openLocal, openRemote, type Session } from './net/session';
import { getLocal, putSave, setLocal } from './net/saves';
import { createEngine } from './render/engine';
import { createWorldView } from './render/world';
import { createEntityView } from './render/entities';
import { preloadBeasts } from './render/models/beast';
import { createFx } from './render/fx';
import { bustInk } from './render/models/human/bust';
import { soulFx } from './render/models/gear/ghost';
import { defaultAvatar } from '../shared/avatar';
import { useAvatar } from './render/models/human/avatar-load';
import { bustPending, bustUse, parseBust } from './render/models/human/bust-load';
import { understudies } from './render/warm';
import { createAudio } from './audio';
import { createController } from './input';
import { createUi } from './ui';

export interface Identity { token: string; name: string; look: PlayerSave['look'] }
/** 浏览器不让存数据时，至少在本页之内保持同一个身份 */
let mine: Identity | null = null;
export const identity = (): Identity => { const d = getLocal<Identity>('id', mine ? { ...mine } : { token: '', name: '', look: { hue: 160, hair: 0, skin: 0, robe: 0, av: defaultAvatar } }); if (!d.token) { d.token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); setIdentity(d); } return d; };
export const setIdentity = (d: Identity) => { mine = d; setLocal('id', d); };

export class App implements Ctx {
  store = new Store(); settings = settings; fps = 60; engine; world; ents; fx; audio; ctl; ui;
  session: Session | null = null; playing = false; private last = 0; private raf = 0; onEnd?: (why: string) => void;
  constructor(public canvas: HTMLCanvasElement, public uiRoot: HTMLElement) {
    useAvatar(new URLSearchParams(location.search).get('avatar'));
    bustUse.pick = parseBust(new URLSearchParams(location.search).get('bust')); void bustPending();   // 新头预览：?bust=b-girl 或 a-girl，可再接 ,发色,肤色
    this.engine = createEngine(this, canvas); this.world = createWorldView(this); this.fx = createFx(this); this.audio = createAudio(this); this.ents = createEntityView(this); this.ctl = createController(this, canvas); this.ui = createUi(this, uiRoot);
    const s = this.store;
    s.on('world', w => { this.ents.clear(); this.fx.clear(); this.world.load(w); this.engine.scene.add(understudies(settings.quality.peek() !== 'low')); this.ctl.teleported(); this.foresee(w.def); });
    s.on('fx', e => { if (e.f === 'follow' && e.stage === 'impact' && e.src === s.you) this.impact = 0.075; this.fx.event(e); this.audio.fx(e); }); s.on('kick', why => this.leave(why));
    settings.quality.subscribe(q => { bustInk.on = soulFx.rich = q !== 'low'; this.engine.setQuality(q); if (s.world.peek()) understudies(q !== 'low'); }); addEventListener('resize', () => this.engine.resize());
    document.addEventListener('visibilitychange', () => { if (this.session?.kind === 'local') this.session.pause?.(document.hidden); if (document.hidden) this.send({ c: 'save' }); });
    addEventListener('pagehide', () => this.send({ c: 'save' })); setInterval(() => { if (this.playing) this.send({ c: 'ping', t: performance.now() }); }, 3000);
    s.slice = true; s.loading.subscribe(v => this.engine.veil(v));   // 地形就绪后由 world.load 接手遮幕，中途退出则直接揭开
    this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  send(c: Cmd) { this.session?.send(c); }
  /** 换世界的幕布落着时，逐只备好这一界会遇到的与自己上阵的灵兽模型：头一次捏一只要几十毫秒，留到它现身时再做画面会顿一下 */
  private foresee(d: WorldDef) {
    let l: string[] | null = null; const step = () => {
      if (this.store.world.peek()?.def.id !== d.id) return; if (!l) { const near = [...d.spawns].sort((a, b) => b.w - a.w).slice(0, 9).map(s => s.sp); l = [...this.lineup(), ...near, ...(d.boss ? [d.boss.sp + '*'] : []), ...near.map(s => s + '~')]; } const v = this.engine.veiled; l = preloadBeasts(l, v ? 24 : 3, t => this.engine.renderer.initTexture(t)); if (l.length) setTimeout(step, v ? 8 : 60);
    }; setTimeout(step, 300);
  }
  /** 会以本相现身的自家灵兽：坐骑与两只随行 */
  private lineup() { const p = this.store.presets.peek()[this.store.profile.peek()?.preset ?? 0], bs = this.store.beasts.peek(); return (['core', 'f1', 'f2'] as const).flatMap(k => bs.find(b => b.uid === p?.[k])?.sp ?? []); }
  private recv = (ms: SMsg[]) => this.store.recv(ms);
  private begin(s: Session, room?: string, password?: string) { this.session = s; const id = identity(); this.playing = true; const { av, ...look } = id.look; /* 部件外观单列一栏：旧版服务器只认数字栏，见了会整条丢弃 */ s.send({ c: 'join', name: id.name || '无名灵师', pid: id.token, look, av, room, password }); }
  trial = false;
  async startLocal(save: GameSave | null, mode?: 'attach') { // 单机：玩家 id 固定为存档内首个角色，换设备导入也能继续
    this.leave(); const own = save ? Object.keys(save.players)[0] : undefined; const s = await openLocal(save, this.recv, sv => { if (!save) return; void putSave(sv); this.store.savedAt.value = Date.now(); }, mode); this.trial = !save; this.session = s; const id = identity(); this.playing = true;
    s.send({ c: 'join', name: id.name || '无名灵师', pid: own ?? 'solo', look: id.look });
  }
  async joinRemote(server: string, room: string, password?: string) {
    this.leave(); const base = server || (location.protocol.startsWith('http') ? location.origin : 'http://localhost:8787'), url = base.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
    const s = await openRemote(url, this.recv, why => this.leave(why), sec => { this.store.quiet.value = sec; }); this.store.quiet.value = 0; this.begin(s, room, password);
  }
  leave(why = '') { const had = this.playing; this.playing = false; this.session?.send({ c: 'save' }); this.session?.close(); this.session = null; this.trial = false; this.store.drop(); if (had) { this.ents.clear(); this.fx.clear(); this.store.ents.clear(); this.store.vit.value = null; this.store.realm.value = null; this.store.info = null; this.store.world.value = null; this.onEnd?.(why); } }
  private impact = 0;
  private loop(t: number) {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, (t - this.last) / 1000 || 0.016); this.last = t; this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05; this.engine.time.value += dt;
    try {
      this.store.pump(this.engine.veiled ? 32 : Math.max(8, dt * 300)); if (this.playing && this.store.info && !this.store.loading.peek()) { this.ctl.update(dt); this.store.interpolate(dt); }
      const f = this.playing && this.store.info ? tmp.set(this.store.me.x, this.store.me.y, this.store.me.z) : this.engine.camera.position;
      // 顿帧只压慢模型与特效，移动、输入、服务器时钟照走。
      const visual = dt - Math.min(this.impact, dt) * 0.94; this.impact = Math.max(0, this.impact - dt);
      this.world.update(dt, f); this.ents.update(visual); this.fx.update(visual); this.audio.update(dt, this.engine.camera.position, this.ctl.yaw); this.engine.render(dt);
    } catch (e) { if (!(this as any)._err || t - (this as any)._err > 2000) { (this as any)._err = t; console.error('[frame]', e); } }
  }
}
const tmp = new THREE.Vector3();
