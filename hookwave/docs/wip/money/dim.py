# 开张前：五个维度 + 五个菜系。python3 dim.py [主|拆|几样|手艺|连|例|拧|试] [时期]
# 规矩：1 对上胃口的才来。2 「只要」不对就不来；「越…越好」高一档多来些人、多付些钱，不在乎的人只按普通货付。
#       3 贝币举得比他口袋高就不进门。4 一筐有几份就最多卖几桌，坐满为止，最合胃口的先坐。5 卖不掉的留在冰柜。
import numpy as np, itertools as it, sys, os, collections as C
from multiprocessing import Pool
TY=['鱼','虾蟹','贝','章鱼鱿鱼'];RA=['常见','少见','稀有','星辰'];SZ=['小','中','大','特大'];CU=['意大利','西班牙','法式','东南亚','中式'];PL=['便宜','中等','贵']
#   名 类型 体型 一份底价 第几座岛有 一份份数倍率
SP=[('沙丁',0,0,14,1,1.5),('鲯鳅',0,1,18,1,1),('螃蟹',1,1,20,1,1),('扇贝',2,0,18,2,1.1),('虾',1,0,19,3,1.3),('石斑',0,2,20,3,.8),
    ('生蚝',2,1,23,4,.9),('鱿鱼',3,0,20,2,1),('章鱼',3,2,21,5,.8),('龙虾',1,2,26,6,.6),('大蛤蜊',2,2,19,6,.9),('金枪鱼',0,3,22,7,.9)]
#   岛 谁 只要类型 馋菜系 越稀有 越大  钱包薄中厚各占几成  人数倍率
G0=[('家岛','老街坊',0,0,0,0,(.45,.40,.15),1.),
    ('糖沙嘴','冲浪学生',None,1,0,0,(.65,.30,.05),1.1),
    ('浮木村','赶集的一家子',1,1,0,0,(.25,.45,.30),1.),
    ('双峰岛','拍照的情侣',None,1,1,0,(.10,.40,.50),.9),
    ('大肋骨岛','比大小的钓手',None,1,0,1,(.35,.45,.20),.9),
    ('面包屑岛','船厂工人',3,0,0,1,(.45,.40,.15),1.),
    ('瞭望岛','游艇客',2,0,1,0,(0,.20,.80),.9)]
P0=dict(MUL=(.7,1.,1.5),SHARE=(.2,.5,1.,1.),PAY=(1.,1.5,2.,3.),MAIN=1.8,SIDEP=.5,DRINK=8.,WALK=.4,NS=2,MIX=.15,KNOW=.85,SKN=(1.,1.,1.3),SKP=(1.,1.15,1.3),PLAIN=.6,
        GR=G0,VARY=True,DROP=(),TIDE=.2,HALF=0.)
#   位 主推几道 几座岛 会几道 几个菜系 几样普通货 普通货份数 好货几筐 来几伙 每伙人数占桌数几成
ERA={'小摊':dict(T=6,H=1,I=3,R=(2,3),NC=2,k=(3,4),Q=(12,24),n=(0,1),m=(2,3),F=(.35,.9),cap=24,bx=(4,2)),
     '小店':dict(T=8,H=2,I=5,R=(7,8),NC=3,k=(5,6),Q=(20,36),n=(1,2),m=(3,4),F=(.25,.7),cap=42,bx=(6,3)),
     '大店':dict(T=16,H=3,I=7,R=(15,17),NC=5,k=(6,8),Q=(40,70),n=(2,3),m=(4,6),F=(.2,.55),cap=80,bx=(8,4))}
r5=lambda x:np.floor(np.asarray(x)+.5)
def catch(R,e):
    """今天抓回来的：(哪种, 稀有档, 体型)->份数。同种同档同大小放一筐"""
    av=[i for i,s in enumerate(SP) if s[4]<=e['I']];ks=R.choice(av,min(len(av),R.integers(e['k'][0],e['k'][1]+1)),replace=False)
    Q=R.integers(e['Q'][0],e['Q'][1]+1);w=np.array([SP[i][5] for i in ks])*R.lognormal(0,.5,len(ks));box=C.Counter()
    for i,q in zip(ks,np.maximum(1,r5(Q*w/w.sum()))):box[(int(i),0,SP[i][2])]+=int(q)
    for _ in range(R.integers(e['n'][0],e['n'][1]+1)):
        i=int(R.choice(av));r=int(R.choice(4,p=(0,.5,.38,.12)));s=min(3,SP[i][2]+int(R.random()<.45))
        box[(i,r,s)]+=int(R.integers(2,5)*(1.5 if e['T']>10 else 1)+(s>=2))
    return box
