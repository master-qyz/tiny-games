/**
 * 任务与 NPC。
 * - main：主线（m01→m49），无 npc 且无 have 目标，自动接取、达成即自动结算；req 串成一条线。
 * - side：支线，由 npc 发布；突出反应/羁绊/变异/传承/秘境等组合玩法。
 * - world：各界的门径（含沧溟界解锁链 q_tide1→q_tide3「渔火故人」）。
 */
import type { NpcDef, QuestDef, QuestGoal } from '../types';

const stacks = (s: string) => { if (!s) return undefined; const t = s.split(' '), o: { id: string; n: number }[] = []; for (let i = 0; i < t.length; i += 2) o.push({ id: t[i], n: +t[i + 1] }); return o; };
type Goal = [text: string, g: QuestGoal];
type Reward = [xp: number, insight: number, jade: number, items?: string, beast?: { sp: string; lv: number }];
const quest = (chapter: QuestDef['chapter'], id: string, name: string, desc: string, goals: Goal[], [xp, insight, jade, items, beast]: Reward, tip: string, o: Partial<QuestDef> = {}): QuestDef =>
  ({ id, name, chapter, desc, goals: goals.map(([text, g]) => ({ g, text })), rewards: { xp, insight, jade, ...(items ? { items: stacks(items) } : {}), ...(beast ? { beast } : {}) }, tip, ...o });
/** 主线：自动以上一环为前置 */
const line = (rows: [id: string, name: string, desc: string, goals: Goal[], r: Reward, tip: string][]) => rows.map(([id, name, desc, goals, r, tip], i) => quest('main', id, name, desc, goals, r, tip, i ? { req: [rows[i - 1][0]] } : {}));
const side = (npc: string, id: string, name: string, req: string, desc: string, goals: Goal[], r: Reward, tip: string) => quest('side', id, name, desc, goals, r, tip, { npc, ...(req ? { req: req.split(' ') } : {}) });
const gate = (npc: string, id: string, name: string, req: string, desc: string, goals: Goal[], r: Reward, tip: string) => quest('world', id, name, desc, goals, r, tip, { npc, ...(req ? { req: req.split(' ') } : {}) });

