from kit import *
from math import sin, cos, pi, acos

start()
skin = '#ffb582'
hair = '#26335f'
ink = '#391d24'
lemon = '#ffcf18'
marigold = '#ffad12'
cream = C.white
strap = '#352735'

hips = pivot('Hips', (0, 0, .518))
head = pivot('Head', (0, 0, .786), hips)

# A stack of elliptical sections, with optional shaping for hems and hair.
def ellipses(rows, n, shape=None):
    verts = []
    for j, (z, rx, ry, x, y) in enumerate(rows):
        for i in range(n):
            a = 2*pi*i/n
            point = (x+rx*sin(a), y-ry*cos(a), z)
            verts.append(shape(j, a, *point) if shape else point)
    return verts

def loft(name, rows, n, color, parent, shape=None, rot=(0,0,0)):
    return shell(name,ellipses(rows,n,shape),n,color,parent,rot)

def shell(name, verts, n, color, parent, rot=(0,0,0)):
    faces = [tuple(reversed(range(n)))]
    for k in range(0,len(verts)-n,n):
        for i in range(n):
            p, q = k+i, k+(i+1)%n
            faces.append((p,q,q+n,p+n))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    return mesh(name,verts,faces,color,parent=parent,rot=rot,smooth=True)

# Vary both the section and the tangent along a curved centre line.
def sections(points, radii, n, axis, depth):
    v = []
    for i, (p,r) in enumerate(zip(points,radii)):
        d = (Vector(points[min(i+1,len(points)-1)])-Vector(points[max(0,i-1)])).normalized()
        u = d.cross(Vector(axis)).normalized()
        w = d.cross(u)
        for k in range(n):
            a = 2*pi*k/n
            v.append(Vector(p)+r*(u*cos(a)+w*depth*sin(a)))
    return v

def sweep(name, points, radii, n, color, parent, axis=(0,1,0), depth=1):
    return shell(name,sections(points,radii,n,axis,depth),n,color,parent)

# Shallow domes embed in the supporting surface.
def dome(name, at, radii, color, parent, rot=(0,0,0), n=8):
    x,y,z=radii
    v=[(0,-y,0)]
    for f,d in [(.79,.68),(1,-.72)]:
        v.extend((f*x*cos(2*pi*i/n),-y*d,f*z*sin(2*pi*i/n)) for i in range(n))
    faces=[]
    for i in range(n):
        p,q=i+1,(i+1)%n+1
        faces.extend([(0,p,q),(p,p+n,q+n,q)])
    faces.append(tuple(range(n+1,2*n+1))[::-1])
    return mesh(name,v,faces,color,at,parent,rot,True)

loft('Neck',[(.69,.056,.05,0,0),(.738,.046,.045,0,0),(.8,.05,.05,0,0)],12,skin,hips)
loft('Cheeks',[
    (.766,.037,.045,0,-.035),(.778,.078,.079,0,-.032),
    (.806,.115,.109,0,-.023),(.843,.138,.133,0,-.012),
    (.886,.144,.142,0,-.004),(.942,.143,.14,0,0),
    (.984,.132,.129,0,0),(1.022,.101,.09,0,0),
    (1.043,.054,.052,0,0)],20,skin,head)

# An asymmetric hairline flows into a close-fitting cap at the nape.
def cap(j, a, x, y, z):
    t = (a+pi)%(2*pi)-pi
    if abs(t)<1.571:
        edge = ([.970,.959,.952,.944,.931,.906,.877,.87,.859]
                if t>=0 else [.970,.985,.991,.984,.963,.924,.884,.87,.859])
        h = edge[round(abs(t)*16/pi)]
    else:
        h = .859+.068*cos(t)
    base = acos((h-.92)/.15)
    r = base*[1,1.012,.96,.82,.63,.42,.22,.085][j]
    r -= max(0,-cos(t))*[0,0,.05,.08,.07,.04,.02,.005][j]
    f = [.855,.97,1,1.015,1.018,1.01,1,1][j]
    # Round out the swept fringe and soften the two edges of the part.
    if -.98 < t < 1.18:
        lobe = max(0,1-((t-.34)/.69)**2)+.6*max(0,1-((t+.69)/.35)**2)
        f += lobe*[0,.035,.065,.058,.035,0,0,0][j]
    return (.163*f*sin(r)*sin(a),.012-.166*f*sin(r)*cos(a),.92+.15*cos(r))

