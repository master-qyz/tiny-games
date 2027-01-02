# 第十四轮：做法单独算。菜谱=某国菜的一种做法，什么海鲜都能放；客人只挑菜系、只挑做法、或两样都不挑
import sys;sys.path[:0]=[__import__('os').path.dirname(__import__('os').path.abspath(__file__))]
_A=sys.argv[:];sys.argv=['x','无']
import econ13 as X;from econ13 import *
sys.argv=_A
MT=['烤','炸','汤','焖蒸','凉拌','饭面'];E.TY=MT
意,西,法,东,中=range(5)
NO={(法,2,3),(法,3,1),(东,0,2),(中,1,2)}                      # 菜系,做法,海鲜类型：这几样不搭，锅不亮
SIX=dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8,KEEP=1)                       # 挑做法的怪客人：几成的晚上来、占几成桌、肯多掏多少、挑的做法你会的占几成
def dishes(box,kn,lv):
    D=[];B=list(box)
    for b,(i,r,s) in enumerate(B):
        t=dim.SP[i][1]
        for c,m in sorted(kn):
            if (c,m,t) not in NO:D.append((b,c,int(lv[c]),m))
        if not D or D[-1][0]!=b:D.append((b,-1,0,0))
    return B,np.array(D)
_t=dim.table
def table(B,D,cr,p):
    sh,pay=_t(B,D,cr,p)
    for j,g in enumerate(cr):
        if g.get('mt') is not None and not p.get('NOMT'):sh[:,j]*=D[:,3]==g['mt'];pay[:,j]*=SIX['PAY']
    return sh,pay
dim.dishes=dishes;dim.table=table
# 菜谱改成 (菜系,做法)，地点、时候、秒数不变
R_=[((西,3),1,'昼',1,0),((中,1),2,'昼',0,6),((意,5),2,'昼',0,6),((东,2),3,'昼',1,0),((意,1),3,'昼',0,7),((中,5),2,'夜',0,8),((东,4),2,'夜',0,12),((法,0),4,'昼',0,8),((东,0),4,'昼',0,6),((中,3),4,'昼',0,8),((西,5),5,'昼',0,6),((法,2),6,'昼',1,0),((意,2),7,'夜',0,10)]
assert len(R_)==len(E.REC);E.REC[:]=R_
GR0=list(dim.P0['GR'])
class E14(X.E13):
    def crowd(s,e):
        o=super().crowd(e);R=s.r
        if SIX['on'] and s.sh>=2 and R.random()<SIX['P']:
            k=sorted({m for _,m in s.kn});u=[m for m in range(6) if m not in k];m=int(R.choice(u)) if u and R.random()>SIX['KN'] else int(R.choice(k))
            n=max(1,int(dim.r5(e['T']*SIX['F']*R.uniform(.7,1.3))))
            if len(o)>=e['m'][1]:o.pop(int(R.integers(len(o))))
            o.append(dict(g=7,ty=None,cu=None,ra=0,sz=0,mt=m,w=[2]*n))
        return o
def one14(a):
    sk,i,fx=a;fx=dict(fx);k=fx.pop('skip',());sx=fx.pop('six',{});SIX.update({**dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8),**sx});g=E14(sk,i,**{**FIX,'CAPX':1.4,**fx});g.skip=k;g=g.go(30)
    return dict(log={n:(d,t) for n,d,t in reversed(g.log)},earn=g.earn,t=g.t/60,pick=g.pick,daily=g.daily,nrec=g.nrec,fill=g.fill,dq=g.dq,over=g.over,inc=g.inc,nights=g.nights,src=g.src)
def many(Q,sk='普通',N=60,**fx):return Q.map(one14,[(sk,i,fx) for i in range(N)],3)
def line(t,r,b=None):
    e=M([x['earn'] for x in r]);print('%-12s %6.0f%s 摊%.0f分 店%.0f分 齐%.0f分 二海%g天%.0f分 剩%.0f%% 空%.0f%% 猫%.0f%%'%(t,e,'' if not b else '(%.0f%%)'%(100*e/b),when(r,'小摊')[1],when(r,'买下店')[1],when(r,'鲁克')[1],*when(r,'远海船'),100*np.mean([y[1] for x in r for y in x['daily']]),100*np.mean([y[2] for x in r for y in x['daily']]),100*np.mean([x['over'][0]/sum(x['dq']) for x in r])),flush=True);return b or e
if __name__=='__main__':
    md=sys.argv[1];N=int(sys.argv[2])
    with Pool(2) as Q:
        b=None
        L={'主':[('手熟',{},'手熟'),('普通',{},'普通'),('手生',{},'手生')],
           '专':[('平常',{})]+[('专练'+CU[c],dict(recipe=c,only=c)) for c in range(5)],
           '谱':[('平常',{}),('不找菜谱',dict(recipe='不找')),('会4道为止',dict(RCAP=4)),('会8道为止',dict(RCAP=8)),('没有怪客人',dict(six=dict(on=0)))],
           '手':[('平常',{}),('动脑',dict(cook='动脑')),('照图',dict(cook='照图')),('海獭',dict(cook='海獭')),('随手',dict(cook='随手'))]}[md]
        for t,fx,*sk in L:r=many(Q,sk[0] if sk else '普通',N,**fx);b=line(t,r,None if sk else b);(print('   会几道',[float(M([x['nrec'][d] for x in r])) for d in(1,3,4,7,10,15,20)]) if sk else 0)
