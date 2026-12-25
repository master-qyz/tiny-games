// 极简类型化事件总线
export class Bus<M extends object> {
  private m = new Map<keyof M, Set<(p: never) => void>>();
  on<K extends keyof M>(k: K, f: (p: M[K]) => void): () => void { let s = this.m.get(k); if (!s) this.m.set(k, (s = new Set())); s.add(f as never); return () => s!.delete(f as never); }
  emit<K extends keyof M>(k: K, p: M[K]) { const s = this.m.get(k); if (s) for (const f of [...s]) (f as (p: M[K]) => void)(p); }
  clear() { this.m.clear(); }
}
