/** 界面规范(docs/UI.md)里能自动查的几条：颜色与圆角只用定好的那些，不出现渐变色块、毛玻璃与虚影。新样式过不了，先看规范有没有现成的 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import * as DATA from '../src/shared/data';
import { bladeName } from '../src/shared/data/blades';
import { WEAPONS } from '../src/shared/data/weapons';
import type { WeaponType } from '../src/shared/types';

const ROOT = join(import.meta.dirname, '../src/client/ui');
const walk = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.css') ? [p] : []; });
const files = walk(ROOT).map(p => ({ f: p.slice(ROOT.length + 1), s: readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
/** 逐条样式规则：选择器与内容 */
const rules = files.flatMap(({ f, s }) => [...s.matchAll(/([^{};]*)\{([^{}]*)\}/g)].map(m => ({ at: `${f}  ${m[1].trim().slice(-60)}`, b: m[2] })));
const theme = files.find(x => x.f === 'theme.css')!.s;
/** 定好的颜色：主题里带名字的，加上墨、白、黑的半透明 */
const named = new Set([...theme.matchAll(/--[\w-]+:(#[0-9a-f]{3,8})\b/gi)].map(m => m[1].toLowerCase()));
const plain = (c: string) => /^#(17153b|ffffff)[0-9a-f]{0,2}$|^#(fff|000)[0-9a-f]?$/.test(c);
/** 立规范之前就有的零散颜色，只减不增 */
const OLD = new Set(`#00784f #008769 #087250 #0c231b #0d2022 #0f2527 #126abd #1287dd #146cbb #17302c #2b2850 #2c5148 #2d5148 #2f9bff #332c72 #35584f #36317acc #38346a #3b3870 #4b45a0 #4b4775 #504978 #514d76 #514d79 #5fe3b0 #655e91 #6a6594 #6fae9c #72698d #776e9d #7ccf4b #7d75b3 #7fe3ff #827ca0 #857bb3 #8a4bd1 #8a84ad #8a86a8 #8d86a8 #8fce7c #9c96bd #a99fd2 #ac89ff #ada3d4 #b62419 #b692ff #b98bff #bcf5ff #bdb8d6 #c22f22 #c7c1d5 #c9eeff #d6d2e6 #d8d3f0 #d8f3ff #d9d0bf #db2919 #dcd6f6 #ded6ee #ded7ef #e0a63c #e1dbea #e3dfed #e4dbff #e4dff0 #e6deff #e6dfd2 #e7deef #e8dfd2 #e8e1fb #e9e3f2 #eae4f3 #eae5f6 #ece4d6 #ece6f3 #ece6fa #ece7f5 #ede6da #eee7ff #eeeaf7 #ef9900 #efe9ff #efeaf7 #f0eaff #f1edf9 #f3eff9 #f3efff #f6f2ea #ff5a4d00 #ff5a4dcc #ff6b35 #ff7566 #ffb3aa #ffd2c9 #ffdc20d9 #ffe27a #ffe9a800 #ffeeb0 #ffefa6 #fff3e2`.split(' '));

describe('界面规范', () => {
  it('接招提示不拦点击，也不能让灵阵的随行位点不动', () => {
    const hud = rules.filter(r => r.at.startsWith('hud/') && /pointer-events:\s*none/.test(r.b));
    expect(hud.filter(r => /(?:  |,\s*)\.follow(?:,|$)/.test(r.at))).toEqual([]);
    expect(hud.some(r => r.at.endsWith('.hud .follow'))).toBe(true);
    expect(hud.some(r => r.at.endsWith('.hud .state-ring'))).toBe(true);
  });
  it('颜色只从主题里取，不另写色号', () => {
    const bad = rules.flatMap(r => [...r.b.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(m => m[0].toLowerCase()).filter(c => !named.has(c) && !plain(c) && !OLD.has(c)).map(c => `${r.at}  ${c}`));
    expect(bad, '用 theme.css 里的颜色变量').toEqual([]);
  });
  it('圆角三大一小，左下收尖；整圆、细条与斜切小条除外', () => {
    const ok = (v: string) => { const p = v.replace('!important', '').split('/')[0].trim().split(/\s+(?![^(]*\))/); return p.length === 1 ? /^(50%|100%|40%|0|100px|inherit|var\(--[\w-]+\)|[0-5](\.\d+)?px|\.[0-2]\d*em|\.3\d?em)$/.test(p[0]) : p.length === 4 && new Set(p).size > 1; };
    expect(rules.flatMap(r => [...r.b.matchAll(/border-radius:([^;]+)/g)].filter(m => !ok(m[1])).map(m => `${r.at}  ${m[1]}`)), '用 --rad 那一组').toEqual([]);
    /* --rad 本身就是四个数，再拼进四个数里整条会失效，角就成了直的 */ expect(rules.filter(r => /border-radius:[^;]*var\(--rad[\w-]*\)\s+\S|border-radius:[^;]*\S\s+var\(--rad/.test(r.b)).map(r => r.at)).toEqual([]);
  });
  it('平涂：不用毛玻璃和虚影', () => {
    expect(rules.filter(r => /backdrop-filter|filter:[^;]*blur\(/.test(r.b)).map(r => r.at)).toEqual([]);
    const soft = (v: string) => v.split(/,(?![^(]*\))/).some(x => { const n = x.replace(/inset/, '').trim().split(/\s+(?![^(]*\))/).filter(t => /^-?[\d.]|^calc|^max|^var\(--(e|sr-w)/.test(t)); return n.length > 2 && parseFloat(n[2]) > 0; });
    expect(rules.flatMap(r => [...r.b.matchAll(/box-shadow:([^;]+)/g)].filter(m => soft(m[1]) && !/\.edge$|^\S+\s+\.hud \.edge/.test(r.at)).map(m => `${r.at}  ${m[1]}`)), '阴影不带模糊；屏幕四周的受伤红光除外').toEqual([]);
  });
});

describe('标题字库', () => {
  /** 从 woff2 里读出收了哪些字：只解 cmap（4、12 两种格式） */
  const charsOf = (path: string) => {
    const b = readFileSync(join(ROOT, path)), n = b.readUInt16BE(12), num = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = b[p++]; v = v * 128 + (x & 127); if (!(x & 128)) break; } return v; }; let p = 48, at = 0, cmap = -1;
    for (let i = 0; i < n; i++) { const f = b[p++], id = f & 63, ver = f >> 6; if (id === 63) p += 4; let len = num(); if (id === 10 || id === 11 ? ver !== 3 : ver) len = num(); if (id === 0) cmap = at; at += len; }
    const d = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(cmap), out = new Set<number>();
    for (let i = 0; i < d.readUInt16BE(2); i++) { const o = d.readUInt32BE(8 + i * 8), fmt = d.readUInt16BE(o); if (fmt === 4) { const s = d.readUInt16BE(o + 6); for (let j = 0; j < s; j += 2) for (let c = d.readUInt16BE(o + 16 + s + j), e = d.readUInt16BE(o + 14 + j); c <= e && c < 65535; c++) out.add(c); } else if (fmt === 12) for (let j = 0; j < d.readUInt32BE(o + 12); j++) for (let c = d.readUInt32BE(o + 16 + j * 12), e = d.readUInt32BE(o + 20 + j * 12); c <= e; c++) out.add(c); }
    return out;
  };
  it('所有会当标题写出来的名字，字都在两套标题字库里，不夹一个别的字体', () => {
    const names = new Map<string, string>(), add = (s?: string) => { for (const c of s ?? '') if (c > '⺀' && !names.has(c)) names.set(c, s!); };
    for (const s of DATA.SPECIES) { add(s.name); add(s.rune.name); add(s.ult.name); for (const f of Object.values(s.forms)) { add(f.name); add(f.skill.name); } for (const w of Object.keys(WEAPONS) as WeaponType[]) add(bladeName(s.id, w)); }
    for (const v of Object.values(DATA)) if (Array.isArray(v)) for (const x of v as { name?: string; title?: string }[]) { add(x?.name); add(x?.title); }
    expect(names.size).toBeGreaterThan(1000); for (const f of ['lhblack', 'smiley']) { const has = charsOf(`../assets/fonts/${f}.woff2`); expect(has.size, f).toBeGreaterThan(2000); expect([...names].filter(([c]) => !has.has(c.codePointAt(0)!)).map(([c, s]) => `${c}（${s}）`), f).toEqual([]); }
  });
});