const MAIN = line([
  // ───── 青岚界 ─────
  ['m01', '初醒青岚', '你在一片晨雾里醒来，手心多了一枚不会熄灭的灵纹。白须老者拄杖而笑：「醒了？先别急着问你是谁。幻灵师的第一课，是把手弄脏。」', [
    ['拾取木材', { t: 'gather', item: 'wood', n: 10 }], ['拾取石料', { t: 'gather', item: 'stone', n: 6 }], ['割取草纤维', { t: 'gather', item: 'fiber', n: 8 }]],
    [40, 3, 20, 'bread 2 herb 4'], 'WASD 移动，按住 Shift 疾跑、点按闪避，空格跳跃，移动鼠标转动镜头，滚轮拉近拉远。走近树木、岩石、草丛按住左键即可徒手采集，掉落物靠近自动拾取。出了广场，四面都有草甸，林子与石滩也在眼前；正要采的东西脚下会亮起一圈金光。'],
  ['m02', '斧凿之始', '赤手空拳终究慢了些。老者丢来一截麻绳：「器者，人之延也。先有斧凿，后有城郭。」', [
    ['制作石斧', { t: 'craft', item: 'axe1', n: 1 }], ['制作石镐', { t: 'craft', item: 'pick1', n: 1 }], ['建造工作台', { t: 'build', bld: 'workbench', n: 1 }]],
    [50, 5, 30, 'talisman1 5 berry 10'], '按 C 打开制作面板，手工制作石斧与石镐；按 B 打开建造，在「工坊」一类里选中工作台，左键放置。把工具拖入快捷栏，用 1-8 切换。'],
  ['m03', '第一契', '「幻灵师的刀剑不出自炉火，」老者指向林间窸窣的草叶，「而是出自信任。去，和它们中的一个立契。」', [
    ['与任意一只灵兽结契', { t: 'capture', n: 1 }]],
    [70, 6, 30, 'talisman1 4 bandage 3'], '先以左键把野兽打至残血，出现「收服」时轻点 T，契符便自行飞向它。血量越低、越是昏睡或被困，越易成功；投喂它喜欢的食物也能增进亲和。'],
  ['m04', '幻化成兵', '契成之时，灵兽化作一道流光没入掌心，又在下一次呼吸里凝成兵刃。它的脾性，便是这件兵器的脾性。', [
    ['把一只灵兽放进「兵」位', { t: 'equip', slot: 'weapon', n: 1 }], ['施放「兵」位幻技', { t: 'cast', key: 'weapon', n: 3 }]],
    [80, 6, 30, 'potion_hp1 2 berry 6'], '按 K 打开「灵阵」，把灵兽拖入「兵」位。左键的普攻会随兵器类型改变，右键施放它的兵位幻技。同一只灵兽放在兵、翼、器、甲四处，会变成四件完全不同的装备。'],
  ['m05', '以技代斧', '「你以为幻技只是用来打架的？」老者大笑，「水能浇田，风能割稻，火能炼铁。眼里只有刀的人，拿到的也只是一把刀。」', [
    ['采集木材', { t: 'gather', item: 'wood', n: 40 }], ['击败野生灵兽', { t: 'kill', n: 3 }]],
    [100, 6, 40, 'talisman1 3 seed_rice 4'], '对着树木或岩石施放幻技：木、风、焰系善伐木，岩、冰、雷系善采矿，风、影系善收割。每个技能的「生活」说明都写在灵阵面板里。'],
  ['m06', '炊烟初起', '夜色漫上来的时候，火光是人间最好的结界。', [
    ['建造篝火', { t: 'build', bld: 'campfire', n: 1 }], ['烤制炙兽肉', { t: 'craft', item: 'roastmeat', n: 2 }], ['铺设草床', { t: 'build', bld: 'bed_straw', n: 1 }]],
    [120, 6, 40, 'mushskewer 3 talisman1 3'], '击败走兽可得兽肉。对篝火按 F 打开烹饪面板。料理的增益一次只能保留一种。床是你的归处——倒下后会在此醒来，夜里按 F 就寝。'],
  ['m07', '形影相随', '并非所有灵兽都要化作兵甲。有些更愿意保有自己的四条腿，走在你身侧。', [
    ['再结契一只灵兽', { t: 'capture', n: 1 }], ['把一只灵兽放进「随行」位', { t: 'equip', slot: 'f1', n: 1 }]],
    [140, 6, 40, 'seed_radish 5 seed_rice 4 feed_grass 4'], '在灵阵面板把灵兽放入「随」位，它便以本体出战。按 G 切换指令：跟随、进攻、采集、待命。切到「采集」时，它会替你采附近的资源。'],
  ['m08', '一畦灵田', '种子落进土里的声音，比剑落在鞘里的声音好听。', [
    ['制作石锄', { t: 'craft', item: 'hoe1', n: 1 }], ['制作陶水壶', { t: 'craft', item: 'can1', n: 1 }], ['收获作物', { t: 'harvest', n: 4 }]],
    [180, 8, 50, 'crystal 4 fert1 3 seed_cabbage 4'], '手持石锄对平地挥动开垦，手持种子点击地块播种，再用水壶浇水（黏土敲黏土丘可得，青岚界广场外不远就有泥塘）。湿润的土地才会生长。夜里水边出没的「露光蛾」可化作甘霖云，一次浇透整片田。'],
  ['m09', '灵枢初立', '老者以杖击地，一道青光自地脉中升起：「灵阵不止在你身上。这片院子，也可以是一副阵。」', [
    ['建造灵枢柱', { t: 'build', bld: 'pillar', n: 1 }], ['让一只灵兽驻守灵枢柱', { t: 'station', n: 1 }]],
    [200, 8, 60, 'crystal 3 talisman1 4'], '灵枢柱需灵晶 3 枚，青岚界广场外三十来步有一片长满灵晶簇的晶坳。建好后按 F 选择一只未上阵的灵兽驻入，它会依其所长自动采伐、采掘、灌溉或收割，所得送入附近的木箱。'],
  ['m10', '薪火相传', '矿石里睡着金属，要用火去叫醒它。', [
    ['研究「薪火冶炼」', { t: 'tech', id: 'tech_smelt' }], ['建造熔炉', { t: 'build', bld: 'furnace', n: 1 }], ['冶炼赤铜锭', { t: 'craft', item: 'copperbar', n: 4 }]],
    [230, 8, 60, 'coal 10 ironore 6'], '赤铜、精铁与黑炭都在青岚界广场外的矿坡上，黏土在泥塘。按 N 打开科技树，用「悟性」研究。悟性来自新图鉴、首次触发的反应与共鸣、任务与界主。木材可在熔炉里烧成木炭；对熔炉施放焰系幻技能让炉火更旺。'],
  ['m11', '乘风而起', '「站在地上看山，和站在风里看山，是两座不同的山。」', [
    ['修为达到 3 级', { t: 'level', lv: 3 }], ['把一只灵兽放进「翼」位', { t: 'equip', slot: 'wing', n: 1 }], ['施放「翼」位幻技', { t: 'cast', key: 'wing', n: 3 }]],
    [260, 8, 60, 'windstone 6 feather 6'], '3 级解锁「翼」位，按 E 施放。空中按住空格可滑翔。岚隼的「乘风破云」会留下上升气流，队友也能借力。'],
  ['m12', '灵纹相生', '老者在沙上画了一个环：「四器分立，不过四件兵器。中间若有灵纹相连——便是一副阵。」', [
    ['修为达到 5 级', { t: 'level', lv: 5 }], ['把一只灵兽放进兵翼之间的纹位', { t: 'equip', slot: 'r1', n: 1 }]],
    [320, 10, 80, 'talisman1 6 potion_hp1 3'], '5 级解锁纹位 r1（兵与翼之间）。置于此处的灵兽不出技能，而是把「灵纹」同时赋予相邻两个幻技：青叶狐的「多重」让一剑成三剑，岚隼的「追风」让飞刃自己找人——也自己找树。'],
  ['m13', '元素相激', '水遇雷则鸣，木遇火则燎原。天地间的道理，大半藏在两样东西相撞的那一瞬。', [
    ['触发元素反应', { t: 'reaction', n: 3 }]],
    [360, 10, 80, 'crystal 4 berryjam 3'], '先用一种元素命中目标使其附着，再以另一种元素命中即触发反应。随行灵兽、兵位、器位各用不同元素最为顺手；反应同样能作用于树木、矿石与作物。'],
  ['m14', '法器在手', '灯、铃、匣、鼓……有些灵兽天生更适合被捧在手心。', [
    ['修为达到 7 级', { t: 'level', lv: 7 }], ['把一只灵兽放进「器」位', { t: 'equip', slot: 'relic', n: 1 }], ['施放「器」位幻技', { t: 'cast', key: 'relic', n: 5 }]],
    [430, 10, 100, 'talisman1 6 seed_moonflower 2'], '7 级解锁「器」位，按 R 施放。器位多为召唤、领域与功能之技。灵兽放在它的「本命位」时威力 +25%，图鉴与灵阵面板都会标出。'],
  ['m15', '同气连枝', '几缕同源的灵息在你身上相认，发出极轻的一声「叮」。', [
    ['激活任意共鸣或羁绊', { t: 'resonance', n: 1 }]],
    [500, 12, 100, 'honey 4 runestone 2'], '两只同元素或同家族的灵兽同时上阵即有共鸣；指定的灵兽组合则触发「羁绊」，有些羁绊还附带合体技（按 Z）。灵阵面板右侧会列出已激活与将成之势。'],
  ['m16', '甲胄临身', '「再往北走，就是鹿王的林子了，」老者难得正色，「它不坏，只是守得太久，忘了怎么放人过去。穿厚些。」', [
    ['修为达到 10 级', { t: 'level', lv: 10 }], ['把一只灵兽放进「甲」位', { t: 'equip', slot: 'armor', n: 1 }], ['把一只灵兽放进第二个「随行」位', { t: 'equip', slot: 'f2', n: 1 }]],
    [700, 12, 150, 'potion_hp1 5 radishstew 3 talisman1 6'], '10 级解锁「甲」位（按 Q）与第二随行位。甲位多为护盾、弹反与反制，掐准界主的重击再放，事半功倍。'],
  ['m17', '万木朝宗', '林子深处，古木低垂如朝拜。苍梧鹿王自雾中抬起头来，角上开着一整片春天。', [
    ['击败青岚界主「苍梧鹿王」', { t: 'boss', sp: 'verdantstag' }]],
    [1300, 25, 400, 'talisman2 6 potion_hp1 5 crystal 6'], '按 M 打开地图，寻找界主的巢穴。鹿王属木与光，焰系、影系最为克制。引它「万木冲锋」后侧闪，它会力竭三秒，正是破甲良机；唤出苔团兔捣药时先清小兔。倒下后它会臣服六十秒，轻点 T 投出契符与之结契——灵契符更稳妥。'],
  // ───── 熔砂界 ─────
  ['m18', '熔砂之门', '青岚界核在掌中搏动，星门上第二颗星应声而亮。门后的风，是烫的。', [
    ['抵达熔砂界', { t: 'visit', world: 'ember' }], ['与驼铃商·赛雅交谈', { t: 'talk', npc: 'npc_saya' }]],
    [800, 12, 150, 'cactusice 3 elixir_heat 2 dewdrop 2'], '到任一星门按 F，选择「熔砂界」。白日酷热，体感超过 32℃ 会持续掉血：水、冰系幻化自带耐热，清凉料理也能救急；夜里反而转凉。'],
  ['m19', '炎砂行路', '赛雅把水囊倒过来给你看，一滴也没有：「在这儿，会做冰饮的人比会用剑的人活得久。」', [
    ['制作炎掌冰饮', { t: 'craft', item: 'cactusice', n: 2 }], ['采集黑曜石', { t: 'gather', item: 'obsidian', n: 8 }], ['采集炎铜矿', { t: 'gather', item: 'emberore', n: 12 }]],
    [1100, 12, 180, 'sulfur 10 talisman2 3'], '炎掌果长在仙人掌上；灵露赛雅先给了你两滴，往后可从灵草与露光蛾身上得来。黑曜石与炎铜就在出生点外的矿坡，质地较硬，精铁镐或岩、冰系幻技更得力；同一种元素命中对应矿脉时产量翻倍。'],
  ['m20', '灵纹贯通', '第二条灵脉在肋下苏醒，像有人在你身体里推开了一扇窗。', [
    ['研究「灵纹贯通·一」', { t: 'tech', id: 'tech_rune2' }], ['把一只灵兽放进翼器之间的纹位', { t: 'equip', slot: 'r2', n: 1 }]],
    [1200, 12, 180, 'crystal 6 talisman2 3'], '纹位 r2 连接「翼」与「器」。试试把露光蛾的「绵延」或石甲豚的「巨化」放进去：云更大，雨更久，田也浇得更宽。'],
  ['m21', '真火淬金', '欧冶青托商队捎来口信：「炎铜不肯化？那是火不够真。」', [
    ['与焰系灵兽结契', { t: 'capture', element: 'fire', n: 1 }], ['冶炼炎铜锭', { t: 'craft', item: 'emberbar', n: 4 }]],
    [1400, 14, 200, 'talisman2 4 magmacore 1'], '炎铜锭需炎铜矿与硫磺。让焰系灵兽驻守熔炉旁的灵枢柱并选择「焙火」，熔炼会快上许多；焰与岩的反应「熔炼」更能让矿石落地成锭。'],
  ['m22', '焚岳之心', '大地像一头翻身的巨兽。不，那就是一头翻身的巨兽。', [
    ['击败熔砂界主「焚岳炎犀」', { t: 'boss', sp: 'magmadon' }]],
    [2800, 28, 600, 'talisman2 6 potion_hp2 3 magmacore 2'], '炎犀属焰与岩，水系双重克制。它冲撞过后会愣在原地两息，甲缝大开；「焚天」蓄力三秒，看见大红圈就往外跑，跑出去便是五秒的反攻时机。'],
  ['m23', '裂隙初开', '无相客摘下一张面具，底下还是一张面具：「想看看世界的背面吗？进去容易。带着东西出来，才算本事。」', [
    ['与秘境掮客·无相客交谈', { t: 'talk', npc: 'npc_wuxiang' }], ['成功撤离任意秘境', { t: 'extract', n: 1 }]],
    [2200, 25, 400, 'realmkey 2 potion_hp1 6'], '在各界的裂隙遗迹或自建的「秘境裂门」前消耗符钥进入。搜容器、避灵雾、赶在崩塌前到撤离点站定八秒。倒下会失去灵囊中未入「保险格」的一切——贪心之前先看一眼时辰。'],
  // ───── 霜穹界 ─────
  ['m24', '仰观星斗', '「星门认星不认人，」老者递来一卷泛黄的残图，「想去北边，得先教会它北边在哪儿。」', [
    ['研究「观星问道」', { t: 'tech', id: 'tech_research' }], ['建造观星台', { t: 'build', bld: 'research', n: 1 }], ['绘制星图', { t: 'craft', item: 'starchart', n: 2 }]],
    [2200, 16, 250, 'insight1 1 crystal 6'], '星图需星瞳镜（锻造台打造）与灵墨（炼丹炉研制，灵莓与木炭即可入墨）。在观星台绘制。'],
  ['m25', '星轨校准', '两张星图重叠，中间那颗原本不存在的星，亮了。', [
    ['研究「星轨校准·霜」', { t: 'tech', id: 'tech_starfrost' }], ['抵达霜穹界', { t: 'visit', world: 'frost' }]],
    [2600, 16, 300, 'elixir_cold 2 hotpot 3'], '霜穹终年低于零下：出门前吃一份赤椒火锅或服驱寒丹，把一只焰系灵兽放上灵阵。需先研究「星门营造」作为前置。'],
  ['m26', '雪夜灯火', '风雪里有一盏灯，隔很远就能看见。守灯的姑娘说，她等的人不来，但总有别人需要它。', [
    ['与守灯人·雪岚交谈', { t: 'talk', npc: 'npc_xuelan' }], ['建造铜火盆', { t: 'build', bld: 'brazier', n: 1 }], ['采集霜银矿', { t: 'gather', item: 'frostore', n: 12 }]],
    [2800, 16, 300, 'fishsoup 3 iceheart 1'], '铜火盆与地龙暖炉需研究「寒暑调和」。冰封宝箱要用焰系幻技融开；水面可以冰系幻技冻成路。'],
  ['m27', '周天再进', '第三条灵脉如冰下暗河，忽然有了水声。', [
    ['研究「灵纹贯通·二」', { t: 'tech', id: 'tech_rune3' }], ['把一只灵兽放进器甲之间的纹位', { t: 'equip', slot: 'r3', n: 1 }], ['冶炼霜银锭', { t: 'craft', item: 'frostbar', n: 4 }]],
    [3200, 18, 350, 'talisman2 6 runestone 4'], '纹位 r3 连接「器」与「甲」。冰晶蟹的「壁垒」、雪绒貂的「迅捷」、霜瞳鸮的「凝时」皆是上选：守势、手感与控制，看你缺哪一样。'],
  ['m28', '烛龙闭目', '传说它睁眼为昼，闭眼为夜。此刻极光一寸寸暗下去——它正在闭眼。', [
    ['击败霜穹界主「玄霜烛龙」', { t: 'boss', sp: 'frostwyrm' }]],
    [5200, 32, 900, 'talisman3 3 potion_hp2 4 iceheart 2'], '焰系与影系最为克制，焰冰相激的「融解」尤其致命。天色骤暗、它闭上双目时切莫后退——灯下黑处，它脚边反而最安全；场上升起的烛台要尽早打灭。'],
  // ───── 沧溟界 ─────
  ['m29', '借潮而行', '青岚湖边的渔翁江叟，每夜都点一盏灯。没有人问过他，那灯是给谁看的。', [
    ['抵达沧溟界', { t: 'visit', world: 'tide' }], ['与采珠女·海棠交谈', { t: 'talk', npc: 'npc_haitang' }]],
    [3600, 18, 400, 'kelpnoodle 3 talisman2 4'], '沧溟界有两种开法：在青岚界湖边找江叟，完成「渔火故人」三段任务；或直接在星门献上五枚沧珠（鱼群偶有产出，行商处也能高价购得）。'],
  ['m30', '深海拾珠', '海棠说，蚌不是被撬开的，是被月光骗开的。', [
    ['采集沧珠', { t: 'gather', item: 'pearl', n: 4 }], ['与水系灵兽结契', { t: 'capture', element: 'water', n: 2 }]],
    [4000, 18, 400, 'talisman3 2 coral 6'], '沧珠蚌怕光——光系幻技能让它自己张开。对鱼群施放雷系幻技，或以水雷「感电」一次收尽整群。'],
  ['m31', '真身化灵', '灵阵正中那处空白，忽然睁开了眼。', [
    ['研究「阵眼·真身」', { t: 'tech', id: 'tech_core' }], ['把一只灵兽放进「阵眼」', { t: 'equip', slot: 'core', n: 1 }], ['施展真身幻化', { t: 'cast', key: 'ult', n: 1 }]],
    [4600, 20, 500, 'elixir_atk 2 iceheart 2'], '造成伤害、触发反应都会积攒真气，满后按 V 化为真身。界主级灵兽的真身尤为骇人，若你已与鹿王或炎犀结契，不妨一试。'],
  ['m32', '鲲落沧溟', '海面先是平了，然后整片海都站了起来。', [
    ['击败沧溟界主「沧溟鲲」', { t: 'boss', sp: 'leviakun' }]],
    [7000, 34, 1200, 'talisman3 4 potion_hp2 5 pearl 3'], '沧溟鲲属水与风，雷系双重克制，木系、冰系次之。它跃海坠击前会标出落点；「归墟」漩涡先吸后爆，以翼位幻技挣脱，跑出九米之外。'],
  // ───── 天浮界 ─────
  ['m33', '御风登天', '「上面的门不用钥匙，」海棠抬头，「它听风。三股不同的风一起唱，它才肯开。」', [
    ['与风系灵兽结契', { t: 'capture', element: 'wind', n: 2 }], ['抵达天浮界', { t: 'visit', world: 'sky' }]],
    [4800, 20, 500, 'skycandy 3 feather 10'], '在共鸣祭坛（各界皆有遗迹，亦可自建）前，让灵阵中同时有三只以上风系灵兽，按 F 共鸣。岚隼、云绵羊、风鲤、风车灵、沧溟鲲皆属风；纹位、随行、阵眼都计入。'],
  ['m34', '云上拾星', '云崖把自己系在一只风筝上：「在天上，脚踏实地是个比喻。」', [
    ['与御风匠·云崖交谈', { t: 'talk', npc: 'npc_yunya' }], ['采集雷纹玉', { t: 'gather', item: 'thunderjade', n: 5 }], ['采集星砂', { t: 'gather', item: 'stardust', n: 6 }]],
    [5400, 20, 550, 'cloudsilk 4 talisman3 2'], '坠下浮岛会损失生命并被送回岛上。云绵羊的云垫、苔藤与光桥都能架路；雷纹玉簇以雷系幻技充能亦可采得。'],
  ['m35', '踏雷巡天', '九霄之上，有蹄声。', [
    ['击败天浮界主「九霄雷麒」', { t: 'boss', sp: 'skyqilin' }]],
    [9000, 36, 1500, 'talisman3 5 elixir_reaction 2 thunderjade 4'], '雷麒属雷与风，冰系最为克制。连霆三闪去而复返，横向闪避莫走直线；「九霄雷劫」落下时，离它七八步的那一圈反倒是空的。三闪收势，便是你的回合。'],
  // ───── 幽冥界 ─────
  ['m36', '冥府路引', '无相客收起笑意，第一次把面具扶正：「葬剑古墟二层往下，有张盖着无名官印的纸。那不是给活人用的——所以更值钱。」', [
    ['自葬剑古墟 Ⅱ 阶以上成功撤离', { t: 'extract', realm: 'tomb', tier: 2, n: 1 }], ['抵达幽冥界', { t: 'visit', world: 'shade' }]],
    [7000, 26, 800, 'realmkey 3 revive 1'], '进入裂门时选择「葬剑古墟」与 Ⅱ 阶以上。路引夹在一只贵重容器里，进门后会标出方位，搜到最后一格便会滑出；活着把它带出来，幽冥之门便会开启。同伴在十息之内于同一裂门前应召，便可同行。'],
  ['m37', '忘川渡口', '「喝碗茶再走，」孟七娘把碗推过来，「放心，忘的都是不重要的。」', [
    ['与茶棚主·孟七娘交谈', { t: 'talk', npc: 'npc_mengqi' }], ['采集魂屑', { t: 'gather', item: 'soulshard', n: 10 }], ['与影系灵兽结契', { t: 'capture', element: 'shadow', n: 2 }]],
    [7600, 24, 800, 'darklotus 2 lanternbowl 2'], '幽冥永夜，光系幻技既照路也克敌。暗影祭坛需以光唤醒。魂晶簇在光系作用下产量翻倍。'],
  ['m38', '周流不息', '最后一道灵脉接上时，你听见了自己的心跳——和十一只灵兽的心跳，在同一拍上。', [
    ['研究「灵纹贯通·三」', { t: 'tech', id: 'tech_rune4' }], ['把一只灵兽放进甲兵之间的纹位', { t: 'equip', slot: 'r4', n: 1 }], ['激活共鸣或羁绊', { t: 'resonance', n: 3 }]],
    [8200, 26, 900, 'talisman3 4 elixir_ult 1'], '四纹俱全，灵阵首尾相衔。兵位幻技此刻同时受 r1 与 r4 两道灵纹改写，甲位则受 r3 与 r4——试着让它们互相成全。'],
  ['m39', '九幽烛照', '九盏狐火在河心次第亮起。她回过头，每一条尾巴上都写着一个名字。', [
    ['击败幽冥界主「九幽烛狐」', { t: 'boss', sp: 'ninefox' }]],
    [12000, 40, 2000, 'talisman4 2 potion_sp2 3 netherbar 4'], '烛狐属影与焰，光、水、风系皆可克制。千面画皮时只有一只是真身——拖着九盏灯的那只；「灭烛」之前跑得越远越好；九曜焚天时不停走位，别让两种元素在身上相遇。'],
  // ───── 机巧界 ─────
  ['m40', '天工残卷', '渡叔从船底摸出一只锈死的铜匣：「有个客人忘在船上的，说修好了它，就能修好一座城。」', [
    ['研究「灵路经纬」', { t: 'tech', id: 'tech_circuit' }], ['研究「机巧之心」', { t: 'tech', id: 'tech_mechcore' }], ['组装机巧核心', { t: 'craft', item: 'mechcore', n: 1 }]],
    [9500, 30, 1200, 'gearpart 12 oil 8'], '机巧核心需齿轮、灵路板、蓄灵匣与冥铁锭，在通了电的机巧台上组装。供电可用风轮机，或让雷系灵兽驻守灵枢柱选择「发电」。'],
  ['m41', '天工重启', '星门第一次发出机括的声音，像一个睡了三千年的人清了清嗓子。', [
    ['研究「天工重启」', { t: 'tech', id: 'tech_gearboot' }], ['抵达机巧界', { t: 'visit', world: 'gear' }]],
    [10000, 28, 1200, 'potion_hp3 1 circuit 2'], '研究完成后，在星门面板选择机巧界并献上一枚机巧核心。若你的图鉴已收录三十种灵兽，这扇门会自己打开。'],
  ['m42', '偃师遗梦', '「你是真的，还是我做的？」末代偃师盯着你看了很久，「……算了，都一样。坐。」', [
    ['与末代偃师·偃七交谈', { t: 'talk', npc: 'npc_yanqi' }], ['采集秘银矿', { t: 'gather', item: 'mithrilore', n: 14 }], ['制作蓄灵匣', { t: 'craft', item: 'powercell', n: 2 }]],
    [11000, 28, 1300, 'mithrilbar 3 elixir_harvest 3'], '秘银极硬，建议霜银镐或岩系幻技配「爆裂」「巨化」。沉睡机括以雷系充能即开；过热炉心要用冰系降温。'],
  ['m43', '百工天开', '整座都城的齿轮同时转向同一个方向。然后，它站起来了。', [
    ['击败机巧界主「千机神匠」', { t: 'boss', sp: 'mechtitan' }]],
    [16000, 44, 2800, 'talisman4 3 mithrilbar 6 potion_hp3 2'], '神匠属岩与雷，木系与影系最为克制。它横扫时贴进怀里，磁轨铁牢亮起先往圈外跑；立起的机关臂要尽早拆掉，否则锤影会越来越密。'],
  // ───── 太初界 ─────
  ['m44', '七核归一', '七枚界核悬成一圈，彼此认了出来。第八扇门没有门框，也没有门——只有「开」这个字。', [
    ['抵达太初界', { t: 'visit', world: 'primal' }]],
    [12000, 32, 1500, 'dragonvein 2 revive 1'], '集齐青岚、熔砂、霜穹、沧溟、天浮、幽冥、机巧七枚界核后，任一星门皆可前往太初界。漏了哪一枚，就回那一界去会会它的界主。'],
  ['m45', '鸿蒙初判', '守界人没有影子。他说，这里还没决定光从哪边来。', [
    ['与守界人·太虚交谈', { t: 'talk', npc: 'npc_taixu' }], ['采集混沌石', { t: 'gather', item: 'chaosstone', n: 8 }], ['采集龙脉晶', { t: 'gather', item: 'dragonvein', n: 4 }]],
    [14000, 32, 1600, 'worldseed 1 talisman4 1'], '太初界的矿物至坚，灵兽亦最强。先在高处立起篝火与草床，再徐徐图之。'],
  ['m46', '混沌成金', '九种颜色在坩埚里打了一架，最后握手言和。', [
    ['研究「混沌锻造」', { t: 'tech', id: 'tech_chaos' }], ['炼成混沌金', { t: 'craft', item: 'chaosbar', n: 2 }]],
    [15000, 34, 1800, 'elixir_ult 2 potion_sp2 4'], '混沌金于锻造台炼成。前置科技「机巧之心」所需的蓄灵匣与灵路板，可在机巧界直接采得。'],
  ['m47', '开天', '在有名字之前，它就在这里了。金鳞之下，光与影第一次分开。', [
    ['击败太初界主「太初应龙」', { t: 'boss', sp: 'primordragon' }]],
    [30000, 60, 6000, 'talisman4 5 insight3 1 worldseed 2'], '应龙属光与影，风系可破其影。九曜陨落时别站定；日月轮转要从内外两圈之间穿过；终局「重演鸿蒙」先逃出黑圈，待内圈炸过立刻折返它脚下，避开外圈的落日。备足还魂丹与九转还元丹。'],
  ['m48', '百兽同契', '老者不知何时站在了你身后，像第一天那样拄着杖。「现在可以问了，」他说，「你是谁？」', [
    ['图鉴收录灵兽', { t: 'codex', n: 40 }], ['自 Ⅳ 阶以上秘境撤离', { t: 'extract', tier: 4, n: 1 }]],
    [30000, 60, 5000, 'insight3 1 relic_crown 1'], '剑冢灵、宝匣怪、食梦貘与虚空螳只在秘境中出没，且只有带出来才算数。夜间、雨天、高处，也各有其客。'],
  ['m49', '万象归一', '你低头看自己的手。那枚灵纹还在，只是不再是一枚——是九枚，是五十二枚，是走过的每一条路。\n「我是幻灵师。」你说。青岚的风从门里吹过来，带着新翻泥土的味道。', [
    ['研究「万象归一」', { t: 'tech', id: 'tech_unity' }], ['建造万象碑', { t: 'build', bld: 'monument', n: 1 }]],
    [40000, 80, 10000, 'dragonfeast 3 talisman4 5'], '万象碑以太初界核为眼。此后路仍长：更高阶的秘境、更稀奇的羁绊、一代强过一代的传承，都在等你。'],
]);

