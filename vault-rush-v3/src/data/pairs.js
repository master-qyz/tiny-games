// 选道具时看的做法、成功时的短句。伙计用同一条，留在车里的两位不接货。
import { L } from '../i18n.js';
const pair = (a,b,how,say,sound,fx) => ({a,b,how,say,sound,fx});
export const PAIRS = {
  trayWok:pair('tray','wok',L('端到锅边，整盘下锅','Launch the whole tray at the wok'),L('整盘下锅！','One tray, coming up!'),'parrotdao','coin'),
  trayBed:pair('tray','tramp',L('床边倒盘，近了进车，远了散开','Tip by the mat. Loot bounces into a nearby van or scatters'),L('排队蹦！','One bounce each!'),'belljing','confetti'),
  jackBed:pair('jack','tramp',L('把提款机或保险柜推到床边弹上车','Roll an ATM or safe to the mat and launch it'),L('整柜起飞！','Safe flight!'),'clank','spark'),
  vacBed:pair('vacuum','tramp',L('背着真空砖到床边弹上车','Launch packed cash bricks from the mat'),L('飞砖投递！','Air mail!'),'boing','coin'),
  smashTray:pair('hammer','tray',L('一锤开柜，盘子接货','Smash a case and catch loot on the tray'),L('碎的是柜，满的是盘！','Broken case, full tray!'),'gold','spark'),
  smashWok:pair('hammer','wok',L('锅边砸柜，散货蹦进锅','Smash by the wok to launch loose loot'),L('爆炒金银！','Stir-fried treasure!'),'doorbang','cash'),
  crewTray:pair('crew','tray',L('放下盘，伙计路过就上菜','Park the tray for crew deliveries'),L('伙计上菜！','Service, please!'),'pickup','dust'),
  crewWok:pair('crew','wok',L('在伙计回程路上架锅','Set the wok on the crew’s way back'),L('伙计掌勺！','Chef on duty!'),'potgong','star'),
  callTray:pair('whistle','tray',L('盘边吹哨，伙计来加菜','Call the crew to fill a parked tray'),L('再来一盘！','Another round!'),'whistle2','cash'),
  callWok:pair('whistle','wok',L('锅边吹哨，伙计送货下锅','Whistle by the wok for a crew delivery'),L('催菜成功！','Rush order!'),'whistle3','confetti'),
  jackWok:pair('jack','wok',L('大件推到二级锅边就弹','Roll big loot onto a Lv. 2 wok'),L('大件也颠勺！','Heavy stir-fry!'),'hammerup','spark'),
  twinWok:pair('twin','wok',L('用二级锅接钢索上的金像','Reel a statue onto a Lv. 2 wok'),L('金像脱钩起飞！','Statue cleared for takeoff!'),'rare','coin'),
  vacTray:pair('vacuum','tray',L('吸来的钞票直接上盘','Vacuum cash straight onto the tray'),L('砖茶一盘！','A tray of bricks!'),'brick','cash'),
  vacWok:pair('vacuum','wok',L('贴着锅吸，真空砖下锅','Vacuum by the wok to launch bricks'),L('锅里添砖！','Brick soup!'),'flip','smoke'),
  capeWok:pair('cape','wok',L('锅边抖布，保安飞天','Wave by the wok to launch guards'),L('保安，翻个面！','Flip the guard!'),'oleho','smoke'),
  capeBed:pair('cape','tramp',L('床边抖布，弹走保安','Lure guards onto the trampoline'),L('保安原路弹回！','Return to sender!'),'capeflap','star'),
  skateTray:pair('skates','tray',L('松手滑行，盘子稳稳接货','Coast to stack fast and steady'),L('滑着上菜！','Meals on wheels!'),'catchpaw','dust'),
};
