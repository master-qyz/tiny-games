// 知音：五个动作就是五个音。按顺序凑成曲式，曲就响了，像搓招一样作曲。
import type { FightCtx, Note, Passive } from '../../sim/fight/api';
import { active, add, broken, every, fighting, has, hpf, isTech, lvOf, moving, pack, passive, pct, res, spend, ultimate, v, whole } from './_kit';
import { echo, lastSong, rec, FATIGUE, FANYIN } from '../songs';
const S = 'remix' as const;

const core: Passive = {
  id: 'zy.core', name: '入门·余韵', school: S, max: 3, tags: ['core'],
  desc: (lv) => `学会平沙落雁、潇湘水云、幽兰，再往下投 4、7、10 点各通两首。同一首曲 ${FATIGUE} 秒内重奏会打折。每成一曲得 1 层余韵（上限 5，9 秒不奏就散 1 层），每层伤害 +${pct(v(lv, [0.01, 0.013, 0.016]))}。`,
  bot: { notes: [[0, 1, 3], [4, 2, 3]] },
  hooks: {
    song(c, e) {
      if (!e.echo) { add(c, 'yun', 1); c.mem.q = 0; }
      if (e.echo) return;
      if (c.buffStacks('zy.fanyin2')) { c.unbuff('zy.fanyin2'); c.after(1.2, (k) => echo(k, e.id, 0.45)); }
      if (c.buffStacks('zy.fanyin')) { c.unbuff('zy.fanyin'); if (lvOf(c, 'zy.fanyin') === 4) { c.status('drunk', 2); if (!broken(c)) c.posture(8, 'zy.fanyin'); } }
      if (c.buffStacks('zy.juexiang')) c.after(0.9, (k) => echo(k, e.id, 0.4));
    },
    note(c) { if (c.buffStacks('zy.juexiang') && fighting(c)) c.damage(0.07, 'zy.juexiang', { tags: [S, 'ult'] }); if (c.buffStacks('zy.shimian') && fighting(c)) { const l = lvOf(c, 'zy.shimian'); c.damage(v(l || 2, [0.08, 0.1, 0.08, 0.09]), 'zy.shimian', { tags: [S, 'skill'] }); if (!broken(c)) c.posture(0.6, 'zy.shimian'); if (l === 3 && whole(c, 'fear', 0.25)) { c.status('fear', 1); c.status('weak', 1); } if (l === 4) c.jin(0.8); } },
    tick(c, dt) { if (fighting(c) && res(c, 'yun') > 0 && every(c, 'q', dt, 9)) add(c, 'yun', -1); },
    modDamage(c, d, lv) { d.inc += v(lv, [0.01, 0.013, 0.016]) * res(c, 'yun'); },
    modHurt(c, d) { if (d.src === 'miss' && c.buffStacks('zy.anhun')) d.amount *= 0.5; },
  },
};

/** 按已奏的尾部，找最接近完成的曲：返回还差的音 */
export function missing(c: FightCtx, max: number): Note[] | null {
  const q = c.s.notes; let best: Note[] | null = null, sc = -1;
  for (const s of c.loadout.songs) for (let need = 1; need <= Math.min(max, s.seq.length - 1); need++) {
    const have = s.seq.length - need; if (q.length < have) continue;
    let ok = true; for (let i = 0; i < have; i++) if (q[q.length - have + i] !== s.seq[i]) { ok = false; break; }
    if (!ok) continue; const w = s.seq.length * 2 - need * 1.5 - (c.s.t - (rec(c).at[s.id] ?? -99) < 5 ? 4 : 0) + (s.id === 'rainyday' || s.id === 'deepbreath' ? -2 : 0); if (w > sc) { sc = w; best = s.seq.slice(have); }
  }
  return best;
}

