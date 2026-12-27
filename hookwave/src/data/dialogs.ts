// 节点对白与题字：主循环在特定时刻按 id 取用。触发时机见 docs/STORY.md §7。
// 名字带 phase / lose / opening / tech 的是「字幕」：搏鱼当中浮在画面下缘，不停战、不等点击；其余走对话框。
// 有些 id 故意不存在，say() 取不到就返回空，等于沉默。barnacle 说的话界面画成电台声波，不写名字。
import type { RegionId } from '../core/types';
import { REGION_LIST } from './regions';
import type { Line } from './quests/types';
import { L, ask, jump, when } from './quests/text';

export const DIALOGS: Record<string, Line[]> = {
  // ═════════ 开场（四分钟，十来个短句）。radio 在第一竿之前播，三句话把赛事说完 ═════════
  opening_radio: L(
    'barnacle|Wavelength 111.1, and the Tour is on! Nine stops. One rod. Let every fish go.',
    "barnacle|Stop one, Sunny Cay. And somebody has shown up in their grandma's boat.",
    'barnacle|Go on, kid. Cast.'),
  opening_bite: L('barnacle|There! Now!'),
  opening_sardine: L('barnacle|One sardine. Somebody call the newspapers.'),
  opening_hold: L("barnacle|Don't bring that one in. Leave it out there. Trust me."),
  opening_shadow: L('barnacle|Oh, hello. Somebody likes your sardine.'),
  opening_give: L('barnacle|It runs, so let it run.'),
  opening_bow: L('barnacle|It jumps, so drop the rod tip.'),
  opening_rise: L('barnacle|Kid. Look behind it. LOOK BEHIND IT.'),
  opening_glow: L("|Nana's string lights up. It has never done that before."),
  opening_snap: L('|Snap.'),
  opening_home: L(
    'barnacle|If you just tuned in: that fish was bigger than my whole building.',
    '|It is dark when you row home. The light on Backbeat comes on at the same time as always.',
    '|There is one small sardine left in your bucket.'),

  // ═════════ 初入一片海 ═════════
  region_enter_sunny: L(
    '|The water is so clear that your boat has a shadow, way down on the sand.',
    '|Behind you, Backbeat is cooking dinner. The lighthouse shadow almost touches your boat.'),
  region_enter_stacks: L(
    "barnacle|Stop two, The Stacks. Big rocks. If you see one move, no you didn't.",
    '|One of them was on your left a minute ago. You are almost sure.',
    'rook|Follow the water. Not the rocks.',
    '|He is already ahead of you.'),
  region_enter_ember: L(
    'barnacle|Stop three, Ember Coast. Hot sand. Hot sea. My chair is hot. Why is my chair hot?',
    '|It smells of iron and salt. Far away there is a mountain, sitting very still.',
    '|Too still.'),
  region_enter_rustwater: L(
    'barnacle|Stop four, Rustwater. Where big ships come to retire and let kids paint on them.',
    '|Gold seaweed, all the way out. Under the seaweed, more ships.',
    '|One light in the fog. It looks warm. The string twitches, like a tug on your sleeve.'),
  region_enter_voltage: L(
    /* tl: 雷声把广播打断了，省略号处是没听见的字 */ "barnacle|Stop five, Vol… Bay. It's been raining here for tw… years. If you can hear me, g…",
    "|You say something. You don't hear what it was.",
    '|Between two waves something long and curved comes up, and goes down again.',
    '|A bridge, maybe.'),
  region_enter_neon: L(
    'barnacle|Stop six, Neon Gulf. My people. Nobody here has ever told me to keep it down.',
    '|The sun goes down and stays down. Wherever your boat goes, the water lights up.',
    '|There is no moon.'),
  region_enter_aurora: L(
    'barnacle|Stop seven, Aurora Shelf. Blue ice, green sky. I am wearing two hats.',
    '|Your breath freezes, drops, and goes "ting" on the deck.',
    "|You have never been here. So how did you know the wind was about to turn?"),
  region_enter_hush: L(
    /* tl: 笑话说到一半断了，下半句在 region_enter_skysea 的第一句 */ "barnacle|Stop eight, the Hush. Lonely up here. Okay, joke. A whale walks into a juice bar, and",
    '|The radio goes dead.',
    '|No wind. No waves. No islands.',
    '|Even the string is quiet, like somebody standing outside their own front door.'),
  region_enter_skysea: L(
    /* tl: 接上 region_enter_hush 里没说完的笑话。鲸点了一杯小杯的 */ 'barnacle|…so the whale says, "Just a small one, please." Hello? Are we back on?',
    "barnacle|Stop nine. We've always left it blank on the poster. So THIS is where it is.",
    '|The clouds are soft. Your boat sinks in a little, like a head into a pillow.',
    '|A fish flies past the mast and yawns.'),

  // ═════════ 海主 ═════════
  lord_intro_gulliver: L(
    '|The shadow under the water is longer than three boats.',
    'rook|It shakes its head. Then it stops for a second. That second is yours.',
    "you|Why don't you catch it?",
    'rook|I did.',
    '|He moves his boat over to make room for you.'),
  lord_phase_gulliver_2: L("|There is a boat stuck in its mouth. It can't close it all the way."),
  lord_phase_gulliver_3: L('|The old boat creaks. The fish jumps. It scared itself.'),
  lord_lose_gulliver: L('|It burps. A straw hat pops out.', "|It isn't your hat."),
  lord_after_gulliver: L(
    '|It opens its mouth. Out comes a boat.',
    '|And a boat. And a boat. On one of them, the radio is still playing.',
    '|Last of all, one shoe.',
    '|It tries closing its mouth. It closes! It does it again, just to feel it.',
    "|It hasn't been able to do that for twelve years. It waves its tail all the way down."),

  lord_intro_fogmachine: L(
    "|Pink fog everywhere. You can see your hand. You can't see the end of your rod.",
    '|Something enormous rolls over in there. Now the fog is orange as well.',
    'you|…Who are you hiding?'),
  lord_phase_fogmachine_2: L('|There are three of it in the fog. Only one is heavy on the line.'),
  lord_phase_fogmachine_3: L('|It backs up until it bumps into one of the rocks. It will not go any further.'),
  lord_lose_fogmachine: L('|The fog closes like a curtain. No encore.'),
  lord_after_fogmachine: L(
    '|It stops. The fog comes up off the water, one color at a time.',
    '|It moves aside. Then it looks back at that rock, twice, to make sure.',
    "you|I won't chain it up. I won't chain you up either.",
    '|It thinks about that. Then it puts away the last of the fog.'),

  lord_intro_overdrive: L(
    '|There is a fire under the water. Bright, dim, bright, like a stove with a bad switch.',
    '|The sea is too hot to touch.',
    '|It sees you, and tucks the fire under its belly.'),
  lord_phase_overdrive_2: L('|It is out of breath. Sparks come out with the bubbles.'),
  lord_phase_overdrive_3: L('|The fire is getting low. It swims around it in circles, fanning.'),
  lord_lose_overdrive: L('|It took the fire with it.', '|It also took one of your eyebrows.'),
  lord_after_overdrive: L(
    '|It gives up. It puts the fire down in front of you, and right away it starts to shiver.',
    '|The mountain went cold, and so did the sea. It was just freezing.',
    "you|The mountain's nearly better. Hang on a bit longer.",
    '|You leave it a small piece. It hugs that piece all the way down.'),

  lord_intro_heavymetal: L(
    '|A whole shipyard stands up off the bottom of the sea.',
    '|Masts, hulls, half a funnel. It is wearing all of them.',
    '|Somewhere deep inside, a bell rings.',
    "clank|That's the Safe and Sound! I'd know that bell anywhere! It coughs!"),
  lord_phase_heavymetal_2: L('|The wrecks next to it are moving too. Only one of them has a heartbeat.'),
  lord_phase_heavymetal_3: L('|There is a crack in its shell. It covers it with one claw and looks the other way.'),
  lord_lose_heavymetal: L('|It picks up its plates, one by one, and puts them all back on.'),
  lord_after_heavymetal: L(
    '|It is dark inside the shell. The bell hangs right at the back. It has been polished.',
    'you|This belongs to a friend of mine.',
    "|It lets you take it. It doesn't know what to do with its claws.",
    '|It thinks for a while. Then it pulls one more plate off its back and holds it out to you.',
    /* tl: 船名 SAFE AND SOUND 的后半截，前半截在支线里捞到过 */ '|It says: SOUND.'),

  lord_intro_kickdrum: L(
    '|Boom.',
    "|That wasn't thunder. That was a belly.",
    '|There are broken planks on the waves. Black paint. You know that boat.',
    'you|Let me through.',
    '|Boom.'),
  lord_phase_kickdrum_2: L("|It won't move. It has its back to the eye of the storm, and it won't move."),
  lord_phase_kickdrum_3: L('|The booms are getting slower. It is very tired. It still will not move.'),
  lord_lose_kickdrum: L('|Boom.', '|You land three waves away. Your boat lands next to you.'),
  lord_after_kickdrum: L(
    '|The booms stop.',
    '|Behind it, in the flat water, somebody is holding on to half a mast.',
    '|Kickdrum has been standing between him and the storm for three days.',
    'you|Rook!',
    "|He doesn't answer. He has a piece of rope in his fist.",
    '|Kickdrum nudges him over to your boat, very gently, for something that loud.'),

  lord_intro_mirrorball: L(
    '|There is a moon under the water. Up a bit. Down a bit.',
    '|Something soft and clear is wrapped around it, the way you carry a very full cup.',
    "|It hums at you. It can't talk. Its mouth is full."),
  lord_phase_mirrorball_2: L('|Now there are five moons. It made up four of them.'),
  lord_phase_mirrorball_3: L('|The moon goes "clonk". It stops at once and checks for cracks.'),
  lord_lose_mirrorball: L('|The moon goes back down. The sea goes dark.'),
  lord_after_mirrorball: L(
    '|It opens up, only a little. The moon falls out and rolls along the water.',
    '|It grabs for it with every arm it has.',
    "you|It won't break. It's supposed to go up.",
    '|The moon goes up. Mirrorball follows it as far as the water goes, and stops there.',
    '|It comes back every night now, to watch.'),

  lord_intro_icebreaker: L(
    '|Something is grinding its teeth under the ice.',
    '|A horn cuts through. It goes around the empty spot. Around, and around.',
    '|Twelve years of that. It has worn a perfect circle.',
    "inch|(from the shore) Stay out of the circle! I measured it! It's shy!"),
  lord_phase_icebreaker_2: L("|It charges at you, then stops short. It doesn't want to leave the circle."),
  lord_phase_icebreaker_3: L('|Something is frozen to its horn. Something with writing on it.'),
  lord_lose_icebreaker: L('|It pushes you out of the circle, quite politely, and gets back to work.'),
  lord_after_icebreaker: L(
    "|It stops. It hasn't stopped in twelve years.",
    '|You rub the frost off its horn. It is a sign. It says BACKBEAT.',
    'you|It only moved. Nobody lost it.',
    '|It lowers its head, so you can reach the sign.',
    '|By morning the circle has frozen flat.'),

  lord_intro_feedback: L(
    '|Your reflection is in the water.',
    "|You lift a hand. It lifts a hand. You stop. It doesn't.",
    "rook|Don't think about who it looks like.",
    'rook|Think about the move you always skip.'),
  lord_phase_feedback_2: L('|A new move. It is the one you never practiced.'),
  lord_phase_feedback_3: L('|It slows down. So do you. Or was that the other way around?'),
  lord_lose_feedback: L('|Your reflection goes back under your feet and acts as if nothing happened.'),
  lord_after_feedback: L(
    '|It comes up until you are face to face. It has your hair.',
    '|You put out a hand. So does it. The water is cold.',
    '|The ripples settle. Now it is only you down there.',
    '|The rod feels lighter than it did this morning.'),

  // ═════════ 天物。放手时玩家都说同一句话，见 docs/STORY.md §2 ═════════
  giant_intro_mossback: L(
    '|Everybody in The Stacks has come, in anything that floats. Nobody says a word.',
    '|In the house, Odile is packing her cups, one by one.',
    "odile|He's shy, dear. Be gentle.",
    "odile|Not too gentle. He's ticklish.",
    '|Tomás picks up the chain cutters and waits for you to nod.'),
  giant_phase_mossback_1: L('|The chain goes tight. Every bird on the island takes off at once.'),
  giant_phase_mossback_2: L("tomas|It's off! I put it on, and I took it off!", '|He moves. He stops again. There are still sheets on the washing line.'),
  giant_phase_mossback_3: L("odile|The laundry's in! Go on, dear!", '|The mountain goes up and the water pours off it. One eye opens very wide.'),
  giant_lose_mossback: L('|He lies down again, puts his head in the sand, and goes back to being an island.', "odile|No rush. It's only been forty years."),
  giant_after_mossback: L(
    '|The house floats. Odile opens the front door. It faces north. That one is new.',
    '|Mossback looks at her. His tail wags once. He makes it stop.',
    "you|Okay. You're off the hook.",
    '|He takes a breath, and very slowly he puts his head in the water.',
    '|Nothing, for a long time. Then, miles out, an entire island jumps clear of the sea.',
    "odile|Look at him go! Here, kid! Your Nana left this, and it's in my way!",
    '|She throws you an old rod tip. It touches your string. The string jumps. One. Two. Three.'),

  giant_intro_caldera: L(
    "|The mountain is red, and it's red from the inside. The sea is boiling around its feet.",
    '|The whole town is out in boats. Dante is hugging a bucket of water.',
    'freya|Can it hear us?',
    "you|It's been listening the whole time.",
    '|The mountain is trying so hard to hold still that it is almost shaking.'),
  giant_phase_caldera_1: L("|The sea goes out half a mile. In, and in, and in. It doesn't dare breathe out."),
  giant_phase_caldera_2: L('|A bit of it gets out. Half the sky lights up. It shuts its mouth again, fast.'),
  giant_phase_caldera_3: L('freya|Let it out! We can build another town!', '|The mountain hiccups.'),
  giant_lose_caldera: L('|It swallows the whole breath again. The sea goes "gulp".'),
  giant_after_caldera: L(
    '|It is still holding on, eyes shut tight, like the last kid in a game of hide-and-seek.',
    'you|The island got through. That was twelve years ago.',
    "you|Okay. You're off the hook.",
    '|It takes eleven minutes to let it all out. No fire. Only wind, warm and a bit salty.',
    '|The wind goes through town, and every oven lights at once.',
    "freya|Dante. Your hair. …It's curly. Suits you.",
    '|The mountain takes a normal breath. Your string jumps three times. Must be the heat.'),

  giant_intro_lighthouse: L(
    '|One light in the fog. Long, long, short.',
    '|Behind you the lamps of the market come on, one after another.',
    "ash|It'll be so happy to see us. That's the problem. When it's happy, its mouth opens.",
    'clank|So keep it happy with its mouth shut.',
    'you|How?',
    "clank|How should I know? I do bells!"),
  giant_phase_lighthouse_1: L('|The sea starts running downhill. At the bottom of the hill is its mouth.'),
  giant_phase_lighthouse_2: L('|The light goes out. It is only catching its breath. It is scared of the dark too.'),
  giant_phase_lighthouse_3: L('|Three hundred lamps light up together. Long, long, short.', '|It freezes. Nobody has ever said hi to it first.'),
  giant_lose_lighthouse: L('|The light comes back on. Long, long, short.', "|It isn't upset. It thinks you had somewhere to be."),
  giant_after_lighthouse: L(
    "|It closes its mouth. The light swings around, like somebody who can't find their pockets.",
    'nana|"Minnow: halfway! I asked this one to stay lit and keep its mouth shut."',
    'nana|"It\'s bad at the second part. It just loves visitors. Don\'t be mad at it."',
    "you|Okay. You're off the hook. Try saying this one.",
    '|You cover your lamp with your hand. Short, short, long. KEEP CLEAR. ALL GOOD.',
    '|It gets it wrong twice. The third time, out in the fog, a boat turns around and goes home.',
    '|Your string jumps three times. The light blinks three times, to be polite.'),

  giant_intro_longwave: L(
    '|The rain is coming in sideways.',
    "watts|See all those bridges? That's ONE FISH!",
    'thirteen|It tied itself around the storm. In a knot.',
    'thirteen|It was in such a hurry that it tied itself in as well.',
    "|Rook is sitting in the back of your boat. He doesn't have one of his own.",
    'rook|Go.'),
  giant_phase_longwave_1: L('|A bridge comes up out of the waves. Then another. They are all moving backward.'),
  giant_phase_longwave_2: L('rook|The left loop is on top. Start with that one.'),
  giant_phase_longwave_3: L('|One loop left. It is scared to let go of that one.', "thirteen|Easy! It's a slipknot!"),
  giant_lose_longwave: L('|The knot pulls tighter. Inside it, the storm bangs on the door.'),
  giant_after_longwave: L(
    '|Its head is resting on the rocks below Old Coil. There is a bottle tangled in its crest.',
    'nana|"Minnow: I asked the long one to stop any storm that follows us. It didn\'t say no."',
    'you|You stopped it. The island got away.',
    "you|Okay. You're off the hook.",
    '|The last loop opens by itself. The storm walks out, finds nobody to chase, and just rains.',
    '|It takes Longwave all afternoon to lie down straight. Your string jumps three times.',
    'rook|…Does it always do that?'),

  giant_intro_nebula: L(
    '|The water is so flat that your boat is parked in the stars.',
    'quill|There. Just north. The extra one.',
    '|It blinks.',
    "juno|It's listening to your string. Get in tune before you say anything."),
  giant_phase_nebula_1: L('|One star stops blinking. It is matching your note.'),
  giant_phase_nebula_2: L('|The whole sky tips to one side. It turns out the sky is a wing.'),
  giant_phase_nebula_3: L('|The Milky Way lifts up, and water runs off both sides of it.', "quill|Thirty years! I've been doing my sums on its FACE!"),
  giant_lose_nebula: L('|The stars drop back into the water, one by one, each in its own place.', '|The extra one winks at you.'),
  giant_after_nebula: L(
    '|It stops under your boat. A bottle is stuck next to the brightest star on its back.',
    'nana|"Minnow: this one is marking north for me. The big one will need it to find the way home."',
    'you|What big one?',
    '|Nobody answers. Dr. Quill has stopped writing.',
    "you|…Okay. You're off the hook. You can stop pointing.",
    '|The extra star goes out. Then it comes back on, pointing at nothing, just because.',
    'juno|The string jumped four times. The last one was a long way down. Nobody else heard that?'),

  giant_intro_whiteout: L(
    '|Nobody has ever seen the tallest iceberg move.',
    '|Kit blows the whistle. The whales stop singing.',
    'kit|(one short whistle)',
    "inch|Kit says it's lying on something, and it's afraid that if it rolls over, it will break it.",
    'inch|…Yes. All that in one whistle.'),
  giant_phase_whiteout_1: L('|A crack opens in the ice. It is blue inside, and it goes down for ever.'),
  giant_phase_whiteout_2: L('|The song stops. The iceberg starts to roll over, and stops halfway.'),
  giant_phase_whiteout_3: L("rook|There's a dock under there. That's my dock.", '|One eye turns around and finds you. It wants to know if this is okay.'),
  giant_lose_whiteout: L('|Snow covers the crack. It goes back to waiting. It is very good at waiting.'),
  giant_after_whiteout: L(
    '|A stone dock. The iceberg lay on it for twelve winters, and not one stone is broken.',
    'rook|Third post. That line is me. I was eight.',
    '|He crouches down and looks at it for a long time. It comes up to his belt.',
    'you|It was waiting for somebody to come back.',
    'rook|…I came back.',
    "you|Okay. You're off the hook.",
    '|The iceberg rolls over, all blue. Your string jumps three times. The whales jump too.'),

  // 最后一竿。六段：拨弦 → 起身 → 睁眼 → 认人 → 拉绳 → 放
  giant_intro_atlas: L(
    "|There isn't much wind up here. Below you: eighty-seven people, one rope, one cat.",
    '|String. Tip. Hook. Lamp. Knot. Note. Song. You put them on, one at a time.',
    'juno|No muscles today. This is a wake-up call.',
    "halvard|I've got the light.",
    '|There is no barb on the hook. Three Clams just holds on.',
    'you|Dinner!',
    '|You cast straight down, past your own front door.'),
  giant_phase_atlas_1: L('|The hook goes down for a very, very long time.', '|You pluck the string three times.'),
  giant_phase_atlas_2: L('|The water in the well jumps.', "tunde|Hold on, everybody! It's turning over!", '|Miles away, the sea lifts up. That is its back.'),
  giant_phase_atlas_3: L('|Something lights up on the bottom. It is an eye. It is as big as the moon.', '|It looks at you the way you look at an alarm clock.'),
  giant_phase_atlas_4: L('|It thinks it is dreaming. The eye starts to close.', "pip|No! Get up! It's MORNING!", '|Far below, somebody starts humming the lullaby backward. The high note is flat.'),
  giant_phase_atlas_5: L('|The rope goes tight. Rook is at the front, boots against the lighthouse steps.', 'rook|You say it, I let go.', "rook|You don't say it, I don't."),
  giant_phase_atlas_6: L('|It is waiting for you. The whole sea is waiting for you.', '|Let go.'),
  giant_lose_atlas: L('|It rolls over and goes back to sleep. Every cup on the island spins around three times.', "biscuit|He's back. He's fine. Again."),
  // 玩家松开一切输入的那一刻起，依次播：release（黑一拍）→ leap（全程无人声）→ after
  ending_release: L(
    'you|Rook. Let go.',
    '|He lets go.',
    '|The rope drops on the ground. The string goes loose.',
    "|The island doesn't fall. Nobody falls.",
    'juno|…It was never tight. Look at it. It was never holding on to anything.',
    'juno|It stayed because it wanted to.'),
  ending_leap: L('|You put your hand on the lighthouse wall. The stone is warm.', "you|Okay. You're off the hook.", '|Down on the other end, somebody lets go too.'),
  ending_sky: L('|The water takes a long time to come down.', '|The fins open. They keep on opening. They are wings.', '|The sky is underneath you now.'),
  giant_after_atlas: L(
    '|Somebody starts to laugh. Then everybody does.',
    'quill|It has… those are… it has…',
    'pip|WINGS! I drew them! On the back of page one! You never turned it over!',
    "|Halvard looks up at the light. It's on. You can't tell. The sky is too bright.",
    'halvard|…Guess we could turn it off.',
    "rook|I'll do it.",
    '|You wind in your string. No fish. No hook. In a slipknot on the end, there is a lemon.'),

  giant_intro_crescendo: L(
    '|Where the clouds end there is a shadow, bigger than every sea you have crossed.',
    "|It isn't waiting for anybody. It just hasn't left yet.",
    'rook|Put the rod down.',
    '|You put the rod down.'),
  giant_phase_crescendo_1: L('|It beats its wings, once. The wind picks up your boat.'),
  giant_phase_crescendo_2: L('|Under the clouds Mossback does a somersault. A light blinks up at you. Short, short, long.'),
  giant_phase_crescendo_3: L('|It looks back at you. You know that eye.', '|You used to wave at it from the end of the dock. You thought it was the moon.'),
  giant_lose_crescendo: L('|You drop back a little. It slows down a little.'),
  giant_after_crescendo: L(
    '|Sunny Cay. The Stacks. Ember Coast. Rustwater. They slide by under your boat.',
    '|From up here they would all fit in a lunch box.',
    '|Far in the south it folds its wings and drops into the clouds, the way you drop into bed.',
    '|Out at the edge, somebody has a lamp on. You can smell lemons.'),

  // ═════════ 尾声。tea 在靠近旧船时放，紧接着是 m9_5 第一步的对白 ═════════
  ending_tea: L('|An old rowboat, tied to a cloud with a slipknot. Two glasses. Lots of ice.', '|A yellow bucket hat turns around.'),
  ending_three: L('|You pluck the string three times.', '|…', '|Three plucks back. This time they come from right next to you.'),
  ending_hat: L('|BETTER LATE pulls out ahead of you. A yellow bucket hat goes up in the air.', 'nana|Race you home!'),
  // 片尾字幕，一行一屏；次序即节奏，中间配玩家亲手钓过的鱼。支线做过的人家才有那一句
  ending_roll: L(
    '|Halvard stopped counting planks. Pip has drawn a fish on every page of the notebook.',
    '|Rook comes home every night. Sometimes he gets there first.',
    "|Tunde says his boat names out loud now. The new one is called Can't Fall Off.",
    '|Juno is teaching a whale to sing in tune. The whale is teaching Juno to relax.',
    when('ss_done', '|Old Coil has a big dinner every year. Eighty bowls. Every year they need more bowls.'),
    when('gl_done', '|Watts moved in with Lumi. The fireflies have learned to sleep through anything.'),
    when('ls_done', '|Mr. Tick stopped forty-one of his clocks. Mrs. Tick can finally hear herself argue.'),
    when('lt_done', '|Old Gus went out for three days, came back with nothing, and told everybody the truth.'),
    when('cx_done', "|Mr. Inch's chart is a best seller. People like the empty part."),
    when('yl_done', '|Salma still uses too much salt. Forge Town has put in ten more water fountains.'),
    "|Biscuit crossed out page one. Page two is still open. He says there's no hurry.",
    "barnacle|It's midnight. This is where we play a minute of nothing. Not tonight.",
    "barnacle|Tonight she called in. She wants to sing it herself. I'm so sorry, everybody."),

  // ═════════ 每到新一章，头一次回家岛 ═════════
  home_ch2: L("tunde|All the fish are hiding under our dock. I asked them to leave. Nicely.", "you|What's down there?", "tunde|It's warm.", 'tunde|…I would guess.'),
  home_ch3: L("pip|Our birds didn't fly south again. Everybody else's birds did.", 'pip|I asked them why. They said, "But we\'re already going."'),
  home_ch4: L('|Somebody takes a sip from the well and pulls a face.', 'juno|Saltier again. Great for pasta.'),
  home_ch5: L('|In the night every dog on the island barks at the ground. Once.', '|Then they lie down again and sleep like puppies.'),
  home_ch6: L("biscuit|The tide stopped everywhere else? So what is ours doing?", '|He takes two steps toward the water. He looks. He takes three steps back.'),
  home_ch7: L('|It is snowing. The snow lands on the hill and melts. It lands on the dock and melts.', "pip|The ground's warm. Put your hand on it.", '|It is warm. It also goes thump, thump.'),
  home_ch8: L('|There are two people up on the lighthouse, cleaning the glass.', 'halvard|You missed a bit.', 'rook|Where?', 'halvard|There.', '|That is all they say. You stand under it and listen for a while.'),
  home_ch9: L('|Every bird on the island takes off.', "pip|They said we're here!", "|They fly one lap and come back. It's almost dinner time."),

  // ═════════ Rook 总先到一步：各海偶遇，靠近他的船时说一次 ═════════
  rook_sea_sunny: L('rook|It was good here this morning.', 'you|When did you get here?', 'rook|Before that.'),
  rook_sea_stacks: L('|There are puddles on his deck. Something has started growing in one of them.', 'rook|You went home again last night.', 'you|Yeah. Dinner.', 'rook|…Right.'),
  rook_sea_ember: L('rook|Burned my left hand.', "you|Aren't you going to wrap it up?", 'rook|Burned the right one too.', '|You wrap them both. He looks at the sea the whole time.'),
  rook_sea_rustwater: L('|He is sitting by himself, looking at that light.', 'rook|I used to know one like that.', 'you|Where?', "rook|It's gone."),
  rook_sea_voltage: L('|He winds the rope around his hand, loop by loop, and unwinds it again.', "rook|Don't learn that from me.", 'you|Learn what?', 'rook|Holding on.'),
  rook_sea_neon: L("rook|It's never daytime here.", 'you|Is that good?', "rook|Nobody asks when you're going home."),
  rook_sea_aurora: L('|His boat is pointed at an empty piece of sea.', 'rook|You go first.', 'you|You always go first.', 'rook|Not here.'),
  rook_sea_hush: L('|Today he is late.', "rook|He wouldn't let me out until I finished my soup.", '|He says it like a complaint. He looks like somebody who won a prize.'),

  // ═════════ 手法第一次出现（慢动作里浮一行字）。不报手法名，只说手上该做什么 ═════════
  tech_oppose: L("juno|It goes left, you LEAN right. That's the whole trick."),
  tech_give: L('juno|Let it run. When it runs out of run, it stops to think.'),
  tech_bow: L("juno|It jumps, you drop the rod tip. Bow to it. It's only polite."),
  tech_hoist: L("rosa|Rod UP! Don't let it get under the rocks! It lives there! You don't!"),
  tech_pluck: L('juno|Hold tight and tap. Tap, tap, tap. Be really annoying.'),
  tech_pump: L("tomas|Lift. Wind. Lift. Wind. …There. That's right."),
  tech_arc: L('wren|Go around with it. Like undoing a sweater.'),
  tech_breath: L('salma|It breathes in, GIVE. It breathes out, REEL. Now you do it with me.'),
  tech_track: L('clank|Three shadows, one sound. Listen!'),
  tech_doubt: L("marigold|If the sign shivers, it's lying."),
  tech_steer: L('watts|Pointy end first! POINTY END!'),
  tech_still: L('watts|HANDS OFF! Everything off! Be a rock!'),
  tech_tune: L("juno|Find its note and stay on it. It can tell when you're faking."),
  tech_rhythm: L("lumi|With the pulse. And… now. And… now. Don't rush them."),
  tech_unwind: L('kit|(one short whistle)', '|Spin it back the other way.'),
  tech_chase: L("rook|It's coming at you. REEL. Don't stop."),

  // ═════════ 头一回 ═════════
  first_escape: L('barnacle|And off it goes. No hard feelings. Everybody has somewhere to be.'),
  first_scar: L('|It is wearing one of your old floats, like an earring.', '|It remembers you too.'),
  first_gold: L('|It is gold. All of it.', "|It doesn't seem to know."),
  first_chain3: L('quill|A small one, then a bigger one, and behind that one… guess.', "quill|If you can't stop doing this, it wasn't me who taught you."),
  first_free: L('|It waits next to the boat for a second. Then it goes.', '|The bucket is lighter. So are you, a bit.'),
  first_night: L(
    'barnacle|Every night at midnight we play one minute of nothing. Your radio is fine.',
    '|It goes quiet. The light on Backbeat comes around, touches your boat, and moves on.',
    'barnacle|That was for Jo Vale. Right. Where were we?'),
  first_storm: L('rook|Rain. The fish come up.', "|He pulls his cap down. He isn't going anywhere."),
  first_perfect: L('|Ding.', 'barnacle|Ooh. Clean. Who IS that?'),
  first_song: L('juno|(from very far away) FLAT!', 'juno|…Do it again!'),
  first_mirage: L('mirage|Slowly, please. You are spilling my fog.', 'mirage|Welcome to the Afterparty. Everything here was lost by somebody.', 'you|Is any of it mine?', 'mirage|Not yet.'),
  first_expedition: L('rook|Keep going out, and you get to places with no names.', "you|You've been?", "rook|Yeah. It wasn't there either.", "|He doesn't say what wasn't."),
  first_bottle: L('|A bottle. There is a thumbprint in the wax.', 'barnacle|You would not believe how many people write letters to the sea.'),
  first_pond: L('pip|This one lives here, and that one lives there. Did you ask them?', '|The two fish look at each other. It could go either way.'),
  first_lord_sign: L('|A shadow goes by under your boat. It takes a long time to finish going by.'),

  // ═════════ 断线之后，随手取一句。3 与 7 是 Rook 说的，他回家以后才用 ═════════
  lose_1: L('barnacle|The line is gone. Your good name is mostly fine.'),
  lose_2: L('|It left with your hook, and it looked pretty pleased.'),
  lose_3: L('rook|Too early.'),
  lose_4: L('|It looks back once. It wants to remember your face.'),
  lose_5: L("barnacle|Shake out your hands. Have some water. I'll put a song on."),
  lose_6: L('|Bubbles come up under the boat. It sounds a lot like giggling.'),
  lose_7: L('rook|I lost one too.', 'rook|Right here.'),
  lose_8: L('|Your line is still humming. It takes a while to stop.'),

  // ═════════ the Afterparty 的老板，每次随手取一句 ═════════
  mirage_1: L('mirage|Did you bring your whole shadow this time? You left half of it here.'),
  mirage_2: L("mirage|This one is cheap. The owner hasn't noticed yet."),
  mirage_3: L('mirage|No credit. …Except for the cat. One does not say no to that cat.'),
  mirage_4: L('mirage|A lady in a yellow bucket hat once bought a map from me. The way home.', "mirage|She brought it back. Didn't need it, she said. I gave her a refund. Me. A refund."),
  mirage_5: L('mirage|The fog is going. Would you like to leave first, or shall I?'),

  // ═════════ Dr. Quill 的赌，The Stacks 之后每片海可触发一次，输赢都是三个 clams ═════════
  quill_bet: L(
    ask('quill|Three clams says you can\'t tell me: is the next fish left-handed or right-handed?', ['Left', 1], ['Right', 2], ["Fish don't have hands", 3]),
    jump("quill|I say it hasn't decided.", 4), jump('quill|I say it never thought about it.', 4),
    'quill|…That was going to be MY point!',
    '|He writes it down. The list of what he owes you is now two pages long.'),
};

