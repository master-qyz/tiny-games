# 三十天的账，第十二轮：菜系、客人、天黑灭灯、开通传送、找菜谱全接进来。
# python3 econ12.py [主|晚|传送|菜谱|想头|冰柜|拧]
# 接自 r10/hole.py 的 H30、r11/t.py 的参数、r12/dim.py 的开张规矩、r12/d_dusk.py 的灭灯。
import sys,os,collections as C,numpy as np
W=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/'
sys.path[:0]=[W+'money'];sys.argv,_A=['x'],sys.argv
import econ,dim
sys.argv=_A
from multiprocessing import Pool
TY,CU=dim.TY,dim.CU
# 名 类型 体型 一份底价 倍率(不用)；一样海鲜一个价，不随岛变
FISH={'打水漂':('沙丁',0,0,14,1),'跳高':('鲯鳅',0,1,18,1),'愣头青':('真鲷',0,1,20,2),'潜水艇':('石斑',0,2,22,2),'滑头':('海鲈',0,2,24,2),'回马枪':('金枪鱼',0,3,24,3),'大鲯鳅':('大鲯鳅',0,3,20,6),'巨鲨':('巨鲨',0,3,20,6)}
SEAF={'贝':('扇贝',2,0,18,2),'蟹':('螃蟹',1,1,20,2),'虾':('虾',1,0,19,3),'硬壳':('生蚝',2,1,23,2),'章鱼':('章鱼',3,2,22,4),'鱿鱼':('鱿鱼',3,0,20,3),'龙虾':('龙虾',1,2,28,1)}
NFISH={'大眼鲷':(0,1,19,2,1),'带鱼':(0,2,22,2,3),'星鳗':(0,1,25,2,4),'月亮鱼':(0,3,32,3,5),'剑鱼':(0,3,32,3,7)}   # 最后一格：第几座岛起
SP=[];IX={};NUM={}
for k,(n,t,z,b,q) in {**FISH,**SEAF}.items():IX[k]=len(SP);NUM[k]=q;SP.append((n,t,z,b,1,1))
NB0=len(SP)
for n,(t,z,b,q,i) in NFISH.items():IX[n]=len(SP);NUM[n]=q;SP.append((n,t,z,b,1,1))
BOATN=[(.35,0),(.3,1),(.25,1),(.25,2),(.25,2)]     # 夜里的鱼引来的船：占桌数几成、口袋（几堆）
FX=dict(S=1.7,PRICE=None,SUN=8,BF=0,COATF=(.66,.24,.08,.02),COATN=(.5,.33,.13,.04),OVER=.3,LAMP=(1,.8,.5,0),BPAY=1.7,NQ=0,BXM=(0,0),MERGE=0,RCAP=99,STAY=9,NOSK=0,FAME=(.75,.06),SIDES=None,SHIFT=6,WAIT=.5,FEE=(0,60,120,250,350,500,700),TASK=50,
        BOAT=1.,KNOWCELL=0,KNOW=.75,SEEK={'手熟':.8,'普通':.6,'手生':.45},SMART={'手熟':.9,'普通':.6,'手生':.3},ER={'手熟':.1,'普通':.15,'手生':.3},BX=None,CAPX=1.,MGOOD=0,
        fee='看着办',recipe='找',only=None,cook=None,snap=0,SHEV=1.4,SEAX=1.8,P=dict(WALK=.7),locals2=2,late='看着办',bait=1,COATS=.5)
