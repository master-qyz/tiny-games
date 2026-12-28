// 还没做完的东西。planNight / offer / canBuy / tonight / owned 遇到就当它不存在：跳过、不显示、不报错。
// 前缀：beat: 规矩　treat: 小新鲜　place: 地点　big: 大活　relic: 老物件　shop: 店　plaza: 广场摆设　kit: 道具和伙计
// 做完哪样，由当批的底座值守把它从这里删掉。七批结束必须是空的。
// 永远不进这张表的：信用社、快搬公司现有的样子、副驾驶白带的那位兔子——没有它们连第一单都打不了。
const list = (pre, ids) => ids.split(' ').filter(Boolean).map((id) => pre + id);
export const SOON = new Set([
  ...list('beat:corner.', 'cover alarm relic kick tier2 tier3'),
  ...list('beat:savings.', 'cut locks tier2 tier3'),
  ...list('beat:jewel.', 'tier2 tier3'),
  ...list('beat:central.', 'tier2 tier3'),
  ...list('beat:museum.', 'tier2 tier3 fakecat'),
  ...list('beat:reserve.', 'tier2 tier3'),
  ...list('beat:zero.', 'mini1 mini2 mini3 act1'),
  ...list('treat:bad.', 'W E M'),
  ...list('treat:list.', 'payday gold coin box art big'),
  ...list('treat:ev.', 'rain blackout market armored sprinkler roadwork'),
  ...list('treat:job.', 'forty encore silent twotrips twelve'),
  ...list('treat:skill.', 'slide brick bank spree ride'),
  ...list('place:', 'savings jewel central museum reserve zero casino mansion mint port'),
  ...list('big:', 'coin bell eye plaque fakecat whisker paw'),
  ...list('relic:', 'pot parrot cannon chair fish wax jukebox engine piano tumbler dragon goose'),
  ...list('shop:', 'garage noodle tea grocer barber laundry gallery club'),
  ...list('plaza:', 'lamp chess grill line lantern candy toycar tree teatable dance tiger bed press anchor'),
  ...list('kit:', 'jack trailer twin vacuum mitts score tramp tray strap skates hammer horn dyna cape ticker hoodie paws steth uniform roadster loupe whistle'),
  ...list('kit:', 'bear raccoon hacker driver'),
]);
/** 做好了没有：ready('shop', 'tea')。规则函数一律走这一句 */
export const ready = (kind, id) => !SOON.has(`${kind}:${id}`);
