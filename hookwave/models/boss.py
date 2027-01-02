from kit import *
from math import sin, cos, pi, radians
from mathutils import Matrix
start()
V = Vector
TAU=2*pi
skin='#ffab75'
blush='#ff8452'
ink='#201926'
hair='#db501d'
navy='#233964'
denim='#304f88'
linen='#fff8e7'
leather='#9b431c'
sole='#64351f'
honey='#ffc44c'
brass='#ffbd30'
cherry='#ef3343'
oak='#ad582c'
maple='#df8d48'
fur='#ff9526'
tabby='#ce4818'
cream='#fff1cf'

# Ring lofts. A row may close down to a single point at either end.
def loft(name, rows, color, p=None, bands=None, smooth=True):
    verts=[]; faces=[]; paint=[]
    for j,row in enumerate(rows):
        b=len(verts); verts.extend(row)
        if not j: continue
        m=len(rows[j-1]); n=len(row); a=b-m
        for i in range(max(m,n)):
            face=(a+i%m,a+(i+1)%m,b+(i+1)%n,b+i%n)
            faces.append(tuple(dict.fromkeys(face)))
            paint.append(bands(j-1,i) if bands else color)
    if len(rows[0])>1:
        faces.append(tuple(reversed(range(len(rows[0]))))); paint.append(color)
    if len(rows[-1])>1:
        faces.append(tuple(range(b,len(verts)))); paint.append(color)
    obj=mesh(name,verts,faces,color,parent=p,smooth=smooth)
    colors=[color]
    for f,c in zip(obj.data.polygons,paint):
        if c not in colors:
            obj.data.materials.append(mat(c)); colors.append(c)
        f.material_index=colors.index(c)
    return obj

def oval(c,u,v,n):
    return [V(c)+V(u)*sin(TAU*i/n)-V(v)*cos(TAU*i/n) for i in range(n)] if V(u).length else [V(c)]

def tiers(name,sections,color,p,n=12,bands=None,xf=lambda a:V(a)):
    return loft(name,[[xf(v) for v in oval((x,y,z),(w,0,0),(0,d,0),n)]
                       for x,y,z,w,d in sections],color,p,bands)

def sweep(name,sections,color,p,n=8,ref=(1,0,0),bands=None):
    rows=[]
    for i,(pos,r,*depth) in enumerate(sections):
        t=(V(sections[min(len(sections)-1,i+1)][0])-V(sections[max(i-1,0)][0])).normalized()
        v=t.cross(V(ref)).normalized(); u=v.cross(t)
        rows.append(oval(pos,u*r,v*(depth[0] if depth else r),n))
    return loft(name,rows,color,p,bands)

def egg(name,c,r,color,p,n=10,k=6,rot=(0,0,0)):
    M=Matrix.Rotation(radians(rot[2]),3,'Z')@Matrix.Rotation(radians(rot[1]),3,'Y')@Matrix.Rotation(radians(rot[0]),3,'X')
    x,y,z=r
    return loft(name,[[V(c)+M@q for q in oval((0,0,-z*cos(pi*j/k)),(x*sin(pi*j/k) if j<k else 0,0,0),(0,y*sin(pi*j/k),0),n)] for j in range(k+1)],color,p)

def plank(name,a,b,w,d,c,bevel=0):
    delta=V(b)-V(a)
    return box(name,(V(a)+V(b))/2,(w,d,delta.length),c,rot=(math.degrees(math.atan2(-delta.y,delta.z)),0,0),bevel=bevel)

# Hinge near the lap keeps the tabby above the knees when he sits up.
chest=pivot('Chest',(0,-.39,.46))
head=pivot('Head',(0,.224,.914),chest)
arms={s:pivot('ArmL' if s>0 else 'ArmR',(.327*s,.115,.848),chest) for s in [-1,1]}
shut=pivot('EyesShut',(0,.035,1.206),head)
awake=pivot('EyesOpen',(0,.035,1.206),head)
cat=pivot('Cat',(0,-.251,.843),head)

