import { launch } from '../sim/page.mjs';
import assert from 'node:assert/strict';
const g=await launch({params:'debug&fresh&noloop&norender&q=low'});
try {
  await __imp('/tools/bots/kit.js'); let failed=0;
  for(const id of Object.keys(__kitBot.scripts).filter(id=>id.startsWith('pair-')||id.startsWith('wok-'))) {
    if(process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) continue;
    const r=await __kitBot.play(id); console.log(id,r.pass?'过':JSON.stringify(r)); if(!r.pass) failed++;
  }
  assert.deepEqual(g.errors,[]); assert.equal(failed,0);
} finally { await g.close(); }
