// 车顶专用小模型，银行和公路共用。朝车尾（-Z）露出琴键、锁眼、画面。地上的散货仍用原模型。
import { cachedMesh, box, cyl, lathe, tube, sphere, taper } from './kit.js';
import { lootMesh } from './loot.js';
import { OVER } from '../data/tune.js';
const gold = '#ffbc2e', red = '#d83729', ink = '#432420', cream = '#fff2bd';
export function bundle(type) {
  if (type === 'cash' || type === 'gold') return lootMesh(type);
  return cachedMesh('roof_' + type, k => {
    const slab = (w, h, d, color, x, y, z, b = 0, surf = 'satin') => k.add(box(w,h,d,b),color,surf,{x,y,z});
    const disk = (x,y,z,r,c) => k.add(cyl(r,r,.04,10,0),c,'brass',{x,y,z,rx:Math.PI/2});
    if (type === 'coin') {
      k.add(lathe([[0,0],[.23,0],[.32,.12],[.29,.35],[.12,.52],[.09,.56],[.19,.68],[0,.66]],10,0,{smooth:true}),'#f0b76c','cloth');
      k.add(cyl(.15,.135,.08,10,0),red,'cloth',{y:.54}); disk(0,.25,-.292,.125,gold); slab(.07,.07,.04,ink,0,.25,-.306);
    } else if (type === 'piano') {
      slab(1.58,1.21,.54,ink,0,.605,.12,.055,'wood'); slab(1.66,.1,.61,'#a04a28',0,1.2,.12,.024);
      slab(1.63,.17,.47,'#843920',0,.59,-.34,.024); slab(1.48,.08,.36,cream,0,.7,-.37);
      for (let i = -8; i <= 8; i++) if (i%4) slab(.052,.06,.19,ink,i*.082,.764,-.3);
      for (const x of [-.73,.73]) slab(.12,.55,.13,ink,x,.27,-.45); slab(1.25,.03,.04,gold,0,1,-.16);
    } else if (type === 'painting') {
      slab(1.49,1.08,.15,gold,0,.54,0,.04,'gold'); slab(1.29,.88,.05,'#79d6ed',0,.54,-.08);
      disk(.31,.75,-.116,.12,cream); slab(1.29,.34,.04,'#489458',0,.27,-.105);
      for (const x of [-.32,.07]) k.add(taper(.67,.33,.05,.06,.04,0),x<0?'#2b7255':'#b1d64b','matte',{x,y:.48,z:-.14});
    } else if (type === 'safe' || type === 'atm') {
      slab(.94,.92,.81,'#363245',0,.46,0,.06,'brushed'); slab(.8,.75,.09,'#948891',0,.46,-.42,.035); slab(.38,.32,.08,gold,0,.46,-.49,.025,'brass');
      disk(0,.48,-.535,.072,ink); slab(.06,.13,.045,ink,0,.405,-.53); for (const y of [.23,.7]) slab(.11,.18,.14,cream,-.4,y,-.44);
      if (type === 'atm') { slab(.94,.54,.79,'#297d99',0,1.14,0); slab(.7,.34,.05,'#6af5e7',0,1.15,-.4); }
    } else if (type === 'pallet') {
      slab(1.47,.16,1.12,'#ae5c29',0,.08,0); for (let j=0;j<5;j++) slab(1.39,.2,1.05,j%2?'#609f47':'#b4d86b',0,.27+j*.21,0,.018);
      for (const x of [-.46,0,.46]) slab(.12,1.11,1.09,cream,x,.715,0);
    } else if (type === 'statue') {
      k.add(sphere(.49,10,7),gold,'gold',{y:.53}); k.add(sphere(.52,10,7),gold,'gold',{y:1.26});
      for (const x of [-.32,.32]) { k.add(cyl(.18,.02,.37,6,0),gold,'gold',{x,y:1.69}); disk(x*.65,1.27,-.46,.057,ink); }
      k.add(cyl(.41,.4,.14,10,0),red,'gloss',{y:.88}); disk(0,.85,-.42,.12,gold); k.add(sphere(.22,8,5),gold,'gold',{x:.55,y:1.32,z:-.22});
    } else if (type === 'jewel' || type === 'diamond' || type === 'watch') {
      slab(.58,.21,.47,red,0,.105,0,.024); k.add(lathe([[0,0],[.243,.21],[.14,.34],[0,.34]],7,0),type === 'jewel' ? '#ff7394' : '#64edff','gem',{y:.15});
      if (type === 'watch') disk(0,.34,-.17,.16,gold);
    } else { slab(.54,.18,.38,type === 'ledger' ? '#3a2b40' : cream,0,.09,0,.018); slab(.1,.2,.41,red,0,.1,0); }
  }, { cast: false });
}

// 麻绳按一米高预制，交叉绕到顶上。装卸时只改整张绳网的大小。
export const ropes = () => cachedMesh('roof_ropes', k => {
  const tie = pts => {
    const r = OVER.pile.cord; k.add(tube(pts,r,22,6),'#9c511d','cloth');
    k.add(tube(pts.map(([x,y,z])=>[x,y+r*.53,z-r*.45]),r*.57,22,5),'#ffcb72','cloth');
  };
  for (const s of [-1,1]) {
    tie([[s,-.04,-1.3],[s*.81,.32,-1.33],[-s*.41,.97,-1.1],[-s*.56,1.04,-.7],[-s*.57,1.04,.97],[-s*.72,.78,1.22],[-s,0,1.34]]);
    tie([[-1.04,0,s*.76],[-.99,.53,s*.73],[-.67,1.01,s*.63],[0,1.04,s*.61],[.74,.99,s*.64],[1.03,.45,s*.73],[1.04,0,s*.76]]);
    k.add(sphere(.096,8,4),'#cd822c','cloth',{x:s*.98,y:.04,z:-1.3});
  }
}, { cast: false });
