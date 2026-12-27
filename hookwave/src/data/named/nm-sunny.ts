// Sunny Cay 有名字的三条。这一片海也是样板：字段怎么写、线索写到什么程度、话说几句，照着这里来。
import type { NamedFish } from './types';
export const NM_SUNNY: NamedFish[] = [
  {
    id: 'nm_sunny_1', name: 'The Manager', epithet: 'Has two hundred employees', by: 'pip', region: 'sunny', spot: 'q1', sp: 'sardine', len: 0.38, tier: 4, mood: 'jing',
    over: { stat: { speed: 1.5, agility: 1.5, temper: 0.9, cunning: 1.4 }, moves: [{ id: 'cut', p: { hold: 0.42 } }, { id: 'dash', p: { dist: 9 } }, { id: 'zigzag', w: 0.6, p: { hold: 0.42 } }], look: { shine: 1, col: { back: [0.2, 0.15, 0.05], side: [0.85, 0.72, 0.42], belly: [0.96, 0.93, 0.85], fin: [0.55, 0.42, 0.2] } } },
    d: 1.08, sec: 90, stam: 0.85, hurt: 2.2, pace: 0.75, rush: 3.45, bias: { heavy: 0.5, volt: 0.29, drift: 3.34, rig: 2.2, flow: 1.34 }, when: { slot: ['dawn'] }, call: { bait: 'shiny', depth: [0, 4] },
    clue: 'Dawn, Front Porch, top 4 m. Something shiny. It likes to check its hair.',
    rule: 'They swap places. Lean at the one on your line, then Strike.', tip: "Don't chase the fastest one. Follow your line with your eyes. It's always straight.",
    meet: ['Two hundred sardines swim a circle around your boat.', 'The circle opens. One sardine comes out. It is in no hurry.'],
    after: ['It sits in your hand for a second. It is very heavy, for a sardine.', 'You let go. Two hundred shadows fall in behind it. Nobody bumps into anybody.'],
    page: 'It turns left, they all turn left. It counts them every morning. Two hundred and one, and nobody is ever late.',
  },
  {
    id: 'nm_sunny_2', /* tl: 敲门笑话的开头那句，也是它有三道锁 */ name: 'Knock Knock', epithet: "Go away, we're closed", by: 'pip', region: 'sunny', spot: 'q2', sp: 'triggerfish', len: 1.3, tier: 6, mood: 'ao',
    over: { stat: { posture: 1.2, temper: 0.95 }, moves: [{ id: 'reefrun', p: { depth: 7 } }, { id: 'armor', w: 0.7 }, { id: 'headshake' }, { id: 'charge', w: 0.7 }], strings: [{ seq: ['headshake', 'armor'], from: 2 }] },
    d: 1.33, sec: 110, stam: 0.87, hurt: 2.2, pace: 0.75, rush: 3.25, bias: { flow: 0.56, volt: 2.03, frost: 1.55, drift: 0.69, rig: 0.6, remix: 3.36, crew: 1.95 }, when: { slot: ['day'] }, call: { bait: 'shrimp', depth: [6, 12] },
    clue: 'Daytime, Flower Reef, 6 to 12 m. Bring a shrimp. You never visit with empty hands.',
    rule: 'Three locks. Every PERFECT opens one. Until then, Reeling does nothing.', tip: "Don't rush. A GOOD opens half a lock. Read one move, answer one move.",
    meet: ['Two eyes in a crack look at you. Then at the shrimp. Then at you.', 'Click. Click. Click. It just locked the door.'],
    after: ['It folds down its three spines, one by one. Then it puts them all back up.', 'Click. Click. Click. That means good night.'],
    page: 'Most triggerfish have one lock. This one has three. I asked what it keeps in there. It checked all three.',
  },
  {
    id: 'nm_sunny_3', name: 'Table for Eight', epithet: "Seats eight. Won't sit still.", by: 'tunde', region: 'sunny', spot: 'q6', sp: 'whaleshark', len: 27, mood: 'juan',
    over: { stat: { speed: 0.75, temper: 0.55, pull: 0.9 }, moves: [{ id: 'dive', w: 0.8, p: { depth: 14, speed: 0.7 } }, { id: 'sweep', w: 0.4 }], strings: undefined },
    d: 1.3, sec: 165, stam: 0.42, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { flow: 0.56, volt: 3.16, crew: 1.37, remix: 0.8, heavy: 3.09, frost: 1.83 }, when: { slot: ['dusk', 'night'] }, call: { depth: [0, 12], still: 8 },
    clue: 'After sunset, Lookout Drop. Park for 8 seconds first, then cast. Top 12 m.',
    rule: "It's out for a walk. Stay in the Sweet Spot, and lean into the turns.", tip: 'You hardly need to Reel. When it turns, lean the same way. Now you are walking together.',
    meet: ['White dots come up from the deep, slowly, like stars with nowhere to be.', 'It takes the float in its lips, very politely.', 'Tunde says its back seats eight. It looks more like sixteen from here.'],
    after: ['It waits next to the boat, as if you were about to say something.', '"Good night," you say.', 'It goes.'],
    page: 'One lap of Lookout Drop takes it as long as dinner. Keep up, and you are company. Pull, and it just leaves.',
  },
];
