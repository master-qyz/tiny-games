from kit import *
from math import sin, cos, pi, radians

start()
tau = 2*pi
ink = '#321e2a'
lip = '#651c2a'
tongue = '#ff6663'
snow = '#fff7df'
denim = '#303e68'
leather = '#613335'
honey = '#ffb633'
cord = '#ffc262'
deep = '#116261'

# Profile meshes. A list of colours assigns a separate cloth band to each interval.
def build(label, v, f, colors, par, smooth=True):
    if isinstance(colors,str):
        return mesh(label,v,f,colors,parent=par,smooth=smooth)
    palette=list(dict.fromkeys(colors))
    ob=mesh(label,v,f,palette[0],parent=par,smooth=smooth)
    for col in palette[1:]: ob.data.materials.append(mat(col))
    for poly,col in zip(ob.data.polygons,colors):
        poly.material_index=palette.index(col)
    return ob

def join_rows(label,rows,cols,par,ends=True,loop=False):
    n=len(rows[0])
    v=sum(rows,[])
    f=[]
    shades=[]
    if isinstance(cols,str): cols=[cols]*len(rows)
    for j in range(len(rows)-1+loop):
        for i in range(n):
            p=j*n+i
            q=j*n+(i+1)%n
            f.append((p,q,(q+n)%len(v),(p+n)%len(v)))
            shades.append(cols[j])
    if ends and not loop:
        f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
        shades.extend([cols[0],cols[len(rows)-2]])
    return build(label,v,f,shades,par)

def profile(label,points,col,par,n=12,ends=True,warp=None):
    rows=[]
    for j,(x,y,z,w,d) in enumerate(points):
        row=[]
        for i in range(n):
            a=tau*i/n
            p=(x+w*sin(a),y-d*cos(a),z)
            row.append(warp(j,a,*p) if warp else p)
        rows.append(row)
    return join_rows(label,rows,col,par,ends)

def oval(label,p,r,col,par,n=8,k=4,tilt=0):
    x,y,z=p
    a,b,c=r
    def rotate(j,t,u,v,w):
        return (x+(u-x)*cos(tilt)-(w-z)*sin(tilt),v,z+(u-x)*sin(tilt)+(w-z)*cos(tilt))
    return profile(label,[(x,y,z-c*cos(t),a*sin(t),b*sin(t)) for t in
                        [(j+.5)*pi/k for j in range(k)]],col,par,n,warp=rotate if tilt else None)

def sweep(label,pts,col,par,n=8,axis=(0,1,0),ends=True,loop=False):
    xyz=[Vector(p[:3]) for p in pts]
    rows=[]
    for j,(p,pt) in enumerate(zip(xyz,pts)):
        tangent=(xyz[(j+1)%len(pts) if j+1<len(pts) or loop else j]-
                 xyz[j-1 if j or loop else 0]).normalized()
        if j==0 or loop:
            u=Vector(axis).cross(tangent).normalized()
        else:
            u=(u-tangent*u.dot(tangent)).normalized()
        v=tangent.cross(u)
        a,b=pt[3],pt[-1]
        rows.append([tuple(p+a*cos(tau*i/n)*u+b*sin(tau*i/n)*v) for i in range(n)])
    return join_rows(label,rows,col,par,ends,loop)

