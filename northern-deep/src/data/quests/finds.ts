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
  // 结局之后（side10~12）
  F('guohe', '一颗果子', 'stone', '核有拳头大。'), F('chain_end', '半截铁链', 'wreck', '断口磨得发亮。'), F('ping_pot', '平安号的锅', 'crate', '盖子扣得很严。'), F('pengchuan', '破篷船', 'person', '篷里有人往后缩了缩。'),
  F('clock_key', '上钟的钥匙', 'glow', '柄上刻着字。'), F('firefly', '一点绿光', 'glow', '亮一下，歇一下。'), F('old_post', '旧桩子', 'float', '刻着一道一道的杠。'), F('pot_mark', '地上的印子', 'stone', '一步半长。'),
  F('zhuang_letter', '没拆的瓶子', 'bottle', '封蜡是三十年前的。'), F('old_rod', '长叶子的竿', 'float', '线绷得笔直。'),
  F('xl_pencil', '小螺的笔', 'stone', '笔尖朝外。'), F('table_bowl', '一摞碗', 'shell', '一共八只。'), F('hairpin', '簪子', 'glow', '有条鱼一直盯着你。'), F('pillar_cut', '门柱上的水印', 'stone', '还没干。'), F('agenda', '一片贝壳', 'shell', '按满了小手印。'),
  F('portrait', '一张湿纸', 'book', '画的是个人。没有眉毛。'), F('iou', '一张条子', 'book', '墨还没干。'), F('watch_log', '值更簿', 'book', '后半本全是牙印。'), F('qizi', '一颗棋子', 'stone', '白的，磨得很光。'),
].map((f) => [f.id, f]));
