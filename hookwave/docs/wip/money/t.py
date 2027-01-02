from v2 import *
for fx in((0,0,0),(0,1,0)):
    for i in range(3):
        MG.clear();MG.update({5});SIX.update({**dict(on=1,P=.5,F=.28,PAY=1.5,KN=.8),**CF['AB'][1]})
        g=V('手生',i,**{**FIX,'CAPX':1.4});g.fx=fx;o=V.gate;L=[]
        class W(V):
            def gate(s,d):
                m=s.m;x=list(s.due);t=super().gate(d)
                if d<6:L.append((d,x,round(m),round(s.m)))
                return t
        g.__class__=W;g.go(6);print(fx,i,round(g.short),g.cred,[round(v) for v in(g.morn[3],g.morn[4],g.morn[5])],L)
