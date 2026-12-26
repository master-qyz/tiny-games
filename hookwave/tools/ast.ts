// 用 Vite 自带的解析器（rolldown/oxc）取 TypeScript 语法树，给 cjk.ts、i18n.ts 用。typescript 7 没有同步的 JS 接口。
import { parseAst } from 'rolldown/parseAst';
export interface Node { type: string; start: number; end: number; [k: string]: unknown }
export const parse = (src: string, file = 'a.ts'): Node => parseAst(src, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' }, file) as unknown as Node;
export function walk(n: unknown, f: (n: Node, up: Node[]) => void | false, up: Node[] = []): void {
  if (Array.isArray(n)) { for (const x of n) walk(x, f, up); return; } if (!n || typeof n !== 'object') return; const o = n as Node;
  if (typeof o.type === 'string') { if (f(o, up) === false) return; up = [...up, o]; } for (const k in o) if (k !== 'type' && k !== 'start' && k !== 'end') { const v = o[k]; if (v && typeof v === 'object') walk(v, f, up); }
}
export const lineAt = (src: string) => { const nl = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') nl.push(i + 1); return (p: number) => { let a = 0, b = nl.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (nl[m]! <= p) a = m; else b = m - 1; } return a + 1; }; };