// ───── 主动 ─────
const tiaozhen = active(S, 'zy.tiaozhen', '调轸', ['移宫', '定弦'], 20, 8, ['music'],
  (lv) => `转一转琴轸，把当前这支曲子差的${lv === 3 ? '最后两个音' : '最后一个音'}补上，曲当场就成。没有能补的就用不出来。`
    + (lv === 1 ? '' : lv === 2 ? '补成后还 5 点劲。' : lv === 3 ? '移宫换羽，长曲也能一步到位。' : '补完顺手把弦定死：8 秒内同一首曲怎么重奏都不打折。'),
  (c, lv) => { const m = missing(c, lv === 3 ? 2 : 1); if (!m) return false; if (lv === 4) c.buff('zy.dingxian', '定弦', 8); let at = 0, last = c.s.notes[c.s.notes.length - 1]; for (const n of m) { if (n === last) at += 0.27; if (at) c.after(at, (k) => k.note(n)); else c.note(n); last = n; at += 0.12; } if (lv === 2) c.jin(5); c.fx('sound.mark', 0.8); },
  (c) => { const m = missing(c, lvOf(c, 'zy.tiaozhen') === 3 ? 2 : 1); return m ? (broken(c) ? 0.9 : 0.6 + 0.15 * m.length) : 0; }, { fx: 'sound.mark' });

const fanyin = active(S, 'zy.fanyin', '泛音', ['双弹', '走音'], 20, 9, ['music'],
  (lv) => (lv === 3 ? `轻触即离，天籁：下一首曲威力 ×${FANYIN[2]}，并在 1.2 秒后以四成五的力道自己再响一遍。` : `轻触即离：10 秒内下一首曲威力 ×${v(lv, FANYIN)}${lv === 2 ? '，立得 6 点劲' : ''}。${lv === 4 ? '故意走了音，它听得东倒西歪：那首曲另伤架势 8、醉 2 层。' : ''}`),
  (c, lv) => { c.buff(lv === 3 ? 'zy.fanyin2' : 'zy.fanyin', '泛音', 10); if (lv === 2) c.jin(6); c.damage(0.4, 'zy.fanyin', { tags: [S, 'skill'] }); c.fx('sound.ring', 0.7); },
  (c) => (c.buffStacks('zy.fanyin') || c.buffStacks('zy.fanyin2') ? 0 : c.s.notes.length >= 1 ? 0.7 : 0.45), { fx: 'sound.ring' });

const raoliang = active(S, 'zy.raoliang', '余音绕梁', ['三日', '翻新'], 35, 14, ['music'],
  (lv) => (lv === 3 ? '余音绕梁，三日不绝：上一首曲每隔 2 秒再响一次，共三次，各三成八。' : lv === 4 ? '旧曲翻新：把最近两首不同的曲叠在一起再奏，各六成五。先奏什么，全看你会不会配。' : `上一首曲再响一遍，威力 ${v(lv, [80, 100])}%。`),
  (c, lv) => { const a = lastSong(c); if (!a) return false; if (lv === 3) { for (let i = 0; i < 3; i++) c.after(0.1 + 2 * i, (k) => echo(k, a, 0.38)); } else { echo(c, a, v(lv, [0.8, 1, 0, 0.65])); const b = lastSong(c, 1); if (lv === 4 && b) c.after(0.5, (k) => echo(k, b, 0.65)); } add(c, 'yun', 1); c.fx('sound.chain', 1); },
  (c) => { const a = lastSong(c); return !a ? 0 : a === 'rainyday' ? (hpf(c) < 0.6 ? 0.8 : 0.1) : a === 'deepbreath' ? 0.15 : broken(c) ? 0.95 : ['lastcall', 'headbanger', 'longroad', 'standingovation', 'divebomb', 'callresponse'].includes(a) ? 0.8 : 0.45; }, { fx: 'sound.chain' });

const shimian = active(S, 'zy.shimian', '十面埋伏', ['楚歌', '急弦'], 35, 14, ['music', 'damage'],
  (lv) => `${v(lv, [7, 8, 8, 10])} 秒内，你手上每落一个音就是一支伏兵：伤 ${v(lv, [0.08, 0.1, 0.08, 0.09])}、架势 0.6。`
    + (lv === 3 ? '四面皆楚歌：每四个音让它惧 1 层、虚 1 层。' : lv === 4 ? '弦越急越来劲：每个音再得 0.8 点劲，时间更长。' : ''),
  (c, lv) => { c.buff('zy.shimian', '十面埋伏', v(lv, [7, 8, 8, 10])); c.damage(0.7, 'zy.shimian', { tags: [S, 'skill'] }); c.fx('sound.field', 1); },
  (c) => (c.buffStacks('zy.shimian') || isTech(moving(c), 'still') ? 0 : broken(c) ? 0.8 : 0.55), { fx: 'sound.field' });

