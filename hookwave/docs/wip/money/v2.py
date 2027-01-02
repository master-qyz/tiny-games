# 复核版：只改三处。① 第三天补家岛传送 60；② 第四天浮木村传送 120 等店的事办完再付；③ 甩给老格斯的是三条整鱼
import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import new;from new import *
import inspect
src=inspect.getsource(N.go)
a='''                n=3
                for i,(b,q) in enumerate(g):
                    x=min(n,q) if b[0]!=IX['大鲯鳅'] else 0;g[i]=(b,q-x);n-=x
                g=[x for x in g if x[1]>0]
'''
assert a in src
b='''                if s.fx[2]:
                    n=3;o=[]
                    for bq in g:
                        if n and dim.SP[bq[0][0]][1]==0 and bq[0][0]!=IX['大鲯鳅']:n-=1
                        else:o.append(bq)
                    g=o
                else:
                    n=3
                    for i,(b,q) in enumerate(g):
                        x=min(n,q) if b[0]!=IX['大鲯鳅'] else 0;g[i]=(b,q-x);n-=x
                    g=[x for x in g if x[1]>0]
                if s.fx[0] and s.m>=60:s.m-=60;s.fees+=60
'''
src=src.replace(a,b)
a2="                s.short=s.pr['买下店']-s.cred-s.m\n";assert a2 in src
src=src.replace(a2,a2+"                s.box4=(sum(s.box.values()),sorted(s.val1(b) for b,q in s.box.items() for _ in range(q)))\n")
a3="            if ng:s.store(ng)\n            s.gate(d)";assert a3 in src
src=src.replace(a3,"            s.hold4=d<4\n"+a3)
src='\n'.join(l[4:] for l in src.split('\n'));src=src.replace('super()','super(N,s)')
ns=dict(new.__dict__);exec(src,ns)
class V(N):
    fx=(1,1,1);hold4=True;feemode=None
    def gate(s,d):
        if s.feemode:s.x['fee']=s.feemode
        if s.fx[1] and d==4 and s.hold4:
            if 3 in s.due:s.open.add(3);s.newg=3
            return 0
        t=super().gate(d)
        if s.fx[1] and d==4:s.newg=None
        return t
V.go=ns['go']
def one2(a):
    sk,i,kw=a;MG.clear();MG.update({5});SIX.update({**dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8),**CF['AB'][1]})
    g=V(sk,i,**{**FIX,'CAPX':1.4})
    kw=dict(kw);u=kw.pop('sun',None)
    if u:g.x['SUN']=u
    for k,v in kw.items():setattr(g,k,v if k!='pr' else {**PR,**v})
    g.go();return dict(log={n:d for n,d,t in reversed(g.log)},net=g.net_,dusk=g.dusk,morn=g.morn,short=g.short,cred=g.cred,box4=g.box4,party=g.party,stock=getattr(g,'stock',0),fees=g.fees,tsk=g.tsk)
def sim2(Q,sk,n,off=0,**kw):return Q.map(one2,[(sk,i+off,kw) for i in range(n)],5)
