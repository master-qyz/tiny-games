// 主循环里与画面无关的几件：手感变速、教到才出现、镜头不钻山、外观旗标。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Director } from '../src/game/camera';
import { Deck } from '../src/game/deck';
import { Feel } from '../src/game/feel';
import { Story } from '../src/game/story';
import { Coach } from '../src/game/coach';
import { Tutor } from '../src/game/tutor';
import type { Game } from '../src/game/game';
import type { Stage } from '../src/game/stage';
import type { FightEvent, FightInput, FightSimApi, FightState } from '../src/sim/fight/api';
import { bot, createFight, plainSetup } from '../src/sim/fight/index';
import type { UiApi } from '../src/ui/api';
import { fishOf } from './fight.fixture';

const DT = 1 / 60, idle = (): FightInput => ({ lean: [0, 0], reel: false, give: false, strike: false, bait: false, skill: 0 }) as unknown as FightInput;
const state = () => createFight(plainSetup(fishOf('fx3b', 3), 3, 3)).state as FightState;
const run = (f: Feel, s: FightState, sec: number) => { const k: number[] = []; for (let t = 0; t < sec; t += DT) k.push(f.tick(DT, s, true)); return k; };

describe('手感', () => {
  it('平时不动时间；BREAK 先停、再慢放、弹过头一点、然后归一', () => {
    const f = new Feel(), s = state(); expect(run(f, s, 0.5).every((k) => k === 1)).toBe(true);
    f.events([{ k: 'break' } as FightEvent], s); const k = run(f, s, 1.6); expect(Math.min(...k)).toBeLessThan(0.1); expect(k.filter((x) => x > 0.2 && x < 0.35).length).toBeGreaterThan(12); expect(Math.max(...k)).toBeGreaterThan(1.02); expect(Math.max(...k)).toBeLessThan(1.4); expect(k.at(-1)).toBe(1);
  });
  it('连着挨打不会一卡一卡；多拍里的单拍从不停', () => {
    const f = new Feel(), s = state(), hit = { k: 'counter', move: 'cut', tech: 'oppose', grade: 'good', combo: 1 } as FightEvent; let lost = 0;
    for (let i = 0; i < 20; i++) { f.events([hit], s); for (const k of run(f, s, 0.05)) lost += (1 - k) * DT; } expect(lost).toBeLessThan(0.35);
    const g = new Feel(); g.events([{ k: 'beat', i: 0, grade: 'perfect' } as FightEvent], s); expect(run(g, s, 0.2).every((k) => k === 1)).toBe(true);
  });
  it('停下来的时候倍率仍大于零，关掉画面时不动', () => { const f = new Feel(), s = state(); f.events([{ k: 'landed', perfect: true } as unknown as FightEvent], s); expect(f.tick(DT, s, false)).toBe(1); for (const k of run(f, s, 2)) expect(k).toBeGreaterThan(0); });
  it('减弱动态：时间照样放慢，镜头不推', () => { const f = new Feel(), s = state(); f.calm = true; f.events([{ k: 'break' } as FightEvent], s); expect(f.punch).toBe(0); expect(Math.min(...run(f, s, 0.3))).toBeLessThan(0.5); });
  it('把真实时间按倍率喂给模拟，结果与不变速的一模一样', () => {
    const once = (feel: boolean) => { const sim = createFight(plainSetup(fishOf('fx3b', 11), 3, 11)) as FightSimApi, b = bot(1, 5), f = new Feel(); let acc = 0; for (let n = 0; n < 60 * 600 && (sim.state.phase as string) !== 'done'; n++) { acc += DT * f.k; while (acc >= DT - 1e-9 && (sim.state.phase as string) !== 'done') { acc -= DT; sim.step(b(sim.state, sim.ctx)); } const ev = sim.drain(); if (feel) { f.events(ev, sim.state); f.tick(DT, sim.state, true); } } const r = sim.result(); return [r.outcome, r.time, sim.state.fish.x]; };
    expect(once(true)).toEqual(once(false));
  });
});

