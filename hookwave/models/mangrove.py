from kit import *
from math import sin, cos, radians, pi, tau

start()
bark = '#a64e31'
warm = '#b75b35'
rust = '#93412e'
wet = '#603138'
green = ['#198753', '#24a749', '#55bf33', '#8cd92c', '#b0e83a']
iron = mat('#36425b', rough=.37, metal=.46)
steel = mat('#93b3c8', rough=.32, metal=.48)

big = pivot('TreeBig', (0,0,0))
mid = pivot('TreeMid', (11.64,0,0))
clump = pivot('RootClump', (18.14,0,0))

# Each section is (x, y, z, radius) in the local coordinates of its tree.
def sweep(owner, name, rows, colour=bark, sides=8, aspect=1., water=False, flute=.04, axis=None):
    points = [Vector(s[:3]) for s in rows]
    verts, faces = [], []
    prev=None
    for j,(pt,section) in enumerate(zip(points, rows)):
        tangent = (points[min(j+1,len(rows)-1)]-points[max(0,j-1)]).normalized()
        if axis is not None:
            tangent=axis
        if water and pt.z < .36:
            tangent = Vector((0,0,1 if tangent.z>0 else -1))
        if prev is None:
            prev = Vector((1,0,0)) if abs(tangent.x)<.88 else Vector((0,1,0))
        v = tangent.cross(prev).normalized()
        u = v.cross(tangent).normalized()
        prev=u
        for i in range(sides):
            a=tau*i/sides
            r=section[3]*(1+flute*(sin(3*a+.32*j)+.6*cos(5*a-.18*j)))
            verts.append(pt + r*(u*cos(a)+aspect*v*sin(a)))
            if j:
                k=(j-1)*sides
                h=k+(i+1)%sides
                faces.append((k+i,h,h+sides,k+i+sides))
    faces += [tuple(reversed(range(sides))),tuple(range(len(verts)-sides,len(verts)))]
    o=mesh(name,verts,faces,colour,at=owner.location,parent=owner,smooth=True)
    if water:
        o.data.materials.append(mat(wet))
        for poly in o.data.polygons:
            if poly.center.z < .18:
                poly.material_index=1
    return o

# Prop roots curve away from the bole in individually swept arches.
def prop(owner, label, origin, angle, spread, shoulder, radius, drift, depth, tone, scale=1.):
    a=radians(angle)
    x,y,z=origin
    def step(d,offset,h,r):
        return (x+d*spread*cos(a)-drift*offset*sin(a),
                y+d*spread*sin(a)+drift*offset*cos(a),h,r*radius)
    H=shoulder
    rows=[step(.04,0,z,1.48), step(.27,.18,.48*z+.52*H,1.42),
          step(.49,.65,H,1.14),step(.65,1,H*.975,.97),
          step(.80,1.06,H*.82,.83),step(.91,.85,H*.565,.73),
          step(.975,.57,H*.28,.66),step(1,.36,.26*scale,.64),
          step(1.01,.26,-.16*scale,.66),step(1.02,-.19,-depth*.43,.64),
          step(1.14,-.34,-depth*.85,.52),step(1.16,-.28,-depth,.46)]
    sweep(owner,label,rows,tone,8,1.06,True,.052)

for i,(angle,d,z,h,r,drift) in enumerate([
    (-169,4.94,3.28,2.82,.56,.72),(-137,3.28,2.45,1.68,.42,-.63),
    (-112,4.51,3.48,2.91,.51,.47),(-86,4.32,2.99,2.21,.465,-.46),
    (-53,2.93,2.54,1.59,.417,.27),(28,4.56,3.0,2.54,.52,.45),
    (56,4.75,3.76,3.21,.55,.63),(84,3.77,2.78,1.92,.43,-.62),
    (115,4.95,3.92,3.32,.54,.79),(148,3.64,2.83,2.37,.44,-.57)
]):
    prop(big,'Old prop %02d'%i,(.04,.1,z),angle,d,h,r,drift,3,[bark,warm,bark,rust,warm][i%5])

