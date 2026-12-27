// Headliner 的 (Deluxe) 版：三条 Legends 都见过之后，那位再来一次。样子变了，因为你们上回见面之后，它也有了「后来」。规矩在 sim/named/lords.ts。
import type { NamedFish } from './types';
export const YIXIANG: NamedFish[] = [
  {
    // 上回：吐出十一条船里的六条，合上了嘴。这回：嘴好了，礼数也来了
    id: 'yx_gulliver', name: 'Gulliver (Deluxe)', epithet: 'Now with free delivery', by: 'rosa', region: 'sunny', spot: 'q8', sp: 'gulliver', len: 24,
    over: { look: { jaw: 0.35, extras: ['moss', 'coral', 'streamers'], shine: 0.2, col: { back: [0.1, 0.15, 0.12], side: [0.27, 0.32, 0.22], belly: [0.62, 0.58, 0.42], fin: [0.5, 0.05, 0.035], accent: [0.8, 0.1, 0.05], eye: [1, 0.78, 0.25] } }, moves: [{ id: 'headshake' }, { id: 'ram' }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.59, hurt: 1.3, bias: { heavy: 0.36, flow: 1.94, volt: 1.94, frost: 0.79, crew: 0.74, drift: 1.47 }, when: { slot: ['dawn', 'dusk'] }, call: { bare: true, depth: [4, 16] },
    clue: "Dawn or dusk, Gulliver's Lunch, bare hook, 4 to 16 m. It isn't here to eat.",
    rule: 'It is carrying your boat. Point the rod, and it goes that way.', tip: 'Aim for the gates. When it bites down too hard, Give. In the big rings, Strike.',
    meet: ['A huge mouth comes up and closes around the front of your boat.', "It doesn't hurt. It is holding you like an egg.", 'The boat starts to move.'],
    after: ['It puts your boat down at the Driftwood dock, nudges it straight, and lets go.', '"Oh, it\'s you again!" Rosa calls.', 'It wags. There are ribbons on its fins. The whole village tied them on.'],
    page: 'The ribbons were a thank-you. It took them for a uniform. Now every boat in town gets a lift, like it or not.',
  },
  {
    // 上回：替 Mossback 遮着，最后把雾收走了。这回：没了雾，自己不会躲了
    id: 'yx_fogmachine', name: 'Fog Machine (Deluxe)', epithet: 'No fog. Nowhere to hide.', by: 'quill', region: 'stacks', spot: 'y4', sp: 'fogmachine', len: 30,
    over: { look: { translucent: 0.3, irid: 0.9, shine: 0.85, col: { back: [0.3, 0.55, 0.56], side: [0.62, 0.8, 0.78], belly: [0.95, 0.96, 0.9], fin: [0.55, 0.78, 0.76], accent: [0.95, 0.9, 0.6], eye: [0.95, 0.9, 0.55] }, pat: { kind: 'scales', scale: 11, amt: 0.9, col: [0.95, 0.96, 0.86] }, glow: { col: [1.5, 1.7, 1.4], amt: 0.5, kind: 'line' } }, moves: [{ id: 'wrap', p: { n: 4 } }, { id: 'wallcling' }, { id: 'cut' }, { id: 'deadweight', w: 0.7 }], strings: [{ seq: ['wrap', 'wallcling'], from: 2 }] },
    d: 0.8, sec: 250, stam: 2.07, hurt: 0.6, rush: 0.85, bias: { heavy: 1.45, flow: 2.42, volt: 1.28, drift: 0.67, rig: 1.29, remix: 0.48, crew: 0.72 }, when: { slot: ['day'], weather: ['clear'] }, call: { bait: 'plant', depth: [0, 12] },
    clue: 'Splash Basin on a bright, clear day, top 12 m, with a veggie bait.',
    rule: 'Forget the bright ones. Find the one with a shadow. Point your rod at the shadow.', tip: 'Wherever the shadow is, that is where it is. Same thing when it jumps.',
    meet: ['No fog at all. You can count every rock in The Stacks.', 'The water is so bright it hurts. Somebody in there is panicking.'],
    after: ["It lies down under your boat. There's a bit of shade there.", '"You get used to it," you say. "The sun, I mean."', 'It sticks out the tip of its nose, to see.'],
    page: "It hid somebody for forty years. Now it can't hide itself. Boats here go slow, to lend it their shade.",
  },
  {
    // 上回：抢了炉火，还了，你给它留了一小块。这回：那一小块快灭了
    id: 'yx_overdrive', name: 'Overdrive (Deluxe)', epithet: 'The unplugged version', by: 'dante', region: 'ember', spot: 'c3', sp: 'overdrive', len: 27,
    over: { look: { extras: ['spikes'], shine: 0.1, col: { back: [0.1, 0.085, 0.08], side: [0.24, 0.17, 0.15], belly: [0.5, 0.3, 0.2], fin: [0.16, 0.1, 0.09], accent: [0.8, 0.45, 0.12], eye: [0.9, 0.72, 0.2] }, pat: { kind: 'scales', scale: 10, amt: 0.8, col: [0.36, 0.29, 0.26] }, glow: { col: [2.4, 0.9, 0.2], amt: 0.35, kind: 'belly' } }, moves: [{ id: 'gulp', p: { cycles: 2, inT: 1.1, outT: 1.1 } }, { id: 'suction', w: 0.7, p: { n: 4 } }, { id: 'sweep', from: 2 }, { id: 'burnline', from: 2, w: 0.7 }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.95, hurt: 0.87, bias: { flow: 1.82, frost: 0.58, drift: 0.74 }, when: { slot: ['night'] }, call: { bait: 'hot', depth: [12, 40] },
    clue: 'Night, Chimney Row, 12 to 40 m, with a hot bait. It is freezing down there.',
    rule: "Its fire is nearly out. Reel, Give, Reel, Give, like you're fanning it.", tip: 'One Reel, one Give, nice and even. It only comes out when the fire is big.',
    meet: ['There is one red dot down there. It used to be a bonfire.', 'It covers the dot with its belly, and comes over to smell your bait.'],
    after: ['The flame stands up. It lets go with one fin, to test it. Still burning.', '"Do you need more coal?!" Dante yells from the beach.', 'It blows a bubble. A hot one.'],
    page: 'It saved your fire down to one red dot. Dante throws it coal at night. Freya sees nothing. It is her coal.',
  },
  {
    // 上回：把钟和一块写着 SOUND 的船板给了你。这回：旧船都还了，换了一身新的
    id: 'yx_heavymetal', name: 'Heavy Metal (Deluxe)', epithet: 'Much smaller than it sounds', by: 'clank', region: 'rustwater', spot: 'h5', sp: 'heavymetal', len: 9,
    over: { look: { h: 0.5, w: 0.8, eye: 0.9, extras: ['eyespots'], shine: 0.35, col: { back: [0.62, 0.16, 0.05], side: [0.8, 0.3, 0.1], belly: [0.92, 0.78, 0.55], fin: [0.7, 0.2, 0.06], accent: [0.95, 0.75, 0.3], eye: [0.05, 0.05, 0.05] }, pat: { kind: 'mottle', scale: 8, amt: 0.35, col: [0.95, 0.55, 0.25] } }, stat: { pull: 1.1, speed: 0.6, cunning: 1, posture: 1.15 }, moves: [{ id: 'suction', w: 0.7, p: { n: 4 } }, { id: 'sweep' }, { id: 'ram', w: 0.7 }, { id: 'cut', from: 3, w: 1.6 }, { id: 'charge', from: 3 }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.28, hurt: 0.77, bias: { heavy: 1.47, flow: 0.72, frost: 1.74, drift: 0.47 }, when: { slot: ['dusk', 'night'] }, call: { still: 10, depth: [15, 60] },
    clue: 'After dark, Chain Forest. Park for 10 seconds, then cast, 15 to 60 m down.',
    rule: 'Wet paint, so no Strikes. A nail pops up? Pull tight, and lean that way.', tip: "Don't Strike the shell. Once the shell is off, it knocks, and you knock back.",
    meet: ['A whole ship stands up on the sea floor. You can smell the paint.', 'Clank listens. "Brand new," he says. "Nobody\'s missing in that one."', 'Inside, something very small coughs.'],
    after: ['It sits next to your boat with no shell on. You could pick it up with one arm.', 'You hand back its planks one at a time. It is very fussy.', 'It gives you one to keep. SEE YOU, it says.'],
    page: 'It gave back every ship it wore, and hid behind a rock for weeks. Then Tunde built it one in its own size.',
  },
  {
    // 上回：用一只鳍挡着风眼，轻轻把 Rook 推给你。这回：不用挡了，另一只鳍放下来了，肚皮一响变成两响
    id: 'yx_kickdrum', name: 'Kickdrum (Deluxe)', epithet: 'Now in stereo', by: 'thirteen', region: 'voltage', spot: 'l4', sp: 'kickdrum', len: 36,
    over: { look: { pelvic: 5, col: { back: [0.07, 0.1, 0.11], side: [0.16, 0.2, 0.2], belly: [0.55, 0.5, 0.38], fin: [0.3, 0.2, 0.07], accent: [0.95, 0.75, 0.3], eye: [0.95, 0.85, 0.45] }, pat: { kind: 'cracks', scale: 5, amt: 0.6, col: [0.8, 0.62, 0.28] }, glow: { col: [2.4, 1.7, 0.6], amt: 0.7, kind: 'pattern' } }, moves: [{ id: 'sweep' }, { id: 'drum', w: 0.7, p: { n: 4, bpm: 84 } }, { id: 'wavewall', from: 2 }, { id: 'stormshock', from: 3, w: 0.7 }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.44, hurt: 0.92, bias: { heavy: 6, volt: 1.51, drift: 1.29, remix: 0.57 }, when: { weather: ['rain', 'cloudy'] }, call: { still: 8, depth: [0, 30] },
    clue: 'Bridge Whirl, in rain or cloud, but no storm. Park for 8 seconds, then cast, top 30 m.',
    rule: 'Two booms now. White is a fake. When the blue one lands, hands off.', tip: 'Blue light? Let go of everything. The rest of the time, carry on Reeling.',
    meet: ['Boom.', 'You wait for the thunder.', 'Boom. That one came from the other side.'],
    after: ['It stops with both fins together, and looks down at them for a while.', 'It takes one step. Then it looks back, to check that you saw.', '"I saw," you say.'],
    page: 'It held back a storm with one fin for twelve years. The other fin went to sleep. Now it is learning to dance.',
  },
  {
    // 上回：月亮还给天上，它每晚在水面看着。这回：嘴空出来了，该说话了
    id: 'yx_mirrorball', name: 'Mirrorball (Deluxe)', epithet: 'Testing, testing', by: 'lumi', region: 'neon', spot: 'n3', sp: 'mirrorball', len: 32,
    over: { look: { col: { back: [0.72, 0.5, 0.66], side: [0.86, 0.62, 0.74], belly: [0.98, 0.84, 0.74], fin: [0.8, 0.56, 0.76], accent: [0.98, 0.82, 0.6] }, pat: { kind: 'gradient', amt: 0.6, col: [0.4, 0.3, 0.62] }, glow: { col: [2.2, 1.4, 1.7], amt: 0.9, kind: 'line' }, extras: ['streamers', 'whiskers'], irid: 0.9 }, moves: [{ id: 'sweep' }, { id: 'song', p: { tol: 0.09 } }, { id: 'pulse', p: { n: 5, bpm: 72 } }, { id: 'shock', w: 0.7 }, { id: 'glide', from: 3 }, { id: 'ram' , w: 0 }, { id: 'leap', w: 0 }, { id: 'gulp', w: 0 }, { id: 'suction', w: 0, p: { n: 4 } }, { id: 'drum', w: 0, p: { n: 5, bpm: 84 } }, { id: 'chord', w: 0 }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.37, hurt: 1.06, bias: { heavy: 1.61, flow: 0.56 }, call: { bait: 'song', depth: [4, 24] },
    clue: 'Below the Steps, 4 to 24 m, with a bait that makes a sound. It wants to talk to somebody.',
    rule: 'Hold any note for a second, and it learns it. When it knows enough, it sings.', tip: 'High or low, any note will do. Just keep the line still for one second.',
    meet: ['Something is floating there with its mouth open, facing the moon.', 'Nothing comes out. It has no idea what people say first.'],
    after: ['It sings every tune it ever heard, one after the other.', 'There is one you know. Your string answers: three plucks.', 'It asks if that was good. You say yes. It starts again from the top.'],
    page: "You can't talk with your mouth full of moon. Now it sings what you hum. A bit flat. Lumi stayed all night.",
  },
  {
    // 上回：绕着空海转了十二年，停下来，把 BACKBEAT 的牌子给你。这回：不用守着了，角也肯化了
    id: 'yx_icebreaker', name: 'Icebreaker (Deluxe)', epithet: 'The spring edit', by: 'inch', region: 'aurora', spot: 's6', sp: 'icebreaker', len: 54,
    over: { look: { extras: ['horn', 'moss'], shine: 0.35, col: { back: [0.07, 0.17, 0.17], side: [0.15, 0.32, 0.31], belly: [0.62, 0.72, 0.66], fin: [0.1, 0.27, 0.2], accent: [0.66, 0.9, 0.7], eye: [0.6, 0.95, 0.8] }, pat: { kind: 'cracks', scale: 4, amt: 0.45, col: [0.5, 0.8, 0.66] }, glow: { col: [0.3, 0.8, 0.6], amt: 0.25, kind: 'pattern' } }, moves: [{ id: 'frostline', p: { turns: 2 } }, { id: 'sweep' }, { id: 'song', w: 0.6 }, { id: 'sounding', from: 2, w: 0.7 }, { id: 'wavewall', from: 2 }], strings: undefined },
    d: 0.8, sec: 250, stam: 1.45, hurt: 0.94, bias: { heavy: 1.38, flow: 1.24, rig: 0.44 }, when: { slot: ['dawn'] }, call: { bait: 'hot', depth: [5, 60] },
    clue: 'Dawn, Quiet Shadow, 5 to 60 m, with a hot bait. It is spring. It wants to feel it.',
    rule: 'It charges from one side. Lean to that side, and hide behind the ice.', tip: 'No ice left on that side? Lean the other way. And keep the line loose.',
    meet: ['Out on the empty sea, the ice is cracking its knuckles.', '"Three fingers shorter!" yells Mr. Inch. "The horn! THREE!"', 'It seems to have just noticed. It pokes everything, to check.'],
    after: ['The last bit of horn comes off, and floats away like a popsicle.', 'It tries to poke the air. It misses. It looks surprised.', 'Mr. Inch writes: zero fingers. …Nicer than last year.'],
    page: "For twelve springs it kept its horn frozen. Somebody had to stand guard. This year it didn't. It feels light.",
  },
  {
    // 上回：你伸手，它伸手，水面上只有你自己。这回：它在等你叫它
    id: 'yx_feedback', name: 'Feedback (Deluxe)', epithet: 'All your best moves, in one fish', by: 'pip', region: 'hush', spot: 'b4', sp: 'feedback', len: 78,
    over: { look: { translucent: 0.1, col: { back: [0.02, 0.024, 0.04], side: [0.045, 0.05, 0.08], belly: [0.3, 0.26, 0.16], fin: [0.06, 0.055, 0.05], accent: [0.95, 0.78, 0.35], eye: [1, 0.86, 0.45] }, pat: { kind: 'runes', scale: 5, amt: 0.9, col: [0.95, 0.76, 0.32] }, glow: { col: [2.2, 1.6, 0.6], amt: 0.9, kind: 'pattern' } }, strings: undefined },
    d: 0.8, sec: 250, stam: 1.52, hurt: 1.05, bias: { volt: 0.52, frost: 0.69, drift: 1.35, crew: 2.04, rig: 1.41, heavy: 1.45 }, call: { bare: true, still: 12, depth: [0, 60] },
    clue: 'The Middle of It, bare hook. Park for 12 seconds, then cast, top 60 m. Just say hi.',
    rule: 'It plays the moves you do best. Three of them in a row is its name.', tip: "You're good at all of these. Later on, lean at a move, and that is the one it plays.",
    meet: ["Your reflection is down there. You lift a hand. It doesn't.", 'It is waiting for you to say something first.'],
    after: ['You call its name.', 'It answers in your voice, only a little lower.', 'Your rod feels lighter than it did this morning.'],
    page: "Last time it used your worst moves. This time, your best. Pip asked its name. It's those three, in a row.",
  },
];
