/** 说明书一样长的采样只念开头的整句，念到够长为止；全文在 Samples 里。绝不拦腰截断 */
export function lead(s: string, max: number) { const l = s.match(/[^.!?\u3002\uff01\uff1f]+(?:[.!?\u3002\uff01\uff1f]+(?!\s|$|[^\x00-\u2e7f])[^.!?\u3002\uff01\uff1f]+)*[.!?\u3002\uff01\uff1f]*\s*/g) ?? [s]; let o = l[0]!; for (const x of l.slice(1)) { if (o.length + x.length > max) break; o += x; } return o.trim(); }
