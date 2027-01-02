from kit import *

start()
# Design dimensions in millimetres. All kit objects are placed in metres.
def mm(x,y,z):
    return (x*.001,y*.001,z*.001)
def joint(name,x,y,z,parent=None):
    return pivot(name,mm(x,y,z),parent)
def oval(name,pos,size,c,p,n=9,rot=(0,0,0)):
    return ball(name,mm(*pos),mm(*size),c,p,rot=rot,seg=n)
def solid(name,rows,c,p,caps=(True,True)):
    n=len(rows[0])
    verts=[mm(*v) for row in rows for v in row]
    faces=[]
    for k in range(0,len(verts)-n,n):
        for j in range(n):
            a=k+j
            b=k+(j+1)%n
            faces.append((a,b,b+n,a+n))
    if caps[0]: faces.append(tuple(reversed(range(n))))
    if caps[1]: faces.append(tuple(range(len(verts)-n,len(verts))))
    return mesh(name,verts,faces,c,parent=p,smooth=True)
def ringpts(z,w,d,x=0,y=0,n=12,power=1):
    def sp(v):
        return math.copysign(abs(v)**power,v)
    return [(x+w*sp(math.sin(i*math.tau/n)),y-d*sp(math.cos(i*math.tau/n)),z) for i in range(n)]
def form(name,profile,c,p,n=12,power=1,caps=(True,True)):
    return solid(name,[ringpts(*row,n=n,power=power) for row in profile],c,p,caps)
# Variable section sweeps for hair, ribbons, and straps
def sweep(name,keys,c,p,n=7,normal=(0,-1,0),caps=(True,True)):
    pts=[Vector(k[:3]) for k in keys]
    rows=[]
    for i,(_,_,_,r,h) in enumerate(keys):
        t=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        u=t.cross(Vector(normal)).normalized()
        v=u.cross(t)
        rows.append([pts[i]+u*(r*math.cos(math.tau*j/n))+v*(h*math.sin(math.tau*j/n)) for j in range(n)])
    if keys[-1][3]<4:
        # Fan the last section into a single tip.
        vertices=[mm(*pt) for row in rows[:-1] for pt in row]+[mm(*pts[-1])]
        last=len(vertices)-1
        faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(rows)-2) for j in range(n)]
        faces.extend((last-n+j,last-n+(j+1)%n,last) for j in range(n))
        if caps[0]: faces.append(tuple(reversed(range(n))))
        return mesh(name,vertices,faces,c,parent=p,smooth=True)
    return solid(name,rows,c,p,caps)

skin='#ffa566'
ear='#ec7548'
hair='#182453'
blue='#24366c'
dark='#121b40'
gold='#ffcf63'
light='#ffe398'
band='#ffca0b'
ink='#311828'
shorts='#203563'
trim='#405992'
red='#f52530'
hips=joint('Hips',0,0,408)
head=joint('Head',0,-6,655,hips)
# The tank, neckline and shoulder yoke share their edge loops.
waist=ringpts(422,119,90,n=16,power=.89)
shirt=[waist]+[ringpts(*k,n=16) for k in [(426,124,94),(459,126,95),(520,114,82),(550,114,79)]]
side=[(0,-78,573),(40,-72,590),(62,-55,623),(95,-42,617),(108,0,565),
      (95,42,617),(62,55,626),(40,66,614),(0,69,608)]
