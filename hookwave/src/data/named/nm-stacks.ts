// The Stacks 有名字的三条。
import type { NamedFish } from './types';
export const NM_STACKS: NamedFish[] = [
  {
    id: 'nm_stacks_1', name: 'So Close', epithet: 'Nine years, one waterfall', by: 'hollis', region: 'stacks', spot: 'y4', sp: 'hurdlemullet', len: 2.6, tier: 5, mood: 'ao',
    over: { stat: { pull: 1, speed: 1, cunning: 1 }, moves: [{ id: 'wrap', p: { n: 3 } }, { id: 'cut' }, { id: 'headshake', w: 0.6 }], look: { col: { back: [0.5, 0.05, 0.02], side: [0.86, 0.2, 0.05], belly: [0.95, 0.75, 0.3], fin: [0.9, 0.1, 0.03], accent: [0.95, 0.75, 0.2] }, shine: 0.8 } },
    d: 1.05, sec: 100, stam: 0.56, hurt: 2.2, pace: 0.75, rush: 2.06, bias: { heavy: 1.38, flow: 3.72, volt: 0.74, frost: 0.32, drift: 1.55, rig: 1.95 }, when: { weather: ['rain'] }, call: { bait: 'plant', depth: [0, 10] },
    clue: 'Splash Basin in the rain, top 10 m. A veggie bait. It eats light before a big jump.',
    rule: 'Three jumps, each one longer. Lean down while it flies, Strike on the splash.', tip: 'Stay low. Watch the ring on the water, and Strike when it closes.',
    meet: ['Rain on the pool. Something red is pacing up and down under the waterfall.', 'It looks at the waterfall. It looks at you.', "You're parked on its run-up."],
    after: ['It lies next to the boat, out of breath. The spot on its forehead is shining.', '"You made it," you say.', 'It thinks about that. Then it goes back and does it again.'],
    page: 'Most of them quit after two years. This one is on year nine, with Hollis below, shouting SO CLOSE every time.',
  },
  {
    id: 'nm_stacks_2', name: 'Neighborhood Watch', epithet: 'It saw that', by: 'wren', region: 'stacks', spot: 'y2', sp: 'sweetfish', len: 0.9, tier: 4, mood: 'lie',
    over: { stat: { speed: 1.2, temper: 1, pull: 1 }, moves: [{ id: 'charge', p: { speed: 1.15 } }], strings: undefined, look: { shine: 0.8, col: { back: [0.1, 0.2, 0.04], side: [0.62, 0.68, 0.3], belly: [0.9, 0.9, 0.78], fin: [0.9, 0.5, 0.06], accent: [0.95, 0.8, 0.05] } } },
    d: 0.62, sec: 90, stam: 0.68, hurt: 2.2, pace: 0.77, bias: { flow: 1.43, drift: 0.65, rig: 0.25, remix: 3.74, heavy: 2.44, frost: 0.6 }, when: { slot: ['day'] }, call: { bare: true, depth: [0, 8] },
    clue: 'Daytime, Under Keyhole, top 8 m, bare hook. Carry nothing, so nobody can say you took it.',
    rule: 'Lead it into the ring with your rod. Once it is in, hands off.', tip: 'Ring closer than the fish? Reel. Farther? Give. Off to one side? Lean. In? Touch nothing.',
    meet: ['One sweetfish, two rocks. It swims from one to the other. Left. Right. Left.', 'It is watching your hands.', 'You hold them up. Empty.'],
    after: ['It swims all the way around your boat. It checks the livewell too.', 'Nothing is missing.', 'It moves over a little, so you can get by.'],
    page: 'A sweetfish guards one rock. This one guards two, so it never sits down. Nobody has ever wanted either rock.',
  },
  {
    id: 'nm_stacks_3', name: 'Front of the Line', epithet: 'The back of the line is 47 m away', by: 'tomas', region: 'stacks', spot: 'y6', sp: 'ziplineeel', len: 48, tier: 8, mood: 'juan',
    over: { stat: { speed: 0.7, pull: 1, temper: 0.8, agility: 0.7 }, moves: [{ id: 'wallcling', p: { n: 3, gap: 0.5 } }, { id: 'wrap', p: { n: 3 } }, { id: 'dive', w: 0.6, p: { depth: 12, speed: 0.7 } }], strings: [{ seq: ['wallcling', 'wrap'] }] },
    d: 0.4, sec: 170, stam: 4.05, hurt: 1.94, pace: 0.97, bias: { heavy: 1.44, flow: 0.7, volt: 1.47, frost: 1.37, drift: 0.81, remix: 0.66 }, when: { slot: ['dawn'], weather: ['mist', 'cloudy'] }, call: { depth: [0, 20], still: 10 },
    clue: "Dawn, Odile's Shadow, in fog or cloud. Park for 10 seconds, then cast. Top 20 m.",
    rule: 'A bend rolls down from its head. When it reaches the lit part, lean that way.', tip: 'Look far away, not at your feet. Lights go left, you go left. Lights go right, you go right.',
    meet: ["There's a row of rafts in the fog. You can't see the end of it.", 'You wait ten seconds. So does it.', 'Then all the rafts move at once.'],
    after: ['Forty-eight meters of eel swim past your boat. It takes a while.', 'The last bit stops, and taps the side of the boat twice.', 'Tomás says two taps means "it\'s right."'],
    page: "Mossback left, and this one is saving his spot. Tomás never built a raft that straight. He's a bit hurt.",
  },
];
