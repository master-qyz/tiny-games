// 环境：天空、太阳与阴影、卡通海、云、远景小岛、海鸥、飞鱼，以及岛下面那头巨大的鲸鱼
import * as THREE from 'three';
import * as models from './models.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
function seeded(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const SUN = new THREE.Vector3(0.45, 0.78, -0.43).normalize();
const SEA_R = 3000;

// ---------- 情绪配色：颜色在前，标量在后，整体打平成一维数组做插值 ----------
const COL = ['zen', 'mid', 'hor', 'below', 'sun', 'hemS', 'hemG', 'seaS', 'seaM', 'seaD', 'cL', 'cS'];
const NUM = ['sunI', 'hemI', 'rays', 'stars', 'bow', 'amp', 'wind', 'glit'];
const MOODS = {
  day: { zen: 0x1c84e4, mid: 0x5cc0f8, hor: 0xd4f3ff, below: 0xb5e6f6, sun: 0xfff6e4, hemS: 0xc4e8ff, hemG: 0xe0bd8c, seaS: 0x8cf7de, seaM: 0x1cc3d6, seaD: 0x0b86d6, cL: 0xffffff, cS: 0xb4d6f4,
    sunI: 3.2, hemI: 1.8, rays: 0, stars: 0, bow: 0, amp: 1, wind: 1, glit: 1 },
  inhale: { zen: 0x3c6fa8, mid: 0x86b9bd, hor: 0xfbe6a4, below: 0xd9dcae, sun: 0xffe2a0, hemS: 0xd6e6cf, hemG: 0xd1b07c, seaS: 0xa4ecc4, seaM: 0x2fa9b4, seaD: 0x23669a, cL: 0xfff4d6, cS: 0xa3b9bd,
    sunI: 2.8, hemI: 1.5, rays: 0.1, stars: 0, bow: 0, amp: 1.7, wind: 12, glit: 0.8 },
  fever: { zen: 0x6d4be8, mid: 0xff74ae, hor: 0xffdf8c, below: 0xffc890, sun: 0xffe0a0, hemS: 0xffd0ea, hemG: 0xf0b47c, seaS: 0xb6ffdc, seaM: 0x35c0e6, seaD: 0x5a5be6, cL: 0xfff3d2, cS: 0xff9cc6,
    sunI: 3.3, hemI: 1.7, rays: 0.6, stars: 0, bow: 0, amp: 1.3, wind: 4, glit: 1.5 },
  boss: { zen: 0x2b2360, mid: 0x8a417e, hor: 0xff9363, below: 0xc96a66, sun: 0xffc090, hemS: 0xc9a4dc, hemG: 0xb0785c, seaS: 0x79cfc4, seaM: 0x3b6fa6, seaD: 0x33306f, cL: 0xffc29c, cS: 0x764480,
    sunI: 3.1, hemI: 1.45, rays: 0.12, stars: 0.35, bow: 0, amp: 1.8, wind: 5, glit: 1 },
  finale: { zen: 0x2a7de8, mid: 0x86d0ff, hor: 0xfff0c8, below: 0xe6ecd2, sun: 0xffe9b8, hemS: 0xd4ecff, hemG: 0xf0c48c, seaS: 0x9cfbe0, seaM: 0x22c6d8, seaD: 0x1180d0, cL: 0xffffff, cS: 0xf3c9d4,
    sunI: 3.5, hemI: 1.6, rays: 0.32, stars: 0, bow: 0.85, amp: 1.2, wind: 2, glit: 1.4 },
  sky: { zen: 0x0b2f9a, mid: 0x2b86ea, hor: 0xb6e6ff, below: 0x8fd0f4, sun: 0xfff3dc, hemS: 0xc2e2ff, hemG: 0xcfdcf0, seaS: 0x7cecdc, seaM: 0x1fb4d6, seaD: 0x0c6cbc, cL: 0xffffff, cS: 0xa9cdf6,
    sunI: 3.6, hemI: 1.7, rays: 0.1, stars: 1, bow: 0.5, amp: 0.6, wind: 2, glit: 0.6 },
};
const PAL = {};
{
  const c = new THREE.Color();
  for (const k in MOODS) {
    const a = new Float32Array(COL.length * 3 + NUM.length);
    COL.forEach((n, i) => { c.setHex(MOODS[k][n]); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; });
    NUM.forEach((n, i) => { a[COL.length * 3 + i] = MOODS[k][n]; });
    PAL[k] = a;
  }
}

// 远处深度平滑压缩进 (.9998, 1)：镜头 far 设多少都不会把天边切掉，前后次序也不乱
const FARCLAMP = '{ float fz=gl_Position.z/gl_Position.w; if(gl_Position.w>0.&&fz>.9998) gl_Position.z=gl_Position.w*(.9998+.000199*(1.-exp(-(fz-.9998)/.000199))); }';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// ---------- 几何拼装小工具 ----------
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, matrix, color) { // color: hex 或 (x,y,z,ny)=>hex（按三角形取色）
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = new THREE.Color();
    for (let i = 0; i < p.length; i += 9) {
      if (typeof color === 'function') c.setHex(color((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3, (n[i + 1] + n[i + 4] + n[i + 7]) / 3));
      else c.setHex(color);
      for (let k = 0; k < 9; k++) { this.p.push(p[i + k]); this.n.push(n[i + k]); }
      for (let k = 0; k < 3; k++) this.c.push(c.r, c.g, c.b);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const mat4 = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// ---------- 可平铺噪声贴图：R=细胞边缘线  G=柔和噪声  B=闪点 ----------
function noiseTexture() {
  const N = 256, data = new Uint8Array(N * N * 4), R = seeded(77);
  const cells = (n) => { const a = new Float32Array(n * n * 2); for (let i = 0; i < a.length; i++) a[i] = 0.12 + 0.76 * R(); return a; };
  const G1 = 9, G2 = 22, c1 = cells(G1), c2 = cells(G2);
  const vals = [4, 8, 16].map((n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = R(); return [n, a]; });
  const worley = (u, v, n, c, out) => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (((iy + j + n) % n) * n + ((ix + i + n) % n)) * 2;
      const d = Math.hypot(ix + i + c[k] - x, iy + j + c[k + 1] - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    out[0] = f1; out[1] = f2;
  };
  const w = [0, 0];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, o = (j * N + i) * 4;
    worley(u, v, G1, c1, w); data[o] = 255 * clamp((w[1] - w[0]) * 1.5, 0, 1);
    let s = 0, a = 0.55;
    for (const [n, arr] of vals) {
      const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
      const at = (p, q) => arr[(q % n) * n + (p % n)];
      s += a * lerp(lerp(at(ix, iy), at(ix + 1, iy), fx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy); a *= 0.5;
    }
    data[o + 1] = 255 * clamp(s / 0.9625, 0, 1);
    worley(u, v, G2, c2, w); data[o + 2] = 255 * clamp(1 - w[0] * 1.6, 0, 1);
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------- 天空 ----------
function makeSky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    uniforms: { uZen: U.zen, uMid: U.mid, uHor: U.hor, uBel: U.below, uSunC: U.sun, uRays: U.rays, uStars: U.stars, uBow: U.bow, uTime: U.time, uSun: { value: SUN } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform vec3 uZen,uMid,uHor,uBel,uSunC,uSun; uniform float uRays,uStars,uBow,uTime; varying vec3 vD;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec3 d=normalize(vD); float h=d.y;
  vec3 c=mix(uHor,uMid,smoothstep(0.,.26,h)); c=mix(c,uZen,smoothstep(.14,.92,h));
  c=mix(c,uBel,smoothstep(0.,-.30,h));
  float s=dot(d,uSun);
  vec3 r=normalize(cross(vec3(0,1,0),uSun)), u=cross(uSun,r);
  float an=atan(dot(d,r),dot(d,u));
  float ray=smoothstep(.42,.58,.5+.5*sin(an*11.+uTime*.35));
  c=mix(c,mix(c,vec3(1.,.95,.72),.55),ray*uRays*smoothstep(-.15,.25,h)*smoothstep(-.6,.9,s));
  // 星星：高空才看得到
  if(uStars>.01&&h>.02){ vec2 q=d.xz/(1.+h)*26.; vec2 id=floor(q), f=fract(q)-.5; float n=h21(id);
    float tw=.55+.45*sin(uTime*2.4+n*60.); vec2 o=f-(vec2(h21(id+3.),h21(id+7.))-.5)*.7; float l=length(o);
    float st=smoothstep(.055,.02,l)+smoothstep(.17,.0,l)*smoothstep(.02,.0,min(abs(o.x),abs(o.y)))*step(.9,n);
    c+=st*step(.66,n)*tw*uStars*smoothstep(.18,.7,h); }
  // 彩虹
  if(uBow>.01){ vec3 bc=normalize(vec3(-.55,-.22,.83)); float a=degrees(acos(clamp(dot(d,bc),-1.,1.))); float k=(a-37.)/6.5;
    if(k>0.&&k<1.){ vec3 hu=clamp(abs(fract(mix(.78,0.,k)+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);
      c=mix(c,mix(hu,vec3(1.),.35),smoothstep(0.,.15,k)*smoothstep(1.,.85,k)*smoothstep(-.02,.12,h)*uBow*.6); } }
  // 太阳：圆盘 + 柔光圈
  float g=max(s,0.);
  c+=uSunC*(pow(g,900.)*.5+pow(g,60.)*.22+pow(g,9.)*.13);
  c=mix(c,mix(uSunC,vec3(1.),.35),smoothstep(.9966,.9969,s)*.38);
  c=mix(c,vec3(1.,.995,.93),smoothstep(.9982,.99845,s));
  c+=(h21(gl_FragCoord.xy*.017)-.5)/200.;
  gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  m.frustumCulled = false; m.renderOrder = -1000; m.matrixAutoUpdate = false;
  return m;
}

// ---------- 大海 ----------
function seaGeometry(seg, rings) {
  const pos = [0, 0, 0], idx = [];
  const rad = [];
  for (let i = 1; i <= 5; i++) rad.push(i * 10.4);
  for (let i = 1; i <= rings; i++) rad.push(52 * Math.pow(SEA_R / 52, i / rings));
  for (const r of rad) for (let k = 0; k < seg; k++) pos.push(Math.cos(k / seg * TAU) * r, 0, Math.sin(k / seg * TAU) * r);
  for (let k = 0; k < seg; k++) idx.push(0, 1 + (k + 1) % seg, 1 + k);
  for (let j = 0; j < rad.length - 1; j++) for (let k = 0; k < seg; k++) {
    const a = 1 + j * seg + k, b = 1 + j * seg + (k + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const RIPN = 6;
// 露在水面上的"礁石"：x, z, 半径（两只眼皮 + 背脊四块），海面在它们周围画泡沫
const ROCKS = [[25, 99, 6.4], [-25, 99, 6.4], [0, -84, 4.6], [2.5, -97, 3.4], [-1.5, -109, 3.0], [1, -120, 2.1]];
function makeSea(U, noise) {
  const rip = []; for (let i = 0; i < RIPN; i++) rip.push(new THREE.Vector4(0, 0, 99, 0));
  const uni = {
    uTime: U.time, uAmp: U.amp, uGlit: U.glit, uS: U.seaS, uM: U.seaM, uD: U.seaD, uHor: U.hor, uZen: U.mid, uSunC: U.sun,
    uSun: { value: SUN }, uNoise: { value: noise }, uRip: { value: rip }, uInner: { value: 56 }, uWhale: { value: 0.3 },
    uMap: { value: null }, uHasMap: { value: 0 }, uHalf: { value: 76.8 }, uRockA: { value: 1 }, uHeadF: { value: 0 }, uTail: { value: new THREE.Vector4(0, -140, 20, 0) }, uRock: { value: ROCKS.map((k) => new THREE.Vector3(k[0], k[1], k[2])) },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true, toneMapped: false, uniforms: uni, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8,
    vertexShader: `uniform float uTime,uAmp; varying vec3 vW; varying vec2 vSl;
void main(){ vec3 p=position; float r=length(p.xz); float A=uAmp*mix(.05,1.,smoothstep(62.,105.,r))*(1.-smoothstep(500.,1200.,r)); float t=uTime;
  float a=p.x*.085+t*.9, b=p.z*.11-t*1.05+p.x*.035, c=(p.x+p.z)*.19+t*1.5;
  p.y=.03+A*(.42*sin(a)+.36*sin(b)+.13*sin(c));
  vSl=A*vec2(.42*.085*cos(a)+.36*.035*cos(b)+.13*.19*cos(c), .36*.11*cos(b)+.13*.19*cos(c));
  vec4 w=modelMatrix*vec4(p,1.); vW=vec3(p.x,w.y,p.z); gl_Position=projectionMatrix*viewMatrix*w; ${FARCLAMP} }`,
    fragmentShader: `uniform sampler2D uNoise,uMap; uniform float uTime,uAmp,uGlit,uInner,uWhale,uHasMap,uHalf;
uniform vec3 uS,uM,uD,uHor,uZen,uSunC,uSun; uniform vec4 uRip[${RIPN}]; uniform vec3 uRock[6]; uniform float uRockA,uHeadF; uniform vec4 uTail; varying vec3 vW; varying vec2 vSl;
void main(){ vec2 p=vW.xz; float r=length(p); if(r<uInner) discard;
  float t=uTime; vec3 V=cameraPosition-vec3(p.x,vW.y,p.y); float dist=length(V); V/=dist;
  vec4 n1=texture2D(uNoise,p*.022+t*vec2(.0055,.0035)), n2=texture2D(uNoise,p*.0125-t*vec2(.0035,.0055));
  vec4 n3=texture2D(uNoise,p*.0034+t*.0008);
  float a=atan(p.y,p.x);
  float coast=64.+1.8*sin(a*3.+1.)+1.3*sin(a*5.+4.)+(n3.g-.5)*3.;
  float dep=(r-coast)*.42, wet=1.;
  if(uHasMap>.5){ vec2 uv=(p/uHalf*.5+.5)*(192./193.)+.5/193.; float m=max(abs(p.x),abs(p.y));
    if(m<uHalf){ vec4 k=texture2D(uMap,uv); float md=k.r*6.4-1.; dep=mix(md,max(md,dep),max(smoothstep(3.,5.2,md),smoothstep(uHalf-4.,uHalf,m))); wet=k.g; } }
  if(wet<.03) discard;
  // 深浅
  float dw=dep+(n2.g-.5)*1.3;
  float deep=smoothstep(82.,330.,r+(n3.g-.5)*70.);
  vec3 c=mix(uS,uM,smoothstep(.0,3.6,dw)); c=mix(c,uD,smoothstep(3.2,9.,dw)*.42+deep*.58);
  c=mix(c,uD*vec3(.70,.84,.90),smoothstep(.50,.60,n3.g)*.40*smoothstep(80.,160.,r));   // 大块暗流
  // 鲸鱼的影子：先是隐约，后来就很明显了
  { vec2 q=vec2(p.x/108.,p.y/178.); float e=length(q)+(n2.g-.5)*.10; float tail=length(vec2(p.x/46.,(p.y+196.)/17.))+(n2.g-.5)*.2;
    float sh=max(smoothstep(1.06,.86,e),smoothstep(1.05,.8,tail)); c=mix(c,c*vec3(.36,.50,.66),sh*uWhale*smoothstep(70.,84.,r)); }
  float near=1.-smoothstep(60.,420.,dist);
  // 细胞状波纹线
  vec2 wp=p+vec2(n2.g-.5,n1.g-.5)*13.+vec2(sin(p.y*.23+t*.5),cos(p.x*.21-t*.45))*1.1;
  vec4 nc=texture2D(uNoise,wp*.0155+t*vec2(.002,-.0015));
  float patchy=smoothstep(.40,.66,n3.g*.45+n2.g*.55), cw=.03+.13*patchy*mix(1.,.6,deep);
  float cell=smoothstep(cw,cw*.45,nc.r)*smoothstep(.08,.6,patchy)*(1.-smoothstep(120.,520.,dist));
  c=mix(c,mix(uS,vec3(1.),.30),cell*(.12+.30*near)*mix(1.,.5,deep));
  float cr=vSl.x*2.+vSl.y*2.; c*=1.+clamp(cr*.55,-.12,.16);
  // 反光与天色
  vec3 N=normalize(vec3(-vSl.x*1.4+(n1.g-.5)*.22, 1., -vSl.y*1.4+(n2.g-.5)*.22));
  float fr=pow(1.-max(dot(V,N),0.),4.); c=mix(c,mix(uZen,uHor,.35),fr*.42);
  vec4 ng=texture2D(uNoise,vec2(p.x*.031+p.y*.012,p.y*.055)+t*vec2(.011,.006));
  float sp=pow(max(dot(reflect(-V,N),uSun),0.),44.);
  c+=uSunC*sp*.10*uGlit;
  float gl=smoothstep(.62,.72,sp*(.10+ng.b*(.75+.75*n1.b))*uGlit); c=mix(c,vec3(1.,.99,.92),gl*.85);
  float tw=smoothstep(.78,.92,n1.b*.55+ng.b*.55)*(.12+sp*.5); c+=tw*uGlit*.5;
  // 岸边泡沫：一道贴岸 + 两道往岸上推的浪线
  float nz=n1.g*.6+n2.g*.4; float br=.10*sin(t*1.1+a*6.);
  float fd=dep+br+(nz-.5)*.9, foam=smoothstep(.34,.20,fd)*mix(1.,.30+.5*smoothstep(.10,.04,n1.r),smoothstep(-.25,-.8,fd));
  float w=fract(dep*.42+t*.13+(nz-.5)*.55), aa=fwidth(dep)*.42+.012;
  float line=smoothstep(0.,aa,w)*smoothstep(.20+aa,.20,w)*smoothstep(3.6,.4,dep)*step(.0,dep);
  line*=smoothstep(.36,.50,nz+.25*(1.-dep*.25));
  float lace=smoothstep(.13,.05,nc.r)*smoothstep(1.7,.3,dep);
  foam=max(foam,max(line*.92,lace*.85));
  for(int i=0;i<6;i++){ vec3 q=uRock[i]; float d=distance(p,q.xy)-q.z+(nz-.5)*2.2; foam=max(foam,uRockA*(smoothstep(1.1,.7,d+.3*sin(t*1.2+float(i)))+.75*smoothstep(.35,.1,abs(d-1.5-1.6*fract(t*.22+float(i)*.17)))*(1.-fract(t*.22+float(i)*.17)))); }
  if(uTail.w>.01){ vec2 q=(p-uTail.xy)/vec2(1.,.55); float d=length(q)-uTail.z+(nz-.5)*3.; foam=max(foam,uTail.w*(smoothstep(1.6,1.,abs(d))+.6*smoothstep(.6,.2,abs(d-2.-3.*fract(t*.3)))*(1.-fract(t*.3)))); }
  if(uHeadF>.01){ vec2 q=vec2(p.x,p.y-108.), e=abs(q)/vec2(94.,q.y<0.?20.5:50.); float pn=q.y<0.?4.:1.75, g=pow(pow(e.x,pn)+pow(e.y,pn),1./pn), d=length(q)*(1.-1./max(g,.01))+(nz-.5)*1.6;
    foam=max(foam,uHeadF*(smoothstep(1.4,.8,abs(d-.6+.5*sin(t*1.1+p.x*.1)))+.6*smoothstep(.4,.1,abs(d-2.2-2.5*fract(t*.2)))*(1.-fract(t*.2)))); } // 鲸鱼额头的水线
  // 外海的小白浪
  float cap=smoothstep(.70,.76,n2.g*.62+n1.b*.42+cr*.35*uAmp)*smoothstep(74.,100.,r)*(1.-smoothstep(250.,700.,dist)); foam=max(foam,cap*.8);
  for(int i=0;i<${RIPN};i++){ vec4 q=uRip[i]; if(q.z<3.){ float d=distance(p,q.xy), k=q.z/3., R=q.w*(1.-pow(1.-k,2.5)); d+=(nz-.5)*q.w*.16;
    float o=smoothstep(q.w*.10*(1.-k)+.05,0.,abs(d-R))+.8*smoothstep(q.w*.07*(1.-k)+.03,0.,abs(d-R*.62))+smoothstep(q.w*.45,0.,d)*smoothstep(.45,.0,k); foam=max(foam,min(1.,o)*(1.-k*k)); } }
  c=mix(c,mix(vec3(1.),uHor,.10),foam*.96);
  float fog=1.-exp(-pow(dist/1250.,2.)); fog=max(fog,smoothstep(1500.,2800.,r)); c=mix(c,uHor,fog);
  float al=mix(.55,1.,smoothstep(.0,3.0,dep)); al=max(al,smoothstep(70.,80.,r)*step(uHasMap,.5)); al=max(al,smoothstep(72.,80.,r)); al=max(al,foam);
  gl_FragColor=vec4(c,al);${OUT}}`,
  });
  const mesh = new THREE.Mesh(seaGeometry(160, 88), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -5;
  return { mesh, uni, rip, at: 0 };
}

// ---------- 云 ----------
function cloudGeometry(seed, puffs, detail) {
  const R = seeded(seed), P = [], N = [], I = [];
  const sph = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const sp = sph.attributes.position.array, si = sph.index.array;
  for (let k = 0; k < puffs; k++) {
    const u = puffs === 1 ? 0 : k / (puffs - 1) * 2 - 1;                 // 两头小中间大的馒头云
    const big = 0.30 + 0.34 * (1 - u * u) + R() * 0.10;
    const cx = u * 1.05 + (R() - 0.5) * 0.16, cy = big * 0.62 + (k % 2) * 0.16 * (1 - u * u), cz = (R() - 0.5) * 0.62;
    const b = P.length / 3;
    for (let i = 0; i < sp.length; i += 3) {
      const x = cx + sp[i] * big, z = cz + sp[i + 2] * big * 0.92; let y = cy + sp[i + 1] * big * 0.92;
      let nx = sp[i], ny = sp[i + 1], nz = sp[i + 2];
      if (y < 0) { y *= 0.12; ny = -1; }                                 // 平底
      P.push(x, y, z);
      nx = nx * 0.8 + x * 0.2; ny = ny * 0.8 + (y - 0.3) * 0.3; nz = nz * 0.8 + z * 0.2; // 法线往整体圆靠拢，减少接缝
      const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l);
    }
    for (let i = 0; i < si.length; i++) I.push(si[i] + b);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}
function cloudMaterial(U) {
  return new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { uL: U.cL, uSh: U.cS, uHor: U.hor, uSunC: U.sun, uSun: { value: SUN } },
    vertexShader: `varying vec3 vN,vW; varying float vH; void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vH=position.y;
  vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*w; ${FARCLAMP} }`,
    fragmentShader: `uniform vec3 uL,uSh,uHor,uSunC,uSun; varying vec3 vN,vW; varying float vH;
void main(){ vec3 n=normalize(vN), v=cameraPosition-vW; float d=length(v); v/=d;
  float l=dot(n,uSun)*.46+n.y*.46+vH*.30;
  vec3 c=mix(uSh*vec3(.86,.90,.96),uSh,smoothstep(-.55,-.15,l)); c=mix(c,mix(uSh,uL,.66),smoothstep(-.06,.10,l)); c=mix(c,uL,smoothstep(.30,.48,l));
  float rim=pow(1.-max(dot(n,v),0.),2.5); c=mix(c,uL,rim*.45*smoothstep(-.3,.3,n.y));
  c+=uSunC*pow(max(dot(-v,uSun),0.),8.)*rim*.35;
  c=mix(c,uHor,(1.-exp(-pow(d/1150.,2.)))*.72);
  gl_FragColor=vec4(c,1.);${OUT}}`,
  });
}

// ---------- 远处小岛 / 帆船 / 飞鱼 ----------
function islandsGeometry() {
  const B = new Builder(), R = seeded(4242);
  const palm = (x, y, z, s) => {
    const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3.4, 5); trunk.translate(0, 1.7, 0);
    const lean = (R() - 0.5) * 0.5;
    B.add(trunk, mat4(x, y, z, s, s, s, 0, 0, lean), 0xb08456);
    const tx = x - Math.sin(lean) * 3.4 * s, ty = y + Math.cos(lean) * 3.4 * s;
    for (let i = 0; i < 6; i++) { const leaf = new THREE.ConeGeometry(0.42, 2.1, 4); leaf.translate(0, 1.05, 0); B.add(leaf, new THREE.Matrix4().makeTranslation(tx, ty, z).multiply(new THREE.Matrix4().makeRotationY(i / 6 * TAU + s)).multiply(mat4(0, 0, 0, s, s, s * 0.45, 1.75, 0, 0)), i % 2 ? 0x37b357 : 0x55cc62); }
  };
  const hill = (x, z, w, h, d, kind) => {
    const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position.array, k1 = R() * 9, k2 = R() * 9;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] < 0) p[i + 1] = 0;
      const a = Math.atan2(p[i + 2], p[i]), y = p[i + 1], q = 1 + 0.16 * Math.sin(a * 3 + k1) + 0.09 * Math.sin(a * 5 + k2 + y * 4);
      const pow = kind === 1 ? Math.pow(y, 1.7) : y; p[i] *= q * (kind === 1 ? 1 - y * 0.35 : 1); p[i + 2] *= q * (kind === 1 ? 1 - y * 0.35 : 1);
      p[i + 1] = kind === 1 && y > 0.97 ? 0.82 : pow;
    }
    g.computeVertexNormals();
    B.add(g, mat4(x, -1.2, z, w, h, d), (px, py, pz, ny) => { const q = (py + 1.2) / h + (R() - 0.5) * 0.05; return py < 1.6 ? 0xffe9b0 : kind === 1 ? (q < 0.40 ? (R() < 0.5 ? 0x74d383 : 0x66c878) : q < 0.76 ? (R() < 0.5 ? 0xb09a96 : 0xa48e8c) : 0xff8a5a) : ny < 0.42 ? 0xcdb48e : R() < 0.5 ? 0x82dc86 : 0x74d27c; });
    // 一团团的树冠
    const n = kind === 1 ? 16 : 13;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, q = kind === 1 ? 0.68 + R() * 0.2 : 0.15 + R() * 0.62, y = Math.sqrt(1 - q * q), s = Math.min(w, d) * (0.10 + R() * 0.09) * (kind === 1 ? 0.7 : 1);
      B.add(new THREE.IcosahedronGeometry(1, 1), mat4(x + Math.cos(a) * q * w, (kind === 1 ? Math.pow(y, 1.7) : y) * h - 0.5 + s * 0.35, z + Math.sin(a) * q * d, s, s * 0.95, s, 0, R() * 6, 0), R() < 0.5 ? 0x4fbd68 : 0x5fcb74);
    }
  };
  const spots = [[0.55, 430, 0], [1.75, 620, 1], [2.65, 520, 0], [3.75, 400, 2], [4.55, 680, 0], [5.55, 560, 1]];
  for (const [a, r, kind] of spots) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = r / 430;
    if (kind === 1) { hill(x, z, 62 * s, 74 * s, 58 * s, 1); hill(x + 46 * s, z + 18 * s, 34 * s, 20 * s, 28 * s, 0); }
    else if (kind === 2) { // 三块小礁岛 + 棕榈
      hill(x, z, 34 * s, 13 * s, 26 * s, 0); hill(x - 46 * s, z + 12 * s, 18 * s, 8 * s, 15 * s, 0); hill(x + 40 * s, z - 14 * s, 14 * s, 22 * s, 13 * s, 0);
      for (let i = 0; i < 5; i++) palm(x + (R() - 0.5) * 34 * s, 8.6 * s, z + (R() - 0.5) * 16 * s, (2.2 + R() * 1.4) * s);
    } else { hill(x, z, 58 * s, 26 * s, 44 * s, 0); hill(x + 38 * s, z - 10 * s, 36 * s, 42 * s, 32 * s, 0); hill(x - 44 * s, z + 8 * s, 30 * s, 17 * s, 26 * s, 0); for (let i = 0; i < 3; i++) palm(x - 44 * s + (R() - 0.5) * 24 * s, 13.5 * s, z + (R() - 0.5) * 14 * s, (2.4 + R()) * s); }
  }
  return B.build();
}
function boatGeometry(sail) {
  const B = new Builder();
  const hull = new THREE.SphereGeometry(1, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2); B.add(hull, mat4(0, 1.1, 0, 1.5, 1.7, 3.6), 0xffffff);
  B.add(new THREE.CylinderGeometry(1, 1, 0.3, 12), mat4(0, 1.15, 0, 1.6, 1, 3.75), sail);
  B.add(new THREE.CylinderGeometry(0.1, 0.12, 8, 5), mat4(0, 5, 0.3), 0x9a6a3c);
  const s = new THREE.BufferGeometry(); // 两片帆（双面）
  const tri = [0, 1.9, 0, 0, 8.6, 0, 0, 1.9, -3.4, 0, 1.9, 0.7, 0, 8.2, 0.5, 0, 1.9, 3.1], b = [];
  for (let k = 0; k < 2; k++) { const t = tri.slice(k * 9, k * 9 + 9); b.push(...t, t[0], t[1], t[2], t[6], t[7], t[8], t[3], t[4], t[5]); }
  s.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); s.computeVertexNormals();
  let k = 0; B.add(s, null, () => (k++ < 2 ? sail : 0xffffff));
  return B.build();
}
function fishGeometry(col, belly) {
  const B = new Builder();
  B.add(new THREE.SphereGeometry(1, 12, 9), mat4(0, 0, 0, 0.42, 0.55, 1), (x, y) => (y < -0.12 ? belly : col));
  B.add(new THREE.ConeGeometry(0.6, 0.8, 4), mat4(0, 0, -1.2, 0.3, 1, 1, Math.PI / 2, 0, 0), col);
  B.add(new THREE.ConeGeometry(0.3, 0.7, 4), mat4(0, 0.6, -0.1, 0.3, 1, 1, -0.7, 0, 0), col);
  for (const s of [-1, 1]) { B.add(new THREE.SphereGeometry(0.17, 8, 6), mat4(s * 0.3, 0.14, 0.62), 0xffffff); B.add(new THREE.SphereGeometry(0.1, 6, 5), mat4(s * 0.41, 0.15, 0.67), 0x1d1a16); }
  return B.build();
}

// 内置备用海鸥
function fallbackGull() {
  const g = new THREE.Group(), white = new THREE.MeshLambertMaterial({ color: 0xffffff }), org = new THREE.MeshLambertMaterial({ color: 0xffa52e }), dark = new THREE.MeshLambertMaterial({ color: 0x55606a, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), white); body.scale.set(0.8, 0.8, 1.7);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 5), org); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.04, 0.54);
  g.add(body, beak);
  const wg = new THREE.PlaneGeometry(0.85, 0.36); wg.rotateX(-Math.PI / 2); wg.translate(0.45, 0, 0);
  const wings = [1, -1].map((s) => { const h = new THREE.Group(), w = new THREE.Mesh(wg, dark); h.scale.x = s; h.add(w); g.add(h); return h; });
  return { group: g, update(dt, t) { const f = Math.sin(t * 7) * 0.55 * (Math.sin(t * 0.6) > -0.2 ? 1 : 0.15); wings[0].rotation.z = f; wings[1].rotation.z = -f; } };
}

