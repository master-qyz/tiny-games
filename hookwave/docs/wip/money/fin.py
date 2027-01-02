import sys;from new import *
def rep(Q,t,n,**kw):
    for sk in('手生','普通','手熟'):
        r=sim(Q,sk,n,**kw);pr={**PR,**kw.get('pr',{})};p=pr['远海船'];a=np.array([x['morn'][16] for x in r]);b=np.array([x['morn'][19] for x in r]);s=np.array([x['short'] for x in r]);g=lambda k:np.array([x['log'].get(k,99) for x in r])
        f=np.array([next((d for d in range(16,27) if x['morn'][d]>=p),99) for x in r])
        print('%-26s %s 晚1 %.0f 晚2 %.0f 晚3 %.0f|四黄昏够%.0f%% 中位多%.0f 没够的差%.0f|16早还差%.0f%% 中位%.0f|19早够%.0f%% 多%.0f(一成%.0f 九成%.0f) 20早够%.0f%% 21早%.0f%% 22早%.0f%%|'%(t,sk,*[M([x['net'][k][1] for x in r]) for k in(1,2,3)],100*np.mean(s<=0),M(-s),M(s[s>0]) if (s>0).any() else 0,100*np.mean(a<p),M(a-p),100*np.mean(b>=p),*np.percentile(b-p,(50,10,90)),*[100*np.mean(f<=d) for d in(20,21,22)]),' '.join('%s%s'%(k,P_(g(k))) for k in('虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一') if g(k).min()<99),'备货够%.0f%%'%(100*np.mean([x['stock']>=60 for x in r])),flush=True)
B_='再加钢丝线和一口塘';L='点名的加钢丝线一口塘露台'
J=[('原价',dict(plan=B_)),('店900',dict(plan=B_,pr=dict(买下店=900,远海船=18000))),('店800',dict(plan=B_,pr=dict(买下店=800,远海船=18000))),
 ('店1000',dict(plan=B_,pr=dict(买下店=1000,远海船=16000))),
 ('店900 只点名',dict(plan='只买点名的',pr=dict(买下店=900,远海船=18000))),('店900 加露台',dict(plan=L,pr=dict(买下店=900,远海船=18000))),
 ('原价 头两晚两堆',dict(plan=B_,n1=1.,n2=1.)),('店900 头两晚两堆',dict(plan=B_,n1=1.,n2=1.,pr=dict(买下店=900,远海船=18000))),
 ('店900 过节只1.6',dict(plan=B_,fest=(1.6,1.6),pr=dict(买下店=900,远海船=18000)))]
if __name__=='__main__':
    with Pool(2) as Q:
        for i in sys.argv[2].split(','):rep(Q,J[int(i)][0],int(sys.argv[1]),**J[int(i)][1])
