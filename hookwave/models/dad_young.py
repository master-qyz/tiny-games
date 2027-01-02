from kit import *
from math import sin, cos, pi, copysign, radians

start()
skin='#ffa35f'
hair='#502c26'
beard='#663529'
lock='#79402d'
espresso='#331e22'
cloth='#64b3e8'
trim='#b2e2ff'
pants='#744237'
web='#98543a'
seam='#532d29'
boot='#93492b'
sole='#4c2b26'
honey='#ffbc39'
wheat='#ffcf65'
straw='#eca344'

# Swept cross sections. A band can share its edge loops with the next colour.
def loft(name,rows,color,parent=None,bands=None):
    n=len(rows[0])
    faces=[]
    for i in range(len(rows)-1):
        for j in range(n):
            k=(j+1)%n
            faces.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j))
    faces.extend([tuple(reversed(range(n))),tuple(range((len(rows)-1)*n,len(rows)*n))])
    obj=mesh(name,[p for row in rows for p in row],faces,color,parent=parent,smooth=True)
    if bands:
        for band,c in bands.items():
            idx=len(obj.data.materials)
            obj.data.materials.append(mat(c))
            for p in obj.data.polygons:
                if p.index//n==band and p.index<len(faces)-2:
                    p.material_index=idx
    return obj

def power(v,e):
    return copysign(abs(v)**e,v)

def oval(row,t,e=1):
    x,y,z,a,b,*slope=row
    u=power(sin(t),e)
    v=-power(cos(t),e)
    return (x+a*u,y+b*v,z+(slope[0]*v if slope else 0))

def shape(name,profile,color,parent=None,n=12,e=1,bands=None):
    return loft(name,[[oval(row,2*pi*j/n,e) for j in range(n)] for row in profile],color,parent,bands)

def sweep(name,profile,color,parent=None,n=8,axis=(0,-1,0),bands=None,e=1):
    pts=[Vector(p[:3]) for p in profile]
    rows=[]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=d.cross(Vector(axis)).normalized()
        v=u.cross(d)
        a=profile[i][3]
        b=profile[i][4] if len(profile[i])>4 else a
        rows.append([p+u*(a*power(cos(2*pi*j/n),e))+v*(b*power(sin(2*pi*j/n),e)) for j in range(n)])
    return loft(name,rows,color,parent,bands)
def ribbon(name,rows,c,parent):
    return mesh(name,[v for r in rows for v in r],[(i,i+1,i+3,i+2) for i in range(0,2*len(rows)-2,2)],c,parent=parent,smooth=True)
def pad(name,at,r,c,parent,n=8,rot=(0,0,0)):
    return ball(name,at,r,c,parent,rot=rot,seg=n)

hips=pivot('Hips',(0,0,.551))
head=pivot('Head',(0,-.048,.842),hips)
# Flat seat, splayed knees and broad, round-toed work boots.
shape('Seat',[(0,.028,.38,.161,.111),(0,.019,.406,.211,.151),
    (0,.01,.48,.245,.181),(0,0,.554,.239,.177),(0,0,.588,.225,.163)],pants,n=10,e=.8)