const SIDE: QuestDef[] = [
  // ───── 青岚界 ─────
  side('npc_ouye', 's_tools', '好铁不负人', 'm10', '欧冶青掂了掂你腰间的石斧，长叹一声：「我爹要是看见有人拿这个砍树，会从坟里爬出来打我。」', [
    ['研究「精铁锻造」', { t: 'tech', id: 'tech_forge' }], ['打造精铁斧', { t: 'craft', item: 'axe2', n: 1 }], ['打造精铁镐', { t: 'craft', item: 'pick2', n: 1 }]],
    [420, 8, 120, 'ironbar 4 leather 2'], '精铁工具在锻造台打造，需精铁锭与熟革。精铁工具的效率是石器的两倍。'),
  side('npc_ouye', 's_smelt', '无炉炼铁', 'm13', '「真正的老铸师不用炉子，」欧冶青压低声音，「他们让火和石头自己吵一架。」', [
    ['触发反应「熔炼」', { t: 'reaction', id: 'melt', n: 3 }], ['获得赤铜锭', { t: 'gather', item: 'copperbar', n: 8 }]],
    [560, 10, 160, 'talisman2 2 emberbar 2'], '焰系与岩系相激即为「熔炼」，在矿脉上触发可让矿石直接落地成锭。青岚界的石甲豚属岩；焰系的烬尾狸偶有流窜至此，熔砂界更多。'),
  side('npc_ouye', 's_charcoal', '燎原取炭', 'm13', '炉子饿了。欧冶青说，与其劈柴烧炭，不如让树自己想通。', [
    ['触发反应「燎原」', { t: 'reaction', id: 'burn', n: 3 }], ['收集木炭', { t: 'gather', item: 'coal', n: 20 }]],
    [480, 8, 120, 'ironbar 5 sulfur 6'], '焰系与木系相激即为「燎原」。对着树木触发，倒下的便是成品木炭。小心别把自家栅栏也点了。'),
  side('npc_wantong', 's_ledger', '沈万通的账本', 'm06', '「天下之利，不过搬运二字，」沈万通拨着算盘，「把山里的搬到城里，把城里的搬到肚子里。来，先搬三张饼。」', [
    ['交付麦香饼', { t: 'have', item: 'bread', n: 3 }], ['交付灵莓酱', { t: 'have', item: 'berryjam', n: 2 }]],
    [220, 5, 150, 'seed_wheat 6 seed_cotton 4'], '灵麦磨粉（工作台）后可在灶台烤饼；灵莓熬酱。交付任务会从背包中扣除物品。'),
  side('npc_wantong', 's_home', '有家可归', 'm09', '沈万通绕着你的篝火走了一圈，咳了一声：「恕我直言，您这儿的风水，主要是风。」', [
    ['铺设木地基', { t: 'build', bld: 'foundation_wood', n: 6 }], ['竖起木墙', { t: 'build', bld: 'wall_wood', n: 6 }], ['盖上茅草屋顶', { t: 'build', bld: 'roof_wood', n: 6 }], ['安一扇木门', { t: 'build', bld: 'door_wood', n: 1 }]],
    [420, 8, 200, 'cloth 4 honey 2 crystal 2'], '按 B 打开建造。地基与楼板吸附两米网格，墙、门、栅栏吸附网格边。滚轮拉远成俯视角更便于布局。'),
  side('npc_wantong', 's_market', '货通诸界', 'm22', '「一个人的买卖叫赶集，一界的买卖叫坊市，」沈万通两眼放光，「诸界的买卖——叫我。」', [
    ['研究「坊市开张」', { t: 'tech', id: 'tech_market' }], ['建造集市摊', { t: 'build', bld: 'market', n: 1 }], ['交付琉璃', { t: 'have', item: 'glass', n: 12 }]],
    [1800, 12, 600, 'realmkey 2 talisman2 4'], '集市摊可随时售卖物品。熔砂界的琉璃砂入炉即成琉璃，比用石料烧省一半工夫。'),
  side('npc_qingxuan', 's_rain', '甘霖', 'm08', '老者舀起一瓢水又倒回去：「提水是力气，唤雨是交情。你要不要去交个朋友？」', [
    ['与露光蛾结契', { t: 'capture', sp: 'dewmoth', n: 1 }], ['收获作物', { t: 'harvest', n: 12 }]],
    [420, 10, 100, 'fert1 6 seed_tea 3 seed_cotton 3'], '露光蛾只在夜里现身于水边。结契后把它放在「器」位按 R 唤出甘霖云，再配「多重」「巨化」灵纹，一片田一场雨。'),
  side('npc_qingxuan', 's_mutate', '五行点化', 's_rain', '「稻就是稻？那是它没被火吻过。」老者从袖中倒出几粒发烫的谷子。', [
    ['收获赤焰稻', { t: 'harvest', crop: 'firerice', n: 3 }]],
    [900, 14, 240, 'seed_frostrice 3 seed_jaderadish 3 fert2 4'], '灵稻成长期间，以焰系幻技反复命中，便有机会化作赤焰稻。其余作物亦各有所应：冰化霜莓、雷化惊雷麦、风化云棉、影化幽魂瓜、光化日曜花……研究「五行育种」后还可留种续种。'),
  side('npc_qingxuan', 's_ranch', '牧歌', 'm12', '你听，那不是风，是它们在商量今天谁先吃。', [
    ['研究「牧灵之术」', { t: 'tech', id: 'tech_ranch' }], ['建造牧场桩', { t: 'build', bld: 'ranch', n: 1 }], ['建造食槽', { t: 'build', bld: 'trough', n: 1 }], ['调制百果饼', { t: 'craft', item: 'feed_fruit', n: 4 }]],
    [600, 10, 160, 'feed_grass 10 feed_meat 6 honey 4'], '对牧场桩按 F 放养灵兽。心情越好产出越多：让牧养类灵兽驻守附近的灵枢柱，或时常喂食抚摸。'),
  side('npc_qingxuan', 's_breed', '一身两纹', 's_ranch', '「剑谱可以抄，血脉也可以。」老者看着巢中的蛋，难得露出一点慈祥。', [
    ['研究「育灵传承」', { t: 'tech', id: 'tech_breed' }], ['繁育一只灵兽', { t: 'breed', n: 1 }]],
    [1200, 16, 260, 'feed_spirit 8 talisman2 4'], '在育灵巢放入同家族或同元素的一雌一雄。后代可能继承双亲的灵纹作为第二灵纹：放在纹位上时，便是一只抵两只。'),
  side('npc_qingxuan', 's_codex10', '识百兽·初卷', 'm12', '老者递来一本空白册子：「名字要自己写上去才算认识。」', [
    ['图鉴收录灵兽', { t: 'codex', n: 10 }]],
    [900, 14, 200, 'talisman2 5 insight1 1'], '按 L 打开图鉴，未收录的灵兽会给出出没时辰与地点的线索。'),
  side('npc_qingxuan', 's_codex25', '识百兽·中卷', 's_codex10', '册子已有了厚度。老者翻到某一页停了很久，那一页画着一只他认得的灵兽。', [
    ['图鉴收录灵兽', { t: 'codex', n: 25 }]],
    [6000, 30, 900, 'talisman3 4 insight2 1'], '收录达到三十种时，机巧界的星门会自行开启。'),
  side('npc_jiangsou', 's_fishfry', '雷公的渔网', 'm14', '江叟对着空鱼篓叹气：「年轻时我也想过，要是能请雷公帮个忙……」', [
    ['捕获银鳞鱼', { t: 'gather', item: 'fish', n: 12 }], ['制作炭烤银鳞', { t: 'craft', item: 'roastfish', n: 3 }]],
    [420, 8, 140, 'feed_fish 6 talisman1 6'], '对水面的鱼群施放幻技即可捕捞：风、影系能收网，雷系能电鱼，水中雷链还会翻倍弹跳。'),
  // ───── 熔砂界 ─────
  side('npc_saya', 's_icedeal', '冰镇生意', 'm19', '赛雅伸出三根手指：「三碗冰饮，换一个秘密。这个价，在沙海算是白送。」', [
    ['交付炎掌冰饮', { t: 'have', item: 'cactusice', n: 3 }], ['交付桂蜜藕粉', { t: 'have', item: 'lotuspaste', n: 2 }]],
    [1400, 12, 380, 'seed_chili 6 seed_lotus 4 elixir_heat 2'], '灵藕种在水田般湿润的地块里，沧溟与青岚长得最好。种子可在赛雅处购得。'),
  side('npc_saya', 's_glasshouse', '沙中琉璃', 'm19', '「我阿嬷说，沙子做的梦就是琉璃。」赛雅想看一眼真正的琉璃屋。', [
    ['研究「琉璃作」', { t: 'tech', id: 'tech_glass' }], ['搭建琉璃墙', { t: 'build', bld: 'wall_glass', n: 6 }], ['搭建琉璃瓦顶', { t: 'build', bld: 'roof_glass', n: 4 }]],
    [1800, 14, 420, 'crystal 10 seed_crystal 2'], '琉璃砂丘可以镐或岩系幻技开采，也能用「开垦」类技能翻起。'),
  side('npc_wuxiang', 's_relic1', '无相的买卖', 'm23', '「我收故事，也收破烂，」无相客说，「最好是带着故事的破烂。」', [
    ['成功撤离秘境', { t: 'extract', n: 3 }], ['交付饕餮纹鼎', { t: 'have', item: 'relic_bronze', n: 1 }]],
    [3200, 20, 1300, 'realmkey 4 talisman3 2'], '秘宝多藏于玉匣与宝库。残血时别恋战，撤离点引导期间会惊动附近之敌，先清场再站定。'),
  side('npc_wuxiang', 's_relic2', '面具之下', 's_relic1', '无相客第一次显得有些急切：「有一张面具，本来就是我的。」', [
    ['自 Ⅲ 阶以上秘境撤离', { t: 'extract', tier: 3, n: 2 }], ['交付巫祝面具', { t: 'have', item: 'relic_mask', n: 1 }]],
    [9000, 32, 2600, 'realmkey 5 revive 3 insight2 2'], '阶位越高，词缀越凶，珍品也越多。把最贵的一件放进保险格，剩下的再去赌。'),
  side('npc_wuxiang', 's_heart', '喂不饱的东西', 's_relic2', '「它还在跳，」无相客把手按在自己空荡荡的胸口上，「给我。然后忘了见过我。」', [
    ['自饕餮腹渊 Ⅳ 阶以上撤离', { t: 'extract', realm: 'maw', tier: 4, n: 1 }], ['交付饕餮心窍', { t: 'have', item: 'relic_heart', n: 1 }]],
    [24000, 60, 9000, 'talisman4 4 insight3 1'], '腹渊之中毒液与胃酸遍地，净化、浮空与吸血之技最为受用。虚空螳只在此处出没。'),
  // ───── 霜穹界 ─────
  side('npc_xuelan', 's_aurora', '借极光一用', 'm26', '「灯油快用完了，」雪岚望着天，「可天上明明有那么多光。」', [
    ['触发反应「棱镜」', { t: 'reaction', id: 'prism', n: 3 }], ['交付琉璃', { t: 'have', item: 'glass', n: 6 }], ['交付花蜜', { t: 'have', item: 'honey', n: 3 }]],
    [3000, 18, 500, 'iceheart 2 seed_snowlotus 3 crystal 8'], '光系与冰系相激即为「棱镜」。极光鳐属光，夜里出没于霜穹高空；冰系随处可得。'),
  side('npc_xuelan', 's_congee', '不凉的凉粥', 'm26', '雪岚说，她等的那个人最爱喝冷粥，冬天也喝。所以她在雪地里种稻。', [
    ['收获霜华稻', { t: 'harvest', crop: 'frostrice', n: 4 }], ['交付霜华冷粥', { t: 'have', item: 'frostcongee', n: 2 }]],
    [3000, 18, 500, 'seed_frostberry 4 fert2 6 iceheart 1'], '以冰系幻技命中成长中的灵稻，可化霜华稻；种植床可摆在雪原上，旁边放个铜火盆不会碍事。'),
  side('npc_xuelan', 's_icepath', '踏冰寻人', 's_aurora', '湖心有一只结了冰的船，船上有一只没拆的包裹。', [
    ['触发反应「冻结」', { t: 'reaction', id: 'freeze', n: 5 }], ['交付雪莲', { t: 'have', item: 'snowlotus', n: 3 }]],
    [3600, 20, 600, 'frostbar 4 talisman3 2 elixir_cold 2'], '水冰相激即「冻结」，可令水面成桥；冰系幻技单独落在水面也能结出一段冰路。'),
  // ───── 沧溟界 ─────
  side('npc_haitang', 's_electro', '电与鱼', 'm30', '「阿爹教过我一百种捕鱼的法子，」海棠笑，「你这是第一百零一种，也是最不讲理的一种。」', [
    ['触发反应「感电」', { t: 'reaction', id: 'electro', n: 5 }], ['捕获沧溟鱼', { t: 'gather', item: 'bigfish', n: 8 }]],
    [4200, 18, 650, 'pearl 3 oil 6 talisman3 2'], '水雷相激即「感电」，电流会在水中连锁弹跳。雷鳗的「连锁」与泡泡豚的「泡影」是天作之合。'),
  side('npc_haitang', 's_feast', '全鱼宴', 's_electro', '海棠说，等潮水退到第七块礁石，她想请一个人吃饭。菜单已经写好了。', [
    ['烹制沧溟全鱼宴', { t: 'craft', item: 'seafeast', n: 1 }], ['交付沧溟全鱼宴', { t: 'have', item: 'seafeast', n: 1 }]],
    [5600, 22, 900, 'seed_goldlotus 1 pearl 5 seed_dewcabbage 4'], '全鱼宴需研究「仙馔宴席」。灵藻、赤椒皆可在当地或赛雅处备齐。'),
  // ───── 天浮界 ─────
  side('npc_yunya', 's_bridge', '云端架桥', 'm34', '云崖的风筝挂在对面的岛上，已经挂了十年。「总有一天会有路的，」他说，「我不急。」', [
    ['激活羁绊「鹊桥仙」', { t: 'resonance', id: 'queqiao', n: 1 }], ['施展合体技', { t: 'cast', key: 'combo', n: 1 }], ['交付云丝', { t: 'have', item: 'cloudsilk', n: 6 }]],
    [5600, 22, 900, 'skycandy 4 skybar 3 seed_cloudtea 3'], '霜穹界的极光鳐与天浮界的雷羽雀同入灵阵，便成羁绊「鹊桥仙」；合体技「银汉迢迢」（按 Z）能横跨深谷铺出长桥。若早已同阵，将其中一只卸下再放回即可。'),
  side('npc_yunya', 's_petals', '飞花入户', 'm34', '「收庄稼？弯腰的那种？」云崖大为震惊，「你们地上人真是……」', [
    ['触发反应「飞花」', { t: 'reaction', id: 'petals', n: 4 }], ['收获作物', { t: 'harvest', n: 40 }]],
    [5800, 22, 900, 'seed_cloudcotton 4 seed_galaxyfruit 1 stardust 6'], '风木相激即「飞花」：成熟作物会被自动收割，并把种子播回原处。背包里备好种子效果更佳。'),
  // ───── 幽冥界 ─────
  side('npc_mengqi', 's_soup', '不忘汤', 'm37', '孟七娘的茶棚有一味招牌，喝了能忘。她最近想研究一味新的，喝了能记起来。', [
    ['交付幽菇烩饭', { t: 'have', item: 'ghostrisotto', n: 2 }], ['交付幽昙酿', { t: 'have', item: 'nightwine', n: 1 }]],
    [8200, 26, 1200, 'seed_darklotus 3 seed_soulpumpkin 4 soulthread 2'], '以影系幻技点化香菇可得幽影菇；幽昙可在冥河畔采集，也可由月华花影化而来。'),
  side('npc_dushu', 's_ferry', '渡船要油', 'm37', '「三千年没停过桨，」渡叔拍拍船舷，「它不说，但我听得出来，它吱呀得比以前重了。」', [
    ['交付灵油', { t: 'have', item: 'oil', n: 8 }], ['交付幽木', { t: 'have', item: 'netherwood', n: 12 }], ['触发反应「湮灭」', { t: 'reaction', id: 'annihilate', n: 3 }]],
    [8600, 26, 1300, 'netherbar 4 elixir_ult 1 realmkey 2'], '灵油可在炼丹炉以灵藻与鱼榨取。光影相激即「湮灭」，能把冥河上的旧怨一并抹去。'),
  // ───── 机巧界 ─────
  side('npc_yanqi', 's_array', '家即是阵', 'm42', '偃七看过你家的图纸，沉默良久：「你把灵阵种在院子里了。……很好。再种大一点。」', [
    ['建造纹柱', { t: 'build', bld: 'runepillar', n: 2 }], ['让灵兽驻守设施', { t: 'station', n: 6 }]],
    [12000, 32, 1800, 'mithrilbar 4 powercell 1'], '纹柱会把灵纹借给八米内的灵枢柱：多重＝多几个目标，巨化＝更大的范围，回响＝更多的产出，迅捷＝更快的节奏。'),
  side('npc_xiaochi', 's_xiaochi', '齿轮会做梦吗', 'm42', '小齿捧着一块蜜糕，看了很久：「数据里说，它是甜的。可是，『甜』的数据在哪里？」', [
    ['交付蜜糕', { t: 'have', item: 'honeycake', n: 1 }], ['交付蓄灵匣', { t: 'have', item: 'powercell', n: 1 }], ['交付月华锦', { t: 'have', item: 'moonsilk', n: 1 }]],
    [12000, 30, 1500, 'circuit 4', { sp: 'gearmouse', lv: 42 }], '月华锦需研究「雅居清供」后在织机织造。小齿有一位小朋友，似乎很想跟你走。'),
  // ───── 太初界 ─────
  side('npc_taixu', 's_nine', '九元俱在', 'm45', '「把它们全部叫来，」太虚说，「九种颜色都到齐的时候，这里会很吵。我很久没听过吵闹了。」', [
    ['触发元素反应', { t: 'reaction', n: 60 }], ['激活共鸣或羁绊', { t: 'resonance', n: 6 }]],
    [22000, 45, 3000, 'dragonvein 4 talisman4 3 seed_kingginseng 2'], '灵阵十一位足以容下九种元素。共鸣统计包含纹位、阵眼与随行。'),
  side('npc_taixu', 's_seed', '种下一个世界', 's_nine', '太虚摊开手，掌心有一粒会呼吸的种子：「我守了它很久。现在它想看看，有人住的地方是什么样子。」', [
    ['收获九品金莲', { t: 'harvest', crop: 'goldlotus', n: 3 }], ['收获参王', { t: 'harvest', crop: 'kingginseng', n: 2 }], ['建造界木盆栽', { t: 'build', bld: 'worldtree', n: 1 }]],
    [26000, 50, 4000, 'worldseed 2 fert3 10 dragonfeast 1'], '金莲由灵藕光化而来，参王由灵参木化而来。龙脉沃土与虹霓反应能大幅提升品质。'),
];

