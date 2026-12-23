/** 采样库：按键名生成波形的纯函数，主线程与 Worker 共用。键：n:噪声 l:循环 d:鼓:变体 t:乐器:midi i:混响时长:暗度:采样率 */
import { MODALS, PLUCKS, SR, drum, impulse, loopWave, modal, mtof, noise, pluck, type NoiseKind, type Wave } from './dsp';
export interface Raw { sr: number; ch: Wave[] }
/** 截掉听不见的尾巴，省内存也省混音 */
const trim = (b: Wave, th = 0.0028) => { let n = b.length; while (n > 64 && Math.abs(b[n - 1]) < th) n--; if (n > b.length * 0.95) return b; const o = b.slice(0, Math.min(b.length, n + 640)), f = Math.min(640, o.length); for (let i = 0; i < f; i++) o[o.length - 1 - i] *= i / f; return o; };
export function generate(key: string): Raw {
  const [k, a, b, c] = key.split(':'); switch (k) {
    case 'n': return { sr: SR, ch: [noise(a as NoiseKind, a === 'b' ? 6 : 4)] }; case 'l': return { sr: SR, ch: [loopWave(a)] }; case 'd': return { sr: SR, ch: [trim(drum(a, +b + 1))] };
    case 'i': return { sr: +c, ch: impulse(+a, +b, +c) }; default: return { sr: SR, ch: [trim(a in PLUCKS ? pluck(mtof(+b), PLUCKS[a]) : modal(mtof(+b), MODALS[a]))] };
  }
}
