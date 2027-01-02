# 新头两天 + 定稿日程，算到第 19 天早上。python3 new.py
import sys;from opt import *
econ=E.econ
# 名 鱼 倍 线 船 最早第几天
DAY_={'家岛':1,'糖沙嘴':1,'浮木村':4,'双峰岛':6,'大肋骨岛':9,'面包屑岛':11,'瞭望岛':14}
FISH2={'家岛':['打水漂','跳高','愣头青'],'糖沙嘴':['愣头青','打水漂','跳高']}        # 9:48 那版玩法稿刚改的
econ.ISLE[:]=[(x[0],FISH2.get(x[0],x[1]))+x[2:5]+(DAY_[x[0]],) for x in econ.ISLE]
PR=dict(粗线=40,虾网=120,买下店=1100,巴尼=550,顶篷船=700,罗莎=950,钢丝线=700,鲁克=1500,塘一=1500,笼子两只=450,塘二=2400,快船=2600,二层露台=4500,笼子再两只=1200,水上浮台=6500,远海船=12000)
NAMED=['买下店','虾网','巴尼','顶篷船','罗莎','鲁克']                      # 日程点了名的
PLAN={'点名的加钢丝线一口塘露台':NAMED+['钢丝线','塘一','二层露台'],'只买点名的':NAMED,'再加钢丝线和一口塘':NAMED+['钢丝线','塘一'],'再加笼子二塘快船':NAMED+['钢丝线','塘一','笼子两只','塘二','快船'],
      '连露台浮台都买':['买下店','虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一','笼子两只','塘二','快船','二层露台','笼子再两只','水上浮台']}