def book(R,e):
    """会哪几道、每个菜系几级。开局那个菜系最熟"""
    cs=R.permutation(5)[:e['NC']];cells=[(int(c),t) for c in cs for t in range(4)];n=R.integers(e['R'][0],e['R'][1]+1);kn={(int(cs[0]),0)}
    if e['T']==6:cells=[x for x in cells if x[1]<2]
    for j in R.permutation(len(cells)):
        if len(kn)<n:kn.add(cells[j])
    lv=np.zeros(5,int)
    if e['T']==8:lv[cs[0]]=1
    if e['T']==16:lv[cs[0]]=2;lv[cs[1]]=1;lv[cs[2]]=1
    return kn,lv
def crowd(R,e,p,kn):
    GR=p['GR'];u=R.random();td=(u<p['TIDE'])*1-(u>1-p['TIDE'])*1;gs=np.sort(R.choice(e['I'],min(e['I'],R.integers(e['m'][0],e['m'][1]+1)),replace=False));kc=sorted({c for c,_ in kn});uk=[c for c in range(5) if c not in kc];o=[]
    for g in gs:
        x=GR[g];n=max(1,int(r5(e['T']*R.uniform(*e['F'])*x[7])));pu=R.choice(3,p=x[6]);w=[int(pu) if R.random()>p['MIX'] else int(R.choice(3,p=x[6])) for _ in range(n)];w=[min(2,max(0,y+td)) for y in w]
        c=int(R.choice(uk)) if uk and R.random()>p['KNOW'] else int(R.choice(kc))
        if not p['VARY']:c=int(g)%5
        d=p['DROP'];cr=c if x[3] else None
        if len(x)>8 and x[8] is not None:cr=c if x[8] else None
        o.append(dict(g=int(g),ty=None if '类型' in d else x[2],cu=None if '菜系' in d else cr,ra=0 if '稀有' in d else x[4],sz=0 if '体型' in d else x[5],m=np.array([n]*3 if '价格' in d else [sum(y>=h for y in w) for h in range(3)])))
    return o
def dishes(box,kn,lv):
    D=[];B=list(box)
    for b,(i,r,s) in enumerate(B):
        t=SP[i][1];D.append((b,-1,0))                     # 没菜谱随便烤
        for c in range(5):
            if (c,t) in kn:D.append((b,c,int(lv[c])))
    return B,np.array(D)
def table(B,D,cr,p):
    """每道菜、每伙人：来几成，一份付多少"""
    b=np.array(B);ty=np.array([SP[i][1] for i in b[:,0]])[D[:,0]];ra=b[D[:,0],1];sz=b[D[:,0],2];base=np.array([SP[i][3] for i in b[:,0]],float)[D[:,0]]
    sh=np.ones((len(D),len(cr)));pay=np.ones_like(sh);SH=np.array(p['SHARE']);PA=np.array(p['PAY'])
    for j,g in enumerate(cr):
        if g['ty'] is not None:sh[:,j]*=np.where(ty==g['ty'],1,p['HALF'])
        if g['cu'] is not None:sh[:,j]*=np.where(D[:,1]==g['cu'],1,p['HALF'])
        if g['ra']:sh[:,j]*=SH[ra];pay[:,j]*=PA[ra]
        if g['sz']:sh[:,j]*=SH[sz];pay[:,j]*=PA[sz]
    pl=D[:,1]<0;sh=sh*np.where(pl,.7,np.array(p['SKN'])[D[:,2]])[:,None];pay=pay*(base*p['MAIN']*np.where(pl,p['PLAIN'],np.array(p['SKP'])[D[:,2]]))[:,None]
    return np.minimum(sh,1.2),pay
def setup(e,box,kn,lv,cr,p):
    B,D=dishes(box,kn,lv);sh,pay=table(B,D,cr,p);q=np.array([box[x] for x in B]);return dict(B=B,D=D,sh=sh,pay=pay,q=q,cr=cr,M=np.array([g['m'] for g in cr]),com=np.array([x[1]==0 for x in B]),bp=np.array([SP[x[0]][3] for x in B],float))