# The sling wraps down over the short foot rest.
rail=[(-.816,.176),(-.505,.392),(-.425,.40),(-.015,.331),(.151,.338),(.394,.6),(.709,1.144)]
ws=.416
rows=[]
for j,(y,z) in enumerate(rail):
    for side in (1,-1):
        rows.append([(ws*(i/4.5-1),y,z+.013*side) for i in range(10)])
f=[];cols=[]
for j in range(0,len(rows),2):
    for i in range(9):
        a=j*10+i
        if j+2<len(rows):
            f.extend([(a,a+1,a+21,a+20),(a+10,a+30,a+31,a+11)])
            cols.extend([i%2]*2)
        if j==0 or j==len(rows)-2:
            f.append((a,a+10,a+11,a+1));cols.append(i%2)
    if j+2<len(rows):
        for a in [j*10,j*10+9]:
            f.append((a,a+20,a+30,a+10));cols.append(0)
fabric=mesh('Candy stripe canvas',sum(rows,[]),f,cherry)
fabric.data.materials.append(mat(linen))
for poly,index in zip(fabric.data.polygons,cols):poly.material_index=index
for s in [-1,1]:
    def bar(name,x,a,b,w=.055,d=.057,c=maple,bev=0):
        plank(name,(s*x,*a),(s*x,*b),w,d,c,bev)
    bar('Recliner stile',.442,(-.015,.217),(.741,1.144),.06,.06,maple)
    bar('Folding leg',.492,(-.552,.0263),(.42,.635),.052,.062,oak)
    bar('Rear leg',.442,(.601,.0301),(-.535,.382),.055,.063,maple)
    bar('Seat rail',.435,(-.511,.371),(.163,.312),.061,.062,oak)
    bar('Foot rail',.435,(-.841,.153),(-.49,.376),.059,.065,maple)
    bar('Arm support',.483,(-.356,.285),(-.244,.61),.05,.055,oak)
    outline=[(-.04,-.403),(.04,-.403),(.068,-.377),(.068,.433),(.04,.46),(-.04,.46),(-.068,.433),(-.068,-.377)]
    loft('Arm rest',[[V((s*.49+x,y,z+.046*y)) for x,y in outline] for z in (.601,.654)], maple,smooth=False)
    for y,z in [(-.188,.257),(.28,.55)]:
        tube('Brass hinge',(s*.50,y,z),(s*.532,y,z),.03,color=brass,seg=8)
for y,z,r in [(.71,1.148,.041),(-.815,.173,.037),(.484,.067,.027),(-.472,.078,.027)]:
    tube('Wooden crossbar',(-.473,y,z),(.473,y,z),r,color=oak,seg=10)

# Trouser legs, bare shins and sandals
for s in [-1,1]:
    def leg(name,sections,c,n=10,bands=None):
        return sweep(name,[((s*x,y,z),a,b) for x,y,z,a,b in sections],c,None,n,bands=bands)
    leg('Bloomers',[(.166,.018,.53,.06,.07),(.17,-.132,.551,.212,.174),
        (.207,-.352,.583,.21,.183),(.22,-.521,.575,.19,.164),(.221,-.545,.57,.184,.162),
        (.221,-.553,.562,.139,.122)],navy,12,lambda j,i:denim if j==3 else navy)
    leg('Knee',[(.218,-.45,.573,.106,.115),(.221,-.51,.563,.144,.135),
        (.225,-.574,.545,.141,.133),(.23,-.657,.483,.126,.119),(.238,-.744,.378,.105,.102),
        (.241,-.778,.338,.078,.072)],skin,12)
    # Local heel-to-toe axis, tipped up slightly and splayed out
    M=Matrix.Rotation(radians(16*s),3,'Z')@Matrix.Rotation(radians(-35),3,'X')
    def shoe(name,sec,c,n=10,bands=None):
        rows=[]
        for y,z,w,h in sec:
            rows.append([V((.246*s,-.815,.385))+M@q for q in oval((0,-y,z),(w,0,0),(0,0,h),n)])
        loft(name,rows,c,None,bands)
    shoe('Sandal sole',[(-.16,-.064,.055,.016),(-.127,-.062,.111,.031),(.092,-.062,.132,.035),
         (.161,-.061,.108,.03),(.187,-.059,.059,.018)],sole,8)
    shoe('Foot',[(-.139,.006,.06,.043),(-.086,.028,.098,.083),(.046,.029,.119,.083),
          (.126,.011,.118,.066),(.163,.009,.087,.048),(.176,.008,0,0)],skin)
    shoe('Sandal strap',[(.009,.024,.126,.097),(.024,.023,.138,.112),(.1,.017,.142,.1),
         (.112,.017,.122,.08)],leather,10,lambda j,i:'#ca7131' if j==0 else leather)

