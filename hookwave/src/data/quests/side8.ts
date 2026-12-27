// The Hush 支线。最后一竿之前：谁都没睡，谁都装作没事
import type { QuestDef } from './types';
import { side, st, talk } from './kit';
import { when } from './text';
const R = 'hush' as const;
export const SIDE8: QuestDef[] = [
  side(8, R, 's8_zz', "Please Don't Fix It", 10, { giver: 'quill', line: 'Dr. Quill Disagrees', need: { done: ['m8_2'] }, intro: [
    'quill|I once fixed a radio for a friend. All it ever said was "shhhhh."',
    'quill|I took out every part that hissed. Now it says nothing. He misses it.',
    'quill|There\'s a fish out there with no face, going "shhhhh." Leave it as it is.'] },
    st('Catch a White Noise and let it go', { g: 'free', sp: 'whitenoise', how: 'released', n: 1 }, 'b4', "|It stays by the boat for a while. It has no face. You're quite sure it's looking at you."),
    talk('quill', 'Tell Dr. Quill', 'home_n',
      'quill|You let it go?',
      "you|I let it go. I didn't fix anything.",
      'quill|Good. Not everything that hisses is broken.',
      '|He thinks about it.',
      "quill|I mean Juno, mostly. Don't tell her.")),
  side(8, R, 's8_xs', 'The Note Nobody Answers', 12, { giver: 'juno', line: "Juno's Ears", need: { done: ['m8_3'] }, intro: [
    "juno|There's a whale out there that sings a tiny bit higher than all the others.",
    "juno|So they think it's not for them. Nobody answers it. Nobody ever has.",
    'juno|Tune your string up there and answer. Once is enough.'] },
    st('Answer the Quiet Whale', { g: 'catch', sp: 'quietwhale', n: 1 }, 'b2',
      '|It stops. It waits a very long time. Then it sings the whole thing again.',
      '|This time it adds a bit at the end.'),
    talk('juno', 'Tell Juno', 'home_n',
      'juno|I heard. Everybody heard. Three dogs heard.',
      '|She takes a guitar off the wall and tunes one string a tiny bit too high.',
      "juno|This one stays wrong. If the whale sings again, it'll ring by itself.")),
  side(8, R, 's8_nail', 'Nail It Down', 8, { giver: 'tunde', need: { done: ['m8_5'] }, intro: [
    'tunde|When it wakes up, it will want to stretch. Things will slide.',
    "tunde|I'd like to nail down the whole island. Tables, chairs, pots. Politely.",
    "tunde|I'm a little short on Timber. And Iron. Could you help?"] },
    st('Bring Tunde 10 Timber', { g: 'have', mat: 'wood', n: 10, take: true }, 'home_n'),
    st('Bring Tunde 6 Iron', { g: 'have', mat: 'iron', n: 6, take: true }, 'home_n'),
    talk('tunde', 'See how the nailing is going', 'home_n',
      '|The front door is nailed shut. Everybody uses the window.',
      "|Biscuit's cushion is nailed down too. He sits on it, to test it. He says nothing.",
      'pip|He nailed my snowman.',
      "tunde|It's very safe now.")),
  side(8, R, 's8_night', 'The Night Before', 10, { giver: 'halvard', need: { done: ['m8_6'] }, intro: [
    'halvard|Tomorrow, then.',
    "halvard|Nobody's asleep. Go and see."] },
    talk('juno', "There is a light on in Juno's Workshop", 'home_n',
      "juno|It's in tune. If I touch it again, that's just nerves.",
      'juno|That string has been with you the whole way. If it breaks tomorrow…',
      'juno|Then it breaks. It was a good sound.'),
    talk('biscuit', 'Somebody is sitting at the end of the dock', 'home_n',
      '|Biscuit is looking at the black water.',
      "biscuit|That night, she got in the boat. I said, I'm coming too.",
      'biscuit|She said wait here, watch the shop. I said okay.',
      "biscuit|…Cats don't say okay very often."),
    talk('rook', 'Somebody is sitting on the lighthouse steps', 'home_n',
      'rook|My dad snores. I forgot that.',
      when('bell_back', '|Out on the dock, the little bell goes ding.'),
      "rook|Go to bed. I'll wake you up.",
      "you|You'll be there first.",
      'rook|No. Same time.')),
];