sweep(big,'Old twisting bole',[
    (0,.18,1.54,.46),(.06,.15,1.82,.92),(.08,.13,2.32,1.31),
    (.16,.04,3.05,1.49),(.17,0,3.87,1.37),(0,0,4.53,1.24),
    (-.48,.09,5.34,1.13),(-.99,.21,6.12,1.01),(-1.07,.37,6.7,.99),
    (-.9,.5,7.23,1.04),(-.42,.58,7.84,.97),(.35,.75,8.52,.76),
    (.98,.86,9.12,.59),(1.21,.82,9.68,.54),(1.15,.6,10.95,.45)
],bark,14,.94,flute=.083)

# Open line over the water. Keep both attachment sockets at exactly 4.5 m.
sweep(big,'Fishing limb',[
    (0,-.08,4.5,1.12),(.03,-.92,4.5,.91),(.11,-1.63,4.58,.78),
    (.16,-2.34,4.61,.69),(.12,-2.85,4.56,.64),(0,-3.5,4.5,.59),
    (-.093,-4.06,4.47,.554),(-.11,-4.57,4.5,.52),(-.055,-5.42,4.61,.48),
    (.02,-6.07,4.62,.435),(.025,-6.36,4.56,.422),(0,-6.67,4.52,.512),
    (0,-7,4.5,.595),(0,-7.26,4.48,.527),(0,-7.46,4.46,.34),(0,-7.56,4.45,.13)
],warm,12,.98,flute=.034)
pivot('BranchMid',(0,-3.5,4.5),big)
pivot('BranchTip',(0,-7,4.5),big)

# Two low outriggers branch from the larger arches before reaching water.
sweep(big,'Forked prop',[
    (-2.4,-.97,2.75,.375),(-2.78,-1.43,2.61,.316),(-3.18,-1.94,2.46,.29),
    (-3.45,-2.43,2.17,.26),(-3.56,-2.86,1.68,.237),(-3.57,-3.17,1.02,.216),
    (-3.48,-3.45,.26,.204),(-3.44,-3.63,-.68,.189),(-3.57,-3.95,-1.85,.156),
    (-3.72,-4.3,-3,.125)],rust,7,water=True)
sweep(big,'Low prop',[
    (.36,-.18,2.24,.56),(.94,-.26,1.9,.491),(1.37,-.32,1.68,.393),
    (1.75,-.38,1.48,.33),(2.03,-.44,1.22,.305),(2.23,-.52,.81,.265),
    (2.34,-.63,.26,.235),(2.49,-.67,-.87,.214),(2.83,-.84,-1.95,.194),
    (3.07,-1.07,-3,.162)],warm,7,water=True)

def bough(tree,sections,tone=bark,n=9):
    return sweep(tree,'Crown bough',sections,tone,n,flute=.047)

bough(big,[(-.79,.24,6.28,.82),(-1.4,.15,6.99,.76),(-2,.09,7.39,.63),
           (-2.73,-.11,7.52,.53),(-3.54,-.28,7.7,.45),(-4.12,-.43,8.05,.38),
           (-4.42,-.51,8.56,.32),(-4.56,-.6,9.35,.28)],warm,10)
bough(big,[(-2.22,.02,7.39,.48),(-2.67,.58,7.89,.39),(-2.84,1.2,8.14,.33),
           (-3,1.9,8.34,.26),(-3.05,2.38,9.41,.23)],rust)
bough(big,[(-.8,.26,5.96,.78),(-.24,.12,6.52,.72),(.54,.03,6.85,.60),
           (1.45,-.19,6.97,.54),(2.33,-.44,7.25,.49),(3,-.56,7.78,.4),
           (3.53,-.62,8.56,.34),(4.14,-.76,9.31,.28)],bark,10)
bough(big,[(1.56,-.19,6.98,.43),(2.04,.38,7.51,.37),(2.54,1.36,7.91,.31),
           (3.36,2.16,8.3,.28),(3.6,2.54,9.13,.2)],rust)
