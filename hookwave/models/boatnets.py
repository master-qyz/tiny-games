from kit import *
from math import sin, cos, pi, radians

start()
Z = .45
X = 1.38
A, B, R = .406, .706, .044
N = 10
silver = mat('#c1cfdb', rough=.32, metal=.42)
steel = mat('#788da5', rough=.4, metal=.38)
slate = mat('#405675', rough=.38, metal=.28)
brass = mat('#ffb330', rough=.38, metal=.22)
green = mat('#16ad58')
wrap = mat('#48ca51')
blue = mat('#238ede', rough=.32)
deep = mat('#2264a2', rough=.35)
pearl = mat('#bad8e9', rough=.36)
belly = mat('#fafff4', rough=.38)
eye = mat('#102449', rough=.28)

# Space knots by arc length, keeping the two sets of diagonals symmetric.
angles = [i*2*pi/800 for i in range(801)]
arc = [0.]
for u,v in zip(angles,angles[1:]):
    arc.append(arc[-1]+math.hypot(A*(cos(v)-cos(u)),B*(sin(v)-sin(u))))
def angle(t):
    dist = (t % N)*arc[-1]/N
    i = next(j for j in range(1,len(arc)) if arc[j]>=dist)
    return angles[i-1]+(angles[i]-angles[i-1])*(dist-arc[i-1])/(arc[i]-arc[i-1])

def strips(name, sections, color, parent, loop=False, caps=False):
    # Each section is a list of points running around the strand.
    m, n = len(sections), len(sections[0])
    faces = []
    for i in range(m if loop else m-1):
        j = (i+1)%m
        for h in range(n):
            k = (h+1)%n
            faces.append((i*n+h,i*n+k,j*n+k,j*n+h))
    if caps:
        faces.extend([tuple(range(n)),tuple(range((m-1)*n,m*n))])
    return mesh(name,[p for row in sections for p in row],faces,color,parent=parent,smooth=True)

def frame(s,root):
    def section(a,r):
        cx,cy = X+A*cos(a), B*sin(a)
        nx,ny = B*cos(a), A*sin(a)
        length = math.hypot(nx,ny)
        return [(s*(cx+nx/length*r*cos(b)),cy+ny/length*r*cos(b), Z+r*sin(b))
                for b in (i*pi/4 for i in range(8))]
    strips('Silver hoop',[section(i*pi/20,R) for i in range(40)],silver,root,True)
    for j in range(N):
        strips('Lashing',[section(angle(j+.5+d),r) for d,r in
               [(-.114,.039),(-.093,.056),(.093,.056),(.114,.039)]],wrap,root)
    def rod(name,p,q,r,c,seg=8):
        part=tube(name,(s*p[0],p[1],Z),(s*q[0],q[1],Z),r,color=c,parent=root,seg=seg)
        for face in part.data.polygons:
            if len(face.vertices)>4: face.use_smooth=False
    rod('Hinge pin',(.75,-.289),(.75,.289),.055,slate,12)
    for d in (-1,1):
        rod('Knuckle',(.75,d*.204),(.75,d*.342),.073,steel,12)
        rod('End cap',(.75,d*.337),(.75,d*.374),.057,brass)
        rod('Arm',(.75,d*.299),(1.018,d*.299),.042,steel)
        rod('Socket',(.942,d*.299),(1.004,d*.299),.054,slate)
        rod('Ferrule',(.927,d*.299),(.956,d*.299),.055,brass)

def cord(path,root,r=.024):
    rows=[]
    for j,p in enumerate(path):
        t=(path[min(j+1,len(path)-1)]-path[max(0,j-1)]).normalized()
        if j==0:
            v=t.orthogonal().normalized()
        else:
            v=(v-t*v.dot(t)).normalized()
        w=t.cross(v)
        rows.append([p+r*(v*cos(k*2*pi/5)+w*sin(k*2*pi/5)) for k in range(5)])
    strips('Net cord',rows,green,root)

def netting(s,root):
    # Intersect at shared knots and gather into a short keel at the bottom.
    levels=[(A,B,0),(.388,.688,.158),(.347,.587,.305),
            (.279,.514,.438),(.19,.381,.539)]
    def knot(level,t):
        a=angle(t)
        x,y,d=levels[level]
        return Vector((s*(X+x*cos(a)),y*sin(a),Z-d))
    # Pair diagonals at the bottom. The center five knots form a curved seam.
    for j in range(-2,3):
        middle = Vector((s*X,.143*j,Z-.5762+.006*j*j))
        for d in (-1,1):
            def strand(t,hand):
                return [knot(i,t+(5-i)*hand/2) for i in range(5)]
            strand_a = strand(j,d)
            strand_b = strand(5-j,-d)
            if j*d == 2:
                # The last two diagonals meet at the tip of the bowl.
                cord(strand_a+strand_b[-2::-1],root)
                cord([strand_a[-1], middle],root)
            else:
                cord(strand_a+[middle]+strand_b[::-1],root)