for s in [-1,1]:
    x=.156*s
    # One continuous turn from the horizontal seat through the knee.
    leg=[]
    for xc,w,out_y,out_z,in_y,in_z in [
          (.109,.11,.1,.56,.1,.398),(.116,.128,0,.595,0,.38),
          (.132,.121,-.18,.588,-.18,.38),(.149,.113,-.329,.585,-.222,.38),
          (.156,.109,-.407,.565,-.24,.362),(.156,.105,-.438,.515,-.241,.332),
          (.156,.098,-.438,.438,-.243,.313),(.156,.087,-.418,.309,-.244,.289),
          (.156,.096,-.427,.28,-.239,.265),(.156,.084,-.416,.249,-.249,.248),
          (.156,.067,-.401,.232,-.266,.23)]:
        row=[]
        for i in range(10):
            u=power(sin(i*pi/5),.85)
            f=.5+.5*power(cos(i*pi/5),.85)
            row.append((s*xc+w*u,in_y+(out_y-in_y)*f,in_z+(out_z-in_z)*f))
        leg.append(row)
    loft('Trouser leg',leg,pants)
    # Rotate each boot slightly out from the shin.
    a=s*radians(10)
    def foot(x0,y0,z):
        return (x+x0*cos(a)-y0*sin(a),-.334+x0*sin(a)+y0*cos(a),z)
    rows=[]
    for z,y0,w,d in [(0,-.05,.091,.134),(.04,-.05,.099,.141),
          (.047,-.05,.094,.136),(.085,-.051,.094,.133),(.111,-.041,.085,.116),
          (.134,-.014,.077,.09),(.159,0,.076,.076),(.223,0,.082,.081),
          (.227,0,.096,.095),(.252,0,.096,.095),(.257,0,.087,.086)]:
        rows.append([foot(*oval((0,y0,z,w,d),2*pi*j/10,.74)) for j in range(10)])
    loft('Boot',rows,boot,None,{0:sole,1:seam,7:seam,8:pants,9:web})
    for direction in [-1,1]:
        sweep('Laces',[(*foot(.043*direction,-.072,.211),.008),
              (*foot(0,-.083,.178),.008),(*foot(-.042*direction,-.077,.145),.008)],'#ffd179',n=5)

# The bib and straps follow the contour of the shirt.
body=[(0,0,.536,.23,.169),(0,0,.582,.242,.184),
      (0,-.003,.638,.246,.192),(0,-.006,.719,.255,.189),
      (0,0,.781,.265,.17),(0,.002,.822,.24,.15),
      (0,.001,.854,.182,.117),(0,0,.871,.096,.089)]
shape('Shirt',body,cloth,hips,n=14,e=.88)
shape('Waist',[(0,0,.534,.242,.181),(0,0,.546,.249,.188),(0,0,.58,.25,.19),
       (0,0,.588,.247,.188)],pants,hips,12,.83,{0:seam,2:web})
def fabric(i,t,offset=.006):
    x,y,z=oval(body[i],t,.88)
    return (x+offset*sin(t),y-offset*cos(t),z)
for back in [False,True]:
    sheet=[]
    for i,w in [(0,1.5),(1,1.43),(2,1.0),(3,.72)]:
        for j in range(-5,6):
            t=w*j/5
            x,y,z=fabric(i,pi-t if back else t,.007)
            sheet.append((x,y,z-(.059 if i==3 else .025 if i==2 else 0)*abs(j/5)**5))
    mesh('Dungarees',sheet,[(i,i+1,i+12,i+11) for i in range(33) if i%11!=10],pants,parent=hips,smooth=True)
    for s in [-1,1]:
        strap=[]
        for i,t in [(2,.53),(3,.53),(4,.58),(5,.65),(6,.82)]:
            strap.append([fabric(i,pi-s*u if back else s*u,.011) for u in (t-.104,t+.104)])
        strap.append([(s*.119,0,.868),(s*.166,0,.86)])
        volume=[]
        for j,(a,b) in enumerate(strap):
            d=Vector((-.007*s,.022 if not back else -.022,-.002*j))
            volume.append([a,b,Vector(b)+d,Vector(a)+d])
        loft('Shoulder strap',volume,web,hips)
        if not back:
            pad('Brass stud',(.144*s,-.18,.694),(.021,.014,.021),honey,hips,6)
for s in [-1,1]:
    ribbon('Collar',[[(.003*s,-.199,.742),(.072*s,-.187,.777)],
             [(.062*s,-.162,.821),(.14*s,-.166,.758)],
             [(.088*s,-.079,.864),(.163*s,-.094,.84)]],trim,hips)
shape('Chest pocket',[(0,-.2,.595,.061,.01),(0,-.2,.613,.09,.013),
    (0,-.2,.665,.09,.013),(0,-.201,.676,.088,.014)],web,hips,10,.58,{2:'#b96e46'})