edge=side+[(-x,y,z) for x,y,z in side[-2:0:-1]]
shirt += [edge,[(x*.94,y*.92,z+4) for x,y,z in edge]]
solid('Tank top',shirt,C.white,hips,(False,False))
solid('Shoulders',[shirt[-1],ringpts(628,53,48,n=16),ringpts(677,55,49,n=16)],skin,hips,(False,False))
solid('Shorts waist',[ringpts(345,101,63,n=16,power=.9),ringpts(384,126,93,n=16,power=.89),waist],shorts,hips,(True,False))
for s,side in [(1,'L'),(-1,'R')]:
    arm=joint('Arm'+side,s*119,0,581,hips)
    fore=joint('Fore'+side,s*169,-2,469,arm)
    leg=joint('Leg'+side,s*65,0,368,hips)
    shoe=joint('Slipper'+side,s*88,0,40,leg)
    def part(name,data,c,p,n=10,power=1,caps=(True,True)):
        return form(name+' '+side,[(z,w,d,s*x,y) for z,w,d,x,y in data],c,p,n,power,caps)
    part('Upper arm',[(434,15,16,172,-2),(451,34,34,171,-2),(470,39,40,168,-2),(550,47,47,137,0),(587,46,48,120,0),(610,33,37,108,0),(619,13,18,97,0)],skin,arm,9)
    part('Forearm',[(370,33,33,194,-18),(417,41,41,185,-9),(467,39,40,169,-2),(489,34,34,165,0),(503,15,15,165,0)],skin,fore,9,1,(False,True))
    part('Fist',[(308,17,21,200,-25),(315,35,36,200,-26),(337,45,46,200,-25),(366,40,40,197,-21),(392,26,25,190,-15)],skin,fore,9,.82,(True,False))
    part('Thumb',[(328,10,11,164,-52),(340,20,20,168,-55),(360,22,21,175,-53),(376,12,10,183,-42)],skin,fore,7)
    part('Shorts',[(242,74,78,80,0),(302,72,84,75,0),(354,72,89,67,0),(396,58,73,58,0)],shorts,leg,12,.8,(False,True))
    part('Turn up',[(230,69,75,81,0),(233,77,81,81,0),(263,76,83,79,0)],trim,leg,12,.8)
    part('Leg',[(49,39,45,88,0),(99,38,39,87,1),(145,44,46,86,6),(197,46,47,84,0),(262,49,50,80,-2)],skin,leg,10,1,(False,False))
    # Feet remain on the leg when a slipper drops off.
    def foot(name,prof,c,p,n):
        rings=[]
        for z,w,d,y in prof:
            row=[]
            for x1,y1,z1 in ringpts(z,w,d,0,y,n,.84):
                row.append((s*(88+x1*(1-.0014*y1)-.12*y1),y1,z1))
            rings.append(row)
        solid(name+' '+side,rings,c,p)
    foot('Sole',[(0,66,113,-39),(5,73,122,-39),(30,73,122,-39),(38,67,117,-39)],red,shoe,16)
    foot('Foot',[(34,51,85,-29),(47,55,89,-29),(69,50,81,-26),(90,36,51,-8),(97,26,30,-1)],skin,leg,12)
    for j,(u,v,r) in enumerate([(-30,-112,23),(6,-116,20),(35,-108,17)]):
        part('Toe '+str(j),[(36,r*.72,r*.75,102+u,v),(53,r,r+3,102+u,v),(52+r*.81,r*.53,r*.6,102+u,v)],skin,leg,6)
    sweep('Strap '+side,[(s*(94+x),y,z,w,h) for x,y,z,w,h in [
        (-51,-43,29,23,13),(-50,-60,60,25,12),(-32,-74,79,25,13),(5,-82,85,28,14),
        (43,-74,78,25,13),(58,-59,59,25,12),(56,-43,29,22,13)]],red,shoe,6,(0,1,0))

# Broad cheeks taper into a small chin.
faceprof=[(642,36,48),(654,72,82),(678,112,111),(716,136,128),(751,149,139),
          (790,151,142),(834,147,139),(871,136,128),(927,62,70)]
form('Face',[(z,w,d,0,-8) for z,w,d in faceprof],skin,head,24,1,(True,False))
def front(x,z):
    for (a,w,d),(b,W,D) in zip(faceprof,faceprof[1:]):
        if a<=z<=b:
            u=(z-a)/(b-a)
            rx=w+u*(W-w)
            ry=d+u*(D-d)
            angle=math.asin(min(abs(x)/rx,1))
            step=math.tau/24
            k=math.floor(angle/step)
            return -8-ry*math.cos(step/2)*math.cos(angle)/math.cos(angle-step*(k+.5))
    raise ValueError(z)
