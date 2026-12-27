// Rustwater 有名字的三条。
import type { NamedFish } from './types';
export const NM_RUSTWATER: NamedFish[] = [
  {
    id: 'nm_rustwater_1', name: 'Put It on My Tab', epithet: "It's good for it. Honest.", by: 'marigold', region: 'rustwater', spot: 'h3', sp: 'inkjet', len: 1.6, tier: 5,
    over: { stat: { pull: 1, speed: 1, agility: 1.1, cunning: 1.2 }, moves: [{ id: 'ink' }, { id: 'headshake', w: 0.7 }, { id: 'cut', w: 0.8 }, { id: 'blink', w: 0.5 }], strings: [{ seq: ['ink', 'cut'] }] },
    d: 1.57, sec: 120, stam: 1, hurt: 2.2, pace: 0.75, rush: 1.85, bias: { heavy: 0.64, flow: 2.06, volt: 0.46, frost: 0.59, drift: 4.32, rig: 0.73, remix: 1.59 }, call: { prey: 'inkjet', depth: [0, 40] },
    clue: "Longhaul Hold, top 40 m, with an Inkjet in your livewell. It won't talk without a deposit.",
    rule: "Misses don't hurt. They go on the tab. When the bill comes, Strike once for each.", tip: "Reeling goes on the tab too. When it says five, ease off. Don't let the page fill up.",
    meet: ['An arm comes out of the dark and hands you a notebook.', 'Your name is on the front.', 'Under "You owe me" it says: not yet.'],
    after: ['It tears out the page and shows you. PAID.', 'You put it away somewhere safe.', "Three days later you look again. It's blank."],
    page: 'Half of Rustwater has an IOU from this fish. The ink is gone in a week. Marigold still leaves soup out for it.',
  },
  {
    id: 'nm_rustwater_2', name: 'Roll Call', epithet: "The ship sank. Its shift didn't end.", by: 'ash', region: 'rustwater', spot: 'h2', sp: 'nightwatch', len: 2.2, tier: 6, mood: 'jing',
    over: { stat: { pull: 1.05, speed: 0.8, posture: 1.1 }, moves: [{ id: 'burrow', w: 0.7 }, { id: 'headshake', w: 0.8 }, { id: 'dive', w: 0.7, p: { depth: 9 } }], strings: undefined },
    d: 1.06, sec: 130, stam: 0.63, hurt: 2.2, pace: 0.75, rush: 2.7, bias: { heavy: 1.5, volt: 1.43, frost: 0.53, remix: 0.57, crew: 1.34 }, when: { hours: [23, 1] }, call: { still: 12, depth: [0, 44] },
    clue: 'Funnel Hold, an hour either side of midnight. Park for 12 seconds, then cast. Shh. It is counting.',
    rule: 'It knocks. Strike the same number back. One too many, and you start again.', tip: "Let it finish first. Count the lamps that light up. Dark ones don't count.",
    meet: ['Midnight. Something knocks inside the wreck.', 'It has done that every night since she went down.', 'Ash takes off his hat.'],
    after: ['Eleven knocks. Not one more, not one less.', '"Here," says Ash.', 'It goes quiet for a bit. Then it swims back in. Its shift ends at six.'],
    page: 'The first mate is at home, in bed. This fish kept his roll call going. Eleven names. One was always missing.',
  },
  {
    id: 'nm_rustwater_3', /* tl: 派对名单上写「某某，外加九位」。来的是一条鱿鱼，十条胳膊 */ name: 'Plus Nine', epithet: 'One name on the guest list', by: 'clank', region: 'rustwater', spot: 'h4', sp: 'giantsquid', len: 41, tier: 8, mood: 'chen',
    over: { stat: { pull: 0.92, speed: 0.6, agility: 0.7, temper: 0.7, cunning: 1 }, moves: [{ id: 'wrap', p: { n: 3, gap: 0.8 } }, { id: 'ink', w: 0.7, p: { n: 2 } }, { id: 'suction', w: 0.5 }], strings: undefined },
    d: 0.48, sec: 160, stam: 3.46, hurt: 2.2, pace: 0.85, bias: { heavy: 1.47, flow: 0.49, volt: 0.58, frost: 2.32, drift: 0.5, remix: 1.97, crew: 0.5 }, when: { slot: ['night'] }, call: { bait: 'wholesquid', depth: [60, 200] },
    clue: 'Night, Dead Calm, 60 to 200 m, with The Whole Squid as bait. Ten guests are coming. Feed them.',
    rule: 'Ten arms, ten moods. Lean at one, and do what its sign says.', tip: "Line tight? Find one that says GIVE. Line loose? Find a REEL. Red rings won't wait much longer.",
    meet: ['Clank tips his head. "We\'ve got guests. One. Two. Three…"', 'He gets to ten and stops.', '"Ten pairs of feet," he says. "Three hearts. That can\'t be right."'],
    after: ['All ten get up. All ten want to shake your hand.', 'This takes some time.', '"Did everybody get home?" Clank calls. "Everybody," you say.'],
    page: 'Clank counted ten guests and put out ten bowls. One squid ate from all of them. It washed up, too.',
  },
];
