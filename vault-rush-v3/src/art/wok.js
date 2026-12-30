// 王婶那只旧锅。锅、弹簧、底板各一件，只拉弹簧，不把铜锅压成饼。
import * as THREE from 'three';
import { Kit, box, cyl, tube, torus } from './kit.js';
import { relicGeo } from './relics.js';
import { ToyMaterial } from './materials.js';
import { KIT } from '../data/tune.js';

export function springWok() {
  const K = KIT.wok, o = new THREE.Group(), base = new Kit(), wire = new Kit(), pts = [];
  base.add(box(1.03,.13,.94,.055), '#573326', 'metal', { y:.08 });
  base.add(box(1.01,.055,.92,.025), '#df863b', 'metal', { y:.135 });
  base.add(cyl(.38,.4,.08,20), '#392d30', 'metal', { y:.19 });
  for (const x of [-.39,.39]) for (const z of [-.35,.35]) base.add(cyl(.062,.07,.075,7), '#ffbe41', 'gold', { x,y:.19,z });
  for (let i = 0; i <= 60; i++) { const a = i * Math.PI / 8; pts.push([.27 * Math.cos(a), (K.spring - .18) * i / 60, .27 * Math.sin(a)]); }
  wire.add(tube(pts,.068,80,7), '#e6e1ce', [.21,1,0]); wire.add(torus(.27,.073,6,20), '#ffbd4c', 'metal', { y:K.spring-.18,rx:Math.PI/2 });
  const coil = wire.mesh({ cast:false }), pot = new THREE.Mesh(relicGeo('pot'), new ToyMaterial({ emissive:0xff2b06, emissiveIntensity:0 }));
  coil.position.y = .21; pot.position.y = K.spring; pot.scale.setScalar(1.53); pot.rotation.y = -.34; pot.receiveShadow = true;
  o.add(base.mesh({ cast:false }), coil, pot); o.userData = { coil, pot }; return o;
}

/** 三道金线跟着第一件挑起来，末件带走。只造一遍，整条沿本地 Z 轴伸到车口，飞行时只截取一段。 */
export function wokTrail(path, mouth) {
  const K = KIT.wok, a = new THREE.Vector3(0,K.lip,0), v = new THREE.Vector3(), pts = [], ids = [], rgb = [];
  const n = 96, gold = new THREE.Color(0xffae24), hot = new THREE.Color(0xfffd9a);
  for (let i=0; i<=n; i++) {
    path(v.set(0,mouth.y,1),a,i/n);
    for (const x of [-.14,-.11,-.055,.055,.11,.14]) { pts.push(v.x+x*K.streak/.14,v.y,v.z); (Math.abs(x)<.1 ? hot : gold).toArray(rgb,rgb.length); }
    if (i) for (let j=6*i-6; j<6*i; j+=2) ids.push(j,j+1,j+6,j+1,j+7,j+6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3)); g.setIndex(ids);
  const m = new THREE.MeshBasicMaterial({ vertexColors:true,transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide }); m.forceSinglePass = true;
  const o = new THREE.Mesh(g,m); o.visible = false;
  o.userData.draw = (x,z,dx,dz,head,end) => {
    const l = Math.max(0,Math.floor(n*end)), r = Math.min(n,Math.ceil(n*head));
    o.visible = r>l; if (!o.visible) return;
    o.position.set(x,0,z); o.scale.z = Math.hypot(dx,dz); o.rotation.y = Math.atan2(dx,dz);
    g.setDrawRange(l*18,(r-l)*18);
  };
  return o;
}

// 每片只有十六个三角，借同一份圆面；动 transform，不改几何体。
export function wokShadows(S) {
  const K = KIT.wok, geo = new THREE.CircleGeometry(1,16), mat = new THREE.MeshBasicMaterial({color:0x340f0a,transparent:true,opacity:K.shadowAlpha,depthWrite:false});
  const o = new THREE.Group(); geo.rotateX(-Math.PI/2);
  for (let i=0; i<K.show; i++) { const dot = new THREE.Mesh(geo,mat); dot.visible = false; o.add(dot); }
  S.scene.add(o); S.warm.push(o); S.rf?.hide.push(o); return o.children;
}
