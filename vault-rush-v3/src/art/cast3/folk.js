// 老街和银行里剩下的二十个人。模型齐了，手里的东西和按编号换衣服还没接，游戏先不引用；画廊和单测用它登记
import { enlist } from '../castSkin.js';
import { SKIN } from '../../data/tune/skin.js';
import chen from './chen.js';
import mei from './mei.js';
import long from './long.js';
import qiang from './qiang.js';
import bard from './bard.js';
import sun from './sun.js';
import sales from './sales.js';
import guide from './guide.js';
import blacksmith from './blacksmith.js';
import bean from './bean.js';
import uncle from './uncle.js';
import auntie from './auntie.js';
import office from './office.js';
import milk from './milk.js';
import student from './student.js';
import mum from './mum.js';
import kid from './kid.js';
import chairman from './chairman.js';
import butler from './butler.js';
import foreman from './foreman.js';

Object.assign(SKIN.who, SKIN.folk);
export const folkKinds = enlist({ chen, mei, long, qiang, bard, sun, sales, guide, blacksmith, bean, uncle, auntie, office, milk, student, mum, kid, chairman, butler, foreman });
