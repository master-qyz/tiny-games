import new,sys,numpy as np
from new import *
n=300
with Pool(4) as Q:
    for pl in list(PLAN):
        print('#',pl)
        for sk in('手生','普通','手熟'):
            r=sim(Q,sk,n,plan=pl)
            if pl==list(PLAN)[0]:
                s=np.array([1100-x['short'] for x in r]);print('  ',sk,'第三天净',P_([x['net'][3][1] for x in r]),'第四黄昏手里+抵扣',P_(s,10,25,50,75,90),{p:'%.0f%%'%(100*np.mean(s>=p)) for p in(900,1000,1100,1200)},{d:'%.0f%%'%(100*np.mean([x['log'].get('买下店',99)==d for x in r])) for d in(4,5,6,7)},'4天黄昏没够的中位差',1100-M(s[s<1100]))
            a=np.array([x['morn'][16] for x in r]);b=np.array([x['morn'][19] for x in r])
            print('  ',sk,'16早',P_(a),'19早',P_(b),' '.join('%d:差%.0f/够%.0f'%(p,100*np.mean(a<p),100*np.mean(b>=p)) for p in(10000,12000,15000,16000,18000,20000)))
