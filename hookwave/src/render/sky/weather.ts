// 天气与海域 → 云的形体。每片海有自己的云：sunny 矮胖小积云，stacks 塔状云，rustwater 高空卷云，aurora 薄层云，hush 几乎无云。
import { clamp, lerp, smooth } from '../../core/math';
import type { EnvState, RegionId } from '../../core/types';
import type { V3 } from './model';
import { dec3 } from './palette';

export interface CloudWeather { cover: number; storm: number; over: number; cirrus: number; tower: number; /** 受光面增益 */ lit: number; /** 暗部色相（线性），只取色不取亮度 */ shade: V3 | null }
/** cover 晴天积云覆盖的基准，cirrus 卷云，tower 天边塔云个头，shade 暗部的颜色 */
const OWN: Record<RegionId, { cover: number; cirrus: number; tower: number; shade: string; lit?: number }> = {
  sunny: { cover: 0.52, cirrus: 0.25, tower: 1, shade: '#7FA9EA' }, stacks: { cover: 0.56, cirrus: 0.3, tower: 1.3, shade: '#8E9BE4' }, ember: { cover: 0.5, cirrus: 0.45, tower: 0.8, shade: '#8C78C0' },
  rustwater: { cover: 0.36, cirrus: 0.95, tower: 0.7, shade: '#93A6BA' }, voltage: { cover: 0.7, cirrus: 0.2, tower: 1.3, shade: '#4E7C8C' }, neon: { cover: 0.42, cirrus: 0.5, tower: 0.8, shade: '#5A3FC0' },
  aurora: { cover: 0.42, cirrus: 0.85, tower: 0.7, shade: '#86B6EE' }, hush: { cover: 0.2, cirrus: 0.15, tower: 0, shade: '#7C8CA0' }, skysea: { cover: 0.5, cirrus: 0.6, tower: 1.35, shade: '#A79BE0' },
};
const SHADE = {} as Partial<Record<RegionId, V3>>;
export function weatherOf(e: EnvState): CloudWeather {
  const o = OWN[e.region], c = e.cloud, over = smooth(0.72, 0.97, c) * (1 - 0.55 * smooth(0.3, 0.8, e.ash)), storm = clamp(smooth(0.35, 1, e.lightning) * smooth(0.8, 1, c) + (e.region === 'voltage' ? 0.55 * smooth(0.8, 1, c) : 0));
  // 云量 0.2~0.3 是各海的晴天本色，再多才按天气加；很少时积云整个收掉只留卷云：星空前飘几团小黑影最煞风景
  return { cover: lerp(o.cover * smooth(0.02, 0.2, c), 0.82, smooth(0.32, 0.8, c)) + 0.12 * over, storm, over, cirrus: o.cirrus * (0.6 + 0.6 * smooth(0.1, 0.5, c)), tower: o.tower * (1 - 0.45 * over) * (1 - 0.7 * e.fog), lit: o.lit ?? 1.12, shade: (SHADE[e.region] ??= dec3(o.shade)) };
}
