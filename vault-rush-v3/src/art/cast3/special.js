// 只在豪宅、交易行、印钞厂露面的三位。
import { enlist } from '../castSkin.js';
import chairman from './chairman.js';
import butler from './butler.js';
import foreman from './foreman.js';

export const specialKinds = enlist({ chairman, butler, foreman });
