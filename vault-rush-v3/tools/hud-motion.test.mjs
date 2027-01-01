// 只模拟数字槽用到的 DOM。翻到空位按空串读，检查文案和真实的位次，而非只看 aria-label。
import test from 'node:test';
import assert from 'node:assert/strict';
import { number, wheel } from '../src/heist/hudMotion.js';
import { fmtIn } from '../src/core/util.js';
class Element {
  nodeType=1;style={};children=[];classList={add(){}};
  append(...kids){this.children.push(...kids);}
  replaceChildren(...kids){this.children=kids;}
  setAttribute(k,v){this[k]=v;}
}
const read=el=>typeof el==='string'?el:el._digit!=null?String(el._digit===10?'':el._digit):el.style.transform==='translateY(100%)'?'':el.children.map(read).join('');
test('装车进位、小数点和不同语言单位，面值与原格式一致，同一位数的数字槽不重建',()=>{
  const {Node,document}=globalThis;
  try{
    globalThis.Node=Element;globalThis.document={createElement:()=>new Element(),createTextNode:t=>t};
    const el=new Element(),check=v=>{number(el,v);assert.equal(el['aria-label'],v);assert.equal(read(el),v);};
    for(const en of [false,true])for(const amount of [0,8000,9000,10000,15400,25567,39999,40000,777777,5000000,12345678,120000000,0])check('$'+fmtIn(en,amount));
    for(const v of ['','1m','16m','还剩 28 捆','还剩 9 捆','12 left'])check(v);
    check('$3.4万');const slots=el._digits;check('$3.42万');check('$4万');assert.equal(el._digits,slots);
    el._load=true;check('0/34');const cargo=el._digits;check('0.1/34');check('9/34');assert.equal(el._digits,cargo);
    check('10.4/34');check('11/38');check('12/38.5');
    const a=new Element(),svg=new Element(),spin=wheel(a,svg);spin(0);
    const [first,last]=a.children.map(h=>h.children[0].style);
    assert.equal(first.transform,'rotate(-180deg)');spin(50);assert.equal(first.transform,'rotate(0deg)');assert.equal(last.transform,'rotate(-180deg)');
    spin(100);assert.equal(last.transform,'rotate(0deg)');
  }finally{Object.assign(globalThis,{Node,document});}
});
