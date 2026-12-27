// Voltage Bay 有名字的三条。
import type { NamedFish } from './types';
export const NM_VOLTAGE: NamedFish[] = [
  {
    id: 'nm_voltage_1', name: 'Left Sock', epithet: "So that's where they go", by: 'watts', region: 'voltage', spot: 'l1', sp: 'kiteray', len: 3.2, tier: 5,
    over: { stat: { speed: 1.15, agility: 1.2, temper: 0.8 }, moves: [{ id: 'skyrun', p: { dist: 14 } }, { id: 'cut' }, { id: 'zigzag', w: 0.6 }], strings: undefined, look: { col: { back: [0.05, 0.12, 0.3], side: [0.82, 0.8, 0.74], belly: [0.9, 0.88, 0.84], fin: [0.6, 0.06, 0.04], accent: [0.86, 0.6, 0.06] } } },
    d: 1.64, sec: 126, stam: 0.96, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { remix: 4.02, flow: 1.23, drift: 1.73, heavy: 1.41, rig: 1.41 }, when: { weather: ['storm'] }, call: { bait: 'shiny', depth: [0, 4] },
    clue: 'Cliff Eddy in a storm, top 4 m, something shiny. Take your washing in first.',
    rule: 'Stay tight to charge up. When the cloud flashes, Give. The fish takes the zap.', tip: "Ducking isn't enough. Fill up the charge first, then let go when the cloud flashes.",
    meet: ['A sock blows down off the cliff. Then another one. They are all left socks.', 'A pole stands up out of the water. It is wearing one more.'],
    after: ['There is a small burnt patch on it. It smells like toast.', 'It flicks the sock at you and floats away.', 'Somebody has sewn a W on the heel.'],
    page: 'Watts got zapped seven times. Six of those, he was chasing this fish. Now he just hangs out an extra sock.',
  },
  {
    id: 'nm_voltage_2', name: 'After You', epithet: 'Has never once gone first', by: 'thirteen', region: 'voltage', spot: 'l2', sp: 'swordfish', len: 8.5, tier: 7,
    over: { stat: { speed: 1.1, pull: 0.78, temper: 0.6 }, moves: [{ id: 'dash', p: { dist: 14 } }, { id: 'cut' }, { id: 'leap', w: 0.6 }, { id: 'sweep', from: 2, w: 0.6 }], strings: [{ seq: ['dash', 'cut'], from: 2 }] },
    d: 0.5, sec: 120, stam: 1.18, hurt: 1.69, bias: { heavy: 0.57, volt: 0.58, crew: 0.59, drift: 2.2, rig: 2.46, remix: 0.4, flow: 0.63 }, when: { slot: ['dusk', 'night'] }, call: { still: 15, depth: [8, 30] },
    clue: 'After sunset, Strike Alley. Park for 15 seconds, then cast, 8 to 30 m down.',
    rule: 'Whoever moves first loses. Hands off. Strike when it reaches the boat.', tip: 'The first twitch is a fake. Wait until its nose turns gold.',
    meet: ['The waves go flat in one spot. It stops there, its nose pointing at your nose.', "You don't move. It doesn't move."],
    after: ['It swims once around the boat, and taps the wood with the tip of its nose.', 'Everybody at Old Coil knows that tap.', 'It means "good game."'],
    page: 'Eighty people at Old Coil played it, and all eighty moved first. Captain Thirteen did it twice. Never ask her.',
  },
  {
    id: 'nm_voltage_3', name: 'One More Time', epithet: 'Attempt number three hundred and six', by: 'fuzz', region: 'voltage', spot: 'l5', sp: 'bottlerocket', len: 33, tier: 8,
    over: { stat: { speed: 1, pull: 0.88, temper: 0.75 }, moves: [{ id: 'leap', p: { height: 1.3, air: 1.2 } }, { id: 'burnline', w: 0.8 }, { id: 'dive', w: 0.6, p: { depth: 14 } }, { id: 'shock', w: 0.5, from: 2 }], strings: undefined },
    d: 0.5, sec: 165, stam: 0.83, hurt: 1.23, bias: { heavy: 0.37, flow: 1.71, volt: 1.29, frost: 0.81, rig: 2.15, remix: 0.79 }, call: { prey: 'surfbass', depth: [0, 15] },
    clue: 'The Long Swell, top 15 m, with a Surf Bass in your livewell. It sees the bass and gets ideas.',
    rule: "Don't pull. Lean down and Give while it runs. On the jump, lean up and Strike.", tip: 'Let its run-up fill all the way. Touch Reel once, and it slows down.',
    meet: ['The Surf Bass in your livewell goes quiet. The water turns red, like a grill.', "It isn't looking at you. It is looking at the biggest wave out there."],
    after: ['On the other side of the wave there is more water.', 'It swims around a bit. Then it comes back, and gets its breath next to you.', 'You ask if it was worth it. It splashes you in the face.'],
    page: 'Fuzz counted 305 belly flops. One night there was no flop. He came out from under the table to see why.',
  },
];
