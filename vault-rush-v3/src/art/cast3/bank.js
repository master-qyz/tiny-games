// 调试、体检可以直接进银行，先登记两边共用的。离场只收这里新加的几张图。
import './street.js';
import { enlist } from '../castSkin.js';
import guard from './guard.js';
import granny from './granny.js';
import reader from './reader.js';
import courier from './courier.js';
import lady from './lady.js';
import tourist from './tourist.js';

export const bankKinds = enlist({ guard, granny, reader, courier, lady, tourist });
