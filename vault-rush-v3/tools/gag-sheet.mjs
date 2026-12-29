// node tools/gag-sheet.mjs ../这几次拍摄的日志。每段保留五张原幅，只在下面补名字和时码。
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { GAG } from '../src/data/tune/gags.js';
const dir=process.env.OUT||'../shots/', dest=dir+'clips/', primary=['round','tip','belt','box','pop','run','moth','map','bag','smog','snip','peek'];
const title={round:'赌场 · 转回原地',chip:'赌场 · 大筹码',tip:'豪宅 · 踮起脚',wipe:'豪宅 · 蹭鞋',belt:'印钞厂 · 跑输传送带',stamp:'印钞厂 · 验收合格',box:'吞金港 · 开箱',ring:'吞金港 · 圈呢',pop:'满车 · 飞来一捆',sit:'满车 · 再关一次',run:'落网 · 腿还在跑',still:'落网 · 假扮雕像',moth:'回街 · 口袋里的住客',map:'大活 · 图拿反了',watch:'大活 · 对表',bag:'买装备 · 包太沉',smog:'改车 · 试油门',snip:'修店 · 剪不断',peek:'搬画 · 探头找路',chin:'叠金 · 压住塔尖',wet:'踩水 · 若无其事',zero:'零号 · 偷瞄'};
const times={};
for(const file of process.argv.slice(2)) for(const line of readFileSync(file,'utf8').split('\n')) {
  const [id,i,t]=line.split(' '); if(title[id]) (times[id]||=[])[i]=t;
}
mkdirSync(dest+'variants',{recursive:true}); const pages=[];
for(const [i,id] of [...primary,...Object.keys(title).filter(k=>!primary.includes(k))].entries()) {
  const main=primary.includes(id), fn=(main?dest:dest+'variants/')+String(i+1).padStart(2,'0')+'-'+id+'.jpg';
  if(!times[id]?.[4]) throw Error('缺图 '+id);
  const args=['-limit','thread','1','-font','WenQuanYi-Zen-Hei','-pointsize','28','-gravity','SouthWest'];
  for(let n=0;n<5;n++) {
    args.push('(',dir+id+'-'+n+'.jpg','-background',n%2?'#172636':'#142030','-gravity','South','-splice','0x58','-gravity','SouthWest',
      '-fill',n?'#b7ccda':'#ffda79','-annotate','+22+12',n?'0'+(n+1)+'  /  05':title[id]+'   '+(GAG.secs[id]||GAG.carry.time)+' 秒',
      '-gravity','SouthEast','-fill','#f3f7ff','-annotate','+21+12',times[id][n]+' s',')');
  }
  execFileSync('convert',[...args,'+append','-sampling-factor','4:4:4','-quality','93',fn]); if(main) pages.push(fn);
}
execFileSync('convert',['-limit','thread','1',...pages,'-append','-resize','2000x','-quality','92',dir+'all.jpg']);