#    座位 主推 冰柜份 普通筐 好货筐 秒
SHOP={0:(0,0,10**6,99,99,0),1:(6,1,24,4,2,55),2:(6,2,34,6,3,60),3:(6,2,38,6,3,60),4:(8,2,42,6,3,70),5:(16,3,80,8,4,90),6:(20,3,95,8,4,90),7:(26,3,115,8,4,90)}
PRICE=[('粗线',40),('小摊',300),('虾网',120),('买下店',1100),('巴尼',550),('顶篷船',700),('罗莎',950),('钢丝线',700),('鲁克',1500),('塘一',1500),('笼子两只',450),('塘二',2400),('快船',2600),('二层露台',4500),('笼子再两只',1200),('水上浮台',6500),('远海船',12000)]
# 菜谱：(菜系,类型),第几座岛起,白天/夜里/都行,是不是进岛白送,秒
REC=[((1,1),1,'昼',1,0),((4,0),2,'昼',0,6),((0,2),2,'昼',0,6),((3,1),3,'昼',1,0),((0,3),3,'昼',0,7),((4,1),2,'夜',0,8),((3,3),2,'夜',0,12),((2,2),4,'昼',0,8),((3,0),4,'昼',0,6),((4,2),4,'昼',0,8),((1,3),5,'昼',0,6),((2,1),6,'昼',1,0),((0,0),7,'夜',0,10)]
#    厨艺：菜系,到几级(0起),第几座岛,何时,秒
SKL=[(0,1,2,'昼',12),(2,1,1,'夜',15),(3,1,3,'昼',10),(4,1,3,'雷',10),(1,1,5,'昼',10),(1,2,6,'昼',6)]
# ---------- 开张：在 dim.play 上补一条“夜里的鱼引来的船”，船上的人在船上吃，不占椅子 ----------
def play(e,S,A,p,full=False):
    inc,sold,rem,walk,emp=PLAY0(e,S,A,p,True);A=np.atleast_2d(A);bt=e.get('boat')
    if bt is not None:
        D=S['D'];ix=np.arange(len(A));h=A[:,3];mu=np.array(p['MUL'])[h]
        for j in range(3):
            on=A[:,j]>=0;d=np.maximum(A[:,j],0);b=D[d,0];sp=np.array([x[0] for x in S['B']])[b]-NB0;nt=on&(sp>=0);z=np.maximum(sp,0)
            x=np.where(nt&(h<=np.array([q[1] for q in BOATN])[z]),np.minimum(np.array(bt)[z],rem[ix,b]),0);rem[ix,b]-=x
            pay=S['bp'][b]*p['MAIN']*np.array(p['PAY'])[np.array([q[1] for q in S['B']])[b]];inc=inc+x*(pay*e['bpay']+p['DRINK'])*mu
    return (inc,sold,rem,walk,emp) if full else inc
