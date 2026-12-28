import type { Graph } from './graph';
import loops from './loops.json';

const urls: Record<string, string> = __SINGLE__ ? {} : import.meta.glob<string>('../assets/music/*.m4a', { query: '?url', import: 'default', eager: true });
/** 三处秘境共用一首 */
const SHARED: Record<string, string> = { tomb: 'realm', mirage: 'realm', maw: 'realm' };
const url = (id: string) => __SINGLE__ ? undefined : urls[`../assets/music/${id}.m4a`];
const combat = (id: string) => id === 'battle' || id === 'boss';
interface Slot { abort: AbortController; users: number; buffer?: AudioBuffer | null }
interface Voice { id: string; src: AudioBufferSourceNode; gain: GainNode; origin: number }
interface Request { id: string; fade: number; ready: (ok: boolean) => void }

/** 当前世界、战斗和换场共用三个位置，解码中和淡出中的曲目也占位。 */
export class Tracks {
  private slots = new Map<string, Slot>();
  private voice: Voice | null = null;
  private pending: Request | null = null;
  private resume: { id: string; offset: number } | null = null;
  constructor(private g: Graph) {}

  play(id: string | null, fade: number, ready: (ok: boolean) => void) {
    if (id) id = SHARED[id] ?? id;
    this.pending = null;
    if ((!id || !combat(id)) && this.resume?.id !== id) this.resume = null;
    if (!id || !url(id) || globalThis.navigator?.onLine === false) {
      this.stop(fade, id); this.trim(null); ready(false); return;
    }
    if (this.voice?.id === id) { this.trim(id); ready(true); return; }
    this.pending = { id, fade, ready };
    if (this.slots.get(id)?.buffer === null) this.slots.delete(id);
    this.sync();
  }

  private trim(id: string | null) {
    for (const [key, slot] of this.slots) {
      if (slot.users || key === id || (id && (key === 'battle' || key === this.resume?.id))) continue;
      slot.abort.abort(); this.slots.delete(key);
    }
  }

  private sync() {
    const req = this.pending, id = req?.id ?? this.voice?.id ?? null;
    this.trim(id);
    if (!id) return;
    if (req) {
      const slot = this.load(req.id);
      if (slot && slot.buffer !== undefined) {
        this.pending = null;
        let ok = false;
        if (slot.buffer) {
          try { ok = this.start(req, slot, slot.buffer); } catch { /* 解码结果不可用 */ }
        }
        if (!ok) this.stop(req.fade, req.id);
        req.ready(ok);
      }
    }
    if (!this.pending && this.voice) this.load('battle');
  }

  private load(id: string) {
    const cached = this.slots.get(id), path = url(id);
    if (!path || cached || this.slots.size >= 3) return cached;
    const slot: Slot = { abort: new AbortController(), users: 0 };
    this.slots.set(id, slot);
    const timeout = setTimeout(() => slot.abort.abort(), 15000);   // 一首一兆多，弱网也给足时间
    void fetch(path, { signal: slot.abort.signal }).then(async r => {
      if (!r.ok) return null;
      const data = await r.arrayBuffer();
      return slot.abort.signal.aborted ? null : this.g.c.decodeAudioData(data);
    }).catch(() => null).then(buffer => {
      clearTimeout(timeout);
      if (this.slots.get(id) !== slot) return;
      slot.buffer = buffer;
      this.sync();
    });
    return slot;
  }

  private start({ id, fade }: Request, slot: Slot, buffer: AudioBuffer) {
    const c = this.g.c, t = c.currentTime, loop = loops[id as keyof typeof loops];
    // 常规解码器已按 MP4 编辑列表去掉前置帧，另有解码器会保留完整的 AAC 首帧。
    // 曲子先放前奏，再在 loopStart～loopEnd 之间循环；length 是去掉编码前置帧后的净长。
    const extra = Math.round((buffer.duration - loop.length) * 44100);
    const delay = Math.abs(extra - 1024) < 64 ? 1024 / 44100 : 0;
    if (buffer.duration < loop.loopEnd + delay) return false;
    const src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = loop.loopStart + delay; src.loopEnd = loop.loopEnd + delay;
    const offset = this.resume?.id === id ? this.resume.offset : delay;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + fade);
    src.connect(gain).connect(this.g.music);
    src.onended = () => { src.disconnect(); gain.disconnect(); slot.users--; this.sync(); };
    src.start(t, offset); slot.users++;
    this.stop(fade, id);
    if (!combat(id)) this.resume = null;
    this.voice = { id, src, gain, origin: t - offset }; return true;
  }

  private stop(fade: number, next: string | null) {
    const v = this.voice; if (!v) return;
    const { src, gain, id } = v, t = this.g.c.currentTime;
    if (next && combat(next) && !combat(id)) {
      const pos = t - v.origin;
      this.resume = { id, offset: pos < src.loopEnd ? pos : src.loopStart + (pos - src.loopStart) % (src.loopEnd - src.loopStart) };
    }
    const p = gain.gain, level = p.value;
    p.cancelScheduledValues(t); p.setValueAtTime(level, t); p.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade); this.voice = null;
  }
}
