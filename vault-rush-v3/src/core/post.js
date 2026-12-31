// 后期管线：HDR 场景 → 环境光遮蔽 → 泛光 → 光束 / 景深 → 合成（调色、暗角、颗粒、速度模糊、反色散）。
// 各场景只改 engine.look / engine.bloom（静态基调）和 engine.kick（瞬时效果），不直接碰这里。
import * as THREE from 'three';
import { EDGE } from './padShader.js';
import { PAD_RENDER, FLEX } from '../data/tune/quality.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const COLOR=[0x8ce0], DEPTH_ONLY=[0x8d00], ALL=[...COLOR,...DEPTH_ONLY]; // WebGL2 的颜色和深度挂点
const HF = THREE.HalfFloatType;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = /* glsl */`
  varying vec2 vUv;
  // 一直用整屏坐标算方向、视空间位置和特效。只在读主图、主深度的最后一步换坐标。
  #ifdef FLEX
    uniform vec4 region;
    vec2 sceneUV(vec2 uv){ return clamp(uv * region.xy, region.zw, region.xy - region.zw); }
  #else
    vec2 sceneUV(vec2 uv){ return uv; }
  #endif
  vec3 safe(vec3 c, float hi){ return min(max(c, vec3(0.)), vec3(hi)); } // 负值和 NaN 归零，尖峰封顶，免得一个坏像素被泛光铺成一团
  float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
const DEPTH = /* glsl */`
  uniform sampler2D tDepth; uniform vec2 clip, inv;
  float vz(float d){ return clip.x * clip.y / ((clip.y - clip.x) * d - clip.y); } // 视空间 z（负）
  float zAt(vec2 uv){ return -vz(texture2D(tDepth, sceneUV(uv)).r); }
  vec3 posAt(vec2 uv){ float z = zAt(uv); return vec3((uv * 2. - 1.) * inv * z, -z); }`;

const pass = (fragmentShader, uniforms = {}, defines = {}, o = {}) => {
  const u = {}; for (const k in uniforms) u[k] = { value: uniforms[k] };
  return new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fragmentShader, uniforms: u, defines, depthTest: false, depthWrite: false, toneMapped: false, ...o }));
};
/** 低 / 中档的场景缓冲用 R11G11B10：带宽和显存只有半浮点的一半。设备不支持就退回半浮点 */
let _slim = null;
const slim = (r) => {
  if (_slim !== null) return _slim; const gl = r.getContext(); _slim = false;
  if (gl.getExtension('EXT_color_buffer_float') && [...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) || [])].includes(4)) {
    const f = gl.createFramebuffer(), b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.R11F_G11F_B10F, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b);
    _slim = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(b); r.resetState();
  }
  return _slim;
};
const target = (format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(4, 4, { type: HF, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

/** 默认画面基调。场景用 engine.setLook({...}) 覆盖其中几项 */
export const LOOK = {
  exposure: 1, contrast: 1.04, saturation: 1.06, warmth: 0,         // warmth −1 冷 … +1 暖
  shadow: '#1d3a40', shadowAmt: 0.1, light: '#ffe2b0', lightAmt: 0.06, // 暗部 / 亮部各染一点颜色（胶片味）
  vignette: 0.2, vignetteColor: '#1a0f0c', grain: 0.022,
  ao: { radius: 0.7, power: 1.2, color: '#3a1f1a', far: 60 },     // null 关闭。radius 米；color 遮蔽处的颜色（别用纯黑）
  rays: null,                                                        // { dir:[x,y,z] 指向光源, color, strength, length }，只从天空里取光
  dof: null,                                                         // { focus 米, span 清晰半径, near, far 过渡长度, max 0~1 }
};

export class Post {
  constructor(renderer) {
    this.r = renderer; this.w = this.h = 0; this.cfg = null; this.look = null; this.hole = new THREE.Vector4(0, 0, 0, 0);
    this.kick = { speed: 0, chroma: 0, flash: 0, gray: 0, vignette: 0, red: 0 }; this.edge = new THREE.Vector4(); this._flash = new THREE.Color('#fff6dc'); this.t = 0;
    this.region = new THREE.Vector4(); this._c = new THREE.Color(); this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); this._s = new THREE.Vector2(0.5, 0.5);
  }
  /** cfg：画质档位（见 engine.js 的 Q） */
  setup(cfg, coarse = false, pad = false) {
    this.free(); this.pad=pad; this.cfg = cfg; this.w = this.h = 0; this.warm = false;
    if (cfg.direct) { this.rt = null; return; }
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...(cfg.slim && slim(this.r) ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: HF }), samples: cfg.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (pad && cfg.msaa && !cfg.ao && !cfg.dof && !cfg.rays) this.rt.resolveDepthBuffer = false; // 整帧只解析一次，不用深度就只解颜色
    if (cfg.ao || cfg.dof || cfg.rays) { this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); }
    const D = { tDepth: this.rt.depthTexture || null, clip: new THREE.Vector2(), inv: new THREE.Vector2() };
    this.passes = []; const P = (...a) => {
      const p = pass(...a);
      if (cfg.flex) { p.material.defines.FLEX=1; p.material.uniforms.region={value:this.region}; }
      if (pad) p.material.customProgramCacheKey = () => '/padPost'; this.passes.push(p); return p; };

    // 极致把遮蔽写进辉光首层的透明通道，回升到这一层时一起按深度柔化。其余层不用透明通道。
    const packed=this.packed=pad && cfg.ao && cfg.bloom>1 && !cfg.down;
    const small=()=>{const rt=target();if(pad && slim(this.r)){rt.texture.type=THREE.UnsignedInt101111Type;rt.texture.format=THREE.RGBFormat;}return rt;};
    const aoUniforms={ ...D, radius: 0.5, power: 1, far: 60, aspect: 1 };
    const occlusion=DEPTH + /* glsl */`
        uniform float radius, power, far, aspect;
        ${packed?'float aoAt()':'void main()'}{
          vec2 S = vec2(textureSize(tDepth, 0));
          #ifdef FLEX
            S = floor(S * region.xy + .5);
          #endif
          vec2 e = 1. / S, U = (floor(vUv * S + .25) + .5) * e; // 对齐到全分辨率像素中心，否则半分辨率的点正好落在像素边界上
          float d = texture2D(tDepth, sceneUV(U)).r; vec3 p = posAt(U); float z = -p.z;
          if (d >= 1. || z > far) { ${packed?'return 1.;':'gl_FragColor = vec4(1., min(z, 1e4), 0., 1.); return;'} }
          vec3 l = p - posAt(U - vec2(e.x, 0.)), r = posAt(U + vec2(e.x, 0.)) - p, b = p - posAt(U - vec2(0., e.y)), t = posAt(U + vec2(0., e.y)) - p;
          vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
          float R = min(radius / (inv.y * z) * .5, .16), k = ign(gl_FragCoord.xy), sum = 0.; // 屏幕半径
          for (int i = 0; i < TAPS; i++) {
            float a = (float(i) + k) / float(TAPS), an = float(i) * 2.39996 + k * 6.2832, q = R * (a * a * .85 + .15 * a + .01);
            vec3 v = posAt(U + vec2(cos(an) / aspect, sin(an)) * q) - p; float vv = dot(v, v), L = sqrt(vv) + 1e-4;
            sum += max(0., dot(v, n) / L - .1 - .0012 * z / L) * max(0., 1. - vv / (radius * radius * 1.6));
          }
          float ao = pow(clamp(1. - sum / float(TAPS) * 4.6, 0., 1.), power);
          float shade=mix(ao, 1., smoothstep(far * .55, far, z));
          ${packed?'return shade;':'gl_FragColor = vec4(shade, z, 0., 1.);'}
        }`;
    if(cfg.ao && !packed){
      this.aoA = target(THREE.RGFormat); this.aoB = target(THREE.RGFormat);
      this.pAo = P(occlusion,aoUniforms,{ TAPS: cfg.ao });
      this.pBlur = P(/* glsl */`uniform sampler2D t; uniform vec2 dir;
        void main(){ vec2 c = texture2D(t, vUv).rg; float s = c.r * .28, w = .28;
          for (int i = 1; i <= 3; i++) for (int j = -1; j <= 1; j += 2) { vec2 q = texture2D(t, vUv + dir * float(i * j)).rg; float k = exp(-float(i * i) * .16) * .25 * max(0., 1. - abs(q.g - c.g) / (.03 * c.g + .05)); s += q.r * k; w += k; }
          gl_FragColor = vec4(s / w, c.g, 0., 1.); }`, { t: null, dir: new THREE.Vector2() });
    }
    if (cfg.bloom) {
      this.mips = Array.from({ length: cfg.bloom }, (_,i) => cfg.down ? [small()] : packed && !i ? [target(),target()] : [small(),small()]);
      const soft=packed ? DEPTH+/* glsl */`
        uniform bool blurAo;
        float soft(){
          if(!blurAo)return 1.;
          vec2 stepUV=1./vec2(textureSize(base,0));float z=zAt(vUv),w=1.,s=texture2D(base,vUv).a;
          for(int i=0;i<8;i++){
            vec2 d=vec2(i&1,i>>1&1)*2.-1.;
            if(i>=4)d=vec2(i%2==0?d.y:0.,i%2==1?d.y:0.);
            vec2 uv=vUv+d*stepUV;
            float f=(i<4?${PAD_RENDER.aoWeights[0]}:${PAD_RENDER.aoWeights[1]})*max(0.,1.-abs(zAt(uv)-z)/(.03*z+.05));
            s+=texture2D(base,uv).a*f;w+=f;
          }
          return s/w;
        }
      ` : '';
      this.pPre = P((packed?occlusion:'')+/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float threshold, haze;
        vec3 f(vec2 o){ vec3 c = safe(texture2D(t, sceneUV(vUv + o * px)).rgb, 24.); float m = max(c.r, max(c.g, c.b)), k = clamp(m - threshold + .25, 0., .5); k = max(m - threshold, k * k * 2.); return c * (k / max(m, 1e-4) + haze); }
        void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec3 c = f(vec2(i & 1, i >> 1) * 2. - 1.); float k = 1. / (1. + lum(c)); s += c * k; w += k; } gl_FragColor = vec4(s / w, ${packed?'aoAt()':'1.'}); }`, { t: null, px: new THREE.Vector2(), threshold: 1, haze: 0, ...(packed && aoUniforms) },packed?{TAPS:cfg.ao}:{});
      if (!cfg.down) this.pDown = P(/* glsl */`uniform sampler2D t; uniform vec2 px;
        void main(){ vec3 c = texture2D(t, vUv).rgb * .125; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture2D(t, vUv + o * px).rgb * .125; c += texture2D(t, vUv + o * px * 2.).rgb * .03125 + texture2D(t, vUv + (i < 2 ? vec2(o.x * 2., 0.) : vec2(0., (i == 2 ? 2. : -2.))) * px).rgb * .0625; } gl_FragColor = vec4(c, 1.); }`, { t: null, px: new THREE.Vector2() });
      if (!cfg.down) this.pUp = P(/* glsl */`uniform sampler2D t, base; uniform vec2 px; uniform float k; ${soft}
        void main(){ vec3 c = texture2D(t, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture2D(t, vUv + o * px).rgb; c += texture2D(t, vUv + (i < 2 ? vec2(o.x, 0.) : vec2(0., i == 2 ? 1. : -1.)) * px).rgb * 2.; } gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 16. * k, ${packed?'soft()':'1.'}); }`, { t: null, base: null, px: new THREE.Vector2(), k: 0.8, ...(packed && {...D,blurAo:false}) });
    }
    if (cfg.rays) {
      this.rayRT = target();
      this.pRay = P(DEPTH + /* glsl */`uniform sampler2D t; uniform vec2 sun; uniform float len, aspect;
        void main(){ vec2 d = (sun - vUv) * len; float j = ign(gl_FragCoord.xy); vec3 s = vec3(0.); float w = 0.;
          for (int i = 0; i < 18; i++) { float a = (float(i) + j) / 18.; vec2 uv = vUv + d * a; vec2 q = (uv - sun) * vec2(aspect, 1.); float k = exp(-a * 1.6); w += k;
            if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) continue; float sky = step(.99999, texture2D(tDepth, sceneUV(uv)).r); s += safe(texture2D(t, sceneUV(uv)).rgb, 3.) * sky * k * exp(-dot(q, q) * 14.); }
          gl_FragColor = vec4(s / w, 1.); }`, { ...D, t: null, sun: this._s, len: 0.9, aspect: 1 });
    }
    if (cfg.dof) {
      this.dofRT = target();
      this.pDof = P(DEPTH + /* glsl */`uniform sampler2D t; uniform vec4 dof; uniform float span, aspect;
        float coc(float z){ return clamp(max((z - dof.x - span) / dof.z, (dof.x - span - z) / dof.y), 0., 1.) * dof.w; }
        void main(){ float c0 = coc(zAt(vUv)), k = ign(gl_FragCoord.xy); vec3 s = safe(texture2D(t, sceneUV(vUv)).rgb, 6.); float w = 1., cs = c0; const float R = .018;
          for (int i = 1; i < 26; i++) { float a = float(i) * 2.39996 + k * 6.28, r = sqrt((float(i) + k) / 26.); vec2 uv = vUv + vec2(cos(a) / aspect, sin(a)) * r * R; float c = coc(zAt(uv)); float m = smoothstep(r - .25, r + .05, max(c, min(c0, c + .35))); vec3 q = safe(texture2D(t, sceneUV(uv)).rgb, 6.); m *= 1. + lum(q) * .6; s += q * m; w += m; cs += c; }
          gl_FragColor = vec4(s / w, max(c0, cs / 26. * step(.02, cs))); }`, { ...D, t: null, dof: new THREE.Vector4(), span: 1, aspect: 1 });
    }
    this.pOut = P(DEPTH_IF(cfg) + (coarse ? EDGE + '\nuniform vec4 edge;\n' : '') + /* glsl */`
      uniform sampler2D t, tAo, tBloom, tRay, tDof; uniform vec2 aoPx, res; uniform vec4 hole;
      uniform float exposure, contrast, saturation, warmth, vig, grain, time, bloom, rayK, dofK, aoK, sharp, speed, chroma, flash, gray, shAmt, liAmt, aspect;
      uniform vec3 shC, liC, aoC, vigC, rayC, flashC;
      vec3 neutral(vec3 c){ const float S = .8 - .04, D = .15; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < S) return c; float d = 1. - S, n = 1. - d * d / (p + d - S); c *= n / p; float g = 1. - 1. / (D * (p - n) + 1.); return mix(c, vec3(n), g); }
      void main(){
        vec2 q = vUv - .5; float r2 = dot(q * vec2(aspect, 1.), q * vec2(aspect, 1.)) / (aspect * aspect * .25 + .25);
        float fx = 1. - step(hole.x, vUv.x) * step(vUv.x, hole.z) * step(hole.y, vUv.y) * step(vUv.y, hole.w); // 后视镜之类的画中画不吃屏幕特效
        vec3 c = safe(texture2D(t, sceneUV(vUv)).rgb, 1e4), c0 = c;
        #ifdef SHARP
        if (sharp > 0.) { vec2 e = 1. / res; vec3 a = texture2D(t, sceneUV(vUv + vec2(e.x, 0.))).rgb, b = texture2D(t, sceneUV(vUv - vec2(e.x, 0.))).rgb, d = texture2D(t, sceneUV(vUv + vec2(0., e.y))).rgb, f = texture2D(t, sceneUV(vUv - vec2(0., e.y))).rgb; vec3 lo = min(c, min(min(a, b), min(d, f))), hi = max(c, max(max(a, b), max(d, f))); c = clamp(c + (c - (a + b + d + f) * .25) * sharp, lo, hi); }
        #endif
        if (speed * fx > .002) { vec2 dir = q * speed * (.02 + r2 * .11) * fx; float w = 1.; for (int i = 1; i < 8; i++) { float k = 1. - float(i) / 9.; c += texture2D(t, sceneUV(vUv - dir * (float(i) + ign(gl_FragCoord.xy) - .5) / 7.)).rgb * k; w += k; } c /= w; }
        if (chroma * fx > .001) { vec2 d = q * r2 * chroma * .006; c.r = max(0., c.r + texture2D(t, sceneUV(vUv + d)).r - c0.r); c.b = max(0., c.b + texture2D(t, sceneUV(vUv - d)).b - c0.b); } // 只加偏移的差值：速度模糊过的画面不会冒出清晰的红蓝边
        #ifdef DOF
        if (dofK > 0.) { vec4 d = texture2D(tDof, vUv); c = mix(c, d.rgb, smoothstep(.05, .45, d.a) * fx); }
        #endif
        #ifdef PACKED_AO
        vec4 glow=texture2D(tBloom,vUv);
        float shade=mix(1.,glow.a,fx*aoK*(1.-smoothstep(1.,2.2,lum(c))));
        c *= mix(aoC,vec3(1.),shade);
        #elif defined(AO)
        if (aoK > 0.) { float z = zAt(vUv), s = 0., w = 1e-4; for (int i = 0; i < 4; i++) { vec2 a = texture2D(tAo, vUv + (vec2(i & 1, i >> 1) - .5) * aoPx).rg; float k = 1. / (.02 + abs(a.g - z) / z * 12.); s += a.r * k; w += k; }
          float a = mix(1., s / w, fx * aoK * (1. - smoothstep(1., 2.2, lum(c)))); c *= mix(aoC, vec3(1.), a); }
        #endif
        #ifdef RAYS
        if (rayK > 0.) c += texture2D(tRay, vUv).rgb * rayC * rayK * fx;
        #endif
        #ifdef BLOOM
        #ifdef SOFT
          if (bloom > 0.) {
            vec2 d = 1.5 / vec2(textureSize(tBloom, 0));
            vec3 b = texture2D(tBloom, vUv).rgb * .4;
            b += (texture2D(tBloom, vUv + d).rgb + texture2D(tBloom, vUv - d).rgb + texture2D(tBloom, vUv + vec2(-d.x,d.y)).rgb + texture2D(tBloom, vUv + vec2(d.x,-d.y)).rgb) * .15;
            c += b * bloom;
          }
        #elif defined(PACKED_AO)
          c += glow.rgb * bloom;
        #else
          c += texture2D(tBloom, vUv).rgb * bloom;
        #endif
        #endif
        c *= exposure * vec3(1. + .07 * warmth, 1., 1. - .1 * warmth);
        c = neutral(c); c = pow(max(c, 0.), vec3(1. / 2.2)); // 以下在显示空间里调色
        float l = lum(c); c = mix(c, c * mix(vec3(1.), shC * 1.6 + .2, .9), shAmt * (1. - smoothstep(0., .55, l))); c = mix(c, 1. - (1. - c) * (1. - liC * .35), liAmt * smoothstep(.45, 1., l));
        c = mix(vec3(l), c, saturation * (1. - gray)); vec3 s = clamp(c, 0., 1.); s = s * s * (3. - 2. * s); c = mix(c, s, (contrast - 1.) * 2.);
        c = mix(c, vigC, clamp(vig * smoothstep(.32, 1.25, r2), 0., 1.) * fx);
        c = mix(c, flashC, flash * fx);
        float n = fract(sin(dot(gl_FragCoord.xy + time * 61.7, vec2(12.9898, 78.233))) * 43758.5453) + ign(gl_FragCoord.xy + time * 13.) - 1.;
        c += n * (grain * (1. - .6 * l) + .0025);
        #ifdef EDGE_LIGHT
          c = playEdge(c, q, edge);
        #endif
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`, {
      ...(coarse && { edge: this.edge }), ...(cfg.ao ? D : {}), t: null, tAo: null, tBloom: null, tRay: null, tDof: null, aoPx: new THREE.Vector2(), res: new THREE.Vector2(), hole: this.hole,
      exposure: 1, contrast: 1, saturation: 1, warmth: 0, vig: 0, grain: 0, time: 0, bloom: 0, rayK: 0, dofK: 0, aoK: 0, sharp: 0, speed: 0, chroma: 0, flash: 0, gray: 0, shAmt: 0, liAmt: 0, aspect: 1,
      shC: new THREE.Color(), liC: new THREE.Color(), aoC: new THREE.Color(), vigC: new THREE.Color(), rayC: new THREE.Color(), flashC: this._flash,
    }, { ...(coarse && { EDGE_LIGHT: 1 }), ...(cfg.down && { SOFT: 1 }), ...(packed ? { PACKED_AO: 1 } : cfg.ao && { AO: 1 }), ...(cfg.bloom && { BLOOM: 1 }), ...(cfg.rays && { RAYS: 1 }), ...(cfg.dof && { DOF: 1 }), ...((!cfg.lean || cfg.flex) && { SHARP: 1 }) });
    this.dirty = true;
  }
  /** w,h：实际像素 */
  size(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.s=1; this.vw=w; this.vh=h; this.region.set(1,1,.5/w,.5/h);
    if (this.cfg.direct) return;
    this.rt.setSize(w, h); this.rt.scissorTest=false; const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1);
    const ao = this.cfg.aoDiv || 2, div = this.cfg.bloomDiv || (1 << (this.cfg.down || 1));
    for (const t of [this.aoA,this.aoB]) t?.setSize(Math.max(1,Math.floor(w/ao)),Math.max(1,Math.floor(h/ao)));
    this.dofRT?.setSize(a, b); this.rayRT?.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.mips?.forEach((m, i) => m.forEach((t) => t.setSize(Math.max(2, (w/div) >> i), Math.max(2, (h/div) >> i))));
  }
  // 复用整张目标。three 还原投影、镜子之后会重新取这里的矩形，解析也受裁剪框限制。
  view(s) {
    if(s===this.s)return;
    const w=this.vw=Math.max(1,Math.round(this.w*s)),h=this.vh=Math.max(1,Math.round(this.h*s)),rt=this.rt;
    this.s=s;rt.viewport.set(0,0,w,h);rt.scissor.copy(rt.viewport);rt.scissorTest=s<1;
    this.region.set(w/this.w,h/this.h,.5/this.w,.5/this.h);
  }
  _go(p, to) { this.r.setRenderTarget(to); if(this.pad)this.r.clear(true,!to,false); p.render(this.r); }
  // 消费者已经画完。只绑读端，不打断合成，不丢画布颜色和灯光图。
  _discard(){
    const r=this.r,gl=r.getContext(),read=gl.READ_FRAMEBUFFER;
    const discard=(rt,parts)=>{
      const fb=rt && r.properties.get(rt).__webglFramebuffer;if(!fb)return;
      r.state.bindFramebuffer(read,fb);gl.invalidateFramebuffer(read,parts);
    };
    discard(this.rt,this.rt.depthBuffer?ALL:COLOR);if(this.mips)for(let i=0;i<this.mips.length;i++){const m=this.mips[i];discard(m[0],COLOR);if(i<this.mips.length-1)discard(m[1],COLOR);}
    discard(this.aoA,COLOR);discard(this.aoB,COLOR);
    discard(this.shadow,DEPTH_ONLY);discard(this.rear,COLOR);this.shadow=this.rear=null;
    r.state.bindFramebuffer(read,null);
    if(!r.state.getBoundFramebuffer(gl.DRAW_FRAMEBUFFER))gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER,[gl.DEPTH]);
  }

  render(scene, camera, look, bloom, dt, scale, safety) {
    if (this.cfg.direct) { this.t = (this.t + dt) % 10; this.r.setRenderTarget(null); this.r.render(scene, camera); if(this.pad){const gl=this.r.getContext();safety?.stage(gl,'main');gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER,[gl.DEPTH]);} return; }
    const r = this.r, C = this.cfg, U = this.pOut.material.uniforms, asp = this.w / this.h, K = this.kick, T = this.rt.texture;
    r.setRenderTarget(this.rt); if (!this.pad && !C.down) r.clear(); r.render(scene, camera); // 阴影、镜面反射、后视镜都在这一步里
    if(safety && safety.frames>0)safety.stage(r.getContext(),'main');
    const ac = r.autoClear; r.autoClear = false;
    const e = camera.projectionMatrix.elements, dep = (p) => { const u = p.material.uniforms; u.clip.value.set(camera.near, camera.far); u.inv.value.set(1 / e[0], 1 / e[5]); return u; };
    const ao = C.ao && look.ao;
    if(this.packed){
      const u=dep(this.pPre);dep(this.pUp);u.far.value=ao?ao.far:0;
      if(ao){u.radius.value=ao.radius;u.power.value=ao.power;u.aspect.value=asp;U.aoC.value.set(ao.color);}
    }else if (ao) {
      const u = dep(this.pAo); u.radius.value = ao.radius; u.power.value = ao.power; u.far.value = ao.far; u.aspect.value = asp; this._go(this.pAo, this.aoA);
      const b = this.pBlur.material.uniforms; b.t.value = this.aoA.texture; b.dir.value.set(1 / this.aoA.width, 0); this._go(this.pBlur, this.aoB); b.t.value = this.aoB.texture; b.dir.value.set(0, 1 / this.aoA.height); this._go(this.pBlur, this.aoA);
      dep(this.pOut); U.tAo.value = this.aoA.texture; U.aoPx.value.set(1 / this.aoA.width, 1 / this.aoA.height); U.aoC.value.set(ao.color);
    }
    U.aoK.value = ao ? (ao.k ?? 1) : 0;
    if (C.down) {
      U.bloom.value = 0;
      if (bloom.strength > 0) {
        const a = this.pPre.material.uniforms, dst = this.mips[0][0];
        a.t.value = T; a.px.value.set(1 / this.vw, 1 / this.vh); a.threshold.value = bloom.threshold; a.haze.value = bloom.haze ?? .02;
        this._go(this.pPre, dst); U.tBloom.value = dst.texture; U.bloom.value = bloom.strength * (1 + .45 + bloom.radius * .75);
      }
    } else if (C.bloom) {
      const M = this.mips, a = this.pPre.material.uniforms, d = this.pDown.material.uniforms, u = this.pUp.material.uniforms, n = M.length;
      a.t.value = T; a.px.value.set(1 / this.vw, 1 / this.vh); a.threshold.value = bloom.threshold; a.haze.value = bloom.haze ?? 0.02; this._go(this.pPre, M[0][0]);
      for (let i = 1; i < n; i++) { const s = M[i - 1][0]; d.t.value = s.texture; d.px.value.set(1 / s.width, 1 / s.height); this._go(this.pDown, M[i][0]); }
      u.k.value = 0.45 + bloom.radius * 0.75; for (let i = n - 2; i >= 0; i--) { const s = i === n - 2 ? M[i + 1][0] : M[i + 1][1]; u.t.value = s.texture; u.base.value = M[i][0].texture; u.px.value.set(1 / s.width, 1 / s.height); if(this.packed)u.blurAo.value=!i && !!ao; this._go(this.pUp, M[i][1]); }
      U.tBloom.value = M[0][1].texture; U.bloom.value = bloom.strength;
    }
    let ray = 0;
    if (C.rays && look.rays) {
      const L = look.rays, v = this._v.set(...L.dir).normalize(), f = camera.getWorldDirection(this._d).dot(v);
      if (f > 0.1) { v.multiplyScalar(1000).add(camera.position).project(camera); this._s.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); const o = Math.max(Math.abs(v.x), Math.abs(v.y)); ray = L.strength * Math.min(1, (f - 0.1) * 4) * Math.max(0, Math.min(1, (1.9 - o) / 0.7)); }
      if (ray > 0.004) { const u = dep(this.pRay); u.t.value = T; u.aspect.value = asp; u.len.value = L.length ?? 0.9; this._go(this.pRay, this.rayRT); U.tRay.value = this.rayRT.texture; U.rayC.value.set(L.color || '#ffffff'); }
    }
    U.rayK.value = ray;
    const D = C.dof && look.dof;
    if (D) { const u = dep(this.pDof); u.t.value = T; u.aspect.value = asp; u.span.value = D.span ?? 1; u.dof.value.set(D.focus, D.near ?? 3, D.far ?? 8, D.max ?? 0.8); this._go(this.pDof, this.dofRT); U.tDof.value = this.dofRT.texture; }
    U.dofK.value = D ? 1 : 0;
    this.t = (this.t + dt) % 10; U.t.value = T; U.res.value.set(this.vw, this.vh); U.aspect.value = asp; U.time.value = this.t; U.sharp.value = (C.sharpen ?? (C.lean ? 0 : scale < 0.99 ? 0.6 : 0.18)) + (1-this.s)*FLEX.sharp;
    for (const k of ['exposure', 'contrast', 'saturation', 'warmth', 'grain']) U[k].value = look[k];
    U.vig.value = look.vignette + K.vignette; U.vigC.value.set(look.vignetteColor).convertLinearToSRGB(); U.shC.value.set(look.shadow).convertLinearToSRGB(); U.liC.value.set(look.light).convertLinearToSRGB(); U.shAmt.value = look.shadowAmt; U.liAmt.value = look.lightAmt;
    U.speed.value = K.speed; U.chroma.value = K.chroma; U.flash.value = K.flash; U.gray.value = K.gray;
    this._go(this.pOut, null); r.autoClear = ac; if(this.pad)this._discard();
  }
  /** 把全部后期着色器先编译掉 */
  compile() { if (!this.passes) return; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); for (const p of this.passes) { const s = new THREE.Scene(); s.add(p._mesh); this.r.setRenderTarget(p === this.pOut ? null : this.mips?.[0][0] || null); this.r.compile(s, cam); s.remove(p._mesh); } this.r.setRenderTarget(null); }
  free() {
    if (!this.passes) return; this.rt.depthTexture?.dispose(); this.rt.dispose(); for (const t of [this.aoA, this.aoB, this.dofRT, this.rayRT, ...(this.mips || []).flat()]) t?.dispose();
    for (const p of this.passes) { p.material.dispose(); } this.aoA = this.aoB = this.dofRT = this.rayRT = this.mips = this.passes = null;
  }
}
const DEPTH_IF = (cfg) => (cfg.ao ? DEPTH : '');
