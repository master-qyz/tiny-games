# 画稿用：字的轮廓打成密点，随便弯；再写成 svg 路径
import json,math,os,subprocess
H=os.path.dirname(os.path.abspath(__file__))+'/'
D=json.load(open(H+'字形.json'))
def flat(ops,step=9):
    out=[];cur=[]
    def line(a,b):
        n=max(1,int(math.hypot(b[0]-a[0],b[1]-a[1])/step)); return [(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(1,n+1)]
    def quad(a,c,b): n=max(3,int((math.hypot(c[0]-a[0],c[1]-a[1])+math.hypot(b[0]-c[0],b[1]-c[1]))/step)); return [((1-t)**2*a[0]+2*t*(1-t)*c[0]+t*t*b[0],(1-t)**2*a[1]+2*t*(1-t)*c[1]+t*t*b[1]) for t in [i/n for i in range(1,n+1)]]
    def cub(a,c,d,b): n=max(4,int((math.dist(a,c)+math.dist(c,d)+math.dist(d,b))/step)); return [((1-t)**3*a[0]+3*t*(1-t)**2*c[0]+3*t*t*(1-t)*d[0]+t**3*b[0],(1-t)**3*a[1]+3*t*(1-t)**2*c[1]+3*t*t*(1-t)*d[1]+t**3*b[1]) for t in [i/n for i in range(1,n+1)]]
    for op,a in ops:
        if op=='moveTo': cur=[tuple(a[0])]
        elif op=='lineTo': cur+=line(cur[-1],a[0])
        elif op=='curveTo': cur+=cub(cur[-1],a[0],a[1],a[2])
        elif op=='qCurveTo':
            P=[tuple(p) if p else None for p in a]
            if P[-1] is None:
                Q=P[:-1]; m=((Q[-1][0]+Q[0][0])/2,(Q[-1][1]+Q[0][1])/2)
                if not cur: cur=[m]
                P=Q+[m]
            for k in range(len(P)-1):
                c=P[k]; e=P[k+1] if k==len(P)-2 else ((P[k][0]+P[k+1][0])/2,(P[k][1]+P[k+1][1])/2); cur+=quad(cur[-1],c,e)
        elif op in('closePath','endPath'):
            if cur:
                if math.dist(cur[0],cur[-1])>step: cur+=line(cur[-1],cur[0])
                out.append(cur)
            cur=[]
    return out
def glyph(fam,ch): g=D[fam][ch]; return flat(g['ops']),g['adv']
def box(P): xs=[p[0] for c in P for p in c]; ys=[p[1] for c in P for p in c]; return min(xs),min(ys),max(xs),max(ys)
def mp(P,f): return [[f(*p) for p in c] for c in P]
def fit(P,x,y,w,h,sk=0):
    """塞进 (x,y,w,h)，sk 往右斜多少（每单位高）"""
    a,b,c,d=box(P); return mp(P,lambda u,v:(x+(u-a)/(c-a)*w-sk*((v-b)/(d-b)-1)*h, y+(v-b)/(d-b)*h))
def d(P): return ''.join('M'+'L'.join('%.1f %.1f'%p for p in c)+'Z' for c in P)
def shoot(name,svg,w=1600,h=900,bg=None):
    open(H+name+'.svg','w').write(svg); open(H+name+'.html','w').write(f'<body style="margin:0;{("background:"+bg) if bg else ""}">{svg}')
