import sys;from core import *
# 让谁挑做法：把某座岛的客人从“馋菜系”换成“馋做法”
MG=set()
_c=E14.crowd
def crowd(s,e):
    o=_c(s,e);R=s.r
    for x in o:
        if x['g'] in MG and x['cu'] is not None:
            k=sorted({m for _,m in s.kn});u=[m for m in range(6) if m not in k];x['cu']=None;x['mt']=int(R.choice(u)) if u and R.random()>.75 else int(R.choice(k))
    return o
E14.crowd=crowd
_dt=dim.table
def table(B,D,cr,p):
    pay0=SIX['PAY'];sh,pay=_dt(B,D,cr,p)
    for j,g in enumerate(cr):
        if g.get('mt') is not None and g['g']<7:pay[:,j]/=SIX['PAY']
    return sh,pay
dim.table=table
CF={'A怪客八成':((),dict(P=.8,F=.35,PAY=1.6)),'B工人':((5,),{}),'C一家子':((2,),{}),'AB':((5,),dict(P=.8,F=.35,PAY=1.6)),'BC':((2,5),{}),'ABC':((2,5),dict(P=.8,F=.35,PAY=1.6))}
def run(a):
    c,i,fx=a;MG.clear();MG.update(CF[c][0]);return one14(('普通',i,{**fx,'six':CF[c][1]}))
if __name__=='__main__':
    with Pool(1) as Q:
        for c in sys.argv[2].split(','):
            b=None;o=[]
            for t,fx in(('平常',{}),('四道',dict(RCAP=4)),('八道',dict(RCAP=8)),('不找',dict(recipe='不找')),('专东南亚',dict(recipe=东,only=东))):
                r=[run((c,i,fx)) for i in range(int(sys.argv[1]))];e=M([x['earn'] for x in r]);b=b or e;o.append('%s%.0f%%'%(t,100*e/b))
                if t=='平常':w='店%.0f分 齐%.0f分 二海%g天 空%.0f%%'%(when(r,'买下店')[1],when(r,'鲁克')[1],when(r,'远海船')[0],100*np.mean([y[2] for x in r for y in x['daily']]))
            print(c,'%.0f'%b,' '.join(o),w,flush=True)
