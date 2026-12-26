import { describe, expect, it } from 'vitest';
import { REGION_ORDER } from '../src/core/types';
import { bpOf, seaCol } from '../src/ui/theme';
import { depthText, lenText, massText, num, setUnits, spanText } from '../src/ui/dom';
import { plain } from '../src/ui/rich';
const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
describe('设计系统', () => {
  it('每片海的主色压在墨底上读得清，且九个互不相同', () => { const c = REGION_ORDER.map(seaCol); for (const x of c) expect(contrast(x, '#071427'), x).toBeGreaterThanOrEqual(4.5); expect(new Set(c).size).toBe(c.length); });
  it('彩底墨字与 foam 字的对比', () => { for (const x of ['#ff4d5e', '#ffc933', '#1fe0d2', '#d4ff3a', '#ff7a00', '#2f9bff']) expect(contrast(x, '#071427'), x).toBeGreaterThanOrEqual(4.5); expect(contrast('#9db4cc', '#0e2240')).toBeGreaterThanOrEqual(4.5); });
  it('五种断点落在该落的屏上', () => { expect([[844, 390], [960, 540], [1180, 820], [1440, 900], [1920, 1080]].map(([w, h]) => bpOf(w!, h!))).toEqual(['phone', 'small', 'pad', 'desk', 'xl']); });
  it('单位随设置换', () => {
    setUnits('metric'); expect([lenText(0.42), lenText(3.2), lenText(1400), massText(0.3), massText(42), depthText(18)]).toEqual(['42 cm', '3.2 m', '1.4 km', '300 g', '42 kg', '18 m']);
    setUnits('imperial'); expect([lenText(0.42), lenText(1.826), lenText(3.2), massText(42)]).toEqual(['16.5 in', '6 ft 0 in', '10 ft 6 in', '92.6 lb']); setUnits('metric');
  });
  it('数字与时长', () => { expect(num(128400)).toBe('128.4K'); expect(num(-0.2)).toBe('0'); expect(spanText(3600 * 9.4)).toBe('9 h 24 min'); });
  it('图标占位可以剥掉', () => { expect(plain('Hold {reel} until {line} Line glows')).toBe('Hold until Line glows'); });
});
