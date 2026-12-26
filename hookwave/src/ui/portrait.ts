// 人物立绘总入口。画具在 portrait/kit.ts、portrait/wear.ts，配方在 portrait/people*.ts、portrait/cats.ts。
//   personSvg('nana', 'happy')                 160×160 头像，带撞色底
//   personSvg('nana', 'happy', { bust: true }) 240×280 半身，透明底，给对话用
//   faceSvg(npc.face, mood, bg)                旧签名：认得是谁就用专属配方，不认得按词表捏一张
import { NPC_LIST } from '../data/npcs';
import type { NpcDef } from '../data/quests/types';
import { g, setRim, type Mood } from './portrait/kit';
import { PEOPLE1, type Person } from './portrait/people';
import { PEOPLE2 } from './portrait/people2';
import { PEOPLE3 } from './portrait/people3';
import { CATS } from './portrait/cats';
import { generic } from './portrait/generic';
import { backdrop } from './portrait/wear';
export type Face = NpcDef['face']; export type MoodId = Mood;
const ALL: Record<string, Person> = { ...PEOPLE1, ...PEOPLE2, ...PEOPLE3, ...CATS };
export const PEOPLE = Object.keys(ALL);
export const hasPerson = (id: string) => id in ALL;
/** 没画过的人：从 NPCS 的 face 捏一张，记住 */
function made(id: string): Person { const f = NPC_LIST.find((n) => n.id === id)?.face; return (ALL[id] = f ? (f.cat ? ALL.noodle! : generic(f, id)) : ALL.you!); }
/** 心情带一点姿态：垮、挺、歪 */
const POSE: Record<Mood, [rot: number, dy: number]> = { calm: [0, 0], happy: [-2, -2], sad: [5, 5], angry: [2, 2], sly: [6, 0], awe: [-3, -4] };
export function personSvg(id: string, mood: Mood = 'calm', o: { bust?: boolean; bg?: boolean } = {}): string {
  const p = ALL[id] ?? made(id); setRim(p.rim); const L = p.draw(mood), [r, dy] = POSE[mood], t = `translate(0 ${dy})rotate(${((p.tilt ?? 0) + r).toFixed(1)} 0 46)`;
  const art = (L.b ?? '') + (L.hb ? g(t, L.hb) : '') + L.body + g(t, L.f) + (L.p ?? '');
  if (o.bust) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280" class="bust"><g transform="translate(120 118)${p.bust ?? ''}">${art}</g></svg>`;
  const s = 156 * (p.z ?? 1), x = -s / 2, y = -84 + 156 - s + (p.dy ?? 0) * 1; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${s} ${s}" class="face">${o.bg === false ? '' : g(`translate(0 ${p.dy ?? 0})`, backdrop(p.c, p.c2, p.k))}${art}</svg>`;
}
const byFace = new Map<Face, string>();
export function faceSvg(f: Face, mood: Mood = 'calm', bg?: string): string { void bg; if (!byFace.size) for (const n of NPC_LIST) byFace.set(n.face, n.id); const id = byFace.get(f); if (id) return personSvg(id, mood); const k = 'face:' + JSON.stringify(f); ALL[k] ??= f.cat ? ALL.noodle! : generic(f, k); return personSvg(k, mood); }
