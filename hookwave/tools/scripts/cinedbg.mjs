// 吞舟演出头三帧的内部状态，查镜头跳变用
export default async ({ step, ev, log, until, play }) => {
  await play(); await until(() => __game.angling.phase === 'aim' && __game.mode === 'cast', 60); await step(1);
  await ev(() => { const G = __game, A = G.angling, b = G.sail.s, y = b.yaw + 0.1; A.start(G.nextFish({}).fish, { noChain: true }); void G.openingEnd({ x: b.x - Math.sin(y) * 17, z: b.z - Math.cos(y) * 17, yaw: 1 }, { sp: 'mahi', len: 1.15 }); });
  for (let i = 0; i < 3; i++) { await step(0.05); log(await ev(() => { const G = __game, c = G.st.engine.camera, st = G.st; return { cam: c.position.toArray(), q: c.quaternion.toArray(), fov: c.fov, pose: { ...st.pose }, focus: st.sky.focus, end: st.line.end.toArray(), sail: { x: G.sail.s.x, z: G.sail.s.z, yaw: G.sail.s.yaw }, mode: G.mode, fade: [...document.querySelectorAll('#ui > *')].filter((x) => getComputedStyle(x).opacity !== '0').map((x) => x.className).join('|') }; })); }
};