# Round torso. Shape the bib and straps on the same surface as the shirt.
body=[(.504,-.045,.318,.289),(.55,-.062,.396,.39),(.624,-.069,.429,.462),(.7,-.052,.438,.487),
      (.79,-.012,.426,.468),(.832,.018,.414,.402),(.899,.082,.383,.35),
      (.964,.145,.337,.302),(1.002,.197,.247,.22),(1.034,.229,.126,.116)]
# front, edge of open placket, two edges of strap, then around back
angs=[0,16,32,49,64,83,103,124,146,163,180]
def torso(j,a,lift=0):
    z,y,w,d=body[j]
    depth=y-(d+lift)*cos(radians(a))
    if depth>y:
        depth=min(depth+.06*max(0,1-abs(a)/180),.377+.82*(z-.6))
        if j>4: depth+=.115*(-cos(radians(a)))**3
    if j==4 and abs(a)>49: z-=.045
    if j==5 and abs(a)<=32: z+=.006
    return V(((w+lift)*sin(radians(a)),depth,z+lift*.46))
def bib(j,i):
    k=min(i,19-i)
    if j<3 or (j==3 and k<4) or (j==4 and k<2):return navy
    if k==2 or k==8:return denim
    if k==0:return skin
    return linen
loft('Big belly and bib',[ [torso(j,a) for a in angs+[-a for a in angs[1:-1][::-1]]] for j in range(len(body)) ],navy,chest,bib)
egg('Seat of pants',(0,-.048,.521),(.39,.308,.156),navy,None,14,6)
for s in [-1,1]:
    egg('Dungaree button',torso(4,39*s,.005),(.045,.022,.045),brass,chest,8,4,(0,0,s*39))
    mesh('Collar',[torso(6,18*s,-.004),torso(7,31*s,.013),torso(8,29*s,-.005),torso(8,7*s,-.005),torso(7,12*s,.017)],
         [(0,1,4),(4,1,2,3)],'#ffe8c7',parent=chest,thick=.01)

for s,p in arms.items():
    def arm(name,sections,c,n=10,bands=None):
        return sweep(name,[((s*x,y,z),a,b) for x,y,z,a,b in sections],c,p,n,bands=bands)
    arm('Rolled sleeve',[(.245,.123,.845,.11,.107),(.344,.103,.854,.161,.156),
       (.402,.038,.831,.16,.151),(.431,-.007,.803,.127,.126),(.435,-.013,.799,.148,.138),
       (.446,-.062,.77,.14,.134),(.447,-.07,.758,.11,.106)],linen,10,
       lambda j,i:'#f1d6be' if j in (3,5) else linen)
    arm('Arm',[(.423,.007,.796,.097,.094),(.471,-.079,.742,.119,.11),
       (.49,-.154,.728,.113,.096),(.487,-.254,.712,.092,.081),(.49,-.332,.71,.081,.073)],skin)
    arm('Palm',[(.49,-.264,.718,.058,.055),(.491,-.338,.703,.098,.077),
       (.494,-.399,.674,.098,.066),(.496,-.437,.663,.077,.047),(.496,-.452,.656,.02,.02)],skin)
    for k in range(3):
        x=.431+k*.062
        ext=.116 if k==0 and s==1 else 0
        arm('Finger',[(x,-.387,.675,.033,.036),(x,-.438,.665,.039,.042),
           (x,-.465-ext*.6,.632+ext*.37,.037,.039),(x,-.462-ext,.608+ext*.55,.029,.03),
           (x,-.448-ext*1.45,.593+ext*.74,0,0)],skin,6)
    egg('Thumb',(.399*s,-.375,.665),(.048,.073,.049),skin,p,8,4,(27,0,10*s))