const mimi = active(S, 'zy.mimi', '靡靡之音', ['安魂', '魔音'], 50, 22, ['music', 'control'],
  (lv) => `桑间濮上之音，听了骨头发软：当下的招作罢，醉 ${v(lv, [4, 5, 5, 5])} 层、缚 3 层，伤 ${v(lv, [2.6, 3.3, 2.2, 4])}。`
    + (lv === 3 ? '自己也听进去了：弦韧 +10，6 秒内失手的伤减半。' : lv === 4 ? '一念之差就成了魔音：伤更高，另惧 3 层，它会发狂乱窜。' : ''),
  (c, lv) => { if (moving(c)) c.interrupt('cancel'); c.status('drunk', v(lv, [4, 5, 5, 5])); c.status('snare', 3); c.damage(v(lv, [2.6, 3.3, 2.2, 4]), 'zy.mimi', { tags: [S, 'skill'], crit: 'roll' }); if (lv === 3) { c.heal(10); c.buff('zy.anhun', '安魂', 6); } if (lv === 4) c.status('fear', 3); c.fx('ink.field', 1.2); },
  (c) => (broken(c) ? 0.25 : has(moving(c), 'heavy', 'tow') ? 0.95 : lvOf(c, 'zy.mimi') === 3 && hpf(c) < 0.55 ? 0.85 : 0.4), { fx: 'ink.field' });

const juexiang = ultimate(S, 'zy.juexiang', '广陵绝响', 80, 45, ['music'],
  (lv) => `此曲一出，后世再无。立刻奏响广陵散（不伤自己的弦），${v(lv, [9, 12])} 秒内每成一曲，都以四成力道再响一遍；落音时另伤 0.07。`,
  (c, lv) => { c.buff('zy.juexiang', '广陵绝响', v(lv, [9, 12])); c.damage(3.2, 'zy.juexiang', { tags: [S, 'ult', 'song'], crit: 'roll' }); add(c, 'yun', 3); c.time(0.45, 0.6); c.fx('sound.field', 2.2); },
  (c) => (broken(c) ? 0.9 : 0.55), 'sound.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'zy.yiqu', '以曲代解', (lv) => `替代解：它${lv > 1 ? '前兆或' : ''}发动时你恰好奏成一曲，不管什么招，都算完美拆解。${lv > 1 ? '拆完再得 6 点劲。' : ''}每 ${v(lv, [12, 8])} 秒一次。`, {
    tags: ['alt'], bot: { notes: [[4, 2, 3], [0, 1, 3]] },
    hooks: { song(c, e, lv) { const m = moving(c); if (e.echo || !m || m.grade || (lv < 2 && m.phase !== 'act') || c.s.t < (c.mem.cd ?? 0)) return; if (c.interrupt('counter', 'perfect')) { c.mem.cd = c.s.t + v(lv, [12, 8]); if (lv > 1) c.jin(6); c.fx('sound.shield', 1); } } },
  }),
  passive(S, 'zy.zhifa', '指法', (lv) => `所有曲的威力 +${pct(v(lv, [0.07, 0.13]))}。吟、猱、绰、注，练到手指起泡。`, {}),
  passive(S, 'zy.miyin', '神奇秘谱', (lv) => `习得长曲：渔樵问答${lv > 1 ? '、鸥鹭忘机' : ''}。`, { bot: { notes: [[0, 2, 0, 2, 4]] } }),
  passive(S, 'zy.quburikou', '曲不离口', (lv) => `同一首曲重奏的疲劳恢复得更快，从 ${FATIGUE} 秒缩到 ${v(lv, [6, 4.5])} 秒；成曲时得 ${v(lv, [1, 2])} 点劲。`, { hooks: { song(c, e, lv) { if (!e.echo) c.jin(v(lv, [1, 2])); } } }),
  passive(S, 'zy.zhengyin', '正音', (lv) => `耳朵准：判定窗口 +${pct(v(lv, [0.07, 0.12]))}；定音、合拍一类带音律的招，拆中多伤架势 ${v(lv, [5, 9])}。`, {
    mods: (lv) => ({ window: { mul: 1 + v(lv, [0.07, 0.12]) } }), hooks: { counter(c, e, lv) { if ((e.move.tags ?? []).includes('music')) c.posture(v(lv, [5, 9]), 'zy.zhengyin'); } },
  }),
  passive(S, 'zy.heming', '和鸣', (lv) => `与上一首不同的曲，追加伤 ${v(lv, [0.12, 0.21])}、架势 ${v(lv, [1, 2])}；连着三首都不同，再加倍。`, {
    hooks: { song(c, e, lv) { if (e.echo) return; const h = c.loadout.songs.findIndex((s) => s.id === e.id) + 1, a = c.mem.a ?? 0, b = c.mem.b ?? 0; c.mem.b = a; c.mem.a = h; if (!a || h === a) return; const k = b && b !== h && b !== a ? 2 : 1; c.damage(v(lv, [0.12, 0.21]) * k, 'zy.heming', { tags: [S, 'song'] }); if (!broken(c)) c.posture(v(lv, [1, 2]) * k, 'zy.heming'); } },
  }),
  passive(S, 'zy.yiyin', '太古遗音', (lv) => `习得长曲：胡笳十八拍${lv > 1 ? '、神人畅' : ''}。`, { bot: { notes: [[2, 1, 2, 1, 3, 3]] } }),
  passive(S, 'zy.xianwai', '弦外之音', (lv) => `以徵收尾的曲追加伤 ${v(lv, [0.13, 0.22])}；以羽收尾的曲回 ${v(lv, [0.7, 1.2])} 弦韧。`, {
    hooks: { song(c, e, lv) { if (e.echo) return; const s = c.loadout.songs.find((q) => q.id === e.id); if (!s) return; if (s.seq[s.seq.length - 1] === 3) c.damage(v(lv, [0.13, 0.22]), 'zy.xianwai', { tags: [S, 'song'] }); else c.heal(v(lv, [0.7, 1.2])); } },
  }),
  passive(S, 'zy.sandie', '三叠', (lv) => `余韵攒满 5 层时，下一首曲以 ${pct(v(lv, [0.45, 0.75]))} 的力道自动叠奏一遍，余韵减 3 层。`, {
    hooks: { song(c, e, lv) { if (e.echo || res(c, 'yun') < 5) return; spend(c, 'yun', 3); c.after(0.7, (k) => echo(k, e.id, v(lv, [0.45, 0.75]))); } },
  }),
];

