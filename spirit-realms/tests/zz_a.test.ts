import { it } from 'vitest';
import { SPECIES, WORLDS, QUESTS } from '../src/shared/data';
it('x', () => {
  for (const s of SPECIES) if (s.drops.some(d => d.item === 'meat')) console.log(s.id, s.name, JSON.stringify(s.drops), WORLDS.filter(w => w.spawns.some(x => x.sp === s.id)).map(w => w.id).join());
  console.log(JSON.stringify(WORLDS[0].spawns)); for (const q of QUESTS.slice(3, 8)) console.log(q.id, JSON.stringify(q));
});
