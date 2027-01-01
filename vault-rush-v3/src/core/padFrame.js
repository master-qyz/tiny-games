// 投影前由 padPass 送灯光和相机表。three r188 选好程序后，借 state.useProgram 送物体矩阵。
import { AdditiveBlending, CustomBlending, OneFactor, MultiplyBlending, OneMinusDstColorFactor, ZeroFactor, Material, Color } from 'three';
import { nudge } from '../art/nudge.js';
import { follow } from '../art/toyShader.js';
import { PAD_RENDER } from '../data/tune/quality.js';
import { installPass } from './padPass.js';
import { padShader } from './padShader.js';

// 常驻的贴图有固定座位，避免同一张环境图在不同的物件上反复挪位置。
// WebGL2 组合纹理单元至少 32 个。低位留给 three 的临时贴图，高位按用途固定。
function samplers(gl, map, end) {
  for (const [k, off] of [['envMap', 1], ['dfgLUT', 2], ['directionalShadowMap', 3], ['spotShadowMap', 6], ['spotLightMap', 9], ['boneTexture', 10], ['batchingTexture', 11], ['batchingIdTexture', 12], ['tNoise', 13]]) {
    const u = map[k]; if (!u || u.size > (k==='spotLightMap' || k==='spotShadowMap' ? 3 : 1)) continue;
    // 链接后所有采样器默认都指 0。即使第一次灯表还空，也先把阴影、整数表和三维纹理分开。
    const set = u.setValue, first=end-off; let fixed, slot;
    for(let i=0;i<(u.size||1);i++)u.cache[i]=first+i;
    if(u.size)gl.uniform1iv(u.addr,u.cache);else gl.uniform1i(u.addr,first);
    u.setValue = function (gl, v, textures) {
      if (!fixed) { fixed = Object.create(textures); fixed.allocateTextureUnit = () => slot++; }
      slot = first; if(!this.size || v.length)set.call(this, gl, v, fixed);
    };
  }
}
// 同一材质混用骨骼、实例和普通网格时，交错绘制会让 three 每件都重选着色器。
const finish = m => m.blending === MultiplyBlending ? 'MULTIPLY' : m.blending === AdditiveBlending ? (m.premultipliedAlpha ? 'LIGHT' : 'ADD')
  : m.blending === CustomBlending && m.blendSrc === OneFactor ? (m.blendDst === OneFactor ? 'LIGHT' : m.name === 'hintLeak' ? 'SEAM' : m.name === 'fxSprites' ? 'SPRITES' : 'PRE')
  : m.transparent ? (m.premultipliedAlpha ? 'PRE' : 'ALPHA') : 'SOLID';
