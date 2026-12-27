// 饵 30 种。tags 决定谁会来，size 决定来的个头，mods 是挂着它那一竿的小脾气。
import type { BaitDef } from '../sim/build/api';
import type { StatMods } from '../sim/fight/api';
import type { BaitTag, Tier } from '../core/types';
const X = (n: number) => ({ mul: n }), A = (n: number) => ({ add: n });
const b = (id: string, name: string, tier: Tier, tags: BaitTag[], size: [Tier, Tier], way: { p?: number; c?: Record<string, number> }, desc: string, mods?: StatMods, reusable?: boolean): BaitDef => ({ id, name, tier, tags, size, price: way.p, craft: way.c, desc, mods, reusable });
export const BAITS: BaitDef[] = [
  // Sunny Cay：随手可得
  b('worm', 'Worm', 1, ['worm'], [1, 3], { p: 1 }, 'Dug up this morning. It had other plans.'),
  b('lugworm', 'Fancy Worm', 1, ['worm'], [1, 4], { p: 2 }, 'A worm with extra legs. Fish will always pay extra for legs.', { bite: X(1.1) }),
  b('shrimp', 'Shrimp Snack', 1, ['shrimp'], [1, 4], { p: 3 }, 'Peeled and cleaned. The fish eat better than you do.'),
  b('wigglelure', 'Wiggler', 1, ['shiny', 'fish'], [2, 5], { p: 45, c: { wood: 3 } }, 'Fake, painted, lasts forever. They fall for it every single time.', { bite: X(0.9) }, true),
  b('breadball', 'Bread Ball', 1, ['plant'], [1, 3], { p: 1 }, "Yesterday's sandwich, rolled up. Please don't eat it yourself.", { bite: X(1.15), quality: X(0.95) }),
  // The Stacks
  b('seaweed', 'Seaweed Chips', 2, ['plant'], [2, 5], { p: 6 }, 'Lightly salted. For fish who read the label.'),
  b('driedanchovy', 'Anchovy Crisps', 2, ['fish'], [2, 5], { p: 8 }, 'Catching fish with fish. Nobody ask any questions.'),
  b('squidtentacle', 'Squid Jerky', 2, ['squid'], [3, 6], { p: 10 }, 'So chewy they forget to let go.', { hook: X(1.1) }),
  b('spoonlure', 'Shiny Spoon', 2, ['shiny'], [2, 6], { p: 160, c: { iron: 4, pearl: 1 } }, 'It flips, it flashes, it used to live in a soup bowl.', { bite: X(1.05) }, true),
  // Ember Coast
  b('chilishrimp', 'Chili Shrimp', 3, ['shrimp', 'hot'], [3, 6], { p: 18 }, 'Ember Coast recipe. First they bite, then they get mad about it.', { jinGain: X(1.05) }),
  b('ashball', 'Lava Popcorn', 3, ['hot'], [3, 7], { p: 26, c: { 'scale:bottom': 1 } }, 'Warm in your pocket. Pops when it hits the water.', { resHeat: A(0.12) }),
  b('chum', 'Stinky Mix', 3, ['blood', 'fish'], [4, 7], { p: 30 }, 'You can smell it from the next island. So can they. The big ones, mostly.', { big: X(1.15), bite: X(1.1) }),
  b('coconut', 'Coconut Chunk', 3, ['plant', 'shiny'], [2, 5], { p: 14 }, "Turtles stop whatever they were doing. It's never much."),
  // Rustwater
  b('weedflower', 'Gold Poppers', 4, ['plant', 'glow'], [3, 6], { p: 36 }, 'Little gold bubbles off the Rustwater weed. Bite one and it goes pop.', { quality: X(1.06) }),
  b('shipworm', 'Retired Shipworm', 4, ['worm'], [3, 7], { p: 40 }, 'Ate three whole boats, then quit. Very plump. Misses the sea.', { hook: X(1.08) }),
  b('glowwick', 'Glow Stick', 4, ['glow'], [4, 7], { p: 52 }, 'Crack it, shake it, sink it. See who shows up.', { gold: X(1.1) }),
  b('wholesquid', 'The Whole Squid', 4, ['squid', 'fish'], [5, 7], { p: 60 }, 'A lot of snack for a lot of fish.', { big: X(1.2), bite: X(0.9) }),
  // Voltage Bay
  b('eelchunk', 'Buzz Bites', 5, ['fish', 'shiny'], [4, 8], { p: 85, c: { 'scale:eel': 1 } }, 'Sour, fizzy, still twitching. Please wear gloves.', { resShock: A(0.12) }),
  b('ambergris', 'Whale Perfume', 5, ['blood', 'song'], [5, 8], { p: 130, c: { 'scale:whale': 1 } }, 'A whale sneezed and somebody bottled it. Fish go very quiet around it.', { luck: X(1.12) }),
  b('metaljig', 'Tin Fish', 5, ['shiny', 'fish'], [4, 8], { p: 900, c: { iron: 16, 'core:voltage': 1 } }, "Tunde made it. The tail's on backwards. It works better that way.", { strike: X(1.05) }, true),
  // Neon Gulf
  b('glowshrimp', 'Glow Shrimp', 6, ['shrimp', 'glow'], [4, 8], { p: 150 }, 'A night-light you can eat. They fight over it.', { bite: X(1.12) }),
  b('conchwhistle', 'Conch Whistle', 6, ['song'], [5, 8], { p: 1600, c: { pearl: 6, 'core:neon': 1 } }, 'Sings underwater, a little flat. Singers come up just to correct it.', { window: X(1.03) }, true),
  b('starcandy', 'Star Candy', 6, ['glow', 'plant'], [4, 7], { p: 170 }, "Glowing plankton in honey. Pip thinks it's real stars. Let her.", { gold: X(1.15) }),
  // Aurora Shelf
  b('frozenshrimp', 'Shrimp Pop', 7, ['shrimp', 'cold'], [5, 8], { p: 230 }, "Shrimp on a stick, frozen solid. By the time it melts, someone's here.", { resCold: A(0.12) }),
  b('krillbrick', 'Krill Brick', 7, ['shrimp', 'blood'], [6, 8], { p: 290 }, '100,000 krill in one brick. Some guests take three bites. Some take three bricks.', { big: X(1.25), bite: X(0.95) }),
  b('snowfluff', 'Snow Fluff', 7, ['cold', 'shiny'], [5, 8], { p: 260 }, "Looks like snow, won't melt. Feels like wool, won't warm you.", { quality: X(1.08) }),
  // The Hush 与 Skysea
  b('ghostlight', 'Peekaboo Light', 8, ['spirit', 'glow'], [6, 8], { p: 420, c: { 'scale:spirit': 1 } }, "Close your hand and it's gone. Open it and it's back. It could do this all day.", { luck: X(1.15) }),
  b('cottoncandy', 'Cotton Candy', 9, ['plant', 'spirit'], [5, 8], { p: 520 }, 'Pinched off a cloud up in Skysea. Hook it fast, it floats away.', { elastic: X(1.05) }),
  b('reflection', 'Selfie', 9, ['spirit', 'song'], [6, 8], { p: 5200, c: { pearl: 20, 'core:hush': 2 } }, 'Peeled off the flat water of the Hush. Now there are two of you down there.', { window: X(1.04), gold: X(1.1) }, true),
  b('wildcard', 'Wildcard', 10, ['worm', 'shrimp', 'fish', 'squid', 'spirit'], [3, 8], { p: 800, c: { 'core:hush': 1, 'core:skysea': 1 } }, "Tastes like whatever they want most. Even Biscuit doesn't know what's in it.", { bite: X(1.1), big: X(1.1), luck: X(1.1) }),
];
export const BAIT_MAP: Map<string, BaitDef> = new Map(BAITS.map((x) => [x.id, x]));
