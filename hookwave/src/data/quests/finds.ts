// 任务里要捡、要找的物件。look 供主循环选模型；text 是捡起时的一行小字。支线与 Legends 的物件也在这张表里，名字随各自的任务改。
import type { FindDef } from './types';
const F = (id: string, name: string, look: FindDef['look'], text: string): FindDef => ({ id, name, look, text });
export const FINDS: Record<string, FindDef> = Object.fromEntries([
  F('boat_plate', 'Name Sign', 'float', 'The paint is chewed, but you can read it.'), F('nana_boat', 'Boat with Bite Marks', 'wreck', 'Bite marks all the way around, like a corn cob.'),
  F('gus_hide', 'Beached Raft', 'person', 'Somebody is crouching behind it. You can see his hat.'), F('gus_boat', 'Sulky Goose', 'wreck', 'A boat. Its neck is bent and so is its mood.'), F('oil', 'Can of Lamp Oil', 'crate', 'Full. Heavier than it looks.'), F('feather', 'Seagull Feather', 'feather', 'It keeps turning to point north.'),
  F('stake', 'Marker Pole', 'float', 'Tomás has painted a stripe on it, very straight.'), F('old_chain', 'Old Chain', 'wreck', "The rust is warm, like something has been hugging it."), F('quilt', 'Wet Quilt', 'float', 'Flowers on both sides. It weighs as much as you do.'), F('odile_jar', 'Pickle Jar', 'crate', "The lid is on tight. You can smell it anyway."),
  F('ember', 'Warm Stone', 'stone', 'Careful. Hotter than toast.'), F('brine_jar', 'Jar of Brine', 'crate', 'The salt on it is as thick as your thumb.'), F('glass', 'Clear Black Stone', 'glow', 'You can only see it when the sun goes down.'),
  F('logbook', 'Crew List', 'book', "It's falling apart. Turn the pages like a sleeping cat."), F('banquet', 'Wreck with the Lights On', 'wreck', 'It smells of garlic bread.'), F('big_tooth', 'A Tooth', 'stone', 'It is taller than you.'),
  F('hj_hat', 'Black Cap', 'float', 'There is a bite out of the brim. You know this cap.'), F('thunder_page', "Page from Watts's Book", 'book', '"LOUD." "LOUD." "VERY LOUD."'), F('bowl', 'Old Bowl', 'shell', 'Somebody scratched a name on the bottom.'),
  F('gear', 'Clock Gear', 'glow', 'Glowing moss has moved into the teeth.'),
  F('mochi', 'Pile of Snow', 'stone', 'It just moved.'), F('ice_bowl', 'Lump of Ice', 'stone', 'There is a hiccup frozen inside.'), F('dock_bell', 'Little Dock Bell', 'bell', 'Its tongue is stuck to the ice.'),
  F('well_bottle', 'Bottle from the Well', 'bottle', 'The wax is still soft.'),
  F('tea', 'Old Rowboat', 'float', 'BETTER LATE, it says on the back.'), F('footprint', 'Footprint on a Cloud', 'glow', 'The left one is light. The right one is deep.'), F('soy', 'Bottle of Hot Sauce', 'bottle', 'Somebody has tied it up with a slipknot.'),
  // 结局之后（side10~12）
  F('guohe', 'One Mango', 'stone', 'The stone inside is as big as your fist.'), F('chain_end', 'End of the Chain', 'wreck', 'The broken link has been rubbed shiny.'), F('ping_pot', "The Safe and Sound's Pot", 'crate', 'The lid is still on. Tight.'), F('pengchuan', 'Leaky Houseboat', 'person', 'Somebody inside just ducked.'),
  F('clock_key', 'Winding Key', 'glow', 'There are words on the handle.'), F('firefly', 'One Green Dot', 'glow', 'On for a bit. Off for a bit.'), F('old_post', 'Old Dock Post', 'float', 'Pencil lines, one above the other, all the way up.'), F('pot_mark', 'Mark on the Floor', 'stone', 'A step and a half long.'),
  F('quill_letter', 'Unopened Bottle', 'bottle', 'The wax is thirty years old.'), F('old_rod', 'Rod with Leaves On', 'float', 'It has started growing again. The line is tight.'),
  F('xl_pencil', "Pip's Pencil", 'stone', 'It is pointing out to sea.'), F('table_bowl', 'Stack of Bowls', 'shell', 'Eight of them. All licked clean.'), F('hairpin', 'Hairpin', 'glow', 'A fish has been staring at you this whole time.'), F('pillar_cut', 'Waterline on the Post', 'stone', "It isn't dry yet."), F('agenda', 'Seashell', 'shell', 'Covered in tiny handprints.'),
  F('portrait', 'Wet Paper', 'book', 'A drawing of a person. No eyebrows.'), F('iou', 'An IOU', 'book', 'The ink is still wet.'), F('watch_log', 'Night Watch Log', 'book', 'The second half is all tooth marks.'), F('qizi', 'Checkers Piece', 'stone', 'White, and worn very smooth.'),
].map((f) => [f.id, f]));
