// 37 级底子（人和车）。每一级都要换一副看得见的样子。
//   ch[i]    第 i+1 级从第几章起能买；price[i] 多少钱（= 尺子 × 几单，见 tune/eco.js 的 cost / first，eco.test 核对）
//   eff      属性：[没买, 1 级, 2 级, …]，直接盖在 BODY 上，见 game/stats.js
//   look     每一级的外形名；模型认的是旧等级数，用 oldLv 换
import { L } from '../i18n.js';

export const GEAR = {
  backpack: { name: L('背包', 'Backpack'),        max: 4, ch: [1, 2, 3, 5],    price: [3500, 25000, 40000, 95000],
    desc: L('一趟带走更多钞票和细软', 'Carry more cash and small stuff per trip'), eff: { bagCap: [2, 3, 4, 6, 8] },
    look: [L('帆布双肩包', 'Canvas Backpack'), L('登山大包', 'Hiking Pack'), L('钢架行囊', 'Steel-Frame Pack'), L('移动金库包', 'Walking Vault')] },
  gloves:   { name: L('手套', 'Gloves'),          max: 4, ch: [1, 2, 4, 6],    price: [5500, 25000, 60000, 150000],
    desc: L('扫钞、叠金更快，开锁亮区更宽', 'Faster scooping and stacking, wider lock zone'), eff: { grabRate: [5.5, 6.6, 7.9, 9.4, 11], stackRate: [2.4, 2.9, 3.5, 4.1, 4.8], lockZone: [1, 1.12, 1.25, 1.4, 1.55] },
    look: [L('防滑工装手套', 'Grip Work Gloves'), L('加厚护指', 'Padded Fingers'), L('机械拳套', 'Mechanical Fists'), L('动力金拳', 'Power Fists')] },
  exo:      { name: L('护臂', 'Arm Braces'),      max: 4, ch: [1, 2, 4, 6],    price: [9000, 25000, 60000, 150000],
    desc: L('金塔叠得更高，抱重货走得更快', 'Taller gold towers, less slowdown'), eff: { stackMax: [8, 10, 12, 14, 16], loadSlow: [1, .88, .76, .65, .55] },
    look: [L('护臂支架', 'Brace Frame'), L('肩臂外骨骼', 'Shoulder Exoskeleton'), L('全身外骨骼', 'Full Exoskeleton'), L('黄金动力骨架', 'Golden Power Frame')] },
  shoes:    { name: L('跑鞋', 'Sneakers'),        max: 3, ch: [1, 3, 5],       price: [11000, 40000, 95000],
    desc: L('跑得更快，更不容易累', 'Run faster, tire slower'), eff: { moveSpeed: [4.3, 4.65, 5, 5.4], staminaDrain: [17, 15, 13.2, 11.6] },
    look: [L('静音跑鞋', 'Quiet Runners'), L('气垫高帮靴', 'Air-Cushion High-Tops'), L('喷射跑靴', 'Jet Boots')] },
  jammer:   { name: L('信号干扰器', 'Jammer'),    max: 3, ch: [1, 3, 5],       price: [13000, 40000, 95000],
    desc: L('安静的时间更长', 'More quiet time'), eff: { timeBonus: [0, 4, 8, 12] },
    look: [L('耳机天线', 'Headset Antenna'), L('背负天线', 'Backpack Antenna'), L('旋转雷达', 'Spinning Radar')] },
  cargo:    { name: L('车厢', 'Cargo Bay'),       max: 5, ch: [1, 2, 4, 5, 6], price: [8000, 25000, 60000, 95000, 150000],
    desc: L('车位更多，才搬得更多', 'More space, more loot'), eff: { vanSlots: [12, 16, 20, 28, 38, 48] },
    look: [L('车顶货架', 'Roof Rack'), L('侧挂货箱', 'Side Boxes'), L('高顶货厢', 'High-Roof Box'), L('双后桥六轮', 'Six-Wheel Rear'), L('重装运钞卡车', 'Armored Cash Truck')] },
  engine:   { name: L('引擎', 'Engine'),          max: 5, ch: [1, 2, 3, 4, 6], price: [14000, 25000, 40000, 60000, 150000],
    desc: L('更快，更跟手，装满了也不拖', 'Faster, sharper, less drag when full'), eff: { topSpeed: [1, 1.04, 1.12, 1.2, 1.32, 1.4], loadPenalty: [.24, .223, .193, .167, .134, .116], handling: [1, 1.08, 1.16, 1.24, 1.32, 1.4] },
    look: [L('镀铬排气', 'Chrome Exhaust'), L('车顶进气斗', 'Roof Scoop'), L('侧排双烟囱', 'Twin Side Stacks'), L('外露增压机头', 'Exposed Supercharger'), L('喷火双涡轮', 'Fire-Breathing Twin Turbo')] },
  armor:    { name: L('防弹钢板', 'Armor'),       max: 5, ch: [1, 2, 3, 4, 6], price: [15000, 25000, 40000, 60000, 150000],
    desc: L('更耐撞，两级起不怕钉刺带', 'Takes more hits. Spike-proof from level 2'), eff: { armorHP: [100, 122, 166, 210, 276, 320], spikeProof: [false, false, true, true, true, true] },
    look: [L('防撞杠', 'Bull Bar'), L('侧装甲板', 'Side Plates'), L('防弹窗栅', 'Window Grilles'), L('推土铲车头', 'Dozer Blade'), L('全身重甲', 'Full Plate')] },
  nitro:    { name: L('氮气', 'Nitro'),           max: 4, ch: [2, 3, 4, 5],    price: [25000, 40000, 60000, 95000],
    desc: L('冲得更久，擦车会回充', 'Longer boosts. Near misses refill it'), eff: { nitroCap: [1, 1.2, 1.6, 2, 2.6] },
    look: [L('车侧氮气罐', 'Side Canister'), L('双喷口', 'Twin Nozzles'), L('火箭尾翼', 'Rocket Wing'), L('四联推进器', 'Quad Thrusters')] },
};
export const GEAR_IDS = Object.keys(GEAR);
/** 哪几样长在车上，其余长在猫身上（车库分两页） */
export const ON_VAN = ['cargo', 'engine', 'armor', 'nitro'];

/** 建模代码（art/van*.js、art/characterGear.js）认的是第二版的等级数，一级不改；这里把新级数换过去 */
const OLD = { backpack: [1, 4, 8, 12], gloves: [1, 4, 7, 10], exo: [1, 4, 8, 12], shoes: [1, 4, 8], jammer: [1, 4, 8], cargo: [1, 4, 7, 10, 14], engine: [1, 3, 5, 8, 10], armor: [1, 3, 5, 8, 10], nitro: [1, 3, 5, 8], tires: [1, 1, 3, 3, 6] }; // tires 跟着引擎级数走，不单卖
export const oldLv = (id, n) => (n ? OLD[id]?.[n - 1] || 0 : 0);