S17=1.7
class N(E14):
    pr=PR;plan='再加钢丝线和一口塘';n1=.7;n2=.7;fest=(1.9,1.6);sell=0;hold=()
    def settle(s,d,gross):
        r=gross*s.c['RENT'];s.cred+=r;s.add(gross-r);s.net_[d]=(gross,gross-r);s.src['上菜']+=gross-r
    def raw(s,k,q):v=s.val1((IX[k],0,0))*q;s.add(v);s.src['生卖']+=v;return v
    def two(s):
        """头两天照稿子走，不掷骰子，只有第二天自己挑的那一两条看手"""
        p=s.p;main=lambda k:s.base[IX[k]]*p['MAIN'];b=lambda k:(IX[k],0,SP[IX[k]][2])
        # 第一天：沙丁一网(四份)、真鲷一条(两份)生卖；大鲯鳅六份，卖给三位里的两位，第三位吃现钓的一条真鲷
        s.raw1=s.raw('打水漂',4)+s.raw('愣头青',2)
        s.settle(1,(2*main('大鲯鳅')+main('愣头青')+3*p['DRINK'])*s.n1);s.box[b('大鲯鳅')]+=4;s.box[b('愣头青')]+=1
        s.m-=s.pr['粗线'];s.line=2;s.sh=1;s.note(1,'粗线');s.t=500;s.dusk[1]=s.m
        # 第二天：金枪鱼、海鲈、自己挑一两条、发光的大鲯鳅（上锅，不生卖）
        s.kn|={(西,3),(中,1)};s.box[b('回马枪')]+=3;s.box[b('滑头')]+=2
        for _ in range({'手熟':2,'普通':1+(s.R.random()<.5),'手生':1}[s.sk]):
            k=s.R.choice(['跳高','回马枪'])
            if s.R.random()<s.k[2]:s.box[b(k)]+=NUM[k]
        want=6*p['NS'];side=0
        for x in sorted(s.box,key=lambda x:s.base[x[0]]):
            q=min(want,s.box[x]);want-=q;s.box[x]-=q;side+=q*s.base[x[0]]*p['SIDEP']
        s.box=+s.box;s.settle(2,(6*main('大鲯鳅')+side+6*p['DRINK'])*s.n2);s.t=1100;s.dusk[2]=s.m
        s.todoR=[z for z in s.todoR if z[0] not in s.kn];s.isl=2;s.last=1;s.open={1,2};s.newg=2
    def buy(s,d):
        if d<4:return                              # 空店第四天才挂牌；头三天没别的可买
        h=[x for x in s.todo if d<5 and x[0] in('巴尼','顶篷船','罗莎','钢丝线')];s.todo=[x for x in s.todo if x not in h];super().buy(d);s.todo+=h   # 这几样第五天起才露面
        if h:s.todo.sort(key=lambda x:PLAN[s.plan].index(x[0]))
    def trim(s):
        if s.day==18 and s.fest_:return
        if s.day in(15,16,17):                       # 过节前三天，装不下的冻进大冰桶
            m,e=s.m,s.earn;src=s.src['生卖'];b0=C.Counter(s.box);super().trim();s.m,s.earn=m,e;s.src['生卖']=src;s.ice+=b0-s.box;return
        super().trim()
    def go(s,days=25):
        s.dq=[];s.nq=0;s.net_={};s.dusk={};s.morn={};s.ice=C.Counter();s.fest_=False;s.short=None;s.todo=[(n,s.pr[n]) for n in PLAN[s.plan]];s.slow=s.x
        s.two();s.morn[3]=s.m
        for d in range(3,days+1):
            s.day=d;e0=s.earn
            if d==3:s.kn.add((意,5));s.todoR=[z for z in s.todoR if z[0]!=(意,5)];s.note(d,'谱 意面')
            if d==5:s.due.append(1)
            g,t=s.sail(d,s.x['SUN'],False);s.t+=t+econ.DOCK
            if d==3:                                  # 往筏子上甩的三条，归老格斯了
                n=3
                for i,(b,q) in enumerate(g):
                    x=min(n,q) if b[0]!=IX['大鲯鳅'] else 0;g[i]=(b,q-x);n-=x
                g=[x for x in g if x[1]>0]
            if s.isl==3 and s.last==d:g.append(((IX['蟹'],0,1),4))   # 夹住船绳的一串青蟹
            s.t+=s.gate(d)
            if s.tank:
                ok=sorted({(s.base[IX[k]],k) for (k,f),c in s.cnt.items() if c>=5 and k not in('大鲯鳅','巨鲨')},reverse=True);g+=[((IX[k],0,SP[IX[k]][2]),s.c['POND']) for v,k in ok[:s.tank]]
            s.dq.append(sum(q for _,q in g));s.fest_=d==18;s.store(g);s.gate(d);s.dusk[d]=s.m
            if d==4:
                s.short=s.pr['买下店']-s.cred-s.m
            s.buy(d);ev=s.R.choice([1,1,s.x['SHEV']]);sea=s.R.choice([1,1,s.x['SEAX']]);s.now=s.crowd(s.era())
            if d==4 and s.sh>=2:                      # 买下店头一晚，满座
                for _ in range(20):
                    if sum(len(x['w']) for x in s.now)>=8:break
                    s.now=s.crowd(s.era())
            party=s.isl==6 and s.sh>=5 and not s.party and d>=13
            k=0 if d<=4 or d>=17 or party else s.decide(d,ev,sea);s.pick.append(k);f=s.x['LAMP'][k] if k<3 else 0;ng=[]
            if d==18:
                s.box+=s.ice;s.stock=sum(s.box.values());ev=s.fest[0] if s.stock>=60 else s.fest[1]
            if k:
                ng,t=s.sail(d,k,True,sea);s.t+=t;q=sum(x for _,x in ng)/k
                if sea==1:s.nq=q if not s.nq else .6*s.nq+.4*q
            if f>0:
                s.force=False
                if party:s.party=1;s.note(d,'请街坊')
                s.store(ng);ng=[];m0=s.m;n0=sum(s.box.values());s.t+=s.serve(f,ev)+17;s.net_[d]=(0,s.m-m0);s.closed=False;s.newg=None
                s.ordin=(s.m-m0)/ev
                if d==18:                             # 过节多卖掉的也从柜里拿走
                    x=int((n0-sum(s.box.values()))*.5);s.fest_=False
                    for b in sorted(s.box,key=s.val1):
                        y=min(x,s.box[b]);x-=y;s.box[b]-=y
                    s.box=+s.box;s.trim()
            else:s.t+=20;s.closed=True
            if ng:s.store(ng)
            s.gate(d);s.buy(d);s.inc.append(s.earn-e0);s.nrec[d]=len(s.kn);s.morn[d+1]=s.m
        return s
