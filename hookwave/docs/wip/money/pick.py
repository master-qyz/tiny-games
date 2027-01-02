import sys;from new import *
n=int(sys.argv[1]);pls=[list(PLAN)[int(i)] for i in sys.argv[2].split(',')];kw=eval(sys.argv[3]) if len(sys.argv)>3 else {}
with Pool(2) as Q:
    print('######',kw)
    for pl in pls:
        print('#',pl)
        for sk in('手生','普通','手熟'):
            r=sim(Q,sk,n,plan=pl,**kw);a=np.array([x['morn'][16] for x in r]);b=np.array([x['morn'][19] for x in r]);s=np.array([x['short'] for x in r]);g=lambda k:np.array([x['log'].get(k,99) for x in r])
            print('  ',sk,'晚1/2/3到手',*[P_([x['net'][k][1] for x in r]) for k in(1,2,3)],'| 四黄昏够%.0f%% 差%s'%(100*np.mean(s<=0),P_(s)),'没够差%.0f'%(M(s[s>0]) if (s>0).any() else 0),'第五早前买%.0f%%'%(100*np.mean(g('买下店')==4)),'|',' '.join('%s%s'%(k,P_(g(k))) for k in('虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一','快船','二层露台','水上浮台','请街坊','赢巨鲨') if g(k).min()<99))
            print('      16早',P_(a),'19早',P_(b),'过节夜',P_([x['morn'][19]-x['morn'][18] for x in r]),'没买船价:',end='')
            for p in(12000,15000,16000,18000,20000):
                f=[next((d for d in range(16,27) if x['morn'][d]>=p),99) for x in r];z=[q for q in f if q>19];print(' %d:16差%.0f/19够%.0f/晚的到%s/22早够%.0f'%(p,100*np.mean(a<p),100*np.mean(b>=p),M(z) if z else '-',100*np.mean([q<=22 for q in f])),end='')
            print(flush=True)
