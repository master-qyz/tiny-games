// 声音只当反馈：越快鼓点越密，甩出去全静，落到手里一声重低音。
import { clamp } from '../src/core/math';
import type { EnvState } from '../src/core/types';
import { createAudio } from '../src/audio/index';
import { SFX_IDS } from '../src/audio/ids';
import type { RideEvent, RideState } from './api';

type Id = (typeof SFX_IDS)[number];
export class Sound {
  readonly a = createAudio(); private scene = ''; private muted = false;
  unlock() { this.a.unlock(); }
  mute(v: boolean) { this.muted = v; this.a.setVolumes({ master: v ? 0 : 0.9, music: 0.75, sfx: 1, ambient: 0.8 }); }
  private play(id: Id, o?: { v?: number; rate?: number; delay?: number }) { this.a.play(id, o); }
  event(e: RideEvent, s: RideState) {
    switch (e.k) {
      case 'throw': this.play('cast.whoosh'); break; case 'plop': this.play('cast.plop'); break; case 'bite': this.play('bite.hook'); this.play('bite.take'); break; case 'leave': this.play(e.size > 3 ? 'leap.l' : 'leap.s', { v: 0.9 }); break; case 'splash': this.play(e.size > 3 ? 'splash.l' : e.size > 1.2 ? 'splash.m' : 'splash.s'); break; case 'slam': this.play(e.size > 3 ? 'splash.xl' : 'splash.l'); this.play('land.big'); break;
      case 'act': this.play('water.bulge', { v: 0.7 }); break; case 'win': this.play('judge.perfect'); break; case 'miss': this.play('judge.miss', { v: 0.6 }); break; case 'whip': this.play('cast.whoosh', { rate: 0.8 }); this.play('judge.crit'); break; case 'over': this.play('line.over'); this.play('boat.slam'); break; case 'ram': this.play('crash.reef'); this.play('boat.slam'); break; case 'bump': this.play('boat.bump'); break; case 'snap': this.play('line.snap'); break; case 'boost': this.play('leap.l'); break; case 'pop': this.play('water.surface'); break; case 'mate': this.play('bite.nibble', { rate: 1 + e.n * 0.06 }); break;
      case 'dizzy': this.play('break.end'); break; case 'full': this.play('skill.ready'); break; case 'toss': this.play('land.pull'); this.play('cast.whoosh', { rate: 0.7 }); break; case 'unhook': this.play('line.unhook'); break; case 'bounce': this.play('splash.m'); break; case 'shade': this.play('water.whirl', { v: 0.7 }); break; case 'lunge': this.play('leap.l'); break; case 'steal': this.play('chain.stolen'); break; case 'catch': this.play(e.id === 'whaleshark' ? 'land.gold' : e.grade === 'perfect' ? 'land.perfect' : 'land.big'); this.play('land.big'); break; case 'overhead': this.play('whale.song'); break; case 'wave': this.play('water.wall'); break; case 'land': if (e.v > 0.3) this.play('boat.slam', { v: e.v }); break;
    }
    void s;
  }
  frame(s: RideState, env: EnvState) {
    const want = s.phase === 'air' ? 'silence' : s.phase === 'cruise' || s.phase === 'cast' || s.phase === 'lost' || s.phase === 'caught' ? 'sail' : s.fish?.id === 'whaleshark' ? 'big' : 'fight'; if (want !== this.scene) { this.scene = want; this.a.scene(want, want === 'silence' ? 0.08 : 0.4); }
    this.a.ambient(env, { speed: clamp(s.boat.speed / 18), under: 0, shore: 0, wave: 0.4 }); const f = s.fish, on = s.line.mode === 'tight' && !!f && s.phase !== 'caught'; this.a.line(on, on ? { note: Math.round(s.line.tension * 12), tension: clamp(s.line.tension * 0.6 + s.line.heat * 0.5, 0, 1.1), vib: 0.4 + 0.6 * s.line.heat, pan: clamp(-Math.sin(Math.atan2(-(f.x - s.boat.x), -(f.z - s.boat.z)) - s.ref)), reel: s.line.tension > 0.35 ? 1 : 0 } : undefined);
  }
}