const GATES: QuestDef[] = [
  // ───── 渔火故人（解锁沧溟界） ─────
  gate('npc_jiangsou', 'q_tide1', '渔火故人·其一', 'm15', '五十年前，湖底有一道门。江叟与采珠的海棠隔门相望，约好退潮就回。那夜星门熄了，潮再没退过。他于是每晚点一盏灯，好让她认得路。', [
    ['捕获银鳞鱼', { t: 'gather', item: 'fish', n: 6 }], ['交付银鳞鲜汤', { t: 'have', item: 'fishsoup', n: 2 }], ['交付花蜜', { t: 'have', item: 'honey', n: 2 }]],
    [900, 12, 260, 'talisman2 3 seed_lotus 3'], '银鳞鲜汤需研究「人间烟火」，用银鳞鱼、香菇与灵草在灶台熬煮。这是海棠教他的方子，他自己总煮不对。'),
  gate('npc_jiangsou', 'q_tide2', '渔火故人·其二', 'q_tide1 m22', '「灯油换了三百回，火总是灭，」江叟摩挲着旧灯罩，「听说熔砂界有一种火，掉进海里也不会熄。」', [
    ['交付熔核', { t: 'have', item: 'magmacore', n: 2 }], ['交付琉璃', { t: 'have', item: 'glass', n: 8 }], ['触发反应「蒸腾」', { t: 'reaction', id: 'steam', n: 3 }]],
    [2600, 18, 480, 'talisman2 5 cactusice 3'], '焰水相激即「蒸腾」，正是那种落进水里仍在燃烧的火。熔核出自熔砂界的熔核喷口与界主。'),
  gate('npc_jiangsou', 'q_tide3', '渔火故人·其三', 'q_tide2 m26', '不灭的渔火照进湖心，水下有什么亮了一下，像是回应。江叟扶着船舷，忽然不敢往下看：「……你替我去吧。替我看看，她还认不认得这盏灯。」', [
    ['交付冰心', { t: 'have', item: 'iceheart', n: 2 }], ['交付月华花', { t: 'have', item: 'moonflower', n: 4 }], ['交付桂蜜藕粉', { t: 'have', item: 'lotuspaste', n: 1 }]],
    [4200, 26, 900, 'pearl 2 talisman3 2', { sp: 'bubblefin', lv: 20 }], '冰心定潮，月华引路。交付之后，沧溟界的星门便会应声而开。桂蜜藕粉是带给海棠的，请小心不要自己吃掉。'),
  gate('npc_haitang', 'q_tide4', '渔火故人·尾声', 'q_tide3 m29', '海棠接过那盏灯，指腹擦过灯罩上一道旧裂痕，半晌才笑：「他还是没学会挑鱼刺，对不对？」', [
    ['与渔翁·江叟交谈', { t: 'talk', npc: 'npc_jiangsou' }], ['绘制一张连通两岸的星图', { t: 'craft', item: 'starchart', n: 1 }]],
    [5200, 26, 1200, 'pearl 4 seafeast 1 coral 8'], '回青岚界湖边，把海棠的话带给江叟；星图在观星台绘制，绘好后回来交给海棠。'),
  // ───── 其余诸界的门径 ─────
  gate('npc_haitang', 'q_sky1', '风起天阙', 'm30', '「风系的灵兽都不爱落地，」海棠说，「你得先让它们觉得，跟着你也算是在飞。」', [
    ['建造或寻访共鸣祭坛：研究「九元共鸣」', { t: 'tech', id: 'tech_altar' }], ['与风系灵兽结契', { t: 'capture', element: 'wind', n: 3 }]],
    [4600, 20, 700, 'windstone 16 feather 16 elixir_haste 3'], '三只风系灵兽同时上阵（兵、翼、器、甲、纹、眼、随皆可），在共鸣祭坛前按 F，天浮界即开。'),
  gate('npc_wuxiang', 'q_shade1', '准予过境', 'm28', '「那张纸我见过一次，」无相客比了个大小，「在一口空棺材里。棺材的主人出门了，还没回来。」', [
    ['自葬剑古墟成功撤离', { t: 'extract', realm: 'tomb', n: 2 }], ['收集残剑', { t: 'gather', item: 'swordfrag', n: 6 }]],
    [6000, 24, 900, 'realmkey 4 revive 1 salve 3'], '冥府路引只在葬剑古墟 Ⅱ 阶以上出现，每一趟都有，藏处会标在地图上。先在 Ⅰ 阶熟悉撤离点的脾气，再下深处。'),
  gate('npc_dushu', 'q_gear1', '铜匣里的城', 'm39', '「修好它的法子有两个，」渡叔说，「一个是修好它。另一个，是认识够多的朋友——总有一个会修。」', [
    ['图鉴收录灵兽', { t: 'codex', n: 30 }]],
    [9000, 32, 1600, 'mechcore 1 talisman3 4'], '图鉴收录三十种灵兽可直接开启机巧界；此外也可研究「天工重启」并献上机巧核心。'),
];
export const QUESTS: QuestDef[] = [...MAIN, ...SIDE, ...GATES];