loft('Chestnut sweep',[(0,1,1,0,0)]*8,32,hair,head,cap)
for s, suffix in [(1,'L'),(-1,'R')]:
    ball('Ear'+suffix,(s*.141,-.008,.862),(.032,.025,.036),skin,head,seg=9)
    # Low bunches with a gold band and an upward flick.
    def strand(label, rows, n=9, color=hair):
        sweep(label+suffix,[(s*x,y,z) for x,y,z,r in rows],
              [r for x,y,z,r in rows],n,color,head)
    strand('Pigtail',[(.106,.075,.899,.031),(.139,.087,.86,.042),
             (.153,.093,.807,.036),(.177,.09,.751,.029),
             (.212,.08,.707,.023),(.248,.064,.689,.015)])
    strand('Tie',[(.231,.071,.696,.019),(.236,.069,.692,.022),
                  (.25,.063,.688,.022),(.254,.061,.688,.018)],8,marigold)
    strand('Curl',[(.247,.063,.688,.014),(.266,.055,.686,.028),
              (.288,.047,.691,.026),(.303,.04,.708,.015),(.32,.034,.731,.002)],8)
    ball('Eye'+suffix,(s*.058,-.133,.886),(.021,.011,.029),ink,head,
         rot=(0,0,s*23),seg=10)
    dome('Catchlight'+suffix,(s*.058-.004,-.142-s*.002,.895),
         (.0065,.003,.0065),cream,head,(0,0,s*23),6)
    dome('Blush'+suffix,(s*.086,-.114,.848),(.023,.002,.011),'#ff8872',
         head,(12,0,s*42))
    strand('Brow',[(.032,-.141,.936,.003),(.042,-.139,.936,.0065),
            (.059,-.132,.931,.006),(.076,-.122,.924,.0045),
            (.084,-.115,.92,.001)],6,ink)

dome('Button nose',(0,-.144,.855),(.014,.012,.011),skin,head)
sweep('Smile',[(-.024,-.138,.828),(-.013,-.139,.821),(0,-.139,.819),
               (.011,-.139,.821),(.022,-.138,.825)],
               [.0015,.004,.0045,.004,.0015],6,'#9c4140',head)

# Gathered sundress. The folds grow deeper going down towards the hem.
def folds(j,a,x,y,z):
    f = [1,1,1,.83,.46,.15,0][j]
    k = f*cos(7*a)
    return x*(1+.031*k),y*(1+.048*k),z-.003*k

skirt = ellipses([
    (.294,.183,.14,0,0),(.29,.194,.15,0,0),(.304,.196,.155,0,0),
    (.358,.176,.138,0,0),(.428,.144,.109,0,0),(.49,.115,.089,0,0),
    (.526,.105,.08,0,0)],28,folds)
bodice = ellipses([
    (.563,.105,.08,0,0),(.61,.112,.083,0,0),
    (.663,.123,.087,0,0),(.697,.121,.079,0,0),
    (.72,.079,.06,0,0),(.728,.044,.043,0,0)],14)

# Join two skirt panels per bodice panel at one shared waistline.
def panels(n, count, offset):
    for j in range(count-1):
        for i in range(n):
            p = offset+j*n+i
            q = offset+j*n+(i+1)%n
            yield (p,q,q+n,p+n)

base = len(skirt)
dress_faces = [tuple(reversed(range(28)))]
dress_faces.extend(panels(28,7,0))
for i in range(14):
    j=(i+1)%14
    a,b,c=base-28+2*i,base-27+2*i,base-28+2*j
    dress_faces.extend([(a,b,base+i),(b,base+j,base+i),(b,c,base+j)])
dress_faces.extend(panels(14,6,base))
dress_faces.append(tuple(range(base+len(bodice)-14,base+len(bodice))))
mesh('Sunray dress',skirt+bodice,dress_faces,lemon,parent=hips,smooth=True)

