// 银行的破门进场：八套桥段，长版一份、短版一份
const PLACE = { pull: 'corner', knock: 'corner', nap: 'corner', spin: 'corner', kick: 'corner', solo: 'corner', plant: 'corner', parcel: 'corner' };
const start = async ({ bk, mode, place, gear, ch = 6, crew = true }) => { const u = new URL(location.href); u.searchParams.set('bk', bk); u.searchParams.set('intro', mode); history.replaceState(null, '', u); await __vr.debug.start({ place, gear: gear === '0' ? { backpack: 0 } : gear === 'max' ? await (async () => { const { GEAR } = await import("/src/data/gear.js"); return Object.fromEntries(Object.keys(GEAR).map((k) => [k, GEAR[k].max])); })() : gear, ch, seed: 5, first: false }); };
export default Object.keys(PLACE).flatMap((id) => [
  { id: `bank.${id}.l`, secs: 11, every: .25, start, arg: { bk: id, mode: '1', place: PLACE[id] }, done: () => __vr.cur.phase !== 'intro' },
  { id: `bank.${id}.s`, secs: 6, every: .2, start, arg: { bk: id, mode: 'short', place: PLACE[id] }, done: () => __vr.cur.phase !== 'intro' },
]);