pad('Neck',(0,-.03,.844),(.116,.111,.103),skin,hips,8)

for s,side in [(1,'L'),(-1,'R')]:
    shoulder=(s*.23,.002,.782)
    elbow=(.36,.096,.626) if s>0 else (-.346,-.096,.621)
    arm=pivot('Arm'+side,shoulder,hips)
    fore=pivot('Fore'+side,elbow,arm)
    def span(a,b,profile):
        return [(*Vector(a).lerp(Vector(b),f),r) for f,r in profile]
    sweep('Shirt sleeve',span(shoulder,elbow,[(-.36,.04),(-.22,.082),(.06,.104),(.52,.095),
        (.55,.105),(.73,.102),(.78,.084)]),cloth,arm,9,bands={3:trim,4:trim,5:trim})
    sweep('Upper arm',span(shoulder,elbow,[(.63,.078),(.94,.076),(1.16,.062),(1.28,.036)]),skin,arm,8)
    wrist=(.47,.296,.597) if s==1 else (-.248,-.304,.626)
    sweep('Forearm',span(elbow,wrist,[(-.24,.029),(-.13,.06),(.13,.076),(.46,.072),(.87,.055),(1.04,.045)]),
           skin,fore,8,axis=(0,0,1))
    if s==1:
        # Fingers curl underneath an imaginary handle running fore to aft.
        sweep('Tiller grip',[(.438,.268,.597,.044,.041),(.47,.317,.605,.057,.062),
            (.515,.35,.606,.054,.074),(.547,.36,.57,.042,.072),
            (.541,.36,.531,.034,.068),(.517,.355,.513,.028,.059),
            (.493,.35,.514,.022,.048),(.482,.348,.524,.01,.034)],skin,fore,9,axis=(0,1,0),e=.8)
        sweep('Thumb',[(.468,.31,.61,.029),(.446,.347,.593,.036),
              (.439,.369,.556,.03),(.45,.378,.534,.017)],skin,fore,7,axis=(1,0,0))
    else:
        sweep('Palm',[(-.283,-.254,.619,.042,.04),(-.241,-.334,.623,.069,.052),
           (-.209,-.39,.611,.072,.051),(-.191,-.422,.579,.065,.041),(-.184,-.43,.556,.041,.026)],skin,fore,8,axis=(0,0,1),e=.8)
        pad('Thumb',(-.147,-.351,.612),(.053,.036,.035),skin,fore,8,(0,25,-35))

# Broad cheeks above a full, tucked-under beard.
shape('Face',[(0,-.058,.856,.098,.094),(0,-.062,.903,.142,.136),
    (0,-.064,.954,.151,.142),(0,-.06,1.014,.139,.133),
    (0,-.051,1.064,.121,.119),(0,-.045,1.1,.07,.075)],skin,head,16,.92)
shape('Hair',[(0,.018,.836,.114,.096),(0,.018,.864,.158,.122),
    (0,.009,.932,.168,.128),(0,-.017,1.014,.153,.106),
    (0,-.03,1.063,.11,.094)],hair,head,10)
shape('Beard',[(0,-.092,.766,.063,.082),(0,-.086,.784,.107,.118),
    (0,-.084,.824,.146,.151),(0,-.081,.866,.166,.158),
    (0,-.076,.911,.163,.148),(0,-.069,.941,.136,.124)],beard,head,16,.92)