bough(big,[(-.39,.6,7.68,.59),(-.81,.03,8.52,.51),(-1.42,-.33,9.14,.42),
           (-1.82,-.57,9.94,.33),(-1.98,-.67,10.99,.24)],warm)
bough(big,[(-.39,.6,7.86,.48),(-.52,1.6,8.1,.4),(-.39,2.64,8.7,.35),(-.28,3.06,9.74,.28)])

# The smaller tree has a wider, lower fork and a crown on each side.
for i,(a,d,z,h,r,dr) in enumerate([(-163,2.92,2.16,1.73,.36,.43),(-103,2.28,2.1,1.48,.32,-.38),
       (-30,3.12,2.53,2.05,.39,-.46),(64,2.48,1.98,1.32,.33,.31),(129,2.42,2.32,1.9,.36,-.37)]):
    prop(mid,'Young prop %02d'%i,(-.13,0,z),a,d,h,r,dr,2.1,[warm,bark,warm,rust,bark][i],.76)
sweep(mid,'Young bole',[
    (-.14,0,.95,.29),(-.15,.05,1.28,.65),(-.17,.09,1.79,.86),(-.15,.06,2.38,.82),
    (.04,.03,2.96,.7),(.43,0,3.55,.65),(.57,-.06,4.01,.61),(.54,-.17,4.45,.59),
    (.25,-.24,4.92,.54),(-.31,-.3,5.37,.48),(-.74,-.25,5.94,.39),(-.84,-.19,6.7,.27)
],bark,11,flute=.073)
bough(mid,[(.47,-.06,3.7,.49),(.94,.1,4.18,.41),(1.52,.17,4.4,.35),
           (1.96,.28,4.78,.29),(2.13,.36,5.52,.2)],warm)
bough(mid,[(.24,-.28,4.86,.39),(-.54,.01,5.03,.35),(-1.44,.23,5.11,.3),
           (-1.92,.28,5.6,.22),(-2,.28,6.29,.17)],rust)

# Scalloped crowns with broad flattened skirts and rounded sunlit domes.
def crown(owner, pos, size, tone, phase, lobes=5, count=20):
    rx,ry,rz=size
    verts,faces=[],[]
    for j,(z,rad) in enumerate([(-.91,.48),(-.64,.82),(-.23,.98),(.26,.94),(.69,.71),(.925,.4)]):
        for i in range(count):
            a=tau*i/count
            wave=cos(a*lobes+phase+.23*sin(2*a))
            w=rad*(1+.108*wave+.037*sin(3*a-phase)+.033*cos(2*a+phase))
            b=z+rad*(.075*sin(3*a+phase)+.08*wave*z+.055*cos(a+phase))
            verts.append((rx*(w*cos(a)+.12*z),ry*w*sin(a),rz*min(.98,b)))
            if j:
                k=(j-1)*count
                h=k+(i+1)%count
                faces.append((k+i,h,h+count,k+i+count))
    verts.extend([(0,0,-rz),(.12*rx,0,rz)])
    for i in range(count):
        t=(i+1)%count
        faces.extend([(6*count,t,i),(6*count+1,5*count+i,5*count+t)])
    mesh('Leaf cloud',verts,faces,green[tone],at=owner.location+Vector(pos),parent=owner,smooth=True)

crown(big,(-.4,2.68,9.71),(3.55,2.4,1.78),0,.3)
crown(big,(-3.34,1.68,9.63),(2.47,2.10,1.65),1,2.)
crown(big,(3.46,1.77,9.67),(2.71,2.14,1.63),2,1.4)
crown(big,(-4.34,-.67,9.44),(2.31,2.07,1.51),2,1.1)
crown(big,(4.03,-.79,9.04),(2.21,2.04,1.39),1,2.6)
crown(big,(-.43,-1.25,10.71),(3.12,2.26,1.66),2,.1)
crown(big,(-2.24,-.03,11.42),(2.82,2.52,1.58),3,2.8)
crown(big,(1.16,.53,11.05),(2.53,2.54,1.59),3,1.6)
crown(mid,(1.95,.34,5.69),(1.73,1.63,1.18),2,.8)
crown(mid,(-1.23,-.13,6.58),(2.35,2.05,1.42),3,2.)

