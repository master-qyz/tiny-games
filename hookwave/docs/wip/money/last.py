import sys;from fin import *
sk,which=sys.argv[1],int(sys.argv[2]);pr={} if which==0 else dict(买下店=900,远海船=18000);P=pr.get('远海船',12000)
with Pool(2) as Q:r=sim(Q,sk,200,plan=B_,pr=pr)
g=lambda k:np.array([x['log'].get(k,99) for x in r]);s=np.array([x['short'] for x in r]);b=np.array([x['morn'][19] for x in r])-P;a=np.array([x['morn'][16] for x in r])-P;n2=np.array([x['net'][2][1] for x in r]);n3=np.array([x['net'][3][1] for x in r])
f=np.array([next((d for d in range(3,27) if x['morn'][d]>=P),99) for x in r])
print(sk,'原价' if not which else '改后','毛1 %.0f 毛2 %s'%(r[0]['net'][1][0],P_([x['net'][2][0] for x in r])),'净1 %.0f 净2 %s 净3 %s'%(r[0]['net'][1][1],P_(n2),P_(n3)),'第三晚比第二晚多%.0f%%'%(100*np.mean(n3>n2*1.1)),
 '|四黄昏够%.0f%% 中位多%.0f 没够差%.0f 当晚打烊前后买到%.0f%% 第五天%.0f%%'%(100*np.mean(s<=0),-M(s),M(s[s>0]) if (s>0).any() else 0,100*np.mean(g('买下店')==4),100*np.mean(g('买下店')<=5)),
 '|'+' '.join('%s %g(到8天%.0f%% 到12天%.0f%%)'%(k,M(g(k)),100*np.mean(g(k)<=8),100*np.mean(g(k)<=12)) for k in('虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一')),
 '|16早差%.0f%% 中位%.0f|19早够%.0f%% 中位多%.0f 没够的差%.0f 头一回够:第%g天 到20早%.0f%% 21早%.0f%% 22早%.0f%%'%(100*np.mean(a<0),M(a),100*np.mean(b>=0),M(b),-M(b[b<0]) if (b<0).any() else 0,M(f),*[100*np.mean(f<=d) for d in(20,21,22)]),'过节到手 %.0f 第13天请街坊%.0f%% 第14天进瞭望%.0f%%'%(M([x['morn'][19]-x['morn'][18] for x in r]),100*np.mean(g('请街坊')==13),100*np.mean(g('岛 瞭望岛')==14)))