def sardine(parent,at,yaw,tilt,roll,size):
    from mathutils import Euler
    turn=Euler([radians(v) for v in (roll,tilt,yaw)]).to_matrix()
    def point(x,y,z):
        return Vector(at)+turn@Vector((x*size,y*size,z*size))
    # Nose points along local X. The back, flank and belly share one surface.
    outline=[(-.176,.015,.02),(-.087,.055,.074),(.032,.081,.106),
             (.117,.072,.09),(.169,.044,.053),(.186,.012,.012)]
    profile_angles = [radians(a) for a in (0,60,90,135,180,225,270,300)]
    body=strips('Sardine',[[point(x,w*sin(a),h*cos(a))
                           for a in profile_angles] for x,w,h in outline],pearl,parent,caps=True)
    body.data.materials.append(blue)
    body.data.materials.append(belly)
    for p in body.data.polygons:
        if p.index<40: p.material_index=[1,0,0,2,2,0,0,1][p.index%8]
    def fin(name,profile,half,c):
        n=len(profile)
        pts=[point(x,y,z) for y in (-half,half) for x,z in profile]
        sides=[(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
        mesh(name,pts,sides+[tuple(range(n)),tuple(range(n,2*n))],c,parent=parent)
    fin('Forked tail',[(-.132,.004),(-.266,.091),(-.287,.083),(-.231,.004),
                       (-.287,-.079),(-.266,-.087)],.017,blue)
    fin('Dorsal',[(-.078,.072),(-.096,.14),(-.069,.14),(.015,.085)],.013,deep)
    for d in (-1,1):
        pts=[]
        for r,h in [(.04,-.006),(.032,.005),(.022,.009)]:
            for i in range(8):
                x=.114+r*cos(i*pi/4)
                z=.011+r*sin(i*pi/4)
                y=.072-max(0,x-.117)*.54+max(0,.117-x)*.105
                y-=abs(z)*(.22 if z>0 else .34)
                pts.append(point(x,d*(y+h),z))
        pts.append(point(.114,d*.085,.011))
        rim=[(t+k,t+(k+1)%8,t+(k+1)%8+8,t+k+8) for t in (0,8) for k in range(8)]
        pupil=[(16+k,16+(k+1)%8,24) for k in range(8)]
        iris=mesh('Eye',pts,rim+pupil,belly,parent=parent)
        if iris.data.polygons[-1].normal.dot(turn@Vector((0,d,0))) < 0:
            iris.data.flip_normals()
        iris.data.materials.append(eye)
        for face in iris.data.polygons:
            if face.index>=16: face.material_index=1

def catch(s,root,label):
    fish=pivot('Fish'+label,(s*X,0,.06),root)
    for dx,y,z,yaw,tilt,roll,scale in [
        (-.091,-.049,.004,96,4,27,1.04),(.091,.052,.004,-85,4,26,1.04),
        (-.149,.041,.171,86,-5,-51,1.21),
        (.135,-.059,.165,-91,-6,46,1.23),
        (-.048,-.03,.327,-83,-6,68,1.35)]:
        sardine(fish,(s*(X+dx),y,z),yaw if s>0 else 180-yaw,tilt,s*roll,scale)

    return fish

def batch(root,name):
    # Keep just one fixed mesh per pivot for the game renderer.
    parts=[o for o in root.children if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    combined=parts[0]
    combined.name=combined.data.name=name
    # Put the vertices in hinge or catch space, leaving mesh nodes at identity.
    combined.data.transform(root.matrix_world.inverted() @ combined.matrix_world)
    from mathutils import Matrix
    combined.matrix_parent_inverse=Matrix.Identity(4)
    combined.matrix_basis=Matrix.Identity(4)

for side,label in [(-1,'L'),(1,'R')]:
    net=pivot('Net'+label,(side*.75,0,Z))
    frame(side,net)
    netting(side,net)
    fish=catch(side,net,label)
    batch(fish,'Sardines '+label)
    batch(net,'Dip net '+label)

done('boatnets', limit=7000)
