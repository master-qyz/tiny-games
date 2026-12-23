// 键鼠 + 触屏输入。鼠标锁定不可用时（例如嵌在网页里）自动退化为"移动鼠标转镜头 + 贴边自转"
import { clamp } from '../shared/rng.js';

export function createInput(canvas, opts) {
  const st = { yaw: 0, pitch: -0.42, mx: 0, my: 0, dig: false, charge: false, jump: false, locked: false, enabled: false, touch: false, sens: 1, invert: false, edge: 0, stick: null, jumpEdge: false };
  const keys = new Set(); const cb = opts;
  let lockFail = false, lastX = null, lastY = null;
  const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const look = (dx, dy, k = 0.0023) => { st.yaw -= dx * k * st.sens; st.pitch = clamp(st.pitch - dy * k * st.sens * (st.invert ? -1 : 1), -1.35, 0.75); };

  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) { if (st.enabled) e.preventDefault(); }
    if (!st.enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(e.code);
    if (e.code === 'Space') st.jumpEdge = true;
    if (e.code === 'KeyF') cb.down('charge');
    cb.key?.(e.code);
  });
  addEventListener('keyup', (e) => { if (keys.delete(e.code) && e.code === 'KeyF') cb.up('charge'); if (e.code === 'Tab') cb.keyup?.(e.code); });
  addEventListener('blur', () => { keys.clear(); release(); });
  const release = () => { if (st.dig) { st.dig = false; cb.up('dig'); } if (st.charge) { st.charge = false; cb.up('charge', true); } };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // 触屏笔记本：碰过屏幕之后再用鼠标，切回鼠标操作
  canvas.addEventListener('pointerdown', (e) => { if (st.touch && e.pointerType === 'mouse') { st.touch = false; st.stick = null; cb.mouseMode?.(); } });
  canvas.addEventListener('mousedown', (e) => {
    if (!st.enabled || st.touch) return;
    e.preventDefault(); canvas.focus();
    if (!st.locked && !lockFail) { lock(); if (e.button === 0 && !st.soft) return; }
    if (e.button === 0) { st.dig = true; cb.down('dig'); }
    if (e.button === 2) { st.charge = true; cb.down('charge'); }
    if (e.button === 1) cb.key?.('KeyE');
  });
  addEventListener('mouseup', (e) => { if (e.button === 0 && st.dig) { st.dig = false; cb.up('dig'); } if (e.button === 2 && st.charge) { st.charge = false; cb.up('charge'); } });
  addEventListener('mousemove', (e) => {
    if (!st.enabled || st.touch) return;
    if (st.locked) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) look(e.movementX, e.movementY); return; }
    if (lockFail) {
      if (lastX !== null) look(e.clientX - lastX, e.clientY - lastY, 0.0042);
      lastX = e.clientX; lastY = e.clientY;
      const u = e.clientX / innerWidth; st.edge = u < 0.07 ? (0.07 - u) / 0.07 : u > 0.93 ? -(u - 0.93) / 0.07 : 0;
    }
  });
  document.addEventListener('mouseleave', () => { st.edge = 0; lastX = null; });
  let prom = false;
  function lock() {
    try {
      const p = canvas.requestPointerLock?.();
      if (!canvas.requestPointerLock) lockFail = true;
      // NotAllowedError 只是"这次不是点击触发的"（联机连得慢时会遇到），下次点画面再锁；SecurityError 才是真的不让锁
      if (p && p.catch) { prom = true; p.catch((err) => { if (!st.everLocked && err?.name !== 'AbortError' && err?.name !== 'NotAllowedError' && !/exited/i.test(err?.message || '')) { lockFail = true; cb.lockFail?.(); } }); }
    } catch { lockFail = true; cb.lockFail?.(); }
  }
  document.addEventListener('pointerlockerror', () => { if (!prom && !st.everLocked) { lockFail = true; cb.lockFail?.(); } });   // 锁成功过就不算失败：Chrome 在 Esc 后一秒多内会拒绝重锁
  document.addEventListener('pointerlockchange', () => {
    const was = st.locked; st.locked = document.pointerLockElement === canvas;
    if (st.locked) { st.everLocked = true; lockFail = false; }
    if (was && !st.locked) { release(); keys.clear(); cb.unlock?.(); }
  });

  // 触屏：右侧空白处拖动转镜头
  let tid = null, tx = 0, ty = 0;
  canvas.addEventListener('touchstart', (e) => { if (!st.enabled) return; e.preventDefault(); if (!st.touch) { st.touch = true; cb.touchMode?.(); } for (const t of e.changedTouches) if (tid === null && t.clientX > innerWidth * 0.32) { tid = t.identifier; tx = t.clientX; ty = t.clientY; } }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === tid) { look(t.clientX - tx, t.clientY - ty, 0.0062); tx = t.clientX; ty = t.clientY; } }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) if (t.identifier === tid) tid = null; };
  canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);

  st.update = (dt) => {
    if (st.edge && st.enabled && !st.locked) st.yaw += st.edge * dt * 2.6;
    let x = 0, y = 0;
    if (st.enabled) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (st.stick) { x += st.stick.x; y -= st.stick.y; }
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    st.mx = x; st.my = y;
    st.jump = st.enabled && (keys.has('Space') || st.jumpTouch || st.jumpEdge); st.jumpEdge = false;
  };
  st.lock = lock;
  st.unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };
  st.reset = () => { keys.clear(); release(); st.stick = null; st.jumpTouch = false; st.edge = 0; lastX = lastY = null; };
  st.look = look;
  st.lockFailed = () => lockFail;
  return st;
}
