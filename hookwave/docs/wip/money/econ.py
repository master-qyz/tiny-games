# 《乘舟钓浪》第一片海三十天的账，第八轮。人在才开店。 python3 econ.py [手熟|普通|手生] [主|晚|试|菜]
import random, statistics as st, sys
# ---- 量过的（来自上一轮）----
FIGHT={'打水漂':10,'跳高':15,'愣头青':19,'潜水艇':28,'滑头':28,'回马枪':34,'大鲯鳅':49,'巨鲨':64}
COAT=[(.55,1.0),(.29,1.3),(.13,2.0),(.03,5.0)]
HOP=58
# ---- 我定的：生卖一条、切几份 ----
RAW={'打水漂':12,'跳高':16,'愣头青':24,'潜水艇':36,'滑头':40,'回马枪':54,'大鲯鳅':90,'巨鲨':200}
CUT={'打水漂':1,'跳高':1,'愣头青':2,'潜水艇':2,'滑头':2,'回马枪':3,'大鲯鳅':6,'巨鲨':12}
# 海鲜：秒、生卖一回、几份、第几天开、要不要先买东西
SEA={'贝':(9,10,2,1,None),'蟹':(8,14,2,2,None),'虾':(12,18,2,4,'虾网'),'硬壳':(9,18,2,5,None),'章鱼':(24,40,3,7,None)}
WHERE={'蟹':1,'贝':2,'虾':3,'硬壳':4,'章鱼':5}
SQUID=(14,45,3,6); CAGE=(6,20,2)
ISLE=[('家岛',['打水漂','跳高'],1.0,1,1,1),('糖沙嘴',['愣头青','打水漂'],1.1,1,1,2),('浮木村',['潜水艇','愣头青'],1.2,1,1,4),
('双峰岛',['滑头','跳高'],1.4,1,2,7),('大肋骨岛',['回马枪','潜水艇'],1.5,1,2,9),('面包屑岛',['滑头','回马枪'],1.7,1,2,12),('瞭望岛',['回马枪','滑头'],1.9,1,2,15)]
PRICE=[('粗线',40),('小摊',300),('虾网',120),('买下店',800),('巴尼',600),('顶篷船',900),('罗莎',1200),('钢丝线',900),('鲁克',1800),('冰台',900),('塘一',1600),('笼子两只',500),
('炒锅',1500),('塘二',2600),('快船',3500),('大焖锅',2000),('二层露台',6000),('笼子再两只',1500),('水上浮台',8000),('远海船',12000)]
#          桌 每桌几道 黑板几格 冰柜几份 一晚秒
SHOP={0:(0,0,0,0,0),1:(6,1,3,18,55),2:(6,2,4,30,60),3:(6,3,5,40,60),4:(8,3,6,55,70),5:(16,3,8,90,90),6:(20,3,8,115,90),7:(26,3,9,150,90)}
UP={'小摊','买下店','巴尼','罗莎','鲁克','二层露台','水上浮台'}; POT={'油锅','汤锅','冰台','炒锅','大焖锅'}
CF=dict(DISH=2.0,NDISH=2.0,QUEUE=1,HIT=1.5,RENT=.2,POND=3,NB=1.25,SIDE=8,GROW=1.0,VAR=1,SEAEV=1,PORT=1.0,GAPX=1.0,CATX=1.0,SHEV=1.4,SEAX=1.8,CAP=1.0)
SK={'手熟':(15,1.0,.98,.96,.96,.95,.98),'普通':(22,1.2,.93,.75,.82,.85,.95),'手生':(32,1.5,.82,.45,.6,.6,.85)}
SMART={'手熟':.9,'普通':.5,'手生':.2}   # 有几成晚上会照客人口味换黑板，其余一键照旧
DAY=420;NIGHT=210;DOCK=40;TALK=60
METH=['烤','炸','汤','生','炒','焖']
class G:
    def __init__(s,sk,seed,pol='看着办',menu=None,skip=(),price=None,**cf):
        s.c={**CF,**cf};s.R=random.Random(seed);s.sk=sk;g,*k=SK[sk];s.k=[g*s.c['GAPX']]+k;s.pol=pol;s.menu=menu
        s.m=s.earn=s.t=0.;s.line=s.boat=1;s.sh=0;s.tank=s.cage=0;s.net=False;s.pot=2;s.won=0;s.party=0;s.isl=1;s.last=0;s.cred=0.;s.closed=False;s.fresh=False;s.force=False
        s.box=[];s.cnt={};s.todo=[p for p in (price or PRICE) if p[0] not in skip];s.log=[];s.new={};s.pick=[];s.why=[];s.inc=[];s.nights=[];s.seen=set()
        s.src=dict(生卖=0.,上菜=0.,椰子=0.);s.n=dict(生卖=0,上菜=0,进柜=0);s.hist=[];s.hn=[]
    def note(s,d,n): s.log.append((n,d,s.t/60));s.new.setdefault(d,[]).append(n)
    def add(s,v): s.m+=v;s.earn+=v
    def coat(s,night):
        x=s.R.random();x=x*.75+.25 if night else x;a=0
        for p,m in COAT:
            a+=p
            if x<=a:return m
        return 5.
    def first(s,d,n):
        if n not in s.seen: s.seen.add(n);s.note(d,'鲜 '+n)
    def fish(s,kind,f,night,ev=1):
        gap,slow,*w=s.k;gap*=(1-.08*(s.boat-1)-(.06 if s.tank else 0))/ev;slow*=1-.06*(s.line-1)
        p=min(.99,{'滑头':w[1],'回马枪':w[2],'大鲯鳅':w[3],'巨鲨':w[3]}.get(kind,w[0])+.04*(s.line-1));t=gap+FIGHT[kind]*slow
        if s.R.random()>p:return t*.8,[]
        s.cnt[(kind,f)]=s.cnt.get((kind,f),0)+1;c=max(1,round(CUT[kind]*s.c['PORT']))
        return t,[(RAW[kind]*f*s.coat(night)*(s.c['NB'] if night else 1)/c,kind,night)]*c
    def catch(s,k,f,night,ev=1):
        sec,raw,n,*_=SQUID if k=='鱿鱼' else SEA[k];gap,slow=s.k[:2];gap*=.6*(1-.08*(s.boat-1))/ev
        t=gap+sec*(slow if k=='章鱼' else 1+(slow-1)*.5)
        if s.R.random()>s.k[6]:return t*.8,[]
        n=max(1,round(n*s.c['PORT']));raw*=f*(1.3 if s.R.random()<.2 else 1)*(s.c['NB'] if night else 1)
        return t,[(raw/n,k,night)]*n
    def trip(s,left,night,d,ev=1):
        got=[]
        nx=ISLE[s.isl] if s.isl<7 else None
        if not night and nx and s.line>=nx[3] and s.boat>=nx[4] and d>=max(nx[5],s.last+2) and (s.isl<6 or s.party):
            left-=HOP+TALK;s.isl+=1;s.last=d;s.note(d,'岛 '+nx[0]);here=ISLE[s.isl-1]
        else:
            here=ISLE[s.isl-1] if s.R.random()<.65 else ISLE[s.R.randrange(s.isl)];left-=20 if night else 25
        lure=False
        if not night:
            if not s.tank:left-=25
            for _ in range(s.cage): left-=CAGE[0];got+=[(CAGE[1]*here[2]/CAGE[2],'龙虾',False)]*CAGE[2]
            if d>=3 and left>120:
                k='巨鲨' if s.isl==7 and not s.won else '大鲯鳅';t,g=s.fish(k,1. if k=='巨鲨' else 1+.1*(s.isl-1),False);left-=t
                if k=='巨鲨' and g: s.won=1;s.note(d,'赢巨鲨');g=[]
                got+=g;lure=not s.tank
        op=[k for k,v in SEA.items() if s.isl>=WHERE[k] and (v[4] is None or s.net)]
        while left>0:
            if night and d>=SQUID[3] and s.R.random()<.45: k='鱿鱼';t,g=s.catch(k,here[2],True,ev);s.first(d,k)
            elif s.R.random()<(.45 if not night else .2):
                nw=[k for k in op if k not in s.seen];k=nw[0] if nw else s.R.choice(op);s.first(d,k);t,g=s.catch(k,here[2],night,ev)
            else: t,g=s.fish(s.R.choice(here[1]),here[2],night,ev)
            left-=t
            if g and lure: lure=False;g=g[1:]
            got+=g
        return got
    def store(s,g):
        if not s.sh and s.todo and s.todo[0][0]=='小摊' and s.m+sum(x[0] for x in g)>=s.todo[0][1]:   # 卖到刚够交摊钱，剩下的留着今晚上菜
            g=sorted(g)
            while s.m<s.todo[0][1]: x=g.pop(0);s.add(x[0]);s.src['生卖']+=x[0];s.n['生卖']+=1
            s.buy(s.day)
        s.box+=g;s.box.sort(key=lambda x:-x[0]*(s.c['NDISH'] if x[2] else s.c['DISH']));cap=int(SHOP[s.sh][3]*s.c['CAP']);x=s.box[cap:];s.box=s.box[:cap]
        v=sum(i[0] for i in x);s.add(v);s.src['生卖']+=v;s.n['生卖']+=len(x)
    def val(s,x): return x[0]*(s.c['NDISH'] if x[2] else s.c['DISH'])
    def guess(s,box,q):      # 人心里粗粗估一晚
        T,K,B,_,_=SHOP[s.sh];K+=s.c['QUEUE'] if q else 0;n=int(min(len(box),T*K*.85));v=sorted((s.val(x) for x in box),reverse=True)
        return sum(v[:n])*1.15, box[n:] if n<len(box) else []
    def serve(s,ev):
        T,K,B,_,sec=SHOP[s.sh];q=(s.closed and s.c['QUEUE']>0 or s.fresh);K+=1 if q else 0;s.fresh=False
        st_={}
        for x in s.box: st_.setdefault(x[1]+('夜' if x[2] else ''),[]).append(s.val(x))
        for v in st_.values(): v.sort()
        taste=s.R.sample(METH,2);have=METH[:s.pot];mode=s.menu or ('配' if s.R.random()<SMART[s.sk] else '照旧')
        ks=sorted(st_,key=lambda k:-sum(st_[k][-T:]))
        if mode=='只卖一种': ks=sorted(st_,key=lambda k:-st.mean(st_[k]))[:1]
        elif mode=='只挑贵的': ks=sorted(st_,key=lambda k:-st.mean(st_[k]))[:B]
        ks=ks[:B];can=[t for t in taste if t in have]
        bd={k:(can[i%len(can)] if mode=='配' and can and i<max(2,B*.6) else s.R.choice(have)) for i,k in enumerate(ks)}
        full=len(bd)/B;tab=round(T*(.6+.4*full)) if s.c['VAR'] else T   # 黑板越满，来的桌越多
        inc=0.;n=hit=side=0;byt=[]
        for _ in range(tab):
            t=s.R.choices(taste+[s.R.choice(METH)],[4,3,3])[0];got=set();bill=0
            for i in range(K):
                av=[k for k in bd if st_[k] and (k not in got or not s.c['VAR'])]
                if not av or (s.c['VAR'] and s.R.random()<i/max(1,len(bd))*.6):break   # 花样少，第二三道就不想点了
                lk=[k for k in av if bd[k]==t];k=s.R.choice(lk or av);got.add(k);p=st_[k].pop();n+=1;h=bd[k]==t;hit+=h;bill+=p*(s.c['HIT'] if h else 1)*ev
            if not bill: bill=s.c['SIDE'];side+=1
            inc+=bill;byt.append(bill)
        old=s.box;s.box=[]
        cnt={k:len(v) for k,v in st_.items()}
        for x in reversed(old):
            k=x[1]+('夜' if x[2] else '')
            if cnt[k]>0: cnt[k]-=1;s.box.append(x)
        if s.sh==1: r=inc*s.c['RENT'];s.cred+=r;inc-=r
        s.add(inc);s.src['上菜']+=inc-side*8;s.src['椰子']+=side*8;s.n['上菜']+=n
        s.nights.append((s.sh,inc,n,tab,q,len(bd),hit,s.day));return sec
    def buy(s,d):
        k=0
        while s.todo:
            held=[]
            while s.todo and ((s.todo[0][0]=='虾网' and s.isl<3) or (s.todo[0][0][:2]=='笼子' and s.isl<6) or (s.todo[0][0][0]=='塘' and s.isl<4) or (s.todo[0][0]=='罗莎' and s.isl<3) or (s.todo[0][0]=='鲁克' and s.isl<5) or (s.todo[0][0]=='远海船' and not s.won)): held.append(s.todo.pop(0))
            if not s.todo: s.todo=held;break
            s.todo=[s.todo[0]]+held+s.todo[1:]
            n,p=s.todo[0];c=max(0,p-s.cred) if n=='买下店' else p
            if s.m<c or k>=2:
                s.todo=held+[s.todo[0]]+s.todo[1+len(held):];break          # 一次靠岸最多买两样，留着点盼头
            k+=1
            s.m-=c;s.todo.pop(0);s.note(d,n)
            if n=='买下店':s.pot=max(s.pot,3)
            if n=='小摊':s.box+=[(6.,'沙丁',False)]*8     # 橘猫送一桶沙丁当开张贺礼
            if n in UP:s.sh+=1;s.fresh=True;s.force|=n in('小摊','买下店')
            elif n in POT:s.pot+=1
            elif n in('粗线','钢丝线'):s.line+=1
            elif n[-1]=='船':s.boat+=1
            elif n[0]=='塘':s.tank+=1
            elif n[0]=='笼':s.cage+=2
            elif n=='虾网':s.net=True
    def go(s,days=30):
        for d in range(1,days+1):
            s.day=d;e0=s.earn;cut=150 if d==1 else 0
            if d==1:s.t+=120
            g=[(x[0]*s.c['CATX'],)+x[1:] for x in s.trip(DAY-cut,False,d)];s.t+=DAY-cut+DOCK
            if s.tank:
                ok=sorted(((RAW[k]*f/CUT[k],k) for (k,f),c in s.cnt.items() if c>=5 and k not in('大鲯鳅','巨鲨')),reverse=True)
                g+=[(v,k,False) for v,k in ok[:s.tank] for _ in range(s.c['POND'])]
            s.hist.append(g);s.store(g);s.buy(d)
            ev=s.R.choice([1,1,s.c['SHEV']]);sea=s.R.choice([1,1,s.c['SEAX']]) if s.c['SEAEV'] else 1
            if not s.sh:c='夜钓'
            elif s.pol=='每晚开店':c='开店'
            elif s.pol=='每晚夜钓':c='夜钓'
            elif s.pol=='三晚开一回':c='开店' if d%3==0 else '夜钓'
            elif s.force:c='开店'
            elif s.pol=='轮着来':c='夜钓' if s.pick and s.pick[-1]=='开店' else '开店'
            elif s.pol=='丢硬币':c=s.R.choice(['开店','夜钓'])
            else:
                a,rest=s.guess(s.box,s.closed or s.fresh);a*=ev;cap=int(SHOP[s.sh][3]*s.c['CAP']);dayg=s.hist[-1]
                gn=s.hn[-1] if s.hn else [(x[0],x[1],True) for x in dayg[:len(dayg)//2]]
                A=a+s.guess((rest+dayg)[:cap],False)[0]
                nb=s.box+gn*(2 if sea>1 else 1);nb.sort(key=lambda x:-s.val(x));al=sorted(nb[:cap]+dayg,key=lambda x:-s.val(x))
                Bv,_=s.guess(al[:cap],True);Bv+=sum(x[0] for x in al[cap:])+sum(x[0] for x in nb[cap:])
                rA=s.guess((rest+dayg)[:cap],False)[1];rB=s.guess(al[:cap],True)[1];A+=sum(x[0] for x in rA);Bv+=sum(x[0] for x in rB)
                c='开店' if A*s.R.uniform(.8,1.2)>Bv*s.R.uniform(.8,1.2) else '夜钓';s.why.append((d,s.sh,len(s.box)/cap,Bv/A,c,sea,ev,s.closed or s.fresh))
            if s.sh:s.pick.append(c)
            if c=='开店':s.force=False
            if c=='开店':
                if s.isl==6 and s.sh>=5 and not s.party: s.party=1;s.note(d,'请街坊')
                s.t+=s.serve(ev)+10+7;s.closed=False
            else:
                g=[(x[0]*s.c['CATX'],)+x[1:] for x in s.trip(NIGHT,True,d,sea)];s.hn.append(g if sea==1 else (s.hn[-1] if s.hn else g));s.store(g);s.t+=NIGHT+20;s.closed=True
            s.buy(d);s.inc.append(s.earn-e0)
        return s
med=st.median
def run(sk,N=300,days=30,**k): return [G(sk,i,**k).go(days) for i in range(N)]
def gap(g,upto=30):
    ds=[0]+sorted(g.new)+[upto+1];f=[d for a,d,t in g.log if a=='远海船']
    if f:ds=[d for d in ds if d<=f[0]]
    elif not g.todo: pass
    return max(b-a-1 for a,b in zip(ds,ds[1:]))
def main(sk):
    r=run(sk);print('\n==',sk,'总时长%.0f分 进账%.0f'%(med([g.t/60 for g in r]),med([g.earn for g in r])))
    rows=[]
    for n in [p[0] for p in PRICE]+['岛 '+i[0] for i in ISLE[1:]]+['鲜 '+k for k in list(SEA)+['鱿鱼']]+['赢巨鲨','请街坊']:
        x=[(d,t) for g in r for a,d,t in g.log if a==n]
        ds=sorted([q[0] for q in x]+[99]*(300-len(x)));ts=sorted([q[1] for q in x]+[999]*(300-len(x)));rows.append((ts[150],ds[150],ds[270],ts[270],n,len(x)/3))
    for t,d,d9,t9,n,p in sorted(rows):print('%-8s 第%g天 %4.0f分｜九成人不晚于第%g天 %4.0f分｜%.0f%%'%(n,d,t,d9,t9,p))
    print('最长空几天 中位%g 倒霉一成%g'%(med([gap(g) for g in r]),sorted(gap(g) for g in r)[270]))
    for sh in range(1,8):
        x=[n for g in r for n in g.nights if n[0]==sh]
        if len(x)>30:
            y=[n for n in x if n[4]];z=[n for n in x if not n[4]]
            print('店级%d 晚数/局%.1f 一晚进账 平常%.0f 头晚歇过或刚扩店%.0f｜份%.0f/%.0f 桌%.0f 黑板%.1f 对胃口%.0f%% ｜每%.1f秒进一笔(按桌) 每%.1f秒一盘'%(sh,len(x)/300,med([n[1] for n in z] or [0]),med([n[1] for n in y] or [0]),st.mean([n[2] for n in z] or [0]),st.mean([n[2] for n in y] or [0]),st.mean(n[3] for n in x),st.mean(n[5] for n in x),100*sum(n[6] for n in x)/max(1,sum(n[2] for n in x)),SHOP[sh][4]/st.mean(n[3] for n in x),SHOP[sh][4]/st.mean(n[2] for n in x)))
    T=sum(st.mean(g.src[k] for g in r) for k in r[0].src);print({k:'%.0f%%'%(100*st.mean(g.src[k] for g in r)/T) for k in r[0].src},{k:round(st.mean(g.n[k] for g in r)/30,1) for k in r[0].n},'白天份数 第3/8/15/25天',[round(st.mean(len(g.hist[d-1]) for g in r)) for d in(3,8,15,25)],'一夜份数',round(st.mean(len(x) for g in r for x in g.hn[3:]),1))
    print('每天进账 1/3/5/8/12/16/20/25/30',[round(st.mean(g.inc[d-1] for g in r)) for d in(1,3,5,8,12,16,20,25,30)])
    f=lambda a,m:100*st.mean(any(x[0]==a and x[2]<=m for x in g.log) for g in r)
    print('粗线10分内%.0f%% 小摊22分%.0f%% 30分%.0f%% 巴尼60分%.0f%% 75分%.0f%% 鲁克120分%.0f%% 150分%.0f%%'%(f('粗线',10),f('小摊',22),f('小摊',30),f('巴尼',60),f('巴尼',75),f('鲁克',120),f('鲁克',150)))
def night(sk):
    r=run(sk);b=med([g.earn for g in r]);bt=med([g.earn/g.t for g in r])
    w=[x for g in r for x in g.why];print('\n==',sk,'看着办：开店占%.0f%%'%(100*st.mean(p=='开店' for g in r for p in g.pick)),'分店级夜钓占',{h:'%.0f%%'%(100*st.mean(x[4]=='夜钓' for x in w if x[1]==h)) for h in range(1,8) if sum(x[1]==h for x in w)>30})
    print(' 冰柜：',{'%d~%d成'%(lo*10,hi*10):'选夜钓%.0f%%(占%.0f%%)'%(100*st.mean(x[4]=='夜钓' for x in w if lo<=x[2]<hi+.001),100*sum(lo<=x[2]<hi+.001 for x in w)/len(w)) for lo,hi in((0,.3),(.3,.6),(.6,.9),(.9,1)) if any(lo<=x[2]<hi+.001 for x in w)},'来鱼群时夜钓%.0f%%'%(100*st.mean(x[4]=='夜钓' for x in w if x[5]>1)),'店里有喜事时夜钓%.0f%%'%(100*st.mean(x[4]=='夜钓' for x in w if x[6]>1)))
    for nm,f in(('头晚刚开过、没新鲜事',lambda x:not x[7] and x[5]==1 and x[6]==1),('头晚刚开过、海里来鱼群',lambda x:not x[7] and x[5]>1 and x[6]==1),('头晚刚开过、店里有喜事',lambda x:not x[7] and x[5]==1 and x[6]>1),('头晚歇过、没新鲜事',lambda x:x[7] and x[5]==1 and x[6]==1),('头晚歇过、海里来鱼群',lambda x:x[7] and x[5]>1 and x[6]==1),('头晚歇过、店里有喜事',lambda x:x[7] and x[5]==1 and x[6]>1)):
        z=[x for x in w if f(x)];print('   %s：两晚连着算，夜钓是开店的%.2f倍，选夜钓%.0f%%'%(nm,med([x[3] for x in z]),100*st.mean(x[4]=='夜钓' for x in z)))
    def sk_(p):
        m=c=1
        for a,q in zip(p,p[1:]):c=c+1 if a==q else 1;m=max(m,c)
        return m
    print(' 同一边最多连选',med([sk_(g.pick) for g in r]))
    for p in['每晚开店','三晚开一回','每晚夜钓','轮着来','丢硬币']:
        q=run(sk,pol=p);f=[next((d for a,d,t in g.log if a=='鲁克'),31) for g in q];print('  %s 进账%.0f%% 每分钟%.0f%% 时长%.0f 鲁克第%g天'%(p,100*med([g.earn for g in q])/b,100*med([g.earn/g.t for g in q])/bt,med([g.t/60 for g in q]),med(f)))
def lng(sk):
    g=run(sk,days=50)
    for n in('水上浮台','大焖锅','远海船'):
        x=sorted([next((d for a,d,t in q.log if a==n),99) for q in g]);t=sorted([next((t for a,d,t in q.log if a==n),999) for q in g]);print(sk,n,'第%g天 %.0f分，九成人不晚于第%g天'%(x[150],t[150],x[270]))
    print(sk,'跑到买到远海船为止，最长空几天 中位%g 倒霉一成%g'%(med([gap(q,50) for q in g]),sorted(gap(q,50) for q in g)[270]))
def test(sk):
    b=None;S={'小摊','虾网','买下店','巴尼','罗莎','鲁克','二层露台','水上浮台','塘一','塘二','笼子两只','笼子再两只'}|POT
    for nm,k in[('原样',{}),('歇一晚不加客',dict(QUEUE=0)),('夜里的货不多卖',dict(NDISH=2.)),('两边都没新鲜事',dict(SHEV=1.,SEAX=1.)),('三样都没有',dict(QUEUE=0,NDISH=2.,SHEV=1.,SEAX=1.)),('冰柜小一半',dict(CAP=.5)),('冰柜大一倍',dict(CAP=2.)),
        ('找鱼慢四成',dict(GAPX=1.4)),('找鱼快三成',dict(GAPX=.7)),('做菜只值1.6倍',dict(DISH=1.6,NDISH=2.4)),('做菜值2.5倍',dict(DISH=2.5,NDISH=3.75)),('不买鱼塘',dict(skip={'塘一','塘二'})),('不买新炉子',dict(skip=POT)),('只直接卖不开店',dict(skip=S))]:
        g=run(sk,200,**k);e=med([x.earn for x in g]);b=b or e;f=lambda n:med([next((d for a,d,t in x.log if a==n),31) for x in g]);tm=lambda n:med([next((t for a,d,t in x.log if a==n),999) for x in g])
        print('%-9s 进账%4.0f%% 巴尼%g天%.0f分 鲁克%g天%.0f分 远海船%g天 开店%.0f%% '%(nm,100*e/b,f('巴尼'),tm('巴尼'),f('鲁克'),tm('鲁克'),f('远海船'),100*st.mean(p=='开店' for x in g for p in x.pick) if any(x.pick for x in g) else 0),end='')
        if nm in('原样','歇一晚不加客','夜里的货不多卖','两边都没新鲜事','三样都没有','冰柜小一半','冰柜大一倍','找鱼慢四成'):
            q=[100*med([x.earn for x in run(sk,200,**{**k,'pol':p})])/e for p in('每晚开店','三晚开一回','轮着来')];print('｜每晚开店%.0f%% 三晚开一回%.0f%% 轮着%.0f%%'%tuple(q),end='')
        print()
def menu(sk):
    b=None;print('==',sk,'菜单')
    for m in('配','照旧','只挑贵的','只卖一种'):
        g=run(sk,menu=m);e=med([x.earn for x in g]);b=b or e;o=[]
        for sh in(3,5,7):
            z=[n for x in g for n in x.nights if n[0]==sh and not n[4]];o.append('店级%d 平常一晚%.0f(%.0f份,%.0f桌)'%(sh,med([n[1] for n in z]),st.mean(n[2] for n in z),st.mean(n[3] for n in z)) if len(z)>20 else '-')
        print(' ',m,'三十天%.0f%%'%(100*e/b),'；'.join(o))
if __name__=='__main__':
    sks=[sys.argv[1]] if len(sys.argv)>1 and sys.argv[1] in SK else list(SK);md=sys.argv[-1]
    for sk in sks:
        if md in SK or md[-2:]=='py' or md=='主':main(sk)
        if md in SK or md[-2:]=='py' or md=='晚':night(sk)
        if md=='长':lng(sk)
        if md=='试':test(sk)
        if md=='菜':menu(sk)
