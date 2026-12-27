// 奇遇二十二段：不搏鱼的站。每段至少两条路，代价与好处事先说个七八分，结果掷骰子。
// 巡演路上的荒唐事：谁都一本正经，没人觉得哪儿不对。写的时候只让人看见东西，不替东西解释。
import { abbr } from '../../data/boons';
import type { Gift, RunState } from './api';
export interface Fx {
  hp?: number; coin?: number; hpAdd?: number; /** 随机精进几张 */ up?: number; /** 摆一份三选一 */ offer?: { rar: number; gift?: Gift; relics?: number }; /** 沾一件晦气 */ curse?: 1; /** 洗掉一件晦气 */ wash?: 1; /** 随机丢掉一张（不丢最后两个主动技） */ lose?: 1;
  /** 约一架：赢了照常挑灵机，另加潮钱 */ fight?: { kind: 'fish' | 'elite'; gift: Gift; coin?: number }; /** 下一份三选一更好 */ hum?: number; reroll?: number;
}
export interface Out { w: number; text: string; fx: Fx }
export interface Choice { label: string; /** 说在前头的 */ note: string; need?: { coin?: number; hp?: number; curse?: 1 }; out: Out[] }
export interface EventDef { id: string; name: string; /** 谁在场（npc id），没有人就是空水面 */ who?: string; ch: string; text: string; choices: Choice[]; /** 只在这几层出现 */ layer?: number[]; when?: (r: RunState) => boolean }
const O = (w: number, text: string, fx: Fx = {}): Out => ({ w, text, fx });
const Q = (label: string, note: string, out: Out[], need?: Choice['need']): Choice => ({ label, note, out, ...(need ? { need } : {}) });
const E = (id: string, name: string, text: string, choices: Choice[], o: Partial<EventDef> = {}): EventDef => ({ id, name, ch: abbr(name), text, choices, ...o });

