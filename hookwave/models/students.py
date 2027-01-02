from kit import *
from math import sin, cos, pi, radians

start()
blue = '#203769'
trim = '#315895'
white = '#fffaf1'
red = '#e8343b'
ink = '#201b28'
gum = '#92add3'
tau = 2*pi

# Sections are listed from bottom to top, starting at the front.
def oval(x,y,z,w,d,n=12):
    return [(x+w*sin(i*tau/n), y-d*cos(i*tau/n), z) for i in range(n)]

def skin(name, rows, color, parent, ends=(True, True), smooth=True):
    n=len(rows[0])
    closed=rows[0] is rows[-1]
    faces=[]
    colors=color if isinstance(color,list) else [color]*(len(rows)-1)
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    if ends[0]: faces.append(tuple(reversed(range(n))))
    if ends[1]: faces.append(tuple(range(len(rows)*n-n,len(rows)*n)))
    if closed:
        rows=rows[:-1]
        faces=[tuple(i%(n*len(rows)) for i in face) for face in faces]
    obj=mesh(name,[p for row in rows for p in row],faces,colors[0],parent=parent,smooth=smooth)
    palette=list(dict.fromkeys(colors))
    for c in palette[1:]: obj.data.materials.append(mat(c))
    for i,f in enumerate(obj.data.polygons):
        f.material_index=palette.index(colors[min(i//n,len(colors)-1)])
        if not closed and i>=n*(len(rows)-1):
            f.use_smooth=False
            if i==n*(len(rows)-1) and ends[0]: f.material_index=0
    return obj

def loft(name,sections,c,p,n=10,**kw):
    return skin(name,[oval(*section,n) for section in sections],c,p,**kw)

# A shaped sweep with elliptical cross sections and an explicit width axis.
def sweep(name,sections,c,p,n=8,axis=(1,0,0),**kw):
    pts=[Vector(s[:3]) for s in sections]
    rows=[]
    for i,(x,y,z,w,d) in enumerate(sections):
        tangent=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        v=tangent.cross(Vector(axis)).normalized()
        u=v.cross(tangent)
        rows.append([pts[i]+u*(cos(j*tau/n)*w)+v*(sin(j*tau/n)*d) for j in range(n)])
    return skin(name,rows,c,p,**kw)

def body(p,who,tone):
    loft('Neck',[(0,0,1.01,.072,.067),(0,0,1.16,.071,.066)],tone,p,9,ends=(False,False))
    # Sew the striped yoke into the blouse so the stripe follows the shoulders.
    def symmetric(points):
        return points+[(-x,y,z) for x,y,z in points[-2:0:-1]]
    hem=[oval(0,0,z,w,d,16) for z,w,d in
         [(.662,.155,.108),(.685,.194,.134),(.736,.19,.13),(.829,.178,.122)]]
    border=symmetric([(0,-.13,.873),(.086,-.12,.934),(.151,-.093,.983),
            (.18,-.065,1.018),(.19,0,1.038),(.162,.079,1.004),
            (.138,.098,.885),(.076,.123,.885),(0,.132,.885)])
    shoulder=symmetric([(0,-.138,.928),(.069,-.13,.982),(.123,-.103,1.026),
            (.152,-.063,1.046),(.16,0,1.058),(.144,.069,1.043),
            (.128,.107,1.003),(.073,.132,.985),(0,.142,.985)])
    neckline=symmetric([(0,-.131,.968),(.052,-.116,1.013),(.075,-.085,1.052),
            (.086,-.044,1.071),(.086,0,1.075),(.078,.049,1.069),
            (.062,.069,1.067),(.035,.082,1.066),(0,.087,1.066)])
    def stripe(t):
        return [Vector(a).lerp(Vector(b),t) for a,b in zip(border,shoulder)]
    rows=hem+[border,stripe(.176),stripe(.318),shoulder,neckline,
              oval(0,0,1.072,.062,.055,16)]
    skin('Sailor blouse',rows,[white]*4+[blue,white,blue,blue,white],p,ends=(False,False))
    for s in [-1,1]:
        sweep('Scarf end',[(0,-.144,.898,.023,.012),(.026*s,-.151,.843,.029,.014),
              (.052*s,-.149,.783 if s>0 else .795,.023,.012),
              (.045*s,-.146,.745 if s>0 else .76,.003,.003)],red,p,6,ends=(False,True))
    loft('Knot',[(0,-.15,.864,.023,.018),(0,-.151,.899,.042,.03),
               (0,-.145,.926,.029,.023)],red,p,8)
    if who!='A':
        rows=[]
        for z,r,d,f in [(.444,.252,.175,.03),(.61,.209,.145,.016),(.71,.173,.117,0)]:
            rows.append([(x*(1-f*(i%2)/r),y*(1-f*(i%2)/r),z)
                         for i,(x,y,_) in enumerate(oval(0,0,z,r,d,24))])
        skin('Pleated skirt',rows,blue,p,ends=(True,False),smooth=False)
    else:
        loft('Waist',[(0,0,.571,.172,.108),(0,0,.63,.195,.13),(0,0,.706,.176,.11)],blue,p,10,ends=(True,False))
    for s in (-1,1):
        x=s*({'A':.122,'B':.092,'C':.118}[who])
        y= -.035 if who=='B' and s==1 else 0
        mid=s*.102
        loft('Leg',[(x,y,.078,.051,.052),(x,y,.158,.052,.054),
             ((x+mid)/2,y*.6,.272,.065,.066),((x+mid)/2,y*.55,.285,.066,.067),
             ((x+mid)/2,y*.51,.311,.066,.067),(mid,-.009,.396,.065,.069),
             (s*.09,0,.61,.088,.089)],[white,white,trim,white,tone,tone],p,8,ends=(False,False))
        if who=='A':
            loft('Shorts',[(s*.108,0,.448,.101,.112),(s*.108,0,.484,.104,.115),
                (s*.096,0,.607,.103,.125),(s*.087,0,.68,.093,.116)],blue,p,10,ends=(True,False))
        loft('Sneaker',[(x+s*.01,y-.044,0,.072,.122),
              (x+s*.01,y-.044,.032,.083,.136),(x+s*.009,y-.042,.077,.079,.13),
              (x+s*.007,y-.026,.103,.071,.102),(x,y,.126,.049,.049)],
              [gum,white,white,white],p,10,ends=(True,False))

def arms(p,who,tone):
    for s in (-1,1):
        def pt(x,y,z):return Vector((x*s,y,z))
        a=pt(.174,0,1.002)
        arm=pivot(('ArmL_' if s==1 else 'ArmR_')+who,a,p)
        if who=='A':
            b=pt(.259,-.036,.775)
            h=pt(.284,-.205,.598)
        elif who=='B':
            b=pt(.193,-.228,.935)
            h=pt(.096,-.457,1.029)
        else:
            b=pt(.225,-.15,.821)
            h=pt(.051,-.257,.98)
        u=(b-a).normalized()
        v=(h-b).normalized()
        axis=(0,1,0) if who=='C' else (1,0,0)
        def sec(vec,r,d=None):return (*vec,r,r if d is None else d)
        sweep('Puff sleeve',[sec(a-u*.047,.041),sec(a,.084),sec(a+u*.063,.091),
              sec(a+u*.12,.082),sec(a+u*.132,.081),sec(a+u*.144,.079),
              sec(a+u*.158,.077)],[white,white,white,blue,white,blue],arm,8,axis)
        # Keep sections perpendicular to a circular arc through the elbow.
        angle=u.angle(v)
        axis_bend=u.cross(v).normalized()
        radius=.064
        start_bend=b-u*(radius*math.tan(angle/2))
        center=start_bend+radius*axis_bend.cross(u)
        def section(point,tangent,r):
            normal=tangent.cross(axis_bend)
            return [point+r*(cos(tau*i/8)*axis_bend+sin(tau*i/8)*normal) for i in range(8)]
        rows=[section(a+u*.122,u,.056)]
        for i in range(4):
            t=angle*i/3
            direction=u*cos(t)+axis_bend.cross(u)*sin(t)
            rows.append(section(center+radius*direction.cross(axis_bend),direction,.054))
        rows.append(section(h-v*.026,v,.04))
        skin('Elbow',rows,tone,arm,ends=(False,False))
        if who=='B':
            sweep('Open palm',[sec(h-v*.066,.035,.034),sec(h-v*.006,.072,.044),
                  sec(h+v*.038,.065,.038),sec(h+v*.077+pt(0,0,.013),.044,.024),
                  sec(h+v*.086+pt(0,0,.018),.025,.012)],tone,arm,8)
            thumb=h+pt(.055,-.009,.023)
        elif who=='C':
            loft('Hand',[(s*.078,-.241,.92,.021,.021),(s*.066,-.25,.947,.045,.049),
                  (s*.054,-.257,.99,.055,.059),(s*.046,-.26,1.036,.047,.055),
                  (s*.039,-.253,1.065,.034,.04),(s*.036,-.251,1.076,.015,.021)],tone,arm,8)
            thumb=h+pt(.005,-.046,.019)
        else:
            sweep('Hand',[sec(h-v*.066,.036),sec(h,.059,.067),sec(h+v*.045,.051,.056),
                sec(h+v*.064,.034,.036),sec(h+v*.071,.014,.015)],tone,arm,8)
            thumb=h+pt(-.038,-.032,.015)
        sweep('Thumb',[sec(thumb.lerp(h,.42)+pt(0,0,-.024),.019),sec(thumb,.031),
                sec(thumb+pt(0,-.018,.034),.021),sec(thumb+pt(0,-.021,.042),.01)],tone,arm,6)

# Head coordinates are relative to the middle of the face.
face_profile=[(-.198,.046,.065,-.026),(-.184,.098,.111,-.015),
              (-.15,.147,.151,-.007),(-.085,.18,.175,0),
              (-.022,.191,.18,.002),(.064,.19,.174,.004),
              (.136,.159,.141,.008),(.185,.089,.084,.009)]
def front(x,z):
    for i,(z1,w,d,y) in enumerate(face_profile[1:]):
        if z<=z1:
            z0,w0,d0,y0=face_profile[i]
            t=(z-z0)/(z1-z0)
            w,d,y=w0+(w-w0)*t,d0+(d-d0)*t,y0+(y-y0)*t
            # Interpolate across the actual facets, including the flatter cheeks.
            for k in range(4):
                a,b=k*tau/16,(k+1)*tau/16
                if abs(x)<=w*sin(b):
                    return y-d*(cos(a)+(cos(b)-cos(a))*(abs(x)/w-sin(a))/(sin(b)-sin(a)))
            return y

def face(p,who,tone,hair):
    loft('Cheeks',[(0,y,z,w,d) for z,w,d,y in face_profile],tone,p,16)
    def patch(name,coords,color,off=.003):
        x=sum(q[0] for q in coords)/len(coords)
        z=sum(q[1] for q in coords)/len(coords)
        arc=name in ('Lid','Brow')
        vs=[(u,front(u,v)-off*.58,v) for u,v in [(x,z)]+coords]
        n=len(coords)
        vs.append((x,front(x,z)+.017,z))
        if arc:
            # The concave arcs need strips along the curve.
            outer=5 if name=='Lid' else 4
            faces=[(1,2,n)]+[(j,j+1,n-j+1,n-j+2) for j in range(2,outer)]
            faces.append((outer,outer+1,outer+2))
        else:
            faces=[(0,i+1,(i+1)%n+1) for i in range(n)]
        top=len(faces)
        faces.extend((n+1,(i+1)%n+1,i+1) for i in range(n))
        if arc:
            vs=vs[1:]
            faces=[tuple(i-1 for i in f) for f in faces]
        o=mesh(name,vs,faces,color,parent=p,smooth=True)
        for f in list(o.data.polygons)[top:]:f.use_smooth=False
    def disk(name,x,z,w,h,c,off,n=10):
        patch(name,[(x+w*sin(i*tau/n),z+h*cos(i*tau/n)) for i in range(n)],c,off)
    for s in (-1,1):
        if who!='B':loft('Ear',[(s*.181,-.001,-.11,.019,.02),(s*.194,-.012,-.072,.038,.037),
              (s*.194,-.014,-.032,.036,.037),(s*.187,-.009,-.018,.02,.02)],tone,p,7)
        x=s*.074
        disk('Eye',x,-.038,.038,.05,white,.005,12)
        disk('Iris',x-s*.004,-.034,.025,.04,'#472631',.009,10)
        disk('Pupil',x-s*.004,-.027,.019,.031,ink,.012,8)
        disk('Catchlight',x-s*.004-.008,-.013,.0095,.011,'#ffffff',.015,6)
        patch('Lid',[(s*u,v) for u,v in [(.039,-.023),(.044,.001),(.064,.016),
               (.09,.014),(.107,.001),(.119,.004),(.109,-.021),(.094,-.002),
               (.075,.006),(.054,0)]],ink,.012)
        patch('Brow',[(s*u,v) for u,v in [(.04,.031),(.052,.053),(.078,.061),(.102,.056),
               (.122,.037),(.092,.046),(.07,.047),(.055,.041)]],hair,.005)
        disk('Blush',s*.122,-.09,.025 if who!='B' else .019,.012,'#f68168',.005,8)
    loft('Nose',[(0,-.175,-.079,.013,.01),(0,-.182,-.068,.019,.018),
                 (0,-.179,-.052,.008,.005)],tone,p,7)
    w={'A':.075,'B':.069,'C':.071}[who]
    def smile(name,pts,c,d):patch(name,[(x*w,z*.001-.006) for x,z in pts],c,d)
    smile('Open smile',[(-1,-95),(-.88,-87),(-.51,-90),(0,-92),(.51,-90),
          (.88,-87),(1,-95),(.84,-128),(.58,-151),(.32,-161),(0,-165),
          (-.32,-161),(-.58,-151),(-.84,-128)],'#681931',.006)
    smile('Teeth',[(-.88,-89),(-.5,-91),(0,-93),(.5,-91),(.88,-89),
           (.72,-107),(.4,-111),(0,-112),(-.4,-111),(-.72,-107)],white,.011)
    smile('Tongue',[(-.63,-141),(-.38,-132),(0,-129),(.4,-133),
           (.61,-142),(.4,-154),(0,-161),(-.4,-154)],'#ff7480',.012)
    if who=='A':
        for s in [-1,1]:
            # Four-sided section around a circular rim.
            rows=[]
            for r,y in [(.052,-.187),(.06,-.197),(.067,-.187),(.06,-.177)]:
                rows.append([(.076*s+r*cos(tau*i/16),y+s*.23*r*cos(tau*i/16),
                              -.029+r*sin(tau*i/16)) for i in range(16)])
            skin('Round glasses',rows+[rows[0]],ink,p,ends=(False,False))
            tube('Temple',(s*.138,-.178,-.025),(s*.201,-.018,-.018),.008,color=ink,parent=p,seg=6)
        tube('Bridge',(-.019,-.202,-.019),(.019,-.202,-.019),.008,color=ink,parent=p,seg=6)

def hairstyle(p,who,hair):
    bob=who=='B'
    # A single crown flows into the sides and nape.
    lower={'A':[.088,.098,.072,.022,-.006,-.068,-.123,-.141,-.15],
           'B':[.094,.085,.059,-.087,-.151,-.167,-.176,-.182,-.183],
           'C':[.1,.105,.08,.021,-.01,-.074,-.144,-.156,-.16]}[who]
    rows=[]
    for k in range(3):
        row=[]
        for i in range(16):
            j=min(i,16-i)
            angle=tau*i/16
            z=lower[j]
            r=(.195 if j<3 else (.208 if bob else .163))
            if j>=3 and not bob:r=[.199,.199,.195,.177,.17,.169][j-3]
            if k==0:
                r-=.091 if bob and j>=3 else .034
                z+=.037 if bob and j>=3 else .013
            if k==1:z-=.009
            if k==2:
                z=z*.61+.057
                r=.227 if bob and j>=3 else .209
            row.append((r*sin(angle),.012-r*.977*cos(angle),z))
        rows.append(row)
    rows.extend([oval(0,.014,z,w,d,16) for z,w,d in
                 [(.125,.195,.187),(.175,.157,.155),(.209,.098,.1),(.224,.029,.033)]])
    skin('Bob' if bob else 'Crown',rows,hair,p,ends=(False,True))
    def lock(points,name='Fringe',n=7):
        sweep(name,points,hair,p,n,(0,1,0),ends=(True,True))
    if who=='A':
        lock([(.099,-.081,.159,.049,.055),(.026,-.151,.139,.05,.083),
              (-.094,-.156,.103,.039,.064),(-.188,-.128,.112,.025,.034),
              (-.229,-.079,.149,.004,.005)])
        lock([(.072,-.103,.13,.038,.051),(.019,-.174,.095,.039,.056),
              (-.025,-.188,.047,.018,.027),(-.041,-.179,.029,.003,.003)])
        lock([(.067,-.135,.158,.042,.052),(.125,-.14,.115,.041,.055),
              (.162,-.12,.036,.019,.031),(.17,-.096,.003,.004,.003)])
        lock([(.06,.001,.17,.062,.066),(-.052,-.028,.195,.059,.047),
              (-.159,-.037,.229,.008,.004)])
        lock([(.077,.026,.182,.039,.037),(.086,.018,.228,.027,.024),
              (.055,.005,.249,.003,.002)])
    else:
        lock([(.064,-.109,.167,.043,.046),(-.007,-.158,.124,.053,.069),
             (-.084,-.173,.102,.038,.048),(-.147,-.142,.031,.023,.028),
             (-.159,-.122,-.005,.002,.003)])
        lock([(.061,-.101,.164,.043,.049),(.105,-.159,.115,.04,.06),
              (.164,-.133,.057,.029,.046),(.19,-.075,-.022,.003,.006)])
        lock([(.038,-.159,.142,.03,.036),(.014,-.187,.097,.029,.033),
              (-.021,-.186,.043,.004,.004)])
    for s in [-1,1]:
        if bob:
            lock([(s*.151,-.069,.084,.064,.057),(s*.179,-.096,.003,.057,.044),
                 (s*.185,-.087,-.101,.057,.051),(s*.157,-.074,-.159,.039,.031),
                 (s*.119,-.064,-.179,.007,.005)],'Bob curl')
        else:
            lock([(s*.173,-.046,.063,.052,.034),(s*.182,-.064,.009,.037,.026),
                 (s*.177,-.06,-.064,.009,.009)],'Sideburn')
        if who=='C':
            sweep('Ribbon',[(s*.163,.065,.051,.058,.058),(s*.209,.085,.058,.073,.073),
                (s*.239,.102,.048,.059,.059)],red,p,9,(0,1,0))
            lock([(s*.217,.094,.052,.051,.048),(s*.27,.117,.016,.083,.076),
                 (s*.293,.128,-.076,.081,.082),(s*.289,.134,-.137,.068,.065),
                 (s*.274,.137,-.177,.046,.044),
                 (s*.231,.142,-.209,.008,.009)],'Ponytail',9)
            lock([(s*.299,.137,-.047,.042,.055),(s*.336,.146,-.107,.046,.04),
                 (s*.371,.154,-.15,.006,.005)],'Flick')
    if bob:
        for z in [.033,.064]:
            sweep('Hair slide',[(.13,-.167,z,.007,.007),(.146,-.177,z+.005,.012,.012),
                   (.18,-.156,z+.015,.012,.012),(.193,-.12,z+.022,.007,.007)],
                   C.yellow,p,6,(0,0,1))

for who,x,tone,hair in [('A',-.8,'#ffb383','#202944'),('B',0,'#ffbf91','#743627'),('C',.8,'#ffb48a','#18182b')]:
    root=pivot('Student'+who,(0,0,0))
    body(root,who,tone)
    arms(root,who,tone)
    head=pivot('Head_'+who,(0,0,0),root)
    face(head,who,tone,hair)
    hairstyle(head,who,hair)
    # Set the hinge at the nape before turning the head up toward the snack.
    for o in head.children:o.location.z+=.158
    head.location=(0,-.022,1.127)
    head.rotation_euler=tuple(radians(i) for i in {'A':(-10,3,4),'B':(-13,-5,-4),'C':(-11,4,0)}[who])
    root.location.x=x

# Batch the rigid pieces by joint. Each mesh uses the pivot's local origin,
# with the resting pose baked in so the game can animate from zero.
bpy.context.view_layer.update()
for joint in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
    parts=[o for o in joint.children if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    group=parts[0]
    bpy.context.view_layer.objects.active=group
    bpy.ops.object.join()
    group.name=group.data.name=joint.name+'_mesh'
    group.data.transform(joint.rotation_euler.to_matrix().to_4x4() @ group.matrix_local)
    group.matrix_parent_inverse.identity()
    group.matrix_basis.identity()
    joint.rotation_euler=(0,0,0)
    bpy.context.view_layer.update()

done('students', limit=9000)