const kind = o => o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : o.isSkinnedMesh ? 3 : o.isBatchedMesh ? 4 : 0;
const color = new Color();
const rgb = (a, i, c, w) => { color.set(c).convertLinearToSRGB().toArray(a, i); a[i+3] = w; };
function lightData(a, u) {
  const sun = u.directional[0], h = u.hemi[0], points = u.point, spots = u.spot;
  if (sun) { sun.direction.toArray(a, 92); sun.color.toArray(a, 96); u.directionalShadowMatrix[0]?.toArray(a, 216); }
  if (h) { h.direction.toArray(a, 100); h.skyColor.toArray(a, 104); h.groundColor.toArray(a, 108); }
  for (let i = 0; i < points.length && i < 2; i++) {
    const p = points[i], o = i * 4; p.position.toArray(a, 112+o); a[115+o] = p.distance; p.color.toArray(a, 120+o); a[123+o] = p.decay;
  }
  for (let i = 0; i < spots.length && i < 3; i++) {
    const p = spots[i], o = i * 4; p.position.toArray(a, 128+o); a[131+o] = p.distance; p.direction.toArray(a, 140+o); a[143+o] = p.decay;
    p.color.toArray(a, 152+o); a[155+o] = p.coneCos; a[164+i] = p.penumbraCos; u.spotLightMatrix[i]?.toArray(a, 168 + i*16);
  }
}
export class PadFrame {
  constructor(e) {
    const r = e.renderer, gl = r.getContext(); this.e = e; this.gl = gl; this.variants = new WeakMap(); this.mainMats = new Map(); this.data = new Float32Array(244); this.object = new Float32Array(44);
    this.units = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    // 只排不透明。投影、后视镜不盖掉主镜头的程序号，透明队列仍按深度画。
    const order = this.keys = [];
    // 俯视银行最后画地面，墙、柜子和角色挡住的地砖直接走深度剔除。
    this.order = (a,b) => a.groupOrder-b.groupOrder || a.renderOrder-b.renderOrder || (this.floor && (!!a.material.userData.tile-!!b.material.userData.tile)) || (order[a.id] || 0)-(order[b.id] || 0) || a.material.id-b.material.id || a.z-b.z || a.id-b.id;
    this.draw = r.renderBufferDirect; this.attach();
    r.renderBufferDirect = (cam, scene, g, m, o, group) => {
      if (e.fastPath && m.isMeshDepthMaterial) m = this.variant(m, kind(o));
      else if (e.fastPath && scene === e.scene && !m.isMeshDistanceMaterial && !m.isRawShaderMaterial) {
        if (!m.visible || !m.colorWrite && !m.depthWrite || !g.drawRange.count || o.isInstancedMesh && !o.count || g.isInstancedBufferGeometry && !g.instanceCount) return;
        m = this.material(m, o, cam !== this.main);
        this.cam = cam; this.mesh = o; this.mat = m;
      }
      if (this.fault) { this.mat = null; return; }
      try { this.draw(cam, scene, g, m, o, group); }
      catch (err) { if (!this.fault) throw err; this.mat = null; }
    };
  }
  // three 按材质对象记上次选的程序和灯光表。给不同网格、后视镜各留一格，颜色、版本、纹理仍取原件。
  variant(m, k) {
    if (!k) return m;
    let list = this.variants.get(m);
    if (!list) {
      this.variants.set(m, list = []);
      const free = () => {
        for (const v of list) v?.dispose();
        this.variants.delete(m); m.removeEventListener('dispose', free);
      };
      m.addEventListener('dispose', free);
    }
    if (!list[k]) {
      const v = Object.create(m); v._listeners = {}; list[k] = v;
      if (!m.isMeshDepthMaterial) {
        // 预编译双面时 three 会写 side 和 version，不能挡住原件后来换档和切正反面的变化。
        for (const key of ['side','version','uniformsNeedUpdate']) Object.defineProperty(v,key,{ get:()=>m[key], set:x=>{ m[key]=x; } });
        this.prepare(v,m);
        if (k >= 15 && (m.blending === AdditiveBlending || finish(m) === 'LIGHT')) {
          v.blending = CustomBlending; v.blendSrc = OneMinusDstColorFactor; v.blendDst = OneFactor; v.blendSrcAlpha = ZeroFactor; v.blendDstAlpha = OneFactor;
        }
      }
    }
    return list[k];
  }
  // 不透明物件最常用的那种网格直接用本体。每个物件都套一层不同的原型，three 在 setProgram 里读材质很慢。
  material(m, o, mirror) {
    if (m.isRawShaderMaterial || m.isMeshDistanceMaterial) return m;
    const k = kind(o);
    if (!mirror && !m.transparent && m.isMeshStandardMaterial && m.blending !== AdditiveBlending) {
      const first = this.mainMats.get(m);
      if (!first) {
        this.mainMats.set(m,{ k, key:m.customProgramCacheKey, orig:m.onBeforeCompile });
        this.prepare(m,m); m.needsUpdate = true; return m;
      }
      if (first.k === k) return m;
    }
    return this.variant(m, (mirror ? 10 : this.e.post.cfg.direct ? 15 : 5) + k);
  }
  // 换档、离场、试画标准帧和故障回退都先还原，强制 three 重选程序，不沿用 pad 的缓存。
  release() {
    if(this.root){
      // 体检切回标准路径、回退和离场都要还原影图，下一次投影由 three 按尺寸重建。
      if(this.light && this.original){const q=this.light.shadow;q.mapSize.setScalar(this.original);q.needsUpdate=true;}
      this.original=0;this.root.children.length=0;this.e.renderer.padAccess.casters=null;this.mirror=this.light=null;
    }
    for (const [m, saved] of this.mainMats) { m.customProgramCacheKey = saved.key; m.onBeforeCompile = saved.orig; m.needsUpdate = true; }
    this.mainMats.clear();
  }
  // compileAsync 在交还控制权之前已经收集完材质。网格只在收集期间临时换材质。
  compile(scene, cam, mirror, target = scene) {
    const restore = [];
    try {
      scene.traverse(o => {
        const m = o.material; if (!m) return; restore.push([o,m]);
        o.material = Array.isArray(m) ? m.map(q=>this.material(q,o,mirror)) : this.material(m,o,mirror);
      });
      return this.e.renderer.compileAsync(scene, cam, target);
    } finally { for (const [o,m] of restore) o.material = m; }
  }
  // 上下文恢复后，three 会重新造 state。这里也要丢掉旧程序的地址和缓冲。
  attach() {
    const { gl, e } = this, r = e.renderer, use = r.state.useProgram;
    this.fault = this.mat = null; this.programs = new WeakMap(); this.ring = Array.from({length:PAD_RENDER.copies},()=>[]); this.frame = 0;
    // 正式包关了 three 的着色器日志。每个新程序首次绑定前单独查链接，包括进场后才出现的材质和后期。
    const seen = new WeakSet(); installPass(this);
    r.state.useProgram = (p) => {
      if (e.fastPath && p && !seen.has(p)) {
        if (!gl.getProgramParameter(p,gl.LINK_STATUS)) { this.fault = 'link'; throw Error('着色器链接失败'); }
        seen.add(p);
      }
      const changed = use(p), m = this.mat;
      if (m) { this.mat = null; this.send(r.properties.get(m)); }
      return changed;
    };
  }
  prepare(m, source) {
    const saved = this.mainMats.get(source), key = saved?.key || m.customProgramCacheKey, orig = saved?.orig || m.onBeforeCompile, base = key === Material.prototype.customProgramCacheKey ? orig.toString() : null;
    // 离屏的混合方式由 GL 状态决定，padShader 只有直出时才把它写进源码。
    const r = this.e.renderer;
    m.customProgramCacheKey = function () { const id = base ?? key.call(this), rt = r.getRenderTarget?.(); return id + '/pad' + (rt && !rt.isXRRenderTarget ? 'SOLID' : finish(source)); };
    m.onBeforeCompile = function (sh, r) { orig.call(this, sh, r); padShader(sh, finish(source)); };
  }
  begin(look, edge, camera) {
    const a = this.data, { kick: k, post: { w: pw, h: ph, vw, vh } } = this.e;
    this.buffers = this.ring[this.frame++ % PAD_RENDER.copies]; this.cursor = 0;
    if(this.root){this.root.children.length=0;this.e.renderer.padAccess.casters=this.root.children;}
    a[35]=1;a[239]=a[243]=0;a[95]=PAD_RENDER.comparisons[this.e.tier]; // 主光方向后的空格，存本档最多比较几次
    this.floor = this.e.flexible && this.e.kind==='heist' && this.e.family==='heist';
    this.main = camera; this.last = null; this.e.post._flash.toArray(a, 232);
    this.e.scene.fog?.color.toArray(a,236);
    a[240] = PAD_RENDER.ground[this.e.kind] ?? PAD_RENDER.ground.heist; a[241] = PAD_RENDER.glow[this.e.kind] ?? PAD_RENDER.glow.heist; a[242] = PAD_RENDER.soft[this.e.kind] ?? PAD_RENDER.soft.heist;
    follow.value.toArray(a, 36);
    for (let i = 0; i < 3; i++) { nudge.uNudB.value[i].toArray(a, 44+i*4); nudge.uNudK.value[i].toArray(a, 56+i*4); }
    a[68] = look.exposure; a[69] = look.contrast; a[70] = look.saturation * (1-k.gray); a[71] = look.warmth;
    rgb(a, 72, look.shadow, look.shadowAmt); rgb(a, 76, look.light, look.lightAmt); rgb(a, 80, look.vignetteColor, look.vignette + k.vignette);
    a[84] = 1/vw; a[85] = 1/vh; a[235] = vh/ph; a[86] = pw/ph; a[87] = k.flash; edge.toArray(a, 88);
  }
  lightData(lights) { lightData(this.data,lights); }
  write() {
    const {gl,data:a,buffers:b}=this,i=this.cursor++;
    if(!b[i]){b[i]=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,b[i]);gl.bufferData(gl.UNIFORM_BUFFER,a.byteLength,gl.DYNAMIC_DRAW);}
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,b[i]);gl.bufferSubData(gl.UNIFORM_BUFFER,0,a);return b[i];
  }
  send(props) {
    const { gl, cam, mesh, data: a } = this, program = props.currentProgram;
    if (cam === this.main) this.keys[mesh.id] = program.id;
    let obj = this.programs.get(program);
    if (obj === undefined) {
      const map = program.getUniforms().map;
      samplers(gl, map, this.units); obj = map.pfObject || null; this.programs.set(program, obj);
    }
    // 主镜头和后视镜已在投影前填好。其他临时取景仍支持切回和补灯。
    if (this.last !== cam || !this.lit && props.needsLights) {
      this.last = cam; this.lit = props.needsLights;
      cam.matrixWorldInverse.toArray(a); cam.projectionMatrix.toArray(a, 16);
      const pos = cam.matrixWorld.elements; a[32] = pos[12]; a[33] = pos[13]; a[34] = pos[14];
      if (this.lit) {
        const u=props.uniforms;
        lightData(a,{directional:u.directionalLights.value,hemi:u.hemisphereLights.value,point:u.pointLights.value,spot:u.spotLights.value,directionalShadowMatrix:u.directionalShadowMatrix?.value,spotLightMatrix:u.spotLightMatrix?.value});
      }
      if (props.uniforms.uAirLow) a.set(props.uniforms.uAirLow.value, 40);
      this.write();
    }
    if (obj) {
      const t = this.object, n = mesh.normalMatrix.elements;
      mesh.modelViewMatrix.toArray(t); mesh.matrixWorld.toArray(t, 16);
      for (let i = 0; i < 3; i++) { const j = i*4+32; t[j] = n[i*3]; t[j+1] = n[i*3+1]; t[j+2] = n[i*3+2]; }
      // 路面、街景、道具池已经在世界坐标里。同程序连续画它们时矩阵完全相同。
      const len = obj.size*4; let i = 0;
      if (obj.last) { while (i < len && t[i] === obj.last[i]) i++; if (i === len) return; }
      else obj.last = new Float32Array(t.length);
      obj.last.set(t); gl.uniform4fv(obj.addr, t, 0, len);
    }
  }
}
