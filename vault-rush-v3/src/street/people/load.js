// 新档标题只看得到这三位。老照片、演出、银行门口和路上那一批走同一个后台请求。
import { enlist, primeSkins, keepOld } from '../../art/castSkin.js';
import chen from '../../art/cast3/chen.js';
import sun from '../../art/cast3/sun.js';
import bean from '../../art/cast3/bean.js';
import { STREET } from '../../data/tune/street.js';

const first = enlist({ chen, sun, bean }), later = ['mei', 'long', 'qiang', 'bard', 'sales', 'guide', 'blacksmith', 'uncle', 'auntie', 'office', 'milk', 'student', 'mum', 'kid'];
let full, title;
export const titleFolk = () => title ||= primeSkins(first, true);
export const moreFolk = () => full ||= (async () => {
  // 浏览器会记住失败的模块请求。再试一次时换地址，超时才到的那份不能把穿着旧衣服的人换掉。
  const url = globalThis.__LOAD?.folk;
  for (let i = 0; i < 2; i++) {
    let timer;
    try {
      const job = i && url ? import(/* @vite-ignore */ new URL(url + '?retry', document.baseURI).href) : import('../../art/cast3/folk.js');
      await Promise.race([job, new Promise((_, fail) => { timer = setTimeout(fail, STREET.folkWait); })]);
      return await primeSkins(later, true);
    } catch { /* 两次都没到，整局沿用原装束 */ } finally { clearTimeout(timer); }
  }
  keepOld(later);
})();
export const readyFolk = () => Promise.all([titleFolk(), moreFolk()]);
