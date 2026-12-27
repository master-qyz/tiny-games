// Skysea 有名字的三条。
import type { NamedFish } from './types';
export const NM_SKYSEA: NamedFish[] = [
  {
    id: 'nm_skysea_1', name: 'Is This Seat Taken?', epithet: 'Only lands if you offer', by: 'puff', region: 'skysea', spot: 't2', sp: 'firebird', len: 4, tier: 6,
    over: { stat: { speed: 0.9, agility: 1, pull: 0.85, temper: 0.8 }, moves: [{ id: 'leap', p: { air: 1.1, height: 1.2 } }, { id: 'skyrun', p: { dist: 22 } }, { id: 'gulp' }], strings: undefined },
    d: 0.4, sec: 110, stam: 1.65, hurt: 2.2, pace: 0.87, bias: { heavy: 0.8 }, call: { bait: 'plant', depth: [0, 12] },
    clue: "Under Big Root, top 12 m, a veggie bait. It's been flying for three days. It would like a chair.",
    rule: 'It needs a branch. Lean up and hold still. Once it sits, Give slowly. Never Reel.', tip: 'Before it lands, touch nothing. After it lands, hold Give and keep the rod up.',
    meet: ["A shadow goes around up there. Three laps. It can't find anywhere to sit.", '"It\'s not picky," says Puff. "It\'s shy."'],
    after: ['It sits on the end of your rod for a while. You can hardly feel it.', 'Puff holds up a cracker. It looks at Puff first. Then it eats.'],
    page: 'It flies past every tree and says sorry to each one. Puff was the first to ask if it wanted to sit down.',
  },
  {
    id: 'nm_skysea_2', /* tl: good for nothing = 没用；下一句接着说它「没用」得很出色 */ name: 'Good for Nothing', epithet: 'And very good at it', by: 'odile', region: 'skysea', spot: 't1', sp: 'blimp', len: 22, tier: 8, mood: 'juan',
    over: { stat: { speed: 0.5, pull: 1, temper: 0.7 }, moves: [{ id: 'puffup', p: { cycles: 3, inT: 0.85, outT: 0.75 } }, { id: 'headshake' }, { id: 'deadweight', p: { n: 4 } }], strings: undefined },
    d: 0.4, sec: 145, stam: 1.1, hurt: 1.09, bias: { heavy: 0.38, flow: 1.62, volt: 2.67, frost: 0.71, drift: 0.41, rig: 0.71, remix: 1.75 }, call: { still: 12, depth: [0, 30] },
    clue: "Cloud Foot. Park for 12 seconds, then cast, top 30 m. Don't look for it. It'll pick you up.",
    rule: "You're sitting on it. You slide one way, lean the other. Steady? Reel.", tip: 'Watch the light in the ring. When it sits in the middle, the air comes out.',
    meet: ['Something bumps the bottom of the boat. The sea stays where it is. You go up.', '"Don\'t worry, dear!" Odile calls. "It\'s only the balloon!"'],
    after: ['It lets out all its air, and puts you down on the cloud like an egg.', '"No use at all," says Odile. "Isn\'t it lovely?"'],
    page: 'Too big for a bucket, too lazy for a boat. Odile dries sheets on it. It has no job, so it always has time.',
  },
  {
    id: 'nm_skysea_3', name: 'All the Way Up', epithet: 'Next stop: no more stops', by: 'sweep', region: 'skysea', spot: 't4', sp: 'updraft', len: 120, tier: 8,
    over: { stat: { speed: 0.9, pull: 1, agility: 1, temper: 0.72 }, moves: [{ id: 'bolt', p: { dist: 40 } }, { id: 'gulp' }, { id: 'sweep', from: 1 }, { id: 'roll', from: 2, p: { turns: 2 } }], strings: undefined },
    d: 1.86, sec: 175, stam: 0.68, hurt: 2.2, pace: 0.75, rush: 3.21, bias: { flow: 0.56, volt: 0.65, frost: 2.15, rig: 0.62, remix: 3.66, heavy: 1.95 }, call: { freed: 'sparrowfish', depth: [0, 60] },
    clue: 'Let a Sparrowfish go first. It laughs at everybody. Same day, Rainbow Spine, top 60 m.',
    rule: 'Lean with the wind. Where the wind runs out, keep turning on your own.', tip: 'Wind on one side? Lean with it. Wind in circles? Circle with it. No wind? Circle anyway.',
    meet: ['A wind stands up in the clouds. It has a head and a tail. It looks down at you.', 'Far off, the Sparrowfish laughs. "Here goes another one."'],
    after: ["There's no wind up here, and no sound. Below you, it is blue as well.", 'It lets go. You fall for a long time, and land very softly.'],
    page: 'The sky is clean where it has been. I asked Old Sweep what\'s at the top. "Nothing," he said. "I checked."',
  },
];
