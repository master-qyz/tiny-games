# 第四版开头：头两天照新分镜走，摊子第二天夜里才开，租金一晚两百（抵进买店的钱）。python3 v4.py 局数 [买店价 大船价]
import sys
_A=sys.argv[1:];sys.argv=['x']
from v2 import *
import new,v2
# 生卖价，跟分镜一样。头两天的都是大个头：大鲯鳅顶九份，大金枪鱼九份，大海鲈七份，星空鱼八块
桶,小鱼,大鲯鳅,金枪,海鲈,星空=50,20,140,180,140,8*100
D0=dict(大灯=6,大冰舱=9,快船=12);NP=dict(大灯=150,网兜=300,大冰舱=900);new.PR.update(NP);PR.update(NP)
B=['买下店','虾网','巴尼'];C_=['罗莎','钢丝线','鲁克']
PLAN['点名的']=B+C_+['塘一']
PLAN['加露台']=B+C_+['塘一','二层露台']
PLAN['船上全买']=B+['大灯']+C_+['网兜','大冰舱','塘一','笼子两只','快船','笼子再两只']
RENT=200
class W(V):
    plan='点名的'
    def two(s):
        R=s.R;sk=s.sk;r=lambda *a:R.choice(a);s.src['生卖']+=0
        m=桶-40                                                      # 沙丁换粗线，剩 10。糖醋那张第四天路上捡，人人都有
        # 头一下午：不够一百二，太阳等着
        m+=sum({'手生':r([桶,桶,桶],[大鲯鳅],[桶,小鱼,桶,小鱼]),'普通':r([大鲯鳅],[大鲯鳅,桶],[大鲯鳅,桶,桶]),'手熟':r([大鲯鳅,大鲯鳅],[大鲯鳅]*3,[大鲯鳅,大鲯鳅,桶])}[sk]);assert m>=120
        m-=120;s.d1=m                                               # 金线轮；肥鱼卖二十，买一串也二十
        # 第二天上午：凑够两百换大马达
        while m<200:m+=r(桶,大鲯鳅) if sk=='手生' else 金枪
        if sk!='手生' and R.random()<(.3 if sk=='普通' else .6):m+=金枪
        m-=200
        m+=海鲈*(1+(R.random()<{'手生':0,'普通':.3,'手熟':.8}[sk]))-30+40   # 卖一条（小的动次抱着），炭炉三十，学生给四十
        m+=sum({'手生':r([],[桶],[大鲯鳅]),'普通':r([大鲯鳅],[大鲯鳅,桶],[金枪,桶]),'手熟':r([大鲯鳅,金枪],[金枪,金枪],[大鲯鳅,大鲯鳅,桶])}[sk])
        s.net0=False
        if m>=300 and R.random()<.6:m-=300;m+=4*桶;s.net0=True;s.todo=[x for x in s.todo if x[0]!='网兜']
        s.d2=m;m-=RENT;s.cred+=RENT;s.owe=m<0;m+=星空+8*s.p['DRINK']*.7          # 开张：八块，一块一百
        s.add(m);s.net_[1]=(0,s.d1);s.net_[2]=(星空,m);s.line=2;s.boat+=1;s.sh=1;s.note(1,'粗线');s.dusk[1]=s.d1;s.dusk[2]=m;s.raw1=0
        s.kn|={(西,3)};s.t=1350;s.todoR=[z for z in s.todoR if z[0] not in s.kn];s.isl=2;s.last=1;s.open={1,2};s.newg=2
    def serve(s,f,ev):
        s.c['RENT']=0;one=s.sh==1;t=super().serve(f,ev)
        if one:s.m-=RENT;s.cred+=RENT
        return t
    def buy(s,d):
        h=[x for x in s.todo if d<D0.get(x[0],0)];s.todo=[x for x in s.todo if x not in h];super().buy(d)
        if h:s.todo+=h;s.todo.sort(key=lambda x:PLAN[s.plan].index(x[0]))
W.go=V.go
def hunt(s,d,night):                                                # 糖醋：第四天去浮木村的路上，一定捡得到
    z=[x for x in s.todoR if x[0]==(中,1)]
    if d<4 or night:
        s.todoR=[x for x in s.todoR if x not in z];t=V.hunt(s,d,night);s.todoR=z+s.todoR;return t
    if z:s.todoR.remove(z[0]);s.kn.add((中,1));s.note(d,'谱 糖醋')
    return V.hunt(s,d,night)
W.hunt=hunt
_n=W.note
def note(s,d,k):
    if k=='大冰舱':s.x['SUN']=10
    return _n(s,d,k)
W.note=note
def one4(a):
    sk,i,kw=a;MG.clear();MG.update({5});SIX.update({**dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8),**CF['AB'][1]})
    g=W(sk,i,**{**FIX,'CAPX':1.4})
    for k,v in kw.items():setattr(g,k,v if k!='pr' else {**PR,**v})
    g.go();return dict(log={n:d for n,d,t in reversed(g.log)},net=g.net_,morn=g.morn,short=g.short,d1=g.d1,d2=g.d2,owe=g.owe,net0=g.net0,dusk=g.dusk,box4=g.box4,stock=getattr(g,'stock',0))
def sim4(Q,sk,n,**kw):return Q.map(one4,[(sk,i,kw) for i in range(n)],5)
if __name__=='__main__':
    n=int(_A[0]) if _A else 200;shop=int(_A[1]) if len(_A)>1 else 1500;ship=int(_A[2]) if len(_A)>2 else 12000
    print('店',shop,'船',ship)
    with Pool(4) as Q:
        for p in(_A[3:] or ('点名的','加露台','船上全买')):
            for sk in('手生','普通','手熟'):
                r=sim4(Q,sk,n,plan=p,pr=dict(买下店=shop,远海船=ship));g=lambda k:np.array([x['log'].get(k,99) for x in r]);s=np.array([x['short'] for x in r])
                need=np.array([ship-(2600 if x['log'].get('快船',99)<=19 else 0) for x in r]);m=np.array([x['morn'][19] for x in r]);f=np.array([next((d for d in range(3,27) if x['morn'].get(d,0)>=w),99) for x,w in zip(r,need)])
                print(p,sk,'头天剩',P_([x['d1'] for x in r]),'租摊前',P_([x['d2'] for x in r]),'要欠%.0f%%'%(100*np.mean([x['owe'] for x in r])),'网兜%.0f%%'%(100*np.mean([x['net0'] for x in r])),'第二夜后',P_([x['dusk'][2] for x in r]),'第四黄昏够店%.0f%% 差(负多)%s'%(100*np.mean(s<=0),P_(s)),'卖剩鱼补齐够%.0f%%'%(100*np.mean([x['short']<=sum(x['box4'][1]) for x in r])),'店4天%.0f 5天%.0f'%(100*np.mean(g('买下店')<=4),100*np.mean(g('买下店')<=5)),'第19早够%.0f%% 多%s'%(100*np.mean(m>=need),P_(m-need)),'头回够',P_(f),' '.join('%s%g'%(k,M(g(k))) for k in PLAN[p]),flush=True)
