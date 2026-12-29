// 设备识别、摇杆、扳机、断线和震动可以不用浏览器就验。实际走页面和真按键见 bot-pad.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pad, STD, kindOf } from '../src/core/pad.js';
import { PAD } from '../src/data/tune/input.js';
import { haptics } from '../src/core/haptics.js';
import { prefs } from '../src/core/prefs.js';
import { setDevice, keyText } from '../src/core/keys.js';

test('在 Deck 上接了别的手柄，照手上那只画；系统只报通用设备时保留掌机提示', () => {
  globalThis.desktop = { deck: true };
  try {
    for (const [id, kind, a, b, trigger] of [['Steam Deck Vendor: 28de','deck','A','B','R2'],['Xbox 360 Controller Vendor: 045e','xbox','A','B','RT'],['DualSense Wireless Controller Vendor: 054c','ps','✕','○','R2'],['Gamepad','deck','A','B','R2']]) {
      assert.equal(kindOf(id), kind); setDevice('pad', kind); assert.deepEqual(['ok','back','toss','nitro'].map(keyText), [a,b,trigger,trigger]);
    }
    setDevice('kbm'); assert.equal(keyText('action'), 'E');
  } finally { delete globalThis.desktop; }
});
test('死区、扳机边沿、事件和轮询两种断线各报一次；菜单不震，关了不震', () => {
  const events = new EventTarget(), log = [], g = { connected: true, mapping: 'standard', index: 0, id: 'DualSense', axes: [0,0,0,0], buttons: [], vibrationActuator: { playEffect: (k, v) => log.push(v), reset: () => log.push('停') } };
  const tell = (type) => events.dispatchEvent(Object.assign(new Event(type), { gamepad: g }));
  globalThis.addEventListener = events.addEventListener.bind(events); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [g] }, configurable: true });
  let lost = 0; const pad = new Pad({ ongone: () => lost++ }); tell('gamepadconnected'); g.axes = [PAD.in / 2,0,PAD.out,-PAD.out]; pad.poll();
  assert.equal(pad.x, 0); assert.ok(Math.abs(Math.hypot(pad.lx,pad.ly) - 1) < 1e-6 && pad.ly > 0);
  g.buttons[STD.RT] = { value: PAD.trig / 2 }; assert.ok(!pad.poll().hit(STD.RT)); g.buttons[STD.RT].value = 1;
  assert.ok(pad.poll().hit(STD.RT)); assert.ok(!pad.poll().hit(STD.RT)); g.buttons[STD.RT].value = 0; assert.ok(pad.poll().up(STD.RT));
  haptics.bind({ input: { pad, device: 'pad' } }); for (const k of ['click','hover','tab','open','close']) haptics.fire(k);
  assert.equal(log.length, 0); haptics.fire('hit'); assert.equal(log.length, 1); assert.ok(log[0].strongMagnitude > 0);
  prefs.rumble = 0; haptics.stop(); haptics.fire('crash'); haptics.feel('pop'); assert.equal(log.length, 2); assert.equal(log[1], '停');
  g.connected = false; pad.poll(); tell('gamepaddisconnected'); assert.equal(lost, 1); assert.equal(pad.lx, 0); assert.equal(pad.motor(), null);
  g.connected = true; pad.poll(); tell('gamepaddisconnected'); assert.equal(lost, 2); assert.ok(!pad.on);
});