# Curved, solid colour inlays follow the facial contours.
def patch(name,outline,c,depth,bulge=0):
    x0=sum(x for x,z in outline)/len(outline)
    z0=sum(z for x,z in outline)/len(outline)
    vs=[mm(x,front(x,z)-depth,z) for x,z in outline]+[mm(x0,front(x0,z0)-depth-bulge,z0)]
    n=len(outline)
    faces=[(n,i,(i+1)%n) for i in range(n)]
    if name.startswith('Eye '):
        vs += [mm(x,front(x,z)+1,z) for x,z in outline]
        for i in range(n):
            j=(i+1)%n
            faces.append((j,i,n+1+i,n+1+j))
    mesh(name,vs,faces,c,parent=head,smooth=True)
def disc(name,x,z,w,h,c,d,n=14,b=1):
    patch(name,[(x+w*math.cos(i*math.tau/n),z+h*math.sin(i*math.tau/n)) for i in range(n)],c,d,b)
def stroke(name,coords,c,d):
    vs=[]
    for x,z,h in coords:
        for dz in [-h,h]: vs.append(mm(x,front(x,z+dz)-d,z+dz))
    n=len(vs)
    faces=[(i,i+1,i+3,i+2) for i in range(0,n-2,2)]
    if name.startswith(('Brow','Smile','Lid')):
        # Fold the rim of the feature back into the face.
        rim=list(range(0,n,2))+list(range(n-1,0,-2))
        vs += [(x,y+(d+1)*.001,z) for x,y,z in vs]
        for i,j in zip(rim,rim[1:]+rim[:1]):
            faces.append((i,j,j+n,i+n))
    mesh(name,vs,faces,c,parent=head,smooth=True)
for s,side in [(1,'L'),(-1,'R')]:
    oval('Ear '+side,(149*s,-7,745),(33,28,40),skin,head,8)
    form('Inner ear '+side,[(722,9,6,s*156,-28),(745,17,8,s*157,-30),(767,10,5,s*156,-27)],ear,head,7)
    disc('Eye '+side,60*s,783,34,32,'#fff9ed',1.8,16,2)
    disc('Iris '+side,54*s,782,23,26,'#a74a1b',4.2,14,1)
    disc('Pupil '+side,54*s,788,17,21,'#381c21',5.6,14)
    disc('Glint '+side,54*s-6,797,7,7,'#ffffff',7,9)
    stroke('Lid '+side,[(s*x,z,h) for x,z,h in [(26,785,1),(30,800,2),(41,811,3),(56,817,3.8),(71,816,4),(85,809,4),(94,796,3),(96,782,.5)]],ink,3.4)
    stroke('Brow '+side,[(s*x,z,h) for x,z,h in [(30,827,3),(35,830,7),(51,837,8),(67,839,8),(81,836,6),(94,827,1)]],dark,4)
form('Nose',[(739,8,4,0,-146),(746,14,10,0,-147),(753,8,4,0,-146)],'#ff9555',head,8)
def smile(name,side,c,d):
    stroke(name,[(x,(z1+z2)/2,(z2-z1)/2) for x,z1,z2 in [(-x,a,b) for x,a,b in side[:0:-1]]+side],c,d)
smile('Smile',[(0,675,724),(16,676,724),(32,682,725),(48,694,727),(56,708,729),(61,721,729),(62,725,728)],'#631929',2.6)
smile('Tongue',[(0,678,698),(16,680,697),(28,685,694),(36,689,690)],'#ff7979',4.7)
smile('Teeth',[(0,709,722),(18,709,722),(37,711,723),(45,715,724),(49,723,724)],C.white,5.4)
# Hairline drops down behind the ears and rounds into the nape.
cap=[]
for i in range(3):
    row=[]
    for j in range(20):
        a=j*math.tau/20
        q=max(0,math.cos(a))
        r=max(0,-math.cos(a))
        z=[770+92*q-72*r,802+70*q-70*r,843+45*q-43*r][i]
        w=[129,163,170][i]
        d=[108,155,163][i]
        row.append((w*math.sin(a),6-d*math.cos(a),z))
    cap.append(row)
cap += [ringpts(*k,n=20) for k in [(920,150,146,0,7),(967,88,91,0,8)]]
solid('Midnight hair',cap,hair,head)
bandrows=[]
for w,d,z in [(144,139,841),(172,166,846),(175,170,888),(146,145,893)]:
    bandrows.append([(x,y,z+12*math.cos(i*math.tau/24)) for i,(x,y,_) in enumerate(ringpts(z,w,d,0,1,24))])
