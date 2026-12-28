// 六次大活的表：哪一章、哪家银行、那一件叫什么。数字在 tune/story.js 的 BIG，玩法在 heist/big/。
// say 那一件出来时喊的一句；staff 做成以后来投奔的员工 id；head 那晚小票的抬头
export const BIGJOBS = {
  coin:    { ch: 1, place: 'corner',  name: ['开市金币', 'The Opening-Day Coin'], say: ['它自己滚走了！', 'It rolled off on its own!'],              staff: 'teller', head: ['物归原主', 'BACK WHERE IT BELONGS'] },
  bell:    { ch: 2, place: 'savings', name: ['金铃铛', 'The Golden Bell'],        say: ['先堵住它的舌头', 'Stuff something in it first.'],           staff: 'guard',  head: ['送货勿按铃', 'DO NOT RING THE BELL'] },
  eye:     { ch: 3, place: 'jewel',   name: ['会亮的左眼', 'The Glowing Eye'],    say: ['关了灯，它会看你', 'Kill the lights. It watches you.'],     staff: 'sales',  head: ['当面验货', 'IT SAW EVERYTHING'] },
  plaque:  { ch: 4, place: 'central', name: ['铜铭牌', 'The Brass Plaque'],       say: ['蹲下别动，你是块牌子', 'Hold still. You are a sign.'],      staff: 'clerk',  head: ['非卖品', 'NOT FOR SALE'] },
  whisker: { ch: 5, place: 'museum',  name: ['金胡须', 'The Golden Whisker'],     say: ['横着扛，对正了走', 'Carry it sideways. Line up the doors.'], staff: 'guide', head: ['超长件', 'OVERSIZE LOAD'] },
  paw:     { ch: 6, place: 'reserve', name: ['右爪', 'The Waving Paw'],           say: ['它招谁，谁就过来', 'Whoever it waves at, comes.'],          staff: 'smith',  head: ['招手即停', 'WAVED THROUGH'] },
};
