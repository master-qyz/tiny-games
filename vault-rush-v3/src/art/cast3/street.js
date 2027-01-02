// 标题、车库、头版和上路都能先见到这些人。浣熊用 smith，老街的铁匠另算。
import { enlist } from '../castSkin.js';
import muscle from './muscle.js';
import smith from './smith.js';
import hacker from './hacker.js';
import driver from './driver.js';
import wang from './wang.js';
import swat from './swat.js';
import teller from './teller.js';
import clerk from './clerk.js';

export const streetKinds = enlist({ muscle, smith, hacker, driver, wang, swat, teller, clerk });
