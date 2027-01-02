// 这一页自己的鱼竿：比正式版的长一倍，镜头在三十米外也看得清它弯了几成。
// 握把、线轮、受力弯曲都用原来那一套（src/render/boat/axe.ts），只多登记一种样子；看得见的竿身由 hull-rope.ts 照输出分辨率画在最上头，边缘才利落。
import { REELS, RODS } from '../src/render/boat/axe';
import { hex } from '../src/render/boat/geo';

/** 竿长（米）；看得见的竿身从几成处开始（再往后是手和线轮）、深色握把到几成处；各导环在几成处 */
export const LEN = 6.4, FIRST = 0.85 / LEN, GRIP = 1.3 / LEN, GUIDES = [1.36, 1.72, 2.06, 2.38, 2.67, 2.93, 3.16].map((s) => s / 3.35);
/** 竿身半径（米），k 为 0 竿尾 .. 1 竿尖。画得比真竿粗，不然在这个镜头下只有一个像素 */
export const ROD_R = (k: number) => 0.024 + 0.05 * Math.pow(Math.max(0, 1 - k), 1.05);
export const SEA_ROD = 'sea';
/** 网格里的竿梢藏在画出来的竿身底下，细一点就行；bendy 越大越软 */
RODS[SEA_ROD] = { ...RODS.bamboo!, L: LEN, r: (s) => (s < 1.02 ? 0.02 : 0.008 + 0.014 * Math.max(0, 1 - (s - 1.02) / (LEN - 1.02))), blank: hex('#FFBE1A'), tip: hex('#FFE78A'), bendy: 1 };
/** 线轮都画得比真的大：摇把一圈画得开，三十米外也看得见手在转。旧的那只小，木头都发灰了；换上的金线轮大一号，金灿灿的 */
export const REEL = ['seaold', 'seagold'] as const;
REELS.wood = { ...REELS.wood!, r: 0.17 };
REELS[REEL[0]] = { ...REELS.wood!, body: hex('#8C8070'), rim: hex('#6B6156'), knob: hex('#5A4A3A'), spokes: 4, r: 0.125, metal: false };
REELS[REEL[1]] = { ...REELS.wood!, body: hex('#E09A16'), rim: hex('#FFC83A'), knob: hex('#F4F7FA'), spokes: 7, r: 0.215, metal: true };
