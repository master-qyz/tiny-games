// 各视图模块对外接口。实现者必须满足；调用者（game / 其他视图）只依赖这里。
import type * as THREE from 'three';
import type { EnvState, FishLook, RegionDef, SchoolId, SeaLook, SkyLook, Species } from '../core/types';
import type { FishAnim } from '../sim/fight/api';
import type { Engine, FrameInfo } from './engine';

// ───── 海 src/render/ocean/index.ts : createOcean(engine) ─────
/** 海面局部形变：巨物靠近时的隆起、漩涡、海沟、环浪。GPU 与 CPU 高度一致 */
export interface SurfaceFeature { kind: 'bulge' | 'whirlpool' | 'trench' | 'ring' | 'calm'; x: number; z: number; r: number; /** calm 时为浪幅削减比例 0..1，其余为米 */ h: number; /** trench 朝向、ring 半径推进等 */ a?: number; b?: number }
export interface WaveSample { h: number; nx: number; ny: number; nz: number }
/**
 * 海面高度一致性（验收：dev/ocean 的 __probe() 把 64 点 GPU 位移读回，与 heightAt 比，均方根误差青螺 ≤0.05 m、雷泽 ≤0.3 m，high 与 mid 都测）：
 * - 频谱 h0 按波矢下标用 hash2 取值，低频模态在各画质相同；角频率量化到 2π/200 的整数倍，相位时间 = uTime % 200。
 * - 涌浪 4 个解析 Gerstner 波，JS 与 GLSL 同参；CPU 每帧算第一级联最低 32×32 模态的 64² 逆变换（高度 + 水平位移），heightAt 做 3 次不动点迭代。
 * - 岸边衰减 A = smoothstep(0.3, 7, 水深) 两侧同式。features 的公式 JS 与 GLSL 放同一文件并排写。
 * 分水镜按「假想潜水罩」实现：每像素 p = uCam + 视线 × D，under = p.y < H(p.xz)，D = mix(near*1.5, split.dist, split.on)；水面片元距相机 < D 时丢弃。
 * under 像素做水体雾、光束、悬浮粒；水线画暗边、亮边与折射错位。每帧写 U.uUnder。
 */
/** 声波花纹（ART §1.1 第 3 条）。col 线性 RGB，张力色或风格色，缺省用 style 的颜色；note 为 MIDI 音高，决定几重对称与疏密 */
export interface CymOpt { r?: number; note?: number; /** 强度 0..1，可随张力与弦振幅走 */ k?: number; style?: SchoolId; col?: readonly [number, number, number]; /** >0：一次性外推一圈（PERFECT），缺省推到 13 米 */ ring?: number; /** >0：一次性绽放（BREAK），缺省半径 30 米 */ bloom?: number }
export interface OceanApi {
  /** 分水镜，由游戏层写。on 0..1，dist 默认 0.7 */
  split: { on: number; dist: number };
  setLook(l: SeaLook, seabedDepth: number): void;
  /** 陆地高度图（米，含海床，R 通道），用于水深着色、岸边浪与白沫 */
  setShore(tex: THREE.Texture | null, bounds: { x: number; z: number; size: number } | null, heightAt?: (x: number, z: number) => number): void;
  update(env: EnvState, f: FrameInfo): void;
  heightAt(x: number, z: number): number;
  sample(x: number, z: number, out: WaveSample): WaveSample;
  /** 每帧由外部填写，最多 8 个 */
  features: SurfaceFeature[];
  /** 涟漪 / 航迹 / 溅落扰动，写入跟随相机的动态波纹场 */
  disturb(x: number, z: number, r: number, strength: number): void;
  /** 在该处加白沫，amt 0..1 */
  foam(x: number, z: number, r: number, amt: number): void;
  /** 冰封：以该点为心把海面冻住（霜天派、霜门），amt 0..1 */
  ice(x: number, z: number, r: number, amt: number): void;
  /** 海面显影。持续图案每帧调用一次（停调 0.15 秒后自己散去）；ring 与 bloom 是一次性的，触发那一帧调用一次即可 */
  cym?(x: number, z: number, o: CymOpt): void;
  /** 云海里被船压出的浅窝；不填则自动找场景里名为 boat 的物体 */
  hull?: { x: number; z: number; r: number };
  setVisible(v: boolean): void; dispose(): void;
}
// ───── 天 src/render/sky/index.ts : createSky(engine) ─────
export interface SkyApi {
  setLook(l: SkyLook): void;
  /** 写入 U 中日月、雾、环境光；更新 scene.environment */
  update(env: EnvState, f: FrameInfo): void;
  /** 立即打一道闪电（世界坐标落点可选） */
  bolt(x?: number, z?: number): void;
  setGrade(g: SkyLook['grade'], blend?: number): void;
  /** 后期特写参数：景深暗角等，0 关 */
  focus: { vignette: number; desat: number; chroma: number; flash: number; letterbox: number };
  dispose(): void;
}
// ───── 陆 src/render/land/index.ts : buildLand(engine, region, flags, onProgress) ─────
export interface HarborView { id: string; name: string; /** 船停泊处与朝向 */ berth: { x: number; z: number; yaw: number }; /** 港口全景镜头 */ cam: { pos: [number, number, number]; look: [number, number, number] }; /** 人物站位 */ spots: { x: number; y: number; z: number; yaw: number }[] }
export interface LandApi {
  group: THREE.Group; harbors: HarborView[];
  /** 地形高度（负为海床深度），任意点可查 */
  heightAt(x: number, z: number): number;
  /** RG16F，R=高度米，G=到岸线有符号距离米（海为正）。bounds.x/z 为西北角；uv = (p - (x,z)) / size，flipY=false，第 0 行是北 */
  heightTex: THREE.Texture; bounds: { x: number; z: number; size: number };
  /** 附近的礁石等圆柱碰撞体 */
  colliders(x: number, z: number, r: number): { x: number; z: number; r: number }[];
  /** 供驾船碰撞：返回推开向量，无碰撞为 null */
  collide(x: number, z: number, r: number): { x: number; z: number } | null;
  update(env: EnvState, f: FrameInfo): void;
  /** 剧情开关变化后显隐岛屿 */
  setFlags(flags: Record<string, number>): void;
  dispose(): void;
}
// ───── 鱼 src/render/fish/index.ts ─────
export interface FishPose { speed: number; turn: number; roll?: number; jaw?: number; anim?: FishAnim; animT?: number; /** 0 活跃 1 翻白 */ limp?: number; hurt?: number }
export interface FishView {
  object: THREE.Object3D; length: number; look: FishLook;
  update(f: FrameInfo, p: FishPose): void;
  /** 鱼嘴世界坐标 */
  mouth(out: THREE.Vector3): THREE.Vector3;
  /** 状态外观：冰封、带电、灼烧、发光剪影（咬钩前只见影子） */
  setFx(k: 'freeze' | 'shock' | 'burn' | 'shadow' | 'glow' | 'gold' | 'ghost', v: number): void;
  dispose(): void;
}
/** createFish(species, len, opts) / createSchool(species, n, radius)；createSchool 用实例化，能到 300 条 */
export interface SchoolView { object: THREE.Object3D; center: THREE.Vector3; scatter: number; update(f: FrameInfo): void; dispose(): void }
export type CreateFish = (sp: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, len: number, opts?: { gold?: boolean; seed?: number; detail?: 0 | 1 | 2 }) => FishView;
/** 图鉴立绘：离屏渲染成 dataURL，带缓存 */
export type FishPortrait = (sp: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, h: number, opts?: { shadow?: boolean; gold?: boolean }) => string;