PLAY0=dim.play;dim.play=play
class E12(econ.G):
    def __init__(s,sk,seed,pol=None,**fx):
        s.x={**FX,**fx};bad=set(fx)-set(FX);assert not bad,bad
        super().__init__(sk,seed,pol,price=list(s.x['PRICE'] or PRICE));s.r=np.random.default_rng(seed+7);X=s.x['S'];s.x['late']=pol or s.x['late']
        dim.SP[:]=[(n,t,z,b*X,i,q) for n,t,z,b,i,q in SP];s.base=np.array([x[3]*X for x in SP]);s.p={**dim.P0,'DRINK':dim.P0['DRINK']*X,**s.x['P']}
        s.box=C.Counter();s.kn={(1,0)};s.lv=np.zeros(5,int);s.todoR=list(REC);s.todoS=list(SKL);s.open={1};s.due=[];s.pick=[];s.rows=[];s.nrec={};s.fees=0.;s.tsk=0;s.over=[0,0,0.];s.fill=[];s.lights=[];s.avg=0;s.daily=[];s.newg=None;s.sinceT=0;s.lastrec=0;s.wait=False
    # ---- 海上 ----
    def coatx(s,night,sea):
        w=s.x['COATN' if night else 'COATF'];r=int(s.r.choice(4,p=w))
        return r if not sea or s.R.random()<s.x['COATS'] else 0
    def item(s,k,night,sea=False):
        i=IX[k];r=s.coatx(night,sea);z=SP[i][2]
        if r and z<3 and s.R.random()<s.x['OVER']:z+=1
        if s.x['MERGE']:r,z=(min(r,2),SP[i][2]) if s.x['MERGE']==2 else (r,SP[i][2] if not r else z)
        return [((i,r,z),NUM[k]+(s.x['NQ'] if i>=NB0 else 0))]
    def ev1(s,k,night,ev,sea):
        g,slow,*w=s.k
        if sea:
            sec=econ.SQUID[0] if k=='鱿鱼' else econ.SEA[k][0];t=g*.6*(1-.08*(s.boat-1))/ev+sec*(slow if k=='章鱼' else 1+(slow-1)*.5)
            return (t*.8,[]) if s.R.random()>s.k[6] else (t,s.item(k,night,True))
        t,q=s.fish(k,1.,night,ev);return t,(s.item(k,night) if q else [])
    def sail(s,d,sun,night,ev=1):
        """sun=还能打几场。太阳只跟着打鱼走，开船不算。返回：货、花了几秒"""
        got=[];t=20. if night else 25.;nx=econ.ISLE[s.isl] if s.isl<7 else None
        if not night and nx and s.line>=nx[3] and s.boat>=nx[4] and d>=max(nx[5],s.last+2) and (s.isl<6 or s.party) and s.isl<s.x['STAY']:
            t+=econ.HOP+econ.TALK;s.isl+=1;s.last=d;s.note(d,'岛 '+nx[0]);here=econ.ISLE[s.isl-1];s.due.append(s.isl)
        else:here=econ.ISLE[s.isl-1] if s.R.random()<.65 else econ.ISLE[s.R.randrange(s.isl)]
        t+=s.hunt(d,night)
        lure=not night and not s.tank
        if not night:
            for _ in range(s.cage):t+=econ.CAGE[0];got+=s.item('龙虾',False,True)
            if d>=3:
                k='巨鲨' if s.isl==7 and not s.won and d>=15 else '大鲯鳅';a,g=s.ev1(k,False,1,False);t+=a;sun-=2
                if k=='巨鲨':
                    s.won=1;s.note(d,'赢巨鲨')
                    g=[]
                got+=g
        op=[k for k,v in econ.SEA.items() if s.isl>=econ.WHERE[k] and (v[4] is None or s.net)];nop=[n for n,v in NFISH.items() if s.isl>=v[4]]
        while sun>0:
            if s.R.random()<(.45 if not night else .15):
                nw=[k for k in op if k not in s.seen];k=nw[0] if nw else s.R.choice(op);s.first(d,k);a,g=s.ev1(k,night,ev,True);sun-=1 if k=='章鱼' else .5
            elif night and d>=econ.SQUID[3] and s.R.random()<.35:k='鱿鱼';s.first(d,k);a,g=s.ev1(k,night,ev,True);sun-=1
            else:
                k=s.R.choice(here[1]);a,g=s.ev1(k,night,ev,False);sun-=1
                if g and night and s.R.random()<.7:g=s.item(s.R.choice(nop),True)
            t+=a
            if g and lure:lure=False;(b,q),=g;g=[(b,q-1)] if q>1 else []
            got+=g
            if night and ev>1 and g and s.R.random()<.6:got+=s.item(s.R.choice(nop),True)   # 来鱼群：同样一条的工夫捞得多
        return got,t
    def hunt(s,d,night):
        """找菜谱：一次出港最多碰上一张，再加一样厨艺"""
        t=0;md=s.x['recipe'];pr=s.x['SEEK'][s.sk];storm=s.R.random()<.2;ok=lambda w:w==('夜' if night else '昼') or (w=='雷' and storm and not night)
        def want(c):return md=='找' or md==c
        n=0
        for z in list(s.todoR):
            (c,ty),i,w,free,sec=z
            if s.isl<i or not ok(w) or len(s.kn)>=s.x['RCAP']:continue
            if free or (n==0 and want(c) and s.R.random()<pr):s.kn.add((c,ty));s.todoR.remove(z);t+=sec;n+=not free;s.note(d,'谱 %s%s'%(CU[c],TY[ty]))
        for z in [] if s.x['NOSK'] else list(s.todoS):
            c,l,i,w,sec=z
            if s.isl>=i and ok(w) and want(c) and s.lv[c]==l-1 and s.R.random()<pr*.7:s.lv[c]=l;s.todoS.remove(z);t+=sec;s.note(d,'艺 %s%d'%(CU[c],l+1));break
        return t
    def buy(s,d):
        need=lambda n:{'虾网':s.isl>=3,'鲁克':s.isl>=5,'罗莎':s.isl>=3,'远海船':bool(s.won)}.get(n,s.isl>=6 if n[:2]=='笼子' else s.isl>=4 if n[0]=='塘' else True)
        for _ in range(2):                       # 一次靠岸最多买两样；没到的先跳过
            i=next((i for i,x in enumerate(s.todo) if need(x[0])),None)
            if i is None:return
            n,p=s.todo[i];c=max(0,p-s.cred) if n=='买下店' else p
            if s.m<c:return
            s.m-=c;s.todo.pop(i);s.note(d,n)
            if n=='小摊':s.box+=C.Counter({(0,0,0):8})       # 橘猫送一桶沙丁当开张贺礼
            if n in econ.UP:s.sh+=1;s.force|=n in('小摊','买下店')
            elif n in('粗线','钢丝线'):s.line+=1
            elif n[-1]=='船':s.boat+=1
            elif n[0]=='塘':s.tank+=1
            elif n[0]=='笼':s.cage+=2
            elif n=='虾网':s.net=True
    # ---- 冰柜 ----
    def val1(s,b):return s.base[b[0]]*.5*s.p['PAY'][b[1]]
    def store(s,g):
        for b,q in g:s.box[b]+=q
        if not s.sh:
            z=sorted(s.box,key=s.val1);need=s.todo[0][1] if s.todo and s.todo[0][0]=='小摊' else 1e9
            for b in z:
                while s.box[b] and s.m<need:s.box[b]-=1;s.add(s.val1(b));s.src['生卖']+=s.val1(b)
            s.box=+s.box;s.buy(s.day)
            if not s.sh:return
        s.trim()
    def trim(s):
        T,H,cap,b0,b1,_=SHOP[s.sh];cap=int(cap*s.x['CAPX']);b0,b1=s.x['BX'] or (b0+s.x['BXM'][0]*(s.sh>=5),b1+s.x['BXM'][1]*(1 if s.sh>=5 else .5));b1=int(b1);tot=sum(s.box.values());over=tot-cap;hit=over>0;s.over[2]+=0
        def sell(b,x):
            v=s.val1(b)*x;s.add(v);s.src['生卖']+=v;s.box[b]-=x;s.over[0]+=x
        for b in sorted(s.box,key=s.val1):
            if over<=0:break
            x=min(over,s.box[b]);over-=x;sell(b,x)
        s.box=+s.box;h2=False
        for f,n in((0,b0),(1,b1)):
            z=sorted([b for b in s.box if (b[1]>0)==f],key=lambda b:s.val1(b)*s.box[b])
            for b in z[:max(0,len(z)-n)]:sell(b,s.box[b]);h2=True
        s.box=+s.box;s.fill.append((s.day,sum(s.box.values())/cap,hit,h2,len([b for b in s.box if b[1]==0]),len([b for b in s.box if b[1]>0])))
    # ---- 晚上 ----
    def era(s):
        T,H,*_=SHOP[s.sh];return dict(T=round(T*(1+s.x['WAIT'])) if s.closed else T,H=H,m=(2,3) if s.sh==1 else (3,4) if H==2 else (4,6),F=(.35,.9) if s.sh==1 else (.25,.7) if H==2 else (.2,.55))
    def crowd(s,e):
        if s.x['SIDES']:s.p['NS']=s.x['SIDES'][0]+len(s.kn)//s.x['SIDES'][1]      # 会的菜多，一桌就多点几盘
        R=s.r;p=s.p;op=[i-1 for i in sorted(s.open)];GR=p['GR'];k=min(len(op),int(R.integers(e['m'][0],e['m'][1]+1)));gs=set(R.choice(op,k,replace=False).tolist())
        if s.newg and s.newg-1 in op:
            if len(gs)>=k:gs.discard(next(iter(gs-{s.newg-1}),None))
            gs.add(s.newg-1)
        gs=sorted(gs)
        u=R.random();td=(u<p['TIDE'])*1-(u>1-p['TIDE'])*1;kc=sorted({c for c,_ in s.kn});o=[];unk=0
        lo=max(0,(min(e['m'][0],2+(s.sh>4)) if s.x['locals2']==1 else e['m'][0])-len(gs)) if s.x['locals2'] else 0        # 岛开得少，人来得少：街坊多站一堆（同一种人，口袋不同）
        for g in gs+[0]*lo:
            x=GR[g];n=max(1,int(dim.r5(e['T']*R.uniform(*e['F'])*x[7]*(s.x['FAME'][0]+s.x['FAME'][1]*len(s.kn)))));pu=R.choice(3,p=x[6]);w=[int(pu) if R.random()>p['MIX'] else int(R.choice(3,p=x[6])) for _ in range(n)];w=[min(2,max(0,y+td)) for y in w];cr=None
            if x[3]:
                kk=sorted({c for c,t in s.kn if x[2] is None or t==x[2]}) if s.x['KNOWCELL'] else kc;kk=kk or kc;uk=[c for c in range(5) if c not in kk]
                if uk and not(s.sh==1 and unk) and R.random()>s.x['KNOW']:cr=int(R.choice(uk));unk+=1
                else:cr=int(R.choice(kk))
            o.append(dict(g=int(g),ty=x[2],cu=cr,ra=x[4],sz=x[5],w=w))
        return o
    def cut(s,cr,f):
        """灯灭一盏走一拨：每伙按成数少人"""
        o=[]
        for g in cr:
            w=[y for y in g['w'] if s.r.random()<f] if f<1 else g['w'];o.append({**g,'m':np.array([sum(y>=h for y in w) for h in range(3)])})
        o=[g for g in o if g['m'][0]>0];return o or [dict(g=0,ty=0,cu=None,ra=0,sz=0,m=np.zeros(3,int))]
    def setup(s,cr,f,box=None):
        e=s.era();T=e['T'];e['boat']=[max(1,round(T*q*s.x['BOAT']*(f if s.x['BF'] else 1))) if s.x['BOAT'] else 0 for q,_ in BOATN];e['bpay']=s.x['BPAY'];p=s.p;return e,dim.setup(e,box or s.box,s.kn,s.lv,s.cut(cr,f),p)
    def top(s):return int(np.argmax(s.lv+.1*np.array([sum(c==k for c,_ in s.kn) for k in range(5)])))
    def choose(s,e,S,cook=None):
        ck=cook or s.x['cook'] or ('动脑' if s.R.random()<s.x['SMART'][s.sk] else '海獭');ok=None;on=s.x['only']
        if ck=='只用最熟':on=s.top();ck='动脑'
        if on is not None:ok=S['D'][:,1]==on;ok=ok if ok.any() else S['D'][:,1]<0
        if ck=='动脑':return dim.brain(e,S,s.p,s.r,er=s.x['ER'][s.sk],ok=ok)
        if ck=='照图':return dim.otter(e,S,s.p)
        if ck=='海獭':return dim.lazy(e,S,s.p,s.lv)
        if ck=='随手':return dim.casual(e,S,s.lv)
        return dim.fixed(e,S,*ck,s.lv)
    def serve(s,f,ev):
        if not s.box:s.add(s.p['DRINK']*2);s.daily.append((s.day,0,1));return SHOP[s.sh][5]
        e,S=s.setup(s.now,f);a=s.choose(e,S);v,sold,rem,walk,emp=play(e,S,a,s.p,True);n0=sum(s.box.values())
        if s.x['snap']:
            r={k:play(e,S,s.choose(e,S,k),s.p)[0] for k in('动脑','照图','海獭','随手','只用最熟')};r['守']={(h,c,w):play(e,S,dim.fixed(e,S,h,c,w,s.lv),s.p)[0] for h in dim.HOW for c in range(6) for w in range(3)}
            bl=dim.setup(e,s.box,s.kn,s.lv,[{**g,'ty':None,'cu':None,'ra':0,'sz':0} for g in S['cr']],s.p);r['不看图']=play(e,S,dim.brain(e,S,s.p,s.r,see=bl),s.p)[0]
            s.rows.append((s.day,s.sh,len({g['g'] for g in s.now}),len(s.kn),r,float(emp[0])/e['T'],rem[0].sum()/n0,len(S['D'])))
        inc=v[0]*ev;s.daily.append((s.day,rem[0].sum()/n0,float(emp[0])/e['T'],s.sh,inc,n0-rem[0].sum()));s.box=+C.Counter({b:int(rem[0,i]) for i,b in enumerate(S['B'])})
        s.avg=inc/max(1,n0-rem[0].sum()) if not s.avg else .5*s.avg+.5*inc/max(1,n0-rem[0].sum())
        if s.sh==1:r=inc*s.c['RENT'];s.cred+=r;inc-=r
        s.add(inc);s.src['上菜']+=inc;s.nights.append((s.sh,inc,s.day));return SHOP[s.sh][5]*(1+(s.x['WAIT'] if s.closed else 0))
    def decide(s,d,ev,sea):
        """看着办：0条、1条、2条、整晚各估一遍，估得有两成上下的出入。心里的账：今晚进账＋留到明晚的货值多少"""
        pol=s.x['late']
        if s.force:return 0
        if isinstance(pol,int):return pol
        if pol=='轮着':return s.x['SHIFT'] if s.pick and s.pick[-1]<3 else 0
        if pol=='三晚一开':return 0 if d%3==0 else s.x['SHIFT']
        dayq=np.mean([x for x in s.dq[-3:]]);pn=s.nq or 2.;cap=SHOP[s.sh][2]*s.x['CAPX'];T=SHOP[s.sh][0];raw=.5*np.mean(s.base)*1.2;u=s.avg or raw*2.5;tot=sum(s.box.values());best=None
        def stock(q,T):   # 明晚有 q 份货，值多少：够坐满的部分按上菜算，多的按生卖
            q=min(q,cap)+0.;need=T*3.;return u*min(q,need)+raw*.9*max(0,q-need)
        for k in(0,1,2,s.x['SHIFT']):
            f=s.x['LAMP'][k] if k<3 else 0;n=pn*k*(1.5 if sea>1 else 1)
            if f>0:
                if s.box:e,S=s.setup(s.now,f);a=dim.otter(e,S,s.p);v,_,rem,*_=play(e,S,a,s.p,True);v=v[0]*ev;left=rem[0].sum()
                else:v=left=0
                v+=stock(left+n+dayq,T)
            else:v=stock(tot+n+dayq,T*(1+s.x['WAIT']))
            if sea>1:v+=k*raw*1.5
            v*=s.R.uniform(.88,1.12)
            if best is None or v>best[0]:best=(v,k)
        s.why.append((d,tot/cap,sea>1,ev>1,s.closed,best[1]));return best[1]
    def gate(s,d):
        """开通传送：看着办=钱够三倍就付，不够就做支线；付/做/不开"""
        m=s.x['fee'];t=0
        for i in list(s.due):
            f=s.x['FEE'][i-1]
            if m=='不开':continue
            if m=='做' or (m=='看着办' and s.m<3*f):s.due.remove(i);s.tsk+=1;t+=s.x['TASK']
            elif s.m>=f:s.m-=f;s.fees+=f;s.due.remove(i)
            else:continue
            s.open.add(i);s.newg=i;s.note(d,'通 '+econ.ISLE[i-1][0])
        return t
    def go(s,days=30):
        s.dq=[];s.nq=0
        for d in range(1,days+1):
            s.day=d;e0=s.earn;sun=s.x['SUN']-(4 if d==1 else 0)
            if d==1:s.t+=120
            g,t=s.sail(d,sun,False);s.t+=t+econ.DOCK+s.gate(d)
            if s.tank:
                ok=sorted({(s.base[IX[k]],k) for (k,f),c in s.cnt.items() if c>=5 and k not in('大鲯鳅','巨鲨')},reverse=True);g+=[((IX[k],0,SP[IX[k]][2]),s.c['POND']) for v,k in ok[:s.tank]]
            s.dq.append(sum(q for _,q in g));s.store(g);s.gate(d);s.buy(d);ev=s.R.choice([1,1,s.x['SHEV']]);sea=s.R.choice([1,1,s.x['SEAX']])
            if not s.sh:k=3
            else:
                s.now=s.crowd(s.era());k=s.decide(d,ev,sea);s.pick.append(k)
            f=(s.x['LAMP'][k] if k<3 else 0) if s.sh else 0;ng=[]
            if k:
                ng,t=s.sail(d,k,True,sea);s.t+=t;q=sum(x for _,x in ng)/k
                if sea==1:s.nq=q if not s.nq else .6*s.nq+.4*q
            if f>0:
                s.force=False
                if s.isl==6 and s.sh>=5 and not s.party:s.party=1;s.note(d,'请街坊')
                s.store(ng);ng=[]                           # 刚钓的夜鱼当晚就能上菜
                s.t+=s.serve(f,ev)+17;s.closed=False;s.newg=None
            else:s.t+=20;s.closed=s.sh>0
            if ng:s.store(ng)
            s.gate(d);s.buy(d);s.inc.append(s.earn-e0);s.nrec[d]=len(s.kn)
        return s