const heart = passive(S, 'zy.heart', '高山流水', () => '子期不在，海也算知音：每成一曲，1.5 秒后余韵自己再奏一遍，威力五成五。', {
  tags: ['heart'], max: 1, bot: { notes: [[0, 1, 3], [4, 2, 3], [0, 1, 2, 3, 4]] },
  hooks: { song(c, e) { if (!e.echo) c.after(1.5, (k) => { echo(k, e.id, 0.55); k.fx('sound.chain', 0.8); }); } },
});

export const REMIX = pack(S, {
  name: '知音', motto: '洋洋乎若江河。', color: '#b3823f', ink: '#3a2610',
  desc: '收是宫、放是商、倾是角、顿是徵、静是羽。溜鱼的手法顺着曲式来，曲就响了。会作曲的人，一条鱼能钓出一整套琴谱。',
  like: ['rhythm', 'tune', 'doubt'], hate: ['still', 'hoist'],
  fear: '放电、听音逼你停手；扎底的逼你一直抬竿，曲子不成调。爱唱的鱼最好，那叫合奏。',
  routes: [
    { name: '百曲', text: '短曲换着奏，和鸣、弦外之音、曲不离口，手上没有一个音是浪费的。', core: ['zy.heming', 'zy.xianwai', 'zy.quburikou', 'zy.shimian'] },
    { name: '长歌', text: '太古遗音与神奇秘谱，移宫一步补满两音，泛音双弹，余音绕梁三日不绝。', core: ['zy.yiyin', 'zy.miyin', 'zy.tiaozhen', 'zy.raoliang'] },
    { name: '绝响', text: '心法加三叠加绝技，一曲三响。先奏什么，整片海听你的。', core: ['zy.heart', 'zy.sandie', 'zy.juexiang'] },
  ],
}, core, [tiaozhen, fanyin, raoliang, shimian, mimi], passives, heart, juexiang);