def legs():
    for s in [-1,1]:
        x=s*[.165,.126,.183][idx]
        y=.035*s if idx!=1 else -.025*s
        # Splayed open deck sandals
        def turn(j,a,u,v,z):
            t=s*.17
            return (x+(u-x)*cos(t)-(v-y)*sin(t),y+(v-y)*cos(t)+(u-x)*sin(t),z)
        profile('Sandal',[(x,y-.047,0,.091,.154),(x,y-.047,.035,.104,.168),
            (x,y-.047,.054,.100,.165),(x,y-.047,.090,.092,.15),
            (x,y-.021,.121,.075,.102)], [leather,leather,skin,skin],root,10,warp=turn)
        arch=[(-.094,.036),(-.106,.079),(-.08,.12),(-.042,.139),
              (.042,.139),(.08,.12),(.106,.079),(.094,.036)]
        strap=[turn(0,0,x+dx*k,y+dy,.036+(z-.036)*k)
               for dx,z in arch for dy,k in [(-.127,.70),(-.123,1),(-.046,1),(-.04,.76)]]
        build('Instep',strap,[(j,j+1,j+5,j+4) for j in range(28) if j%4!=3],denim,root)
        profile('Calf',[(x,y,.07,.063,.072),(x,y,.193,.066,.075),
                    (x*.96,y,.304,.083,.094),(x*.9,y,.42,.079,.09)],skin,root,8,False)
        if idx!=1:
            cuff='#8497af' if idx==0 else '#328699'
            pants=denim if idx==0 else '#1b506c'
            z=.337 if idx==0 else .292
            profile('Turnups',[(x*.95,y,z,.102,.109),(x*.95,y,z+.016,.117,.124),
                (x*.94,y,z+.082,.119,.128),(x*.93,y,z+.092,.106,.117),
                (x*.92,y,z+.14,.122,.139),(s*.127,0,.614,.144,.169),
                (s*.106,0,.73,.141,.168)], [cuff]*3+[pants]*3,root,9)
    if idx==1:
        profile('Skirt',[(0,0,.256,.317,.254),(0,0,.28,.327,.26),
                  (0,0,.318,.325,.257),(0,.01,.60,.298,.247),(0,0,.812,.235,.201)],
                [deep,'#199486',deep,deep],root,14)
    else:
        profile('Breeches',[(0,0,.536,.176,.147),(0,0,.605,.245,.196),
                    (0,0,.747,.246,.205)],pants,root,12)

def apron():
    # Linen wraps around the front of the skirt
    def fabric(t,z,lift):
        w=.308-(z-.4)*.13
        d=.261-(z-.4)*.114
        return ((w+lift)*sin(t),-(d+lift)*cos(t),z+.041*t*t)
    layers=[(.347,.93),(.378,.93),(.65,.82),(.707,.84)]
    v=[fabric(t*a,z,.001 if z>.70 else .013) for z,a in layers for t in [i/4 for i in range(-4,5)]]
    f=[(i,i+1,i+10,i+9) for i in range(27) if i%9!=8]
    build('Linen apron',v,f,['#faba62']*8+['#ffebbc']*16,root)
    v=[fabric(t*a,z,.016 if abs(t)==1 else .020) for z,a in [(.451,.234),(.478,.338),(.57,.338),(.588,.338)]
                      for t in [-1,-.5,0,.5,1]]
    f=[(i,i+1,i+6,i+5) for i in range(15) if i%5!=4]
    # Fold the pocket edges into the linen.
    edges=[15,10,5,0,1,2,3,4,9,14,19]
    v.extend([(v[i][0],v[i][1]+.015,v[i][2]) for i in edges])
    f.extend((i,j,21+k,20+k) for k,(i,j) in enumerate(zip(edges,edges[1:])))
    build('Patch pocket',v,f,['#ee9750']*8+['#fff4ce']*5+['#ee9750']*8+['#fff4ce'],root)
    for s in [-1,1]:
        oval('Sash knot',(s*.069,.217,.730),(.093,.053,.047),C.red,root,7,3,s*.34)