describe('教到才出现', () => {
  const setup = () => { const shown: string[][] = [], ghosts: string[] = [], ui = { hudParts: (p: readonly string[] | null) => shown.push([...(p ?? ['*'])]), ghost: (c: string, p: string) => { ghosts.push(c + ':' + p); return () => {}; } } as unknown as UiApi; return { t: new Tutor(() => ui), shown, ghosts }; };
  it('开场第一竿只有提竿键；咬实那一刻停下来等人，按了就走', () => {
    const { t, ghosts } = setup(); t.coach = new Coach(() => fishOf('mahi', 4)); expect(t.start(true, -1)).toEqual(['strike']); const s = state(); s.phase = 'bite'; s.bite = { t: 1, state: 'take', nibbles: 0, takeAt: 1, motif: s.fish.sp.motif } as FightState['bite'];
    expect(t.tick(DT, s, idle())).toBeLessThan(0.1); expect(ghosts).toEqual(['strike:tap']); expect(t.tick(DT, s, { ...idle(), strike: true })).toBe(1);
  });
  it('等人有个头：六秒没动静，时间照走', () => { const { t } = setup(); t.coach = new Coach(() => fishOf('mahi', 4)); t.start(true, -1); const s = state(); s.phase = 'bite'; s.bite = { t: 1, state: 'take', nibbles: 0, takeAt: 1, motif: s.fish.sp.motif } as FightState['bite']; let sec = 0; while (t.tick(DT, s, idle()) < 1 && sec < 20) sec += DT; expect(sec).toBeGreaterThan(5.5); expect(sec).toBeLessThan(6.5); });
  it('开场之后每打一条多露一样，搏鱼里的四样齐了就全开', () => { const { t } = setup(); const n = [0, 1, 2].map((c) => t.start(false, c)!.length); expect(n).toEqual([6, 7, 9]); expect(t.start(false, 3)).toBeUndefined(); expect(t.start(false, 400)).toBeUndefined(); });
  it('头一回遇到的手法停在判定点上，方向对了就放行', () => {
    const { t, ghosts } = setup(); t.start(false, 9); const s = state(); s.phase = 'fight'; s.move = { tech: 'oppose', shown: 'oppose', phase: 'act', t: 0.1, need: [-1, 0] } as unknown as FightState['move']; expect(t.tick(DT, s, idle())).toBe(1);
    t.events([{ k: 'teach', tech: 'oppose' } as FightEvent]); expect(t.tick(DT, s, idle())).toBeLessThan(0.1); expect(ghosts.at(-1)).toBe('stick:left'); expect(t.tick(DT, s, { ...idle(), lean: [-1, 0] })).toBe(1);
  });
  it('头两次失手把弦韧还回来，第三次不还；练熟了的不还', () => {
    const go = (fam: Record<string, number>) => { const { t } = setup(); t.start(false, 9); t.known(fam); const line = { hp: 50, hpMax: 100 }, sim = { state: { line } } as unknown as FightSimApi, tell = { k: 'tell', move: 'cut', tech: 'oppose' } as FightEvent, miss = { k: 'counter', move: 'cut', tech: 'oppose', grade: 'miss', combo: 0 } as FightEvent, out: number[] = []; for (let i = 0; i < 3; i++) { line.hp = 50; t.events([tell]); t.mercy.event!(sim, { k: 'hurt', v: 7, src: 'miss' } as FightEvent); t.events([miss]); out.push(line.hp - 50); } return out; };
    expect(go({})).toEqual([7, 7, 0]); expect(go({ oppose: 3 })).toEqual([0, 0, 0]);
  });
});

describe('镜头', () => {
  const stage = (height: (x: number, z: number) => number, cols: [number, number, number][] = [], region = 'sunny') => { let cuts = 0; const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000), st = { engine: { camera, cut: () => { cuts++; } }, region: { id: region }, splitOn: false, seaAt: () => 0, land: { heightAt: height, colliders: (x: number, z: number, r: number) => cols.filter((c) => Math.hypot(c[0] - x, c[1] - z) < c[2] + r) } } as unknown as Stage; return { d: new Director(st), camera, get cuts() { return cuts; } }; };
  it('山挡在中间就推到山前，看得见主角', () => {
    const s = stage((x, z) => (Math.abs(z - 15) < 2.5 && Math.abs(x) < 20 ? 9 : -20)); s.d.to('x', 0); for (let i = 0; i < 90; i++) { s.d.put(new THREE.Vector3(0, 4, 20), new THREE.Vector3(0, 1, 0)); s.d.apply(DT, i * DT); } expect(s.camera.position.z).toBeLessThan(12.6); expect(s.camera.position.y).toBeGreaterThanOrEqual(1);
  });
  it('开阔水面上一动不动；浮冰矮，镜头高过它就不躲', () => {
    for (const s of [stage(() => -20), stage(() => -20, [[0, 12, 4]], 'aurora')]) { s.d.to('x', 0); for (let i = 0; i < 60; i++) { s.d.put(new THREE.Vector3(0, 6, 20), new THREE.Vector3(0, 4, 0)); s.d.apply(DT, i * DT); } expect(s.camera.position.z).toBeCloseTo(20, 3); }
  });
  it('只有画面真的跳了才清时间历史', () => { const s = stage(() => -20); const at = (z: number) => { s.d.put(new THREE.Vector3(0, 4, z), new THREE.Vector3(0, 1, z - 20)); s.d.apply(DT, 0); }; s.d.to('a', 0); at(50); const n = s.cuts; expect(n).toBe(1); s.d.snap(); at(50.1); expect(s.cuts).toBe(n); s.d.snap(); at(80); expect(s.cuts).toBe(n + 1); });
});