def one(a):
    sk,i,fx=a;g=E12(sk,i,**fx).go(30);return dict(log={n:(d,t) for n,d,t in reversed(g.log)},earn=g.earn,t=g.t/60,pick=g.pick,nights=g.nights,rows=g.rows,fill=g.fill,daily=g.daily,nrec=g.nrec,fees=g.fees,tsk=g.tsk,inc=g.inc,over=g.over,lv=g.lv.tolist(),src=g.src,dq=g.dq,why=g.why)
M=np.median
def many(Q,sk='普通',N=60,**fx):return Q.map(one,[(sk,i,fx) for i in range(N)],3)
def when(r,n):return M([x['log'].get(n,(31,400))[0] for x in r]),M([x['log'].get(n,(31,400))[1] for x in r])
KEY=('小摊','买下店','巴尼','罗莎','鲁克','二层露台','水上浮台','赢巨鲨','远海船')
def head(tag,r,b=None):
    e=M([x['earn'] for x in r]);p=M([x['earn']/x['t'] for x in r]);P=np.array([k for x in r for k in x['pick']]);n=len(P)
    print('%-16s 进账%6.0f%s 每分钟%3.0f%s 一天%.1f分｜'%(tag,e,'' if not b else '(%.0f%%)'%(100*e/b[0]),p,'' if not b else '(%.0f%%)'%(100*p/b[1]),M([x['t'] for x in r])/30)+' '.join('%s%g天%.0f分'%((k,)+when(r,k)) for k in KEY)+'｜准点%.0f 一条%.0f 两条%.0f 整晚%.0f'%tuple(100*(P==k).sum()/n for k in(0,1,2,6)),flush=True);return e,p
