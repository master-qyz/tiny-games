// 图标与立绘：id 查得全、路径没有坏数、每个人每种表情都画得出来。重叠率要栅格化，在 dev/ui-art.html?s=overlap 里算。
import { describe, expect, it } from 'vitest';
import type { Tech } from '../src/core/types';
import { NPC_LIST } from '../src/data/npcs';
import { SPECIES } from '../src/data/species';
import { iconIds, iconSvg } from '../src/ui/icons/set';
import { GLYPHS, glyphSvg, keycapSvg, padkeySvg } from '../src/ui/icons/glyph';
import { logoSvg } from '../src/ui/icons/logo';
import { TECH_STEPS, techAct, techSvg } from '../src/ui/icons/tech';
import { PEOPLE, faceSvg, hasPerson, personSvg, type MoodId } from '../src/ui/portrait';
import { fishSvg } from '../src/ui/portrait-fish';
const ok = (s: string) => { expect(s).toMatch(/^<svg /); expect(s).not.toMatch(/NaN|undefined|Infinity|null/); expect((s.match(/<g[ >]/g) ?? []).length).toBe((s.match(/<\/g>/g) ?? []).length); };
const MOODS: MoodId[] = ['calm', 'happy', 'sad', 'angry', 'sly', 'awe'];
describe('图标', () => {
  it('旧 id 与约定的新 id 都在', () => { const has = new Set(iconIds()); for (const k of 'camera pause play close back next check plus minus up down lock search gear trash sound help full rotate mouse eye hook bait rod reel line weight compass anchor helm sail wind depth crate pin dock bird bottle coin pearl token star book quest home heart save fish scale crown skull clear cloudy mist rain storm snow aurora ash still moon sun heavy flow volt frost crew drift rig remix give lean strike off guard stam hype clam globe sea:sunny sea:stacks sea:ember sea:rustwater sea:voltage sea:neon sea:aurora sea:hush sea:skysea odds1 odds5 rare1 rare5 mood:calm mood:testy mood:wild mood:sly mood:shy mood:sleepy'.split(' ')) expect(has.has(k), k).toBe(true); });
  it('每个都画得出', () => { for (const k of iconIds()) ok(iconSvg(k)); for (const k of GLYPHS) ok(glyphSvg(k)); for (const k of ['KeyA', 'Space', '→', 'LMB', 'F5', '<']) ok(keycapSvg(k)); for (const k of 'a b x y lb rb lt rt ls rs dpad start back'.split(' ')) ok(padkeySvg(k)); for (const k of ['wide', 'square', 'share'] as const) { ok(logoSvg(k)); ok(logoSvg(k, { mono: true, plate: true })); } });
  it('手法盘：每步、镜像、动起来', () => { for (const t of Object.keys(TECH_STEPS) as Tech[]) for (let step = 0; step < TECH_STEPS[t].length; step++) for (const x of [-1, 0, 1]) for (const tm of [null, 0.17, 0.5]) for (const phase of ['tell', 'do'] as const) ok(techSvg(t, { step, x, y: 0, t: tm, phase, close: 0.5, spin: x < 0 ? -1 : 1 })); expect(techAct('bow', 0)).toBe('lean'); expect(techAct('bow', 1)).toBe('strike'); expect(techAct('still')).toBe('off'); });
});
describe('立绘', () => {
  it('数据里的每个人都有专属画像', () => { for (const n of NPC_LIST) expect(hasPerson(n.id), n.id).toBe(true); });
  it('六种表情、两种画幅都没有坏数', () => { for (const id of PEOPLE) for (const m of MOODS) { ok(personSvg(id, m)); ok(personSvg(id, m, { bust: true })); } });
  it('没画过的人也有脸，且各不相同', () => { const a = faceSvg({ cloth: '#2F5FD0', hat: 'cap', hair: 'long' }), b = faceSvg({ cloth: '#FF4D5E', hair: 'afro', extra: ['glasses'] }); ok(a); ok(b); expect(a.length).not.toBe(b.length); });
});
describe('鱼', () => { it('全部鱼种：彩色、金色、剪影', () => { for (const f of Object.values(SPECIES)) { ok(fishSvg(f.look)); ok(fishSvg(f.look, { gold: true })); const s = fishSvg(f.look, { sil: true }); ok(s); expect(s).not.toContain('rgb('); } }); });
