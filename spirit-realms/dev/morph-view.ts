/** 幻化陈列：arms 十六种兵器 / veil 显隐 / garb 九代衣装 / ride 骑乘。由 gear-views.ts 接入，参数见各处 */
import type { SpeciesDef, WeaponType } from '../src/shared/types';
import { avatarOf, defaultAvatar, presets } from '../src/shared/avatar';
import { getSpecies } from '../src/shared/data';
import { BLADES } from '../src/shared/data/blades';
import { createArm } from '../src/client/render/models/gear';
import { newEnv } from '../src/client/render/models/gear/anim';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { loadAvatar } from '../src/client/render/models/human/avatar-load';
import { dress, garbOf } from '../src/client/render/models/human/garb';
import { Mount } from '../src/client/render/ents/mount';
import { SPECIES } from '../src/shared/data';

export const ARMS: WeaponType[] = ['sword', 'greatsword', 'dagger', 'spear', 'hammer', 'scythe', 'bow', 'staff', 'gun', 'cannon', 'fist', 'whip', 'fan', 'ring', 'umbrella', 'lute'];
const NAME: Record<WeaponType, string> = { sword: '剑', greatsword: '巨剑', dagger: '双匕', spear: '长枪', hammer: '战锤', scythe: '镰刀', bow: '弓', staff: '法杖', gun: '铳', cannon: '炮', fist: '拳套', whip: '鞭', fan: '扇', ring: '环', umbrella: '伞', lute: '琴' };
export const morphViews = (x: any) => {
  const { THREE, items, q, Q } = x;
  const wear = (t: number, hand = 'sword') => ({ hand: `arm_${hand}_${t}`, head: 'hat_' + t, body: 'coat_' + t, feet: 'boot_' + t, wrist: 'cuff_' + t });
  /** 每种兵器一格：tier=代数(或 all 九代铺开) sp=灵兽(空=素的；auto=按 BLADES 找会化这种刃的) */
  const arms = () => {
    const types = q('type') ? q('type').split(',') as WeaponType[] : ARMS, tiers = q('tier') === 'all' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : q('tier', '2').split(',').map(Number), sps = q('sp').split(',');
    for (const t of types) for (const tr of tiers) for (const s0 of sps) {
      const sp = s0 === 'auto' ? Object.keys(BLADES).filter(k => BLADES[k].includes(t))[+q('nth', '0')] ?? Object.keys(BLADES).find(k => getSpecies(k)?.forms.weapon.kind === t) : s0 || null, g = createArm(t, tr, sp ?? null, Q.has('shiny')), o = new THREE.Group(), k = new THREE.Group(); k.add(g.root); o.add(k);
      k.rotation.set(+q('rx', '0'), +q('ry', '-1.05'), +q('rz', '0')); if (g.pieces.length === 1) g.pieces[0].inst.root.position.set(0, 0, 0); if (g.shell) g.shell.root.position.set(0, 0, 0); const lone = g.pieces.length === 1, long = ['spear', 'staff', 'scythe', 'hammer'].includes(t), H = t === 'greatsword' ? 2 : long ? 2.2 : t === 'whip' ? 1.6 : lone ? 1.25 : 0.95; k.scale.setScalar(1.7 / H); k.position.y = t === 'spear' || t === 'staff' || t === 'scythe' ? -0.1 : t === 'bow' ? 0 : t === 'lute' ? 0.4 : t === 'gun' || t === 'cannon' || t === 'fist' || t === 'ring' ? -0.05 : -0.5; const e = newEnv(); e.look.set(0, 0, 30); e.open = 1; e.spread = 1; e.ground = -9; if (Q.has('morph')) { g.soul(1, 1.45, 0.01, 2); g.long(0.13); }
      items.push({ o, label: `${NAME[t]}·${tr} ${sp ? getSpecies(sp)!.name : '素'} ${g.pieces.reduce((a, p) => a + p.inst.bp.tris, 0)}`, tick: (dt: number, T: number) => { e.dt = dt; e.t = T; g.update(dt, { anim: 'idle', speed: 0, t: T }, e); } });
    }
  };
  const man = async (label: string, av: any, gear: any, drive: (h: HumanExt, s: any, t: number, dt: number) => void) => {
    const look = { hue: 0, hair: 0, skin: 0, robe: 0, av }, A = avatarOf(look); await loadAvatar(A); await loadAvatar(dress(A, garbOf(gear.wear))); const h = createHuman(look) as HumanExt, w = new THREE.Group(), k = new THREE.Group(); k.add(h.root); w.add(k); k.position.y = -0.9; k.rotation.y = +q('ry', '-0.45'); h.setGear(gear); const s: any = { anim: 'idle', speed: 0, t: 0 }; let T = 0;
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), new THREE.MeshLambertMaterial({ color: '#8fb8a8' })); d.rotation.x = -Math.PI / 2; d.receiveShadow = true; d.position.y = -0.902; w.add(d); items.push({ o: w, label, h, tick: (dt: number) => { T += dt; s.t += dt; if (s.cast) { s.cast.t += dt; if (s.cast.t > s.cast.dur) s.cast = undefined; } drive(h, s, T, dt); h.update(dt, s); } }); return h;
  };
  const AV = () => q('av') ? presets.find(p => p.id === q('av'))!.av : defaultAvatar;
  /** 显隐四状态：sp=兵,甲,遁,器(可多套，/ 分隔) st=quiet,armor,relic,morph… */
  const veil = async () => { for (const set of q('set', 'leafox,leafox,leafox,leafox').split('/')) { const [a, b, c, d] = set.split(','), t = +q('tier', '2'); for (const st of q('st', 'quiet,armor,wing,relic,morph,after').split(',')) await man(st + ' ' + (getSpecies(b ?? a)?.name ?? ''), AV(), { weapon: a, armor: b ?? a, wing: c ?? a, relic: d ?? a, wear: wear(t, q('hand', 'sword')) }, (h, s) => { s.anim = q('a', 'idle'); s.speed = +q('go', '0'); if (st === 'morph') h.setMorph(a); else if (st !== 'quiet' && st !== 'after') h.hold(st as 'armor', true); else if (st === 'after') { for (const x of ['armor', 'wing', 'relic'] as const) h.hold(x, h.anim.combat === 0 && s.t < 0.22); } }); } };
  /** 每种体型 × 九代：av=f1,m3 kind=兵器 */
  const garb = async () => { for (const id of q('avs', 'f3,m3').split(',')) for (const t of q('tier', '0,1,2,3,4,5,6,7,8').split(',').map(Number)) await man(`${id} 第${t}代`, presets.find(p => p.id === id)!.av, { weapon: q('sp') || undefined, wear: { ...wear(t, q('hand', 'sword')), ...(Q.has('nohat') ? { head: undefined } : {}) } }, (_h, s) => { s.anim = q('a', 'idle'); s.speed = +q('go', '0'); }); };
  /** 骑乘：sp=逐只(空=全部，p/n 分页) go=速度 a=动作 ry=朝向 */
  const ride = async () => { const ids = q('sp') ? q('sp').split(',') : SPECIES.map(s => s.id).slice(+q('p', '0') * +q('n', '52'), (+q('p', '0') + 1) * +q('n', '52')); for (const id of ids) { const look = { hue: 0, hair: 0, skin: 0, robe: 0, av: AV() }, A = avatarOf(look), t = +q('tier', '2'), wr = wear(t); await loadAvatar(A); await loadAvatar(dress(A, garbOf(wr))); const h = createHuman(look) as HumanExt, w = new THREE.Group(), g = new THREE.Group(), mt = new Mount(id, Q.has('shiny')), ry = +q('ry', '1.2'); w.add(g); g.position.y = -0.47 * +q('ch', '1.2') + +q('fy', '0.25'); h.setGear({ wear: wr } as any); g.add(mt.m.root, h.root); const s: any = { anim: q('a', 'run'), speed: +q('go', '9'), t: 0 }, hov = mt.def.hover; let T = 0; mt.t = 9;
      const d = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), new THREE.MeshLambertMaterial({ color: '#8fb8a8' })); d.rotation.x = -Math.PI / 2; d.receiveShadow = true; g.add(d); const sway = +q('sway', '0'); items.push({ o: w, label: `${getSpecies(id)!.name} ${mt.def.gait} ${mt.pose.seat}`, h, mt, tick: (dt: number) => { T += dt; s.t += dt; s.airborne = s.anim === 'jump' || s.anim === 'fall'; mt.place(0, hov, 0, ry + Math.sin(T * 1.5) * sway, dt); mt.step(dt, s); s.ride = mt.pose; h.update(dt, s); mt.seat(h.root, 0, 0, 0); } }); } };
  void (0 as unknown as SpeciesDef); return { arms, veil, garb, ride };
};
