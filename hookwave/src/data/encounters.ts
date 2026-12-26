// 海上小奇遇：文字 + 选择 + 结果。有些会隔几天接着来。报酬一律写成「相当于钓几分钟鱼」，由 progress/economy 的 questReward 折算，后期不贬值。
import type { BaitTag, Clan, MatId, RegionId, TimeSlot, WeatherId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
import type { LifeKind } from '../world/api';

/** 触发处：活物种类，或 sea = 行船途中自己撞上 */
export type EncOn = LifeKind | 'sea';
export interface EncFx {
  /** 相当于几分钟钓鱼所得，可为负（付钱） */ coin?: number; xp?: number; pearl?: number;
  /** 'core:@' 指当前海域的精魄 */ mats?: Partial<Record<MatId | 'core:@', number>>;
  /** 给 n 份带该标签的饵，'*' 随意；由游戏层按当前阶挑 */ bait?: { tag: BaitTag | '*'; n: number };
  flags?: Record<string, number>;
  /** 附近的鱼汛：键为族类、鱼种或 '*' */ boost?: { mul: Record<string, number>; sec: number };
  weather?: { id: WeatherId; sec: number }; /** 过去几个钟头 */ hours?: number;
  /** 在附近放一个活物 */ spawn?: LifeKind;
  /** 立刻开打一条：tier 相对本海域常见级的加减，clan 限定族类 */ fight?: { tier: number; clan?: Clan; big?: boolean; mood?: 'lie' | 'jing' | 'chen' | 'ao' | 'juan' };
  /** 在海图上标出一处还没去过的秘境 */ reveal?: true;
  /** 临时状态，min 为真实分钟；回港不清 */ buff?: { name: string; min: number; mods: StatMods };
  /** 紧接着翻到另一段 */ next?: string;
}
export interface EncOut { w?: number; text: string; fx?: EncFx }
export interface EncChoice { text: string; /** 不满足时灰掉。coin 单位同上 */ need?: { coin?: number; flag?: string; mat?: [MatId, number] }; outs: EncOut[] }
export interface Encounter {
  id: string; title: string; on: EncOn; w?: number;
  regions?: RegionId[]; not?: RegionId[]; slots?: TimeSlot[]; weathers?: WeatherId[]; lv?: number;
  /** 要求的旗标；days 为该旗标立起后至少过几天 */ need?: { flag: string; days?: number }[]; /** 这个旗标立起后就不再发生 */ until?: string;
  /** 只发生一次；否则隔 gap 天可再遇（缺省 5） */ once?: true; gap?: number; /** 只能由 next 翻到 */ inner?: true;
  text: string[]; choices: EncChoice[];
}
const o = (text: string, fx?: EncFx, w?: number): EncOut => ({ text, ...(fx ? { fx } : {}), ...(w ? { w } : {}) });
const c = (text: string, ...outs: EncOut[]): EncChoice => ({ text, outs });
const n = (text: string, need: EncChoice['need'], ...outs: EncOut[]): EncChoice => ({ text, need, outs });

export const ENCOUNTERS: Encounter[] = [
  // ───── 漂流瓶 ─────
  { id: 'b_dear', title: 'Unfinished Letter', on: 'bottle', once: true, text: ['Half a letter in a bottle: "Hi. Everything is fine here. It\'s just that"', "That's it. The pen didn't run dry. Whoever it was just stopped."], choices: [
    c('Finish it: "I miss you."', o('Three words, and the cork goes back in. The bottle bumps your boat twice before it leaves.', { xp: 2, flags: { enc_dear: 1 } })),
    c('Finish it: "there aren\'t many fish."', o('You went with the safe one. The bottle floats off fast. It feels like a review.', { xp: 2, flags: { enc_dear: 2 } })),
    c('Put it back as it is', o("Not your sentence. You push the cork in gently, as if that helps.", { xp: 1 })) ] },
  { id: 'b_dear2', title: 'A Reply', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_dear', days: 2 }], text: ['Same bottle, new handwriting. The pen went through the paper in two places.', '"Three years of nothing, and THAT is what you write? Explain yourself!"'], choices: [
    c('Write: "I only found the bottle. I butted in. Sorry."', o("You fill a whole page. It's the longest letter you've ever sent, and it's to a stranger.", { xp: 3, flags: { enc_dear2: 1 } })),
    c('Write: "I\'ll tell you in person."', o("You throw it before you can chicken out. Your heart is pounding. It isn't even your letter.", { xp: 3, flags: { enc_dear2: 1 } })) ] },
  { id: 'b_dear3', title: 'Both of Them', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_dear2', days: 3 }], text: ['One sheet of paper, two kinds of handwriting, taking turns:', '"He came home." "I was halfway through a letter and noticed I could just row." "The pearls are for you. She picked them."'], choices: [
    c('Shake the bottle', o('Two pearls roll into your hand. You fold the letter up small and put it in the one pocket that stays dry.', { pearl: 2, xp: 5 })) ] },
  /* tl: Rook 是国际象棋的「车」，所以他画一座小城堡当签名；译名若丢了双关，画城堡照样成立 */
  { id: 'b_chess', title: 'Napkin Chess', on: 'bottle', once: true, text: ['A chess game drawn on a napkin, thirty-seven moves in. Black to play. No note, just a tiny castle in the corner.', 'You only know one person who talks this little.'], choices: [
    c('Play it safe', o('You tuck your king into the corner. The bottle seems to sigh as it hits the water.', { xp: 2, flags: { enc_chess: 1 } })),
    c('Do something crazy', o("You throw your queen into the middle of everything. Your palms are sweating. It's a napkin.", { xp: 2, flags: { enc_chess: 2 } })),
    c('Draw a fish on the board', o('It covers nine squares and is attacking all of them.', { xp: 2, flags: { enc_chess: 3 } })) ] },
  { id: 'b_chess2', title: 'Rook Moves', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_chess', days: 2 }], text: ['The napkin is back with one new move on it, and one word: "Again."', "There's a small packet under it, folded so neatly it's a little scary."], choices: [
    c('Think hard, play well', o("You think until the sun changes sides. The packet is bait. He mixed it himself. It even smells quiet.", { bait: { tag: '*', n: 8 }, hours: 1, flags: { enc_chess2: 1 } })),
    c('Write: "I give up."', o('Days later it hits you: you were winning. He must have stared at that napkin for a very long time.', { xp: 3, flags: { enc_chess2: 1 } })) ] },
  { id: 'b_chess3', title: 'The Last Napkin', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_chess2', days: 3 }], text: ['Two kings, an empty board, a draw.', "On the back there's a scrap of sea chart with one pencil dot. No explanation. For Rook, this is a speech."], choices: [
    c('Mark the spot', o("One more place on your chart. So that's how he always gets there first. He goes early, and then he waits.", { reveal: true, xp: 6 })) ] },
  { id: 'b_self', title: 'Your Own Handwriting', on: 'bottle', once: true, lv: 6, text: ["The note is in your handwriting, down to the wonky f. It's dated the day after tomorrow.", '"If you see two crates, don\'t trust the one on the right."'], choices: [
    c('Keep the note', o('You tuck it into the Fish-dex. New plan: write nothing for two days.', { flags: { enc_box: 1 }, xp: 1 })),
    c('Write back: "Why?"', o('You throw the bottle in. It drifts off in the direction of last week.', { flags: { enc_box: 1 }, xp: 2 })) ] },
  { id: 'b_map', title: "Pip's Treasure Map", on: 'bottle', regions: ['sunny', 'stacks'], text: ['A treasure map: one hill, one smiling fish, one enormous X. The X is in the middle of the ocean.', 'On the back: "BURIED IT!! DO NOT TELL BISCUIT!!"'], choices: [
    c('Drag a net over the X', o('Up comes a lunchbox: three marbles, some clams and a note. "CONGRATULATIONS!! YOU ARE THE FIRST WINNER!!"', { coin: 1.5, xp: 2 }), o("Three passes, nothing but sand. Then you notice you're holding the map upside down.", { xp: 2 })),
    c('Draw a little boat on it and put it back', o('Now the next person will know that somebody came looking.', { xp: 3 })) ] },
  { id: 'b_fog', title: 'Bottled Fog', on: 'bottle', not: ['hush', 'skysea'], text: ['The label says "STAGE FOG, LIVE AT THE STACKS. AGED THREE YEARS." The inside is white, and it\'s moving.'], choices: [
    c('Open it', o("First a wisp, then a cloud, then you can't find your own hands. The fish seem a lot more relaxed.", { weather: { id: 'mist', sec: 30 }, boost: { mul: { '*': 1.2 }, sec: 240 } })),
    c('Sell it to a collector', o('She holds it up to the light. "Two and a half years, tops." She buys it anyway.', { coin: 3 })) ] },
  { id: 'b_bill', title: 'Final Notice', on: 'bottle', regions: ['sunny', 'stacks', 'hush', 'skysea'], text: ['"Owed: three snacks. Interest: four snacks. Delivery: one snack. Pay in three days or I start counting in cat years."', 'Signed with a paw print. He found a way to mail a bill to the open sea. You have to respect that.'], choices: [
    n('Put the money in and mail it back', { coin: 2 }, o('Next time you see him, Biscuit lets you have half of his chair. Nobody gets half of the chair.', { coin: -2, xp: 3, buff: { name: 'Debt Free', min: 15, mods: { coin: { mul: 1.1 } } } })),
    c('Change the "four" to a "one"', o('Flawless work. Back home, Biscuit takes one look at it. "My fours have whiskers."', { xp: 2 })),
    c('Fold it up and fix your table', o("The table in your cabin finally stops wobbling. So that's what debt is for.", { xp: 1 })) ] },
  { id: 'b_song', title: 'Half a Tune', on: 'bottle', text: ['A sheet of music. The sea ate the second half. You can still read five notes.', 'Your line is right there. Nobody is around to hear it.'], choices: [
    c('Pluck all five', o('Five notes, five rings on the water. Far away, something very low sings along.', { boost: { mul: { whale: 2.5, spirit: 2, silver: 1.6 }, sec: 300 }, xp: 1 })),
    c('Pluck them backwards', o("On the fifth note, something hits the hull from below. Everyone's a critic.", { fight: { tier: 1, mood: 'lie' } })),
    c('Make up the missing half', o("It's terrible and you love it. You're saving it for Juno, who will suffer.", { xp: 3, hours: 0.5 })) ] },
  { id: 'b_string', title: 'Broken String', on: 'bottle', once: true, lv: 4, text: ["No letter in this one. Just a piece of broken string, coiled up the way you pack something you can't throw out.", 'You put it in your palm. It shivers.'], choices: [
    c('Pull it tight, facing north', o("It shivers harder. Let go and it stops, like a grown-up who just remembered you're in the room.", { mats: { silk: 3 }, xp: 3, flags: { enc_string: 1 } })),
    c('Keep it safe', o('You hang it up by the bow. Some nights it hums once, like somebody checking in.', { mats: { silk: 2 }, xp: 2, flags: { enc_string: 1 } })) ] },
  { id: 'b_shrimp', title: 'Shrimp in a Bottle', on: 'bottle', not: ['skysea', 'hush'], text: ['A shrimp lives in this bottle. It is three times too big for the neck. It must have dropped by as a kid and stayed for dinner.', 'It looks you over through the glass like a landlord.'], choices: [
    c('Crack the bottle open on deck', o('It shoots off, comes back, circles the boat once and leaves. Ten minutes later it returns with the whole family. They want to see you.', { boost: { mul: { shell: 2.5, reef: 1.5 }, sec: 240 } })),
    c('Stuff in some seaweed and put it back', o('The shrimp spends an hour making its bed. It was doing fine. You were the one with the problem.', { xp: 3 })),
    c('Use it as bait, bottle and all', o("You almost do it. Three times. Now it rides up front with you, and you go dig up some shrimp you haven't met.", { bait: { tag: 'shrimp', n: 6 } })) ] },
  { id: 'b_quill', title: 'Pop Quiz', on: 'bottle', text: ['"Is this fish happy? How do you know? Show your work. Return by bottle. Dr. Quill."', "He has drawn the fish. It looks like a potato with a secret."], choices: [
    c('Write: "Ask the fish."', o('It comes back with half marks and a note: "I tried. It was rude."', { xp: 2 })),
    c('Write: "It just ate my bait. Very happy."', o('Next time you meet, Quill studies you for a while. "You haven\'t read many books," he says. "Good."', { xp: 4 })),
    c('Go and ask one', o('You put your ear to the deck and ask, out loud. No answer. Then something bites. You write down: "Maybe."', { boost: { mul: { '*': 1.3 }, sec: 200 }, xp: 2 })) ] },

  // ───── 漂木箱 ─────
  { id: 'c_hen', title: 'Hen Overboard', on: 'crate', once: true, not: ['hush', 'skysea'], text: ["You pry off the lid. Inside sits a hen, bone dry, looking at you like you're late."], choices: [
    c('Welcome her aboard', o('She inspects the deck, the cabin and you. Then she takes your only clean cushion.', { flags: { enc_hen: 1 }, xp: 2 })),
    c('Drop her off at the next dock', o('Nobody there has lost a hen. A little kid says she got off here yesterday, too.', { coin: 2, xp: 1 })) ] },
  { id: 'c_hen2', title: 'An Egg', on: 'sea', w: 5, once: true, need: [{ flag: 'enc_hen', days: 2 }], text: ['You sit down and something is wrong. It\'s an egg. Blue-gray, with spots. The hen looks proud and not one bit sorry.'], choices: [
    c('Make breakfast', o("They can smell it on the next island. The hen won't look at you for three days.", { buff: { name: 'Proper Breakfast', min: 20, mods: { lineHp: { add: 6 }, jinGain: { mul: 1.05 } } } })),
    c('Let her sit on it', o('She settles in. For the first time, she looks at you with a little respect.', { flags: { enc_egg: 1 }, xp: 2 })) ] },
  { id: 'c_hen3', title: 'Not a Chicken', on: 'sea', w: 5, once: true, need: [{ flag: 'enc_egg', days: 3 }], text: ["The egg hatches. It's a seagull. The hen looks at it, then at you. You both agree never to bring this up.", 'On its first flight the kid falls in the water and comes up with a fish.'], choices: [
    c('Name it Chicken', o('It answers to that. You now have a seagull called Chicken who finds fish, and one very proud mother.', { spawn: 'birds', xp: 5, flags: { enc_gull: 1 }, buff: { name: 'Follow That Chicken', min: 40, mods: { bite: { mul: 1.12 } } } })) ] },
  { id: 'c_two', title: 'Two Crates', on: 'crate', w: 8, once: true, need: [{ flag: 'enc_box', days: 1 }], text: ['Two crates in the water, side by side, exactly the same.', 'You remember the note. Then you remember it never said whose right.'], choices: [
    c('Open the left one', o('It\'s full of clams. Under them is a note in your handwriting: "See?"', { coin: 6, xp: 2 })),
    c('Open the right one', o('Empty, except for a note in your handwriting: "I KNEW it." Next to it is one pearl, because you felt bad for you.', { pearl: 1, xp: 3 })),
    c('Leave both. Write a note.', o('"If you see two crates, don\'t trust the one on the right." You look at what you just wrote. You put the pen down slowly.', { xp: 6 })) ] },
  { id: 'c_lock', title: 'Seven Locks', on: 'crate', once: true, lv: 5, text: ['A small crate with seven locks on it, all different. You shake it. Something inside rattles, very sure of itself.'], choices: [
    c('Pry it open', o('Got it! Inside is a smaller crate with six locks.', { next: 'c_lock2' })),
    c('Throw it back', o('Somebody really wants this shut. Fair enough. As it floats off, you could swear you hear giggling.', { xp: 2 })) ] },
  { id: 'c_lock2', title: 'Six Locks', on: 'crate', inner: true, text: ['Six locks later: an even smaller crate. Five locks. Your crowbar is bent, and so is your afternoon.'], choices: [
    c('Keep going', o('The last one is the size of a matchbox. It holds a key as thin as a needle. It fits none of the locks. You tried them all.', { hours: 2, flags: { enc_key: 1 }, mats: { iron: 7 }, xp: 3 })),
    c('Quit and sell the locks', o("They're good locks. As for what was in there, every welder in port has a theory.", { mats: { iron: 5 }, coin: 1 })) ] },
  { id: 'c_umbrella', title: 'Forty Umbrellas', on: 'crate', not: ['hush', 'skysea'], text: ['Forty umbrellas, all with the same fish on them, all printed wrong. The label says "FACTORY REJECTS. NO RETURNS. PLEASE."'], choices: [
    c('Give them away at the next dock', o("It isn't raining, but the whole dock opens up anyway. One old man fishes under his. He says it feels official.", { xp: 4 })),
    c('Turn a few into a sail', o('A wonky fish is flying over your boat now. Weirdly, the boat goes faster.', { buff: { name: 'Wonky Fish Sail', min: 20, mods: { tow: { mul: 1.08 } } } })),
    c('Sell them as a limited edition', o('"Only forty ever made," you say. They believe you, because it\'s true.', { coin: 3.5 })) ] },
  { id: 'c_books', title: 'Soggy Books', on: 'crate', text: ['A crate of books, soft as pudding. The one on top is called "Swimming for Beginners."'], choices: [
    c('Dry them on deck, page by page', o("By sunset you've read half of one about fish, and all of one about drying books.", { hours: 3, xp: 6 })),
    c('Use them as wrapping paper', o("Biscuit unwraps his delivery very slowly. He's reading. He asks if you have part two.", { coin: 2 })) ] },
  { id: 'c_octo', title: 'Occupied', on: 'crate', not: ['skysea'], text: ['You lift the lid. An octopus pulls it shut.', 'You lift it again. Same thing. The third time, one arm comes out and hands you an empty shell. Will this do?'], choices: [
    c('Offer a cookie jar in trade', o('It climbs in, turns around twice and pushes the crate over to you. It even throws in the thing it was sitting on.', { pearl: 1, xp: 2 }, 1), o("It doesn't love the view. It takes the jar anyway, as a second home. You don't get the crate.", { xp: 3 }, 1)),
    c('Haul the whole thing up', o('Its cousin turns up to talk about this. The cousin is a different size.', { fight: { tier: 1, clan: 'ink' } })),
    c('Say sorry and close the lid', o('A little way off, the lid opens a crack. One arm waves goodbye.', { boost: { mul: { ink: 3 }, sec: 240 }, xp: 1 })) ] },
  { id: 'c_tools', title: "Tunde's Tools", on: 'crate', once: true, regions: ['sunny', 'stacks', 'ember'], text: ['A crate of boat tools. Every handle says "TUNDE\'S. PLEASE DON\'T."', 'There\'s a boat plan at the bottom. The name has been crossed out six times. The survivor is "Mostly Dry III."'], choices: [
    c('Take it back to him', o('Tunde hugs the crate for a long time. "It\'s the wind," he says, very quietly, and wipes his eyes. There is no wind.', { xp: 5, mats: { wood: 6 }, flags: { enc_tools: 1 } })),
    c('Borrow it for a few days', o("Great tools. Terrible guilt. You bring them back the same night. The door is open and there's soup on the stove.", { xp: 3, mats: { wood: 3 }, buff: { name: 'Hot Soup', min: 15, mods: { lineHp: { add: 5 } } } })) ] },
  { id: 'c_mirror', title: 'Early Mirror', on: 'crate', once: true, lv: 12, text: ['An old mirror, nicely polished. You blink. Your reflection already did.'], choices: [
    c('Say hi', o('It says hi first. Then it says something else. You read its lips: "Next one goes left."', { buff: { name: 'One Step Early', min: 15, mods: { window: { mul: 1.1 } } }, xp: 2 })),
    c('Turn it face down and take a nap', o("You wake up and it's face up. Also, somebody has folded your jacket. Nicely.", { hours: 4, xp: 3 })),
    c('Give it back to the sea', o('On the way down, your reflection looks relieved. Or maybe you do.', { xp: 4 })) ] },
  { id: 'c_drum', title: 'Knock Knock', on: 'crate', text: ['Thump. Thump-thump. Something inside this crate has rhythm.'], choices: [
    c('Knock back', o('Silence. Then a harder one. The two of you keep at it until the sun is down by the rail.', { hours: 1, xp: 4, boost: { mul: { bottom: 2, jelly: 1.5 }, sec: 240 } })),
    c('Open it', o('Out comes somebody round and furious. You walked in on the solo.', { fight: { tier: 0, mood: 'lie' } })) ] },
  { id: 'c_boot', title: 'Right Boot', on: 'crate', once: true, text: ['One boot. Right foot, hardly worn, beautiful stitching. No left boot.', 'The label says "OTHER ONE TRAVELING SEPARATELY."'], choices: [
    c('Keep it', o("You stand it by the bow. From now on the boat feels like it's one person short.", { flags: { enc_boot: 1 }, xp: 1 })),
    c('Plant a flower in it', o('There was dirt in it already. A few days later something sprouts. It leans north.', { flags: { enc_boot: 1 }, xp: 2 })) ] },
  { id: 'c_ice', title: 'Frozen Pizza', on: 'crate', regions: ['ember', 'aurora'], text: ['The crate is smoking cold. Inside is a block of ice. Inside the ice is a whole pizza, looking calm.'], choices: [
    c('Thaw it and eat it', o('Frozen on the outside, warm in the middle. Like Rook, but with cheese.', { buff: { name: 'Mystery Pizza', min: 20, mods: { lineHp: { add: 6 }, resCold: { add: 0.08 } } } })),
    c('Sell it, ice and all', o('Forge Town pays double for the ice. The pizza goes free.', { coin: 4 })) ] },

  // ───── 海龟 ─────
  { id: 't_net', title: 'Tangled Turtle', on: 'turtle', once: true, text: ["A sea turtle waits by your boat with old net around one flipper. It doesn't look scared. It looks like it booked an appointment."], choices: [
    c('Get in and cut it loose', o('It takes half an hour. The turtle has a stretch, then stays a moment longer, learning your face.', { hours: 0.5, xp: 4, flags: { enc_turtle: 1 } })),
    c('Haul up turtle, net and all', o('The net comes off. The boat almost goes under. On its way out the turtle bumps the side with its head, very gently.', { mats: { silk: 2 }, xp: 3, flags: { enc_turtle: 1 } })) ] },
  { id: 't_net2', title: 'Special Delivery', on: 'turtle', w: 8, once: true, need: [{ flag: 'enc_turtle', days: 3 }], text: ['Same turtle, with a pale ring on one flipper. It has an oyster on its back and it\'s swimming extra slowly so nothing falls off.'], choices: [
    c('Take it with both hands', o('The oyster opens by itself. Three pearls, squeezed in tight. The turtle closes its eyes. Big job, done.', { pearl: 3, xp: 4 })),
    c('Pat its head and let it keep the oyster', o('It thinks about this for a long time. Next morning the oyster is on your deck, with seaweed tied on like a bow.', { pearl: 3, xp: 6, reveal: true })) ] },
  { id: 't_isle', title: 'Garden on Top', on: 'turtle', once: true, regions: ['sunny', 'stacks'], text: ['This turtle has grass on its back, and flowers in the grass, and a butterfly on the flowers. It waits for the butterfly to leave before it dives.', 'Pip says this is how islands grow up. You laughed at her.'], choices: [
    c('Measure it', o('Two and a half arms. You write it down in the Fish-dex and add: check again next year.', { xp: 5, flags: { enc_isle: 1 } })),
    c('Sprinkle some seeds on it', o('Radish seeds, from the bottom of your boat. In a few hundred years somebody could have a very nice salad up here.', { xp: 5, flags: { enc_isle: 1 } })) ] },
  { id: 't_race', title: 'Same Way', on: 'turtle', gap: 8, text: ['A sea turtle is going your way, at your speed, right next to your bow.'], choices: [
    c('Slow down and keep it company', o('Nobody says anything. At the fork it goes down and you go on. Good talk.', { hours: 1, xp: 4, boost: { mul: { '*': 1.25 }, sec: 240 } })),
    c('Leave it in the dust', o("You're way ahead. Ten minutes later there's a turtle up front, in no hurry at all.", { xp: 2 })) ] },
  { id: 't_sign', title: 'Guest Book', on: 'turtle', once: true, lv: 9, text: ['The shell is covered in names. "ANA WAS HERE." "LEO + SAM." The oldest ones have worn smooth.', "There's one empty spot left. It's about your size."], choices: [
    c('Scratch your name in', o('One scratch, and it turns around to look at you. You put the nail away and polish its shell instead.', { xp: 3 })),
    c('Say sorry for everybody', o('You mean it. The turtle blinks. It probably let it go two hundred years ago. There are some very old fish swimming behind it.', { xp: 5, boost: { mul: { ancient: 3, bottom: 1.8 }, sec: 300 } })) ] },
  { id: 't_hat', title: 'Nice Hat', on: 'turtle', w: 8, once: true, need: [{ flag: 'enc_hat', days: 1 }], text: ["A sea turtle comes the other way, wearing your hat. It even did up the strap."], choices: [
    c('Ask for it back', o('It lowers its head so you can reach. There are three little crabs in the hat. Call it interest.', { bait: { tag: 'shrimp', n: 5 }, xp: 2 })),
    c('Admit it looks better on the turtle', o('You ride home bareheaded and burn your nose. Great day.', { xp: 5 })) ] },

  // ───── 鲸 ─────
  { id: 'w_song', title: 'Whale Song', on: 'whale', gap: 7, text: ["Something comes up through the hull. It's too low to hear. It's more like a hand on your chest.", 'Your line starts to hum along.'], choices: [
    c('Listen to the whole thing', o("One song takes almost an hour. You don't get a word of it. For days afterwards there's more room in your head.", { hours: 1, buff: { name: 'Still Ringing', min: 20, mods: { jinGain: { mul: 1.08 } } }, xp: 2 })),
    c('Pluck a note back', o('It stops. It sings the whole line again in a new key, as if to ask: like this?', { boost: { mul: { whale: 3, silver: 1.6 }, sec: 300 }, xp: 3 })) ] },
  { id: 'w_calf', title: 'Wrong Mom', on: 'whale', once: true, text: ['A baby whale is rubbing up against your boat. The boards squeak. It thinks your hull is somebody\'s belly.'], choices: [
    c('Go slow and keep it company', o('At dusk there\'s a long call, far away. The calf shoots off without a word. Kids.', { hours: 2, xp: 5, flags: { enc_calf: 1 } })),
    c('Bang on the hull and call its mom', o("You have no idea what you're saying, but it works. The sea lifts up, the mother looks you over, and one tail waves. Softly, for a tail.", { spawn: 'whale', xp: 4, flags: { enc_calf: 1 } })) ] },
  { id: 'w_boot', title: 'Left Boot', on: 'whale', w: 8, once: true, need: [{ flag: 'enc_boot' }], text: ['A whale comes up for air and sneezes all over you. A boot comes down with the spray.', 'Left foot. Hardly worn.'], choices: [
    c('Put on the pair', o('Perfect fit. You walk up and down the deck and wonder where they were headed.', { buff: { name: 'Well-Traveled Boots', min: 60, mods: { control: { mul: 1.08 }, tow: { mul: 1.08 } } }, xp: 4 })),
    c('Set them on the water, side by side', o('Off they float. Left, right, left, right. It looks like somebody invisible is going for a walk.', { xp: 7 })) ] },

  // ───── the Afterparty ─────
  { id: 'm_shadow', title: 'Shadow Buyer', on: 'mirage', text: ['A folding table in the fog. Mirage leans in as if the walls had ears. There are no walls.', '"Selling your shadow? You won\'t miss it. It\'s off at night anyway."'], choices: [
    c('Sell it', o("Mirage folds it twice and puts it in a drawer. Your feet feel lighter. The fish can't see you coming.", { coin: 5, buff: { name: 'No Shadow', min: 15, mods: { bite: { mul: 1.2 }, strength: { mul: 0.96 } } } })),
    c('"What do you want it for?"', o('"There\'s a sea up north so flat it shows two of everything. Some of the fish up there are missing one." The fog closes.', { xp: 4 })),
    n('Buy one instead', { coin: 4 }, o('You get a long, skinny one. "Used to belong to a drummer," Mirage whispers. Your foot is already tapping.', { coin: -4, buff: { name: "Drummer's Shadow", min: 25, mods: { strike: { mul: 1.12 } } } })) ] },
  { id: 'm_weather', title: 'Fresh Weather', on: 'mirage', gap: 4, text: ['A shelf of jars: SUN. WIND. RAIN. AURORA (SOLD OUT).', '"All picked this morning." Mirage pats one, and it thunders a little. "If it\'s stale, you don\'t pay."'], choices: [
    n('One jar of sun', { coin: 2 }, o('Off comes the lid. The fog leaves in a hurry, like it owes the sun money.', { coin: -2, weather: { id: 'clear', sec: 20 } })),
    n('One jar of rain', { coin: 2 }, o('The first drop lands on the price list. Mirage sighs and opens an umbrella. It was already in their hand.', { coin: -2, weather: { id: 'rain', sec: 20 }, boost: { mul: { '*': 1.25 }, sec: 300 } })),
    c('Just sniff a few', o('One of them is a summer afternoon when you were eight: wet grass, and Nana yelling about the laundry.', { xp: 4 })) ] },
  { id: 'm_cake', title: 'Hot Donuts', on: 'mirage', gap: 4, text: ['The smell is real. The pan is real. The sizzle is real. The cook is so faint you can see boats through him.', '"Eat up! Once the fog lifts they\'re free, but there won\'t be any."'], choices: [
    n('Eat one right here', { coin: 0.5 }, o("Hot, sweet, sugar all over your face. You couldn't swear that it happened, but you are definitely full.", { coin: -0.5, buff: { name: 'Ghost Donut', min: 20, mods: { lineHp: { add: 5 }, resCold: { add: 0.05 } } } })),
    n('Two to go', { coin: 1 }, o('The fog lifts. The bag holds two warm lumps of sand. You give them to Biscuit. "Good crunch," he says.', { coin: -1, xp: 5 })) ] },
  { id: 'm_you', title: 'Lost and Found', on: 'mirage', once: true, lv: 8, text: ['Everything on this table is yours. Half a kite string. A baby tooth. A little wooden boat with a crooked J carved underneath.', '"What you lose goes to the sea," says the seller. "I just run this shelf."'], choices: [
    n('Buy the boat back', { coin: 3 }, o('Nana carved it. The left side came out thicker than the right. You put it in the water, and it still pulls left.', { coin: -3, xp: 6, mats: { wood: 4 }, flags: { enc_toy: 1 } })),
    c('"That one\'s mine."', o('"What day did you lose it?" You tell them. You had no idea you knew. They slide it over and wave your money away.', { xp: 5, mats: { wood: 4 }, flags: { enc_toy: 1 } })),
    c('Leave it here', o("It has a shelf, a price tag and somebody who dusts it. That's more than you'd do.", { xp: 7 })) ] },
  { id: 'm_luck', title: 'Pawn Shop', on: 'mirage', once: true, lv: 14, text: ['A high counter with a tiny window. A ticket slides out: "RECEIVED: ONE GOOD LUCK, LIGHTLY USED."', '"How much do you want for it?" says the window.'], choices: [
    c('Sell it', o('Your wallet gets heavy. You trip on the way out. Three different seagulls find you before lunch.', { coin: 14, buff: { name: 'Sold My Luck', min: 30, mods: { luck: { mul: 0.85 }, big: { mul: 0.9 } } } })),
    c('Not for sale', o('The window goes quiet. "First one ever," it says, and pushes out a single clam. "Here. Your change."', { coin: 1, buff: { name: 'Lucky Change', min: 30, mods: { luck: { mul: 1.12 }, gold: { mul: 1.1 } } } })) ] },
  { id: 'm_fortune', title: 'Ask Larry', on: 'mirage', gap: 5, text: ['A woman, a fishbowl and a sign: "ASK LARRY. LEFT IS YES, RIGHT IS NO." Larry is a small red fish.'], choices: [
    c('"Is my next one big?"', o('Larry goes left. "Big," says the woman. Larry keeps going left. "And in a mood."', { boost: { mul: { hunter: 2, ancient: 2, bill: 2 }, sec: 300 } })),
    c('"Are you two real?"', o('Larry stops dead in the middle and looks at you. "He can\'t do that one," says the woman. "Can you?"', { xp: 5 })) ] },

  // ───── 无人船：空船，热闹还在，人不在 ─────
  { id: 'g_table', title: "Dinner's Ready", on: 'ghostship', once: true, text: ['Nobody on deck. Below, the table is set for three. The soup is still steaming.', 'A fourth chair is pulled halfway out.'], choices: [
    c('Sit down and eat', o('One bowl, then another. Nobody comes. But when your spoon hits the bottom, somebody behind you laughs, very softly.', { buff: { name: 'Saved You a Plate', min: 30, mods: { lineHp: { add: 8 }, posture: { mul: 1.05 } } }, xp: 3, flags: { enc_ghost: 1 } })),
    c('Put your own lunch on the table', o('You get as far as the door and look back. Clean plates, stacked by size, and a tip under the cup.', { coin: 4, xp: 4, flags: { enc_ghost: 1 } })),
    c('Push the chair in and say good night', o('Behind you, it slides halfway out again. No pressure. Offer stands.', { xp: 3 })) ] },
  { id: 'g_log', title: "Ship's Log", on: 'ghostship', once: true, text: ["The log is open on the desk and the ink is wet. The last entry has today's date:", '"Fog. Met a small boat. One person aboard, reading this line."'], choices: [
    c('Flip back to the start', o('Three hundred pages of "No wind today." Then page one: "Set sail. Sunny. Everybody very happy."', { xp: 5, hours: 1 })),
    c('Add a line', o('You write: "Nice visit. Left them some wind." You shut the book. Up on deck, a sail snaps full.', { xp: 4, weather: { id: 'clear', sec: 60 } })) ] },
  { id: 'g_key', title: "Captain's Cabin", on: 'ghostship', w: 8, once: true, need: [{ flag: 'enc_key' }], text: ["The keyhole in the captain's door is thinner than a needle.", 'In your pocket, the key that fits nothing is getting warm.'], choices: [
    c('Open it', o('A chest and a note: "Hid the key behind seven locks so I wouldn\'t be tempted." It\'s the crew\'s wages. Every last clam.', { coin: 9, pearl: 2, xp: 5 })),
    c('Slide the key under the door', o('Footsteps. They stop right behind the door. "Thank you," somebody says. "I looked everywhere. What year is it?"', { pearl: 2, xp: 8 })) ] },
  { id: 'g_watch', title: 'Cover My Shift', on: 'ghostship', w: 5, once: true, need: [{ flag: 'enc_ghost', days: 2 }], text: ['A sign hangs on the wheel: "TIRED. COULD YOU TAKE OVER FOR A BIT? JUST GO NORTH."'], choices: [
    c('Take the wheel', o("Three hours. The stars climb the rigging one step at a time. When your shift is up there's pay in your hand, still warm.", { hours: 3, coin: 7, xp: 6 })),
    c('Flip the sign over', o('The back says: "NO? THANKS ANYWAY." You flip it back and stay for a while.', { hours: 1, xp: 4 })) ] },
  { id: 'g_dance', title: 'Nobody on the Dance Floor', on: 'ghostship', regions: ['rustwater', 'voltage', 'hush'], text: ["An accordion is playing all by itself, and it's a party song. You can hear feet all over the deck. You can't see any."], choices: [
    c('Play along on your line', o('The song ends and somebody claps. Then a few more. Then a lot more.', { xp: 5, boost: { mul: { spirit: 3, abyss: 2 }, sec: 300 } })),
    c('Stand at the side and keep time', o('Somebody small puts a piece of candy in your hand. The wrapper is a hundred years old. Strawberry. Still good.', { xp: 5 })) ] },

  // ───── 坠星 ─────
  { id: 's_iron', title: 'Hot Star', on: 'meteor', gap: 4, text: ['A light on the bottom, bubbling like soup. You lower your net. You get back a stick.'], choices: [
    c('Let it cool', o('Two hours: white, red, black. Now it looks like any old lump of iron. Tap it, though, and it rings and rings.', { hours: 2, mats: { iron: 6, 'core:@': 2 }, xp: 2 })),
    c('Grab it while it\'s hot', o('It costs you both eyebrows. Worth it. This iron still remembers how to fly.', { mats: { iron: 4, 'core:@': 1 }, buff: { name: 'Star Sparks', min: 15, mods: { power: { mul: 1.06 }, resHeat: { add: 0.1 } } } })),
    c('Make a wish on it', o('It flickers, as if to say: I just fell out of the sky, and now you want a favor?', { xp: 3, buff: { name: 'Wish Pending', min: 30, mods: { luck: { mul: 1.1 } } } })) ] },
  { id: 's_egg', title: 'Someone Is in There', on: 'meteor', once: true, lv: 16, text: ["It's not a rock. It's an egg. Through the shell you can see a tiny fish covered in stars, headbutting the wall."], choices: [
    c('Tap a crack in it', o('Out it swims. Three laps around your finger, three glowing rings, and then straight up into the sky. It does not look back.', { xp: 8, boost: { mul: { spirit: 4 }, sec: 360 } })),
    c('Wait. It wants to do it alone.', o('It takes until dawn. You are the first thing it ever sees. It stares. Then it makes a sound a lot like "Oh."', { hours: 4, xp: 9, pearl: 1 })) ] },
  { id: 's_seven', title: 'Counting Stars', on: 'meteor', once: true, regions: ['neon'], text: ['A girl on a tiny raft, head back, six pebbles in her hand.', '"That\'s six," she says. "Where number seven lands, there\'s a fish that looks after wishes."'], choices: [
    c('Wait with her for number seven', o('It takes ages. When it falls, she points but doesn\'t move. "I haven\'t picked my wish yet," she says. "You go first."', { hours: 2, reveal: true, xp: 5 })),
    c('Give her the star you just fished up', o('She lines it up with the pebbles. Seven. "Oh. Then I can stop waiting." She puts a dot on your chart.', { reveal: true, xp: 7 })) ] },

  // ───── 行船途中 ─────
  { id: 'e_han', title: "You're Late", on: 'sea', gap: 6, not: ['skysea'], text: ['An old boat up ahead, one person in it, packing up. Rook looks at you and moves over a little.', '"You\'re late," he says.'], choices: [
    c('"Any left?"', o('He thinks about it, points at the spot he just warmed up, and goes.', { boost: { mul: { '*': 1.35, hunter: 1.5 }, sec: 260 } })),
    c('Throw him a sandwich', o('He catches it, tears it in two and throws half back. You eat in the wind, one boat each. Nobody says thanks.', { xp: 4, buff: { name: 'Half a Sandwich', min: 15, mods: { lineHp: { add: 4 }, window: { mul: 1.03 } } } })),
    c('Challenge him. One cast.', o('"Fine." He pulls his cap down. Something moves in the water, like it was saving itself for the two of you.', { fight: { tier: 1, mood: 'ao' }, xp: 2 })) ] },
  { id: 'e_granny', title: 'Moving Target', on: 'sea', once: true, regions: ['stacks'], until: 'giant_mossback', text: ["An old lady waves you down from a rock. She's off to see her friend Odile.", '"Yesterday that island was in the east," she says and picks up her bag. "Today it\'s west. At its age."'], choices: [
    c('Give her a ride', o('You go where the chart says. No island. You go where she points. Island. She gets off and pats the ground. "Stay," she tells it.', { hours: 1, xp: 5, flags: { enc_granny: 1 } })),
    c('"At whose age? The island\'s or Odile\'s?"', o('"Same thing," she says. "Sit in one place that long and you\'d want to roll over too."', { xp: 4, flags: { enc_granny: 1 } })) ] },
  { id: 'e_ducks', title: 'Ninety-Nine Ducks', on: 'sea', once: true, not: ['hush', 'skysea'], text: ['Wooden ducks float past your bow in single file. A hundred of them, freshly painted, dead serious. They have somewhere to be.'], choices: [
    c('Count them', o("Ninety-nine. You count again. Ninety-nine. The last one is in your cabin. You don't know how long it's been there.", { xp: 4, mats: { wood: 3 } })),
    c('Follow them', o('They stop in a quiet spot and circle a crate, like kids waiting for a grown-up.', { spawn: 'crate', xp: 2 })) ] },
  { id: 'e_cat', title: 'Fellow Professional', on: 'sea', gap: 9, not: ['skysea'], text: ['A cat is sitting on a log with the tip of her tail in the water. It twitches.', '"What?" she says. "Never seen anybody fish?"'], choices: [
    c('Offer her some bait', o('"Bait is for beginners." She takes it anyway and pays in advice: "Weather\'s turning? Fish know first. Cats second. You, never."', { xp: 4, boost: { mul: { silver: 2 }, sec: 240 } })),
    c('"Do you know Biscuit?"', o('"My cousin. They used to call him Nugget." She looks around. "Say it in front of his customers. Watch the prices."', { buff: { name: "Biscuit's Baby Name", min: 25, mods: { coin: { mul: 1.1 } } } })) ] },
  { id: 'e_hat', title: 'Hat Overboard', on: 'sea', once: true, weathers: ['cloudy', 'rain', 'storm', 'clear'], text: ["The wind takes your hat. It skips away over the waves like it's been planning this for years."], choices: [
    c('Go after it', o('It stays just out of reach, then dives. A ring of bubbles comes up. It looks a lot like laughing.', { flags: { enc_hat: 1 }, xp: 2 })),
    c('Wave goodbye', o('It has spent its whole life on your head. Let it see the world.', { flags: { enc_hat: 1 }, xp: 3 })) ] },
  { id: 'e_lamp', title: 'Blinking Light', on: 'sea', once: true, regions: ['rustwater'], slots: ['night', 'dusk'], text: ["That light out there is blinking at you. Long, short, long. It's a code.", "You watch it three times and don't get a word. It looks like somebody knocking."], choices: [
    c('Blink the same thing back', o('The light stops. Then it gets a lot brighter. It does the whole thing again, slowly this time, in case you\'re new.', { xp: 5, flags: { enc_lamp: 1 } })),
    c('Turn around', o("It takes you a while to look back. It didn't follow you. It just turned itself down a little.", { xp: 4, flags: { enc_lamp: 1 }, boost: { mul: { abyss: 2.5 }, sec: 300 } })) ] },
  { id: 'e_breath', title: 'The Island Snores', on: 'sea', once: true, regions: ['sunny'], slots: ['night'], text: ["Night, engine off, ear on the deck. There's a slow sound coming from Backbeat. In. Out. Very even.", "Halvard says it's the tide. Tides don't snore."], choices: [
    c('Time it', o('One breath every nine hundred and thirty-seven heartbeats. You ask Halvard. "Slower than last month," he says. Then he remembers he knows nothing about it.', { xp: 5, flags: { enc_breath: 1 } })),
    c('Breathe along', o("You're asleep in a minute. When you wake up, the boat has drifted a little. North.", { hours: 5, xp: 4, flags: { enc_breath: 1 }, buff: { name: 'Slept Like a Rock', min: 25, mods: { jinGain: { mul: 1.06 }, lineHp: { add: 4 } } } })) ] },
  { id: 'e_rain', title: 'Cloudy With Fish', on: 'sea', gap: 7, weathers: ['storm', 'rain'], not: ['hush'], text: ['Something hits the deck. Splat. Then another. You look up and take a small fish right in the forehead.', "Somewhere a waterspout drank too much sea. It couldn't hold it."], choices: [
    c('Catch them in a bedsheet', o('Half a hold of fish, and a sheet with so many scales on it that it works as a disco ball.', { coin: 4, bait: { tag: 'fish', n: 6 } })),
    c('Put a pot on your head and watch', o('They land, float there stunned for a second, and start asking each other where this is.', { xp: 3, boost: { mul: { silver: 2.2, hunter: 1.6 }, sec: 300 } })) ] },
  { id: 'e_shout', title: 'Frozen Shout', on: 'sea', once: true, regions: ['aurora'], text: ["There's a shout stuck in this ice. Some winters up here come so fast that words freeze on the way out.", "You chip off a piece. It's heavier than it looks."], choices: [
    c('Thaw it by the stove', o('Around midnight a young voice fills the cabin: "Is anyone there?" You yell "YES!" before you can think. Then it\'s just water.', { hours: 3, xp: 8, flags: { enc_shout: 1 } })),
    c('Thaw it under your coat', o("Your chest hears it before your ears do. It isn't a call for help. It's somebody's name.", { xp: 8, flags: { enc_shout: 1 }, buff: { name: 'Somebody Called', min: 25, mods: { resCold: { add: 0.1 }, lineHp: { add: 5 } } } })) ] },
  { id: 'e_bath', title: 'Hot Tub, Population Four', on: 'sea', gap: 9, regions: ['ember'], text: ['A patch of sea is steaming. Three welders and a capybara are sitting in it, each with a towel on their head.', '"Get in!" one of them yells. "It\'s perfect! Just not over there! Over there you\'re soup!"'], choices: [
    c('Get in', o('Your bones let go one at a time. The capybara moves over to make room. Very polite.', { hours: 1, buff: { name: 'Loosened Up', min: 30, mods: { resHeat: { add: 0.12 }, reel: { mul: 1.04 } } } })),
    c('Make noodles over there', o('One pot, five bowls, counting the capybara. The welders insist on paying. They pay in iron.', { mats: { iron: 5 }, xp: 2 })) ] },
  { id: 'e_bird', title: 'Struck Seven Times', on: 'sea', once: true, regions: ['voltage'], text: ['A bird lands on your mast, every feather standing up, smoking a little. It has the hiccups. Every hiccup makes a spark.'], choices: [
    c('Let it rest', o('It stays the night. A few times, lightning comes straight for you, changes its mind and takes the bird. The bird burps.', { buff: { name: 'Lightning Bird', min: 45, mods: { resShock: { add: 0.18 } } }, xp: 3 })),
    c('Give it some water', o('Tsss. It sighs, shakes off a few feathers and gives you a nod. The feathers still tingle.', { mats: { silk: 3, 'core:@': 1 }, xp: 3 })) ] },
  { id: 'e_mirror', title: 'Slow Reflection', on: 'sea', once: true, regions: ['hush'], text: ['The water is flat and black, like a screen. You stop. The boat in the reflection glides on a little, then stops too.', 'The person in it turns around, looking for you.'], choices: [
    c('Wave', o("They wave back. This time it's at the same moment.", { xp: 8, flags: { enc_reflect: 1 } })),
    c('Wait for them to come back', o('They back up until they\'re right under your feet, sit down and copy your pose. Neither of you will ever mention this.', { xp: 8, flags: { enc_reflect: 1 }, buff: { name: 'Fishing for Two', min: 30, mods: { control: { mul: 1.08 }, reel: { mul: 1.05 } } } })) ] },
  { id: 'e_cloud', title: 'Stranded Cloud', on: 'sea', once: true, regions: ['skysea'], text: ["A small cloud has run aground on your bow. It's flat and out of breath. The big ones went on without it."], choices: [
    c('Give it a push', o('Up, down. Up, down. On the fourth try it kicks off from your hand and goes. You get a very small rain shower as a thank-you.', { xp: 7, boost: { mul: { '*': 1.4 }, sec: 300 } })),
    c('Save some in a jar', o('Open the lid and you get one gray afternoon. Perfect for a nap.', { hours: 2, xp: 5, buff: { name: 'Jar of Gray Sky', min: 30, mods: { cdr: { mul: 1.05 } } } })) ] },
  { id: 'e_wager', title: 'Guess the Bucket', on: 'sea', gap: 8, not: ['hush', 'skysea'], text: ['A man in the next boat holds up a covered bucket. There\'s a lot of splashing in there.', '"How many fish? Get it right and they\'re yours. Get it wrong and you buy lunch."'], choices: [
    n('"Three."', { coin: 1 }, o('Three. He hands you the whole bucket and leaves fast, before you can guess anything else.', { coin: 4 }, 2), o("Two, and a crab. You argue for an hour about whether a crab is a fish. It's a very good lunch.", { coin: -1, xp: 4 }, 3)),
    c('"None. That\'s your hand in there."', o('He pulls out his hand and turns red. "You\'re too good for this spot," he says. "Try over there."', { xp: 3, boost: { mul: { '*': 1.3 }, sec: 260 } })) ] },
  { id: 'e_ring', title: 'A Door', on: 'sea', once: true, lv: 20, not: ['skysea'], text: ["A door is standing on the water. No wall, no house. Somebody polishes the handle. There's light coming out from under it."], choices: [
    c('Knock', o('"Who is it?" You say you\'re just passing by. "Passing by goes around the side." Fair.', { xp: 5 })),
    c('Go around the side', o('Behind it is another door, with a note: "Keep going. Don\'t look back to check if it\'s the same one."', { xp: 5, reveal: true })),
    c('Close it properly', o('The light goes out. Inside, somebody whispers: "FINALLY. A person who shuts doors."', { pearl: 1, xp: 3 })) ] },
];
export const ENCOUNTER_MAP: Map<string, Encounter> = new Map(ENCOUNTERS.map((e) => [e.id, e]));