def options(e,S,p):
    n=len(S['D']);b=S['D'][:,0];L=[]
    for s in range(1,e['H']+1):
        a=np.array(list(it.combinations(range(n),s)))
        ok=np.ones(len(a),bool)
        for i,j in it.combinations(range(s),2):ok&=b[a[:,i]]!=b[a[:,j]]
        a=a[ok];L.append(np.hstack([a,-np.ones((len(a),3-s),int)]))
    a=np.vstack(L);hs=[1] if '价格' in p['DROP'] else [0,1,2];return np.vstack([np.hstack([a,np.full((len(a),1),h)]) for h in hs])
def play(e,S,A,p,full=False):
    A=np.atleast_2d(A);n=len(A);T=e['T'];G=len(S['cr']);ix=np.arange(n);h=A[:,3];D=S['D'];M=S['M'][:,h].T   # n×G
    on=A[:,:3]>=0;d=np.maximum(A[:,:3],0);sh=np.where(on[:,:,None],S['sh'][d],0);pay=np.where(on[:,:,None],S['pay'][d],0)
    dem=np.minimum(r5(M[:,None,:]*sh),M[:,None,:]+1*(sh>1)*(M[:,None,:]>0));cap=dem.max(1)          # 手艺高最多多带来一桌朋友
    pq=np.where(on,S['q'][D[d,0]],0).astype(float);left=np.full(n,float(T));inc=np.zeros(n);sold=np.zeros((n,3,G)) if full else None
    key=(-(sh*1000+pay)).reshape(n,-1);o=np.argsort(key,1,kind='stable');s=np.zeros((n,3));tot=np.zeros(n)
    for k in range(3*G):
        j=o[:,k]//G;g=o[:,k]%G;x=np.minimum(np.minimum(dem[ix,j,g],cap[ix,g]),np.minimum(pq[ix,j],left));cap[ix,g]-=x;pq[ix,j]-=x;left-=x;inc+=x*pay[ix,j,g];s[ix,j]+=x;tot+=x
        if full:sold[ix,j,g]+=x
    un=np.maximum(0,M-dem.max(1)).sum(1);walk=np.minimum(left,r5(un*p['WALK']))
    rem=np.repeat(S['q'][None].astype(float),n,0)
    for j in range(3):np.subtract.at(rem,(ix,D[d[:,j],0]),np.where(on[:,j],s[:,j],0))
    want=tot*p['NS']+walk*(1+p['NS'])
    for b in np.argsort(S['bp'],kind='stable'):                                            # 配菜只端常见的普通货，从便宜的端起；好货和挂了主推的那几筐不动
        if S['com'][b]:x=np.where(((D[d,0]==b)&on).any(1),0,np.minimum(rem[:,b],want));want=want-x;rem[:,b]-=x;inc+=x*S['bp'][b]*p['SIDEP']
    inc=(inc+(tot+walk)*p['DRINK'])*np.array(p['MUL'])[h]
    return (inc,sold,rem,walk,left-walk) if full else inc
def brain(e,S,p,R,see=None,er=.15,ok=None,hs=(0,1,2)):
    """照真人想法：贝币先停一档，看谁掏得起；挂一样，看谁动心；没坐满再挂一样。看人估钱都会走眼一成半。see=他以为的样子"""
    V=see or S;D=S['D'];c=np.arange(len(D)) if ok is None else np.nonzero(ok)[0];best=None
    if '价格' in p['DROP']:hs=(1,)
    for h in hs:
        cur=[];v0=0
        for _ in range(e['H']):
            k=[x for x in c if D[x,0] not in [D[y,0] for y in cur]]
            if not k:break
            v=play(e,V,[cur+[x]+[-1]*(2-len(cur))+[h] for x in k],p);w=v*R.uniform(1-er,1+er,len(v));i=w.argmax()
            if cur and v[i]<=v0:break
            cur.append(k[i]);v0=v[i]
        v=v0*R.uniform(1-er,1+er)
        if best is None or v>best[0]:best=(v,cur+[-1]*(3-len(cur))+[h])
    return best[1]
HOW={'挂最多的':lambda S:-(S['q']*100+S['bp']),'挂最贵的':lambda S:-(S['bp']*100+S['q']),'挂最稀有的':lambda S:-(np.array([b[1] for b in S['B']])*1000+S['q']),'挂最大的':lambda S:-(np.array([b[2] for b in S['B']])*1000+S['q']),
     '整筐最值钱':lambda S:-S['q']*S['bp'],**{'专挂'+TY[t]:(lambda S,t=t:-(1000*np.array([SP[b[0]][1]==t for b in S['B']])+S['q'])) for t in range(4)}}
