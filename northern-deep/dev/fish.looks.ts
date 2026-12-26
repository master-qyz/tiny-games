// 预览用的测试外观：每种体型一条，挑该类鱼最典型的配色。
import type { BodyPlan, FishLook, LookExtra, PatternKind, RGB, Species } from '../src/core/types';
type Lite = Pick<Species, 'id' | 'look' | 'tier' | 'clan'>;
const c = (back: RGB, side: RGB, belly: RGB, fin: RGB, accent?: RGB, eye?: RGB) => ({ back, side, belly, fin, accent, eye });
const L: Record<BodyPlan, Omit<FishLook, 'body'>> = {
  fusiform: { h: 0.24, w: 0.17, tail: 'lunate', tailSize: 1.15, dorsal: { shape: 'split', size: 1, at: 0.33 }, col: c([0.012, 0.03, 0.075], [0.42, 0.47, 0.52], [0.78, 0.8, 0.8], [0.62, 0.46, 0.05], [0.95, 0.72, 0.05]), pat: { kind: 'counter', amt: 0.5 }, shine: 0.75, irid: 0.25 },
  slab: { h: 0.4, tail: 'round', col: c([0.32, 0.05, 0.035], [0.62, 0.13, 0.07], [0.78, 0.45, 0.34], [0.5, 0.09, 0.05], [0.1, 0.35, 0.7]), pat: { kind: 'spots', scale: 20, amt: 0.9, col: [0.15, 0.45, 0.85] }, shine: 0.12 },
  disc: { col: c([0.8, 0.6, 0.03], [0.92, 0.75, 0.05], [0.95, 0.85, 0.3], [0.9, 0.68, 0.02], [0.02, 0.05, 0.3]), pat: { kind: 'stripesV', scale: 9, amt: 0.9, col: [0.02, 0.06, 0.35] }, shine: 0.15 },
  eel: { h: 0.085, tail: 'pointed', col: c([0.14, 0.09, 0.02], [0.4, 0.28, 0.06], [0.6, 0.48, 0.2], [0.3, 0.2, 0.04]), pat: { kind: 'rosette', scale: 22, amt: 0.95, col: [0.03, 0.02, 0.01] }, shine: 0.05 },
  ray: { col: c([0.02, 0.035, 0.06], [0.05, 0.08, 0.12], [0.75, 0.78, 0.78], [0.03, 0.05, 0.08]), pat: { kind: 'spots', scale: 17, amt: 0.85, col: [0.7, 0.78, 0.8] }, shine: 0.05 },
  flat: { col: c([0.17, 0.12, 0.06], [0.3, 0.22, 0.12], [0.85, 0.82, 0.76], [0.22, 0.16, 0.08], [0.7, 0.3, 0.05]), pat: { kind: 'mottle', scale: 12, amt: 0.7, col: [0.06, 0.045, 0.03] }, shine: 0.02 },
  shark: { col: c([0.06, 0.075, 0.09], [0.16, 0.19, 0.21], [0.78, 0.79, 0.77], [0.08, 0.1, 0.115]), shine: 0.06 },
  bill: { col: c([0.006, 0.02, 0.08], [0.16, 0.24, 0.36], [0.7, 0.74, 0.78], [0.012, 0.035, 0.16], [0.1, 0.3, 0.8]), pat: { kind: 'stripesV', scale: 14, amt: 0.5, col: [0.12, 0.35, 0.75] }, shine: 0.6, irid: 0.35 },
  angler: { col: c([0.03, 0.022, 0.02], [0.075, 0.05, 0.042], [0.11, 0.075, 0.06], [0.07, 0.045, 0.04], undefined, [0.35, 0.5, 0.5]), pat: { kind: 'mottle', scale: 9, amt: 0.6 }, extras: ['lure'], glow: { col: [0.3, 1, 0.9], amt: 0.8, kind: 'spots' }, shine: 0.02 },
  puffer: { col: c([0.22, 0.17, 0.05], [0.55, 0.46, 0.18], [0.9, 0.88, 0.8], [0.6, 0.5, 0.15], undefined, [0.1, 0.5, 0.45]), pat: { kind: 'spots', scale: 22, amt: 0.9, col: [0.04, 0.03, 0.015] }, extras: ['spikes'], shine: 0.05 },
  box: { col: c([0.75, 0.52, 0.02], [0.9, 0.68, 0.03], [0.95, 0.82, 0.25], [0.85, 0.6, 0.05]), pat: { kind: 'spots', scale: 16, amt: 1, col: [0.02, 0.02, 0.05] }, shine: 0.08 },
  squid: { col: c([0.42, 0.08, 0.05], [0.72, 0.36, 0.28], [0.88, 0.75, 0.68], [0.6, 0.25, 0.2], undefined, [0.55, 0.6, 0.6]), pat: { kind: 'spots', scale: 40, amt: 0.6, col: [0.35, 0.04, 0.03] }, translucent: 0.15, irid: 0.4, shine: 0.2 },
  octo: { col: c([0.28, 0.06, 0.03], [0.5, 0.15, 0.07], [0.8, 0.62, 0.5], [0.4, 0.1, 0.05], undefined, [0.7, 0.5, 0.1]), pat: { kind: 'net', scale: 18, amt: 0.6, col: [0.7, 0.4, 0.25] }, shine: 0.05 },
  jelly: { col: c([0.55, 0.3, 0.6], [0.65, 0.5, 0.85], [0.8, 0.6, 0.9], [0.7, 0.4, 0.75], [0.8, 0.2, 0.5]), translucent: 0.8, glow: { col: [0.5, 0.4, 1], amt: 0.3, kind: 'line' } },
  horse: { snout: 0.5, dorsal: { shape: 'low', size: 0.8 }, col: c([0.62, 0.42, 0.1], [0.85, 0.62, 0.18], [0.95, 0.82, 0.45], [0.95, 0.85, 0.6]), pat: { kind: 'bands', scale: 12, amt: 0.4, col: [0.4, 0.24, 0.06] }, extras: ['crest'], shine: 0.15 },
  whale: { col: c([0.025, 0.035, 0.045], [0.06, 0.08, 0.095], [0.6, 0.62, 0.62], [0.05, 0.065, 0.08]), shine: 0.05 },
  ribbon: { col: c([0.35, 0.42, 0.5], [0.7, 0.76, 0.82], [0.75, 0.8, 0.85], [0.8, 0.06, 0.05], [0.95, 0.12, 0.08]), pat: { kind: 'spots', scale: 40, amt: 0.6, col: [0.05, 0.1, 0.25] }, extras: ['crest'], shine: 0.9, irid: 0.3 },
  sunfish: { col: c([0.12, 0.14, 0.16], [0.34, 0.37, 0.39], [0.6, 0.62, 0.62], [0.15, 0.17, 0.19]), pat: { kind: 'mottle', scale: 9, amt: 0.35, col: [0.6, 0.63, 0.65] }, shine: 0.15 },
  crab: { col: c([0.32, 0.045, 0.02], [0.62, 0.13, 0.04], [0.85, 0.62, 0.42], [0.55, 0.1, 0.03], [0.9, 0.5, 0.2]), shine: 0.05 },
  turtle: { col: c([0.05, 0.05, 0.02], [0.24, 0.17, 0.06], [0.72, 0.65, 0.42], [0.12, 0.14, 0.08], [0.7, 0.55, 0.25]), shine: 0.05 },
  catfish: { col: c([0.05, 0.05, 0.04], [0.14, 0.13, 0.09], [0.55, 0.52, 0.42], [0.09, 0.085, 0.065]), pat: { kind: 'mottle', scale: 10, amt: 0.4 }, extras: ['barbel'], shine: 0.08 },
  flying: { col: c([0.015, 0.05, 0.18], [0.35, 0.48, 0.66], [0.88, 0.9, 0.93], [0.2, 0.38, 0.62], [0.05, 0.12, 0.35]), shine: 0.7, irid: 0.3 },
  koi: { tail: 'fan', col: c([0.88, 0.84, 0.76], [0.92, 0.88, 0.82], [0.95, 0.92, 0.88], [0.9, 0.82, 0.72]), pat: { kind: 'patch', scale: 5, amt: 1, col: [0.85, 0.11, 0.02] }, shine: 0.2 },
  gar: { col: c([0.07, 0.085, 0.035], [0.24, 0.25, 0.12], [0.6, 0.58, 0.44], [0.2, 0.17, 0.07]), pat: { kind: 'spots', scale: 20, amt: 0.8, col: [0.03, 0.03, 0.015] }, shine: 0.3 },
  nautilus: { col: c([0.7, 0.62, 0.5], [0.85, 0.8, 0.7], [0.92, 0.89, 0.82], [0.75, 0.5, 0.35], undefined, [0.3, 0.2, 0.12]), pat: { kind: 'stripesV', scale: 14, amt: 1, col: [0.38, 0.08, 0.02] }, shine: 0.15, irid: 0.2 },
  dragon: { col: c([0.01, 0.14, 0.12], [0.05, 0.36, 0.28], [0.75, 0.62, 0.3], [0.65, 0.12, 0.04], [0.85, 0.55, 0.12], [0.95, 0.6, 0.05]), pat: { kind: 'scales', scale: 1, amt: 0.6, col: [0.005, 0.05, 0.05] }, extras: ['antler', 'whiskers', 'beard'], shine: 0.45, irid: 0.3 },
};
export const ALL_PLANS = Object.keys(L) as BodyPlan[];
export const demo = (b: BodyPlan): Lite => ({ id: 'demo_' + b, tier: 5, clan: 'reef', look: { body: b, ...L[b] } });
export const ALL_PATTERNS: PatternKind[] = ['plain', 'counter', 'stripesV', 'stripesH', 'spots', 'rosette', 'mottle', 'net', 'bands', 'patch', 'gradient', 'scales', 'cracks', 'stars', 'runes'];
const PC: Partial<Record<PatternKind, RGB>> = { spots: [0.9, 0.85, 0.7], net: [0.85, 0.75, 0.4], bands: [0.92, 0.93, 0.95], patch: [0.75, 0.1, 0.03], gradient: [0.85, 0.2, 0.05], scales: [0.01, 0.03, 0.06], stars: [0.85, 0.95, 1], runes: [0.3, 0.95, 0.85], cracks: [0.95, 0.8, 0.35] };
export const demoPattern = (k: PatternKind, body: BodyPlan): Lite => ({ id: 'pat_' + k, tier: 5, clan: 'reef', look: { body, h: body === 'slab' ? 0.42 : undefined, col: c([0.015, 0.06, 0.11], [0.06, 0.24, 0.33], [0.55, 0.6, 0.55], [0.05, 0.2, 0.3], k === 'bands' ? [0.01, 0.01, 0.015] : undefined), pat: { kind: k, col: PC[k], amt: 0.95 }, shine: 0.2, glow: k === 'runes' || k === 'stars' ? { col: [0.3, 0.9, 1], amt: 0.7, kind: 'pattern' } : undefined } });
export const ALL_EXTRAS: LookExtra[] = ['barbel', 'horn', 'lure', 'crest', 'armor', 'beard', 'antler', 'coral', 'streamers', 'sail', 'spikes', 'tusks', 'halo', 'shipwreck', 'moss', 'crystals', 'lavaCracks', 'icicles', 'hammer', 'saw', 'crown', 'wings', 'whiskers', 'eyespots', 'lantern'];
const EB: Partial<Record<LookExtra, BodyPlan>> = { barbel: 'catfish', horn: 'whale', lure: 'angler', hammer: 'shark', saw: 'shark', whiskers: 'dragon', antler: 'dragon', beard: 'koi', wings: 'koi', streamers: 'disc', sail: 'fusiform', shipwreck: 'slab', armor: 'gar', tusks: 'slab', icicles: 'whale', halo: 'koi', crest: 'ribbon' };
export const demoExtra = (x: LookExtra): Lite => { const body = EB[x] ?? 'slab', d = L[body]; return { id: 'ex_' + x, tier: 7, clan: 'ancient', look: { body, ...d, ...(body === 'slab' ? { col: c([0.07, 0.085, 0.07], [0.2, 0.22, 0.16], [0.5, 0.48, 0.38], [0.12, 0.13, 0.1], [0.75, 0.42, 0.1]), pat: { kind: 'mottle' as const, scale: 7, amt: 0.6 } } : {}), extras: [x] } }; };
