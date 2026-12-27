// 成就：记的是「有意思的一次」，不是「重复了多少遍」。catch 类在每竿结算时判，其余在任何状态变化后判。
// 名字像歌名或梗，条件一句话说清：照着做就能拿到。
import type { EnvState, RegionId, Species } from '../core/types';
import type { FightResult, FishInstance } from '../sim/fight/api';
import type { Save } from '../sim/progress/api';
import { CHAINS } from './chains';
import { HOME } from './home';
import { AGAIN, NAMED, NAMED_REGIONS, namedIn } from './named';
import { REGION_LIST } from './regions';
export interface AchCatch { r: FightResult; f: FishInstance; sp: Species; region: RegionId; zone?: string; env: EnvState; landed: boolean; gear: number }
export interface AchEnv { s: Save; n: (k: string) => number; /** 该鱼种精通 0..5 */ rank: (sp: string) => number; sp: (id: string) => Species | undefined }
export interface AchDef { id: string; name: string; desc: string; hide?: boolean; /** 立起这面旗之前，单子上不列它 */ after?: string; pearl?: number; caught?: (c: AchCatch, e: AchEnv) => boolean; state?: (e: AchEnv) => boolean }
const K = (id: string, name: string, desc: string, caught: AchDef['caught'], pearl?: number, hide?: boolean): AchDef => ({ id, name, desc, caught, pearl, hide });
const S = (id: string, name: string, desc: string, state: AchDef['state'], pearl?: number, hide?: boolean): AchDef => ({ id, name, desc, state, pearl, hide });
const N = (id: string, name: string, desc: string, state: AchDef['state'], pearl?: number): AchDef => ({ id, name, desc, state, pearl, after: 'named_open' });
const dexN = (e: AchEnv) => Object.values(e.s.dex).filter((d) => d.n > 0).length;
const land = (f: (c: AchCatch, e: AchEnv) => boolean) => (c: AchCatch, e: AchEnv) => c.landed && f(c, e);
const quality = (c: AchCatch) => c.r.links[c.r.links.length - 1]?.quality ?? c.r.quality;
const techDone = (c: AchCatch, t: string) => { const x = c.r.techs[t as keyof typeof c.r.techs]; return x ? x.perfect + x.good : 0; };