def fixed(e,S,how,cu,h,lv):
    """cu: 0~4 认准一个菜系；5 哪个手艺高用哪个"""
    o=[];D=S['D']
    for b in np.argsort(HOW[how](S),kind='stable')[:e['H']]:
        k=np.nonzero(D[:,0]==b)[0];o.append(int(max(k,key=lambda x:((D[x,1]==cu)*10 if cu<5 else 0)+(D[x,2]+1 if D[x,1]>=0 else 0))))
    return o+[-1]*(3-len(o))+[h]
def casual(e,S,lv):return fixed(e,S,'挂最多的',5,1,lv)
def otter(e,S,p,n=None,h=None):
    """海獭代挂：从人最多的那伙数起，一伙配一样他最对胃口、够卖的；贝币照人最多那伙的口袋放。没有一点估算，只会照图对菜"""
    M=S['M'];D=S['D'];cur=[];hs=None
    for g in np.argsort(-M[:,0],kind='stable')[:n]:
        if len(cur)>=e['H']:break
        k=[x for x in range(len(D)) if S['sh'][x,g]>.3 and D[x,0] not in [D[y,0] for y in cur]]
        if not k:continue
        cur.append(max(k,key=lambda x:np.minimum(r5(M[g,0]*S['sh'][x,g]),S['q'][D[x,0]])*S['pay'][x,g]))
        if hs is None:hs=max(t for t in range(3) if M[g,t]>=.5*M[g,0])
    if not cur:cur=[int(np.argmax(S['q'][D[:,0]]))];hs=1
    return cur+[-1]*(3-len(cur))+[hs if '价格' not in p['DROP'] else 1]
def lazy(e,S,p,lv):
    """海獭随手代开门：只认人最多的那一伙，给他配一样；别的位子挂堆得最高的；贝币照这伙人的口袋放"""
    o=otter(e,S,p,n=1);a=[x for x in o[:3] if x>=0];D=S['D']
    for y in fixed(e,S,'挂最多的',5,1,lv)[:3]:
        if y>=0 and len(a)<e['H'] and D[y,0] not in [D[z,0] for z in a]:a.append(y)
    return a+[-1]*(3-len(a))+[o[3]]
def mk(R,e,p,box=None,bk=None):
    kn,lv=bk or book(R,e);box=box or catch(R,e);cr=crowd(R,e,p,kn);return setup(e,box,kn,lv,cr,p),kn,lv,box,cr
def blind(S,box,kn,lv,cr,p,e,w):
    k={'类型':'ty','菜系':'cu'}.get(w);c=[dict(g) for g in cr]
    for g in c:
        if w in('类型','菜系'):g[k]=None
        if w=='稀有':g['ra']=0
        if w=='体型':g['sz']=0
        if w=='价格':g['m']=np.maximum(0,r5(g['m'][0]*np.array((1,.6,.3)))).astype(int)
    return setup(e,box,kn,lv,c,p)