def levels(r):
    o=[]
    for k in range(1,8):
        z=[n for x in r for n in x['daily'] if len(n)>3 and n[3]==k]
        if len(z)>10:o.append('店%d %.0f钱%.0f份剩%.0f%%空%.0f%%'%(k,M([n[4] for n in z]),np.mean([n[5] for n in z]),100*np.mean([n[1] for n in z]),100*np.mean([n[2] for n in z])))
    return ' '.join(o)
if __name__=='__main__':
    md=sys.argv[1] if len(sys.argv)>1 else '主';N=int(os.environ.get('N',60));XX=eval(os.environ.get('X','{}'))
    with Pool(4) as Q:
        if md=='主':
            for sk in econ.SK:
                r=many(Q,sk,N,**XX);head(sk,r);print('   ',levels(r));print('    每天进账',{d:round(np.mean([x['inc'][d-1] for x in r])) for d in(1,3,5,8,12,16,20,25,30)},'白天份数',{d:round(np.mean([x['dq'][d-1] for x in r])) for d in(2,5,10,15,25)},'会几道',{d:float(M([x['nrec'][d] for x in r])) for d in(1,2,3,4,5,7,10,15,23,30)},'传送花%.0f 做支线%.1f条'%(M([x['fees'] for x in r]),np.mean([x['tsk'] for x in r])))
        if md=='细':
            r=many(Q,'普通',N,**XX);ns={k for x in r for k in x['log']}
            for n in sorted(ns,key=lambda n:when(r,n)[1]):print(n,'第%g天 %.0f分'%when(r,n),'%.0f%%'%(100*np.mean([n in x['log'] for x in r])))
        if md=='晚':
            for sk in econ.SK:
                b=None
                for k in(0,1,2,6,'轮着','三晚一开','看着办'):b=head(sk+' '+str(k),many(Q,sk,N,**{**XX,'late':k}),b) if b is None else (head(sk+' '+str(k),many(Q,sk,N,**{**XX,'late':k}),b),b)[1]
        if md=='传送':
            for sk in('普通','手生'):
                b=None
                for f in('看着办','付','做','不开'):
                    r=many(Q,sk,N,**{**XX,'fee':f});z=head(sk+' '+f,r,b);b=b or z;print('      花%.0f 支线%.1f条'%(M([x['fees'] for x in r]),np.mean([x['tsk'] for x in r])))
        if md=='菜谱':
            for sk in('普通','手生'):
                b=None
                for t,fx in [('都去找',{}),('完全不找',dict(recipe='不找'))]+[('专练'+CU[c],dict(recipe=c,only=c)) for c in range(5)]+[('都找只用最熟',dict(cook='只用最熟')),('都找每晚动脑',dict(cook='动脑')),('不找每晚动脑',dict(recipe='不找',cook='动脑')),('每晚海獭',dict(cook='海獭')),('每晚照图',dict(cook='照图')),('每晚随手',dict(cook='随手'))]:
                    r=many(Q,sk,N,**{**XX,**fx});z=head(sk+' '+t,r,b);b=b or z
        if md=='几道':
            b=None
            for t,fx in [('照常',{}),('只在家岛',dict(STAY=1)),('只到第三座岛',dict(STAY=3)),('只到第五座岛',dict(STAY=5)),('会4道为止',dict(RCAP=4)),('会7道为止',dict(RCAP=7)),('会10道为止',dict(RCAP=10)),('厨艺全不学',dict(NOSK=1)),('厨艺加倍',dict(P=dict(WALK=.7,SKP=(1,1.3,1.6))))]:
                r=many(Q,'普通',N,**{**XX,**fx});z=head(t,r,b);b=b or z;print('      第8-12天每天%.0f 第20-30天每天%.0f'%(np.mean([x['inc'][7:12] for x in r]),np.mean([x['inc'][19:] for x in r])))
        if md=='挑':
            for sk in econ.SK:
                w=[y for x in many(Q,sk,N,**XX) for y in x['why']];f=lambda z:'准点%.0f 一条%.0f 两条%.0f 整晚%.0f (%d晚)'%(*[100*np.mean([y[5]==k for y in z]) for k in(0,1,2,6)],len(z))
                for n,c in(('平常夜',lambda y:not y[2] and not y[3]),('海上来鱼群',lambda y:y[2] and not y[3]),('店里有喜事',lambda y:y[3] and not y[2]),('柜里不到四成',lambda y:y[1]<.4),('柜里八成以上',lambda y:y[1]>.8),('昨晚歇过',lambda y:y[4]),('昨晚开过',lambda y:not y[4])):print(sk,n,f([y for y in w if c(y)]))
        if md=='坏夜':
            for sk in econ.SK:
                z=[y for x in many(Q,sk,N,**XX) for y in x['daily']];print(sk,'空一半以上%.0f%% 空八成以上%.1f%%'%(100*np.mean([y[2]>.5 for y in z]),100*np.mean([y[2]>.8 for y in z])),'剩货十晚八晚',np.percentile([y[1] for y in z],[10,90]).round(2),'卖得九成光以上%.0f%%'%(100*np.mean([y[1]<.1 for y in z])))
        if md=='拧':
            R=np.random.default_rng(11);Z=[]
            for i in range(10):
                j=lambda x:x*R.uniform(.8,1.2);fx=dict(S=j(1.7),SUN=j(8),WAIT=j(.5),BPAY=j(1.7),LAMP=(1,min(1,j(.8)),j(.5),0),OVER=j(.3),P=dict(WALK=j(.7),MAIN=j(1.8),SIDEP=j(.5),DRINK=j(8)*1.7,TIDE=j(.2),PAY=(1,1+j(.5),1+j(1),1+j(2)),MUL=(1-j(.3),1,1+j(.5)),SHARE=(j(.2),j(.5),1,1)))
                g={k:many(Q,'普通',24,**{**fx,**v}) for k,v in dict(常=dict(),准=dict(late=0),一=dict(late=1),整=dict(late=6),不找=dict(recipe='不找'),专西=dict(recipe=1,only=1),海獭=dict(cook='海獭')).items()};e={k:M([x['earn'] for x in r]) for k,r in g.items()}
                Z.append([when(g['常'],'小摊')[1],when(g['常'],'买下店')[1],when(g['常'],'鲁克')[1],when(g['常'],'远海船')[0]]+[100*e[k]/e['常'] for k in e if k!='常']);
            Z=np.array(Z);print(' '.join('%s%.0f(%.0f~%.0f)'%(n,a,b,c) for n,a,b,c in zip(('小摊分','买店分','鲁克分','第二片海天','天天准点%','天天一条%','天天整晚%','不找菜谱%','专练西班牙%','海獭%'),Z.mean(0),Z.min(0),Z.max(0))))
        if md=='想头':
            for lab,late in(('看着办','看着办'),):
                r=many(Q,'普通',N,**{**XX,'snap':1,'late':late});Z=[z for x in r for z in x['rows']]
                for a,b in((1,2),(3,4),(5,6),(7,9),(10,14),(15,22),(23,30)):
                    z=[x for x in Z if a<=x[0]<=b]
                    if not z:continue
                    B=np.mean([x[4]['动脑'] for x in z]);ks=z[0][4]['守'];g=max((np.mean([x[4]['守'][k] for x in z])/B,str(k)) for k in ks);print('第%d-%d天 %d晚 几种人%.1f 会%.1f道 可摆%.0f样｜动脑%.0f '%(a,b,len(z),np.mean([x[2] for x in z]),np.mean([x[3] for x in z]),np.mean([x[7] for x in z]),B)+' '.join('%s%.0f%%'%(k,100*np.mean([x[4][k] for x in z])/B) for k in('照图','海獭','随手','只用最熟','不看图'))+' 死守最强%.0f%%%s｜空位%.0f%% 剩%.0f%%'%(100*g[0],g[1],100*np.mean([x[5] for x in z]),100*np.mean([x[6] for x in z])),flush=True)
        if md=='冰柜':
            for sk in econ.SK:
                for ck in(None,'动脑','海獭'):
                    r=many(Q,sk,N,**{**XX,'cook':ck});o=[]
                    for a,b in((1,4),(5,9),(10,16),(17,30)):
                        z=[y for x in r for y in x['fill'] if a<=y[0]<=b and y[1]<=1.01];w=[y[1] for x in r for y in x['daily'] if a<=y[0]<=b and len(y)>3]
                        if z and w:o.append('%d-%d天 打烊剩%.0f%% 装%.0f%%满 份数顶格%.0f%% 筐不够%.0f%% 普通%.1f好货%.1f筐'%(a,b,100*np.mean(w),100*np.mean([y[1] for y in z]),100*np.mean([y[2] for y in z]),100*np.mean([y[3] for y in z]),np.mean([y[4] for y in z]),np.mean([y[5] for y in z])))
                    print(sk,ck or '照平常','；'.join(o),'｜橘猫收走%.0f份/天，占进账%.0f%%'%(M([x['over'][0] for x in r])/30,100*np.mean([x['src']['生卖']/x['earn'] for x in r])),flush=True)
