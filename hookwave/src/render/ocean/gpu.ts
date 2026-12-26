// 全屏计算通道的小工具
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
export type Uni = Record<string, { value: unknown }>;
export function pass(frag: string, uniforms: Uni, defines: Record<string, string | number> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
}
export interface RtOpt { type?: THREE.TextureDataType; format?: THREE.PixelFormat; count?: number; linear?: boolean; repeat?: boolean; mips?: boolean; aniso?: number }
const texOpt = (o: RtOpt) => ({ type: o.type ?? THREE.HalfFloatType, format: o.format ?? THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, minFilter: o.mips ? THREE.LinearMipmapLinearFilter : o.linear === false ? THREE.NearestFilter : THREE.LinearFilter, magFilter: o.linear === false ? THREE.NearestFilter : THREE.LinearFilter, wrapS: o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, generateMipmaps: !!o.mips, anisotropy: o.aniso ?? 1, depthBuffer: false } as const);
export const rt = (w: number, h: number, o: RtOpt = {}) => new THREE.WebGLRenderTarget(w, h, { ...texOpt(o), count: o.count ?? 1 });
/** 数组渲染目标，可多附件。three 只替换第一个附件为数组纹理，其余要自己补 */
export function rtArray(w: number, h: number, layers: number, o: RtOpt = {}): THREE.WebGLArrayRenderTarget {
  const n = o.count ?? 1, t = texOpt(o), r = new THREE.WebGLArrayRenderTarget(w, h, layers, { ...t, count: n });
  for (let i = 1; i < n; i++) { const a = new THREE.DataArrayTexture(null, w, h, layers), b = r.texture; a.type = b.type; a.format = b.format; a.minFilter = b.minFilter; a.magFilter = b.magFilter; a.wrapS = b.wrapS; a.wrapT = b.wrapT; a.generateMipmaps = b.generateMipmaps; a.anisotropy = b.anisotropy; a.colorSpace = b.colorSpace; a.flipY = false; Object.assign(a, { isRenderTargetTexture: true, renderTarget: r }); r.textures[i] = a; }
  return r;
}
export class Gpu {
  readonly quad = new FullScreenQuad(); /** 32 位浮点可否作渲染目标 */ readonly f32: boolean;
  constructor(readonly r: THREE.WebGLRenderer) {
    let ok = !!r.extensions.get('EXT_color_buffer_float');
    if (ok) { const g = r.getContext() as WebGL2RenderingContext, t = g.createTexture(), f = g.createFramebuffer(), pt = g.getParameter(g.TEXTURE_BINDING_2D) as WebGLTexture | null, pf = g.getParameter(g.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null; // 有扩展不等于能画，真建一个验证
      g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, 4, 4); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; g.bindFramebuffer(g.FRAMEBUFFER, pf); g.bindTexture(g.TEXTURE_2D, pt); g.deleteFramebuffer(f); g.deleteTexture(t); }
    else r.extensions.get('EXT_color_buffer_half_float');
    this.f32 = ok;
  }
  run(m: THREE.Material, target: THREE.WebGLRenderTarget | null, layer = 0) { this.r.setRenderTarget(target, layer); this.quad.material = m; this.quad.render(this.r); }
  dispose() { this.quad.dispose(); }
}
