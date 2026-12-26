// 双修共鸣 28 组：任意两派各投 8 点可用，各投 16 点升二阶，全身只能装一个。
// 每组都把两派的资源拧到一起，而不是各加各的。
import type { FightCtx, Hooks, Passive, StatMods } from '../sim/fight/api';
import type { SchoolId } from '../core/types';
import { SCHOOLS } from '../core/types';
import { add, broken, every, fighting, icd, inRed, pct, res, spend, v, whole, windAlong } from './schools/_kit';
import type { ResId } from './schools/_kit';
import { bolt } from './schools/jinglei';
import { frozen } from './schools/shuangtian';
import { giving } from './schools/liushui';
import { clans, sic } from './schools/bailin';
import { gadgetsOn } from './schools/tiangong';
import { missing } from './schools/zhiyin';
import { echo, lastSong } from './songs';

const B: Passive[] = [];
const bond = (a: SchoolId, b: SchoolId, name: string, desc: (lv: number) => string, hooks: Hooks, mods?: (lv: number) => StatMods) => { B.push({ id: bondId(a, b), name, school: [a, b], max: 2, tags: ['bond'], desc, hooks, mods }); };
export const bondId = (a: SchoolId, b: SchoolId) => { const [x, y] = SCHOOLS.indexOf(a) < SCHOOLS.indexOf(b) ? [a, b] : [b, a]; return `bond.${x}.${y}`; };
const D = (c: FightCtx, d: number, id: string, tags: string[] = []) => c.damage(d, 'bond.' + id, { tags: ['bond', ...tags] });
const P = (c: FightCtx, d: number, id: string) => { if (!broken(c)) c.posture(d, 'bond.' + id); };
/** 资源净流出的量：两次之间减少了多少 */
const drained = (c: FightCtx, id: ResId) => { const now = res(c, id), was = c.mem['r' + id] ?? now; c.mem['r' + id] = now; return Math.max(0, was - now); };
const isGad = (t: string[]) => t.includes('gadget') && !t.includes('ult');