def study(a):
    name,N,seed,p,fx=a;e=ERA[name];R=np.random.default_rng([seed,e['T']]);S_=C.defaultdict(list);O=C.defaultdict(list)
    pl=[(how,c,h) for how in HOW for c in range(6) for h in range(3)] if fx else []
    for _ in range(N):
        S,kn,lv,box,cr=mk(R,e,p);A=options(e,S,p);v=play(e,S,A,p);i=v.argmax();B=v[i];a_=A[i]
        S_['最好'].append(B);S_['乱摆'].append(v.mean());bp=brain(e,S,p,R);x=play(e,S,bp,p,True);S_['动脑'].append(x[0][0]);O['剩'].append(x[2][0].sum()/S['q'].sum());O['空位'].append(x[4][0]/e['T'])
        y=play(e,S,casual(e,S,lv) if '价格' not in p['DROP'] else casual(e,S,lv)[:3]+[1],p,True);S_['随手挂'].append(y[0][0]);O['随手剩'].append(y[2][0].sum()/S['q'].sum())
        S_['海獭代挂'].append(play(e,S,otter(e,S,p),p)[0])
        S_['海獭随手'].append(play(e,S,lazy(e,S,p,lv),p)[0])
        O['蒙中'].append((v>=.85*B).mean());O['倍'].append(B/max(1,np.median(v)));O['档'].append(a_[3]);d=S['D'];z=x[1][0];O['招到几伙'].append((z.sum(0)>0).sum());O['门外几伙'].append(len(cr));O['图'].append(sum((g['ty'] is not None)+(g['cu'] is not None)+g['ra']+g['sz'] for g in cr))
        O['道'].append((a_[:3]>=0).sum());top=int(np.argmax(lv+.1*np.array([sum(c==k for c,_ in kn) for k in range(5)])));O['用到最熟菜系'].append(any(a_[j]>=0 and d[a_[j],1]==top for j in range(3)));O['全用最熟'].append(all(a_[j]<0 or d[a_[j],1]==top for j in range(3)))
        O['一盘勾两伙'].append(any((z[j]>0).sum()>1 for j in range(3)))
        ok=(d[:,1]==top);
        S_['只用最熟菜系_别的动脑'].append(play(e,S,brain(e,S,p,R,ok=ok|(d[:,1]<0) if ok.sum()<1 else ok),p)[0])
        if '价格' not in p['DROP']:
            for h in range(3):S_['价钱不动%s_别的动脑'%PL[h]].append(play(e,S,brain(e,S,p,R,hs=(h,)),p)[0])
        big=max(range(len(cr)),key=lambda j:cr[j]['m'][0]);c1=[cr[big]];V=setup(e,box,kn,lv,c1,p);S_['只看人最多那伙'].append(play(e,S,brain(e,S,p,R,see=V),p)[0])
        for w in('类型','稀有','体型','菜系','价格'):
            if w not in p['DROP']:S_['没看'+w].append(play(e,S,brain(e,S,p,R,see=blind(S,box,kn,lv,cr,p,e,w)),p)[0])
        if pl:
            F=[fixed(e,S,*k,lv) for k in pl]
            for k,u in zip(pl,play(e,S,F,p)):S_[k].append(u)
    return {k:np.array(x) for k,x in S_.items()},{k:np.array(x,float) for k,x in O.items()}
def merge(L):
    return [{k:np.concatenate([x[i][k] for x in L if k in x[i]]) for k in L[0][i]} for i in(0,1)]
