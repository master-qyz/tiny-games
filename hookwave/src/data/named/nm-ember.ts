// Ember Coast 有名字的三条。
import type { NamedFish } from './types';
export const NM_EMBER: NamedFish[] = [
  {
    id: 'nm_ember_1', name: 'Draft 81', epithet: 'All eighty-one are you', by: 'dante', region: 'ember', spot: 'c2', sp: 'scorchoctopus', len: 4.5, tier: 5, mood: 'jing',
    over: { stat: { pull: 1, cunning: 1.2, speed: 0.9 }, moves: [{ id: 'ink', p: { n: 2 } }, { id: 'wallcling', w: 0.8, p: { n: 3, gap: 0.46 } }, { id: 'cut', w: 0.7 }], strings: [{ seq: ['wallcling', 'ink'] }] },
    d: 1.62, sec: 125, stam: 0.68, hurt: 2.2, pace: 0.75, rush: 3.5, bias: { rig: 1.79, remix: 0.42, heavy: 3.83, crew: 2.64 }, when: { slot: ['dusk'] }, call: { bait: 'shiny', depth: [3, 15] },
    clue: 'Dusk, Black Sand Step, 3 to 15 m. Something shiny. It needs good light to draw you.',
    rule: "It draws your last three moves. Strike on the one you didn't do.", tip: 'Remember the last three things you did. If all three are right, leave it alone.',
    meet: ['Two yellow eyes open in the black sand.', 'It looks at you. It draws two lines. It looks at you again.', 'You stand up a bit straighter.'],
    after: ['It hands you eighty-one drawings, one at a time.', 'They are wet, and blurry, and none of them has eyebrows.', 'The last one is the worst. It got your smile right, though.'],
    page: 'Dante is cross that it drew him with no eyebrows. I asked if he had any that day. He is still thinking.',
  },
  {
    id: 'nm_ember_2', name: 'Three Bangs and a Nap', epithet: 'Taught the whole town to hammer', by: 'freya', region: 'ember', spot: 'c4', sp: 'hammerhead', len: 13, tier: 7, mood: 'lie',
    over: { stat: { pull: 0.95, speed: 0.9, temper: 0.85, posture: 1.1 }, moves: [{ id: 'charge', w: 0.9 }, { id: 'sweep', from: 1 }, { id: 'headshake', w: 0.7 }], strings: undefined, look: { shine: 0.45, col: { back: [0.16, 0.09, 0.07], side: [0.34, 0.2, 0.14], belly: [0.82, 0.6, 0.45], fin: [0.2, 0.09, 0.06], accent: [0.95, 0.3, 0.05] } } },
    d: 0.4, sec: 130, stam: 1.31, hurt: 0.91, bias: { heavy: 1.53, flow: 2.17, volt: 1.56, frost: 0.71, drift: 0.5, rig: 0.64, remix: 0.7 }, when: { weather: ['ash', 'cloudy'] }, call: { bait: 'hot', depth: [12, 30] },
    clue: 'Lava Falls, under ash or cloud, 12 to 30 m, with a hot bait. First you light the fire.',
    rule: 'Bang, bang, bang, rest. Strike on the bangs, Reel on the rest.', tip: 'Never Reel on a bang. If the line glows red, Give until you hear it hiss.',
    meet: ['Somebody is hammering down there.', 'Bang, bang, bang. Rest.', 'Bang, bang, bang. It looks up. Are you going to help, or not?'],
    after: ['It drops something next to your boat. It worked on it all day.', 'It is a lump. You turn it over. It is a lump on that side too.', 'You put it somewhere dry. Freya will want to see this.'],
    page: 'It was hammering before Forge Town had one furnace. The town got its beat from here. Nobody thanked the shark.',
  },
  {
    id: 'nm_ember_3', name: 'Laundry Day', epithet: 'One roll, and the whole town runs', by: 'salma', region: 'ember', spot: 'c5', sp: 'graywhale', len: 36, tier: 8, mood: 'chen',
    over: { stat: { pull: 0.92, speed: 0.6, temper: 0.65, agility: 0.5 }, moves: [{ id: 'sweep', from: 1 }, { id: 'deadweight', from: 1, w: 0.7, p: { n: 4 } }, { id: 'wavewall', from: 2, w: 0.7 }], strings: undefined },
    d: 0.4, sec: 175, stam: 0.75, hurt: 1.41, bias: { heavy: 6, flow: 0.71, volt: 0.52, frost: 0.59, crew: 1.72, drift: 1.43, remix: 0.53, rig: 0.74 }, when: { slot: ['day'] }, call: { freed: 'saltshiner', depth: [0, 25] },
    clue: 'Let a Salt Shiner go to carry the message. Same day, by daylight, Ember Trench, top 25 m.',
    rule: 'It holds its breath, you hold Reel. Let go when it comes up.', tip: 'Line too tight? Lean down. Too loose? Lean up. Keep Reeling until it blows.',
    meet: ['All over town, windows open and the washing goes back inside.', '"Don\'t ask," says Salma. "Get the sheets."', 'Down in the trench, a hill turns over.'],
    after: ['It blows one last time. Half the sky goes gray.', 'You breathe out too. Half your face goes gray.', 'Far away, somebody shouts: "MY SHEETS!"'],
    page: 'It comes once a year, wearing a whole mountain of ash, and shakes it off. Salma licked some. "Burnt. No salt."',
  },
];
