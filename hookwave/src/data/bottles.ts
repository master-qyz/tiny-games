// 漂流瓶。同一海域按数组次序漂来，need 未满足的先跳过。
// Nana 的信标着「第几天」：越往北数字越小。她是从北往南走的，玩家是倒着读的。每封都要好笑，好笑底下压一句真话，不解释。
// 明信片是 Odile 寄的，写到邮钱花完为止，所以末句没有句号，译文也别补。
import type { RegionId } from '../core/types';
import type { Bottle } from './quests/types';
const B = (region: RegionId, kind: NonNullable<Bottle['kind']>, id: string, title: string, text: string, need?: string): Bottle => ({ id, region, kind, title, text, ...(need ? { need } : {}) });
export const BOTTLES: Bottle[] = [
  // ───────── Sunny Cay ─────────
  B('sunny', 'stranger', 'q_man', "Milo's Bottle", "Dear person who found this:\nMy name is Milo and I am six. I threw this in the sea to see where it goes.\nWhere are you?\nI hope it's somewhere good."),
  B('sunny', 'nana', 'w_309', 'Day 309', "Minnow:\nI measured this bay. In oar strokes, because it's wet. I lost count twice, so I had to do it three times.\nEverything fits. Even the lighthouse.\nIt's very hot, though. Tunde's good winter coat is going to feel so silly."),
  B('sunny', 'joke', 'q_joke', 'No Need to Write Back', 'Two sardines see a submarine.\n"What IS that?" says one.\n"Relax," says the other. "It\'s a can of people."\n\nI\'ve been lost at sea for nine days, and this is all I\'ve got.'),
  B('sunny', 'bill', 'q_bill', 'Bill for Old Gus', 'To: Old Gus, Driftwood.\nBorrowed: one oar. Returned.\nBorrowed: one bucket. Returned.\nBorrowed: one sense of adventure. Twelve years late.\nPlease use it or give it back.'),
  B('sunny', 'ad', 'q_ad', "Tunde's Boatyard", 'Boats built. Boats fixed. Boats named.\nBuilding costs money.\nFixing costs money.\nNaming is free.\nIt really is free.\nPlease let me name one.'),
  B('sunny', 'nana', 'w_302', 'Day 302', "Minnow:\nNice place. White sand, clear water, fish that aren't too bright.\nI ate a mango and planted the stone on the sandbar. Go and check on it one day.\nIf a mango can settle in here, so can anybody.", 'bottle_w_309'),
  B('sunny', 'love', 'q_love', 'Please Point', 'Yesterday at the market, you looked at me.\nOr at the watermelons behind me.\nNext time, could you please point?'),
  B('sunny', 'will', 'q_will', 'Who Gets What', "I'm moving to a very small island, so I'm giving my things away.\nThe boat goes to my brother.\nThe net goes to my sister.\nMy temper: free to a good home.\nThere's a chocolate bar buried under the crooked tree. That one is mine. No digging."),
  B('sunny', 'poem', 'q_poem', 'On the Sand', "I wrote my name on the sand\nThe tide rubbed it out\nI wrote it again\nThe tide came back\nI think it's learning to spell"),
  // ───────── The Stacks ─────────
  B('stacks', 'ad', 'y_ad', 'For Rent', "FOR RENT: one rock.\nSunny, when it feels like it. Comes with a waterfall, birds, and neighbors.\nWe can't promise it will still be here when you arrive."),
  B('stacks', 'nana', 'w_264', 'Day 264', 'Minnow:\nThe fog\'s so thick I can\'t see my own oars. So I sing, and that way people can hear me coming.\nAfter an hour, somebody on a cliff yelled, "Lady! Have a rest!"\nWasn\'t that thoughtful? Nobody had talked to me in eleven days.'),
  B('stacks', 'joke', 'y_joke', 'The Map Shop', '"Is this map correct?"\n"It was on Monday."'),
  B('stacks', 'love', 'y_love', 'Note in a Lily Pad', "I didn't come last night because my mom was home.\nIt had nothing to do with you singing flat.\nYou did sing flat, though.\nSame time tomorrow?"),
  B('stacks', 'nana', 'w_261', 'Day 261', 'Minnow:\nI\'m staying with a lady whose front door faces a different way every morning.\nI asked her if it\'s scary. "Why?" she said. "He\'d never leave without me."\nI was up all night. I think I know how to do it now.', 'bottle_w_264'),
  B('stacks', 'stranger', 'y_lost', 'Lost Fish', 'LOST: one Sweetfish. Likes a fight. Has a notch in his left fin.\nIf you see him, please tell him he won.\nHe can come home now.'),
  B('stacks', 'bill', 'y_bill', 'The Wall', "One wall, fixed: 30 clams. It's both our wall, so that's 15 each. The person next door knows who she is.\n\n(Below that, in different handwriting:)\nThe person next door did not lean on it with a RAFT.\n\n(Below that, both together:)\nIf anybody asks, it was termites.", 'gd_done'),
  B('stacks', 'poem', 'y_poem', 'Rowing in Fog', "I'm rowing in the fog\nand I hear somebody else rowing\nI stop\nHe stops\nOh\nHello, rock"),
  // ───────── Ember Coast ─────────
  B('ember', 'poem', 'c_poem', 'Laundry Day', 'The mountain coughed\nAll my white shirts are gray now\nIt felt so bad about it\nthat it made me\nan extra-large sunset'),
  B('ember', 'nana', 'w_220', 'Day 220', 'Minnow:\nThe sand here is so hot that I hopped all the way up the beach. People thought it was a show. They gave me four clams.\nI kept them. It was a good show.\nI did look around to see if you were laughing. Habit.'),
  B('ember', 'bill', 'c_bill', 'URGENT ORDER', "Please send 20 water barrels. URGENT.\nReason: Salma is coming to the party, and she's bringing popcorn.\n\n(In different handwriting:)\nMake it 30."),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('ember', 'card', 'card_1', 'Postcard from Odile', "We're somewhere hot and smoky. He won't get out of the water. He says it's good for his back.\nMy sheets dry in nine minutes.\nThey charge by the word here, so I'll stop", 'giant_mossback'),
  B('ember', 'nana', 'w_218', 'Day 218', "Minnow:\nI had a hook made, with no barb. The girl at the forge thinks I forgot to draw it.\nAnybody can grab on to things. I want one that's good at letting go.\nThat sounds like advice. Ignore it. It cost me eleven clams, and I'm still upset.", 'bottle_w_220'),
  B('ember', 'stranger', 'c_ash', 'Second House on the Left', "Could somebody please tell me what snow looks like?\nThings fall out of our sky too, but they're black and hot.\nPlease write back. Forge Town, second house on the left. I'm the one sitting by the door."),
  B('ember', 'will', 'c_will', 'From the Old Boss', 'I\'m retired. I grow tomatoes now.\nThe forge goes to Freya. She doesn\'t talk much. Don\'t make her.\nFor thirty years I told her "it\'s all right." I had one "it\'s good" saved up, and I never gave it to her.\nIf you see her, tell her. It was good. It was always good.', 'giant_caldera'),
  B('ember', 'ad', 'c_ad', 'Hot Tub Beach', 'HOT TUB BEACH. Very good for your back.\nTen minutes: relaxed.\nTwenty minutes: very relaxed.\nThirty minutes: noodles.\nPlease keep an eye on the clock.'),
  // ───────── Rustwater ─────────
  B('rustwater', 'poem', 'h_poem', 'Look Down', "There are more boats\nunder the water than on top of it\nSo if it feels empty up here\nlook down\nYou're at a party"),
  B('rustwater', 'nana', 'w_181', 'Day 181', "Minnow:\nThere's golden seaweed here. Very pretty. It has my oar. I yelled at it for half an hour, and it held on tighter.\nSo I gave up and hummed a bit, and it let go.\nIt might have been the tide. I'm telling everybody it was the humming."),
  B('rustwater', 'bill', 'h_bill', 'Final Notice', 'To the ship Fair Wind:\nYou owe us 40 clams for rope. You are 120 years late.\nFor the late fees, please see the other side.\n\n(The other side is full. There are three more pages.)'),
  B('rustwater', 'stranger', 'h_an', 'A Letter Nobody Picked Up', "To As… (the rest has washed off)\n\nThree years, and not one word from you! Your gran is standing behind me while I write, so here come two pages of telling you off.\n(Two pages of telling him off.)\nPage three. Okay. She's done.\nAre you eating?"),
  B('rustwater', 'love', 'h_love', 'When the Fog Lifts', "You said you'd come over when the fog lifts.\nI asked around. The fog has never lifted.\nYou picked that on purpose, didn't you?\n\nThe door's open. Bring a flashlight."),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('rustwater', 'card', 'card_2', 'Postcard from Odile', "We spent the night in fog. He held me up nice and high, so I'd have a view. There was no view. It was sweet of him.\nSomebody was selling needles in the middle of nowhere. I bought one, to be nice", 'giant_mossback'),
  B('rustwater', 'nana', 'w_176', 'Day 176', "Minnow:\nThere's a big fellow out in the fog with a light on his head. He can't talk, so I blinked my lamp at him. Two weeks. Now he blinks back. I don't know what we're saying.\nWhen I get home I'll tell Halvard there's another keeper out here. Shy. Up all night. They'll get on.", 'giant_lighthouse'),
  B('rustwater', 'will', 'h_will', 'The Last Pot of Rice', "We're taking on water, and I'm making dinner.\nEverybody says they aren't hungry. I said eat, you'll swim better.\nThe rice is a bit crunchy.\nI'm sorry about the rice.\n\nThe kitchen, the Safe and Sound"),
  B('rustwater', 'ad', 'h_ad', 'Boat Names Wanted', "WANTED: old boat names. Don't throw them out! We put them on new boats.\nWe already have plenty of these:\nUnsinkable. Reliable. Safe Bet.\nNo more, please."),
  // ───────── Voltage Bay ─────────
  B('voltage', 'ad', 'l_ad', 'Conductor Cliff Inn', "We have rooms.\nWe have no windows.\nYou'll thank us."),
  B('voltage', 'nana', 'w_155', 'Day 155', "Minnow:\nToday I sat on the head of a very long fish and asked it for a favor.\nIt didn't say no. It may have nodded. It's a big head. When you're sitting on it, you can't tell.\nI said please, just in case."),
  B('voltage', 'joke', 'l_joke', 'Thunder and Lightning', 'Thunder: How are you always here first?\nLightning: You stop to think about what to yell.'),
  B('voltage', 'will', 'l_will', 'Two Kinds of Ink', "To whoever finds this:\nI don't think my boat will last the night. There's a very good cake in the cupboard. It's yours.\n\n(On the back, in different ink:)\nIt lasted the night.\nSorry about the cake."),
  B('voltage', 'nana', 'w_152', 'Day 152', "Minnow:\nA captain is teaching me knots. Three days now. She says I have hands like mittens.\nI said at least my knots hold. She said any knot can hold. Can yours let go?\nShe won't take my money. I owe her a dinner.", 'bottle_w_155'),
  B('voltage', 'love', 'l_love', 'While It Was Thundering', 'When it thundered, I said something. You said, "What?" I said, "Nothing."\nPlease don\'t ask me when it\'s quiet.\n\nNext time it thunders, ask me again.'),
  B('voltage', 'bill', 'l_bill', 'Old Coil, One Dinner', 'Dinner for eighty.\nSoup: all of it.\nFights: two.\nMaking up: two.\nSongs: too many.\nTo pay: nothing. Wash your own bowl.'),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('voltage', 'card', 'card_3', 'Postcard from Odile', 'He goes under the waves. I go over them.\nMy sheets have been washed now.\nSo has my hair.\nSo have my teeth', 'giant_mossback'),
  // ───────── Neon Gulf ─────────
  B('neon', 'joke', 'n_joke', 'What Time Is It?', '"Excuse me, what time is it?"\n"Dark."\n"I mean, what time?"\n"Still dark. You\'ve got loads."'),
  B('neon', 'nana', 'w_129', 'Day 129', "Minnow:\nNearly three months here, and I never saw the sun once. I'm the color of milk.\nWhen I left, everybody came down to the pier with a light. I said please don't see me off, I'll only cry.\nThey said they weren't. They said they were walking their lights."),
  B('neon', 'bill', 'n_bill', 'Pier Clock Shop', "Setting your clock: 3 clams.\nIf it's wrong, you get your 3 clams back.\nMoney made since we opened: 0 clams."),
  B('neon', 'poem', 'n_poem', 'Catch', "A star fell in the water\nIt didn't even say ow\nI put my hand in to get it\nand came up\nwith a handful of cold"),
  B('neon', 'stranger', 'n_wife', 'Next Town, Year Four', "Still dark today.\nThat man. It hasn't crossed his mind to come and find me. I said I'd be back by morning, so he's sitting there, waiting for morning.\nThat makes two of us, and not one good idea."),
  B('neon', 'nana', 'w_052', 'Day 52', "Minnow:\nThe fireflies here won't go to bed without a song, so I gave them the whale's one. Just the first half. I always nod off before the second.\nThere's one high note I can't get up to, so I walk around it. They don't complain.\nYou never did either. I thought you were asleep.", 'bottle_w_129'),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('neon', 'card', 'card_4', 'Postcard from Odile', "No sun here, so nothing dries. He blew on my sheets all night with his nose.\nNow they smell of turtle.\nI've decided I like it", 'giant_mossback'),
  B('neon', 'love', 'n_love', "It Didn't Forget", "I left a firefly outside your window. It was supposed to tell you something. It forgot.\n\nNo. It didn't forget.\nI got scared, and never told it what to say."),
  B('neon', 'ad', 'n_ad', 'Love Letters, While You Wait', 'We write your love letter for you.\nNever seen them in daylight? 20% off.\nSeen them in daylight, and you still want the letter? 50% off.'),
  // ───────── Aurora Shelf ─────────
  B('aurora', 'joke', 's_joke', 'Directions', 'Mr. Inch asked me the way to Warm-Up Station. I said, a hundred steps, straight on.\nHe left. Then he came back.\n"A hundred and four."'),
  B('aurora', 'nana', 'w_006', 'Day 6', "Minnow:\nThere's a whale up here that hums something lovely. I'm learning it from her. She's learning it back from me.\nNow she's flat too.\nHer whole family keeps turning around to look at me."),
  B('aurora', 'poem', 's_poem', 'Snow', 'Snow falls on the sea\nNo sound\nSnow falls on the boat\nNo sound\nSnow falls in my soup\nHEY'),
  B('aurora', 'ad', 's_ad', 'Help Wanted', "Warm-Up Station needs a helper.\nYou must be able to chop wood, stir soup, and not ask.\nPay: we'll see.\nSoup: yes."),
  B('aurora', 'will', 's_will', 'Half a Cookie', "I got lost in the snow last week, and I thought that was it for me.\nDo you know what I thought about? Half a cookie. I'd left it on the kitchen table.\nThey found me. I'm fine.\nBut if you've got half a cookie somewhere, go home and eat it."),
  B('aurora', 'nana', 'w_002', 'Day 2', "Minnow:\nI left in such a hurry that the soup's still on. Halvard will have seen it. He sees everything. He just doesn't mention it.\nI looked back, and the whole island was tiny. I held up my hand, and it fit.\nSo I thought: well. Then I can carry it.", 'bottle_w_006'),
  B('aurora', 'love', 's_love', 'It Melted', 'Last winter you said something to me, and it was so cold that the words froze. I took them home in my pocket.\nToday they melted.\nIt was: "Mind the step."'),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('aurora', 'card', 'card_5', 'Postcard from Odile', "Cold. He says we should sit still until spring. I said your back is big enough, I'll go for a ride around it and warm up.\nHalfway around, I forgot why.\nLovely view", 'giant_mossback'),
  // ───────── The Hush ─────────
  B('hush', 'stranger', 'b_empty', '(No Title)', "There is no letter in this bottle.\nJust a small piece of the dark.\nIt's quite friendly."),
  B('hush', 'will', 'b_will', 'Draft Number 4,000', "I'm leaving at sunrise, so this is my goodbye letter.\nThe trouble is, out here there's no sunrise.\nThis is draft number four thousand.\nIt's gotten so good that I don't want to go."),
  B('hush', 'stranger', 'b_quill', 'Thirty Years Old', "Dear Sir or Madam,\nI am a great admirer. May I ask how big you are?\nIf you're too busy to write back, just roll over. I'll see it from here.\nYours, Dr. Quill\n\n(The wax was never broken. You can read it through the glass.)", 'lord_feedback'),
  B('hush', 'nana', 'w_now', 'Yesterday', "Minnow:\nYou hear everything from behind its ear. Who's fighting, who's frying onions, who's learning the trumpet and should stop.\nTunde named another boat last night. I laughed so hard that the big one almost woke up.\nTalk louder near the well, would you? I like to keep up.", 'taps'),
  B('hush', 'stranger', 'b_man', "Milo's Second Bottle", "My name is Milo, and I'm eighteen.\nWhen I was six I threw a bottle in the sea and asked where you are. Nobody wrote back. I figured you were busy, being somewhere good.\nI'm leaving home tomorrow. When I'm somewhere good, I'll let you know.", 'bottle_q_man'),
  B('hush', 'joke', 'b_joke', 'The Only Joke in the Hush', '"What\'s in the Hush?"\n"One fish."\n"And what else?"\n"Nothing. There\'s no room."'),
  // ───────── Skysea ─────────
  B('skysea', 'stranger', 't_scale', 'Thank You, Whoever You Are', "Yesterday a fish scale fell out of the sky. It's bigger than my house.\nWe put legs on it, and now the whole village has lunch there.\nWe don't know who to thank, so we threw this bottle up as hard as we could."),
  /* tl: 钱只够写到这里，末尾故意没有句号 */ B('skysea', 'card', 'card_6', 'Postcard from Odile', "Four thousand six hundred somersaults. I counted.\nHe says he isn't tired.\nI said I am", 'giant_mossback'),
  B('skysea', 'nana', 'w_south', 'Day I Lost Count', 'Minnow:\nFrom up here our island is round. I had no idea. I only ever saw it from the side.\nI spent a year trying to get as far away as anybody can. I got there, I looked down, and it was our own roof.\nP.S. Bring more donuts than you think.', 'giant_crescendo'),
  B('skysea', 'joke', 't_sparrowfish', 'To the Big One Up There', 'Hey! You! Is it tiring, being that big?\nToday I flew from this cloud to that cloud. It took all morning. Best day of my life.\nNo need to write back.\n\nA Sparrowfish'),
  B('skysea', 'poem', 't_poem', 'Feet', 'A fish flew past my window\nI looked down at my feet\nStill there\nOh well'),
  B('skysea', 'ad', 't_ad', 'Cloud Sweeper Wanted', 'WANTED: one cloud sweeper.\nMust be okay with heights.\nMust be okay with never, ever finishing.\nYou get paid every evening, in sunsets.'),
];
export const BOTTLE_MAP: Map<string, Bottle> = new Map(BOTTLES.map((b) => [b.id, b]));
/** 捡到后要置的旗标 */
export const bottleFlag = (b: Bottle) => b.flag ?? 'bottle_' + b.id;
/** 此海域下一只该漂来的瓶子；都捡完了返回 null */
export const nextBottle = (region: RegionId, flags: Readonly<Record<string, number>>): Bottle | null => BOTTLES.find((b) => b.region === region && !flags[bottleFlag(b)] && (!b.need || !!flags[b.need])) ?? null;