export const ACHIEVEMENTS: AchDef[] = [
  // ── 头几天 ──
  K('first', 'Hello, World', 'Land your first fish.', land(() => true)),
  K('snap1', 'Oh, Snap', 'Snap your line for the first time.', (c) => c.r.outcome === 'snapped'),
  K('letgo', 'Not Today', "See who's biting, hold back your Strike, and let it leave.", (c) => c.r.outcome === 'left'),
  K('early', 'Wait for It', 'Strike before the fish has even bitten.', (c) => c.r.outcome === 'spooked', undefined, true),
  K('barehand', 'Unplugged', "Land a fish of your gear's Tier or higher without using a skill.", land((c) => !Object.values(c.r.casts).some((v) => v > 0) && c.f.pow >= c.gear - 0.25)),
  K('perfect1', 'Flawless', 'Get at least 5 PERFECTs in one fight, and nothing but PERFECTs.', land((c) => c.r.perfects >= 5 && !c.r.goods && !c.r.misses), 1),
  K('nohurt', 'Not a Scratch', 'Land a Tier 3 or higher fish without losing any Line.', land((c) => c.f.tier >= 3 && c.r.minLineHp >= c.r.end.hpMax - 0.5)),
  K('brink', 'Hanging by a Thread', 'Land a Tier 3 or higher fish after your Line drops to 5% or less.', land((c) => c.f.tier >= 3 && c.r.minLineHp <= c.r.end.hpMax * 0.05), 1),
  K('fast', 'Speedrun', 'Land a Tier 5 or higher fish within 40 seconds.', land((c) => c.f.tier >= 5 && c.r.time <= 40)),
  K('long', 'Extended Version', 'Fight one fish for more than 10 minutes, and win.', land((c) => c.r.time >= 600)),
  // ── 手上的功夫 ──
  K('prophet', 'Saw That Coming', 'Get CALLED IT! 6 times in one fight.', land((c) => c.r.earlies >= 6), 1),
  K('strings', 'By Heart', 'Answer every move in 3 combos in one fight.', land((c) => c.r.strings >= 3)),
  K('combo30', 'On a Roll', 'Answer 30 moves in a row without a miss.', (c) => c.r.maxCombo >= 30, 2),
  K('breaks', 'Broken Record', 'BREAK the same fish 5 times in one fight.', land((c) => c.r.breaks >= 5)),
  K('onebreak', 'One and Done', 'Land a Tier 5 or higher fish with exactly one BREAK.', land((c) => c.f.tier >= 5 && c.r.breaks === 1)),
  K('nobreak', "Let's Talk About It", 'Land a Tier 5 or higher fish without a single BREAK.', land((c) => c.f.tier >= 5 && c.r.breaks === 0)),
  K('still', 'Professional Nothing-Doer', 'Answer with Wait 4 times in one fight.', land((c) => techDone(c, 'still') >= 4)),
  K('rhythm', 'Sing Along', 'Get 3 PERFECT Beats in one fight.', land((c) => (c.r.techs.rhythm?.perfect ?? 0) >= 3)),
  K('track', 'Trust the String', 'Pick out the real fish 3 times in one fight, right on the first try.', land((c) => (c.r.techs.track?.perfect ?? 0) >= 3 && !(c.r.techs.track?.miss))),
  K('doubt', 'Nice Try', 'See through 3 Fake-outs in one fight without falling for any.', land((c) => techDone(c, 'doubt') >= 3 && !(c.r.techs.doubt?.miss))),
  K('steer', 'Smooth Sailing', 'Get dragged around at least twice in one fight without hitting a thing.', land((c) => techDone(c, 'steer') >= 2 && c.r.crashes === 0), 1),
  K('crash', 'Bumper Boats', 'Crash 6 times in one fight and land the fish anyway.', land((c) => c.r.crashes >= 6), undefined, true),
  K('songs', 'Solo Album', 'Play 8 Riffs in one fight.', land((c) => c.r.songs >= 8)),
  S('alltech', 'One-Person Band', 'Use all 16 techniques at least once.', (e) => Object.values(e.s.fam).filter((v) => (v ?? 0) > 0).length >= 16, 3),
  S('techmaster', 'Muscle Memory', 'Get the same technique right 300 times.', (e) => Object.values(e.s.fam).some((v) => (v ?? 0) >= 300), 1),
  // ── 以小博大，以大欺小 ──
  K('giantkill', 'Punching Up', 'Land a fish 2 Tiers above your gear.', land((c) => c.f.pow >= c.gear + 2), 2),
  K('tiny', 'Fun Size', "Land a Tier 7 or higher fish that's as small as its kind ever gets.", land((c) => c.f.tier >= 7 && c.f.len <= c.sp.len[0] * 1.05), undefined, true),
  K('big1', 'Wait, Did It Grow?', 'Land your first XXL fish.', land((c) => !!c.f.big)),
  K('gold1', 'Ooh, Shiny', 'Land your first Golden fish.', land((c) => !!c.f.gold), 1),
  K('goldbig', 'No Way', "Land a fish that's Golden and XXL at the same time.", land((c) => !!c.f.gold && !!c.f.big), 5, true),
  K('goldtiny', 'Fancy Snack', 'Land a Golden Sardine.', land((c) => !!c.f.gold && c.sp.id === 'sardine'), 1),
  K('m3', 'Longer Than You', 'Land a fish more than 3 m long.', land((c) => c.f.len >= 3)),
  K('m10', 'Longer Than the Boat', 'Land a fish more than 10 m long.', land((c) => c.f.len >= 10), 1),
  K('m100', 'Longer Than the Street', 'Bring in a fish more than 100 m long.', land((c) => c.f.len >= 100), 2),
  K('m1000', "Doesn't Fit on Screen", 'Bring in a fish more than 1,000 m long.', land((c) => c.f.len >= 1000), 3),
  K('ton', 'You Broke the Scale', 'Land a fish that weighs more than 1,000 kg.', land((c) => c.f.mass >= 1000)),
  // ── 脾气与交情 ──
  K('rival', 'Long Time No See', 'Land a fish with a Grudge.', land((c) => !!c.f.scar), 1),
  K('rival3', "Fourth Time's the Charm", 'Land a fish that has gotten away from you 3 times.', land((c) => (c.f.scar ?? 0) >= 3), 2),
  S('moods', 'Mood Swings', 'Land a Wild, a Jumpy, a Heavy, a Proud and a Sleepy fish.', (e) => ['lie', 'jing', 'chen', 'ao', 'juan'].every((m) => e.n('mood:' + m) > 0)),
  K('juan', 'Beaten by a Nap', 'Lose a Sleepy fish.', (c) => !c.landed && c.f.mood === 'juan' && c.r.outcome !== 'left', undefined, true),
  S('free10', 'Free as a Fish', 'Let go of 10 fish you could have sold.', (e) => e.n('freed') >= 10, 1),
  S('haima2', 'Slow Dance', 'Keep 2 Seahorses in your Aquarium, so each one has somebody to dance with.', (e) => e.s.pond.filter((f) => f.sp === 'seahorse').length >= 2, 1, true),
  // ── 食物链 ──
  S('chain5', 'Name That Chain', 'Make 5 chains that have a name.', (e) => e.s.chains.length >= 5, 1),
  S('chain15', 'Greatest Hits', 'Make 15 chains that have a name.', (e) => e.s.chains.length >= 15, 2),
  S('chainall', 'Top of the Food Chain', 'Make every chain that has a name.', (e) => e.s.chains.length >= CHAINS.length, 8),
  K('chainlose', "Should've Stopped at Three", 'Snap your line with 3 or more links already on the chain.', (c) => !c.landed && c.r.links.length >= 3, undefined, true),
  K('restraint', "Quit While You're Ahead", 'Stop a chain at 3 links, with every fish at Quality 80 or better.', land((c) => c.r.links.length === 3 && c.r.links.every((l) => l.quality >= 80)), 1),
  // ── 天时地利 ──
  K('storm', 'Thunder Buddies', 'Land a Tier 5 or higher fish in a storm.', land((c) => c.env.weather === 'storm' && c.f.tier >= 5)),
  K('dawn', 'Early Bird', 'Land a fish at Big Rib Pools, around sunrise.', land((c) => c.zone === 'q7')),
  K('secrets', 'Secret Menu', 'Land a fish in a secret spot.', land((c) => REGION_LIST.some((g) => g.zones.some((z) => z.id === c.zone && z.secret))), 1),
  S('allsecret', 'Back of the Map', 'Visit every secret spot in every sea.', (e) => REGION_LIST.flatMap((g) => g.zones.filter((z) => z.secret)).every((z) => e.s.flags['zone:' + z.id]), 4),
  K('mossback_before', 'He Can Hear You', 'Land a fish right next to Mossback while he was still an island.', land((c) => c.zone === 'y6'), undefined, true),
  S('bottle1', "You've Got Mail", 'Fish out a message in a bottle.', (e) => e.n('bottle') >= 1),
  S('bottle20', 'Inbox (20)', 'Fish out 20 messages in bottles.', (e) => e.n('bottle') >= 20, 2),
  S('north', 'The Compass Says Nope', 'Sail into The Hush.', (e) => e.s.unlocked.includes('hush') && !!e.s.flags['sea:hush'], 1),
  S('sky', 'Upstairs', 'Sail into Skysea.', (e) => !!e.s.flags['sea:skysea'], 2),
  // ── 归岛与生意 ──
  S('sell1', 'Cha-Ching', 'Sell a fish to Biscuit.', (e) => e.n('sold') >= 1),
  S('onebig', 'One Expensive Fish', 'Sell a single fish for 10,000 clams or more.', (e) => (e.s.records['bestsale'] ?? 0) >= 10000, 1),
  S('broke', 'Exact Change', 'Buy something and end up with exactly 0 clams.', (e) => e.n('spent') > 0 && e.s.coin === 0 && e.s.lv >= 5, 2, true),
  S('rich', 'The Cat Wants a Loan', 'Have 500,000 clams at once.', (e) => e.s.coin >= 500000, 2),
  S('build1', 'Fixer-Upper', 'Put up your first building on Backbeat.', (e) => Object.values(e.s.home).some((v) => v > 0)),
  S('build10', "Now It's a Town", 'Put up every building on Backbeat.', (e) => HOME.every((h) => (e.s.home[h.id] ?? 0) >= 1), 2),
  S('buildmax', 'Dream House', 'Upgrade every building on Backbeat to Level 5.', (e) => HOME.every((h) => (e.s.home[h.id] ?? 0) >= 5), 10),
  S('nap', 'Asleep at the Counter', "Leave Backbeat's earnings until there's no room for more.", (e) => e.n('dryfull') > 0, undefined, true),
  S('tea8', 'Drink the Menu', 'Try all 8 drinks at the Juice Bar.', (e) => e.n('teakinds') >= 8, 1),
  S('contract30', 'Gig Economy', 'Finish 30 Gigs.', (e) => e.n('contracts') >= 30, 2),
  S('ship3', 'Parking Problem', 'Own 3 boats.', (e) => e.s.ships.length >= 3, 1),
  S('weightless', 'Left It Blank', "Get the boat Tunde couldn't find a name for.", (e) => e.s.ships.includes('weightless'), 3),
  S('temper10', 'Turned Up to 10', 'Tune up a piece of gear to +10.', (e) => Object.values(e.s.gear).some((g) => g.plus >= 10), 2),
  S('reforge', "Can't Let Go", 'Rebuild the same piece of gear 3 Tiers higher.', (e) => e.n('forgemax') >= 3, 2),
  S('pond20', 'Better Than Me', 'Raise a Bandmate to Level 20.', (e) => e.s.pond.some((f) => f.lv >= 20), 2),
  // ── 图鉴 ──
  S('dex16', 'Page One', 'Discover 16 kinds of fish.', (e) => dexN(e) >= 16, 1),
  S('dex64', 'Halfway There', 'Discover 64 kinds of fish.', (e) => dexN(e) >= 64, 3),
  S('dex128', 'Total Fish Nerd', 'Discover 128 kinds of fish.', (e) => dexN(e) >= 128, 8),
  S('soul1', 'First Track', 'Get your first Sample.', (e) => Object.keys(e.s.dex).some((k) => e.rank(k) >= 3)),
  S('soul50', 'Sample Library', 'Get 50 Samples.', (e) => Object.keys(e.s.dex).filter((k) => e.rank(k) >= 3).length >= 50, 4),
  S('rank5', 'Number One Fan', 'Reach full Mastery with a Tier 7 or higher fish.', (e) => Object.keys(e.s.dex).some((k) => (e.sp(k)?.tier ?? 0) >= 7 && e.rank(k) >= 5), 2),
  S('friends', 'My Nemesis', 'Let the same kind of fish get away 7 times.', (e) => Object.values(e.s.dex).some((d) => (d.lost ?? 0) >= 7), 1, true),
  // ── 尽头 ──
  S('expwin', 'World Tour', 'Finish a Freestyle run.', (e) => e.s.expedition.wins >= 1, 1),
  S('exp10', 'Encore! Encore!', 'Finish a Freestyle run at Encore 10.', (e) => e.s.expedition.best >= 10, 4),
  S('exp20', 'Last Song, We Promise', 'Finish a Freestyle run at Encore 20.', (e) => e.s.expedition.best >= 20, 10),
  S('atlas', 'Rise and Shine', 'Wake up Atlas.', (e) => !!e.s.flags['giant_atlas'], 10),
  // ── Legends ──
  N('nm1', 'It Has a Name', 'Meet your first Legend.', (e) => NAMED.some((n) => e.s.flags[n.id]), 1),
  N('nm3', 'Party of Three', 'Meet all 3 Legends in one sea.', (e) => NAMED_REGIONS.some((r) => namedIn(r).length > 0 && namedIn(r).every((n) => e.s.flags[n.id])), 2),
  N('nm9', 'Love at First Bite', 'Win 9 Legends over on the very first try.', (e) => NAMED.filter((n) => e.s.flags[n.id] && e.s.named?.[n.id]?.tries === 1).length >= 9, 4),
  N('nm27', 'The Whole Guest List', 'Meet all 27 Legends.', (e) => NAMED.length > 0 && NAMED.every((n) => e.s.flags[n.id]), 10),
  N('nmfriend', 'The Usual Spot', 'Meet the same Legend 5 times.', (e) => NAMED.some((n) => (e.s.flags[n.id] ?? 0) >= 5), 2),
  N('nmhard', 'Respect', 'Lose to a Legend 5 times, and win it over anyway.', (e) => NAMED.some((n) => e.s.flags[n.id] && (e.s.named?.[n.id]?.tries ?? 0) - e.s.flags[n.id]! >= 5), 2),
  N('yx1', 'New Look, Who Dis', 'Meet a Headliner in its (Deluxe) version.', (e) => AGAIN.some((n) => e.s.flags[n.id]), 2),
  N('yx8', 'Reunion Tour', 'Meet all 8 Headliners in their (Deluxe) versions.', (e) => AGAIN.length > 0 && AGAIN.every((n) => e.s.flags[n.id]), 8),
  N('later18', 'And Then What?', 'Finish all 18 Afterwards quests.', (e) => e.s.done.filter((id) => id.startsWith('s12_')).length >= 18, 5),
  N('booklast', 'The End, for Now', "Write the last page of Dr. Quill's book.", (e) => !!e.s.flags['book_last'], 5),
  S('stay', 'Just One More', 'After you reach Skysea, go back to Sunny Cay and land a Sardine.', (e) => e.n('homeagain') > 0, 1, true),
];
export const ACH_MAP: Map<string, AchDef> = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
