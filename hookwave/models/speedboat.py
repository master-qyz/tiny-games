from kit import *

start()
white = C.white
red = '#f32c37'
gold = '#ffbf16'
lining = '#c5deec'
sole = '#7eb3ca'
timber = '#ed9a48'
ink = '#202f48'
drive = '#3a5069'

# Stations along the starboard gunwale, from the stem to the transom.
# x, y, inward offset direction, rise, forward rake correction at the waterline
stations = [
    (0,    -2.400,  0,     1,    .265, .444),
    (.103, -2.365, -.54,  .82,   .248, .424),
    (.269, -2.232, -.77,  .63,   .210, .374),
    (.474, -1.995, -.85,  .51,   .161, .297),
    (.667, -1.666, -.92,  .375,  .104, .215),
    (.807, -1.306, -.956, .269,  .060, .146),
    (.875, -1.045, -.977, .187,  .039, .108),
    (.923,  -.706, -.993, .105,  .018, .066),
    (.945,  -.313, -1,    .032,  .004, .033),
    (.950,   .135, -1,    0,     0,    .013),
    (.944,   .852, -1,   -.021,  0,    0),
    (.923,  1.398, -.998,-.053,  0,   -.015),
    (.914,  1.530, -.992,-.124,  0,   -.030),
    (.871,  1.643, -.81, -.59,   0,   -.035),
    (.781,  1.722, -.46, -.888,  0,   -.035),
    (.662,  1.750,  0,   -1,     0,   -.035),
    (0,     1.750,  0,   -1,     0,   -.035)
]
# Sweep one continuous section around the hull. Paint changes share vertices.
verts, faces, paint = [], [], []
def face(f, color):
    faces.append(tuple(f))
    paint.append(color)

def section(h, inset, narrow, rake, lift, color, begin=0):
    side = []
    for x,y,nx,ny,rise,sweep in stations[begin:]:
        px = (x + inset*nx) * narrow
        py = y + inset*ny + sweep*rake
        side.append((px,py,h + rise*lift))
    row = side + [(-x,y,z) for x,y,z in side[-2:None if begin else 0:-1]]
    start_index = len(verts)
    verts.extend(row)
    indices = list(range(start_index, len(verts)))
    if start_index:
        prev = rows[-1]
        if begin and len(prev) != len(indices):
            prev = prev[begin:-begin+1]
        for i in range(0 if begin else -1, len(indices)-1):
            face([prev[i],prev[i+1],indices[i+1],indices[i]],color)
    rows.append(indices)
    return indices

rows=[]
chine = section(-.146, .042, .72, 1.53, .38, white)
section(-.134, .037, .770, 1.44, .41, white)
section(-.110, .032, .798, 1.37, .44, white)
section(-.054, .022, .861, 1.18, .51, white)
section( .052, .019, .910,  .88, .66, white)
section( .140, .018, .939,  .63, .80, white)
section( .240, .018, .961,  .41, .91, gold)
section( .363, .018, .997,  .147,.98, red)
section( .373, .018, 1,     .129,.98, white)
section( .382, .006, 1,     .105,.99, white)
section( .403, 0,    1,     .065,1,   white)
section( .472, 0,    1,     0,   1,   white)
section( .492, .009, 1,     0,   1,   white)
section( .500, .029, 1,     0,   1,   white)
section( .500, .107, 1,     0,   1,   white)
section( .493, .126, 1,     0,   1,   white)
section( .474, .133, 1,     0,   1,   white)
shelf = section(.441, .133, 1, .04, 0, lining)
bow = 6
# At platform level the raked stem has receded aft of the top lip.
for i,(x,y) in enumerate([(0,-2.04),(.078,-2.02),(.19,-1.923),
                          (.344,-1.774),(.507,-1.547),(.66,-1.258)]):
    verts[shelf[i]] = (x,y,.441)
    verts[shelf[-i]] = (-x,y,.441)
section(.138, .136, .91, .74, 0, lining, bow)
section(.077, .149, .88, .84, 0, lining, bow)
floor = section(.050, .181, .87, .86, 0, lining, bow)
face(floor,sole)
# Flat casting deck. Its aft edge and riser close off the footwell.
edge = shelf[-bow:] + shelf[:bow+1]
pad=[]
for i in edge:
    x,y,z = verts[i]
    pad.append(len(verts))
    verts.append((x*.805, -1.43+(y+1.43)*.786, z))
for i in range(-1,len(edge)-1):
    face([edge[i],edge[i+1],pad[i+1],pad[i]], white)
face(pad,sole)
for a,b in zip(rows[-4:-1],rows[-3:]):
    left,right = (a[-bow],a[bow]) if a is shelf else (a[-1],a[0])
    face([left,right,b[0],b[-1]], white)
# Shallow V running surface, blended to the stem and flat at the stern.
keel=[chine[0]]
for i in range(1,16):
    x,y,z=verts[chine[i]]
    keel.append(len(verts))
    verts.append((0,y,z-.134*x/.68 + .033*max(0,y-0.4)))
keel.append(chine[16])
for i in range(16):
    for s in (1,-1):
        ids=[chine[s*i],chine[s*(i+1)],keel[i+1],keel[i]]
        face(dict.fromkeys(ids),'#d6e4f2')