# The head leans back slightly independently of the shoulders.
origin=V((0,.286,1.164))
tilt=Matrix.Rotation(radians(-8),3,'X')
def H(x,y,z):return origin+tilt@V((1.075*x,1.075*y,1.06*z))
def htiers(name,profile,c,n,bands=None):
    return tiers(name,[(0,0,z,w,d) for z,w,d in profile],c,head,n,bands,lambda q:H(*q))
htiers('Cheeks and chin',[(-.252,.083,.115),(-.226,.166,.181),(-.17,.233,.237),
        (-.081,.269,.269),(.018,.272,.264),(.12,.255,.245),(.197,.207,.199),(.249,.10,.097)],skin,18)
egg('Ginger hair',H(0,.072,.033),(.291,.222,.219),hair,head,12,6,(-8,0,0))
for s in [-1,1]:
    egg('Ear',H(.265*s,-.032,-.059),(.076,.054,.088),skin,head,9,5,(-8,0,s*26))
    egg('Ear blush',H(.284*s,-.072,-.059),(.04,.015,.048),blush,head,7,4,(-8,0,s*26))
    for x,y,z,r in [(.253,-.107,.036,.072),(.215,-.166,.079,.061),(.139,-.208,.112,.051),(.273,.056,.002,.059)]:
        egg('Copper curl',H(x*s,y,z),(r,r*.86,r*1.12),hair,head,8,4)
    def feature(name,pts,c,p=head,n=6):
        return sweep(name,[(H(x*s,y,z),r,d) for x,y,z,r,d in pts],c,p,n,(0,1,0))
    feature('Sleeping lid',[(.044,-.256,.026,.003,.005),(.078,-.254,.005,.016,.014),
            (.119,-.237,-.001,.016,.014),(.157,-.214,.01,.015,.014),(.179,-.195,.029,.002,.006)],ink,shut)
    feature('Brow',[(.053,-.25,.075,.006,.006),(.074,-.244,.089,.021,.019),(.118,-.226,.10,.021,.019),
                  (.157,-.203,.089,.015,.014),(.173,-.182,.076,.003,.005)],'#b8400f')
    feature('Handlebar',[(.002,-.277,-.043,.022,.027),(.041,-.287,-.068,.046,.044),
            (.088,-.28,-.092,.052,.045),(.145,-.257,-.111,.053,.048),(.19,-.224,-.105,.04,.035),
            (.227,-.196,-.064,.024,.024),(.207,-.19,-.019,0,0)],'#c9460f',head,9)
    for nm,x,y,z,r,c in [('Wide eye',.113,-.236,.02,(.071,.033,.08),linen),
                         ('Pupil',.107,-.264,.018,(.039,.014,.05),ink),
                         ('Glint',.094,-.28,.041,(.012,.007,.014),C.white)]:
        o=egg(nm,H(x*s,y,z),r,c,awake,9 if nm=='Wide eye' else 7,5 if nm=='Wide eye' else 4,(-8,0,s*24))
        o.hide_render=True
egg('Button nose',H(0,-.277,-.022),(.082,.068,.057),blush,head,11,6,(-8,0,0))
# Rounded rolled edge and blue grosgrain band
htiers('Sun hat',[ (.135,.23,.222),(.116,.412,.392),(.123,.45,.425),(.149,.456,.434),
     (.165,.439,.416),(.18,.281,.269),(.193,.279,.266),(.234,.27,.257),(.29,.241,.23),
     (.34,.186,.177),(.361,.101,.097)],honey,21,
     lambda j,i: '#e69827' if j in (0,1) else '#ffda6a' if j==3 else '#2f6fb5' if j in (5,6) else honey)

# Tabby draped over the front of the bib
sweep('Tiger coat', [((-.269,-.105,.855),.041),((-.245,-.151,.866),.096),
       ((-.207,-.201,.892),.122),((-.173,-.228,.899),.125),((-.107,-.269,.916),.122),
       ((-.069,-.29,.914),.114),((-.017,-.314,.906),.105),((.035,-.33,.88),.088),
       ((.082,-.35,.852),.035)],fur,cat,12,(0,0,1),lambda j,i:tabby if j in (2,4) and 3<=i<=8 else fur)
