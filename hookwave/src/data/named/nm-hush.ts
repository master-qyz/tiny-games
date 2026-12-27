// The Hush 有名字的三条。
import type { NamedFish } from './types';
export const NM_HUSH: NamedFish[] = [
  {
    id: 'nm_hush_1', /* tl: 学人精 */ name: 'Copycat', epithet: 'Half a beat behind you', by: 'quill', region: 'hush', spot: 'b1', sp: 'shadowray', len: 6, tier: 7,
    over: { stat: { speed: 0.9, pull: 0.95, cunning: 0.8, temper: 0.75 }, moves: [{ id: 'cut' }, { id: 'dash', w: 0.8 }, { id: 'listen', w: 0.7 }, { id: 'mirage', from: 2, w: 0.6 }], strings: undefined, look: { glow: { col: [0.45, 0.35, 0.95], amt: 0.5, kind: 'line' } } },
    d: 0.44, sec: 115, stam: 0.64, hurt: 2.2, pace: 0.98, bias: { heavy: 0.5, flow: 1.25, drift: 1.64, rig: 3.01, remix: 0.37, volt: 0.73, frost: 0.73 }, when: { weather: ['still'] }, call: { bare: true, still: 8, depth: [0, 60] },
    clue: 'First Quiet, no wind. Park for 8 seconds, bare hook. Give it time to look you over.',
    rule: 'It copies your rod, late and backward. When the two rods cross, Strike.', tip: 'Lean one way and hold. Once it settles, switch sides fast. The rods will cross.',
    meet: ['The water is very still. You look down. Somebody down there looks up.', 'They have a rod too.'],
    after: ['You let go. So do they, half a beat later.', "They nod at you. You don't nod.", '…Okay, you nodded.'],
    page: "It copies everything except what you'll do next. It asked me about that. I said nobody knows, not even you.",
  },
  {
    id: 'nm_hush_2', name: 'Where Was I?', epithet: 'It was just about to say', by: 'juno', region: 'hush', spot: 'b2', sp: 'quietwhale', len: 24, tier: 8,
    over: { stat: { speed: 0.7, pull: 0.94, temper: 0.68 }, moves: [{ id: 'song', p: { hold: 1.5, tol: 0.11 } }, { id: 'listen', w: 0.7 }, { id: 'gulp', w: 0.7 }, { id: 'sounding', from: 2, w: 0.7 }, { id: 'sweep', from: 2, w: 0.6 }], strings: undefined },
    d: 1.3, sec: 130, stam: 0.73, hurt: 2.2, pace: 0.75, rush: 3.14, bias: { flow: 0.61, volt: 0.77, frost: 1.51, crew: 0.6, remix: 1.55, heavy: 3.57, rig: 0.73 }, call: { bait: 'song', depth: [0, 60] },
    clue: 'Second Quiet, top 60 m, with a bait that makes a sound. Somebody has to talk first.',
    rule: 'It draws half a line and stops. Draw the other half with your rod.', tip: 'See how it moves. If it curves, keep curving. If it zigzags, keep zigzagging.',
    meet: ['The string moves a little. It stops.', 'Like somebody who starts to talk, and then sees you yawn.'],
    after: ['It sings the whole thing, start to finish. This time it does not stop.', "You didn't get a word of it.", 'Your string did. It rings for a long time.'],
    page: 'It sings a bit off from the other whales, so nobody answers. Juno says it talks plenty. It just leaves gaps.',
  },
  {
    id: 'nm_hush_3', name: 'Show of Hands', epithet: 'One fish. Nine hundred opinions.', by: 'pip', region: 'hush', spot: 'b3', sp: 'choir', len: 60, tier: 8,
    over: { stat: { speed: 0.7, pull: 1, agility: 0.8, temper: 0.9 } },
    d: 1.49, sec: 130, stam: 1.34, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { heavy: 4.57, flow: 0.57, rig: 0.6, remix: 2.44, crew: 1.34 }, call: { prey: 'blinkjelly', depth: [0, 60] },
    clue: 'Third Quiet, top 60 m, with a live Blink Jelly in your livewell. The meeting is one short.',
    rule: 'Two plans each time. When the hammer falls, the one you lean at wins.', tip: 'Gold is one small thing. Red is two big things. Pick neither, and you get them all.',
    meet: ['Lights come on below, one by one, like somebody reading out names.', 'The Blink Jelly goes down to join them. A tiny voice says, "Everybody\'s here."'],
    after: ['Meeting over. The lights go out, one by one.', 'The last one stays behind to put the chairs straight.', 'It leaves one out for you.'],
    page: 'They vote on left. They vote on lunch. They vote on voting. And the whole time they are all holding hands.',
  },
];
