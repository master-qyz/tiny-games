# 摆一大片礁石：照他海图里的椭圆，中心(-22,-232) 半轴 60×47，礁尖(-6,-186)。坐标是游戏世界坐标。出 reef-layout.json
import random,math,json
random.seed(7)
S={'A':(9,6),'B':(7,5),'C':(5,4),'D':(4,3),'E':(4,4),'F':(6,5)}
cx,cz,rx,rz=-22,-232,60,47; P=[]
def inside(x,z):
    a=math.atan2(z-cz,x-cx);w=1+.12*math.sin(a*3+1)+.09*math.sin(a*5+2.2)+.05*math.sin(a*9)
    return math.hypot((x-cx)/rx,(z-cz)/rz)/w
def put(k,x,z,s,yaw=None,y=0):P.append(dict(k=k,x=round(x,2),z=round(z,2),s=round(s,2),yaw=round(random.uniform(0,6.28) if yaw is None else yaw,2),y=round(y,2)))
# 三个要紧的位置先定死：礁尖（阿浪守鱼，平的、大的）；妮可站的；船搁上来的矮石头
put('A',-6,-190,1.35,.2,.35); put('B',-16.5,-187.5,1.3,1.1,.15); put('B',5,-188,1.15,2.4,-.25); put('C',-2,-182.6,1.1,.6,-.35)
# 底下垫一层又大又矮的石板，把整片连起来；高出水面一两拃，石缝里就成了水坑
base=[]
for _ in range(3000):
    if len(base)>=40:break
    x=cx+random.uniform(-.93,.93)*rx;z=cz+random.uniform(-.9,.93)*rz
    if inside(x,z)>.86 or z<-258:continue
    k=random.choice('AAB');q=random.uniform(2.1,2.7);r=(S[k][0]+S[k][1])/4*q
    if all(math.hypot(x-b[0],z-b[1])>.72*(r+b[2])*.86 for b in base):
        base.append((x,z,r));put(k,x,z,q,None,-(1.1 if k=='A' else .8)*q+random.uniform(.12,.42))
B0=len(P);P,BASE=P[:4],P[4:]
def ok(x,z,r,f=.80):return all(math.hypot(x-p['x'],z-p['z'])>f*(r+(S[p['k']][0]+S[p['k']][1])/4*p['s']) for p in P)
for big,n,tries in((('A','A','B','F'),30,4000),(('B','C','F','D'),40,6000),(('C','D','E','E'),40,6000)):
    c=0
    for _ in range(tries):
        if c>=n:break
        x=cx+random.uniform(-1.2,1.2)*rx;z=cz+random.uniform(-1.2,1.2)*rz;d=inside(x,z)
        if d>1 or z<-256:continue
        k=random.choice(big);s=random.uniform(1.25,1.9) if k in 'ABF' else random.uniform(.9,1.6)
        if d>.86 and k in 'AF':continue
        r=(S[k][0]+S[k][1])/4*s
        if not ok(x,z,r):continue
        inland=max(0,(-200-z)/50)                         # 越往岸上越高
        put(k,x,z,s,None,(-.35 if d>.86 else random.choice((-.25,0,.15,.5)))+inland*.35);c+=1
# 外头零星几块矮的，把边打碎
for _ in range(400):
    if sum(1 for p in P if p.get('o'))>=14:break
    a=random.uniform(.1,math.pi-.1);q=random.uniform(1.04,1.22);x=cx+rx*q*math.cos(a);z=cz+rz*q*math.sin(a)
    if math.hypot(x-4,z+182)<9 or not ok(x,z,2.4,1.1):continue
    put(random.choice('EEDC'),x,z,random.uniform(.7,1.1),None,-.45);P[-1]['o']=1
P+=BASE
for p in P:p.pop('o',None)
json.dump(P,open('reef-layout.json','w'));print(len(P),{k:sum(p['k']==k for p in P) for k in S})