def torso():
    global cloth,trim
    cloth=['#858ca1','#10b39e',C.red][idx]
    trim=['#424660','#8ce7bc',C.red][idx]
    if idx==2:
        points=[(.728,.254,.208),(.804,.276,.223),(.875,.281,.232),(.952,.278,.222),
                (1.032,.283,.192),(1.115,.299,.182),(1.18,.265,.154),(1.213,.169,.13),(1.23,.126,.103)]
        cols=[C.red,snow]*3+[C.red,C.red]
    elif idx==0:
        points=[(.712,.234,.197),(.773,.261,.212),(.866,.265,.214),
                (1.01,.276,.192),(1.158,.267,.168),(1.196,.190,.143),(1.213,.16,.132),(1.23,.113,.103)]
        cols=[cloth]*5+[trim,skin]
    else:
        points=[(.738,.248,.209),(.838,.244,.21),(.985,.28,.232),
                (1.063,.277,.213),(1.16,.235,.151),(1.203,.142,.114),(1.215,.109,.098)]
        cols=[cloth]*5+[trim]
    def neckline(j,a,x,y,z):
        front=max(0,cos(a))**4
        if idx==0 and j in [4,5,6]:
            y-=[.020,.047,.050][j-4]*front
            z-=[.105,.098,.093][j-4]*front
        if idx==1 and j in [4,5,6]:
            y-=[.057,.078,.076][j-4]*front
            z-=[.080,.089,.073][j-4]*front
        return (x,y,z)
    if idx==1:
        oval('Brass button',(0,-.227,1.077),(.028,.017,.028),honey,root,8,3)
    profile('Top',[(0,-.008,z,x,y) for z,x,y in points],cols,root,14,
            warp=neckline)
    tube('Neck',(0,-.01,1.165),(0,-.026,1.32),.114,.102,skin,root,seg=9,cap=False)
    if idx==1: apron()
    w,d=[(.267,.223),(.264,.225),(.283,.234)][idx]
    belt=leather if idx!=1 else '#ed4d40'
    profile('Waist sash',[(0,-.005,.688,w-.01,d-.01),(0,-.005,.707,w,d),
            (0,-.005,.763,w,d),(0,-.005,.78,w-.008,d-.006)],belt,root,14)
    if idx!=1:
        box('Clasp',(0,-d-.008,.736),(.093,.032,.063),honey,root,bevel=0)
        box('Clasp inset',(0,-d-.028,.736),(.051,.012,.033),leather,root,bevel=0)
    shuttle()

