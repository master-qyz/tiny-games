// 常变的数字像计数器一样，只挪动发生变化的那一位。单位、逗号和小数点仍由原来的格式化函数决定。
import { h } from '../core/util.js';

export function move(el,transform) {
  if(el._move!==transform)el.style.transform=el._move=transform;
}

const digits=Array.from({length:10},(_,i)=>i).join('\n');
export function roll(el,n) {
  if(el._digit===n)return;
  el._digit=n;
  if(!el._strip){
    el._strip=h('span.hh-strip',{'aria-hidden':'true'},digits);
    el.replaceChildren(el._strip);
  }
  move(el._strip,'translateY(-'+n+'00%)');
}
export function number(el,text) {
  if(el._value===text)return;
  // 短写货款一会儿有两位小数，一会儿只剩整数。给小数预留位置，省去来回拆装整行。
  const used=el._load && text.match(/^(\d+)(?:\.(\d))?(\/\d+)$/);
  const m=used || text.match(/^(\$\d{1,2})(?:\.(\d+))?([^\d,.]+)$/);
  const frac=m?.[2] || '',extra=m ? (used ? 1 : 4-m[1].length)-frac.length : 0;
  const value=m ? m[1]+'.'+frac+' '.repeat(extra)+m[3] : text;
  const shape=m?value.slice(0,-m[3].length).replace(/[\d ]/g,'#')+m[3]:value.replace(/\d/g,'#');
  if(el._shape!==shape){
    el._shape=shape;el._digits=[];
    const parts=(m?value.slice(0,-m[3].length):value).split(m?/([\d ])/ : /(\d)/).map(c=>{
      if(!/^\d$/.test(c) && !(m && c===' '))return c;
      const slot=h('span.hh-digit');el._digits.push(slot);return slot;
    });
    if(m){
      const dot=parts.indexOf('.');
      el._left=h('span.hh-int',parts.slice(0,dot));el._dot=h('span','.');
      el._frac=h('span.hh-frac',h('span.hh-dot',el._dot),parts.slice(dot+1));
      el.replaceChildren(el._left,el._frac,m[3]);
    }else if(text)el.replaceChildren(...parts);else el.replaceChildren();
  }
  el._value=text;el.setAttribute('aria-label',text);
  if(m){
    move(el._left,frac?'translateX('+extra+'ch)':'translateX(calc('+extra+'ch + var(--dot)))');
    move(el._frac,'translateX('+extra+'ch)');
    move(el._dot,frac?'none':'translateY(100%)');
  }
  let j=0;
  for(let i=0;i<value.length;i++)if(shape[i]==='#')roll(el._digits[j++],value[i]===' '?10:value[i]);
}

// 两个半圆轮流从裁剪区外转进来。原来的底圈和图标还在原位，扫过的角度不再逐帧改 SVG 描边。
export function wheel(el,stroke) {
  const l=h('span'),r=h('span');
  el.append(h('span.hh-half',r),h('span.hh-half.other',l));
  stroke.style.display='none';
  return q=>{
    move(r,'rotate('+((Math.min(50,q)-50)*3.6)+'deg)');
    move(l,'rotate('+((Math.max(50,q)-100)*3.6)+'deg)');
  };
}