// ───── 船与钓手 src/render/boat/index.ts : createBoat(engine, shipId) ─────
export interface BoatPose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; throttle: number; steer: number; sail: number }
export interface AnglerPose { mode: 'steer' | 'idle' | 'cast' | 'wait' | 'fight' | 'land' | 'cheer' | 'sit'; /** 0..1 动作进度（抛竿、起鱼） */ k?: number; lean?: [number, number]; reel?: number; give?: boolean; bend?: number; strain?: number; /** 面向（世界 yaw） */ face?: number; /** 全身改由外面逐帧摆，缺省没有这回事 */ rig?: AnglerRig }
/** 人与船一体的样片用：挂出舷外、甩竿、接鱼。hip、脚、手都是船身坐标；外面已经平滑过，这里不再阻尼 */
export interface AnglerRig { /** 0 身子的坐标系始终找平，1 跟着船一起歪 */ tilt: number; hip: THREE.Vector3; footL: THREE.Vector3; footR: THREE.Vector3; /** 手抓着的点与抓牢的程度；没抓时手离竿去的地方是 p 里的 l* r*，从各自的肩膀量起 */ handL: THREE.Vector3; handR: THREE.Vector3; grabL: number; grabR: number; /** 眼睛盯着的地方（世界坐标）与专注程度 */ look: THREE.Vector3; lookK: number; /** 鞋底顺着小腿蹬出去的程度，0 平贴甲板 */ sole: number; /** 没线时竿梢甩得落后多少：正往脑后弯，负往前弯 */ whip: number; /** 其余姿态参数，键名同 rider.ts 的 P0，其中 gx gy gz 改为从两肩正中量起 */ p: Record<string, number> }
export interface LineState { on: boolean; end: THREE.Vector3; tension: number; vib: number; color?: THREE.ColorRepresentation; charge?: number; ice?: number; heat?: number }
export interface BoatApi {
  object: THREE.Object3D; length: number;
  update(f: FrameInfo, b: BoatPose, a: AnglerPose, l: LineState): void;
  rodTip(out: THREE.Vector3): THREE.Vector3;
  setShip(id: string): void; setGear(look: { rod: string; reel: string; line: string }): void;
  /** 船体改装与装饰 */
  setMods(m: Record<string, number>): void;
  dispose(): void;
}
// ───── 特效 src/render/fx/index.ts : createFx(engine) ─────
/** 具名特效：`<元>.<形>` 全组合（data/ids.ts FX_ELEM × FX_FORM）+ splash spray bubbles foam breach drip snap gold break perfect good miss 等常用名 */
export interface FxApi {
  /** 具名特效。所有 FightEvent 的 fx id 与技能 id 都能传进来，未知 id 退化为通用闪光 */
  play(id: string, at: THREE.Vector3, opt?: { v?: number; to?: THREE.Vector3; color?: THREE.ColorRepresentation; dir?: THREE.Vector3 }): void;
  /** 持续特效句柄 */
  loop(id: string, opt?: { color?: THREE.ColorRepresentation }): { at: THREE.Vector3; to?: THREE.Vector3; v: number; stop(): void };
  update(f: FrameInfo): void; dispose(): void;
}
// ───── 天物 src/render/giants/index.ts : createGiantView(id, deps) ─────
export interface ViewDeps { engine: Engine; ocean: OceanApi; sky: SkyApi; land: LandApi; fx: FxApi; region: RegionDef; createFish: CreateFish }
export interface CameraHint { pos: THREE.Vector3; look: THREE.Vector3; fov?: number; w: number /* 0..1 导演镜头权重 */; shake?: number }
/** lean 与提示相对 viewYaw：招式 tell/act 期间镜头 yaw 与 state.viewYaw 相差不得超过 0.5 弧度 */
export interface GiantView { update(f: FrameInfo, s: import('../sim/fight/api').FightState): void; cam?: CameraHint; dispose(): void }
