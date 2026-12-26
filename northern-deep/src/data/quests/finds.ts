// 任务里要捡、要找的物件。look 供主循环选模型；text 是捡起时的一行小字。
import type { FindDef } from './types';
const F = (id: string, name: string, look: FindDef['look'], text: string): FindDef => ({ id, name, look, text });
export const FINDS: Record<string, FindDef> = Object.fromEntries([
  F('boat_plate', '船名板', 'float', '字还看得清。'), F('waipo_boat', '卡了很久的旧船', 'wreck', '船帮上全是牙印。'),
  F('laotian_hide', '破筏子', 'person', '后面有人。'), F('laotian_boat', '歪脖子鹅', 'wreck', '是一条船。'), F('oil', '灯油桶', 'crate', '沉甸甸的。'), F('feather', '海鸟的羽毛', 'feather', '羽根朝着北。'),
  F('stake', '竹桩', 'float', '上面刻着一道杠。'), F('old_chain', '老铁链', 'wreck', '锈是热的，像捂着的。'), F('quilt', '湿被子', 'float', '花的。'), F('shipo_jar', '坛子', 'crate', '酸笋的味道。'),
  F('ember', '热石头', 'stone', '小心烫。'), F('brine_jar', '卤水坛', 'crate', '盐壳有一指厚。'), F('glass', '透明的黑石头', 'glow', '日落时才看得见。'),
  F('logbook', '船员名册', 'book', '一碰就要散。'), F('banquet', '亮着灯的沉船', 'wreck', '闻得到饭菜香。'), F('big_tooth', '一颗牙', 'stone', '比你高。'),
  F('hj_hat', '斗笠', 'float', '帽檐缺了一角。你认得。'), F('thunder_page', '数雷的账', 'book', '「响。」「很响。」'), F('bowl', '旧碗', 'shell', '碗底刻着名字。'),
  F('gear', '齿轮', 'glow', '长着会亮的苔。'),
  F('xuetuan', '一堆雪', 'stone', '它刚才动了。'), F('ice_bowl', '冰', 'stone', '里面冻着一个嗝。'), F('dock_bell', '小铜铃', 'bell', '舌头冻住了。'),
  F('well_bottle', '井里的瓶子', 'bottle', '封蜡还是软的。'),
  F('tea', '旧舢板', 'float', '炉子还冒着气。'), F('footprint', '云上的脚印', 'glow', '左脚浅，右脚深。'), F('soy', '酱油瓶', 'bottle', '系着活扣。'),
].map((f) => [f.id, f]));