// ---------- 鲸鱼 ----------
const LIFT = 17, H0 = 72, H1 = 104;   // 头部抬升量与过渡区间（沿 +Z）
const WHALE = { top: 0x3f79bd, dark: 0x2f5f9e, belly: 0xf7ecd6, groove: 0xdcc7a6 };
function whaleBodyGeometry() {
  // z, 半宽, 顶, 底
  const K = [[-160, 0, -20, -22], [-154, 24, -13, -32], [-136, 48, -7.5, -42], [-110, 80, -4.6, -58], [-80, 100, -4.2, -70], [-40, 105, -4.2, -76], [0, 106, -4.2, -80], [50, 105, -4.2, -82], [82, 101, -4.6, -80], [118, 88, -6.5, -73], [140, 66, -8, -62], [156, 40, -14, -48], [164, 0, -28, -32]];
  const NZ = 92, NA = 72, st = [];
  for (let i = 0; i <= NZ; i++) {
    const u = i / NZ, z = lerp(-160, 164, 0.5 - 0.5 * Math.cos(u * Math.PI) * (0.72 + 0.28 * Math.abs(2 * u - 1)));
    let k = 0; while (k < K.length - 2 && z > K[k + 1][0]) k++;
    const a = K[k], b = K[k + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    st.push([z, Math.sqrt(lerp(a[1] * a[1], b[1] * b[1], t)), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]);
  }
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < NZ; i++) for (let c = 2; c < 4; c++) st[i][c] = (st[i - 1][c] + 2 * st[i][c] + st[i + 1][c]) / 4;
  const pos = [], side = [], idx = [];
  for (let i = 0; i <= NZ; i++) for (let j = 0; j <= NA; j++) {
    const [z, hw, top, bot] = st[i], a = j / NA * TAU, c = Math.cos(a), s = Math.sin(a);
    const yc = top - 0.36 * (top - bot);
    const x = hw * Math.sign(c) * Math.pow(Math.abs(c), s > 0 ? 0.42 : 0.9);
    let y = s > 0 ? yc + (top - yc) * Math.pow(s, 0.3) : yc + (bot - yc) * Math.pow(-s, 0.85);
    // 背部中间凹下去藏在岛底下，免得从坑里穿出来
    if (s > 0) y -= 13 * smooth(72.5, 60, Math.hypot(x, z));
    pos.push(x, y, z); side.push(s);
  }
  for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(side, 1));
  g.computeVertexNormals();
  return g;
}
// 扁叶片（胸鳍 / 尾鳍半边）：根部在原点，沿 +X 伸出
function leafGeometry(len, chord, thick, sweep) {
  const NU = 16, NV = 14, pos = [], idx = [], side = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = i / NU, a = j / NV * TAU, w = chord * (0.62 + 0.55 * Math.sin(u * 2.3)) * Math.pow(Math.max(0, 1 - Math.pow(u, 3.2)), 0.7);
    pos.push(u * len, Math.sin(a) * thick * (1 - u * 0.8) * 0.5, Math.cos(a) * w * 0.5 - sweep * u * u); side.push(Math.sin(a) > -0.05 ? 1 : -1);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(side, 1)); g.computeVertexNormals();
  return g;
}
function tailGeometry() { // 尾柄：沿 -Z 渐细
  const NZ = 18, NA = 24, pos = [], idx = [], side = [];
  for (let i = 0; i <= NZ; i++) for (let j = 0; j <= NA; j++) {
    const u = i / NZ, a = j / NA * TAU, k = Math.pow(1 - u, 1.25), rx = 5 + 29 * k, ry = 3.4 + 13 * k;
    pos.push(Math.cos(a) * rx, Math.sin(a) * ry, 6 - u * 60); side.push(Math.sin(a));
  }
  for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(side, 1)); g.computeVertexNormals();
  return g;
}
function whaleMaterial(uHead, uSink, body) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const C = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHead = uHead; sh.uniforms.uSink = uSink;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS; varying vec3 vO,vW2; uniform float uHead,uSink;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${body ? `float hk=clamp((position.z-${H0}.)/${H1 - H0}.,0.,1.); objectNormal.z-=6.*hk*(1.-hk)/${H1 - H0}.*uHead*objectNormal.y; objectNormal=normalize(objectNormal);` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vS=aS; vO=position; ${body ? `transformed.y+=uHead*smoothstep(${H0}.,${H1}.,position.z)-uSink*10.*(1.-smoothstep(78.,91.,length(position.xz)))*step(0.,aS);` : ''} vW2=transformed;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vO,vW2;')
      .replace('#include <color_fragment>', body ? `
{ float z=vO.z, sb=-.36+.30*smoothstep(150.,96.,z)*smoothstep(60.,96.,z);           // 肚皮分界，头部那段弯成笑
  vec3 up=mix(${C(WHALE.top)},${C(WHALE.dark)},smoothstep(.75,.2,vS)*.55);
  vec2 q=floor(vO.xz/9.), f=fract(vO.xz/9.)-.5; float h=fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);
  up=mix(up,vec3(.45,.68,.90),step(.80,h)*step(length(f),.12+.16*h)*step(.3,vS));      // 浅色斑点
  up=mix(up,vec3(.35,.62,.90),smoothstep(6.,12.5,vW2.y)*.35*step(80.,z));                       // 头顶受光更亮
  { vec2 e=vec2((abs(vO.x)-47.)/11.,(z-92.)/5.5); up=mix(up,vec3(1.,.50,.60),smoothstep(1.,.35,length(e))*.75*step(.3,vS)); } // 腮红
  float gr=smoothstep(.30,.42,abs(fract(vO.x*.155)-.5)); vec3 be=mix(${C(WHALE.belly)},${C(WHALE.groove)},gr*smoothstep(-.42,-.6,vS)*smoothstep(-80.,-20.,z));
  float aa=fwidth(vS)+.004; diffuseColor.rgb=mix(be,up,smoothstep(sb-aa,sb+aa,vS));
  float mw=.045*smoothstep(88.,104.,z); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.05,.12),smoothstep(mw+aa,mw,abs(vS-sb))*step(88.,z)); }` : `
diffuseColor.rgb=mix(${C(WHALE.belly)},${C(WHALE.top)},smoothstep(-.42,-.36,vS));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.20;');
  };
  m.customProgramCacheKey = () => (body ? 'whaleB' : 'whaleP');
  return m;
}
const EYE_R = 8.8;
// state: 上眼皮角(-1.1 睁大 .. 0.3 闭)、下眼皮角、瞳孔、倾斜（正=难过，负=凶）、眉毛高度
const EYES = {
  calm: [-0.42, -0.95, 1.0, 0.06, 0], inhale: [-1.15, -1.1, 0.55, 0.22, 1], sneeze: [0.22, 0.2, 0.6, -0.42, -0.6],
  pain: [-0.3, -0.25, 0.62, 0.42, 0.5], joy: [-1.15, -0.30, 1.32, 0, 2.3],
};
function makeWhale() {
  const g = new THREE.Group(); g.name = 'whale';
  const uHead = { value: 0 }, uSink = { value: 1 }; // uSink：在海里时背部边缘再沉一点，免得从浅滩透出来；起飞后升上来盖住海床
  const bodyMat = whaleMaterial(uHead, uSink, true), partMat = whaleMaterial(uHead, uSink, false);
  const body = new THREE.Mesh(whaleBodyGeometry(), bodyMat); g.add(body);
  const fg = leafGeometry(76, 40, 8, 26), fins = [];
  for (const s of [1, -1]) { const h = new THREE.Group(); h.position.set(s * 94, -36, 48); h.scale.x = s; const m = new THREE.Mesh(fg, partMat); m.frustumCulled = false; h.add(m); g.add(h); fins.push(h); }
  const tail = new THREE.Group(); tail.position.set(0, -19, -128);
  tail.add(new THREE.Mesh(tailGeometry(), partMat));
  const fluke = new THREE.Group(); fluke.position.set(0, 0, -50); tail.add(fluke);
  const lg = leafGeometry(34, 25, 5, 15);
  for (const s of [1, -1]) { const m = new THREE.Mesh(lg, partMat); m.scale.x = s; m.position.x = -s * 2; fluke.add(m); }
  g.add(tail);
  // 背脊小疙瘩：没揭示时看着就是一串礁石
  const kb = new Builder(), R = seeded(9);
  const rock = (x, y, z, s, sy) => { // 疙疙瘩瘩的石头
    const q = new THREE.IcosahedronGeometry(1, 2), p = q.attributes.position.array, k = R() * 20;
    for (let i = 0; i < p.length; i += 3) { const d = 1 + 0.17 * Math.sin(p[i] * 3.1 + k) * Math.cos(p[i + 2] * 3.7 - k) + 0.09 * Math.sin(p[i + 1] * 6 + p[i] * 5 + k); p[i] *= d; p[i + 1] *= d; p[i + 2] *= d; }
    q.computeVertexNormals(); return [q, mat4(x, y, z, s, sy, s * 1.1, 0, R() * 6, 0)];
  };
  const tone = (px, py, pz, ny) => (ny > 0.72 ? 0xffffff : ny > 0.2 ? 0xe2e4e6 : 0xbcc2c8);
  const KN = [[-84, 0, 7.4, 1.9], [-97, 2.5, 6.0, 1.3], [-109, -1.5, 5.0, 1.5], [-120, 1, 3.8, 1.0]]; // z, x, 半径, 露出高度
  for (const [z, x, s, y] of KN) {
    kb.add(...rock(x, y - s * 1.1, z, s, s * 1.15), tone);
    for (let i = 0; i < 4; i++) { const a = R() * TAU, r = s * 0.55; kb.add(new THREE.CylinderGeometry(0.28, 0.6, 0.7, 6), mat4(x + Math.cos(a) * r, y - s * 0.22, z + Math.sin(a) * r * 1.2), 0xf2e6cc); }
  }
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const knobs = new THREE.Mesh(kb.build(), rockMat); g.add(knobs);

  // 眼皮上糊的一层礁石壳：揭示时垮掉沉下去
  const shells = [], shMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x98a5ac });
  for (const s of [1, -1]) {
    const b = new Builder();
    b.add(...rock(0, -4.6, 0, 8.2, 8.0), tone); b.add(...rock(6.2 * s, -2.6, 2.5, 3.4, 3.6), tone); b.add(...rock(-5.4 * s, -2.9, -3.6, 3.0, 3.4), tone); b.add(...rock(2.6 * s, 2.0, -1.4, 3.1, 2.2), tone);
    for (let i = 0; i < 7; i++) { const a = R() * TAU, r = 3 + R() * 3; b.add(new THREE.CylinderGeometry(0.3, 0.62, 0.7, 6), mat4(Math.cos(a) * r, 2.7 - r * 0.28, Math.sin(a) * r, 1, 1, 1, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5), 0xfff3da); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 7.6; b.add(new THREE.IcosahedronGeometry(1, 0), mat4(Math.cos(a) * r, 0, Math.sin(a) * r, 0.95, 0.4, 0.95, 0, a, 0), 0xb8e07a); } // 水线海草
    const m = new THREE.Mesh(b.build(), shMat); m.position.set(25 * s, 0, 99); g.add(m); shells.push(m);
  }

  // 眼睛
  const ballG = new THREE.SphereGeometry(EYE_R, 36, 24), lidG = new THREE.SphereGeometry(1, 32, 14, 0, TAU, 0, Math.PI / 2);
  const lidMat = new THREE.MeshLambertMaterial({ color: WHALE.top, side: THREE.DoubleSide }), rimMat = new THREE.MeshLambertMaterial({ color: 0x24487c }), browMat = new THREE.MeshLambertMaterial({ color: 0x1f3f70 });
  const rimG = new THREE.TorusGeometry(EYE_R * 1.065, 0.42, 8, 40); rimG.rotateX(Math.PI / 2);
  const browG = new THREE.CapsuleGeometry(1.25, 8.5, 4, 10); browG.rotateZ(Math.PI / 2);
  const tearG = new THREE.SphereGeometry(1, 12, 9); tearG.scale(1, 1.35, 1);
  const tearMat = new THREE.MeshLambertMaterial({ color: 0x8fe4ff, emissive: 0x2a8fc0, emissiveIntensity: 0.4 });
  const bg = new Builder();
  for (const [a, e, s] of [[0.5, 1.25, 1], [2.1, 1.05, 0.8], [2.7, 1.2, 1.1], [4.4, 1.0, 0.7]]) {
    const x = Math.cos(a) * Math.cos(e), y = Math.sin(e), z = Math.sin(a) * Math.cos(e), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z));
    bg.add(new THREE.CylinderGeometry(0.45 * s, 0.95 * s, 0.9 * s, 7), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z).multiplyScalar(EYE_R * 1.09), q, new THREE.Vector3(1, 1, 1)), 0xf2e6cc);
  }
  const barnG = bg.build(), barnMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const eyes = [];
  for (const s of [1, -1]) {
    const E = { s, socket: new THREE.Group(), uP: { value: 1 } };
    const bm = new THREE.MeshLambertMaterial({ color: 0xffffff });
    bm.onBeforeCompile = (sh) => {
      sh.uniforms.uP = E.uP;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=normalize(position);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uP;')
        .replace('#include <color_fragment>', `float hi=0.; { vec3 o=normalize(vO); float d=acos(clamp(o.z,-1.,1.)), aa=fwidth(d)+.002;
  float iris=smoothstep(.62*uP+aa,.62*uP,d), pu=smoothstep(.43*uP+aa,.43*uP,d);
  diffuseColor.rgb=mix(vec3(1.),mix(vec3(.04,.42,.62),vec3(.15,.78,.85),smoothstep(.45*uP,-.45*uP,o.y)),iris); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01,.012,.03),pu);
  float ed=smoothstep(.055,.03,abs(d-.62*uP)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.10,.22),ed*.8);
  vec3 h1=normalize(vec3(-.20*uP,.22*uP,1.)), h2=normalize(vec3(.20*uP,-.20*uP,1.));
  hi=max(smoothstep(.145*uP+aa,.145*uP,acos(clamp(dot(o,h1),-1.,1.))),smoothstep(.065*uP+aa,.065*uP,acos(clamp(dot(o,h2),-1.,1.))));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),hi); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(hi*.6)+diffuseColor.rgb*.34;');
    };
    bm.customProgramCacheKey = () => 'whaleEye';
    E.ball = new THREE.Mesh(ballG, bm);
    const lid = (r) => { const h = new THREE.Group(), m = new THREE.Mesh(lidG, lidMat), rim = new THREE.Mesh(rimG, rimMat); m.scale.setScalar(EYE_R * r); rim.scale.setScalar(r / 1.065); h.add(m, rim); return h; };
    E.up = lid(1.075); E.dn = lid(1.05); E.back = new THREE.Mesh(lidG, lidMat); E.back.scale.setScalar(EYE_R * 1.03); E.back.rotation.x = -Math.PI / 2;
    E.barn = new THREE.Mesh(barnG, barnMat); E.up.add(E.barn);
    E.brow = new THREE.Mesh(browG, browMat);
    E.tear = new THREE.Mesh(tearG, tearMat); E.tear.visible = false;
    E.lids = new THREE.Group(); E.lids.add(E.up, E.dn);
    E.socket.add(E.ball, E.lids, E.back, E.brow, E.tear);
    E.a = 0.3; E.b = 0.2; E.roll = 0; E.bh = 0; E.yaw = Math.PI;
    g.add(E.socket); eyes.push(E);
  }
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { g, shells, uHead, uSink, body, fins, tail, fluke, knobs, rockMat, lidMat, barnMat, eyes, rockC: new THREE.Color(0x98a5ac), skinC: new THREE.Color(WHALE.top), dorsC: new THREE.Color(0x4a87cc) };
}

