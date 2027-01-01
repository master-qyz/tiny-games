// node --test tools/replay.test.mjs  转场边界和机器人收尾。整趟对照另跑 node tools/sim/replay.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/game/run.js';
import { fresh } from '../src/game/fresh.js';
import { Input } from '../src/core/input.js';
import { Bus } from '../src/core/util.js';
import { sink } from '../src/heist/mods/kit/shot.js';
import { install } from './bot-chase.mjs';

test('切场景丢掉旧的移动、按下和松开，没松手的方向下一帧再接上', () => {
  const I = Object.create(Input.prototype), names = ['up', 'down', 'left', 'right', 'run', 'action', 'throw', 'tool', 'tool2', 'tool3', 'flash', 'pause'];
  Object.assign(I, { b: Object.fromEntries(names.map((n) => [n, { down: true, pressed: true, released: false, held: 1, _src: new Set(['bot']) }])), move: { x: 1, y: 0 }, run: true, stick: { active: true }, holding: {}, _live: true, keys: new Map([['KeyW', 'up'], ['KeyQ', 'tool'], ['KeyR', 'tool2'], ['KeyG', 'flash']]), _st: { id: null }, el: { dataset: {} }, tb: {}, _wheel() {}, setWheel() {}, setAim() {} });
  Object.defineProperty(I.tb, 'action', { value: { classList: { toggle() {} } } });
  I.setLayout(null); assert.deepEqual(I.move, { x: 0, y: 0 }); assert.ok(!I.run && !I.stick.active && !I.holding && !I._live);
  for (const b of Object.values(I.b)) assert.ok(!b.down && !b.pressed && !b.released && !b._p && !b._r && !b.held);
  I._resume(); assert.ok(I.b.up.down && !I.b.tool.down && !I.b.tool2.down && !I.b.tool3.down && !I.b.flash.down);
});

test('整包投篮按车编号，换车从头算', () => {
  const packs = [], S = { take: { lock: (it) => it } };
  for (let i = 0; i < 2; i++) {
    S.van = { packNo: 0, load(it, o) { packs.push(o.pack); return null; } };
    for (let n = 0; n < 2; n++) sink(S, {}, [{ it: {} }], {});
  }
  assert.deepEqual(packs, [1, 2, 1, 2]);
});

test('同一个场景，搬货司机只跟这趟的搭档走，追逐中断也要还回原来的设置', async (t) => {
  for (const k of ['__vr', '__bots', '__bot', '__botRun', '__chaseStart', '__chaseRun']) { const old = Object.getOwnPropertyDescriptor(globalThis, k); t.after(() => { if (old) Object.defineProperty(globalThis, k, old); else delete globalThis[k]; }); }
  const T = { chaser: { lag: { exit: 1 } } }, S = { phase: 'intro', mods: { list: [{ id: 'chase', T }] }, player: { pos: { x: 0, z: 0 } }, guards: { list: [] }, van: { cap: 1 }, bus: new Bus(), noise() {}, run: createRun(fresh(7), { place: 'casino', kind: 'special', seed: 5 }) };
  const I = { device: 'touch', aimBy: 'touch', stick: { active: false }, bot: null, use(d) { this.device = d; } }, V = globalThis.__vr = { cur: S, input: I, step() {}, finishHeist() {} };
  const finish = V.finishHeist, noise = S.noise, check = () => {
    assert.equal(V.finishHeist, finish); assert.equal(S.noise, noise); assert.equal(S.bus.m.get('loaded').size, 0); assert.equal(globalThis.__bot, undefined); assert.equal(I.bot, null);
    assert.equal(I.device, 'touch'); assert.equal(I.aimBy, 'touch'); assert.deepEqual(T, { chaser: { lag: { exit: 1 } } });
  };
  const { Body } = await import('./bots/core.js'); await import('./bots/bank.js'); install();
  const a = new Body(S, {}), b = new Body(S, {}), bank = __bots.drivers.get('bank');
  bank.tasks(S, {}, a); assert.ok(a.bank); assert.ok(!b.bank); assert.equal(globalThis.__bot, undefined);
  bank.tasks(S, {}, b); assert.notEqual(b.bank, a.bank);
  assert.throws(() => __botRun({ until: () => { throw new Error('停下'); } }), /停下/); check();
  const opt = { input: 'key', skill: 'good', tune: { chaser: { lag: { exit: 2 } } } }, c = __chaseStart(opt);
  assert.equal(T.chaser.lag.exit, 2); assert.equal(I.device, 'kbm'); c.end(); check();
  V.step = () => { if (T.chaser.lag.exit === 2) throw new Error('追逐中断'); }; assert.throws(() => __chaseRun(opt), /追逐中断/); check();
});