def shuttle():
    # Fork, blade and central spool of a wooden netting needle.
    def uv(u,v,z):
        return ((-.120 if idx==1 else -.151)+.84*u-.5*v-.224*z,
                (-.222 if idx==1 else -.201)-.54*u-.84*v+(.19 if idx==1 else .106)*z,.738+z+.26*u)
    outline=[(-.037,-.137),(-.037,.113),(0,.194),(.037,.113),(.037,-.137),
             (.018,-.137),(0,-.089),(-.018,-.137)]
    v=[uv(u,t,z) for t in [-.015,.015] for u,z in outline]
    f=[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
    for i in [0,8]:
        f.extend([(i,i+1,i+2,i+3,i+4,i+6),(i+4,i+5,i+6),(i+6,i+7,i)])
    build('Shuttle',v,f,['#a14c24']*8+['#ec8a31']*6,root,False)
    build('Eye of shuttle',[uv(u,.017,z) for u,z in [(-.017,.068),(-.017,.106),(0,.147),
              (.017,.106),(.017,.068),(0,.046)]],[tuple(range(6))],leather,root,False)
    build('Needle',[uv(u,.019,z) for u,z in [(-.008,.042),(0,.125),(.008,.042)]],[(0,1,2)],honey,root)
    join_rows('Twine',[[uv(u,v,z) for u,v in [(-.041,-.022),(-.041,.022),(.041,.022),(.041,-.022)]]
                 for z in [-.066,.055]],snow,root)
    join_rows('Keeper',[[uv(u,v,z) for u,v in [(-.045,-.023),(-.045,.028),(.045,.028),(.045,-.023)]]
                 for z in [-.028,.026]],leather if idx!=1 else C.red,root)

def net():
    # The roll follows the forearm. A loose sheet hangs from the outer edge.
    def frame(u,v,z):
        return (.271+.77*u+.638*v,-.221+.638*u-.77*v,.92+z-.265*u)
    roll=[(-.173,.09),(-.16,.115),(-.126,.119),(-.042,.114),
          (-.037,.121),(-.008,.121),(.105,.11),(.145,.119),(.16,.092)]
    gold='#ee9b3c'
    wrap='#b06232'
    sweep('Rolled net',[(*frame(t,0,0),r) for t,r in roll],
         [gold,cord,wrap,gold,cord,wrap,cord,gold],root,8,(0,0,1))
    def knot(i,j):
        drop=j/7
        return frame((i-3)*(.05-.009*drop),.099+.021*sin(drop*pi*2)+.022*(1-((i-3)/3)**2),
                    .028-j*.066-.047*drop*(1-((i-3)/3)**2))
    for direction in [-1,1]:
        for seed in [0,2,4,6]:
            i=seed
            di=direction
            if i+di<0 or i+di>6:continue
            pts=[]
            for j in range(8):
                pts.append((*knot(i,j),.015))
                if i+di<0 or i+di>6: di=-di
                i+=di
            sweep('Diamond mesh',pts,cord,root,3,(.638,-.77,0),False)
    for i in [0,6]:
        sweep('Bolt rope',[(*knot(i,j),.017) for j in (0,2,4,6)],gold,root,5,ends=False)
    sweep('Foot rope',[(*knot(i,6+i%2),.019) for i in range(7)],gold,root,5)

def arms():
    arm=pivot('Arm_'+tag,(-.248,0,1.121),root)
    for s,par in [(-1,arm),(1,root)]:
        if s==1:
            line=[(.369,-.004,.964,.094),(.397,-.045,.867,.092),(.358,-.119,.88,.093),
                  (.245,-.25,.94,.087),(.182,-.302,.96,.062)]
        elif idx==0:
            line=[(-.364,0,1.01,.090),(-.413,-.055,.962,.091),(-.448,-.142,.98,.092),
                  (-.46,-.21,1.069,.092),(-.46,-.24,1.12,.078),(-.459,-.251,1.158,.072)]
        elif idx==1:
            line=[(-.353,.015,.978,.083),(-.402,.021,.887,.084),(-.405,-.048,.818,.083),
                  (-.355,-.123,.766,.078),(-.30,-.161,.76,.057)]
        else:
            line=[(-.355,.002,.963,.099),(-.387,-.02,.867,.088),
                  (-.398,-.059,.797,.096),(-.397,-.121,.665,.069)]
        pts=[(.222*s,0,1.176,.054),(.253*s,0,1.157,.094),
             (.285*s,0,1.114,.112),(.322*s,0,1.052,.103)]
        if idx==1:
            pts+=[(.349*s,0,1.012,.12),(.362*s,0,.978,.115),(.352*s,0,.971,.081)]
            cols=[cloth]*4+[trim,trim]
        else:
            cols=[trim,skin,skin]
        # Close the wrist inside the palm and the shoulder inside its cap.
        end=Vector(line[-1][:3])
        center=Vector((.126,-.327,.974) if s==1 else [(-.459,-.274,1.246),
                      (-.282,-.153,.752),(-.391,-.149,.605)][idx])
        line.append((*end.lerp(center,.75),.051))
        cols+=[skin]*len(line)
        if idx==0 and s<0: cols[-2]='#2478eb'
        sweep('Sleeve and arm',pts+line,cols,par,8)
        if s==1:
            oval('Hand',(.126,-.327,.974),(.086,.081,.083),skin,par)
            oval('Thumb',(.114,-.331,1.029),(.062,.056,.046),skin,par,6,3,.28)
        elif idx==0:
            oval('Waving hand',(-.459,-.274,1.246),(.082,.059,.118),skin,par,8,5,.095)
            oval('Thumb',(-.382,-.284,1.223),(.047,.048,.070),skin,par,7,3,-.5)
        else:
            x,y,z=(-.282,-.153,.752) if idx==1 else (-.391,-.149,.605)
            oval('Fist',(x,y,z),(.077,.076,.089),skin,par)
            oval('Thumb',(x+.029,y-.046,z+.034),(.046,.045,.058),skin,par,6,3,.33)
    net()

def face():
    par=pivot('Head_'+tag,(0,0,-.18),root)
    hair=['#fff5da','#b6b5bd','#442630'][idx]
    brow=[snow,'#eeebdd','#301828'][idx]
    blush=['#cd5638','#d84837','#bf432e'][idx]
    lower=[
        [(-.231,.073,.105),(-.196,.158,.182),(-.135,.20,.206),(-.061,.216,.207)],
        [(-.195,.078,.095),(-.165,.141,.146),(-.119,.19,.179),(-.061,.217,.199)],
        [(-.263,.078,.120),(-.219,.177,.190),(-.156,.217,.216),(-.061,.222,.214)]][idx]
    shape=lower+[(0,.211,.193),(.077,.2,.185),(.142,.166,.16),(.186,.093,.107)]
    profile('Face',[(0,0,z,w,d) for z,w,d in shape],
            ([hair]*3 if idx!=1 else [skin]*3)+[skin]*4,par,16)
    def surface(x,z,gap):
        for (z1,w1,d1),(z2,w2,d2) in zip(shape,shape[1:]):
            if z<=z2:break
        t=(z-z1)/(z2-z1)
        w=w1+(w2-w1)*t
        d=d1+(d2-d1)*t
        u=min(.999,abs(x)/w)
        a=(int(math.asin(u)*8/pi)+.5)*pi/8
        return (x,-d*(cos(pi/16)-u*sin(a))/cos(a)-gap,z)
    # Two sculpted eyelid arches, brows and sun-flushed cheeks
    def ribbon(label,xz,heights,gap,c):
        v=[]
        for (x,z),h in zip(xz,heights):
            v.extend([surface(x,z-h,gap),surface(x,z+h,gap)])
        n=len(v)
        f=[(i,i+2,i+3,i+1) for i in range(0,n-2,2)]
        for start in [0,n-2]:
            x,z=xz[start//2]
            v.append(surface(x,z,-.004))
            f.append((start,start+1,len(v)-1))
        build(label,v,f,c,par)
    for s in [-1,1]:
        oval('Ear',(s*.211,.003,-.04),(.048,.045,.063),skin,par,7,4,-.25*s)
        if idx==1:
            oval('Stud',(s*.231,-.033,-.068),(.022,.017,.022),honey,par,6,3)
            sweep('Gold hoop',[(s*.23+.033*sin(t),-.034,-.109+.041*cos(t),.012)
                                for t in [tau*k/8 for k in range(8)]],honey,par,4,loop=True)
        else:
            oval('Side whiskers',(s*.187,-.066,-.047),(.037,.055,.093),hair if idx==0 else '#70505a',par,7,4,-s*.19)
        ribbon('Smile lines',[(s*x,z) for x,z in [(.040,-.003),(.059,.019),(.08,.025),(.11,.016),(.137,-.006)]],
             [.002,.011,.013,.011,.002],.006,ink)
        ribbon('Brows',[(s*x,z+(.008*s if idx==0 else -.006)) for x,z in
               [(.034,.065),(.054,.069),(.085,.071),(.115,.061),(.147,.041)]],
             [.005,.015,.016,.012,.001],.007,brow)
        ribbon('Blush',[(s*x,z) for x,z in [(.108,-.032),(.12,-.029),(.15,-.025),(.166,-.023)]],
               [.002,.011,.011,.001],.003,blush)
    # A broad arched smile with one continuous row of teeth.
    width=[.094,.097,.105][idx]
    height=[.101,.094,.114][idx]
    top=[-.067,-.052,-.065][idx]
    v=[]
    for i in range(-5,6):
        t=i/5
        z=top+.015*t*t
        h=height*(1-.95*t*t)**.74
        for a in [0,.36,.75,1]:
            v.append(surface(t*width,z-a*h,.005))
    f=[(i,i+1,i+5,i+4) for i in range(40) if i%4!=3]
    build('Laugh',v,f,[c for i in range(10) for c in [C.white,lip,tongue if 2<=i<=7 else lip]],par)
    if idx!=1:
        for s in [-1,1]:
            if idx==2:
                oval('Beard curl',(s*.141,-.088,-.146),(.081,.088,.108),hair,par,7,4,-.52*s)
            sweep('Moustache',[(s*.004,-.215,-.04,.019,.018),(s*.034,-.218,-.041,.028,.025),
                               (s*.077,-.204,-.048,.025,.025),(s*.112,-.18,-.064,.022,.021),
                               (s*.148,-.132,-.08,.005,.006)],brow,par,7,ends=False)
    r=[.051,.035,.055][idx]
    oval('Nose',(0,-.211,-.021),(r,.044,r*.81),'#f08852' if idx!=2 else '#dc6a3e',par,8,4)
    hairdo(par,hair)
    par.location=(0,-.043,1.246)
    par.rotation_euler=tuple(map(radians,[(5,-6,-6),(3,4,6),(6,-3,-5)][idx]))

def hairdo(par,hair):
    if idx==0:
        profile('Kerchief',[(0,.012,.045,.207,.192),(0,.012,.061,.227,.212),
              (0,.013,.101,.228,.21),(0,.016,.121,.212,.195),
              (0,.033,.17,.192,.175),(0,.047,.216,.124,.122),(0,.048,.229,.05,.056)],
              ['#194099','#2478eb','#47acff','#1b66d7','#1b66d7','#1b66d7'],par,14,
              warp=lambda j,a,x,y,z:(x,y,z+(.055*cos(a) if j<4 else 0)))
        oval('Knot',(-.156,.181,.055),(.071,.062,.07),'#2478eb',par,7,3)
        for k in [0,1]:
            sweep('Kerchief tails',[(-.156,.18,.056,.035),(-.226,.2,.062-.067*k,.049,.031),
                  (-.301+.05*k,.197,.076-.14*k,.046,.027),(-.351+.081*k,.192,.133-.26*k,.004)],
                  '#2478eb' if k else '#1b66d7',par,6)
    elif idx==1:
        oval('Silver hair',(0,.057,.047),(.234,.196,.181),'#848398',par,12,6)
        for s in [-1,1]:
            oval('Swept fringe',(.109*s,-.090,.132),(.144,.106,.081),
                  hair if s>0 else '#d3d1cf',par,10,5,-s*.60)
        profile('Chignon tie',[(0,.097,.178,.108,.108),(0,.097,.232,.109,.109)],C.red,par,10,False)
        oval('Bun',(0,.094,.265),(.124,.115,.093),hair,par,10,5)
    else:
        oval('Hair',(0,.075,.021),(.224,.177,.188),hair,par,10,4)
        straw='#ffbd42'
        profile('Straw hat',[(0,0,.097,.218,.207),(0,0,.098,.342,.323),
                (0,0,.105,.36,.34),(0,0,.125,.36,.34),(0,0,.142,.23,.213),
                (0,0,.153,.228,.211),(0,0,.197,.217,.201),(0,0,.199,.212,.196),
                (0,0,.253,.199,.184),(0,0,.278,.162,.148)],
                ['#dc8330','#e79227','#ffdc71',straw,'#f9a72f','#c83133','#c83133',straw,straw],
                par,16,warp=lambda j,a,x,y,z:(x,y,z+.023*sin(a)**2+.053*cos(a) if 1<=j<=3 else z))


def assemble(root,scale):
    # Bake size and resting pose into the vertices. Each joint keeps one rigid mesh.
    from mathutils import Matrix
    bpy.context.view_layer.update()
    joints=[root]+[child for child in root.children if child.type=='EMPTY']
    for joint in joints:
        parts=[o for o in joint.children if o.type=='MESH']
        origin=joint.matrix_world.translation.copy()
        for ob in parts:
            ob.data.transform(Matrix.Scale(scale,4) @ Matrix.Translation(-origin) @ ob.matrix_world)
        joint.location=origin*scale
        joint.rotation_euler=(0,0,0)
        bpy.ops.object.select_all(action='DESELECT')
        for ob in parts:
            ob.matrix_parent_inverse=Matrix.Identity(4)
            ob.matrix_basis=Matrix.Identity(4)
            ob.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.join()
        parts[0].name=parts[0].data.name=joint.name+' geometry'

for idx,tag in enumerate('ABC'):
    root=pivot('Mender'+tag,(0,0,0))
    skin=['#bf6136','#ce7043','#b95d33'][idx]
    legs()
    torso()
    arms()
    face()
    assemble(root,[1,.949,.972][idx])
    root.location.x=idx-1

assert tris()<=10000
done('menders', limit=10000)