/** 题字。kind 对应 ui.banner 的 kind */
export interface Banner { title: string; sub: string; kind: 'region' | 'giant' | 'chapter' }
const B = (kind: Banner['kind'], title: string, sub: string): Banner => ({ kind, title, sub });
export const BANNERS: Record<string, Banner> = {
  title: B('chapter', 'HOOKWAVE', 'The sea is playing. Hook the beat.'),
  // 海名与副题只在 data/regions 里写一份
  ...Object.fromEntries(REGION_LIST.map((r) => ['region_' + r.id, B('region', r.name, r.sub)])),
  lord_gulliver: B('giant', 'Gulliver', 'Eats boats. One got stuck.'), lord_fogmachine: B('giant', 'Fog Machine', 'It is hiding something'), lord_overdrive: B('giant', 'Overdrive', 'Keeps a fire under its belly'), lord_heavymetal: B('giant', 'Heavy Metal', 'Wearing half the harbor'),
  lord_kickdrum: B('giant', 'Kickdrum', 'It will not move'), lord_mirrorball: B('giant', 'Mirrorball', 'Can\'t talk. Mouth full of moon.'), lord_icebreaker: B('giant', 'Icebreaker', 'Twelve years of laps'), lord_feedback: B('giant', 'Feedback', 'It does you, only better'),
  giant_mossback: B('giant', 'Mossback', 'Forty years without a swim'), giant_caldera: B('giant', 'Caldera', 'Holding its breath'), giant_lighthouse: B('giant', 'The Lighthouse', 'Long, long, short'), giant_longwave: B('giant', 'Longwave', 'Tied itself in a knot'),
  giant_nebula: B('giant', 'Nebula', 'The extra star'), giant_whiteout: B('giant', 'Whiteout', 'Afraid to roll over'), giant_atlas: B('giant', 'Atlas', 'Good morning'), giant_crescendo: B('giant', 'Crescendo', 'Try to keep up'),
  done_gulliver: B('giant', 'Mouth Closed', 'Driftwood has its boats back'), done_fogmachine: B('giant', 'Show\'s Over', 'You can see the rocks. They can see you.'), done_overdrive: B('giant', 'Ovens On', 'Forge Town is open'), done_heavymetal: B('giant', 'Safe and Sound', 'Somebody got his name back'),
  done_kickdrum: B('giant', 'Quiet', 'The way into the storm is open'), done_mirrorball: B('giant', 'Moonrise', 'The tide is back'), done_icebreaker: B('giant', 'Full Stop', 'The circle has frozen flat'), done_feedback: B('giant', 'The Last Page', 'It has your hair'),
  done_mossback: B('giant', 'Splash', 'The front door faces north'), done_caldera: B('giant', 'Breathe Out', 'It took eleven minutes'), done_lighthouse: B('giant', 'Short, Short, Long', 'Keep clear. All good.'), done_longwave: B('giant', 'Untied', 'It is raining. Just raining.'),
  done_nebula: B('giant', 'At Ease', 'Still shining, just because'), done_whiteout: B('giant', 'All Blue', 'First snow of the year, far down south'), done_atlas: B('giant', 'Wings', 'Page one, on the back'), done_crescendo: B('giant', 'South', 'Everybody came along'),
};
/** 取节点对白；没有就是空 */
export const say = (id: string): Line[] => DIALOGS[id] ?? [];
export const hasRegionIntro = (r: RegionId) => 'region_enter_' + r in DIALOGS;
