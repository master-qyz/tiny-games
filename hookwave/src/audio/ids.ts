// 具名音效清单。别的模块用 audio.play('cast.whoosh') 引用；写错 id 时 TypeScript 用 sfx() 帮你拦住。
// 另外两类 id 也能直接播：'<元>.<形>'（data/ids.ts 的 FX_ELEM × FX_FORM 全组合）与 'note.0'~'note.4'（五音拨弦）。
export const SFX = {
  // 抛竿与咬钩
  'cast.windup': '举竿后引', 'cast.whoosh': '竿梢破空', 'cast.fly': '飞线抽轮', 'cast.plop': '饵入水', 'cast.reset': '收线再抛',
  'bite.nibble': '试探一碰', 'bite.take': '真咬，弦音一沉', 'bite.hook': '刺中', 'bite.perfect': '刺中，先手', 'bite.early': '顿早了', 'bite.late': '顿晚了', 'bite.gone': '走了',
  // 顿与拆招
  'strike': '顿竿', 'strike.hit': '顿中', 'judge.perfect': '完美', 'judge.good': '化解', 'judge.miss': '失手', 'judge.early': '先机', 'judge.beat': '节拍命中', 'judge.string': '连段拆尽', 'judge.crit': '暴击',
  'break': '破势', 'break.end': '它翻过身来', 'stage': '斗志换段', 'teach': '教学提示', 'nojin': '劲不够', 'song': '曲成', 'mood': '看出脾气',
  // 弦
  'line.creak': '弦吃力', 'line.over': '弦要崩', 'line.low': '弦韧告急', 'line.snap': '断线', 'line.unhook': '脱钩', 'line.slack': '弦松', 'line.new': '上新弦',
  // 起鱼
  'land.pull': '抄起', 'land.small': '起鱼·小', 'land.big': '起鱼·大', 'land.perfect': '起鱼·漂亮', 'land.gold': '金鳞', 'land.flop': '甲板上扑腾', 'release': '放归',
  // 水
  'splash.xs': '水花·沙丁', 'splash.s': '水花·小', 'splash.m': '水花·中', 'splash.l': '水花·大', 'splash.xl': '水花·巨', 'leap.s': '跃出·小', 'leap.l': '跃出·大', 'water.bulge': '海面隆起', 'water.whirl': '漩涡', 'water.bubble': '气泡', 'water.dive': '镜头入水', 'water.surface': '镜头出水', 'water.wall': '水墙',
  // 撞
  'crash.rock': '撞礁', 'crash.wreck': '撞沉船', 'crash.ice': '撞浮冰', 'crash.lava': '撞熔岩', 'crash.reef': '擦礁', 'crash.whirl': '卷进漩涡',
  // 技能十二元
  'skill.thunder': '雷', 'skill.ice': '冰', 'skill.water': '水', 'skill.fire': '火', 'skill.wind': '风', 'skill.blood': '血', 'skill.ink': '墨', 'skill.gold': '金', 'skill.spirit': '灵', 'skill.sound': '音', 'skill.iron': '铁', 'skill.wood': '木', 'skill.cast': '出手', 'skill.ult': '绝技', 'skill.ready': '冷却好了',
  // 状态与机关
  'status.chill': '寒', 'status.freeze': '冻', 'status.charge': '电荷', 'status.bleed': '流血', 'status.snare': '缚', 'status.drunk': '醉', 'status.fear': '惧', 'status.mark': '标记', 'status.burn': '灼', 'status.weak': '虚', 'ail.heat': '烫弦', 'ail.ice': '弦结冰', 'ail.numb': '麻手', 'ail.weed': '挂草', 'ail.snarl': '绞线', 'ail.burrowed': '进洞', 'heal': '弦韧回复', 'buff': '得助',
  'gadget.place': '机关落水', 'gadget.cannon': '鱼叉炮', 'gadget.mine': '水雷', 'gadget.sonar': '声呐', 'gadget.net': '撒网', 'gadget.autoreel': '自鸣轮', 'anchor.drop': '抛锚急停',
  // 连钓
  'chain.keep': '留饵', 'chain.shadow': '大影靠近', 'chain.gape': '张口', 'chain.link': '接上一环', 'chain.name': '名链成', 'chain.stolen': '饵被叼走', 'chain.cash': '见好就收',
  // 界面
  'ui.tap': '点选', 'ui.move': '移过', 'ui.open': '展卷', 'ui.close': '合卷', 'ui.page': '翻页', 'ui.tab': '换签', 'ui.deny': '不行', 'ui.ok': '确认', 'ui.toggle': '开关', 'ui.type': '落字', 'ui.dialog': '开口说话', 'ui.count': '跳数', 'ui.stamp': '盖印',
  'coin.one': '一枚铜钱', 'coin.many': '一把铜钱', 'gain.xp': '得经验', 'gain.level': '升级', 'gain.soul': '得魄', 'gain.item': '得物', 'gain.dex': '入图鉴', 'gain.record': '破纪录', 'gain.learn': '学谱', 'gain.pearl': '得珠', 'gain.token': '得天涯令', 'quest.new': '接任务', 'quest.step': '任务推进', 'quest.done': '任务了结', 'gear.equip': '换装', 'gear.craft': '斫竿', 'gear.temper': '淬炼', 'gear.forge': '重斫', 'build.done': '建成', 'boon.pick': '择灵机', 'save': '存档',
  // 船与港
  'boat.creak': '木板吱呀', 'boat.sail': '升帆', 'boat.furl': '落帆', 'boat.oar': '划桨', 'boat.anchor': '下锚', 'boat.dock': '靠岸', 'boat.undock': '离岸', 'boat.bump': '船身一磕', 'boat.aground': '搁浅', 'boat.slam': '船头拍浪',
  // 活物与天象
  'cat.meow': '胖橘：喵', 'cat.short': '胖橘：嗯？', 'cat.purr': '胖橘呼噜', 'gull': '海鸥', 'dolphin': '海豚', 'whale.song': '鲸歌', 'whale.blow': '喷水', 'frog': '蛙', 'heart': '心跳', 'thunder.near': '近雷', 'thunder.far': '远雷', 'bell.temple': '钟', 'bell.wreck': '沉船钟', 'horn.light': '灯塔号角', 'horn.conch': '螺号', 'ice.crack': '冰裂', 'ice.groan': '冰山低吟', 'lava.burst': '喷发', 'meteor': '流星', 'mirage': '海市', 'ghost': '幽灵船', 'waterspout': '龙卷', 'bottle': '漂流瓶', 'crate': '捞木箱',
  // 巨物与剧情
  'mossback.chain': '锚链绷紧', 'mossback.birds': '惊起一岛鸟', 'mossback.wrap': '线缠上了', 'mossback.unwrap': '绕开一圈', 'mossback.free': '线全绕开了', 'mossback.slam_warn': '脚蹼抬起来', 'mossback.slam': '脚蹼砸下', 'mossback.snap_chain': '锚链崩断', 'mossback.surface': '岛升起来', 'mossback.falls': '满背的水往下淌', 'mossback.gate': '穿过石门', 'mossback.lift': '岛抬起一截', 'mossback.sink': '岛又沉下去',
  'caldera.eruption_warn': '山口发闷', 'caldera.eruption': '山口喷开', 'caldera.inhale': '它吸气', 'caldera.exhale': '它吐气', 'caldera.bomb': '火弹落海', 'caldera.burp': '呛出一口火', 'caldera.leak': '泄了一口气', 'caldera.choke': '憋住了',
  'lighthouse.lamp_on': '灯亮了', 'lighthouse.lamp_off': '灯灭了', 'lighthouse.found': '照见你了', 'lighthouse.fooled': '认错了灯', 'lighthouse.maw': '张开嘴', 'lighthouse.bite': '一口咬空', 'lighthouse.tooth': '牙从船边过', 'lighthouse.hail': '远远有人喊船', 'lighthouse.flash': '灯语', 'lighthouse.lanterns': '五盏灯', 'lighthouse.startle': '它吓了一跳', 'lighthouse.reply': '它用灯答你', 'lighthouse.confused': '它没看懂',
  'longwave.arch': '从身下穿过', 'longwave.bolt': '雷顺着脊走', 'longwave.knot': '盘成一个结', 'longwave.tighten': '结收紧', 'longwave.loosen': '结松一圈', 'longwave.untie': '解开一扣', 'longwave.calm': '风眼里', 'longwave.beard': '龙须垂下来', 'longwave.leap': '龙起',
  'giant.roar': '巨物之吼', 'giant.breath': '巨物吐息', 'giant.move': '岛动了', 'giant.part': '一处已破', 'giant.phase': '天物换形', 'giant.eye': '睁眼', 'giant.gone': '它走了', 'atlas.heart': '鲲的心跳', 'atlas.call': '鲲鸣', 'crescendo.wing': '鹏振翅', 'crescendo.cry': '鹏鸣', 'isle.rise': '岛离水', 'atlas.knock': '鲲在底下叩', 'atlas.answer': '叩回去', 'atlas.item': '浮上来一件旧物', 'atlas.eye': '鲲睁眼', 'atlas.lurch': '岛歪了一下', 'atlas.release': '松开弦', 'atlas.leap': '鲲沉身', 'atlas.rush': '鲲冲刺', 'atlas.breach': '鲲出水', 'atlas.apex': '停在最高处', 'atlas.wings': '鳍张成翼', 'atlas.sky': '天海倒转', 'crescendo.lift': '船离水', 'crescendo.beside': '与鹏并肩', 'crescendo.sea': '飞过一片海', 'crescendo.look': '鹏回头', 'crescendo.fold': '鹏敛翅', 'crescendo.smoke': '归岛炊烟', 'whiteout.hush': '冰下静了', 'whiteout.crack': '冰裂一道', 'whiteout.calve': '冰崖崩落', 'whiteout.heave': '背脊拱冰', 'whiteout.answer': '隔冰应声', 'whiteout.breath': '它换了一口气', 'whiteout.release': '它回冰下去', 'nebula.star': '点亮一星', 'nebula.figure': '连成星宿', 'nebula.galaxy': '银河倾落', 'nebula.north': '认出北辰', 'nebula.slap': '星影拍水', 'nebula.release': '星子归位', 'xian.head': '外婆的弦（头五音）', 'xian.glow': '弦发光', 'title.hit': '片名', 'chapter': '章节', 'region': '入新海', 'find': '有所发现', 'whoosh': '转场',
  // 界面模块自用的名字
  'ui.tick': '拨一格', 'ui.beat': '对拍一声', 'ui.card': '亮卡', 'ui.card.big': '亮大卡', 'ui.loss': '没留住', 'ui.logo': '片名四字', 'ui.toast.info': '提示', 'ui.toast.good': '提示·好', 'ui.toast.bad': '提示·不好', 'ui.toast.gold': '提示·钱', 'ui.toast.quest': '提示·事',
  'ui.banner.region': '横幅·海域', 'ui.banner.giant': '横幅·天物', 'ui.banner.chapter': '横幅·章节', 'ui.banner.chain': '横幅·链', 'ui.banner.soul': '横幅·鱼魄', 'ui.end.landed': '收·起鱼', 'ui.end.released': '收·放归', 'ui.end.snapped': '收·弦断', 'ui.end.unhooked': '收·脱钩', 'ui.end.spooked': '收·惊走', 'ui.end.left': '收·游走', 'ui.end.fled': '收·远去',
} as const;
export type SfxId = keyof typeof SFX;
/** 引用时用它包一层，拼错会在编译期报错 */
export const sfx = (id: SfxId): string => id;
export const SFX_IDS = Object.keys(SFX) as SfxId[];