for s, side in [(1,'L'),(-1,'R')]:
    arm = pivot('Arm'+side,(s*.119,0,.68),hips)
    fore = pivot('Fore'+side,(s*.173,-.003,.539),arm)
    leg = pivot('Leg'+side,(s*.071,0,.472))
    def part(name,parent,rows,n=10,color=skin):
        loft(name+side,[(z,r,d,x*s,y) for z,r,d,x,y in rows],n,color,parent)
    part('Sleeve',arm,[
        (.625,.038,.044,.14,0),(.635,.047,.049,.14,0),
        (.664,.048,.055,.133,0),(.696,.04,.048,.121,0),
        (.712,.024,.033,.11,0),(.715,.011,.014,.104,0)],10,lemon)
    part('Upper arm',arm,[(.518,.016,.018,.18,-.006),
        (.53,.029,.03,.176,-.004),(.555,.032,.033,.167,-.001),
        (.649,.036,.036,.134,0)],9)
    part('Forearm',fore,[(.338,.013,.019,.227,-.046),(.348,.024,.029,.229,-.042),
        (.38,.029,.035,.226,-.034),(.408,.023,.024,.217,-.028),
        (.491,.031,.032,.19,-.012),(.54,.031,.032,.172,-.003),
        (.555,.022,.021,.168,0)],9)
    ball('Thumb'+side,(s*.214,-.061,.38),(.015,.017,.024),skin,fore,
         rot=(-22,s*12,0),seg=7)
    part('Shin',leg,[(.036,.03,.03,.1,0),(.084,.031,.031,.099,0),
        (.173,.04,.042,.092,.005),(.247,.04,.042,.086,-.004),
        (.31,.046,.048,.081,0),(.469,.053,.055,.071,0)],10)
    part('Foot',leg,[(.016,.042,.072,.101,-.031),(.038,.044,.075,.101,-.031),
        (.055,.04,.065,.101,-.023),(.079,.03,.036,.099,-.002)],10)
    part('Sole',leg,[(0,.044,.076,.101,-.03),(.006,.049,.083,.101,-.03),
        (.021,.049,.083,.101,-.03),(.025,.044,.078,.101,-.03)],12,cream)
    part('Ankle strap',leg,[(.059,.037,.046,.1,-.004),(.081,.035,.039,.099,0),
        (.086,.032,.035,.099,0)],10,cream)
    # White leather band wraps right over the instep, leaving toes visible.
    v=[]
    for y,h in [(-.082,.06),(-.064,.068),(-.042,.069)]:
        for i in range(7):
            a=i*pi/6
            v.append((s*(.101+.045*cos(a)),y,.017+(h-.017)*sin(a)))
    mesh('Sandal'+side,v,[(i,i+1,i+8,i+7) for i in range(14) if i%7!=6],
         cream,parent=leg,smooth=True,thick=.005)
    dome('Collar'+side,(s*.036,-.068,.701),(.036,.011,.034),cream,
         hips,(-31,0,s*19),10)

# Compact camera at waist height.
camera = pivot('Camera',(0,-.122,.535),hips)
box('Camera body',(0,-.122,.535),(.183,.063,.11),C.black,camera,bevel=.016)
loft('Finder',[(.586,.043,.029,0,-.121),(.605,.035,.026,0,-.121),
               (.608,.032,.022,0,-.121)],8,C.black,camera)
box('Flash',(.061,-.154,.564),(.035,.008,.016),cream,camera,bevel=0)
tube('Shutter',(-.057,-.126,.586),(-.057,-.126,.599),.012,color=C.metal,parent=camera,seg=10)
# Stepped lens with a silver trim and recessed blue glass.
profile = [(.047,0),(.047,.026),(.043,.034),(.043,.041),
           (.036,.044),(.026,.046),(.023,.05),(.012,.053)]
lens = lathe('Lens',(0,-.15,.532),profile,'#141828',camera,seg=14,rot=(90,0,0))
lens.data.materials.append(mat('#b4c8d3'))
lens.data.materials.append(mat('#245c88'))
for face in lens.data.polygons:
    face.material_index = 2 if face.center.z>.046 else 1 if .034<face.center.z<.044 else 0
dome('Reflection',(-.009,-.202,.542),(.009,.003,.007),'#a7ecff',camera,n=6)
# The neck stays fixed while the strap follows the camera to her face.
# Blend Raise from 0 to 1 as Camera travels (0, -.082, .314) in Blender.
def strap_vertices(raised):
    front = ([(.088,-.201,.867),(.101,-.194,.837),(.107,-.16,.784),
              (.094,-.125,.75),(.079,-.084,.734)] if raised else
             [(.088,-.119,.553),(.093,-.108,.584),(.087,-.089,.622),
              (.083,-.074,.667),(.077,-.064,.701)])
    half = front + [(.066,-.046,.722),(.057,-.012,.731),(.058,.035,.722),
                    (.047,.07,.696),(.028,.081,.688)]
    points = half + [(0,.086,.684)] + [(-x,y,z) for x,y,z in reversed(half)]
    # Maintain a consistent flat cross section around the back of the neck.
    v=[]
    for i,p in enumerate(points):
        a = min(1,max(0,(i-6)/8))*pi
        axis = Vector((cos(a),sin(a),0))
        d=(Vector(points[min(i+1,len(points)-1)])-Vector(points[max(i-1,0)])).normalized()
        w = axis-d.dot(axis)*d
        w.normalize()
        u=w.cross(d)
        for k in range(4):
            v.append(Vector(p)+.005*u*(1 if k in (0,3) else -1)+.009*w*(1 if k<2 else -1))
    return v

band = shell('Neck strap',strap_vertices(False),4,strap,hips)
band.shape_key_add(name='Basis')
raise_key = band.shape_key_add(name='Raise')
raise_key.value = 0.0
for v, target in zip(raise_key.data,strap_vertices(True)):
    v.co = target

assert tris() <= 5000
done('kid_nico', limit=5000)