for s in [-1,1]:
    pad('Ear',(.151*s,-.053,.948),(.039,.027,.046),skin,head,7)
    sweep('Sideburn',[(s*.1,-.042,1.042,.031),(s*.145,-.086,.979,.028),
         (s*.139,-.118,.91,.031),(s*.122,-.136,.876,.022)],hair,head,7)
    for k in [0,1]:
        sweep('Wavy hair',[(s*.103,.017,.974-.06*k,.041),(.15*s,.044,.949-.06*k,.048),
             (.178*s,.052,.924-.06*k,.03),(.202*s,.04,.94-.06*k,.008)],hair,head,5)
    sweep('Beard curl',[(s*.134,-.116,.923,.023),(s*.137,-.145,.884,.041),
            (s*.12,-.161,.841,.04),(s*.084,-.174,.801,.017)],beard,head,7)
    # Alternating plait widths and a bound, flared tip.
    plait=[]
    for i,(x,y,z,w,d) in enumerate([
        (.073,-.23,.677,.008,.009),(.071,-.236,.699,.026,.022),(.067,-.235,.721,.016,.015),
        (.067,-.233,.735,.018,.015),(.058,-.231,.749,.027,.023),(.068,-.228,.763,.02,.016),
        (.077,-.223,.777,.032,.026),(.066,-.215,.792,.023,.022),(.055,-.203,.808,.039,.03),
        (.058,-.186,.842,.036,.033)]):
        tilt=[0,0,0,0,.005,.011,0,-.011,-.004,0][i]
        plait.append([(s*(x+w*sin(t)),y-.011-d*cos(t),z+tilt*sin(t))
                      for t in [j*pi*2/7 for j in range(7)]])
    loft('Plait',plait,lock,head,{0:beard,1:beard,2:honey,5:beard,6:beard})
    sweep('Happy eye',[(s*.022,-.203,.948,.003),(s*.038,-.202,.962,.0075),
         (s*.057,-.198,.965,.0075),(s*.073,-.191,.956,.006),(s*.081,-.184,.946,.002)],espresso,head,6)
    sweep('Brow',[(s*.024,-.193,.987,.008),(s*.044,-.19,.999,.014),
        (s*.071,-.181,1.002,.014),(s*.092,-.165,.996,.01),(s*.104,-.151,.982,.003)],hair,head,5)
    sweep('Moustache',[(0,-.221,.916,.013),(.028*s,-.232,.917,.019),(.064*s,-.22,.913,.019),
          (.091*s,-.2,.903,.014),(.12*s,-.186,.908,.002)],hair,head,7)
pad('Nose',(0,-.208,.938),(.041,.041,.025),skin,head,8)

# Wrap the grin around the jaw, returning each edge into the beard.
rows=[]
for j in range(-5,6):
    f=j/5
    x=.078*f
    y=-.247+.02*f*f
    bottom=.84+.054*f*f
    top=.903+.002*f*f
    tongue=bottom+.017*max(.065,1-3*f*f)
    teeth=.881+.019*f**4
    rows.append([(x,y+.025,bottom+.003),(x,y+.006,bottom),
        (x,y+.002,tongue),(x,y,teeth),(x,y+.005,top),(x,y+.028,top-.003)])
mouth=loft('Smile',rows,'#48202a',head)
for c in ['#ff7369',C.white]:
    mouth.data.materials.append(mat(c))
for p in mouth.data.polygons:
    j=p.index//6
    if p.index%6==1 and 2<=j<=7: p.material_index=1
    if p.index%6==3 and 1<=j<=8: p.material_index=2
# Undulating sunhat with a turned-up lip, warm underside and russet band.
rows=[]
for w,d,z,wave in [(.12,.113,1.029,0),(.219,.201,1.011,1),(.233,.217,1.018,1),
        (.225,.205,1.03,1),(.169,.162,1.05,.35),(.165,.158,1.057,.2),
        (.15,.14,1.094,.15),(.139,.131,1.117,.12),(.108,.108,1.144,.05),(.068,.069,1.152,0)]:
    row=[]
    for i in range(18):
        t=i*pi/9
        row.append((w*sin(t),-.04-d*cos(t),z+wave*(.034*cos(2*t)+.009*cos(t)+.006*sin(3*t))))
    rows.append(row)
loft('Straw hat',rows,wheat,head,{0:straw,1:straw,4:'#94452b',5:'#94452b',6:straw})
assert tris() <= 5000
done('dad_young', limit=5000)
