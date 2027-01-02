# 第十三轮：把挑漏洞那一轮的补丁全合在一起，重跑三十天
import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
_A=sys.argv[:];sys.argv=['x']
import econ12 as E;from econ12 import *
sys.argv=_A
g=list(E.dim.P0['GR']);a,b=g[4],g[5]
g[4]=(a[0],a[1],3,0,0,1,a[6],a[7]);g[5]=(b[0],b[1],None,1,0,1,b[6],b[7]);E.dim.P0['GR']=g      # 钓手只要章鱼鱿鱼、越大越好；船厂工人要今晚馋的菜系、越大越好
E.SKL[:]=[x for x in E.SKL if x[1]<2]                                                           # 第一片海手艺只到二级
TEACH={2:0,3:3,4:2,5:1,6:2}
FIX=dict(COATF=(.82,0,.15,.03),COATN=(.68,0,.25,.07),P=dict(WALK=.7,SKP=(1.,1.3,1.6)))
BK={1:5,2:8,3:8,4:9,5:12,6:13,7:14}      # 一种海鲜一筐，一共几筐
class E13(E12):
    skip=();isl=.1;seasun=.75
    def sail(s,d,sun,night,ev=1):
        s._n=night;return super().sail(d,sun,night,ev)
    def crowd(s,e):
        s.x['FAME']=(FX['FAME'][0]-s.isl_*1.5+s.isl_*(len(s.open)-1),FX['FAME'][1]);o=super().crowd(e)
        if s.newg in TEACH:
            for x in o:
                if x['g']==s.newg-1 and x['cu'] is not None and any(c==TEACH[s.newg] for c,_ in s.kn):x['cu']=TEACH[s.newg]
        return o
    isl_=.1
    def store(s,g):
        if 4 not in s.open:                      # 情侣来之前，带星的橘猫当场高价收
            k=[]
            for b,q in g:
                if b[1]:v=s.base[b[0]]*.5*s.p['PAY'][b[1]]*q;s.add(v);s.src['生卖']+=v
                else:k.append((b,q))
            g=k
        super().store(g)
    def trim(s):
        cap=int(SHOP[s.sh][2]*s.x['CAPX']);tot=sum(s.box.values());over=tot-cap;hit=over>0
        def sell(b,x):v=s.val1(b)*x;s.add(v);s.src['生卖']+=v;s.box[b]-=x;s.over[0]+=x
        for b in sorted(s.box,key=s.val1):
            if over<=0:break
            x=min(over,s.box[b]);over-=x;sell(b,x)
        s.box=+s.box;sp=C.Counter()
        for b,q in s.box.items():sp[b[0]]+=s.val1(b)*q
        h2=False
        for i in sorted(sp,key=sp.get)[:max(0,len(sp)-BK[s.sh])]:
            for b in [b for b in s.box if b[0]==i]:sell(b,s.box[b]);h2=True
        s.box=+s.box;s.fill.append((s.day,sum(s.box.values())/cap,hit,h2,len({b[0] for b in s.box}),0))
    def gate(s,d):
        s.due=[i for i in s.due if i not in s.skip];return super().gate(d)
    def decide(s,d,ev,sea):return super().decide(d,ev,sea)
# 虾蟹贝四回算三条：改 sail 里的 .5
import inspect,re
src=inspect.getsource(E12.sail).replace("sun-=1 if k=='章鱼' else .5","sun-=1 if k=='章鱼' or night else s.seasun");src='\n'.join(l[4:] for l in src.split('\n'));ns=dict(E.__dict__);exec(src,ns);E12.sail=ns['sail']
src=inspect.getsource(E12.go).replace("if not s.sh:k=3","if not s.sh:k=0 if d==1 else 3");src='\n'.join(l[4:] for l in src.split('\n'));ns=dict(E.__dict__);exec(src,ns);E12.go=ns['go']
def one13(a):
    sk,i,fx=a;fx=dict(fx);k=fx.pop('skip',());g=E13(sk,i,**{**FIX,**fx});g.skip=k;g=g.go(30)
    return dict(log={n:(d,t) for n,d,t in reversed(g.log)},earn=g.earn,t=g.t/60,pick=g.pick,nights=g.nights,rows=g.rows,fill=g.fill,daily=g.daily,nrec=g.nrec,fees=g.fees,tsk=g.tsk,inc=g.inc,over=g.over,lv=g.lv.tolist(),src=g.src,dq=g.dq,why=g.why)
def many(Q,sk='普通',N=60,**fx):return Q.map(one13,[(sk,i,fx) for i in range(N)],3)
if __name__=='__main__':
    md=sys.argv[1];N=int(sys.argv[2]) if len(sys.argv)>2 else 60
    with Pool(4) as Q:
        if md=='主':
            for sk in E.econ.SK:
                r=many(Q,sk,N);head(sk,r);print('   ',levels(r));print('    会几道',{d:float(M([x['nrec'][d] for x in r])) for d in(1,2,3,4,5,7,10,15,20,30)},'传送花%.0f 支线%.1f条 猫收%.0f份/天 占白天抓的%.0f%% 筐不够%.0f%%'%(M([x['fees'] for x in r]),np.mean([x['tsk'] for x in r]),M([x['over'][0] for x in r])/30,100*np.mean([x['over'][0]/sum(x['dq']) for x in r]),100*np.mean([y[3] for x in r for y in x['fill']])))
                print('    岛',{n:when(r,'岛 '+n) for n in [v[0] for v in E.econ.ISLE]})
        if md=='法':
            b=None
            for t,fx in [('平常',{}),('不找菜谱',dict(recipe='不找')),('会4道为止',dict(RCAP=4)),('不学手艺',dict(NOSK=1))]+[('专练'+CU[c],dict(recipe=c,only=c)) for c in range(5)]+[('每晚动脑',dict(cook='动脑')),('每晚海獭',dict(cook='海獭')),('每晚随手',dict(cook='随手'))]:
                r=many(Q,'普通',N,**fx);z=head(t,r,b);b=b or z
        if md=='岛':
            b=None
            for t,k in [('全开',()),('不开瞭望',(7,)),('只开三座贵客',(2,3,6)),('一座不开',(2,3,4,5,6,7))]:r=many(Q,'普通',N,skip=k);z=head(t,r,b);b=b or z
            for f in('付','做'):r=many(Q,'普通',N,fee=f);head('传送全'+f,r,b)
        if md=='晚':
            b=None
            for k in('看着办',0,1,2,6):r=many(Q,'普通',N,late=k);z=head(str(k),r,b);b=b or z
