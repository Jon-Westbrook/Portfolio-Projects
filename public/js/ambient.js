/*
 * Grid background (replaced the aurora shader; see git history for it).
 *
 * A faint 48px pink grid covers the page. It brightens within ~240px of the
 * pointer with a soft glow, following it with light damping (λ = 6): the
 * mouse cursor on desktop, a finger on touch screens (the glow follows the
 * touch and fades out after it lifts). Frames run only while the lens is
 * moving or fading, so an idle page costs nothing.
 */
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = document.createElement('div');
  el.className = 'ambient ambient-grid';
  el.setAttribute('aria-hidden', 'true');

  const target = { x: 0, y: 0, lens: 0 };
  const cur = { x: 0, y: 0, lens: 0 };
  let raf = 0;
  let last = 0;

  function render() {
    el.style.setProperty('--x', `${cur.x.toFixed(1)}px`);
    el.style.setProperty('--y', `${cur.y.toFixed(1)}px`);
    el.style.setProperty('--lens', cur.lens.toFixed(3));
  }

  function tick(now) {
    const k = reduceMotion ? 1 : 1 - Math.exp(-6 * Math.min(0.1, (now - last) / 1000));
    last = now;
    cur.x += (target.x - cur.x) * k;
    cur.y += (target.y - cur.y) * k;
    cur.lens += (target.lens - cur.lens) * k;
    render();
    const settled = Math.abs(target.x - cur.x) < 0.5 && Math.abs(target.y - cur.y) < 0.5 && Math.abs(target.lens - cur.lens) < 0.002;
    raf = settled ? 0 : requestAnimationFrame(tick);
  }

  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function follow(e) {
    // Start at the pointer instead of sliding in from the last spot.
    if (cur.lens < 0.01) { cur.x = e.clientX; cur.y = e.clientY; }
    target.x = e.clientX; target.y = e.clientY; target.lens = 1;
    wake();
  }
  function fade() { target.lens = 0; wake(); }

  // Mouse: glow while the cursor is over the page. Touch and pen: glow while
  // the finger is down (pointermove only fires then), fade when it lifts or
  // the browser takes the gesture over to scroll.
  addEventListener('pointermove', follow, { passive: true });
  addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') follow(e); }, { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') fade(); }, { passive: true });
  addEventListener('pointercancel', fade, { passive: true });
  document.addEventListener('pointerleave', fade);
  addEventListener('blur', fade);

  function mount() {
    document.body.prepend(el);
    requestAnimationFrame(() => el.classList.add('is-ready'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
