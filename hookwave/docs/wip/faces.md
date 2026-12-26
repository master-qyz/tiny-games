# 人物立绘 · face 字段约定（图标与立绘同事写，跟主线同事对）
立绘按 **NpcDef.id** 查我这边的专属配方（`src/ui/portrait/people*.ts`），所以 npcs.ts 里的 face 只要保证 3D 小人能用即可，不必为立绘操心。
id 若有增删改名，在本文件末尾记一行，我会补画。认不出的 id 才按 face 通用捏一张。
face 新词表（中性，3D 与立绘通用；旧的 douli toujin guanmao 等我都当成新词处理）：
- hat：bucket 渔夫帽 / cap 棒球帽 / beanie 针织帽 / sunhat 宽檐帽 / bandana 头巾 / hood 兜帽 / hardhat 安全帽 / goggles 护目镜推在额头 / headphones 耳机 / visor 遮阳帽 / trapper 护耳帽 / captain 船长帽 / headset
- hair：short long bun tail braid locs afro coily curly buzz bald messy spiky bob mohawk topknot twin pigtails waves shaved
- extra：beard goatee stubble mustache glasses shades freckles scar earring apron overalls wetsuit hoodie vest scarf tattoo prosthetic hearingaid wheelchair cane rosy big thin book lantern hammer tape whistle flashlight broom basket

## 我的人物设定（年龄·肤色·体型·标志物），3D 同事可照着捏
看图：`.shots/final/ui/art-people-*.png`、`art-bust.png`。颜色都是立绘里实际用的主色。
| id | 一眼认得出的东西 |
|---|---|
| you | 暖棕肤色，深褐短发一撮翘着，雀斑；珊瑚橙帽衫胸前一道白，脖子上荧光黄绿耳机 |
| nana | 同样的暖棕肤色；黄渔夫帽橙帽圈，别着青色亮片假饵与红鱼别针；两侧白卷发、红耳坠、一颗金牙；蓝外套黄领、蓝白海魂衫 |
| halvard | 瘦长脸、银灰短须、深蓝针织帽、人字纹高领毛衣，胸前红提灯 |
| juno | 深肤色，脏辫高束、粉色发珠，白粉大耳机，耳侧别音叉；紫 T 恤 + 芥黄工装背带 |
| tunde | 宽肩厚颈，平顶短发、整齐大胡子，耳上黄铅笔；牛仔衬衫、胸口卷尺 |
| pip | 两团蓬蓬头（红、青发绳），缺一颗门牙，耳后蜡笔，黄雨衣红扣 |
| rook | 黑帽沿缺一口、红色山形标，黑直发，立领黑外套两道红 |
| quill | 秃顶、银发往两侧飘，鹰钩鼻，金圆镜，格纹棕西装、红波点领结，耳后蓝笔 |
| mirage | 铂金齐短发，发光面罩，紫披肩彩色波纹，挂满小物件 |
| rosa | 卷发、红波点头巾，甜甜圈耳环，青 T 恤、红波点白围裙 |
| gus | 红脸只剩一圈墨镜印，白海象胡，破檐草帽，红花衬衫，大块头 |
| tomas | 橙安全帽，双耳青色助听器，灰山羊胡，荧光背心，肩上一盘缆绳 |
| wren | 竖起的棕色鸟冠头青色发尖，黄橙条纹大围巾，橙羽毛耳坠 |
| hollis | 火红大卷发连着大胡子，彩条背心，胸前大喇叭 |
| odile | 深肤色小个子，白云般的头发里长着花，粉框大圆镜，绿开衫；坐轮椅，紫椅背、藤蔓缠把手 |
| freya | 铂金寸头，额上橙护目镜，宽肩，皮围裙；左侧画面那只手是钢制义肢，握锤 |
| dante | 十来岁，酒红炸刺头，半条眉毛烧掉，蓝背带裤、黄手套，项链是鱼钩 |
| salma | 宽檐帽粉帽圈，长波浪发，鼻梁盐晶，白亚麻衫 |
| marigold | 巨大橙色爆炸头，单眼金放大镜，紫听诊器，白大褂别一朵花 |
| buddy / ash | 同一个人：乱发、额上创可贴、米色大毛衣、空白名牌 → 头发梳好、船长外套、橙围巾、名牌写上了字 |
| clank | 方脸，钢灰八字大胡，掀起的焊接面罩，红护耳，机械手 |
| watts | 白发被电得笔直，橙框黄镜片，黄雨衣黑胶手套 |
| thirteen | 白顶船长帽写着 13，灰挑染长卷发，红大衣左襟十三道划痕，金耳环 |
| tick | 油亮偏分，细八字胡，额上单目修表镜，青领结、紫条纹马甲、怀表链 |
| lumi | 齐刘海黑长直，内层荧青，脸上荧光点，青绿帽衫，抱一罐萤火 |
| maple | 自织绿帽粉绒球，两条红褐辫子插织针，橙条大围脖，红毛衣 |
| inch | 极窄长脸，护耳帽，小红圆镜，脖子上绕黄软尺 |
| kit | 橙派克大绒毛帽，短卷发，黄哨子挂荧光绳 |
| puff | 积云一样的白发别着橙鱼，紫眼睛，淡紫背带裤彩虹条 |
| sweep | 深肤色，云朵大白胡，藏青报童帽，蓝背带裤，肩上大扫帚 |
| barnacle | 长藤壶的青色旧收音机，奶油色面板、橙提手 |
| 猫 | biscuit 胖橘墨镜红项圈铅笔 · noodle 瘦长虎斑叼一根面 · soot 煤黑橙眼头顶冒烟红黄围巾 · rivet 灰、缺耳、单眼铜镜 · fuzz 三花炸毛 · glowstick 暹罗三道荧光圈 · mochi 白长毛小红帽 · nimbus 白胖趴云上睡 |

## 变更记录

- 第二轮：全部 id 已有专属立绘；data 里若再加人，不画也会按 face 捏一张。
