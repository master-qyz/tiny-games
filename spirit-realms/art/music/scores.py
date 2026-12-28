"""每行八小节。调号、四分音符速度、主奏轮换、配器与节奏，随后和声与旋律成对。"""
from dataclasses import dataclass


@dataclass
class Score:
    key: str
    bpm: int
    solo: str             # 每段主奏，/ 后为后四小节
    band: str             # 分解、衬奏、答句、低音、长音
    figures: str          # 分解节奏，每段一型
    groove: str
    lines: str


songs = {
    # 标题：先上行三度，落回大六度。桥段经属七转入关系小调，再将动机拉宽。
    'title': Score('D', 96, 'pno/fl fl pno/koto fl/pno', 'steel pno koto ab str',
                   '0.213.2. 01.23.12 0.2..13. 012.321.', 'walk', """
D6 G9+ D/F# Asus Bm7 Em7 G6 A7
fs-a-b--a g---..efs a--fsde-fs e---..efs fs-abD--b g--fse--d g---.bag e--a..efs
G9+ A/G F#m7 B7 Em9 D/F# G6 Asus
b-agD--- E--DCs--a Cs-b-a--fs ds---..dsfs g-b-D--b a--fs.e-fs g---bag- e-----..
Bm7 F#m/A Gmaj D/F# Em7 Bm/D E7 Asus
.efsab--D Cs--a..fs- g-fsab--a a---..de e--fsga-b fs--d..de gs--ab--gs a----.efs
D6 G9+ F#m7 Bm7 Em9 Gm6 D/A A7
fs-a-b-aD D-E-D--b Cs--ba-fs- b----..a g-b-g--e bv--ag--e fs---.efsd e--cs..ee
"""),
    # 青岚：弱起的两短一长在木管、钢琴间传递，尾句留下吉他空拍。
    'verdant': Score('G', 101, 'cl/pno fl/cl nylon/pno cl/fl', 'nylon pizz koto ab str',
                     '0.21.31. .12.31.2 0.1.23.1 01.23.1.', 'field', """
G6 D/F# Em7 D6 C9+ G/B Am7 D7
.dgab--a a--fs..de g-abg--e fs---...d e-g-D--b g---.dga C-b-ag-e fs---..de
Cmaj D/C Bm7 E7 Am7 G/B C9+ Dsus
g-abC--b a--fs..ga b-DED--b b---..gs- a-b-C--a g--ab--g e--dg-a- a----...
Em9 Bm7 Cmaj G/D Am7 E7/G# Am7 D7
b--ag--fs d----.de e-g-b--C b-a-g--- ..eag--e gs-b-D--b C--bag-e d----.de
G6 Bm/F# Em7 G7/D Cmaj Cm6 G/D D7
.dgab-aD a--fs..dfs g-abe--b D--bv..gf e-g-D--b C-bvag--ev g---.ed- fs--a..d-
"""),
    'battle': Score('Em', 136, 'str/horn pno/str horn str/pno str/horn', 'pno steel koto eb str',
                    '0.21.23. 02.1.32. 0..21..3 012.30.2 0.21.321', 'run', """
Em C9+ G/B D Am7 Bm7 Cmaj B7
e.efsg-eb g--ed-e- g.abD-ba a---fs.de e.egab-a fs--d..dfs e-g-b--g fs--ds..ds-
Em D/F# G6 A7 C9+ G/B Am7 B7
e.b-gafs- a--fsd-fs- g-abD--b Cs--ba--g e.ega--e g--ba-g- a-C-ag-e fs---.dsfsb
Cmaj D/C Bm7 Em7 Am9 Em/G F#7 B7
C---b-ga a--fs..ab D--ba--fs g---..de e--ab-C- b--ge--b as-Cs-E-Cs- b----.fsds
Em Cmaj G D/F# Am7 Cmaj F#7 Bsus
e.efsg-be g--e..dg b.abD-E- D--a..fs- a.b-C-ba g--ed-eg fs-gsas-Cs-- b---.bag
Em7 G/D Cmaj A7/C# Em/B Am7 Bsus B7
g.efsg-ab D--ba--g e.g-b-CD E--Cs..ba b-efsg--e a--gC-ba fs..befs-e ds--fs..dsfs
"""),
    # 地火：低音先行，附点错开手鼓。B 段从降六级发亮。
    'ember': Score('Dm', 91, 'nylon/shak vc/biwa shak/nylon', 'biwa mar dul ab str',
                   '01..2.1. 0.21.32. .0.21.2.', 'sand', """
Dm7 C/D Bbmaj Asus Gm7 Dm/F Em7 A7
d--.a-gf e--dg--e f--.a-Ca e---..ed d-f-g--a f-ed..df g-a-b--g e--cs..ee
Bbmaj F/A C Gm7 Bb6 Dm/A Gm6 A7
f--ga-C- a---.agf g--e..de f--d..cd d--fg-af a--gf--d e-g-bv--g a----.ag
Dm7 Am/C Bbmaj F/A Gm7 Bb6 Asus A7
f--.a-gf e--da--g f--ga-C- C---..af g-f-d--f g--fd--c d---.ed- e--cs..ee
"""),
    'frost': Score('A', 69, 'box/pno fl pno/box', 'harp vib box ab slow',
                   '0..2.1.. .1.32..1 0.1..32.', 'snow', """
A9+ E/G# F#m7 Dmaj Bm7 A/C# D6 Esus
..gsab--- gs---.efs- a---..ab Cs---.... b--a.fs-e e---.e-fs fs-a-b--- b----...
Dmaj A/C# Bm7 F#m7 Dmaj C#m7 Bm9 E7
fs---.ab- Cs--ba--- fs---..ab a--gsfs--- ..efsa--b Cs--be--- fs--ab-Cs- b----.gs-
A9+ E/G# F#m7 C#m7 Dmaj Dm6 A/E E7
..gsab-Cs- b---.gsfs- a--efs--- e----... fs-a-Cs--a f--e.d-- e---..fs- gs---....
"""),
    'tide': Score('F', 63, 'pan/harp ep/fl pan/ep', 'harp pno vib ab slow',
                  '012.31 0.21.3 .12.32', 'sea', """
F9+ C/E Dm7 Am7 Bbmaj F/A Gm9 C7sus
a--gf- g---.e f--a-C a---.. d-ef-- a-gf-e d--fg- g----.
Dm7 C/E Fmaj A7 Bbmaj Am7 Gm7 C7
..aD-- C--g-a a-Ca-- e----. f-ga-C C-bvag- f-ed-f e---..
F6 C/E Dm7 Am/C Bbmaj Bbm6 F/C C7
a-gfed e---.g a-bvDCa a--e.. f-gf-- f--g-- f--a-g g---.e
"""),
    'sky': Score('C', 95, 'fl pno/fl str/pno fl/harp', 'harp steel dul ab str',
                 '0.213. .12.31 0..21. 012.32', 'soar', """
C9+ G/B Am7 G6 Fmaj C/E Dm7 Gsus
gabD-- b-ag-a C--ba- g---.e a-gf-- g-fe-d f-ged- d----.
Fmaj G/F Em7 A7 Dm7 Am/C F9+ G7
a-bCa- g--ab- b-DCb- Cs--a-. a-bC-- E--C-a g--a-g b----.
Am7 G/B Cmaj E7 Fmaj C/E Dm7 G7
e-fga- b--g-e g--C-b gs--e-. f-ga-- g--eg- a-gfe- d----.
C9+ Em7 Am7 Gm7 Fmaj Fm6 C/G G7
gabD-C b--g-b C--ED- bv--g-. a--gfe av--f-d e--g-- d---..
"""),
    'shade': Score('Bm', 71, 'cl/koto vc/box cl/koto', 'ep pizz koto ab slow',
                   '0..1..2. .2.1.3.. 0.2..1..', 'mist', """
Bm7 Gmaj Em9 F#7 Bm/D A6 Gmaj F#sus
fs---.d-e d----... ..e-fsg-- as---..gs- fs--d..efs fs---e--- d--b,.... cs-----..
Em7 Bm/D Gmaj A7 Bm7 D/A Em9 F#7
e--fsg--b a---fs--d ..db,b,--d a,----... b,--dfs--a fs--a..de g---.efs- fs----...
Bm7 D/A Gmaj F#7 Em7 Gmaj Bm/F# F#7
fs---.d-e fs--a..fs- g----.ba as---.... b---g--e d--b,...d fs---..e- cs---..ee
"""),
    'gear': Score('Bb', 111, 'mar/cl pizz/mar pno/cl mar/pno', 'pizz mar dul eb str',
                  '0.21.2.1 .12.31.2 01..2.3. 0.123.2.', 'gear', """
Bb6 F/A Gm7 Dm7 Ebmaj Bb/D Cm7 F7
d.ef.g-f c--a,..c. d.ef.g-a a--g.f-e ev-f.g-f. f--d..cf g.f.ev-dev c---..a,c
Ebmaj F/Eb Dm7 G7 Cm7 Bb/D Eb6 Fsus
g.abvC-bv. a--gf--a f.gaC-bv- b---..ag g.f.g-abv bv-agf-.. g-f.ev-c. c----...
Gm7 Bb/F Ebmaj D7 Gm7 Cm7 C7 F7
d-efg.f. d-efbv--- g---..fg fs-gaC-bv- bv--gf--d ev-f.g-fd e-fge--d f----.cf
Bb6 Dm7 Gm7 Fm7 Ebmaj Ebm6 Bb/F F7
d.ef.g-a f--a..gf g.bv.a-gf av--f..ev- g.f.ev-g. gv--ev..c- d-efbv-ag c---..a,c
"""),
    'primal': Score('Eb', 78, 'horn/fl str horn/shak', 'harp dul koto ab str',
                    '0.13.2.. 01.2.31. 0..21.32', 'earth', """
Eb9+ Bb/D Cm7 Gm7 Abmaj Eb/G Fm7 Bb7sus
ev--gbv--- f---..fg g-bvC--bv- f----.df ev--f--ev- g---..gf av--gf--ev f-----..
Abmaj Bb/Ab Gm7 C7 Fm7 Eb/G Ab6 Bb7
av-bv-C--av d--f..av- bv--ag--f e---..eg av-bv-C--av g--ev..fg f--evc--bv, f----...
Eb9+ Gm/D Cm7 Bb6 Abmaj Abm6 Eb/Bb Bb7
ev--gbv-C- bv---..gf g--bvC--g f---..df av--gC-bv- b--av..f- g---f-ev- f----.df
"""),
    'tomb': Score('Am', 67, 'shak/vc pno/shak vc/pno', 'koto harp dul ab slow',
                  '0..2..1. .1.2.3.. 0.1..2..', 'ruin', """
Am9 G/B Cmaj Esus Fmaj C/E Dm7 E7
e---.c-d d---.... e-g-b--- e---..b,- c--a,...c e----... f--ed--d e-----..
Dm7 Am/C Fmaj G6 Em7 Am7 Dm6 E7
f----.ef e--c..b,- c-e-a--- g---..ed b,--de--- c---..ed f--d..ef gs-----..
Am9 C/G Fmaj Em7 Dm7 Am/E Esus E7
e---.c-d e--gb--- a---..ge g----... f--ed--c e---..dc b,---..a,- b,----...
"""),
    'mirage': Score('E', 66, 'vib/fl box/ep fl/vib', 'ep harp box ab slow',
                    '.1.32. 0.2.13 01.2.3', 'dream', """
Emaj B/D# C#m7 G#m7 Amaj E/G# F#m7 Bsus
gs-ab-a fs---.. e-fsgs-- fs--..ds cs-dse-fs gs----. a-gsfs-e fs----.
Amaj G#m7 F#m7 C#m7 Amaj F#m7 F#7 B7
e-fsa-b b-ags-. a-bCs-b gs-fse.. ..gsab- Cs--a-- as-bCs-b b----.
Emaj B/D# C#m7 Bm7 Amaj Am6 E/B B7
gs-ab-- b-ags-fs e-fsgs-b a--fs-. gs-fse-a e-dc-- b,-csefs- fs---..
"""),
    'maw': Score('Cm', 70, 'bn/ep cl/vc ep/bn', 'mar pizz vib eb slow',
                 '0...2.1. 0.1..32. .1..02..', 'deep', """
Cm7 Dbmaj Abmaj G7 Cm/Eb Bb/D Dbmaj Gsus
c--.bv,--av, av,----... cdevfg--- f---d--- ev--dc--bv, bv,----..d f--evdv--c d----...
Abmaj Bb Cm7 Eb/G Fm7 Cm/Eb D7 G7
c---.ev-g f--d..df g---.abv- g----... av---.gf- ev-dc..ev- fs-----.. g----...
Cm7 Bb/D Abmaj Gm7 Fm7 Dbmaj Cm/G G7
ev--dc--bv, bv,---..df g--fev--ev d-----.. c--evf--g av-gf..dv- ev---..c- d---..b,-
"""),
    'boss': Score('Dm', 148, 'horn/str str/pno vc/horn pno/str str/horn', 'mar pno biwa eb str',
                  '01.2.10. 0.21.321 0..2.1.. 02.132.1 0.123.21', 'siege', """
Dm Eb/G Bbmaj A7 Dm/F C Gm7 A7
d--da.gf ev--.g-ev- f.gabv--a e--cs..ea f--def-a g--e..dg bv-agd--f e---.cs-e
Dm7 C/E Fmaj Bbmaj Gm7 Dm/A Em7 A7
d--d.fga g--e.g-c f-g-a-C- f---.af- g--gbv-DC f--df-a- b--ged-e cs---..cs-
Bbmaj F/A Gm7 Dm/F Ebmaj Bb/D Gm6 A7
d--fg-af a---.agf bv---..gbv a--fd--- ev--fg--bv f---..df bv--eg--g a----...
Dm Am/C Bbmaj G7 Dm/A Ebmaj Gm7 A7
a--da-gf e--c..de f-gabv-C- b---..ag a--fd--f g--fev-g- bv--ag-fd e--cs.e-a
Dm7 F/C Bbmaj A7 Dm/F Gm7 Asus A7
d--defga C---a-gf f.gabv--D Cs--a..ea f--da-gf bv--fg-ag e---.ed- cs--e..cs-
"""),
}
