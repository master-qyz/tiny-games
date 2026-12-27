// Neon Gulf 有名字的三条。
import type { NamedFish } from './types';
export const NM_NEON: NamedFish[] = [
  {
    id: 'nm_neon_1', name: 'Number One Hundred', epithet: 'Lumi only lit ninety-nine', by: 'lumi', region: 'neon', spot: 'n1', sp: 'pixelfish', len: 1.1, tier: 5,
    over: { stat: { speed: 1.35, pull: 0.95, temper: 0.8 }, moves: [{ id: 'dash', p: { dist: 14 } }, { id: 'blink', w: 0.7 }, { id: 'burnline', w: 0.7 }], strings: undefined },
    d: 1.68, sec: 115, stam: 0.81, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { heavy: 0.53, flow: 0.43, volt: 1.33, crew: 0.81, rig: 3.74, frost: 1.36, drift: 1.97, remix: 2.72 }, call: { freed: 'lavalamp', depth: [0, 6] },
    clue: 'Let a Lava Lamp go, then try Sign River the same day, top 6 m. It follows the crowd.',
    rule: 'Reel, then Give. One light blinks along with your line. Lean at it and Reel.', tip: "Don't pick the brightest one. Give, and see which light goes dim with you.",
    meet: ['There are a hundred lights on the river. Lumi says she put out ninety-nine.', 'The one next to you is trying hard to look normal.'],
    after: ['It blinks seven times in your hand. Then it goes dark.', 'You put it back at the end of the row.', 'A hundred lights. It does look neater.'],
    page: 'When the lights blink, it blinks too, half a beat late. It thinks nobody knows. Lumi always saves it a spot.',
  },
  {
    id: 'nm_neon_2', name: 'One String Short', epithet: 'Twenty-three strings and a gap', by: 'tick', region: 'neon', spot: 'n3', sp: 'harpfish', len: 3.8, tier: 6,
    over: { stat: { pull: 0.9, agility: 1.05, temper: 0.75 }, moves: [{ id: 'song' }, { id: 'cut', w: 0.8 }, { id: 'headshake', w: 0.6 }], strings: undefined },
    d: 0.86, sec: 125, stam: 1.17, hurt: 2.2, pace: 0.75, rush: 1.16, bias: { frost: 0.73, crew: 1.24, drift: 1.41, rig: 0.79, flow: 0.79, volt: 0.84 }, when: { weather: ['still'] }, call: { bait: 'song', depth: [4, 20] },
    clue: 'Below the Steps when there is no wind, 4 to 20 m. Bring a bait that makes a sound.',
    rule: 'It plays, you play it back. High is Reel, low is Give, a tap is Strike.', tip: 'Hear all of it before you move. Then let go of each note quickly.',
    meet: ['Four years of the same tune, says Mr. Tick, and it always stops at the same spot.', 'It looks up from its strings. Your turn.'],
    after: ['All twenty-three strings go quiet.', 'The one on your rod rings, all by itself.', 'It nods, and swims off.'],
    page: 'It skips one beat, always the same one. Mr. Tick timed it. "That\'s no mistake," he said. "That\'s manners."',
  },
  {
    id: 'nm_neon_3', name: 'Tiptoe', epithet: 'Forty tons, trying not to wake you', by: 'glowstick', region: 'neon', spot: 'n6', sp: 'spermwhale', len: 38, tier: 8,
    over: { stat: { speed: 0.8, pull: 0.82, temper: 0.62 }, moves: [{ id: 'pulse', p: { n: 5, bpm: 120 } }, { id: 'listen', w: 0.8, p: { dur1: 1.6 } }, { id: 'sweep', w: 0.6, from: 2 }], strings: undefined },
    d: 0.5, sec: 170, stam: 0.88, hurt: 2.13, pace: 0.94, bias: { heavy: 4.47, flow: 0.61, volt: 0.74, frost: 0.34, crew: 1.38, drift: 1.36, rig: 0.84 }, call: { bare: true, depth: [60, 160] },
    clue: "Mirror Stars, bare hook, 60 m or deeper. It isn't going down there to eat.",
    rule: 'Give, and go down with it. At half a breath, lean up and Reel it home.', tip: 'Ring turned red? Stop giving. The deeper you go, the longer the way back.',
    meet: ['Thump. Thump. Thump. Somebody is going downstairs.', 'The float gives a small tug. It wants to know if you are coming.'],
    after: ['It takes a while to get its breath back. One long arm is still wrapped around its nose.', 'The arm lets go, waves at you, and sinks.', 'So the downstairs neighbor is doing fine.'],
    page: "It used to go down to fight a giant squid. There hasn't been a fight in years. It still goes every night.",
  },
];
