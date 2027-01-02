import sys,time;from v2 import *
# 用法 rep.py 手 局数 起始号 "参数字典"
t0=time.time();sk,n,off=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);kw=eval(sys.argv[4]);tag=sys.argv[5]
with Pool(2) as Q:r=sim2(Q,sk,n,off,**kw)
prs=kw.get('pr',{});p0=prs.get('买下店',1100)
s=p0-np.array([x['short'] for x in r]);g=lambda k:np.array([x['log'].get(k,99) for x in r])
o=[tag,sk,'净3 %s'%P_([x['net'][3][1] for x in r]),'第三晚高过头一晚%.0f%%'%(100*np.mean([x['net'][3][1]>x['net'][1][1] for x in r]))]
o.append('四黄昏能掏 %s'%P_(s,10,25,50,75,90)+' 够'+' '.join('%d:%.0f%%(差%.0f)'%(p,100*np.mean(s>=p),p-M(s[s<p]) if (s<p).any() else 0) for p in(800,900,1000,1100)))
def sell(x,p):   # 手里的鱼生卖补差价，卖完还剩几份
    d=p-(p0-x['short']);n,v=x['box4'];v=sorted(v,reverse=True);k=0
    while d>0 and k<len(v):d-=v[k];k+=1
    return n-k if d<=0 else -1
for p in(1000,1100):z=np.array([sell(x,p) for x in r]);o.append('卖点鱼补上再买%d:%.0f%% 还剩十二份以上%.0f%%'%(p,100*np.mean(z>=0),100*np.mean(z>=12)))
e3=np.array([x['morn'][4]-x['dusk'][4]+p0-x['short'] for x in r]);e2=np.array([x['morn'][3] for x in r]);o.append('第四天一早就够 '+' '.join('%d:%.0f%%'%(p,100*np.mean(e3>=p)) for p in(900,1000,1100,1200)))
o.append('店4天%.0f%% 5天%.0f%%'%(100*np.mean(g('买下店')<=4),100*np.mean(g('买下店')<=5)))
o.append(' '.join('%s%g(九成%g)'%(k,M(g(k)),np.percentile(g(k),90)) for k in('虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一','笼子两只','塘二','快船','二层露台','请街坊','岛 瞭望岛') if g(k).min()<99))
a=np.array([x['morn'][16] for x in r]);b=np.array([x['morn'][19] for x in r])
f=lambda p:np.array([next((d for d in range(15,27) if x['morn'][d]>=p),99) for x in r])
o.append('| 16早 %s 19早 %s |'%(P_(a),P_(b))+' '.join('%d:16没够%.0f/19够%.0f/21够%.0f'%(p,100*np.mean(a<p),100*np.mean(b>=p),100*np.mean(f(p)<=21)) for p in(12000,14000,15000,16000,18000)))
o.append('传送花%.0f 帮忙%.1f %.0f秒'%(M([x['fees'] for x in r]),np.mean([x['tsk'] for x in r]),time.time()-t0));print('\n   '.join(o),flush=True)
