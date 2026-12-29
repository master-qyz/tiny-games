// 这一页自己的画质表。镜头永远在十几米高往下看，水占九成多画面：平面反射、水下特写、远处的细节都用不上，全裁掉。
// 只改这一页里的 QUALITY，正式游戏的默认不动。清晰度按「一个网页像素里真画几个像素」定：流畅 0.87、均衡 1、精细 1.17；自动降的时候也不许低于 0.86。
import { QUALITY, type Quality } from '../src/render/shared';
import { ATLAS } from '../src/render/fish/model';

export type Tier = 'low' | 'mid' | 'high'; export type Look = 'auto' | Tier;
export const LOOKS: readonly Look[] = ['auto', 'low', 'mid', 'high'], LOOK_NAME: Record<Look, string> = { auto: '自动', low: '流畅', mid: '均衡', high: '精细' };
const DPR = Math.max(1, globalThis.devicePixelRatio || 1);
/** 输出几倍、里面真画几倍（都按网页像素算）。屏幕本身没那么密就照屏幕来 */
const size = (out: number, inn: number) => { const pixelRatio = Math.min(out, DPR); return { pixelRatio, upscale: Math.min(1, inn / pixelRatio) }; };
const BASE: Partial<Quality> = { lean: true, taa: true, pcss: false, ao: false, planar: 0, godrays: false, clouds: 1, caustics: true, fft: 128, cascades: 2, ssr: 0, bloom: true };
const SET: Record<Tier, Partial<Quality>> = {
  low: { ...size(1.3, 0.87), shadow: 768, shadowFar: [[52, 6]], oceanGrid: 88, bloom: false, flora: 0.3, terrain: 0.5, fx: 0.5, lights: 4 },
  mid: { ...size(1.5, 1), ssr: 10, shadow: 1024, shadowFar: [[56, 6]], oceanGrid: 112, flora: 0.4, terrain: 0.6, fx: 0.7, lights: 4 },
  high: { ...size(1.75, 1.17), shadow: 1536, shadowFar: [[56, 6]], oceanGrid: 144, ssr: 12, flora: 0.6, terrain: 0.75, fx: 0.8, lights: 8 },
};
for (const k in SET) Object.assign(QUALITY[k as Tier], BASE, SET[k as Tier]);
ATLAS.k = 0.5; // 鱼在屏上最多百来个像素长
/** 这一档的清晰度倍率最低调到哪，换算下来是每个网页像素 0.86 个真像素 */
export const least = (q: Quality) => Math.min(1, 0.86 / (q.pixelRatio * q.upscale));
