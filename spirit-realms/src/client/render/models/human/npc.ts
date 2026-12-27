/** NPC 与夺宝者的扮相：在 NpcDef.look(帽饰/袍色/色相)之上，为每位角色定下体貌、发须与随身物 */
import { avatarOf, type Avatar } from '../../../../shared/avatar';
import type { NpcDef, PlayerSave } from '../../../../shared/types';
import { hsl, hslHex, lum, mix } from '../gear/mesh';
import { FEM_HAIR, SKINS, outfitOf, type Hat, type Outfit } from './body';
import type { FaceSpec } from './face';

export interface Guise { av?: Avatar; o: Outfit; hold?: string; face: FaceSpec }
interface Spec { fem?: 1; skin: number; hair: string; style: number; robe: number; under: string; acc: string; trim?: string; beard?: Outfit['beard']; extra?: Outfit['extra']; cape?: string; hold?: string; tall?: number; old?: 1; iris?: string }
const S: Record<string, Spec> = {
  npc_qingxuan: { skin: 0, hair: '#e9eef2', style: 5, robe: 1, under: '#ffffff', acc: '#7fb8c8', beard: 'long', hold: '@whisk', tall: 1.05, old: 1, iris: '#4a8aa8' },
  npc_wantong: { skin: 1, hair: '#3a2a22', style: 3, robe: 0, under: '#f0dcb0', acc: '#7a3f2a', beard: 'goatee', extra: 'pack', hold: '@gourd', iris: '#8a5a2a' },
  npc_ouye: { skin: 2, hair: '#4a2a22', style: 3, robe: 2, under: '#3a2a28', acc: '#c9632f', beard: 'short', extra: 'apron', hold: '@mallet', tall: 1.08, iris: '#c0602a' },
  npc_jiangsou: { skin: 1, hair: '#d2d8dc', style: 3, robe: 0, under: '#dfe6e0', acc: '#3f5a5a', beard: 'long', extra: 'fishbag', hold: '@rod', old: 1, iris: '#3a7a9a' },
  npc_saya: { fem: 1, skin: 2, hair: '#3a1f1a', style: 2, robe: 4, under: '#fbe2b8', acc: '#b8315a', extra: 'shawl', hold: '@camelbell', iris: '#d08a2a' },
  npc_wuxiang: { skin: 0, hair: '#2a2440', style: 7, robe: 1, under: '#4a4268', acc: '#8f5bff', trim: '#b8a0e0', cape: '#1c1830', hold: '@scroll', tall: 1.04, iris: '#a060ff' },
  npc_xuelan: { fem: 1, skin: 0, hair: '#9fb8d8', style: 2, robe: 5, under: '#f6fbff', acc: '#5a8fc0', hold: '@lantern', iris: '#5aa8e0' },
  npc_haitang: { fem: 1, skin: 1, hair: '#1f3a4a', style: 6, robe: 4, under: '#e8fbf6', acc: '#ff8fa0', trim: '#fff0d0', hold: '@shell', iris: '#2a9fb8' },
  npc_yunya: { skin: 0, hair: '#5a4a3a', style: 0, robe: 2, under: '#ffffff', acc: '#e0a04a', extra: 'goggles', hold: '@pinwheel', iris: '#3aa890' },
  npc_mengqi: { fem: 1, skin: 0, hair: '#6a5a8a', style: 2, robe: 1, under: '#d8c8f0', acc: '#c88fe0', trim: '#e6d0ff', hold: '@teapot', iris: '#9a6ad0' },
  npc_dushu: { skin: 0, hair: '#8a94a0', style: 3, robe: 3, under: '#5a6a7a', acc: '#7fa8c8', trim: '#a8c0d0', cape: '#1f2a36', beard: 'goatee', hold: '@oar', tall: 1.06, iris: '#7fc8e8' },
  npc_yanqi: { skin: 1, hair: '#3a2f2a', style: 5, robe: 0, under: '#f0e6cc', acc: '#3f7a8a', extra: 'goggles', beard: 'short', hold: '@wrench', iris: '#4a90a0' },
  npc_xiaochi: { skin: 0, hair: '#8a7a6a', style: 3, robe: 2, under: '#ffffff', acc: '#5ad0d8', trim: '#c99a4a', hold: '@posy', tall: 0.86, iris: '#3ad8e8' },
  npc_taixu: { skin: 0, hair: '#e0d8f0', style: 5, robe: 1, under: '#4a3f6e', acc: '#c9a24a', trim: '#ffe08a', cape: '#2a2348', beard: 'long', hold: '@astrolabe', tall: 1.1, old: 1, iris: '#b08aff' },
};
export function guiseOf(d: NpcDef): Guise {
  const h = d.look.hue / 360, main = d.look.robe, fem = [...d.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 2, s: Spec = S[d.id] ?? { fem: fem ? 1 : undefined, skin: d.look.hue % 3, hair: hslHex(h + 0.5, 0.25, 0.24), style: d.look.hue % 8, robe: Math.floor(d.look.hue / 60) % 6, under: '#f2ead8', acc: hslHex(h, 0.5, 0.42) };
  const L = lum(main), bot = d.id === 'npc_xiaochi', o: Outfit = { main, dark: L > 0.5 ? hsl(mix(main, s.acc, 0.35), 0, 0.02, -0.1) : hsl(main, 0.02, 0, -0.1), under: s.under, acc: s.acc, trim: s.trim ?? '#e2bd66', skin: SKINS[s.skin], hair: s.hair, hairStyle: s.style, robe: s.robe, fem: !!s.fem, hat: d.look.hat as Hat, beard: s.beard, extra: s.extra, cape: s.cape, tall: s.tall, bot };
  return { o, hold: s.hold, face: { iris: s.iris ?? s.acc, brow: s.old ? '#c8d0d4' : s.hair, skin: o.skin, fem: o.fem, old: !!s.old, bot } };
}
/** 夺宝者：同一套玩家外观压暗，配头巾/兜帽、蒙面或鬼面、破披风与伤疤 */
export function raiderOf(l: PlayerSave['look']): Guise {
  const b = outfitOf(l), k = (l.hue | 0) % 5, red = ['#a8323c', '#7a2f5a', '#b8562a', '#4a3a6a', '#8a2a2a'][k], o: Outfit = { ...b, main: mix(b.main, '#1f1a26', 0.55), dark: '#17131d', under: '#3a3038', acc: red, trim: '#c9ced6', robe: (l.robe | 0) % 2 ? 2 : 0, hat: k === 1 || k === 3 ? 'hood' : 'bandana', mask: k === 0 || k === 3 ? 'oni' : 'cloth', cape: mix(red, '#120d14', 0.45), extra: 'scars', fem: FEM_HAIR[(l.hair | 0) % 8] };
  const av = avatarOf(l), iris = ['#ff5a4a', '#ffb03a', '#c8ff5a', '#d07aff', '#ff8a3a'][k];
  av.k = { ...av.k, hair: mix(av.k.hair || b.hair, o.dark, .48), main: o.main, sub: o.dark, trim: red, iris }; av.f.mark = k === 1 ? 0 : 3; av.n = 'npc-raider-' + (k === 0 || k === 3 ? 'a' : 'b');
  return { o, av, face: { iris, brow: o.hair, skin: o.skin, fem: o.fem, scar: k !== 1 } };
}