shell=mesh('Fibreglass hull',verts,faces,white,smooth=True)
colors=list(dict.fromkeys(paint))
for c in colors[1:]:
    shell.data.materials.append(mat(c))
for p,c in zip(shell.data.polygons,paint):
    p.material_index=colors.index(c)
    if len(p.vertices)>4 or abs(p.normal.z)>.999 or (p.center.y < -.85 and p.normal.y>.95):
        p.use_smooth=False

# Two broad, radiused thwarts, seated on moulded feet.
for label,y,width in [('Forward',-.415,1.555),('Aft',.853,1.555)]:
    for side in (-1,1):
        foot=box(label+' pedestal',(side*.56,y,.147),(.193,.312,.198),white,bevel=.014)
        foot.modifiers[0].segments=1
    box(label+' seat',(0,y,.284),(width,.380,.094),timber,bevel=.036)

# Rounded rectangular sections for the outboard casing and its lower unit.
def casting(name,profiles,finish,steps=3,parent=None):
    vs,fs,ids=[],[],[]
    n=4*(steps+1)
    for i,(h,y,w,d,r,slope,col) in enumerate(profiles):
        for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for j in range(steps+1):
                a=(k+j/steps)*math.pi/2
                xx=sx*(w/2-r)+r*math.cos(a)
                yy=sy*(d/2-r)+r*math.sin(a)
                vs.append((xx,y+yy,h+yy*slope))
        if i:
            for j in range(n):
                a=(i-1)*n+j
                b=(i-1)*n+(j+1)%n
                fs.append((a,b,b+n,a+n))
                ids.append(col)
    fs.extend([tuple(range(n))[::-1],tuple(range(len(vs)-n,len(vs)))])
    ids.extend([profiles[0][-1],profiles[-1][-1]])
    colors=list(dict.fromkeys(ids))
    ob=mesh(name,vs,fs,colors[0],parent=parent,smooth=True,rough=finish)
    for c in colors[1:]:
        ob.data.materials.append(mat(c,rough=finish))
    for p,c in zip(ob.data.polygons,ids):
        p.material_index=colors.index(c)
        if len(p.vertices)==n:p.use_smooth=False
    return ob

box('Transom clamp',(0,1.710,.340),(.46,.179,.348),drive,bevel=.023)
box('Saddle liner',(0,1.627,.423),(.453,.104,.174),ink,bevel=.025)
tube('Swivel socket',(0,1.856,.170),(0,1.856,.470),.102,color=ink,seg=16)
motor=pivot('Motor',(0,1.856,.380))
cowl=casting('Cowling',[
    (.518,2.083,.387,.365,.097,0,ink),
    (.543,2.073,.479,.468,.125,0,ink),
    (.589,2.060,.602,.621,.164,.024,ink),
    (.620,2.054,.644,.664,.174,.04,ink),
    (.647,2.052,.655,.681,.174,.04,red),
    (.701,2.052,.666,.686,.175,.04,white),
    (.728,2.052,.675,.691,.175,.04,red),
    (.862,2.052,.678,.696,.181,.063,red),
    (.964,2.060,.651,.667,.181,.083,red),
    (1.046,2.086,.601,.589,.172,.075,red),
    (1.103,2.099,.528,.479,.16,.045,red),
    (1.128,2.103,.417,.357,.14,.033,red),
    (1.135,2.103,.331,.274,.117,.033,red)
],.32,4,motor)
# Wrap the dark air intake around the two aft corners of the motor.
for p in cowl.data.polygons:
    if .86 < p.center.z < 1 and p.center.y>2.25:
        p.material_index=0

# Short tiller above the transom, with room for the driver on the aft bench.
box('Tiller boss',(.146,1.797,.618),(.131,.147,.096),drive,motor,bevel=.032)
tube('Tiller',(.146,1.756,.617),(.146,1.443,.699),.037,.031,drive,motor)
lathe('Grip',(.146,1.455,.696),[(.044,0),(.053,.015),(.049,.186),
      (.052,.204),(.043,.220)],ink,motor,seg=12,rot=(75,0,0))
casting('Drive leg',[
    (-.538,2.198,.029,.102,.013,0,drive),
    (-.492,2.170,.047,.161,.022,0,drive),
    (-.342,2.101,.090,.257,.042,0,drive),
    (-.108,2.081,.148,.291,.072,0,drive),
    (.092,2.057,.164,.334,.078,0,drive),
    (.319,2.046,.224,.430,.105,0,drive),
    (.531,2.055,.296,.397,.125,0,ink)
],.55,2,motor)
box('Foil',(0,2.103,-.062),(.338,.482,.035),ink,motor,bevel=.014)
lathe('Gearbox',(0,2.079,-.317),[(.023,-.213),(.065,-.170),(.096,-.083),(.099,.059),(.074,.157)],drive,motor,seg=12,rot=(-90,0,0))
lathe('Prop hub',(0,2.292,-.317),[(.066,-.062),(.074,.024),(.062,.064),(.033,.084)],gold,motor,seg=10,rot=(-90,0,0))
for k in range(3):
    a=120*k+40
    ball('Prop blade',(.123*math.sin(math.radians(a)),2.298,-.317+.123*math.cos(math.radians(a))),
         (.063,.020,.099),gold,motor,rot=(0,a+20,22),seg=8)

done('speedboat', limit=4000)
