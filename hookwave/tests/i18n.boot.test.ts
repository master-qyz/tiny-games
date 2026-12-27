// 开机选语言：网址 → 玩家选过的 → 浏览器语言；沙盒里 localStorage 一碰就抛错也要能记住。
import { afterEach, describe, expect, it, vi } from 'vitest';
interface World { search?: string; stored?: string | null; name?: string; langs?: string[]; sandbox?: boolean }
async function boot(w: World) {
  vi.resetModules(); const store = new Map<string, string>(w.stored ? [['hookwave.lang', w.stored]] : []), no = () => { throw new DOMException('denied', 'SecurityError'); };
  const win = { name: w.name ?? '' }, html = { lang: 'en' }, loc = { search: w.search ?? '', href: `https://x.test/play${w.search ?? ''}`, reload: vi.fn(), replace: vi.fn() };
  vi.stubGlobal('window', win); vi.stubGlobal('document', { documentElement: html }); vi.stubGlobal('location', loc); vi.stubGlobal('navigator', { languages: w.langs ?? ['en-US'], language: 'en-US' });
  vi.stubGlobal('localStorage', w.sandbox ? { getItem: no, setItem: no } : { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  const b = await import('../src/i18n/boot'), i = await import('../src/i18n'); return { b, i, win, html, loc, store };
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('选语言', () => {
  it('什么都没有就是英文，地区写法跟浏览器', async () => { const { i, html } = await boot({ langs: ['en-GB'] }); expect(i.lang()).toBe('en'); expect(i.locale()).toBe('en-GB'); expect(html.lang).toBe('en'); });
  it('网址里的最优先，其次是存下来的', async () => { expect((await boot({ search: '?lang=xx' })).i.t('Save')).toMatch(/^\[.+\]$/); expect((await boot({ stored: 'xx' })).i.lang()).toBe('xx'); expect((await boot({ search: '?lang=en', stored: 'xx' })).i.lang()).toBe('en'); });
  it('网址里带地区、写大写也认', async () => { for (const x of ['zh-CN', 'ZH', 'zh-hant']) expect((await boot({ search: `?lang=${x}` })).i.lang(), x).toBe('zh'); expect((await boot({ search: '?lang=en-US', langs: ['zh-CN'] })).i.lang()).toBe('en'); });
  it('不认得的、没有译文的语言退回英文', async () => { expect((await boot({ search: '?lang=tlh', langs: ['sw'] })).i.lang()).toBe('en'); expect((await boot({ stored: '../evil' })).i.lang()).toBe('en'); });
  it('Intl 不认的地区标签不会让启动失败', async () => { const { i } = await boot({ langs: ['en-US@posix'] }); expect(i.locale()).toBe('en'); expect(i.t('{0}', 1.5)).toBe('1.5'); });
  it('沙盒里记在 window.name 上', async () => { const a = await boot({ sandbox: true }); a.b.setLang('xx'); expect(a.win.name).toBe('hookwave.lang=xx'); expect(a.loc.reload).toHaveBeenCalledOnce(); expect((await boot({ sandbox: true, name: a.win.name })).i.lang()).toBe('xx'); });
  it('换语言：存下来再重新载入；网址里写着语言就连网址一起改', async () => { const a = await boot({}); a.b.setLang('de'); expect(a.store.get('hookwave.lang')).toBe('de'); expect(a.loc.reload).toHaveBeenCalledOnce(); const b = await boot({ search: '?q=low&lang=xx' }); b.b.setLang('en'); expect(b.loc.replace).toHaveBeenCalledWith('https://x.test/play?q=low&lang=en'); expect(b.loc.reload).not.toHaveBeenCalled(); });
  it('选单里只有带译文包的语言', async () => { const { b, i } = await boot({}); const packs = Object.keys(import.meta.glob('../src/i18n/packs/*.ts')).map((f) => f.split('/').at(-1)!.slice(0, 2)); expect(b.HAVE[0]).toBe('en'); for (const l of b.HAVE.slice(1)) expect(packs).toContain(l); expect(b.HAVE).not.toContain('xx'); expect(i.LANGS.map((l) => l.id)).not.toContain('xx'); });
  it('有译文包就装得上，数字也按那种语言写', async () => { for (const l of (await boot({})).b.HAVE.slice(1)) { const { i, html } = await boot({ langs: [l] }); expect(i.lang()).toBe(l); expect(html.lang.startsWith(l)).toBe(true); } });
});