/** 商店：[物品, 进价] 简写 "id 价 id 价" */
const shop = (s: string) => ({ sell: stacks(s)!.map(x => ({ id: x.id, price: x.n })) });
export const NPCS: NpcDef[] = [
  { id: 'npc_qingxuan', name: '青玄', title: '引路师尊', world: 'verdant', look: { hue: 200, hat: 'bun', robe: '#e6ece8' }, lines: [
    '灵兽不是器物。它肯为你化剑，是因为它信你不会拿它去做亏心事。',
    '兵、翼、器、甲，四位成环；中间的纹，便是它们彼此说话的法子。',
    '从前八界本是一界。后来大家意见不合，天就裂成了八片。',
    '你问我多大年纪？这棵苍梧木还是我浇的第一瓢水。',
    '同一招水法，落在敌人身上是兵，落在田里是雨。区别只在你心里想着什么。',
    '别急着赶路。会种田的幻灵师，往往比只会打架的走得更远。'],
    shop: shop('talisman1 24 bandage 14 potion_hp1 42 recallscroll 90 seed_rice 8 seed_radish 8 paper 12') },
  { id: 'npc_wantong', name: '沈万通', title: '行商', world: 'verdant', look: { hue: 30, hat: 'straw', robe: '#b9813f' }, lines: [
    '哎哟，贵客！小店童叟无欺，童和叟另说。',
    '八界的钱都叫灵玉，这是世上唯一没吵过架的事。',
    '多余的矿石木头尽管拿来，我按重量收，按良心给价。……良心轻，您多担待。',
    '听说有人把种出来的灯笼瓜卖到了幽冥界，那边正缺照明，啧，天才。',
    '人可以没有房子，但不能没有箱子。这是我爹破产前说的最后一句话。'],
    shop: shop('seed_wheat 8 seed_cabbage 10 seed_pumpkin 14 seed_berry 12 seed_cotton 12 seed_tea 18 seed_mushroom 8 seed_herb 8 seed_moonflower 32 rope 12 bone 10 cloth 34 honey 30 egg 18 milk 20 feed_grass 14 feed_fruit 26 crystal 48') },
  { id: 'npc_ouye', name: '欧冶青', title: '铸师', world: 'verdant', look: { hue: 12, hat: 'none', robe: '#7a4b3a' }, lines: [
    '铁有脾气，你越急它越脆。人也一样。',
    '我祖上铸过一柄不开锋的王剑。问为什么？因为当年用不着。',
    '你那只石甲豚不错。借我两天？……看一眼总行吧。',
    '火吻过石头，石头会哭，哭出来的就是锭子。这叫「熔炼」。',
    '后期全靠幻技开矿？哼。……那镐子记得还我，还能回炉。'],
    shop: shop('coal 7 copperore 9 ironore 15 copperbar 32 ironbar 56 glass 24 leather 38 gearpart 58') },
  { id: 'npc_jiangsou', name: '江叟', title: '渔翁', world: 'verdant', look: { hue: 210, hat: 'straw', robe: '#5f7f8f' }, lines: [
    '嘘——鱼听得懂叹气，听不懂说话。',
    '这湖底下有一道门，退潮的时候能看见一点光。五十年没退过潮了。',
    '灯不是给我自己点的。……你别问了，钓你的鱼。',
    '露光蛾爱在后半夜来喝水。你站远些，别让影子落在水面上。',
    '海棠……啊，没什么。我说今年的海棠花，开得真早。'],
    shop: shop('fish 18 feed_fish 28 kelp 18 seed_lotus 24 shell 32 silk 44 pearl 280') },
  { id: 'npc_saya', name: '赛雅', title: '驼铃商', world: 'ember', look: { hue: 340, hat: 'turban', robe: '#d9743a' }, lines: [
    '欢迎来到熔砂界！先喝水，再说话，最后谈钱。',
    '我们不说「再见」，说「愿你有影子」。在这儿，影子比金子值钱。',
    '沙丘会走路。昨天的路，今天就只是昨天的了。',
    '焚岳炎犀翻身的时候，整片沙海都跟着起浪。你若要去找它，请先结清账单。',
    '夜里会变冷，别把冰饮喝完——也别只带冰饮。'],
    shop: shop('cactusice 58 cactusfruit 22 seed_chili 16 seed_lotus 24 elixir_heat 98 sulfur 20 glasssand 16 obsidian 32 spiritink 64 talisman2 90 tea 24') },
  { id: 'npc_wuxiang', name: '无相客', title: '秘境掮客', world: 'ember', look: { hue: 280, hat: 'mask', robe: '#2f2a45' }, lines: [
    '裂隙后面不是别处，是这里的背面。',
    '三样东西别带进去：贪心、犹豫，还有借来的灵兽。',
    '夺宝者？那是客气的叫法。他们也用幻技，下手比野兽有礼貌，但也更准。',
    '保险格里放最贵的，心里放最远的撤离点。这是活得久的人教我的。',
    '你问我长什么样？我也很久没见过了。'],
    shop: shop('realmkey 220 bandage 14 potion_hp1 42 potion_sp1 55 salve 115 revive 340 recallscroll 90 voiddust 95') },
  { id: 'npc_xuelan', name: '雪岚', title: '守灯人', world: 'frost', look: { hue: 195, hat: 'fur', robe: '#dfe9f5' }, lines: [
    '灯亮着，就说明还有人在。风雪里，这一句话就够了。',
    '极光是烛龙睡着时做的梦。颜色越亮，梦越好。',
    '他说去湖心取个包裹，一会儿就回来。……已经是第七个冬天了。',
    '冰面走稳些。会唱歌的那种冰可以踩，不出声的不行。',
    '你带来的火，能分我一点吗？谢谢。'],
    shop: shop('hotpot 130 elixir_cold 98 fishsoup 70 wool 28 coal 7 frostpine 32 seed_ginseng 64 iceheart 170 feed_mineral 32') },
  { id: 'npc_haitang', name: '海棠', title: '采珠女', world: 'tide', look: { hue: 350, hat: 'flower', robe: '#3f9fb8' }, lines: [
    '潮水记得一切，只是它从不说。',
    '蚌要在月光下才肯开口，跟人一样。',
    '我年轻的时候——好吧，在这片海里，没有谁真的变老。',
    '沧溟鲲每百年换一次气。算算日子……你最好先学会憋气。',
    '岸上那盏灯，每晚都亮。我知道的，一直都知道。'],
    shop: shop('pearl 110 coral 34 kelp 16 bigfish 92 ink 32 oil 34 kelpnoodle 62 seed_starfruit 52 talisman2 90 feed_fish 28') },
  { id: 'npc_yunya', name: '云崖', title: '御风匠', world: 'sky', look: { hue: 160, hat: 'none', robe: '#8fd3c0' }, lines: [
    '别往下看。……好吧，看一眼也行，挺好看的。',
    '云是软的，但不是每一朵都愿意被踩。先打个招呼。',
    '雷麒打喷嚏的那天，我丢了一只风筝、两只鞋。',
    '天上没有路，所以每条路都是新的。',
    '地上人总问我怕不怕掉下去。我倒想问问，你们怕不怕飞不起来？'],
    shop: shop('skycandy 110 skyfruit 48 cloudsilk 74 feather 14 stardust 92 windstone 24 elixir_haste 105 talisman3 280 seed_cloudtea 44') },
  { id: 'npc_mengqi', name: '孟七娘', title: '忘川茶棚主', world: 'shade', look: { hue: 260, hat: 'hood', robe: '#4a3a63' }, lines: [
    '客官打尖还是住店？住店的话，要先问问你是不是活的。',
    '我这茶不收钱，收一段你不想要的回忆。',
    '九幽烛狐以前也来喝茶。后来她记起了太多名字，就再没来过。',
    '忘川不宽，是渡河的人心事太重，船才走得慢。',
    '你身上有太阳晒过的味道。真好，让我多闻一会儿。'],
    shop: shop('nightwine 235 soulshard 82 darklotus 98 seed_soulpumpkin 46 cloudteacup 150 potion_sp2 210 salve 115 feed_spirit 45') },
  { id: 'npc_dushu', name: '渡叔', title: '冥河摆渡人', world: 'shade', look: { hue: 220, hat: 'straw', robe: '#2f3a4a' }, lines: [
    '上船。不上？那站远点，水会认人。',
    '船钱一枚灵玉，三千年没涨过价。物价局那位还在排队等船。',
    '别捞水里的东西。它们不是掉了，是放下了。',
    '有个戴面具的常坐我的船，每次都说同一句话：「这次是真的回去了。」',
    '对岸？对岸也没什么，就是没有我。'],
    shop: shop('netherwood 46 netherore 58 bone 12 revive 340 realmkey 220 recallscroll 90 talisman3 280') },
  { id: 'npc_yanqi', name: '偃七', title: '末代偃师', world: 'gear', look: { hue: 40, hat: 'gear', robe: '#8a6f4a' }, lines: [
    '这座城有十万个零件，我修好了九万九千九百九十九个。剩下那个是我。',
    '千机神匠是我师祖造的。它一直在等下班的钟声，可没人记得造钟。',
    '傀儡没有灵魂？那你说说，它为什么每晚都朝着月亮的方向停机？',
    '灵路和经脉是一回事。所以好偃师都懂点推拿。',
    '别碰那个拉杆。……你已经拉了是吧。没事，反正只是我的晚饭。'],
    shop: shop('gearpart 58 circuit 210 oil 34 powercell 340 mithrilore 88 ironbar 56 potion_hp2 165 elixir_harvest 110') },
  { id: 'npc_xiaochi', name: '小齿', title: '自醒傀儡', world: 'gear', look: { hue: 180, hat: 'gear', robe: '#b8c4c9' }, lines: [
    '你好。检测到：活物。检测到：微笑。……微笑的用途是什么？',
    '我的名字是自己取的。偃师大人说，这是第一个「不在图纸上」的零件。',
    '昨夜停机时，我看见了没有录入过的画面：一片很大的水。这叫「故障」，还是「梦」？',
    '本店商品均经过三千次试吃。备注：我没有味觉。',
    '您的灵兽在看我。请转告它：我也在看它。'],
    shop: shop('feed_mineral 32 feed_spirit 45 feed_royal 190 honeycake 88 thunderpancake 150 bandage 14 potion_sp1 55 lens 120 talisman3 280') },
  { id: 'npc_taixu', name: '太虚', title: '守界人', world: 'primal', look: { hue: 0, hat: 'crown', robe: '#1f1b2e' }, lines: [
    '你来过这里。不是以前，是以后。',
    '第一道光落下来的时候，应龙正在打哈欠。所以天地间有了风。',
    '世界种不是种子。它是一个问题，种下它的人就是答案。',
    '青玄？那孩子还拄着拐杖吗？告诉他，树可以不用再浇了。',
    '万象归一，不是变成一样，是终于听得见彼此。'],
    shop: shop('chaosstone 220 dragonvein 340 insight2 480 revive 340 potion_hp3 640 talisman4 980 realmkey 220 dragonfeast 1500') },
];