sweep('Curled tail',[((-.22,-.123,.838),.03),((-.286,-.147,.88),.049),((-.365,-.157,.944),.046),
       ((-.37,-.159,.99),.045),((-.349,-.174,1.045),.044),((-.313,-.193,1.068),.044),
       ((-.267,-.227,1.055),.043),((-.238,-.237,1.013),.04),((-.25,-.236,.981),0)],
       fur,cat,8,(0,1,0),lambda j,i:tabby if j in (2,4) else cream if j>=6 else fur)
for s in [-1,1]:
    sweep('White mittens',[((.088+.079*s,-.335,.886),.043),((.088+.097*s,-.425,.83),.049),
           ((.088+.101*s,-.458,.794),.042),((.088+.103*s,-.477,.77+.009*s),.043),((.088+.103*s,-.474,.732+.014*s),0)],
           fur,cat,8,bands=lambda j,i:cream if j>=2 else fur)
K=V((.094,-.403,.904))
def P(x,y,z):return K+V((x,y,z))
egg('Kitten',K,(.151,.123,.12),fur,cat,14,8)
for s in (-1,1):
    tiers('Pointy ear', [(*P(.087*s,0,.054),.062,.049),(*P(.106*s,.002,.096),.046,.038),
           (*P(.129*s,.008,.17),.008,.009)],fur,cat,7)
    mesh('Pink inner ear',[P(s*x,y,z) for x,y,z in [(.079,-.039,.086),(.135,-.026,.081),(.126,-.014,.148),(.111,-.042,.097)]],
         [(0,1,3),(1,2,3),(2,0,3)],'#ff8a72',parent=cat)
    egg('Cream muzzle',P(.033*s,-.102,-.044),(.056,.03,.042),cream,cat,9,5)
    sweep('Catnap',[(P(s*x,y,z),a) for x,y,z,a in [(.022,-.122,.019,.003),(.048,-.117,.004,.01),
       (.075,-.106,.005,.01),(.102,-.089,.023,.003)]],ink,cat,5,(0,1,0))
    for h in [.032,-.005]:
        sweep('Cheek stripe',[(P(s*.15,-.001,h),.006),(P(s*.136,-.043,h-.007),.014),
                 (P(s*.11,-.08,h-.013),0)],tabby,cat,5,(0,1,0))
for i in [-1,0,1]:
    sweep('Tabby blaze',[(P(i*.055,-.005,.107),.009),(P(i*.049,-.05,.101),.018),
               (P(i*.032,-.105,.058-abs(i)*.009),0)],tabby,cat,6)
egg('Kitty nose',P(0,-.134,-.026),(.023,.012,.015),'#9d3c32',cat,7,4)
cat.location+=V((-.034,-.041,-.016))
# Settle his head against one shoulder, with a gentler opposite tilt on the cat.
def tilt_pose(o, center, angle):
    o.data.transform(Matrix.Translation(center) @ Matrix.Rotation(radians(angle),4,'Y')
                     @ Matrix.Translation(-center))
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if o.parent in (head,awake,shut):
        tilt_pose(o,origin,5)
    if o.parent==cat and not o.name.startswith(('Tiger coat','White mittens','Curled tail')):
        tilt_pose(o,K,-7)

# Batch the rigid parts. The open eyes are still exported for the game.
def batch(name, parent):
    objects=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.parent==parent]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        bpy.context.view_layer.objects.active=o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.join()
    group=bpy.context.object
    group.name=group.data.name=name
    group.hide_render=parent==awake
for name,parent in [('Lounger and legs',None),('Shirt and overalls',chest),
                    ('Sleepy fisherman',head),('Left arm',arms[1]),('Right arm',arms[-1]),
                    ('Sleeping tabby',cat),('Closed lids',shut),('Round eyes',awake)]:
    batch(name,parent)
done('boss', limit=7000)