export const EVENTS: EventDef[] = [
  E('letters', 'Returned Mail', 'A whole sea of envelopes, packed as tight as a crowd. Every one of them says TO: YOU. None of them say which you.', [
    Q('Open one', "6 in 10 it's something good", [O(6, "Half a song. The other half must be in another envelope. You hum what you've got, twice, and your hands work out the rest.", { offer: { rar: 0.4, gift: 'pu' } }), O(4, 'It says "STOP OPENING OTHER PEOPLE\'S MAIL." The ink is still wet. Now it\'s on you.', { curse: 1 })]),
    Q('Sort them by size', '+12 Line', [O(1, 'Big ones in the back, small ones in front, like a class photo. The whole lot floats off looking proud. Somebody had to do it.', { hp: 12 })]),
  ]),
  E('oldman', 'Man in a Tub', 'Rook is fishing from a washtub. The tub is small. Rook is not. You get close enough to see that his line has no hook on it.', [
    Q('Sit with him', 'No talking. +18 Line', [O(1, 'The sun slides down an inch. "Got one," says Rook. He means your shoulders. They were up around your ears. Now they\'re not.', { hp: 18 })]),
    Q('Ask him how it works', 'Level up 1 Loop, -8 Line', [O(1, 'He hands you the rod. It weighs as much as a fridge. You drop it on your foot, but now your hands know what heavy feels like.', { up: 1, hp: -8 })]),
    Q('Borrow the tub', "He doesn't say no", [O(5, 'The bottom is paved with tickets. He\'s been sitting on them for years. "Take them," says Rook. "They itch."', { coin: 60 }), O(5, "There's a hole in it. There was always a hole in it. The tub had nothing to do with the floating. That was just Rook.", { hp: -9, coin: 15 })]),
  ], { who: 'rook' }),
  E('scale', 'The Weigh-In', "A fish scale hangs from a buoy. On one side there's a rock with YOU written on it. The other side is empty. The empty side is heavier.", [
    Q('Put a bit of yourself on it', '-12 max Line, pick a Gold Record', [O(1, 'It balances. A light turns green and a slot spits out a receipt: "THANK YOU. NO REFUNDS."', { hpAdd: -12, offer: { rar: 1, gift: 'qi', relics: 3 } })]),
    Q('Put 40 tickets on it', '+10 max Line', [O(1, "Your side goes down so fast that the other side throws a bucket of water in your face. It's warm. You feel about ten percent bigger.", { coin: -40, hpAdd: 10, hp: 10 })], { coin: 40 }),
    Q('Steal the rock', "+30 tickets. It's probably fine", [O(6, "A guy in a speedboat buys it off you in four minutes. He doesn't say why. You don't ask.", { coin: 30 }), O(4, 'You sell it to a guy in a speedboat. From then on your boat leans a little to the left. So do you.', { coin: 30, curse: 1 })]),
  ]),
  E('cat', "Biscuit's Cousin", "A cat even wider than Biscuit sits on a floating crate. He says he's Biscuit's cousin. He also says he's never met Biscuit. The crate says NO REFUNDS.", [
    Q('Buy the crate', '45 tickets, a good Loop for sure', [O(1, "There's a smaller crate inside. Inside that there's one record, perfectly flat, and about a kilo of cat hair.", { coin: -45, offer: { rar: 0.8 } })], { coin: 45 }),
    Q('Pet him', 'At your own risk', [O(5, 'His eyes close. One paw slides a stack of tickets across the crate. "Behind the ear was good," he says. "Tell no one."', { coin: 70 }), O(5, 'First he shows you the claws. Then he shows you the bill.', { hp: -8, coin: -10 })]),
    Q('Ask about Biscuit as a kitten', 'Next Loop pick: 1 more choice', [O(1, 'It takes an hour. There are photos. You learn a lot about Biscuit, and a bit too much about a fish that went missing from your kitchen.', { hum: 1 })]),
  ], { who: 'biscuit' }),
  E('clock', 'One Minute to Midnight', "Mr. Tick has a clock pressed to his ear. It's stuck at one minute to midnight. There's a crowd inside, counting down from ten. They keep stopping at four.", [
    Q('Give it a push', 'Level up 1 Loop. Something will hear it', [O(1, "THREE, TWO, ONE. Confetti everywhere. A long way down, something wakes up and wants to know who's having a party.", { up: 1, fight: { kind: 'fish', gift: 'bian', coin: 15 } })]),
    Q('Wait with it', '+15 Line', [O(1, "You and Mr. Tick split a sandwich. It's one minute to midnight the whole time. Best lunch break of the tour.", { hp: 15 })]),
  ], { who: 'tick' }),
  E('twin', 'Same Boat', "A boat comes out of the fog. It's your boat. Same dent, same sandwich on the dashboard. The person driving is you with a better haircut.", [
    Q('Swap something', 'Lose a random Loop, pick a better one', [O(1, 'Neither of you says a word. You both sail away sure that you got the better deal.', { lose: 1, offer: { rar: 1.4 } })]),
    Q('Race them to the next fish', 'Fight a Diva, +35 tickets', [O(1, 'You both point at the same shadow. "Mine," you both say. The shadow turns around. It heard that.', { fight: { kind: 'elite', gift: 'qi', coin: 35 } })]),
    Q('Nod and keep going', '+8 Line', [O(1, 'You nod. They were already nodding.', { hp: 8 })]),
  ]),
  E('market', 'Open Mic Night', "A stage, tied across four boats. The band went home but the lights are still on. Forty seagulls in the front row are waiting for whoever's next.", [
    Q('Get up there', 'Could go great. Could go seagull', [O(6, 'You tell the one about the fish that got away. By the third time through, the seagulls are crying. They throw tickets. Where did they get tickets?', { coin: 55, hum: 1 }), O(4, 'You open with a joke about fries. They came here for fries. They throw fish at you, and they have excellent aim.', { hp: -7, coin: 20 })]),
    Q('Dig through the costume trunk', 'Trade a random Loop for a good one', [O(1, "You take the silver jacket and leave something of yours. It's the rule, it's written inside the lid. The jacket fits like it was waiting.", { lose: 1, offer: { rar: 1 } })]),
  ]),
  E('stove', 'Honor System Noodles', "A noodle cart on a rock, and nobody around. The pot is boiling. One bowl is full. The sign says PAY WHAT YOU WANT. WE'LL KNOW.", [
    Q('Eat, and leave 20 tickets', '+26 Line', [O(1, 'Spicy, then sweet, then a little bit smoky. You wash the bowl. When you look up the sign says NICE.', { coin: -20, hp: 26 })], { coin: 20 }),
    Q('Eat and run', "+26 Line. They'll know", [O(5, 'Nobody comes after you. You look over your shoulder for an hour anyway. Great noodles, though.', { hp: 26 }), O(5, "A mile out, you hear something boiling. It's coming from your cabin. It's the pot.", { hp: 20, curse: 1 })]),
    Q('Top up the pot', 'Wash off a Jinx, +10 Line', [O(1, 'A cloud of steam rolls right through you and out the other side. You smell like soup. Everything else is gone.', { wash: 1, hp: 10 })]),
  ]),
  E('kid', 'Pip Was Here', 'A stack of drawings floats by with a pebble on top. Fish nobody has ever seen, all a bit crooked. Each one is signed: PIP, AGE 8, THIS IS REAL.', [
    Q('Fish for the one on top', 'Fight a fish, +15 tickets. Samples more likely', [O(1, 'You hold the drawing over the side like a menu. Something down there reads it and gets offended. She got the teeth exactly right.', { fight: { kind: 'fish', gift: 'po', coin: 15 } })]),
    Q('Dry them off and keep them', '+6 Line. Next Loop pick: 1 more choice', [O(1, "One of them is you. You're bigger than the boat, and you're smiling. You look at that one for a while.", { hum: 1, hp: 6 })]),
  ], { who: 'pip' }),
  E('debt', /* tl: loan shark 是放高利贷的，这里真是一条鲨鱼；双关译不出就写「放贷的鲨鱼」 */ 'Loan Shark', 'A very small shark sits behind a very big desk. The desk is floating. So is the lamp. "I\'m a shark," he says. "I do loans. I don\'t see what\'s funny."', [
    Q('Borrow some', '+110 tickets, and a Jinx', [O(1, "He writes your name in the book, very neatly. You're a mile away before you remember that you never told him your name.", { coin: 110, curse: 1 })]),
    Q('Pay off an old one', '50 tickets: lose a Jinx, +6 max Line', [O(1, '"I\'ve never borrowed anything," you say. The shark turns the book around. It\'s your handwriting. You were four. It was for ice cream.', { coin: -50, wash: 1, hpAdd: 6, hp: 6 })], { coin: 50 }),
    Q('No thanks', "You don't owe anybody", [O(1, '"Huh," says the shark. Nobody has ever said that to him. He gives you a few tickets, just to see how it feels.', { coin: 12 })]),
  ]),
  E('wreck', 'Set One More Place', 'Only the tip of the mast sticks out. But there\'s light in the windows down there, and forks clinking, and somebody yelling, "Set one more place!"', [
    Q('Go down and eat', '+20 Line, and maybe something else', [O(6, "You can see right through everybody, but they're lovely. Bit heavy on the salt. They fill your pockets on the way out.", { hp: 20, coin: 35 }), O(4, "There's something in your soup. It's your own bobber. The whole table goes quiet.", { hp: 20, curse: 1 })]),
    Q('Knock and tell them they sank', 'Fight a Diva, +25 tickets', [O(1, "Silence. The lights go out, one window at a time. Then something very big comes up to see who's being so rude.", { fight: { kind: 'elite', gift: 'qi', coin: 25 } })]),
    Q('Sail past on tiptoe', 'Let them eat', [O(1, '"See? Manners," says a voice under the water. Something lands in your boat. It\'s a tip.', { hp: 6, coin: 10 })]),
  ]),
  E('quill', 'Dr. Quill on a Door', 'Dr. Quill has been floating on a door for days. "Chapter nine," he reads to you. "There is no such thing as a fish in a hat." Behind him is a fish in a hat.', [
    Q('"Look behind you."', 'Level up 1 Loop', [O(1, 'He turns around. No fish. He turns back. Fish. "Very funny," he says, and fixes your grip, because it\'s been bothering him.', { up: 1 })]),
    Q('"You\'re right, Doc."', 'A better Loop pick, -6 Line', [O(1, "Nobody ever tells him that. He's so happy he gives you everything on the door. Then the door sinks, and you have to go in and get him.", { offer: { rar: 0.9 }, hp: -6 })]),
    Q('"Are you lost again?"', '+14 Line', [O(1, '"I am exactly here," he says. You split a cheese sandwich. The fish gets the crust.', { hp: 14 })]),
  ], { who: 'quill' }),
  E('mirror', 'Very Flat Water', "The water's so flat you can check your teeth in it. You see you, your boat, and somebody behind you fixing your line. There's nobody behind you.", [
    Q('Let them finish', 'Level up 2 Loops, get a Jinx', [O(1, "They're fast, and they're good at it. One ripple and they're gone. The line is perfect. The back of your neck is cold.", { up: 2, curse: 1 })]),
    Q('Turn around', 'Nobody there. Probably', [O(5, "Nobody. But half your line is wound up neat and tidy, and there's a mint on your seat.", { hp: 12 }), O(5, "Nobody. You turn back to the water. Your reflection doesn't turn back.", { hp: -6, offer: { rar: 1.2, gift: 'bian' } })]),
  ]),
  E('drum', 'Lost Thunder', 'A little drum is bouncing over the waves. Boom. Boom. Watts says thunder drops stuff all the time and never comes back for it.', [
    Q('Hit it three times', 'Anything could happen', [O(4, "On the third hit the sky joins in, right on the beat. Your line lights up. It's going to remember that.", { offer: { rar: 1.3, gift: 'qi', relics: 1 } }), O(3, 'On the third hit the sky joins in, right on your head. Wonderful timing. Awful manners.', { hp: -14, coin: 30 }), O(3, 'On the third hit, nothing. The drum looks embarrassed and sinks.', { coin: 20 })]),
    Q('Wrap it up for Watts', '+35 tickets', [O(1, "Somebody's going to want this back. You wrap it in three towels. It hiccups all the way there.", { coin: 35 })]),
  ], { who: 'watts' }),
  E('net', 'The Biggest Net', 'The net goes from one end of the sky to the other. Caught in it so far: the moon, two boots, half a sentence. And, since just now, you.', [
    Q('Cut your way out', '-10 Line, pick a good Loop', [O(1, 'At the third knot the whole net sighs and lets go. You keep the half sentence. It says, "and that\'s why you never…"', { hp: -10, offer: { rar: 0.8 } })]),
    Q('Untie it, knot by knot', 'Level up 1 Loop, fight a fish, +20 tickets', [O(1, 'By midnight your fingers can do it on their own. A crowd has come up from below to watch. One of them wants a turn.', { up: 1, fight: { kind: 'fish', gift: 'pu', coin: 20 } })]),
    Q('Take the boots', "They're both left boots", [O(1, "There's money in the toes. Somewhere out there is a person with two right boots, having a very long day.", { coin: 45 })]),
  ]),
  E('shen', 'Mirage Has Your Shadow', 'A light comes on in the fog. "You left half your shadow at my place," says Mirage. "I kept it warm for you. Want it back, or want what it\'s worth?"', [
    Q('"What\'s it worth?"', 'Pick a Gold Record, -8 max Line', [O(1, 'Mirage opens a flat black case. You choose. On the way back to the boat, the light shines through you a little.', { offer: { rar: 1, gift: 'qi', relics: 3 }, hpAdd: -8 })]),
    Q('"My shadow, please."', '+8 max Line', [O(1, "It clicks back on at the heels. It's cold, and it smells like popcorn. It had a better weekend than you did.", { hpAdd: 8, hp: 8 })]),
    Q('"Want the other half?"', '+65 tickets', [O(1, '"Nobody has ever asked me that," says Mirage, and pays on the spot. You have no shadow now. It\'s fine. It\'s actually cooler.', { coin: 65 })]),
  ], { who: 'mirage' }),
  E('birds', 'Tree, No Island', "A tree in the middle of the sea. No island, just the tree, full of birds. You pull up. They all shuffle over and leave one branch free. It's your size.", [
    Q('Climb up and sit', '+16 Line. Next Loop pick: 1 more choice', [O(1, "You can see for miles. Fish over there. Wind over there. Over there, nothing at all. The bird next to you nods. It's been saying so for years.", { hp: 16, hum: 1 })]),
    Q('Eat the fruit', "7 in 10 it's sweet", [O(7, 'Sweet. The seed says thank you in a tiny voice. You decide not to think about it.', { hpAdd: 7, hp: 7 }), O(3, 'So sour that you remember everything you did last Tuesday, including how to do this properly.', { hp: -6, up: 1 })]),
    Q('Pick up what the birds dropped', 'They like shiny things', [O(1, "Tickets, a button, half an earring. The birds watch you dig around like you're not a very bright bird.", { coin: 40 })]),
  ]),
  E('bottle', 'Half a Soda', "A bottle bobs up and stops right by your hand. Somebody drank half of it. The label says THE REST IS YOURS. IT'S VERY FIZZY.", [
    Q('Drink it', "It's VERY fizzy", [O(5, 'You burp so hard the boat moves. A gull asks to be moved to another table. Your hands have never been this steady.', { up: 1, hp: 8 }), O(5, "You hiccup for six hours. You try to explain it to the anchor. The anchor isn't impressed.", { hp: 12, curse: 1 })]),
    Q('Share it with the sea', 'Somebody might say thanks', [O(1, 'The whole sea burps. A shadow does one happy lap around your boat, bumps something up against the side and wobbles off.', { offer: { rar: 0.5, gift: 'po' } })]),
  ]),
  E('signpost', 'The End, 1 Mile', 'A signpost in the water says THE END, 1 MILE, with an arrow pointing ahead. You sail a mile. Same sign. The arrow is still pointing ahead.', [
    Q('Turn the arrow', '-5 Line, and see where you end up', [O(5, "The sea takes a left. You're in a corner that isn't on any map. There's a package here with your name on it, and a lot of dust on that.", { hp: -5, offer: { rar: 1.1 } }), O(5, "The sea takes a left. You're in a corner that isn't on any map. Somebody lives here, and you didn't call first.", { hp: -5, fight: { kind: 'elite', gift: 'qi', coin: 30 } })]),
    Q('Write something on the back', '+1 reroll, +6 Line', [O(1, 'You write "Good fish. Long drive." There are lots of notes back there. You know the handwriting on the very first one.', { reroll: 1, hp: 6 })]),
    Q('Use it for firewood', '+18 Line', [O(1, "It burns warm and smells like pine. In the morning there's another one up ahead.", { hp: 18 })]),
  ]),
  E('shadowfish', 'Shadow, No Fish', "A fish shadow slides over the sand. You look up. No fish. It circles your boat twice, like it wants to ask you something but it's shy.", [
    Q('Give it half your shadow', 'A Loop pick, a level up, and a Jinx', [O(1, 'It tries yours on. It has legs now! It runs, really runs, all the way around your boat, and gives you everything in its pockets.', { curse: 1, offer: { rar: 1.3, gift: 'po' }, up: 1 })]),
    Q('Follow it', 'Fight a Diva, +25 tickets', [O(1, 'It takes you to the deepest spot and stops. Ten seconds later the fish shows up, out of breath. The shadow just got here first.', { fight: { kind: 'elite', gift: 'po', coin: 25 } })]),
    Q('Wave', '+10 Line', [O(1, "It waves back. It hasn't got hands, so it uses everything.", { hp: 10 })]),
  ], { layer: [1, 2] }),
  E('grandma', 'Laundry Day', "A bit of shore, just as long as a clothesline. Somebody's humming behind a yellow sheet. All you can see is flip-flops. You yell hi. The humming stops.", [
    Q('Row over there', 'It takes a while', [O(1, "The shore won't get any closer, but the sheet blows off and lands on your head. It smells like sun. You fight your way out. No shore. There's string in the hem.", { hp: 24, hpAdd: 5 })]),
    Q('Hum the next line', 'Level up 1 Loop. Next Loop pick: 1 more choice', [O(1, "You don't know how you know it. Somebody laughs behind the sheet and finishes the song with you. Then they fold the laundry and go home.", { up: 1, hum: 1 })]),
  ], { layer: [2] }),
  E('queue', 'A Hundred Crabs', "A hundred crabs are waiting in line on a reef, sideways. There's nothing at the front. The first crab says the line was already here when it came.", [
    Q('Get in line', "You've got time", [O(6, "It's dark when your turn comes. The front of the line is a hole. A claw comes out, hands you a record and goes back in. A hundred crabs clap.", { offer: { rar: 0.9, gift: 'bian' } }), O(4, 'It\'s dark when your turn comes. "Sold out," says the hole. You get a few tickets and a number for next time.', { coin: 25, hum: 1 })]),
    Q('Cut in line', 'Think about it', [O(3, "They run sideways. You run straight. It isn't close.", { offer: { rar: 0.9 } }), O(7, 'A hundred crabs. Two hundred claws. You do the math on your way out.', { hp: -13, coin: 20 })]),
    Q('Sell them chairs', '+40 tickets', [O(1, "Crabs can't sit on chairs. Every single one of them buys a chair.", { coin: 40 })]),
  ]),
];
export const EVENT_MAP: Map<string, EventDef> = new Map(EVENTS.map((e) => [e.id, e]));
/** 遇事的顺序也归种子管：没见过的优先 */
export const eventsFor = (r: RunState) => { const ok = EVENTS.filter((e) => (!e.layer || e.layer.includes(r.layer)) && (!e.when || e.when(r))), fresh = ok.filter((e) => !r.tally.events.includes(e.id)); return fresh.length ? fresh : ok; };
