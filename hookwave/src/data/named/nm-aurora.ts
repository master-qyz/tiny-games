// Aurora Shelf 有名字的三条。
import type { NamedFish } from './types';
export const NM_AURORA: NamedFish[] = [
  {
    id: 'nm_aurora_1', name: 'Shut the Door', epithet: 'Closed for the winter', by: 'maple', region: 'aurora', spot: 's1', sp: 'halibut', len: 5.5, tier: 6,
    over: { stat: { speed: 0.8, pull: 1, temper: 0.8 }, moves: [{ id: 'dive', p: { depth: 10 } }, { id: 'headshake', w: 0.8 }, { id: 'sweep', from: 2, w: 0.7 }, { id: 'cut', w: 0.6 }], strings: undefined },
    d: 1.73, sec: 115, stam: 1.18, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { heavy: 1.31, flow: 0.56, volt: 0.64, frost: 3.53, rig: 0.59, remix: 3.7, drift: 2.04 }, when: { weather: ['snow'] }, call: { bait: 'fish', depth: [22, 36] },
    clue: 'Floe Park in the snow, 22 m or deeper, with a fishy bait. No use knocking.',
    rule: 'One edge lifts up. Lean to that side and Reel. Pry it off the bottom.', tip: 'Pulling straight up does nothing. When it switches sides, so do you.',
    meet: ['Your hook is stuck on the bottom. You tug. The bottom tugs back.', '…The bottom is breathing.'],
    after: ['It flips over, white side up, and has a little rest.', 'It is exactly as big as the door at Warm-Up Station.', 'You let it go. It lies back down and shuts without a sound.'],
    page: 'A storm once took the door off Warm-Up Station. This fish lay in the doorway till morning. Maple gave it soup.',
  },
  {
    id: 'nm_aurora_2', /* tl: 早上赖床说的「再睡五分钟」 */ name: 'Five More Minutes', epithet: 'Four hundred and one, and still in bed', by: 'inch', region: 'aurora', spot: 's4', sp: 'greenlandshark', len: 10, tier: 7,
    over: { stat: { speed: 0.7, pull: 1.05, temper: 1 }, moves: [{ id: 'headshake', p: { inT: 0.7, outT: 0.7 } }, { id: 'sweep' }, { id: 'deadweight', w: 0.6 }], strings: undefined },
    d: 1.33, sec: 150, stam: 0.43, hurt: 2.2, pace: 0.75, rush: 3.16, bias: { heavy: 1.25, frost: 0.54, drift: 6, remix: 1.23, flow: 1.34, volt: 1.88, crew: 1.26 }, when: { hours: [0, 4] }, call: { bait: 'blood', depth: [100, 260] },
    clue: 'Whale Radio, midnight to four, 100 m or deeper. A smelly bait. Its nose wakes up first.',
    rule: 'Reel while it snores. When the snoring stops, hands off. Do not wake it up.', tip: 'No snore, no touching. If it sleepwalks, Give, and let it wander.',
    meet: ['Zzzzz.', 'The line is heavy, and slow, and very even. It is still asleep.'],
    after: ['You slip the hook out and give it a small push.', 'It smacks its lips and drifts away.', 'Mr. Inch writes: four hundred and one years, one day.'],
    page: 'It grows one finger a year. This year it lost half a finger. Mr. Inch wrote: "Curled up. Sleeping well."',
  },
  {
    id: 'nm_aurora_3', name: 'Checkers', epithet: 'One game. Twenty years. No winner.', by: 'kit', region: 'aurora', spot: 's3', sp: 'orca', len: 9.5, tier: 8,
    over: { stat: { speed: 1, pull: 0.9, agility: 1.05, temper: 0.95 }, moves: [{ id: 'cut' }, { id: 'leap', w: 0.4, p: { height: 1.1 } }, { id: 'dash', p: { dist: 14 } }, { id: 'sweep', from: 2, w: 0.7 }, { id: 'charge', w: 0.7 }], strings: undefined },
    d: 0.5, sec: 160, stam: 2.07, hurt: 2.2, pace: 0.88, bias: { flow: 0.75, volt: 0.66, frost: 2.03, rig: 0.74 }, when: { slot: ['dawn', 'dusk'] }, call: { bait: 'cold', depth: [0, 10] },
    clue: "Dawn or dusk, Blue Gate Run, top 10 m, with something icy. They'll share.",
    rule: 'They take turns. Answer one, then go slack and swing your rod to the other.', tip: 'Look at the sign above them. Whoever is next, point your rod there.',
    meet: ['A black one swims up. Then a white one.', 'They stop on either side of you. It seems to be your move.'],
    after: ['The black one bumps the front of your boat. The white one bumps the back.', 'They go down together. Neither of them goes first.', '(one long whistle, flat) Kit says that was a draw.'],
    page: 'One move each. One winter White was sick, and Black waited by the ice until spring. It never touched a piece.',
  },
];