bond('bengshan', 'liushui', '山高水长', (lv) => `山把水逼高，水替山卸力。放线时每 0.5 秒把 1 层崩劲化作 ${v(lv, [8, 12])} 点潮、伤 ${v(lv, [0.3, 0.45])}；潮涌回去时，每 20 点又垒回 1 层崩劲。`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) { if (res(c, 'beng') >= 1 && every(c, 'g', dt, 0.5)) { spend(c, 'beng', 1); add(c, 'chao', v(lv, [8, 12])); D(c, v(lv, [0.3, 0.45]), 'shanshui'); } drained(c, 'chao'); } else { const k = whole(c, 'b', drained(c, 'chao') / 20); if (k) add(c, 'beng', k); } },
});
bond('bengshan', 'jinglei', '山崩雷动', (lv) => `在满区顿竿，震落 1 层崩劲，化作 ${v(lv, [2, 3])} 层电荷和一道小雷（伤 ${v(lv, [0.48, 0.76])}）。每 1 秒至多一次。`, {
  strike(c, _e, lv) { if ((inRed(c) || broken(c)) && res(c, 'beng') >= 1 && icd(c, 's', 1)) { spend(c, 'beng', 1); c.status('charge', v(lv, [2, 3])); D(c, v(lv, [0.48, 0.76]), 'benglei', ['thunder']); c.fx('thunder.burst', 0.5); } },
});
bond('bengshan', 'shuangtian', '冰川', (lv) => `弦越紧，寒走得越快：满区每 ${v(lv, [1.5, 1.1])} 秒添 1 层寒。冻住的一刻，崩劲整个压上去，每层伤 ${v(lv, [0.22, 0.34])}、架势 ${v(lv, [0.8, 1.2])}，崩劲留一半。`, {
  tick(c, dt, lv) { if (inRed(c) && fighting(c) && every(c, 'c', dt, v(lv, [1.5, 1.1]))) c.status('chill', 1); },
  frozen(c, lv) { const n = res(c, 'beng'); if (n < 1) return; spend(c, 'beng', n / 2); D(c, n * v(lv, [0.22, 0.34]), 'bingchuan', ['ice']); P(c, n * v(lv, [0.8, 1.2]), 'bingchuan'); c.fx('ice.shatter', 1.4); },
});
bond('bengshan', 'bailin', '驱虎吞狼', (lv) => `弦在满区时，役鱼跟着红了眼：出手时再撕下伤 ${v(lv, [0.22, 0.36])}，并攒 0.5 层崩劲（隔 0.5 秒）。绷着弦的力气它们也分担，满区耗弦 -${pct(v(lv, [0.12, 0.2]))}。`, {
  companion(c, _e, lv) { if ((inRed(c) || broken(c)) && icd(c, 'q', 0.5)) { D(c, v(lv, [0.22, 0.36]), 'quhu', ['companion']); add(c, 'beng', 0.5); } },
}, (lv) => ({ redCost: { mul: 1 - v(lv, [0.12, 0.2]) } }));
bond('bengshan', 'chengfeng', '山雨欲来', (lv) => `弦鸣引风：满区每秒攒 ${v(lv, [4, 6])} 点风势。风势过 80 时山雨骤至，耗 40 点，伤 ${v(lv, [0.9, 1.4])}、架势 ${v(lv, [4, 7])}、崩劲 +3。`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (inRed(c)) add(c, 'feng', v(lv, [4, 6]) * dt); if (res(c, 'feng') >= 80 && icd(c, 'y', 6)) { spend(c, 'feng', 40); D(c, v(lv, [0.9, 1.4]), 'shanyu', ['wind']); P(c, v(lv, [4, 7]), 'shanyu'); add(c, 'beng', 3); c.fx('wind.rain', 1); } },
});
bond('bengshan', 'tiangong', '开山炮', (lv) => `在满区用机关，火药压得更实：每层崩劲让它多伤 ${v(lv, [0.06, 0.095])}，并垒 2 层崩劲。`, {
  skill(c, e, lv) { if (isGad(e.tags) && (inRed(c) || broken(c))) { D(c, 0.2 + res(c, 'beng') * v(lv, [0.06, 0.095]), 'kaishan', ['gadget']); add(c, 'beng', 2); c.fx('fire.burst', 0.8); } },
});
bond('bengshan', 'zhiyin', '黄钟大吕', (lv) => `满弦之音最洪亮：在满区成曲，耗 2 层崩劲，那首曲以 ${pct(v(lv, [0.4, 0.6]))} 的力道再震一遍。成曲时崩劲 +1。`, {
  song(c, e, lv) { if (e.echo) return; add(c, 'beng', 1); if ((inRed(c) || broken(c)) && res(c, 'beng') >= 2) { spend(c, 'beng', 2); c.after(0.4, (k) => echo(k, e.id, v(lv, [0.4, 0.6]))); c.fx('iron.ring', 1); } },
});
bond('liushui', 'jinglei', '水引雷', (lv) => `雷走水路。拆招时若潮过 15 点，便耗 15 点把雷引进水里：伤 ${v(lv, [0.5, 0.8])}，并留下 ${v(lv, [3, 5])} 层电荷接着响。每顿一次竿得 1.5 点潮。`, {
  counter(c, _e, lv) { if (res(c, 'chao') >= 15) { spend(c, 'chao', 15); D(c, v(lv, [0.5, 0.8]), 'shuiyin', ['thunder']); c.after(0.35, (k) => k.status('charge', v(lv, [3, 5]))); c.fx('thunder.trail', 1); } }, strike(c) { if (icd(c, 's', 0.5)) add(c, 'chao', 1.5); },
});
bond('liushui', 'shuangtian', '冰消', (lv) => `冰消为水，水冷成冰。放线时每 0.5 秒化开 1 层寒，变成 ${v(lv, [6, 9])} 点潮、伤 ${v(lv, [0.16, 0.26])}；潮过半时收线，每 ${v(lv, [2, 1.4])} 秒又凝 1 层寒。`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) { if (c.stacks('chill') > 0 && every(c, 'm', dt, 0.5)) { c.consume('chill', 1); add(c, 'chao', v(lv, [6, 9])); D(c, v(lv, [0.16, 0.26]), 'bingxiao', ['ice']); c.fx('water.trail', 0.4); } } else if (c.input.reel && res(c, 'chao') >= 50 && every(c, 'n', dt, v(lv, [2, 1.4]))) c.status('chill', 1); },
  frozen(c, lv) { add(c, 'chao', v(lv, [12, 20])); },
});
bond('liushui', 'bailin', '如鱼得水', (lv) => `水够深，鱼才活泛：潮过 30 点时役鱼强度 +${pct(v(lv, [0.2, 0.34]))}；役鱼每出手一次，带起 ${v(lv, [2.5, 4])} 点潮。`, {
  companion(c, _e, lv) { add(c, 'chao', v(lv, [2.5, 4])); }, tick(c, _d, lv) { if (res(c, 'chao') >= 30 && icd(c, 't', 0.9)) c.buff('bond.deshui', '如鱼得水', 1.2, { mods: { companion: { mul: 1 + v(lv, [0.2, 0.34]) } } }); },
});
bond('liushui', 'chengfeng', '风生水起', (lv) => `放线时风从水上来，每秒攒 ${v(lv, [6, 10])} 点风势；顺风倾竿时潮从风里来，每秒攒 ${v(lv, [1.6, 2.6])} 点潮。风势与潮都过四成，伤害 +${pct(v(lv, [0.14, 0.24]))}。`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) add(c, 'feng', v(lv, [6, 10]) * dt); if (windAlong(c) > 0.3) add(c, 'chao', v(lv, [1.6, 2.6]) * dt); }, modDamage(c, d, lv) { if (res(c, 'feng') >= 40 && res(c, 'chao') >= 40) d.inc += v(lv, [0.14, 0.24]); },
});
bond('liushui', 'tiangong', '水碓', (lv) => `潮水推着轮子转：每涌走 ${v(lv, [60, 42])} 点潮，各件机关补 1 次。用一次机关，激起 ${v(lv, [8, 12])} 点潮、伤 ${v(lv, [0.12, 0.2])}。`, {
  tick(c, _d, lv) { const k = whole(c, 'w', drained(c, 'chao') / v(lv, [60, 42])); if (k) { c.charge('gadget', k); c.fx('wood.ring', 0.6); } }, skill(c, e, lv) { if (isGad(e.tags)) { add(c, 'chao', v(lv, [8, 12])); D(c, v(lv, [0.12, 0.2]), 'shuidui', ['gadget']); } },
});
bond('liushui', 'zhiyin', '曲水流觞', (lv) => `曲成则水至，得 ${v(lv, [8, 12])} 点潮。潮过 40 时成曲，酒杯顺水漂到它嘴边：耗 15 点潮，伤 ${v(lv, [0.6, 0.95])}、醉 1 层、拉近 2 米。`, {
  song(c, e, lv) { if (e.echo) return; if (res(c, 'chao') >= 40) { spend(c, 'chao', 15); D(c, v(lv, [0.6, 0.95]), 'liushang', ['song']); c.status('drunk', 1); c.pull(2); c.fx('water.ring', 1); } add(c, 'chao', v(lv, [8, 12])); },
});
bond('jinglei', 'shuangtian', '冬雷震震', (lv) => `冬雷震震，夏雨雪。冻住它的一刻，身上电荷当场引爆，每层伤 ${v(lv, [0.32, 0.46])}，并重新带上 ${v(lv, [5, 7])} 层。拆招引爆时，添 1 层寒。`, {
  frozen(c, lv) { const n = c.consume('charge'); if (n) bolt(c, n * v(lv, [0.32, 0.46]), n * 0.6, 'bond.donglei', ['bond'], 1.2); c.status('charge', v(lv, [5, 7])); }, counter(c) { c.status('chill', 1); },
});
bond('jinglei', 'bailin', '雷公点将', (lv) => `役鱼每出手一次，牙上带电，添 ${v(lv, [0.45, 0.7])} 层电荷。拆招引爆时，雷声就是号令：${v(lv, [1, 2])} 条役鱼立刻出手。`, {
  companion(c, _e, lv) { const k = whole(c, 'z', v(lv, [0.45, 0.7])); if (k) c.status('charge', k); }, counter(c, _e, lv) { sic(c, v(lv, [1, 2])); c.fx('thunder.chain', 0.7); },
});
bond('jinglei', 'chengfeng', '风雷益', (lv) => `损上益下，其道大光。风势过半时顿竿多添 ${v(lv, [0.4, 0.7])} 层电荷；每拆一招风势 +8；风势过 90 时拆招，耗去一半唤一道风雷，伤 ${v(lv, [1.5, 2.3])}、架势 5。`, {
  strike(c, _e, lv) { if (res(c, 'feng') >= 50 && icd(c, 's', 0.6)) { const k = whole(c, 'z', v(lv, [0.4, 0.7])); if (k) c.status('charge', k); } },
  counter(c, _e, lv) { if (add(c, 'feng', 8) >= 90) { spend(c, 'feng', 45); bolt(c, v(lv, [1.5, 2.3]), 5, 'bond.fenglei', ['bond'], 1.4); } },
});
bond('jinglei', 'tiangong', '引信', (lv) => `电荷就是引信：用机关时烧掉至多 6 层，每层让它多伤 ${v(lv, [0.2, 0.31])}。在场的机关一直漏电，每 ${v(lv, [3, 2])} 秒给它添 1 层电荷。`, {
  skill(c, e, lv) { if (!isGad(e.tags)) return; const n = c.consume('charge', 6); if (n) { D(c, n * v(lv, [0.2, 0.31]), 'yinxin', ['gadget', 'thunder']); c.fx('fire.burst', 0.8); } }, tick(c, dt, lv) { if (fighting(c) && gadgetsOn(c).length && every(c, 'l', dt, v(lv, [3, 2]))) c.status('charge', 1); },
});
bond('jinglei', 'zhiyin', '瓦釜雷鸣', (lv) => `曲里每有一个徵音，就滚过一声闷雷，伤 ${v(lv, [0.2, 0.34])}，添 ${v(lv, [1.5, 2.5])} 层电荷。拆招引爆时，上一首曲以 ${pct(v(lv, [0.42, 0.62]))} 的力道跟着响，每 5 秒一次。`, {
  song(c, e, lv) { if (e.echo) return; const n = (c.loadout.songs.find((s) => s.id === e.id)?.seq ?? []).filter((x) => x === 3).length, k = whole(c, 'z', n * v(lv, [1.5, 2.5])); if (n) D(c, n * v(lv, [0.2, 0.34]), 'wafu', ['thunder', 'music']); if (k) c.status('charge', k); },
  counter(c, _e, lv) { const s = lastSong(c); if (s && icd(c, 'e', 5)) c.after(0.3, (k) => echo(k, s, v(lv, [0.42, 0.62]))); },
});
bond('shuangtian', 'bailin', '冰下有鱼', (lv) => `冰面下不止它一条。役鱼每出手 ${v(lv, [3, 2])} 次添 1 层寒；冻住它的一刻，全体齐上，冻着时咬上去多伤 ${v(lv, [0.24, 0.38])}（隔 0.5 秒）。`, {
  companion(c, _e, lv) { if (frozen(c) && icd(c, 'q', 0.5)) D(c, v(lv, [0.24, 0.38]), 'bingxia', ['companion']); if (whole(c, 'n', 1 / v(lv, [3, 2]))) c.status('chill', 1); }, frozen(c) { c.order('all', 'bite'); c.fx('spirit.burst', 1); },
});
bond('shuangtian', 'chengfeng', '朔风', (lv) => `北风卷地。风势过四成时，每 ${v(lv, [1.9, 1.3])} 秒吹去 1 层寒；冻住它时风势 +${v(lv, [15, 25])}，冰碴子跟着风再刮一遍，伤 ${v(lv, [1.8, 2.8])}。`, {
  tick(c, dt, lv) { if (fighting(c) && res(c, 'feng') >= 40 && every(c, 'c', dt, v(lv, [1.9, 1.3]))) c.status('chill', 1); }, frozen(c, lv) { add(c, 'feng', v(lv, [15, 25])); D(c, v(lv, [1.8, 2.8]), 'shuofeng', ['ice', 'wind']); c.fx('wind.rain', 1); },
});
bond('shuangtian', 'tiangong', '凿冰', (lv) => `冰上架炮，稳得很。它身上有寒时用机关，每层寒多伤 ${v(lv, [0.07, 0.1])}（冻住算 12 层），并再添 ${v(lv, [1, 2])} 层寒。`, {
  skill(c, e, lv) { if (!isGad(e.tags)) return; const n = frozen(c) ? 12 : c.stacks('chill'); if (n) D(c, n * v(lv, [0.07, 0.1]), 'zaobing', ['gadget', 'ice']); c.status('chill', v(lv, [1, 2])); },
});
bond('shuangtian', 'zhiyin', '阳春白雪', (lv) => `曲高和寡，唯雪能和。每成一曲添 ${v(lv, [1, 2])} 层寒；它冻着时成曲，那首曲以 ${pct(v(lv, [0.5, 0.75]))} 的力道再响一遍。`, {
  song(c, e, lv) { if (e.echo) return; if (frozen(c)) c.after(0.4, (k) => echo(k, e.id, v(lv, [0.5, 0.75]))); else c.status('chill', v(lv, [1, 2])); }, frozen(c, lv) { const s = lastSong(c); if (s) c.after(0.3, (k) => echo(k, s, v(lv, [0.3, 0.45]))); },
});
bond('bailin', 'chengfeng', '鱼雁相随', (lv) => `役鱼每出手一次，风势 +${v(lv, [2.5, 4])}；风势过 85 时，鱼群乘风一跃，全体出手并各带伤 ${v(lv, [0.3, 0.45])}，耗 35 点风势。`, {
  companion(c, _e, lv) { if (c.depth <= 1) add(c, 'feng', v(lv, [2.5, 4])); }, tick(c, _d, lv) { if (fighting(c) && res(c, 'feng') >= 85 && icd(c, 'a', 5)) { spend(c, 'feng', 35); c.order('all', 'bite'); D(c, v(lv, [0.3, 0.45]) * Math.min(5, c.s.companions.length), 'yuyan', ['companion', 'wind']); c.fx('wind.chain', 1); } },
});
bond('bailin', 'tiangong', '木鱼', (lv) => `机关也算役鱼。场上有机关时，每 ${v(lv, [4.5, 3.2])} 秒它就「咚」一声，伤 ${v(lv, [0.45, 0.65])}、默契 +1；你每用一次机关，也有一条役鱼跟着出手。敲着敲着，心就静了。`, {
  tick(c, dt, lv) { if (fighting(c) && gadgetsOn(c).length && every(c, 'k', dt, v(lv, [4.5, 3.2]))) { D(c, v(lv, [0.45, 0.65]), 'muyu', ['companion', 'gadget']); add(c, 'mo', 1); c.fx('wood.ring', 0.6); } }, skill(c, e) { if (isGad(e.tags)) sic(c, 1); },
});
bond('bailin', 'zhiyin', '游鱼出听', (lv) => `瓠巴鼓瑟，游鱼出听。每成一曲，${v(lv, [1, 2])} 条役鱼听得入神，跟着出手；场上每多一种族类，你的曲再多伤 ${v(lv, [0.12, 0.19])}。`, {
  song(c, e, lv) { if (e.echo) return; sic(c, v(lv, [1, 2])); D(c, 0.1 + clans(c) * v(lv, [0.12, 0.19]), 'chuting', ['song', 'companion']); },
});
bond('chengfeng', 'tiangong', '木牛流马', (lv) => `风推着机关走。每攒 ${v(lv, [70, 50])} 点风势，各件机关补 1 次；风势过半时用机关，多伤 ${v(lv, [0.35, 0.55])}。`, {
  tick(c, _d, lv) { const now = res(c, 'feng'), g = Math.max(0, now - (c.mem.f ?? now)); c.mem.f = now; const k = whole(c, 'm', g / v(lv, [70, 50])); if (k) c.charge('gadget', k); }, skill(c, e, lv) { if (isGad(e.tags) && res(c, 'feng') >= 50) { D(c, v(lv, [0.35, 0.55]), 'liuma', ['gadget', 'wind']); c.fx('wood.trail', 0.6); } },
});
bond('chengfeng', 'zhiyin', '风入松', (lv) => `风过松林，自成曲调。成曲时风势 +${v(lv, [7, 11])}；风势过半时成曲，松涛应和，伤 ${v(lv, [0.5, 0.8])}、拉近 1.5 米。`, {
  song(c, e, lv) { if (e.echo) return; if (add(c, 'feng', v(lv, [7, 11])) >= 50) { D(c, v(lv, [0.5, 0.8]), 'rusong', ['song', 'wind']); c.pull(1.5); c.fx('wind.ring', 0.8); } },
});
bond('tiangong', 'zhiyin', '编钟', (lv) => `每件机关都调过音。每成 ${v(lv, [3, 2])} 首曲，各件机关补 1 次；每用一次机关，它替你敲响曲子里的下一个音，另伤 ${v(lv, [0.28, 0.45])}。`, {
  song(c, e, lv) { if (e.echo) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= v(lv, [3, 2])) { c.mem.n = 0; c.charge('gadget', 1); c.fx('gold.ring', 0.6); } },
  skill(c, e, lv) { if (!isGad(e.tags)) return; D(c, v(lv, [0.28, 0.45]), 'bianzhong', ['gadget', 'song']); const m = missing(c, 5); c.note(m ? m[0]! : 3); },
});
export const BONDS = B;
export const BOND_NEED = [8, 16] as const;
