/** 世界渲染总装：地形/流体/天空/构件/植被/天气/远景的装卸与逐帧调度，以及标题场景 */
import { bustPending } from '../models/human/bust-load';
import * as THREE from 'three';
import type { Ctx, WorldView } from '../../contract';
import type { CEnt, WorldInfo } from '../../state';
import type { WeatherId } from '../../../shared/types';
import { getBuilding } from '../../../shared/data';
import { artOf } from './art';
import { Backdrop } from './backdrop';
import { Field } from './field';
import { Flora } from './flora';
import { Ground, GroundColor } from './ground';
import { Isle } from './isle';
import { setSea } from './sea';
import { Shade } from './shade';
import { Sky } from './sky';
import { Solids } from './solids';
import { Title } from './title';
import { Fluids } from './water';
import { Weather } from './weather';
import { SEE, see } from './shading';
import { env } from '../models/props/core';
import { makeUniforms, retireTier } from './shared';

const NEAR = 60, eye = new THREE.Vector3();
export function createWorldView(c: Ctx): WorldView {
  const uni = makeUniforms(), scene = c.engine.scene, shade = new Shade(c.engine.renderer); shade.quality(c.settings.quality.value); let q = c.settings.quality.value, weather: WeatherId = 'clear', info: WorldInfo | null = null, art = artOf('verdant'), snap = false, probe = 0;
  let field: Field | null = null, ground: Ground | null = null, sky: Sky | null = null, fluids: Fluids | null = null, solids: Solids | null = null, flora: Flora | null = null, wx: Weather | null = null, back: Backdrop | null = null, isle: Isle | null = null, title: Title | null = null;
  const LIGHTS = { low: 1, mid: 3, high: 4 };
  const hole = (e: CEnt) => { if (!flora) return; const v = e.v; if (v.k === 'bld' && v.def) { const d = getBuilding(v.def); if (d && d.size[1] > 0.04) flora.hole(e.id, v.x, v.z, Math.max(d.size[0], d.size[2]) / 2 + 0.15); } else if (v.k === 'chest' || v.k === 'npc') flora.hole(e.id, v.x, v.z, 0.7); };
  /** 与画质有关的部分：植被、天气粒子、远景 */
  const mkFlora = () => { flora?.dispose(); flora = new Flora(field!, info!, new GroundColor(field!, art), art, uni, q); for (const e of c.store.ents.values()) hole(e); scene.add(flora.group); };
  const mkAir = () => { wx?.dispose(); back?.dispose(); wx = new Weather(uni, info!.def.theme.particles ?? '', q); back = new Backdrop(info!.def.id, info!.terrain, info!.seed, art, uni, q); scene.add(wx.group, back.group); solids?.setLights(LIGHTS[q]); };
  c.store.on('add', hole); c.store.on('del', e => { flora?.unhole(e.id); });
  const clear = () => { for (const o of [ground, isle, sky, fluids, solids, flora, wx, back, field]) o?.dispose(); ground = null; sky = null; fluids = null; solids = null; flora = null; wx = null; back = null; isle = null; field = null; info = null; shade.reset(); };
  /** 分帧装配：每个 yield 之间不超过约一帧的工作量；出生点附近装好、着色器就绪后才揭开墨幕，远处随后补齐 */
  let job: Generator<void> | null = null, turn = 0;
  function* build(w: WorldInfo, x: number, z: number, SLICE = 14): Generator<void> {
    clear(); info = w; art = artOf(w.def.id); const t = w.terrain, id = w.def.id, th = w.def.theme; yield;
    field = new Field(t, t.lavaY !== undefined ? 'lava' : id === 'maw' ? 'swamp' : th.water?.glow && id === 'shade' ? 'water' : null); uni.uHeight.value = field.tex; uni.uSize.value = t.size; uni.uWaterY.value = t.water ?? -999; setSea(uni, id, t.void); yield;
    ground = new Ground(field, th, art, uni); solids = new Solids(t, id, art, uni, true); solids.setQuality(q); sky = new Sky(scene, w.def, art, uni); sky.quality(q); sky.weather(weather = w.weather, true); scene.add(ground.group, solids.group); snap = true; uni.uFocus.value.set(x, t.height(x, z), z); yield;
    while (ground.gap(x, z) < NEAR) { ground.build(x, z, SLICE); yield; } while (solids.nearest(x, z) < NEAR) { solids.build(x, z, SLICE); yield; }
    isle = new Isle(field, id, art, uni, new GroundColor(field, art), q, th.water ?? null); scene.add(isle.group); for (const _ of isle.build()) yield; fluids = new Fluids(field, w.def, uni); scene.add(fluids.group); yield; mkAir(); yield; mkFlora(); while (!flora!.fill(uni.uFocus.value, SLICE)) yield; flora!.update(uni.uFocus.value, true);
  }
  const drain = () => { const j = job; job = null; if (j) for (const _ of j) { /* 一次做完 */ } };
  /** 推进装配；完成后预编译着色器再揭幕。期间又换了世界则作废 */
  const start = (g: Generator<void>) => { job = g; turn++; c.engine.veil?.(true); };
  const advance = () => { const t0 = performance.now(); while (job && performance.now() - t0 < 24) if (job.next().done) { job = null; const k = turn; busy = true; requestAnimationFrame(() => (bustPending() ?? Promise.resolve()) /* 建模头载好再揭幕，免得先看见旧脸 */.then(() => k === turn ? c.engine.warm?.() : undefined).then(() => { if (k !== turn) return; busy = false; if (!c.store.loading.peek()) c.engine.veil?.(false); /* 期间又要去别处则一直盖着 */ })); } };
  let busy = false;
  const v: WorldView = {
    sunDir: new THREE.Vector3(0.4, 0.8, 0.3), daylight: 1,
    get loading() { return !!job || busy; },
    load(w) { title?.dispose(); title = null; start(build(w, c.store.me.x, c.store.me.z)); },
    update(dt, f) {
      if (job) { if (c.engine.veiled !== false) advance(); if (job) return; }
      if (!sky || !ground || !info || !field) return; if (title) f = title.update(dt, c.engine.camera); else weather = info.weather;
      uni.uTime.value = c.engine.time.value; uni.uFocus.value.copy(f); const S = SEE.uSee.value; see.on = !title; if (!title) { const cam = c.engine.camera; cam.updateMatrixWorld(); eye.set(f.x, f.y + 1.1, f.z).applyMatrix4(cam.matrixWorldInverse); S.set(eye.x, eye.y, eye.z, 0); } if (q !== c.settings.quality.value) { q = c.settings.quality.value; retireTier(q); sky.quality(q); shade.quality(q); solids!.setQuality(q); mkAir(); mkFlora(); snap = true; }
      const ms = Math.max(5, dt * 220); if (ground.pending) ground.build(f.x, f.z, ms); else if (solids!.pending) solids!.build(f.x, f.z, ms);
      const mut = title ? undefined : c.store.realm.value?.mutators; sky.dim = mut?.includes('dark') ? 0.5 : 1; sky.thick = mut?.includes('fog') ? 0.5 : 1; sky.weather(weather); const hour = title ? title.time : c.store.time.value; sky.update(dt, hour, weather, f);
      v.sunDir.copy(sky.sun.position).sub(sky.sun.target.position).normalize(); v.daylight = sky.daylight; shade.update(dt, scene, [solids!.group, title?.group], f, v.sunDir, sky.shadeK); ground.update(f.x, f.z, q); isle!.update(c.engine.camera.position, q); flora!.update(f, false, c.engine.camera); back!.update(dt, c.engine.time.value);
      if ((probe -= dt) < 0) { probe = 0.35; let s = false; info.cols.query(f.x, f.z, 0.2, b => { if (b.y0 > f.y + 1.9 && b.y0 < f.y + 14 && (b.t === 'box' ? Math.abs(b.x - f.x) < b.hx && Math.abs(b.z - f.z) < b.hz : false)) s = true; }); wx!.sheltered = s; }
      env.snow.value = Math.max(uni.uSnow.value, art.sp === 1 ? 0.5 : 0); /* 雪国的松石常年顶着雪 */ env.wet.value = uni.uWet.value; wx!.update(dt, weather, snap); solids!.update(dt, f, uni.uNight.value, sky.dim < 1); snap = false;
    },
    setWeather(w) { weather = w; if (info) info.weather = w; }, dispose() { job = null; turn++; title?.dispose(); title = null; clear(); }, flash(col, p) { sky?.flash(col, p); },
    showTitle() {
      if (title) return; start((function* () { const t = title = new Title(c); while (!t.prepare(24)) yield; yield* build(t.info, t.focus.x, t.focus.z); yield* t.dress(scene, uni); })());
    },
  };
  Object.defineProperty(v, 'debug', { get: () => ({ field, ground, isle, sky, fluids, solids, flora, wx, back, uni, title, shade, drain }) }); return v;
}