solid('Sunshine headband',bandrows,band,head,(False,False))
def lock(name,c,keys,normal=(0,-1,0),n=6):
    # Give each quiff a rounded belly, then bend into the tip.
    a,b,t=map(Vector,keys[-3:])
    mid=.5*(b+t)+.12*(2*b-a-t)
    mid[3]=b[3]*.49
    mid[4]=b[4]*.49
    if name.startswith(('Crest','Golden','Fringe','Windswept','Wave')):
        n=8
    if not name.startswith(('Back','Nape','Sideburn','Side tuft')):
        keys=keys[:-1]+[tuple(mid),keys[-1]]
    sweep(name,keys,c,head,n,normal)
lock('Crest',blue,[(28,-52,906,50,53),(17,-50,960,55,51),(-18,-40,1003,39,38),(-65,-19,1023,18,19),(-97,-7,1049,2,2)])
lock('Wave',hair,[(44,-18,908,49,55),(78,-21,965,45,49),(69,-18,1012,27,30),(26,-14,1046,2,2)])
lock('Flick',blue,[(78,-4,892,45,52),(118,-10,942,38,46),(132,-6,976,24,30),(114,2,1018,2,2)])
lock('Windswept',hair,[(-33,-25,917,52,53),(-81,-23,966,45,49),(-133,-13,982,30,39),(-174,1,1012,2,2)])
for s,side in [(1,'L'),(-1,'R')]:
    def spray(label,c,points,normal=(0,-1,0)):
        lock(label+' '+side,c,[(x*s,y,z,r,t) for x,y,z,r,t in points],normal)
    spray('Temple',hair,[(102,-52,907,32,42),(137,-46,928,35,42),(164,-33,948,22,28),(174,-17,984,2,2)])
    spray('Side flick',blue,[(129,7,891,35,44),(164,13,902,34,42),(192,32,903,19,28),(219,52,927,2,2)])
    spray('Side tuft',hair,[(122,40,796,31,39),(149,57,796,32,43),(174,70,785,20,29),(204,76,793,2,2)])
    spray('Sideburn',hair,[(104,-86,835,23,20),(134,-80,811,20,20),(144,-63,758,3,4)])
    spray('Back wave',hair,[(63,67,896,49,48),(96,109,920,44,45),(128,147,930,26,31),(150,172,963,2,2)],(0,1,0))
    spray('Nape',hair,[(58,108,807,41,45),(81,117,765,39,42),(91,106,728,26,32),(84,92,681,2,2)],(0,1,0))
lock('Back crest',blue,[(0,54,918,51,51),(-15,96,956,54,47),(-46,129,972,33,31),(-92,155,1000,2,2)],(0,1,0))
lock('Back curl',dark,[(0,115,801,55,35),(0,136,770,60,38),(4,126,717,43,28),(9,89,665,2,2)],(0,1,0))
lock('Fringe',hair,[(12,-109,911,32,33),(55,-129,939,33,33),(103,-116,934,28,29),(146,-88,914,17,19),(177,-65,874,2,2)])
lock('Golden wave',gold,[(26,-124,896,18,18),(6,-145,936,32,31),(-44,-129,964,26,26),(-105,-83,997,2,2)])
lock('Golden tuft',light,[(17,-148,898,12,11),(-14,-165,919,28,25),(-77,-145,931,23,23),(-153,-91,901,2,2)])
lock('Golden fringe',gold,[(18,-147,899,12,12),(-22,-173,896,21,22),(-79,-151,877,17,18),(-127,-113,816,2,2)])
oval('Knot',(106,134,852),(39,32,33),band,head,7)
for name,keys in [
    ('Upper tie',[(110,137,853,19,8),(164,151,841,20,8),(204,158,844,22,7),(252,156,865,24,7),(284,148,862,21,6),(313,124,840,13,5),(341,103,816,3,4)]),
    ('Lower tie',[(109,139,849,19,8),(154,158,802,21,8),(195,166,780,24,7),(221,165,769,23,6),(244,155,741,20,5),(261,143,707,12,5),(289,119,683,3,4)])]:
    sweep(name,keys,band,head,6)
assert tris() <= 5000
done('kid_alang', limit=5000)
