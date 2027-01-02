# 船上添的东西全算进购买清单，看第十九天早上够不够买远海船。python3 ship.py 局数
# 买过两台马达（清单里还叫“快船”）的，新船便宜 2600。大冰舱装上以后一个白天从八条变十条。“顶篷船”就是大马达，700 没变。
import sys
_局=int(sys.argv[1]) if len(sys.argv)>1 else 200;sys.argv=['x']
from v2 import *
import new
NP=dict(大灯=150,网兜=300,大冰舱=900);new.PR.update(NP);PR.update(NP)
D0=dict(大灯=6,网兜=9,大冰舱=9,快船=12)                                  # 最早第几天露面
o=V.note
def note(s,d,k):
    if k=='大冰舱':s.x['SUN']=10
    return o(s,d,k)
V.note=note
b0=V.buy
def buy(s,d):
    h=[x for x in s.todo if d<D0.get(x[0],0)];s.todo=[x for x in s.todo if x not in h];b0(s,d)
    if h:s.todo+=h;s.todo.sort(key=lambda x:PLAN[s.plan].index(x[0]))
V.buy=buy
B=['买下店','虾网','巴尼','顶篷船'];C=['罗莎','钢丝线','鲁克']
PLAN['船上不添']=B+C+['塘一']
PLAN['添大灯网兜']=B+['大灯']+C+['网兜','塘一']
PLAN['再添大冰舱']=B+['大灯']+C+['网兜','大冰舱','塘一']
PLAN['船上全买']=B+['大灯']+C+['网兜','大冰舱','塘一','笼子两只','快船','笼子再两只']
if __name__=='__main__':
    with Pool(4) as Q:
        for p in('船上不添','添大灯网兜','再添大冰舱','船上全买'):
            for sk in('手生','普通','手熟'):
                r=sim2(Q,sk,_局,plan=p);need=np.array([12000-(2600 if x['log'].get('快船',99)<=19 else 0) for x in r])
                m=np.array([x['morn'][19] for x in r]);f=np.array([any(x['morn'][d]>=w for d in range(3,21)) for x,w in zip(r,need)])
                print(p,sk,'19早够%.0f%% 20早前够%.0f%% 不折价19早%.0f%%'%(100*np.mean(m>=need),100*np.mean(f),100*np.mean(m>=12000)),' '.join('%s%g'%(k,M(np.array([x['log'].get(k,99) for x in r]))) for k in PLAN[p]),'过节备货%.0f'%M([x['stock'] for x in r]),flush=True)
