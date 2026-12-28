// 地图搬到 data/maps/ 了，按地点 id 取：import { MAPS } from '../data/maps/index.js'。
// 这里只给还没拆掉的旧大厅（hub/advice.js）留一份按旧下标排的六家，src/hub 删掉的时候这个文件一起删。
import { banks } from '../data/places.js';
import { MAPS as BY } from '../data/maps/index.js';

export const MAPS = banks().map((b) => BY[b.id]);
