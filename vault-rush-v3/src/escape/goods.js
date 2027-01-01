// 补给只在模型上亮边、扫光。贴地光和三颗星用固定的小面片，跟着实例走，动画只传时间。坡道只用坡面和边条。
import * as THREE from 'three';
import { L } from '../i18n.js';
import { ESCAPE, GOOD as K } from '../data/tune.js';

export const GOODS = {
  nitro: { name: L('氮气瓶', 'Nitro bottle'), color: '#15ccff', tell: () => L('撞蓝瓶补氮气', 'Blue bottle refills nitro') },
  repair: { name: L('修车包', 'Repair kit'), color: '#31ee77', tell: () => L('撞绿包修车', 'Green kit repairs the van') },
  box: { name: L('快递箱', 'Mystery box'), color: '#ff5cd0', tell: () => L('撞问号箱拆快递', 'Hit the ? box') }, // 打开是什么由 mods/road/parcel.js 管，这里只借它的光。品红跟坡道的紫要分得开
  ramp: { name: L('坡道', 'Ramp'), color: '#b566ff', tell: (g) => g.bare ? L('冲上坡道起飞', 'Hit the ramp to jump') : L('冲上坡道赚奖金', 'Jump the ramp for cash') },
};

/** 用模型本来的颜色和法线。扫光沿物体表面斜着走，背光的一面也有底色，不透过前车和墙。 */
export function finish(m, kind, time = { value: 0 }) {
  m.material = new THREE.ShaderMaterial({
    name: 'pickup', vertexColors: true, uniforms: { time, tint: { value: new THREE.Color(GOODS[kind].color) }, height: { value: K.height[kind] }, period: { value: K.sweep } },
    vertexShader: /* glsl */`varying vec3 n, c, eye, local;
      void main(){
        mat4 mv = modelViewMatrix * instanceMatrix; vec4 p = mv * vec4(position, 1.);
        n = mat3(mv) * normal; c = color.rgb; local = position; eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`uniform vec3 tint; uniform float time, period, height; varying vec3 n, c, eye, local;
      void main(){
        vec3 N = normalize(n), V = normalize(eye); float edge = pow(max(1. - dot(N, V), 0.), 2.);
        float y = (local.y - .34 * local.x) / height, band = abs(y - (fract(time / period) * 3.8 - 1.));
        float shine = 1. - smoothstep(.01, .13, band), light = .87 + .48 * dot(N, normalize(vec3(-.6, .9, .6)));
        vec3 rgb = c * light + tint * (.14 + 1.35 * edge) + vec3(.66, .85, .93) * (shine * .85 + .22 * edge);
        gl_FragColor = vec4(rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.geometry.scale(K.scale, K.scale, K.scale); return m;
}

/** 每种补给共用五个四边形：地上一圈柔光、模型背后一点光晕、三颗小星。 */
function halo(kind, time) {
  const pos = [], idx = [];
  for (let k = 0; k < 5; k++) { const i = k * 4; pos.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time, tint: { value: new THREE.Color(GOODS[kind].color) }, radius: { value: K.width[kind] * K.scale * K.ground / 2 }, height: { value: K.height[kind] * K.scale }, lift: { value: K.lift }, drift: { value: K.drift }, power: { value: K.power[kind] ?? 1 } },
    vertexShader: /* glsl */`uniform float time, radius, height, lift, drift; varying vec2 q; varying float k, a;
      void main(){
        q = position.xy; k = position.z; mat4 mv = modelViewMatrix * instanceMatrix;
        vec4 p = mv[3]; a = 1.;
        if(k < .5) p = mv * vec4(q.x * radius, 0., -q.y * radius, 1.);
        else if(k < 1.5) p.xy += vec2(0., lift + .5 * height) + vec2(radius * 1.55, height * .93) * q;
        else {
          float t = fract(time / drift + k / 3. + mv[3].w), w = 3.7 * k + t * 1.6;
          a = sin(t * 3.14159); p.xy += vec2(cos(w) * radius, .1 + t * (height + lift)) + q * .14 * a;
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`uniform vec3 tint; uniform float power; varying vec2 q; varying float k, a;
      void main(){
        float r = length(q), f = max(0., 1. - r*r); vec3 c = tint;
        if(k < .5) f *= .52 + .8 * (1. - smoothstep(.01, .16, abs(r - .74)));
        else if(k < 1.5) f = .38 * f * f;
        else { vec2 s = sqrt(abs(q)); f = a * (1. - smoothstep(.66, 1.1, s.x + s.y)); c += .85; }
        gl_FragColor = vec4(c, f * power);
      }`,
  });
  return new THREE.Mesh(g, mat);
}

export class Goods {
  constructor(g) {
    this.g = g; this.time = { value: 0 }; this.list = []; this.glow = {};
    for (const k of ['nitro', 'repair', 'box']) this.glow[k] = g.dyn.def('glow_' + k, () => halo(k, this.time), K.cap);
    const m = this.ring = new THREE.Mesh(new THREE.RingGeometry(.91, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.visible = false; g.scene.add(m);
  }
  add(o) { this.list.push(o); }
  known(kind) { const S = this.g.state.d.seen, k = 'road.' + kind; if (S[k]) return true; S[k] = this.g.run.no || 1; return false; }
  take(o) {
    const g = this.g, v = g.van, k = o.kind, nitro = k === 'nitro', flat = v.flat > 0, color = GOODS[k].color;
    const before = nitro ? v.nitro / v.nitroMax : v.hp / v.maxHp;
    if (nitro) v.nitro = Math.min(v.nitroMax, v.nitro + ESCAPE.nitro);
    else { v.hp = Math.min(v.maxHp, v.hp + v.maxHp * ESCAPE.repair); v.flat = 0; }
    const n = Math.round(((nitro ? v.nitro / v.nitroMax : v.hp / v.maxHp) - before) * 100);
    const fmt = (m) => nitro ? m ? L(`氮气 +${m}%`, `Nitro +${m}%`) : L('氮气满了', 'Nitro full') : m ? flat ? L(`补胎 +${m}%`, `Tire fixed +${m}%`) : L(`车况 +${m}%`, `Repair +${m}%`) : flat ? L('补好胎了', 'Tire fixed') : L('车况满了', 'No damage');
    this.known(k); g.pops.say(fmt(n), 'good.' + k, 1, { key: 'good:' + k + (n ? '' : '0'), n, fmt, life: K.life });
    g.audio.play(nitro ? 'pickup' : 'lockopen', { vol: K.volume, rate: K.rate }); g.hud.gain(k);
    // 让光圈从吃到补给的那侧车尾散开，车底正中会被货厢整个遮住。
    this.side = THREE.MathUtils.clamp(o.x - v.x, -v.hw, v.hw); this.ring.material.color.set(color); this.pop = K.pop;
    g.fx.emit('star', v.s - v.hl * K.tail, v.x + this.side, v.h + K.burst.y, K.burst.n, { ...K.burst, color });
  }
  update(dt) {
    const g = this.g, v = g.van; this.time.value += dt;
    let n = 0; for (const o of this.list) if (!o.dead) {
      this.list[n++] = o; const eta = (o.s - v.s) / Math.max(K.slow, v.v);
      if (!g.ways?.apart(o) && !g.over && !g.tipEnd && !g.say.busy && g.say.clear && g.t > g.introT && eta > K.tell[0] && eta < K.tell[1] && !this.known(o.kind)) g.say.note(GOODS[o.kind].tell(g), K.tell[2], 'good_' + o.kind);
    }
    this.list.length = n;
    const m = this.ring; m.visible = this.pop > 0;
    if (m.visible) { const u = this.pop / K.pop; this.pop -= dt; m.material.opacity = u; m.scale.setScalar(K.radius * (1 - u * u)); g.track.place(m, v.s - v.hl * K.tail, v.x + this.side, v.h + K.y); }
  }
  draw() {
    const g = this.g;
    for (const o of this.list) if (!o.dead && this.glow[o.kind] && o.s - g.van.s < K.see) g.dyn.put(this.glow[o.kind], o.s, o.x, K.y, 0, Math.atan(g.track.at(o.s).slope), 0, o.scale);
  }
}