describe('自己的船', () => {
  const ship = () => { const root = new THREE.Object3D(), hull = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 8, 8, 4, 32)), roof = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 4, 8, 1, 16)), mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 6, 24, 12)); roof.position.set(0, 2.6, 1.5); mast.position.set(0, 3, 3); const merged = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 8, 4, 4, 40)); root.add(hull, roof, mast, merged); root.position.set(40, 3, -20); root.rotation.y = 0.7; return root; };
  it('棚顶算，桅杆不算；镜头在棚子后面就抬到越过棚顶，在侧面不动', () => {
    const d = new Deck(); d.fit(ship(), 'a', 8, 2); expect(d.at(0, 1.5)).toBeGreaterThan(2.5); expect(d.at(0, -3)).toBeCloseTo(0.5, 1); expect(d.at(5, 0)).toBeLessThan(-50); expect(d.at(0, 3)).toBeLessThan(3);
    const head = new THREE.Vector3(0, 2, -2.6); const up = d.lift(new THREE.Vector3(0.6, 2.8, 4), head); expect(up).toBeGreaterThan(0.8); expect(up).toBeLessThan(6); expect(d.lift(new THREE.Vector3(0.6, 2.8 + up + 0.01, 4), head)).toBeLessThan(0.02); expect(d.lift(new THREE.Vector3(5, 2.6, -2.6), head)).toBe(0);
  });
  it('伞贴着头顶时绕开，不把镜头逼成俯视；让开之后不来回换边', () => {
    const root = new THREE.Object3D(), roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 1.8, 12, 1, 12)); roof.position.set(0, 2.9, 1.5); root.add(roof); const d = new Deck(); d.fit(root, 'b', 4, 3); const head = new THREE.Vector3(0, 2, 0), cam = new THREE.Vector3(0.2, 3, 4.2), flat = d.lift(cam, head); expect(flat).toBeGreaterThan(1.5);
    const a = d.swing(cam, head, 0); expect(Math.abs(a)).toBeGreaterThan(0.3); expect(d.swing(cam, head, a)).toBe(a); cam.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); expect(d.lift(cam, head)).toBeLessThan(flat * 0.45); expect(d.swing(new THREE.Vector3(0, 3, -4), head, 0)).toBe(0);
  });
});

describe('旁白', () => {
  const rig = () => { const flags: Record<string, number> = {}, said: string[] = [], ends: (() => void)[] = []; let cleared = 0; const g = { prologue: false, progress: { s: { flags, lv: 1 }, run: (c: { id: string; v: number }) => { flags[c.id] = c.v; return []; } }, apply: () => undefined, ui: { subtitle: () => { cleared++; return Promise.resolve(); } }, subtitle: (l: { text: string }[]) => { said.push(...l.map((x) => x.text)); return new Promise<void>((r) => ends.push(r)); } } as unknown as Game; return { g: new Story(g), said, ends, cleared: () => cleared }; };
  const state = { fish: { sp: { id: 'sardine' }, inst: {} } } as unknown as FightState, tell = { k: 'tell', move: 'cut', tech: 'oppose' } as FightEvent, teach = { k: 'teach', tech: 'oppose' } as FightEvent;
  it('教学条亮着的那一下老师不开口，再遇见时才说；认得的招头一回就说', () => {
    const a = rig(); a.g.fight(teach, state); a.g.fight(tell, state); expect(a.said).toEqual([]); a.g.fight(tell, state); expect(a.said.length).toBeGreaterThan(0); const n = a.said.length; a.g.fight(tell, state); expect(a.said.length).toBe(n);
    const b = rig(); b.g.fight(tell, state); expect(b.said.length).toBeGreaterThan(0);
  });
  it('催人抛竿的那句，竿已经抛出去就不说了；等不得的话先把排着的撤掉', async () => {
    for (const still of [true, false]) { const r = rig(); expect(r.g.sub('opening_radio', { tail: () => still })).toBe(true); expect(r.said).toHaveLength(2); r.ends[0]!(); await Promise.resolve(); await Promise.resolve(); expect(r.said).toHaveLength(still ? 3 : 2); }
    const r = rig(); r.g.sub('opening_bite', { now: true }); expect(r.cleared()).toBe(1); expect(r.g.sub('opening_bite', { now: true })).toBe(false); expect(r.cleared()).toBe(1);
  });
});
