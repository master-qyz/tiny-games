import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelHold, holdProps, released, tapProps } from '../src/client/ui/press';

function pad() {
  const win = new EventTarget(), el = Object.assign(new EventTarget(), { setPointerCapture() {}, classList: { add() {}, remove() {} } });
  vi.stubGlobal('window', win);
  const send = (type: string, pointerId = 1) => (type === 'lostpointercapture' ? el : win).dispatchEvent(Object.assign(new Event(type), { pointerId, clientX: 2, clientY: 3 }));
  const down = (props: Record<string, any>, pointerId = 1, pointerType = 'touch', button = 0) => props.onPointerDown({ currentTarget: el, pointerId, pointerType, button, clientX: 2, clientY: 3, preventDefault() {}, stopPropagation() {} });
  return { el: el as unknown as HTMLElement, send, down };
}
afterEach(() => { window.dispatchEvent(new Event('blur')); vi.unstubAllGlobals(); });
describe('按住的键', () => {
  for (const end of ['pointercancel', 'lostpointercapture', 'blur', 'pagehide', '卸载']) it(end + '只松开一次，下次轻点正常', () => {
    const { el, down, send } = pad(), log: string[] = [];
    const key = () => holdProps((d, e) => log.push(d ? '按' : released(e) ? '用' : '撤'));
    down(key()); if (end === '卸载') cancelHold(el); else send(end); send('pointerup');
    down(key()); send('pointerup'); send('lostpointercapture'); expect(log).toEqual(['按', '撤', '按', '用']);
  });
  it('同一键重绘后第二根接手，旧手指松开不触发，鼠标左键可再点', () => {
    const { down, send } = pad(), tap = vi.fn();
    down(tapProps(tap)); down(tapProps(tap), 2); send('pointerup'); expect(tap).not.toHaveBeenCalled();
    send('pointerup', 2); down(tapProps(tap), 1, 'mouse', 2); send('pointerup'); expect(tap).toHaveBeenCalledTimes(1);
    down(tapProps(tap), 1, 'mouse'); send('pointerup'); expect(tap).toHaveBeenCalledTimes(2);
  });
});