def run(Q,name,p=P0,N=160,fx=True,seed=0):
    n=4;return merge(Q.map(study,[(name,N//n,seed*100+s,p,fx) for s in range(n)]))
def summ(S,O):
    B=S['动脑'].mean();pc=lambda k:100*S[k].mean()/B;f=sorted(((100*x.mean()/B,k) for k,x in S.items() if isinstance(k,tuple)),key=lambda z:-z[0]);return B,pc,f
def report(name,S,O,full=True):
    B,pc,f=summ(S,O);nm=lambda k:k[0]+'+'+('手艺高的' if k[1]==5 else CU[k[1]])+'+'+PL[k[2]]
    print('== %s %d晚 动脑%.0f｜最好%.0f%% 随手挂%.0f%%（动脑多%.0f%%）乱摆%.0f%%'%(name,len(S['动脑']),B,pc('最好'),pc('随手挂'),100*(100/pc('随手挂')-1),pc('乱摆')),'照图对菜%.0f%% 海獭随手%.0f%%'%(pc('海獭代挂'),pc('海獭随手')),'｜死守最强',[('%.0f%%'%a,nm(k)) for a,k in f[:3]])
    if full:
        print('   只用最熟菜系_别的动脑%.0f%%'%pc('只用最熟菜系_别的动脑'),' '.join('价钱只%s%.0f%%'%(x,pc('价钱不动%s_别的动脑'%x)) for x in PL if '价钱不动%s_别的动脑'%x in S),'只看人最多那伙%.0f%%'%pc('只看人最多那伙'),'｜没看',' '.join('%s%.0f%%'%(w,pc('没看'+w)) for w in('类型','稀有','体型','菜系','价格') if '没看'+w in S))
        m=lambda k:O[k].mean();d=O['剩'];print('   当晚剩%.0f%%（十晚里八晚在%.0f~%.0f）随手剩%.0f%% 空位%.0f%%｜蒙中%.1f%% 最好是一般%.1f倍｜价档%s｜主推几道%s｜门外%.1f伙 招到%.1f伙 图%.1f张 一盘勾两伙%.0f%%｜最优用到最熟菜系%.0f%% 全用%.0f%%'%(100*m('剩'),*(100*np.percentile(d,[10,90])),100*m('随手剩'),100*m('空位'),100*m('蒙中'),m('倍'),' '.join('%.0f'%(100*(O['档']==h).mean()) for h in range(3)),' '.join('%.0f'%(100*(O['道']==h).mean()) for h in(1,2,3)),m('门外几伙'),m('招到几伙'),m('图'),100*m('一盘勾两伙'),100*m('用到最熟菜系'),100*m('全用最熟')))
def line(tag,n,S,O):
    B,pc,f=summ(S,O);print('%-22s%s 动脑%.0f 随手%.0f 乱%.0f 照图%.0f 獭随手%.0f 守%.0f%s 熟%.0f 价锁%s 大伙%.0f 盲%s｜剩%.0f空%.0f蒙%.1f 档%s 招%.1f/%.1f'%(tag,n,B,pc('随手挂'),pc('乱摆'),pc('海獭代挂'),pc('海獭随手'),f[0][0] if f else 0,f[0][1][0][1:] if f else '',pc('只用最熟菜系_别的动脑'),'/'.join('%.0f'%pc('价钱不动%s_别的动脑'%x) for x in PL if '价钱不动%s_别的动脑'%x in S),pc('只看人最多那伙'),' '.join('%s%.0f'%(w,pc('没看'+w)) for w in('类型','稀有','体型','菜系','价格') if '没看'+w in S),100*O['剩'].mean(),100*O['空位'].mean(),100*O['蒙中'].mean(),'/'.join('%.0f'%(100*(O['档']==h).mean()) for h in range(3)),O['招到几伙'].mean(),O['门外几伙'].mean()),flush=True)
NM=[['番茄炖%s','%s意面','白酒煮%s','番茄焖%s'],['香煎%s配红椒','蒜油%s','铁盘烤%s','红椒粉土豆%s'],['黄油煎%s','%s浓汤','芝士焗%s','红酒焖%s'],['香茅烤%s','冬阴功%s','罗勒炒%s','青柠凉拌%s'],['清蒸%s','椒盐%s','蒜蓉粉丝蒸%s','铁板%s']]
def crate(b):return ('' if b[1]==0 else RA[b[1]]+'的')+('' if b[2]==SP[b[0]][2] else '加大的')+SP[b[0]][0]
def tell(e,S,a,p):
    v,z,rem,w,emp=play(e,S,a,p,True);D=S['D'];o=[]
    for j in range(3):
        if a[j]>=0:
            b,c,l=D[a[j]];o.append('%s%s[%s%s体型] %d份卖%d剩%d 给%s'%('随便烤' if c<0 else CU[c]+':'+NM[c][SP[S['B'][b][0]][1]]%'' ,crate(S['B'][b]),RA[S['B'][b][1]],SZ[S['B'][b][2]],S['q'][b],z[0,j].sum(),rem[0,b],' '.join('%s%d'%(p['GR'][S['cr'][g]['g']][1],z[0,j,g]) for g in range(len(S['cr'])) if z[0,j,g])))
    return '%s｜%s｜%.0f｜顺路%d空%d｜柜里剩%d/%d：%s'%(PL[a[3]],'；'.join(o),v[0],w[0],emp[0],rem[0].sum(),S['q'].sum(),' '.join('%s%d'%(crate(b),rem[0,i]) for i,b in enumerate(S['B']) if rem[0,i]))
def example(name,seeds,p=P0):
    e=ERA[name]
    for sd in seeds:
        R=np.random.default_rng(sd);S,kn,lv,box,cr=mk(R,e,p);A=options(e,S,p);v=play(e,S,A,p);o=v.argsort()[::-1];top=int(np.argmax(lv+.1*np.array([sum(c==k for c,_ in kn) for k in range(5)])))
        print('\n#%d %s 门外：'%(sd,name),'；'.join('%s 要%s 掏得起便宜中贵%s'%(p['GR'][g['g']][1],'+'.join([x for x in(TY[g['ty']] if g['ty'] is not None else '',CU[g['cu']] if g['cu'] is not None else '','越稀有' if g['ra'] else '','越大' if g['sz'] else '') if x]),g['m'].tolist()) for g in cr))
        print('  冰柜',' '.join('%s%d'%(crate(b),box[b]) for b in S['B']),'｜会',' '.join('%s%d级:%s'%(CU[c],lv[c]+1,''.join(TY[t]+' ' for cc,t in sorted(kn) if cc==c)) for c in sorted({c for c,_ in kn})))
        print('  最好',tell(e,S,A[o[0]],p))
        for h in range(3):
            i=np.where(A[:,3]==h)[0];print('  本档最好',tell(e,S,A[i[v[i].argmax()]],p));b=A[o[0]].copy();b[3]=h;print('  同菜换价',tell(e,S,b,p))
        print('  照图对菜',tell(e,S,otter(e,S,p),p));print('  海獭随手',tell(e,S,lazy(e,S,p,lv),p));print('  随手挂',tell(e,S,casual(e,S,lv),p))
        print('  只用最熟(%s)'%CU[top],tell(e,S,brain(e,S,p,np.random.default_rng(1),ok=S['D'][:,1]==top,er=.001),p))
        for how in('挂最贵的','挂最稀有的','挂最大的'):print('  ',how,tell(e,S,fixed(e,S,how,5,1,lv),p))
def worth(a):
    """同一晚，把那筐好货换成普通的再算一遍，看它到底值多少。分有没有在乎它的人在场"""
    name,N,seed,p=a;e=ERA[name];R=np.random.default_rng([99,seed,e['T']]);o=[]
    while len(o)<N:
        S,kn,lv,box,cr=mk(R,e,p);v=play(e,S,options(e,S,p),p).max()
        for w,ix,key in(('稀有',1,'ra'),('大个',2,'sz')):
            hit=[b for b in box if b[ix]>=2]
            if not hit:continue
            b=hit[0];b2=list(b);b2[ix]=0;x=box.copy();q=x.pop(b);x[tuple(b2)]+=q;S2=setup(e,x,kn,lv,cr,p);v2=play(e,S2,options(e,S2,p),p).max();o.append((w,any(g[key] and g['m'][0]>0 for g in cr),v,v2,q))
    return o
def chain(a):
    """连着开：没卖掉的留着，装不下的半价给橘猫"""
    name,seed,p,pol,days=a;e=ERA[name];R0=np.random.default_rng([7,seed]);kn,lv=book(R0,e);R2=np.random.default_rng(seed);box=C.Counter();tot=0;rs=[];nb=[];last=None
    for d in range(days):
        R=np.random.default_rng([8,seed,d]);new=catch(R,e);cr=crowd(R,e,p,kn)
        for b,q in new.items():box[b]+=q if b[1] else max(1,int(q*p.get('FEED',.8)))
        over=sum(box.values())-e['cap']
        for b in sorted(box,key=lambda b:(b[1],SP[b[0]][3])):
            if over<=0:break
            x=min(over,box[b]);box[b]-=x;over-=x;tot+=x*SP[b[0]][3]*.5
        box=C.Counter({b:q for b,q in box.items() if q>0})
        for fine in(0,1):                                                               # 普通货一排、好货一排，各有几格；满了橘猫收走最不值钱的那筐
            z=sorted([b for b in box if (b[1]>0)==fine],key=lambda b:SP[b[0]][3]*box[b]*P0['PAY'][b[1]])
            for b in z[:max(0,len(z)-e['bx'][fine])]:tot+=box.pop(b)*SP[b[0]][3]*.5*P0['PAY'][b[1]]
        S=setup(e,box,kn,lv,cr,p);D=S['D'];nb.append(len(box));top=int(np.argmax(lv+.1*np.array([sum(c==k for c,_ in kn) for k in range(5)])))
        if pol=='动脑':c=brain(e,S,p,R2)
        elif pol=='随手挂':c=casual(e,S,lv)
        elif pol=='照图对菜':c=otter(e,S,p)
        elif pol=='海獭随手':c=lazy(e,S,p,lv)
        elif pol=='只用最熟':ok=D[:,1]==top;c=brain(e,S,p,R2,ok=ok if ok.any() else None)
        elif pol=='照抄昨晚':
            c=None
            if last:
                k=[x for x in range(len(D)) if (S['B'][D[x,0]][0],D[x,1]) in last[0]];u=[];
                for x in k:
                    if D[x,0] not in [D[y,0] for y in u] and len(u)<e['H']:u.append(x)
                if u:c=u+[-1]*(3-len(u))+[last[1]]
            c=c or casual(e,S,lv)
            if last is None or d%7==0:c=brain(e,S,p,R2)
            last=({(S['B'][D[x,0]][0],D[x,1]) for x in c[:3] if x>=0},c[3])
        else:c=fixed(e,S,*pol,lv)
        v,_,rem,*_=play(e,S,c,p,True);tot+=v[0];rs.append(rem[0].sum()/S['q'].sum());box=C.Counter({b:int(rem[0,i]) for i,b in enumerate(S['B']) if rem[0,i]>0})
    return tot/days,np.mean(rs[5:]),np.mean(nb[5:]),max(nb)
def groups(k):
    g=list(G0)
    one=[(0,0,0,0),(None,1,0,0),(1,0,0,0),(None,0,1,0),(None,0,0,1),(3,0,0,0),(2,0,0,0)];three=[(0,1,0,1),(None,1,1,1),(1,1,0,1),(None,1,1,1),(None,1,1,1),(3,1,0,1),(2,1,1,0)]
    return [x[:2]+y+x[6:] for x,y in zip(g,one if k==1 else three)]
if __name__=='__main__':
    md=sys.argv[1] if len(sys.argv)>1 else '主';ns=sys.argv[2:] or list(ERA)
    with Pool(4) as Q:
        if md=='主':
            for n in ns:report(n,*run(Q,n,N=int(os.environ.get("N",160))))
        if md=='试':
            for tag,kw in eval(open('sw.txt').read()):
                for n in ns:line(tag,n,*run(Q,n,{**P0,**kw},N=320 if n!='大店' else 160))
        if md=='拆':
            for n in ns:
                for w in('','类型','稀有','体型','菜系','价格'):line('拿掉'+w if w else '都在',n,*run(Q,n,{**P0,'DROP':(w,) if w else ()},N=320 if n!='大店' else 160))
        if md=='几样':
            for n in ns:
                for k in(1,2,3):line('每伙%d样'%k,n,*run(Q,n,{**P0,'GR':G0 if k==2 else groups(k)},N=320 if n!='大店' else 160))
        if md=='值':
            for n in ns:
                L=sum(Q.map(worth,[(n,60 if n!='大店' else 25,s,P0) for s in range(4)]),[])
                for w in('稀有','大个'):
                    for c in(True,False):
                        z=np.array([x[2:] for x in L if x[0]==w and x[1]==c],float)
                        if len(z):print(n,w,'有人在乎' if c else '没人在乎','%d回 这晚多赚%.0f%%'%(len(z),100*(z[:,0].mean()/z[:,1].mean()-1)),'一份多值%.0f'%((z[:,0]-z[:,1]).sum()/z[:,2].sum()),flush=True)
        if md=='连':
            for n in ns:
                e=ERA[n];P=['动脑','随手挂','海獭随手','照图对菜','照抄昨晚','只用最熟']+[(how,5,h) for how in HOW for h in(0,1,2)];K=12 if n!='大店' else 8
                r=Q.map(chain,[(n,s,P0,x,40) for x in P for s in range(K)],4);r=np.array(r).reshape(len(P),K,4).mean(1);B=r[0,0];print(n,' '.join('%s%.0f%%(剩%.0f%%)'%(x,100*r[i,0]/B,100*r[i,1]) for i,x in enumerate(P[:6])),'动脑每晚%.0f 冰柜平均%.1f筐 最多%.0f筐'%(B,r[0,2],r[0,3]),'死守最强',sorted([(round(100*r[i,0]/B),P[i][0],PL[P[i][2]]) for i in range(6,len(P))],reverse=True)[:3],flush=True)
        if md=='例':
            for n in ns:example(n,range(*map(int,os.environ.get('SD','1,7').split(','))))
        if md=='拧':
            R=np.random.default_rng(5)
            for n in ns:
                Z=[]
                for k in range(12 if n!='大店' else 8):
                    t=lambda x:x*R.uniform(.8,1.2);p={**P0,'MUL':(1-t(.3),1.,1+t(.5)),'MAIN':t(1.8),'SIDEP':t(.5),'DRINK':t(8),'WALK':t(.4),'TIDE':t(.2),'MIX':t(.15),'PAY':(1,1+t(.5),1+t(1),1+t(2)),'SHARE':(t(.2),t(.5),1,1),'SKP':(1,1+t(.15),1+t(.3)),'GR':[x[:7]+(t(x[7]),) for x in G0]}
                    S,O=run(Q,n,p,N=60 if n!='大店' else 40,seed=k+3);B,pc,f=summ(S,O);Z.append((100*(100/pc('随手挂')-1),f[0][0],pc('只用最熟菜系_别的动脑'),100*O['剩'].mean(),pc('海獭代挂')))
                Z=np.array(Z);print('先设的数各拧两成',n,' '.join('%s%.0f(%.0f~%.0f)'%(w,Z[:,i].mean(),Z[:,i].min(),Z[:,i].max()) for i,w in enumerate(('动脑比随手多','死守最强','只用最熟','剩','照图'))),flush=True)