def one(a):
    sk,i,kw=a;MG.clear();MG.update({5});SIX.update({**dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8),**CF['AB'][1]})
    g=N(sk,i,**{**FIX,'CAPX':1.4})
    for k,v in kw.items():setattr(g,k,v if k!='pr' else {**PR,**v})
    g.go();return dict(log={n:d for n,d,t in reversed(g.log)},net=g.net_,dusk=g.dusk,morn=g.morn,short=g.short,cred=g.cred,won=g.won,party=g.party,earn=g.earn,pick=g.pick,inc=g.inc,t=g.t/60,stock=getattr(g,'stock',0),fees=g.fees,raw1=g.raw1,todo=[x[0] for x in g.todo],rich=next((d for d in range(3,27) if g.won and g.morn[d]>=(g.pr['远海船'])),99))
def sim(Q,sk,n=200,**kw):return Q.map(one,[(sk,i,kw) for i in range(n)],5)
P_=lambda z,*q:' '.join('%.0f'%x for x in np.percentile(z,q or (10,50,90)))
def show(sk,r,pr=PR):
    n=len(r);day=lambda k:[x['log'].get(k,99) for x in r]
    print('==',sk,n,'局 头一晚',P_([x['net'][1][1] for x in r]),'毛',P_([x['net'][1][0] for x in r]),'第二晚到手',P_([x['net'][2][1] for x in r]),'毛',P_([x['net'][2][0] for x in r]),'第三晚到手',P_([x['net'][3][1] for x in r]),'第3天早手里',P_([x['morn'][3] for x in r]))
    s=np.array([x['short'] for x in r]);print('  第四天黄昏买得起 %.0f%% 还差(负=多) %s'%(100*np.mean(s<=0),P_(s)),'没买起的中位差',M(s[s>0]) if (s>0).any() else 0,'哪天买下',{d:'%.0f%%'%(100*np.mean([x==d for x in day('买下店')])) for d in range(4,9)})
    for k in ['买下店','虾网','巴尼','顶篷船','罗莎','钢丝线','鲁克','塘一','笼子两只','塘二','快船','二层露台','笼子再两只','水上浮台','岛 双峰岛','岛 大肋骨岛','岛 面包屑岛','请街坊','岛 瞭望岛','赢巨鲨']:
        z=day(k)
        if min(z)<99:print('  %s %s(%.0f%%)'%(k,P_(z),100*np.mean([x<99 for x in z])),end=';')
    b=np.array([x['morn'][19] for x in r])-pr['远海船'];w=np.array([x['won'] for x in r])>0
    print('\n  第19早够船钱 %.0f%% 打赢倒帆%.0f%% 多出(负=差) %s 第16天早多出 %s 哪天早上够:%s 过节备货够%.0f%% 时长%.0f分 第4-8 9-12 13-17天日均%s 18天%s'%(100*np.mean((b>=0)&w),100*w.mean(),P_(b),P_([x['morn'][16]-pr['远海船'] for x in r]),P_([x['rich'] for x in r]),100*np.mean([x['stock']>=60 for x in r]),M([x['t'] for x in r]),[round(np.mean([x['inc'][a-3:b-2] for x in r])) for a,b in((4,8),(9,12),(13,17))],P_([x['inc'][15] for x in r])),flush=True)
if __name__=='__main__':
    n=int(sys.argv[1]) if len(sys.argv)>1 else 100
    with Pool(4) as Q:
        for pl in PLAN:
            print('\n######',pl)
            for sk in('手生','普通','手熟'):show(sk,sim(Q,sk,n,plan=pl))