/** 没有合适的奇遇时，瓶子与箱子里的寻常东西。文字随口一句，东西看缘分 */
export const TRINKETS: Record<'bottle' | 'crate', EncOut[]> = {
  bottle: [
    o('A note: "No fish today either." On the back: "You?"', { xp: 1 }), o('A cure for seasickness in four steps. Step four is "go home."', { xp: 1 }), o('Empty, except for one clam glued to the bottom. Somebody paid for the trip.', { coin: 1 }), o('"If you found this, it floats. Experiment complete."', { xp: 1 }), o('A friendship bracelet. One end has a very good knot. The other end is snapped.', { mats: { silk: 1 } }),
    o('Half a bottle of lemonade marked "FOR THE SEA." You take a sip and pour one back, to be fair.', { xp: 1.5 }), o('A few shrimp and a note: "I was going to eat these. You look hungrier."', { bait: { tag: 'shrimp', n: 3 } }), o('Three sunflower seeds. Two of them are empty.', { bait: { tag: 'plant', n: 3 } }), o('"To: whoever. About: nothing. I just felt like writing."', { xp: 1.5 }), o('An IOU for one good reason.', { xp: 1 }),
    o('A seashell wrapped in a blank page. You wrap it up again and send it on.', { xp: 2 }), o('A smaller bottle. In it, an even smaller bottle. In that, an ant. He looks like he has come a long way.', { xp: 1.5 }), o('"Go north." Two words. The paper is old and the ink is almost gone.', { xp: 1.5 }), o("A drawing of your boat. It isn't very good, but the person in it is smiling.", { xp: 2 }),
  ],
  crate: [
    o('Timber. The sea has been soaking it for months and only made it tougher.', { mats: { wood: 3 } }), o('Nails. Half of them are rust. The other half are doing their best.', { mats: { iron: 3 } }), o("Half a crate of braid in eleven colors, all in one knot. At least you don't have to choose.", { mats: { silk: 2 } }), o('Pots. No lids. Somewhere out there is a crate of lids.', { coin: 1.5 }), o('Lids. Just lids. You think about the pots you sold.', { coin: 1.5 }),
    o('Bricks, beautifully packed. You keep the packing.', { mats: { wood: 1, iron: 1 } }), o('Bait, a whole crate of it. The owner was more of an optimist than you.', { bait: { tag: '*', n: 5 } }), o('Air. It was packed with great care, and it is still warm.', { xp: 1 }), o('Left-hand gloves, all of them. Somewhere, a right-handed person is having a day.', { coin: 1, mats: { silk: 1 } }), o('Forty alarm clocks, all set for the same minute. You find out which minute.', { coin: 2 }),
    o("Coffee beans, three months in seawater. You make one cup. You'll be awake until Thursday.", { buff: { name: 'Seawater Coffee', min: 10, mods: { cdr: { mul: 1.04 } } } }), o('Empty. Somebody scratched tally marks into the bottom. Eighty-six of them.', { mats: { wood: 2 } }), o('Birthday candles, each one lit once and blown out. Somebody was practicing.', { coin: 1.5, xp: 1 }), o('A family of crabs. They put their claws up. You put your hands up.', { bait: { tag: 'shrimp', n: 4 } }), o('Compasses, all pointing different ways. You keep the one that agrees with you.', { coin: 2 }),
  ],
};