// ================================================================
export function createEnv(scene, renderer) {
  const U = { time: { value: 0 } };
  for (const n of COL) U[n] = { value: new THREE.Color() };
  for (const n of NUM) U[n] = { value: 0 };
  const cur = Float32Array.from(PAL.day);
  let quality = 'mid', mood = 'day', skyP = 0, skyT = 0, time = 0;

  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping; // 保饱和度的色调映射，玩具感更强
    renderer.toneMappingExposure = 1.0;
  }

  const root = new THREE.Group(); root.name = 'env'; scene.add(root);
  const ocean = new THREE.Group(); root.add(ocean);    // 起飞时整体下沉
  scene.fog = new THREE.Fog(0xd4f3ff, 170, 1500);

  // ---------- 光 ----------
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.5);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2;
  root.add(sun, sun.target, hemi);
  let shHalf = 42, shSize = 2048;
  const sR = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), sU = new THREE.Vector3().crossVectors(SUN, sR);
  function shadowSetup(half, size) {
    shHalf = half; shSize = size;
    const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = 260; c.updateProjectionMatrix();
    if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  shadowSetup(42, 2048);
  function followShadow(x, y, z) { // 对齐到阴影贴图的纹素，镜头移动时影子不闪
    const tx = 2 * shHalf / shSize;
    const a = Math.round((x * sR.x + y * sR.y + z * sR.z) / tx) * tx, b = Math.round((x * sU.x + y * sU.y + z * sU.z) / tx) * tx, c = x * SUN.x + y * SUN.y + z * SUN.z;
    const px = sR.x * a + sU.x * b + SUN.x * c, py = sR.y * a + sU.y * b + SUN.y * c, pz = sR.z * a + sU.z * b + SUN.z * c;
    sun.target.position.set(px, py, pz); sun.position.set(px + SUN.x * 130, py + SUN.y * 130, pz + SUN.z * 130);
  }

  // ---------- 天、海 ----------
  const sky = makeSky(U); root.add(sky);
  const sea = makeSea(U, noiseTexture()); ocean.add(sea.mesh);
  function ripple(x, z, size) { const v = sea.rip[sea.at]; sea.at = (sea.at + 1) % RIPN; v.set(x, z, 0, size); }

  // ---------- 云 ----------
  const cmat = cloudMaterial(U), cgeo = [cloudGeometry(3, 7, 16), cloudGeometry(8, 9, 16), cloudGeometry(21, 6, 16)]; let cgeoLo = null;
  const clouds = [], cmesh = [], per = [0, 0, 0], R = seeded(2024);
  // 0=头顶飘的 1=天边云墙 2=起飞后从身边掠过的
  const addCloud = (kind, x, y, z, s, sy, q) => { const v = clouds.length % 3; clouds.push({ kind, v, i: per[v]++, x, y, z, s, sy, ang: Math.atan2(z, x), r: Math.hypot(x, z), yaw: R() * TAU, q }); };
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + R() * 0.25, r = 190 + R() * 330; addCloud(0, Math.cos(a) * r, 78 + R() * 85 + r * 0.08, Math.sin(a) * r, 26 + R() * 30, 0.8 + R() * 0.25, i / 20); }
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + R() * 0.2, r = 980 + R() * 260, s = 105 + R() * 125; addCloud(1, Math.cos(a) * r, 4 + R() * 46, Math.sin(a) * r, s, 0.75 + R() * 0.5, i / 22); }
  for (let i = 0; i < 26; i++) { const sd = i % 2 ? 1 : -1; addCloud(2, sd * (125 + R() * 190), -190 + i / 26 * 420, -420 + R() * 840, 16 + R() * 34, 0.75 + R() * 0.3, i / 26); }
  for (let v = 0; v < 3; v++) { const m = new THREE.InstancedMesh(cgeo[v], cmat, per[v]); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); cmesh.push(m); }
  let cloudFrac = 1;
  function stepClouds(dt, wind, cx, cy, cz) {
    const drop = skyT * 330;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]; let x, y, z, s = c.s;
      if (c.kind < 2) {
        c.ang += dt * wind * (c.kind === 0 ? 0.0032 : 0.0007);
        x = Math.cos(c.ang) * c.r; z = Math.sin(c.ang) * c.r; y = c.y - drop + (c.kind === 0 ? Math.sin(time * 0.2 + i) * 2 : 0);
        s *= 1 + 0.025 * Math.sin(time * 0.5 + i * 1.7);
      } else {
        c.z -= dt * 26 * smooth(0.02, 0.4, skyT); if (c.z < -420) c.z += 840;
        x = c.x; z = c.z; y = c.y - skyT * 620; y = ((y + 200) % 420 + 420) % 420 - 200;
        s *= smooth(0.01, 0.1, skyT) * smooth(420, 330, Math.abs(z)) * smooth(-200, -165, y) * smooth(220, 185, y);
      }
      if (skyT > 0.005 && c.kind !== 1) { const d = Math.hypot(x - cx, y - cy, z - cz); s *= smooth(c.s * 1.1, c.s * 1.1 + 60, d); } // 别糊到镜头上
      if (c.q >= cloudFrac) s = 0;
      const a = cmesh[c.v].instanceMatrix.array, o = c.i * 16, cs = Math.cos(c.yaw) * s, sn = Math.sin(c.yaw) * s;
      a[o] = cs; a[o + 1] = 0; a[o + 2] = -sn; a[o + 4] = 0; a[o + 5] = s * c.sy; a[o + 6] = 0; a[o + 8] = sn; a[o + 9] = 0; a[o + 10] = cs;
      a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    }
    for (let v = 0; v < 3; v++) { cmesh[v].count = skyT > 0.005 ? per[v] : 14; cmesh[v].instanceMatrix.needsUpdate = true; } // 掠过层只在起飞后才画
  }
  // 高空风线
  const WN = 30, wind = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, fog: false, toneMapped: false, depthWrite: false }), WN);
  const wp = new Float32Array(WN * 4); for (let i = 0; i < WN; i++) { const a = R() * TAU, r = 72 + R() * 100; wp[i * 4] = Math.cos(a) * r; wp[i * 4 + 1] = 6 + R() * 60; wp[i * 4 + 2] = -220 + R() * 440; wp[i * 4 + 3] = 0.7 + R() * 0.6; }
  wind.visible = false; wind.frustumCulled = false; root.add(wind);
  function stepWind(dt) {
    const k = smooth(0.05, 0.5, skyT); wind.visible = k > 0.01; if (!wind.visible) return;
    const a = wind.instanceMatrix.array;
    for (let i = 0; i < WN; i++) {
      const o = i * 4, m = i * 16; wp[o + 2] -= dt * 120 * wp[o + 3]; if (wp[o + 2] < -220) wp[o + 2] += 440;
      const f = k * smooth(220, 120, Math.abs(wp[o + 2]));
      a[m] = f; a[m + 5] = f; a[m + 10] = 26 * wp[o + 3] * f; a[m + 12] = wp[o]; a[m + 13] = wp[o + 1]; a[m + 14] = wp[o + 2]; a[m + 15] = 1;
    }
    wind.instanceMatrix.needsUpdate = true;
  }

  // ---------- 远景 ----------
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  propMat.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = U.hor;
    sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n${FARCLAMP}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHaze;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.22;')
      .replace('#include <tonemapping_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,smoothstep(120.,760.,vFogDepth)*.62);\n#endif\n#include <tonemapping_fragment>') // 远岛罩一层空气感
      .replace('#include <fog_fragment>', '');
  };
  const isles = new THREE.Mesh(islandsGeometry(), propMat); isles.frustumCulled = false; ocean.add(isles);
  const boats = [[0xff5a4e, 205, 0.6, 1], [0xffb800, 262, 3.9, -1]].map(([c, r, a, dir]) => { const m = new THREE.Mesh(boatGeometry(c), propMat); m.scale.setScalar(2.1); ocean.add(m); return { m, r, a, dir }; });

  // ---------- 水花 ----------
  const DN = 110, dro = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc4f2ff, emissiveIntensity: 0.5 }), DN);
  const dp = new Float32Array(DN * 8); let dAt = 0, dLive = 0;
  dro.frustumCulled = false; dro.visible = false; ocean.add(dro);
  function drops(x, y, z, n, v, size, sx = 0, sz = 0) {
    for (let i = 0; i < n; i++) {
      const o = dAt * 8; dAt = (dAt + 1) % DN; const a = Math.random() * TAU, q = v * (0.25 + Math.random() * 0.5);
      dp[o] = x + (Math.random() - 0.5) * sx; dp[o + 1] = y; dp[o + 2] = z + (Math.random() - 0.5) * sz; dp[o + 3] = Math.cos(a) * q; dp[o + 4] = v * (0.3 + Math.random() * 1.1); dp[o + 5] = Math.sin(a) * q; dp[o + 6] = 0.001; dp[o + 7] = size * (0.25 + Math.random() ** 2 * 1.2);
    }
    dLive = 3;
  }
  function stepDrops(dt) {
    dLive -= dt; dro.visible = dLive > 0; if (!dro.visible) return;
    const m = dro.instanceMatrix.array;
    for (let i = 0; i < DN; i++) {
      const o = i * 8, b = i * 16; let s = 0;
      if (dp[o + 6] > 0) { dp[o + 6] += dt; dp[o + 4] -= 16 * dt; dp[o] += dp[o + 3] * dt; dp[o + 1] += dp[o + 4] * dt; dp[o + 2] += dp[o + 5] * dt; s = dp[o + 7] * smooth(2.6, 1.0, dp[o + 6]); if (dp[o + 6] > 2.6 || dp[o + 1] < -1) dp[o + 6] = 0; }
      m[b] = m[b + 5] = m[b + 10] = s; m[b + 12] = dp[o]; m[b + 13] = dp[o + 1]; m[b + 14] = dp[o + 2]; m[b + 15] = 1;
    }
    dro.instanceMatrix.needsUpdate = true;
  }

  // ---------- 飞鱼 ----------
  const fishes = [[0xff8a3c, 0xfff0d0], [0xff6fa8, 0xffe3ee], [0x4fb8ff, 0xeafaff]].map(([a, b], i) => { const m = new THREE.Mesh(fishGeometry(a, b), propMat); m.visible = false; ocean.add(m); return { m, t: -(2 + i * 3.3), T: 1.5, x: 0, z: 0, dx: 0, dz: 0, h: 5, s: 1.6 }; });
  function stepFish(dt, cx, cz) {
    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i], was = f.t; f.t += dt;
      if (f.t < 0) continue;
      if (was < 0) { // 起跳：挑镜头附近那一侧的海面
        const a = Math.atan2(cz, cx) + (Math.random() - 0.5) * 2.4, r = 84 + Math.random() * 34, d = a + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) + (Math.random() - 0.5) * 0.8;
        f.x = Math.cos(a) * r; f.z = Math.sin(a) * r; f.dx = Math.cos(d); f.dz = Math.sin(d); f.h = 4 + Math.random() * 4; f.T = 1.2 + f.h * 0.09; f.s = 1.3 + Math.random() * 1.1;
        f.m.visible = skyT < 0.02; f.m.scale.setScalar(f.s); if (f.m.visible) { ripple(f.x, f.z, 5); drops(f.x, 0.2, f.z, 7, 5, 0.32); }
      }
      const k = f.t / f.T, len = 9;
      if (k >= 1) { if (f.m.visible) { ripple(f.x + f.dx * len, f.z + f.dz * len, 7); drops(f.x + f.dx * len, 0.2, f.z + f.dz * len, 11, 6.5, 0.38); } f.m.visible = false; f.t = -(3 + Math.random() * 8); continue; }
      f.m.position.set(f.x + f.dx * len * k, 4 * f.h * k * (1 - k) - 0.6, f.z + f.dz * len * k);
      f.m.rotation.set(-Math.atan2(f.h * 4 * (1 - 2 * k), len), Math.atan2(f.dx, f.dz), Math.sin(f.t * 16) * 0.35, 'YXZ');
    }
  }

  // ---------- 海鸥 ----------
  const gulls = [];
  for (let i = 0; i < 7; i++) {
    let g = null;
    try { g = models.createGull ? models.createGull() : null; } catch (e) { g = null; }
    if (!g || !g.group) g = fallbackGull();
    const flock = i < 4 ? 0 : 1;
    gulls.push({ g, cx: flock ? -26 : 34, cz: flock ? 42 : -30, r: 24 + (i % 4) * 6.5 + flock * 9, h: 27 + (i % 3) * 3.4 + flock * 8, a: i * (i < 4 ? 0.22 : 0.5) + flock * 2, v: (flock ? -1 : 1) * (0.24 - (i % 4) * 0.008), ph: i * 1.7 });
    g.group.scale.setScalar(1.7); root.add(g.group);
  }
  function stepGulls(dt) {
    const fast = 1 + smooth(3, 12, U.wind.value) * 1.6;
    for (let i = 0; i < gulls.length; i++) {
      const G = gulls[i], o = G.g.group; G.a += G.v * dt * fast;
      const s = Math.sign(G.v), c = Math.cos(G.a), n = Math.sin(G.a);
      o.position.set(G.cx + c * G.r, G.h + Math.sin(time * 0.7 + G.ph) * 2, G.cz + n * G.r);
      o.rotation.set(0, Math.atan2(-n * s, c * s), s * 0.32, 'YXZ');
      if (G.g.update) G.g.update(dt, time + G.ph);
    }
  }

  // ---------- 鲸鱼 ----------
  const W = makeWhale(); root.add(W.g);
  let rev = 0, revT = 0, itch = 0, state = 'calm', blink = 2, slap = 0, slapped = false, stateT = 0;
  const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), qy = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0), lk = new THREE.Object3D();
  function stepWhale(dt, cx, cy, cz) {
    const was = rev, tgt = Math.max(revT, skyT > 0.001 ? 1 : 0);
    rev = rev < tgt ? Math.min(tgt, rev + dt / 5) : Math.max(tgt, rev - dt / 3);
    stateT += dt;
    if (was === 0 && rev > 0) { ripple(25, 99, 34); ripple(-25, 99, 34); drops(25, 1, 99, 30, 13, 1.1, 15, 15); drops(-25, 1, 99, 30, 13, 1.1, 15, 15); }
    const k = smooth(0, 0.8, rev), open = smooth(0.62, 0.95, rev);
    const tremble = state === 'pain' ? Math.sin(time * 34) * 0.35 : state === 'inhale' ? Math.sin(time * 22) * 0.12 : 0;
    const breathe = Math.sin(time * 0.8) * 0.5 * k + (state === 'inhale' ? Math.min(3, stateT * 0.16) * k : 0) - (state === 'sneeze' ? 2.4 * Math.exp(-stateT * 1.5) * k : 0);
    W.uHead.value = LIFT * k + breathe + tremble * 0.6;
    W.uSink.value = 1 - smooth(0.0, 0.03, skyT);
    W.body.visible = W.fins[0].visible = W.fins[1].visible = rev > 0.001;
    // 颜色：礁石灰 → 鲸鱼蓝
    W.lidMat.color.copy(W.rockC).lerp(W.skinC, k); W.rockMat.color.copy(W.rockC).lerp(W.dorsC, k);
    W.knobs.position.y = k * 3.2;
    sea.uni.uWhale.value = lerp(0.30, 0.82, k) * (1 - smooth(0, 0.1, skyT));

    sea.uni.uHeadF.value = smooth(0.5, 0.8, rev) * (skyT > 0.02 ? 0 : 1);
    sea.uni.uRockA.value = 1 - smooth(0.05, 0.4, rev);
    const fall = smooth(0.02, 0.5, rev);
    for (let i = 0; i < 2; i++) { const m = W.shells[i]; m.visible = fall < 1; m.position.y = -fall * 12; m.scale.setScalar(1 - fall * 0.35); m.rotation.z = (i ? 1 : -1) * fall * 0.7; }

    // 眼睛
    blink -= dt; if (blink < 0) blink = 2.5 + Math.random() * 4;
    const bl = blink < 0.17 ? Math.sin((0.17 - blink) / 0.17 * Math.PI) : 0;
    const e = EYES[state] || EYES.calm;
    // 飞行时偶尔朝前看路，多数时候看着玩家
    const ahead = smooth(0.3, 0.8, skyT) * smooth(0.55, 0.75, Math.sin(time * 0.45));
    for (let i = 0; i < 2; i++) {
      const E = W.eyes[i], s = E.s;
      const ey = -9.5 + W.uHead.value * 0.955 + 7.1 * k, ex = 25 * s;
      E.socket.visible = rev > 0.001;
      E.socket.position.set(ex + tremble * 0.5, ey, 99);
      const face = Math.atan2(-ex * 0.75, -99);            // 朝岛心
      const yaw = lerp(face, 0, ahead); E.yaw = damp(E.yaw, yaw, 3, dt);
      E.socket.rotation.set(-0.06 * k, E.yaw, 0, 'YXZ');
      let a = e[0], b = e[1];
      if (state === 'calm') { a = lerp(a, -0.08, itch * itch); b = lerp(b, -0.32, itch * itch); }
      a = lerp(0.3, a, open); b = lerp(0.1, b, open);
      E.a = damp(E.a, a, 9, dt); E.b = damp(E.b, b, 9, dt); E.roll = damp(E.roll, e[3] * open, 7, dt); E.bh = damp(E.bh, e[4], 7, dt);
      const A = lerp(E.a, 0.32, bl * open), B = lerp(E.b, 0.05, bl * open);
      E.up.rotation.x = A; E.dn.rotation.x = Math.PI - B;
      E.lids.rotation.z = -s * E.roll; // 倾斜
      E.uP.value = damp(E.uP.value, e[2] * (1 + 0.04 * Math.sin(time * 3)), 8, dt);
      E.brow.scale.setScalar(Math.max(0.001, open)); E.brow.visible = open > 0.01;
      E.brow.position.set(0, EYE_R * 1.28 + E.bh * 1.7 - itch * 1.0 * (state === 'calm' ? 1 : 0), 1.8); E.brow.rotation.set(0, 0, -s * E.roll * 1.15);
      // 眼珠看镜头；吸气时斗鸡眼盯着自己背上
      v3.set(cx, cy, cz); if (state === 'inhale') v3.set(0, 18, 40);
      lk.position.copy(E.socket.position); lk.lookAt(v3); q4.copy(lk.quaternion);
      qy.setFromAxisAngle(YA, E.yaw).invert(); q4.premultiply(qy); // 转到眼窝坐标
      if (q4.w < 0) q4.set(-q4.x, -q4.y, -q4.z, -q4.w);
      const ang = 2 * Math.acos(clamp(q4.w, -1, 1)), max = 0.62; if (ang > max) q4.slerp(lk.quaternion.identity(), 1 - max / ang);
      E.ball.quaternion.slerp(q4, 1 - Math.exp(-dt * 6));
      E.tear.visible = state === 'pain' && open > 0.5;
      if (E.tear.visible) { const t = (time * 0.7 + i * 0.4) % 1; E.tear.position.set(s * 4.2, -2 - t * 9, EYE_R * 1.02); E.tear.scale.setScalar(1.25 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.1))); }
    }

    // 尾巴：海里偶尔抬起来拍水；天上慢悠悠划
    const fly = smooth(0.02, 0.3, skyT);
    let ang = 0, curl = 0;
    if (rev > 0.6 && fly < 0.5) {
      slap += dt; const T = 17;
      const t = slap % T;
      if (t < 0.05) slapped = false;
      const up = smooth(1, 4.2, t) * (1 - smooth(6.6, 7.05, t));
      ang = up * 1.12 + 0.08 * Math.sin(time * 1.6) * up; curl = up * (0.25 + 0.3 * Math.sin(t * 2.1)) - smooth(6.5, 6.9, t) * (1 - smooth(7.1, 8, t)) * 0.5;
      if (t > 7.0 && !slapped) { slapped = true; ripple(0, -184, 62); ripple(0, -184, 38); drops(0, 0, -180, 100, 25, 2.4, 52, 26); if (env.onEvent) env.onEvent('tailslap', 0, 0, -184); }
    }
    const fa = Math.sin(time * 1.15), joy = state === 'joy' ? 1.35 : 1;
    W.tail.rotation.x = lerp(ang, fa * 0.24 * joy + 0.05, fly);
    W.fluke.rotation.x = lerp(curl, Math.sin(time * 1.15 - 0.9) * 0.42 * joy, fly);
    W.tail.visible = rev > 0.001;
    if (ang > 0.36 && fly < 0.01) { const L = Math.min(54, 19 / Math.sin(ang)); sea.uni.uTail.value.set(0, -128 - L * Math.cos(ang), 6 + 29 * Math.pow(clamp(1 - (L + 6) / 60, 0, 1), 1.25), 1); } else sea.uni.uTail.value.w = 0;
    for (let i = 0; i < 2; i++) W.fins[i].rotation.set(0.1 * Math.cos(time * 1.15) * fly, 0, (i ? 1 : -1) * lerp(0.35, 0.12 - Math.sin(time * 1.15) * 0.42 * joy, fly) * -1, 'YXZ');
  }

  // ---------- 可选：真实水深图（泡沫贴着真正的海岸线；只在天然海区显示大海） ----------
  let terr = null, mapTex = null, scanAt = 0, scanDirty = false, scanIds = null;
  function scanTerrain(n) {
    const d = mapTex.image.data;
    for (let c = 0; c < n; c++) {
      const i = scanIds[scanAt], dep = -terr.h[i];
      const a = clamp((dep + 1) / 6.4 * 255, 0, 255) | 0, w = (terr.seaWater ? terr.seaWater(i) > 0 : terr.w ? terr.w[i] > 0.02 : dep > 0) ? 255 : 0;
      if (d[i * 2] !== a || d[i * 2 + 1] !== w) { d[i * 2] = a; d[i * 2 + 1] = w; scanDirty = true; }
      if (++scanAt >= scanIds.length) { scanAt = 0; if (scanDirty) { scanDirty = false; mapTex.needsUpdate = true; } if (n === scanIds.length) return; }
    }
  }

  function applyPalette() {
    for (let i = 0; i < COL.length; i++) U[COL[i]].value.setRGB(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]);
    for (let i = 0; i < NUM.length; i++) U[NUM[i]].value = cur[COL.length * 3 + i];
    sun.color.copy(U.sun.value); sun.intensity = U.sunI.value;
    hemi.color.copy(U.hemS.value); hemi.groundColor.copy(U.hemG.value); hemi.intensity = U.hemI.value;
    scene.fog.color.copy(U.hor.value);
  }

  const env = {
    update(dt, t, camPos, focus) {
      dt = clamp(num(dt, 0.016), 0, 0.1); time = num(t, time + dt);
      const cx = camPos ? num(camPos.x, 0) : 0, cy = camPos ? num(camPos.y, 10) : 10, cz = camPos ? num(camPos.z, 40) : 40;
      U.time.value = time;
      skyT = Math.abs(skyP - skyT) < 0.0005 ? skyP : damp(skyT, skyP, 5, dt);
      const m = PAL[mood], s = PAL.sky, k = 1 - Math.exp(-dt * 1.5);
      for (let i = 0; i < cur.length; i++) cur[i] += (m[i] + (s[i] - m[i]) * skyT - cur[i]) * k;
      applyPalette();
      ocean.position.y = -430 * Math.pow(skyT, 1.35);
      ocean.visible = true; sea.uni.uInner.value = skyT > 0.03 ? 0 : 56; sea.uni.uHasMap.value = terr && skyT < 0.03 ? 1 : 0;
      const f = focus && focus.x !== undefined ? focus : null;
      followShadow(f ? f.x : cx, f ? f.y : cy - 4, f ? f.z : cz);
      for (let i = 0; i < RIPN; i++) sea.rip[i].z += dt;
      stepClouds(dt, U.wind.value, cx, cy, cz); stepWind(dt); stepDrops(dt); stepFish(dt, cx, cz); stepGulls(dt);
      stepWhale(dt, cx, cy, cz);
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i]; b.a += dt * 0.008 * b.dir;
        b.m.position.set(Math.cos(b.a) * b.r, Math.sin(time * 0.9 + i * 2) * 0.5, Math.sin(b.a) * b.r);
        b.m.rotation.set(Math.sin(time * 1.1 + i) * 0.05, Math.atan2(-Math.sin(b.a) * b.dir, Math.cos(b.a) * b.dir), Math.sin(time * 0.8 + i) * 0.09, 'YXZ');
      }
      if (terr) scanTerrain(1200); // 分帧扫描，约 0.4 秒一轮
    },
    setQuality(q) {
      if (q === quality || (q !== 'low' && q !== 'high' && quality === 'mid')) return;
      quality = q === 'low' || q === 'high' ? q : 'mid';
      const lo = q === 'low', hi = q === 'high';
      shadowSetup(lo ? 34 : hi ? 48 : 42, lo ? 1024 : hi ? 4096 : 2048);
      sun.shadow.radius = lo ? 1.2 : 2.2; sun.shadow.normalBias = lo ? 0.1 : 0.06;
      cloudFrac = lo ? 0.5 : 1;
      if (lo && !cgeoLo) cgeoLo = [cloudGeometry(3, 7, 8), cloudGeometry(8, 9, 8), cloudGeometry(21, 6, 8)];
      for (let v = 0; v < 3; v++) cmesh[v].geometry = lo ? cgeoLo[v] : cgeo[v];
      sea.mesh.geometry.dispose(); sea.mesh.geometry = lo ? seaGeometry(96, 52) : hi ? seaGeometry(224, 120) : seaGeometry(160, 88);
      for (let i = 0; i < gulls.length; i++) gulls[i].g.group.visible = !lo || i < 4;
    },
    setMood(name) { if (PAL[name]) mood = name; },
    sky(p) { skyP = clamp(num(p, 0), 0, 1); },
    whale(p) { revT = typeof p === 'boolean' ? +p : clamp(num(p, 1), 0, 1); },
    revealWhale(b) { revT = b === false ? 0 : 1; },
    whaleMood(i, s) { itch = clamp(num(i, itch), 0, 1); if (EYES[s] && s !== state) { state = s; stateT = 0; } },

    // ---- 契约之外的可选项 ----
    setTerrain(t) {
      if (!t || !t.h) { terr = null; return; }
      const n = Math.round(Math.sqrt(t.h.length)); terr = t;
      if (!mapTex) {
        mapTex = new THREE.DataTexture(new Uint8Array(n * n * 2), n, n, THREE.RGFormat); mapTex.magFilter = mapTex.minFilter = THREE.LinearFilter; mapTex.unpackAlignment = 1;
        sea.uni.uMap.value = mapTex;
        const ids = []; for (let i = 0; i < n * n; i++) if (Math.hypot(i % n - (n - 1) / 2, ((i / n) | 0) - (n - 1) / 2) > 60) ids.push(i); // 48 米以外
        scanIds = Int32Array.from(ids);
      }
      scanAt = 0; scanTerrain(scanIds.length);
    },
    ripple(x, z, size = 8) { ripple(x, z, size); },
    onEvent: null,
    sun, hemi, sunDir: SUN,
  };
  applyPalette();
  stepClouds(0, 1, 0, 20, 0); stepWhale(0.016, 0, 20, 0); followShadow(0, 10, 0);
  return env;
}
