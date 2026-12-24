/** 世界渲染总装：地形/流体/天空/构件/植被/天气/远景的装卸与逐帧调度，以及标题场景 */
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
import { Sky } from './sky';
import { Solids } from './solids';
import { Title } from './title';
import { Fluids } from './water';
import { Weather } from './weather';
import { makeUniforms } from './shared';

const NEAR = 60;
export function createWorldView(c: Ctx): WorldView {
  const uni = makeUniforms(), scene = c.engine.scene; let q = c.settings.quality.value, weather: WeatherId = 'clear', info: WorldInfo | null = null, art = artOf('verdant'), snap = false, probe = 0;
  let field: Field | null = null, ground: Ground | null = null, sky: Sky | null = null, fluids: Fluids | null = null, solids: Solids | null = null, flora: Flora | null = null, wx: Weather | null = null, back: Backdrop | null = null, title: Title | null = null;
  const LIGHTS = { low: 1, mid: 3, high: 4 };
  const hole = (e: CEnt) => { if (!flora) return; const v = e.v; if (v.k === 'bld' && v.def) { const d = getBuilding(v.def); if (d && d.size[1] > 0.04) flora.hole(e.id, v.x, v.z, Math.max(d.size[0], d.size[2]) / 2 + 0.15); } else if (v.k === 'chest' || v.k === 'npc') flora.hole(e.id, v.x, v.z, 0.7); };
  const rebuildDetail = () => { if (!info || !field) return; flora?.dispose(); wx?.dispose(); back?.dispose(); const th = info.def.theme; flora = new Flora(field, info, new GroundColor(field, art), art, uni, q); for (const e of c.store.ents.values()) hole(e); wx = new Weather(uni, th.particles ?? '', q); back = new Backdrop(info.def.id, field.half, info.seed, art, uni, uni.uWaterY.value, q); scene.add(flora.group, wx.group, back.group); solids?.setLights(LIGHTS[q]); };
  c.store.on('add', hole); c.store.on('del', e => { flora?.unhole(e.id); });
  const clear = () => { for (const o of [ground, sky, fluids, solids, flora, wx, back, field]) o?.dispose(); ground = null; sky = null; fluids = null; solids = null; flora = null; wx = null; back = null; field = null; info = null; };
  const build = (w: WorldInfo, x: number, z: number) => {
    clear(); info = w; art = artOf(w.def.id); const t = w.terrain, id = w.def.id, th = w.def.theme;
    field = new Field(t, t.lavaY !== undefined ? 'lava' : id === 'maw' ? 'swamp' : th.water?.glow && id === 'shade' ? 'water' : null); uni.uHeight.value = field.tex; uni.uSize.value = t.size; uni.uWaterY.value = t.water ?? -999;
    ground = new Ground(field, th, art, uni); solids = new Solids(t, id, art, uni, true); fluids = new Fluids(field, w.def, art, uni); sky = new Sky(scene, w.def, art, uni); sky.quality(q); sky.weather(weather = w.weather, true); scene.add(ground.group, solids.group, fluids.group); snap = true;
    uni.uFocus.value.set(x, t.height(x, z), z); rebuildDetail(); ground.build(x, z, 0, NEAR); solids.build(x, z, 0, NEAR); flora!.update(uni.uFocus.value, true);
  };
  const v: WorldView = {
    sunDir: new THREE.Vector3(0.4, 0.8, 0.3), daylight: 1,
    load(w) { title?.dispose(); title = null; build(w, c.store.me.x, c.store.me.z); },
    update(dt, f) {
      if (!sky || !ground || !info || !field) return; if (title) f = title.update(dt, c.engine.camera); else weather = info.weather;
      uni.uTime.value = c.engine.time.value; uni.uFocus.value.copy(f); if (q !== c.settings.quality.value) { q = c.settings.quality.value; sky.quality(q); rebuildDetail(); flora!.update(f, true); snap = true; }
      if (ground.pending) ground.build(f.x, f.z, 8); else if (solids!.pending) solids!.build(f.x, f.z, 6);
      const mut = title ? undefined : c.store.realm.value?.mutators; sky.dim = mut?.includes('dark') ? 0.42 : 1; sky.thick = mut?.includes('fog') ? 0.42 : 1; sky.weather(weather); const hour = title ? title.time : c.store.time.value; sky.update(dt, hour, weather, f);
      v.sunDir.copy(sky.sun.position).sub(sky.sun.target.position).normalize(); v.daylight = sky.daylight; ground.update(f.x, f.z, q); fluids!.update(c.engine.camera.position); flora!.update(f); back!.update(dt, c.engine.time.value);
      if ((probe -= dt) < 0) { probe = 0.35; let s = false; info.cols.query(f.x, f.z, 0.2, b => { if (b.y0 > f.y + 1.9 && b.y0 < f.y + 14 && (b.t === 'box' ? Math.abs(b.x - f.x) < b.hx && Math.abs(b.z - f.z) < b.hz : false)) s = true; }); wx!.sheltered = s; }
      wx!.update(dt, weather, snap); solids!.update(dt, f, uni.uNight.value, uni.uNight.value * (sky.dim < 1 ? 1.35 : 1)); snap = false;
    },
    setWeather(w) { weather = w; if (info) info.weather = w; }, dispose() { title?.dispose(); title = null; clear(); }, flash(col, p) { sky?.flash(col, p); },
    showTitle() { if (title) return; title = new Title(c); build(title.info, title.focus.x, title.focus.z); title.dress(scene, uni); },
  };
  Object.defineProperty(v, 'debug', { get: () => ({ field, ground, sky, fluids, solids, flora, wx, back, uni, title }) }); return v;
}
