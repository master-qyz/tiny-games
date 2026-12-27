import { afterEach, describe, expect, it } from 'vitest';
import { KEY_IDS, KEYS, bind, capOf, codeName, keyName, keyOf, setKeys } from '../src/ui/keymap';
import { lead } from '../src/ui/lead';
import { pickMarks } from '../src/ui/marks';
import { SOULS } from '../src/data/souls';
describe('键位重设', () => {
  afterEach(() => setKeys({}));
  it('改一颗：键帽跟着变，改回原样就不留痕迹', () => { const k = bind('strike', 'KeyT')!; expect(k).toEqual({ strike: 'KeyT' }); setKeys({ keys: k }); expect(keyName('strike')).toBe('T'); expect(capOf('F')).toBe('F'); expect(bind('strike', KEYS.strike[0])).toEqual({}); });
  it('撞上别人就两家对换，永远没有两个动作共用一颗键', () => {
    let keys = {}; const pool = ['KeyT', 'KeyW', 'Space', 'KeyF', 'Digit1', 'KeyQ', 'KeyM'];
    for (let i = 0; i < 60; i++) { const n = bind(KEY_IDS[(i * 7) % KEY_IDS.length]!, pool[(i * 3) % pool.length]!); expect(n).not.toBeNull(); keys = n!; setKeys({ keys }); const l = KEY_IDS.map(keyOf); expect(new Set(l).size, l.join()).toBe(l.length); }
  });
  it('菜单要用的键不许占', () => { for (const c of ['Escape', 'Enter', 'Tab', 'ArrowUp', '']) expect(bind('reel', c), c).toBeNull(); });
  it('任务本跟着收线那颗键走', () => { setKeys({ keys: bind('reel', 'KeyU')! }); expect(keyName('quest')).toBe('U'); expect(codeName('Numpad4')).toBe('Num 4'); });
});
describe('球星卡上的采样说明', () => {
  it('只取整句，小数点不算句末', () => { expect(lead("Bends for 0.8 seconds and can't snap. Then it hurts a lot.", 40)).toBe("Bends for 0.8 seconds and can't snap."); expect(lead('张力过顶弯0.8秒。线不断。好！', 14)).toBe('张力过顶弯0.8秒。线不断。'); expect(lead('no full stop', 4)).toBe('no full stop'); });
  it('全部采样都能取出一句完整的话', () => { for (const [id, s] of Object.entries(SOULS)) for (const r of [1, 2, 3] as const) { const d = s.desc(r), l = lead(d, 120); expect(d.startsWith(l), id).toBe(true); expect(/[.!?]["')]?$/.test(l), `${id} ${l}`).toBe(true); } });
});
describe('罗盘', () => {
  const at = (kind: string, x: number, z: number, main = false) => ({ kind, x, z, main }) as never;
  it('同一类只留最近的一个，主线永远在，画在最上层', () => { const m = pickMarks({ x: 0, z: 0, yaw: 0, markers: [at('zone', 0, -100), at('birds', 0, -50), at('harbor', 300, 0), at('home', 900, 0), at('quest', 0, 800, true)] }); expect(m.map((x) => x.kind)).toEqual(['harbor', 'birds', 'quest']); expect(m[2]!.main).toBe(true); });
  it('正前方是 0，右手边为正', () => { const [a] = pickMarks({ x: 0, z: 0, yaw: 0, markers: [at('zone', 0, -100)] }), [b] = pickMarks({ x: 0, z: 0, yaw: 0, markers: [at('zone', 100, 0)] }); expect(a!.a).toBeCloseTo(0); expect(b!.a).toBeGreaterThan(0); });
});
