// 分镜机点的歌，落到曲库里哪一首。曲库（src/audio）不动，这里只挑、只换鼓。
import type { MusicScene } from '../../src/audio/api';
import { SONG } from '../../src/audio/score/regions';
import { TRIM } from '../../src/audio/score/trim';
import type { Show } from '../story/types';

/** 平时放哪首；fight 是咬钩以后那段副歌，Desk 自己切 */
export type Tune = Show['music'] | 'fight';
/** home 最松快，留给烤鱼、歇着；afterparty 是夜里的街；title 开张 */
const SCENE: Record<Tune, MusicScene> = { silence: 'silence', dawn: 'sail', sail: 'sail', harbor: 'harbor', night: 'afterparty', grill: 'home', open: 'title', fight: 'fight' };
/** 后头几场要用的，闲着时先备好，换歌那一下才不用等 */
export const LATER: readonly MusicScene[] = ['harbor', 'afterparty', 'home', 'title'];

/** 小时候那个清早：还是出海那首，拿掉鼓和贝斯、放慢。同一首歌，长大了才有了鼓 */
const DAY = SONG.sunny!, DRUM = new Set(['kick', 'snr', 'oh', 'shk', 'prc', 'hat', 'cr', 'bass']);
const DAWN: typeof DAY = { ...DAY, id: 'sunny.dawn', bpm: 92, g: (DAY.g ?? 0) + (TRIM[DAY.id] ?? 0) /* 响度修正是按名字查的，改了名字就得自己带上 */, form: DAY.form.map((f) => (f.part === 'v' ? { ...f, p: Object.fromEntries(Object.entries(f.p).filter(([k]) => !DRUM.has(k))) } : f)) };
/** 曲库是按海域找歌的：把这片海的那首换成清早版，航行和副歌就一起换了。咬了钩看平时放的是哪首（base），小时候咬钩也还是清早版 */
export function pick(t: Tune, base: Tune = t): MusicScene { SONG.sunny = base === 'dawn' ? DAWN : DAY; return SCENE[t]; }
