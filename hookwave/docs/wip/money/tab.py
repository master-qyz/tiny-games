import sys;from v2 import *
kw=eval(sys.argv[1]);tag=sys.argv[2]
with Pool(3) as Q:
    for sk in('手生','普通','手熟'):
        r=sim2(Q,sk,200,**kw);g=lambda k:np.array([x['log'].get(k,99) for x in r]);s=np.array([x['short'] for x in r])
        f=lambda p:np.array([next((d for d in range(3,27) if x['morn'][d]>=p),99) for x in r]);a=np.array([x['morn'][16] for x in r])-12000;b=np.array([x['morn'][19] for x in r])-12000
        print(tag,sk,'净1 %.0f 毛1 %.0f 净2 %s 毛2 %s 净3 %s'%(r[0]['net'][1][1],r[0]['net'][1][0],P_([x['net'][2][1] for x in r]),P_([x['net'][2][0] for x in r]),P_([x['net'][3][1] for x in r])),'四黄昏够%.0f%% 没够差%.0f'%(100*np.mean(s<=0),M(s[s>0])if(s>0).any() else 0),'店4天%.0f 5天%.0f 6天%.0f'%tuple(100*np.mean(g('买下店')<=d) for d in(4,5,6)),
         ' '.join('%s %g(8天前%.0f 12天前%.0f)'%(k,M(g(k)),100*np.mean(g(k)<=8),100*np.mean(g(k)<=12)) for k in('虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一')),'16差%.0f 中位%.0f 19够%.0f 中位多%.0f 没够差%.0f 头回够%g 20早%.0f 21早%.0f'%(100*np.mean(a<0),M(a),100*np.mean(b>=0),M(b),-M(b[b<0]) if(b<0).any() else 0,M(f(12000)),100*np.mean(f(12000)<=20),100*np.mean(f(12000)<=21)),flush=True)