# Small secondary lobes break up the edges of the larger foliage masses.
def lobe(tree,p,r,shade):
    ball('Leaf lobe',tree.location+Vector(p),r,green[shade],parent=tree,seg=10)
lobe(big,(-5.74,.38,9.95),(1.48,1.58,1.21),2)
lobe(big,(-3.28,-1.75,9.39),(1.57,1.45,1.19),1)
lobe(big,(2.21,-1.09,10.45),(1.79,1.51,1.32),3)
lobe(big,(5.36,-.44,9.77),(1.16,1.35,1.08),2)
lobe(big,(-.79,-.96,11.92),(1.96,1.81,1.08),3)
lobe(big,(-2.08,3.28,10.43),(1.61,1.72,1.24),2)
lobe(mid,(-2.52,.11,6.39),(1.37,1.42,1.09),2)
lobe(mid,(1.67,-.35,5.45),(1.23,1.04,.91),1)

# Old, healed branch cuts, with a raised bark rim and recessed warm heartwood.
def knot(tree,root,tip,r):
    base,end=Vector(root),Vector(tip)
    axis=(end-base).normalized()
    def section(f,rr):
        return (*(end+axis*(r*f)),r*rr)
    o=sweep(tree,'Branch scar',[(*base,r*1.48),section(-.72,1.06),section(-.27,.99),
        section(0,.87),section(.035,.68),section(-.025,.55),section(-.02,.3)],rust,10,flute=.035,axis=axis)
    o.data.materials.append(mat('#e6954d'))
    o.data.materials.append(mat('#bd5c2e'))
    for f in o.data.polygons:
        if 40<=f.index<60: f.material_index=1
        if f.index==61: f.material_index=2
knot(big,(-.78,.06,5.78),(-1.99,-1.24,6.34),.545)
knot(big,(-.86,.36,6.08),(-.05,1.72,6.54),.46)
knot(mid,(.36,-.08,3.48),(1.06,-.67,3.94),.321)

def arch(name,x,y,angle,width,high,r,tone):
    a=radians(angle)
    rows=[]
    for d,shift,z,th in [
        (-1,.3,-1.14,.66),(-.92,.09,-.47,.79),(-.91,0,.17,.81),
        (-.865,-.21,.49*high,.87),(-.74,-.44,.75*high,.94),
        (-.55,-.62,.91*high,1),(-.3,-.76,high,1.05),(.04,-.77,high*.97,1.1),
        (.36,-.66,.88*high,1.1),(.65,-.32,.67*high,.99),
        (.83,-.12,.41*high,.86),(.89,0,.17,.78),(.91,.17,-.49,.75),(.98,.45,-1.14,.59)]:
        rows.append((x+d*width*cos(a)-shift*.27*sin(a),y+d*width*sin(a)+shift*.27*cos(a),z,r*th))
    sweep(clump,name,rows,tone,8,1.02,True)

arch('Mooring arch',0,.02,-9,1.3705,1.2365,.265,warm)
arch('Back arch',-.06,.48,43,1.24,1.01,.216,bark)
arch('Cross arch',-.816,.12,74,1.28,.906,.206,rust)
tube('Iron socket', clump.location+Vector((-.08,-.29,1.17)),clump.location+Vector((-.08,-.51,1.17)),.197,.157,iron,clump,seg=12)
ring('Mooring ring',clump.location+Vector((-.08,-.684,.91)),.368,.087,steel,clump,rot=(90,0,0),seg=18)
ball('Shackle',clump.location+Vector((-.08,-.565,1.268)),(.12,.196,.128),iron,clump,seg=9)
assert tris() <= 10000
done('mangrove', limit=10000)
