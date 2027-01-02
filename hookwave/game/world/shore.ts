// 岸：家岛、礁石滩、街上、时辰天色。岛是现成的生成器建的，这里加上礁石滩，摆好街上，管天色。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import type { FrameInfo } from '../../src/render/engine';
import { REGIONS } from '../../src/data/regions';
import type { IslandCtx } from '../../src/render/land/api';
import { getArch, type ArchLib } from '../../src/render/land/parts/arch';
import { build, type Built } from '../../src/render/land/parts/kit-build';
import { house, type HouseO } from '../../src/render/land/parts/kit-house';
import { at, hx, kit, M } from '../../src/render/land/parts/kit-props';
import { STYLE } from '../../src/render/land/parts/kit-style';
import { chartIslands } from '../chart';
import type { Game } from '../story/game';
import { Clock } from './clock';
import { groundOf, type Ground } from './depth';
import { Reef, stampReef } from './reef';
import { Street } from './street';

/** 礁石后头沙滩上那几户：x、z、朝向、几层、墙色。正面朝湾 */
const HOMES: [x: number, z: number, ry: number, fl: number, wall: string][] = [[20, -283, -0.12, 1, '#FFF3DF'], [9.5, -288, 0.06, 2, '#FFD98A'], [-1.5, -283.5, 0.2, 1, '#9FDCE6'], [29, -291, -0.25, 2, '#FFF3DF']];
/** 红顶房，合成一份。老远看的东西，按低档画、不投影子 */
class Homes {
  private b: Built; private lib: ArchLib; readonly group: THREE.Group;
  constructor(private st: Stage) {
    const e = st.engine, K = kit(STYLE.home, 909, true), region = REGIONS.sunny, h = st.land.heightAt; this.lib = getArch(e, region.id); const X = 14, Z = -286;
    for (const [x, z, ry, fl, c] of HOMES) { const y = Math.min(h(x - 2.6, z - 2), h(x + 2.6, z - 2), h(x - 2.6, z + 2), h(x + 2.6, z + 2)) + 0.25, o: HouseO = { w: 5.4, d: 4.6, h: 2.7, fl, front: fl > 1 ? ['wdw', 'hwh'] : 'wdw', c: hx(c, 0.74), l: M.STUCCO, trim: hx('#FFF9EC', 0.8), roof: { k: 'gable', c: hx('#E4472F', 0.74), pitch: 0.75 }, chim: fl > 1, door: hx('#2F7FA8', 0.6) }; at(K, x - X, y, z - Z, ry, () => house(K, o)); }
    this.b = build({ engine: e, q: e.q, region, def: region.islands[region.islands.length - 1]!, heightAt: h } as unknown as IslandCtx, this.lib, K, [X, 0, Z], { ang: 0, cell: 0.8 }); this.group = this.b.group; this.group.name = 'homes'; this.group.traverse((o) => { o.castShadow = false; }); e.scene.add(this.group); this.group.updateMatrixWorld(true);
  }
  /** 隔着湾从街上看过来只剩几个点，不画 */
  place(t: number) { const c = this.st.engine.camera.position, on = Math.hypot(c.x - 14, c.z + 286) < 300; this.group.visible = on; if (on) this.b.update(t); }
  dispose() { this.b.dispose(); this.lib.release(); }
}

const grounds = new WeakMap<Stage, Ground>();
export class Shore {
  readonly ground: Ground; readonly reef: Reef; readonly clock: Clock; readonly street: Street; readonly homes: Homes;
  /** 载入之前叫一次：岛表里加上家岛；代码里叫糖沙嘴的那条光沙洲改个名，镇子才是糖沙嘴 */
  static prep() { chartIslands(); const S = REGIONS.sunny, NAME: Record<string, string> = { sugarspit: 'The Long Bar', home: 'Sugar Spit' }; REGIONS.sunny = { ...S, islands: S.islands.map((d) => (NAME[d.id] ? { ...d, name: NAME[d.id]! } : d)) }; return REGIONS.sunny; }
  /** 载入以后、开局之前：给规则的水深，给站人的高度 */
  static depthOf(st: Stage): Ground { let g = grounds.get(st); if (!g) grounds.set(st, (g = groundOf((x, z) => st.land.heightAt(x, z)))); return g; }
  constructor(private st: Stage, private g: Game) {
    this.ground = Shore.depthOf(st); this.reef = new Reef(st, this.ground.reef, REGIONS.sunny); stampReef(st, this.ground.reef); this.clock = new Clock(st); this.homes = new Homes(st); this.street = new Street(st, g, REGIONS.sunny);
  }
  /** 每帧，在 st.world 之前 */
  place(f: FrameInfo) { this.clock.place(this.g.show.hour); this.homes.place(f.t); this.street.place(f, this.st.engine.camera.position); }
  dispose() { this.street.dispose(); this.homes.dispose(); this.clock.dispose(); this.reef.dispose(); }
}
