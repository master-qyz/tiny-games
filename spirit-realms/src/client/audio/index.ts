/**
 * 程序化音频入口。无需外部调度：解锁后自动按 store 的世界/天气/昼夜/战斗强度选择音乐与环境音，并为 fx 事件配声。
 * 其他模块可用：sfx(id,x,y,z,vol)（id 见 recipes.ts；'cry:<species>[:happy|angry|hurt|die|roar|idle]' 为灵兽叫声）、ui(id)、music(id|null)（null=恢复自动，''=静默）。
 */
import type * as THREE from 'three';
import { effect } from '@preact/signals';
import type { AudioSys, Ctx } from '../contract';
import type { FxEvent } from '../../shared/protocol';
import type { WeatherId, WorldDef } from '../../shared/types';
import { clamp } from '../../shared/math';
import { Graph } from './graph';
import { Music } from './music';
import { THEME } from './themes';
import { Sfx } from './sfx';
import { Ambience } from './ambience';
import { Events } from './events';
import { useWorker } from './synth';

const WARM = ['ui_click', 'ui_open', 'ui_close', 'ui_ok', 'ui_error', 'ui_hover', 'ui_equip', 'step:grass', 'hit', 'swing:blade', 'swing:soft', 'hurt', 'pickup', 'dodge', 'jump', 'land', 'crit', 'node:tree', 'node:rock', 'node:bush', 'coin', 'gather', 'cap_throw', 'shake:1', 'warn'];
export function createAudio(ctx: Ctx): AudioSys {
  let ac: AudioContext | null = null, g: Graph, music: Music, sfx: Sfx, amb: Ambience, ev: Events, ready = false;
  let forced: string | null = null, battleT = 0, autoT = 0, envT = 0, air = 0, lastY = 0, inBattle = false, downed = false, wx: { w: WorldDef | null; id: WeatherId; d: number } | null = null, wxAt = -9;
  const st = ctx.store, S = ctx.settings;

  const unlock = () => {
    if (ac) { if (ac.state !== 'running' && !document.hidden) void ac.resume(); return; }
    const AC = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return;
    try { ac = new AC({ latencyHint: 'interactive' }); } catch (e) { console.warn('[audio] 无法启动', e); return; }
    if (ac.state !== 'running') void ac.resume(); void import('./bank.worker?worker&inline').then(m => useWorker(new m.default())).catch(e => console.warn('[audio] 采样线程不可用，改在主线程生成', e)).then(start);
  };
  const start = () => {
    if (!ac) return; g = new Graph(ac, S.quality.value === 'low');
    music = new Music(g); sfx = new Sfx(g); amb = new Ambience(g, sfx); ev = new Events(ctx, sfx); ev.duck = (k, d) => g.duck(k, d); g.volumes(0, S.music.value, S.sfx.value, 0.001);
    effect(() => g.volumes(document.hidden ? 0 : S.master.value, S.music.value, S.sfx.value)); sfx.warm(WARM); setInterval(() => { if (ac!.state === 'running') music.tick(); }, 40); ready = true;
  };
  const gesture = () => { unlock(); if (ac?.state === 'running') for (const e of ['pointerdown', 'keydown', 'touchend'] as const) removeEventListener(e, gesture, true); };
  for (const e of ['pointerdown', 'keydown', 'touchend'] as const) addEventListener(e, gesture, true);
  // 后台静音并挂起时钟；回到前台恢复（iOS 中断后需再次手势，故重新挂监听）
  document.addEventListener('visibilitychange', () => { if (!ac || !ready) return; if (document.hidden) { g.volumes(0, S.music.value, S.sfx.value, 0.03); setTimeout(() => { if (document.hidden) void ac!.suspend(); }, 180); } else { void ac.resume().then(() => g.volumes(S.master.value, S.music.value, S.sfx.value, 0.25)); for (const e of ['pointerdown', 'keydown', 'touchend'] as const) addEventListener(e, gesture, true); } });

  /** 自动选曲：标题 / 世界 / 战斗 / 首领 */
  const auto = (dt: number) => {
    const w = st.info, phase = st.realm.value?.phase; let I = ev.intensity; if (phase === 'shrink') I = Math.max(I, 0.3); else if (phase === 'collapse') I = Math.max(I, 0.85); if (ev.boss) I = 1; music.night = 1 - amb.s.day;
    battleT = I > 0.72 ? battleT + dt : 0; if (!w) inBattle = false; else if (battleT > 2.2) inBattle = true; else if (I < 0.12) inBattle = false;
    const base = w ? (THEME.has(w.def.theme.music) ? w.def.theme.music : w.def.id) : 'title', id = forced ?? (ev.boss ? 'boss' : inBattle ? 'battle' : base), tr = id === 'battle' ? ((THEME.get(base)!.key - THEME.get('battle')!.key + 18) % 12) - 6 : 0;
    if (id !== music.id && !(id === '' && music.id === null)) music.play(id || null, { tr, fade: id === 'boss' ? 1.2 : id === 'battle' ? 1.5 : music.id === 'boss' || music.id === 'battle' ? 4 : 2.6 }); music.intensity(I);
  };
  /** 声景参数：天气昼夜、周围水/岩浆占比、下坠与滑翔风速、头顶遮蔽 */
  const env = () => {
    const s = amb.s, w = st.info; if (!w) { s.world = wx?.w?.id ?? 'title'; s.weather = 'clear'; s.day = 1; s.water = s.lava = 0; g.setSpace(0.7); return; }
    const o = wx && performance.now() - wxAt < 3000 ? wx : null; s.world = o?.w?.id ?? w.def.id; s.weather = o?.id ?? st.weather.value; s.day = o?.d ?? ctx.world?.daylight ?? 1; if (w.def.id === 'shade') s.day = Math.min(s.day, 0.3);
    const m = st.me, t = w.terrain; let a = 0, l = 0; for (let i = 0; i < 14; i++) { const r = i < 5 ? 7 : 20, an = i * 2.4, x = m.x + Math.sin(an) * r, z = m.z + Math.cos(an) * r; if (t.water !== null && t.height(x, z) < t.water - 0.05) a++; const b = t.biome(x, z); if (b === 'lava' || (w.def.id === 'maw' && b === 'swamp')) l++; } s.water = a / 14; s.lava = Math.min(1, l / 6);
    let roof = false; w.cols.query(m.x, m.z, 0.2, c => { if (c.y0 > m.y + 1.9 && c.y0 < m.y + 9) roof = true; }); s.indoor = roof ? 1 : 0; g.setSpace(w.def.id === 'tomb' || w.def.id === 'maw' ? 1.7 : w.def.id === 'mirage' || w.def.id === 'shade' ? 1.25 : roof ? 1.1 : 0.7);
  };
  const live = () => ready && ac!.state === 'running';
  /** 控制器只报 'step'，这里换成脚下地表的质感 */
  const surf = (id: string, x?: number, y?: number, z?: number) => (id === 'step' || id === 'footstep') && x !== undefined ? 'step:' + ev.surface(x, y ?? 0, z ?? 0) : id === 'step_water' ? 'step:water' : id;
  return {
    unlock,
    sfx(id, x, y, z, vol = 1) { if (!live()) return; const k = surf(id, x, y, z), step = k.startsWith('step:'); sfx.play(k, { x, y, z, vol: step ? vol * 2 : vol, prio: step ? 0.4 : 0.6 }); if (id === 'land' && x !== undefined) { const f = ev.surface(x, y ?? 0, z ?? 0); sfx.play(f === 'water' ? 'splash' : 'step:' + f, { x, y, z, vol, prio: 0.5, gap: 0 }); } },
    ui(id) { if (!live()) return; if (id === 'levelup') return ev.levelUp(); sfx.play(id === 'coin' ? 'coin' : 'ui_' + id, { bus: 'ui', prio: 2, gap: id === 'hover' ? 0.045 : 0.07 }); if (id === 'discover') g.duck(0.45, 2); },
    music(id) { forced = id === 'title' ? null : id; autoT = 0; },
    ambience(world, weather, daylight) { wx = { w: world, id: weather, d: daylight }; wxAt = performance.now(); },
    fx(e: FxEvent) { if (live()) ev.fx(e); },
    update(dt: number, cam: THREE.Vector3, yaw: number) {
      if (!live()) return; const w = st.info, m = st.me, c = ctx.engine?.camera?.matrixWorld?.elements; // 音源距离以角色为准、声像以镜头朝向为准
      if (w) { sfx.me.x = m.x; sfx.me.y = m.y; sfx.me.z = m.z; } else { sfx.me.x = cam.x; sfx.me.y = cam.y; sfx.me.z = cam.z; } if (c) { const l = Math.hypot(c[0], c[2]) || 1; sfx.right.x = c[0] / l; sfx.right.z = c[2] / l; } else { sfx.right.x = -Math.cos(yaw); sfx.right.z = Math.sin(yaw); }
      ev.update(dt); if ((envT -= dt) <= 0) { envT = 0.5; env(); }
      const vy = (m.y - lastY) / Math.max(dt, 1e-3), an = w ? st.ents.get(st.you)?.anim : undefined; lastY = m.y; air = an === 'glide' ? Math.min(1, air + dt * 2) : an === 'fall' && vy < -5 && vy > -60 ? Math.min(1, air + dt * 1.6) : Math.max(0, air - dt * 3); amb.s.rush = air * clamp(0.35 + Math.abs(vy) / 26, 0, 1); amb.tick(dt);
      if ((autoT -= dt) <= 0) { autoT = 0.25; auto(0.25); const dn = (st.vit.value?.downed ?? 0) > 0; if (dn && !downed) { sfx.play('defeat', { prio: 3 }); g.duck(0.25, 4); } downed = dn; }
    },
  };
}
