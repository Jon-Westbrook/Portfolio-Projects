/*
 * Grid background (replaced the aurora shader; see git history for it).
 *
 * A faint 48px pink grid covers the page. On a fine pointer, the grid
 * brightens within ~240px of the cursor with a soft glow, following it with
 * light damping (λ = 6). Frames run only while the lens is moving or fading,
 * so an idle page costs nothing. Touch screens see the faint grid only.
 */
(() => {
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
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

  if (finePointer) {
    addEventListener('pointermove', e => {
      // Start at the pointer instead of sliding in from the corner.
      if (target.lens === 0 && cur.lens < 0.01) { cur.x = e.clientX; cur.y = e.clientY; }
      target.x = e.clientX; target.y = e.clientY; target.lens = 1;
      wake();
    }, { passive: true });
    document.addEventListener('pointerleave', () => { target.lens = 0; wake(); });
    addEventListener('blur', () => { target.lens = 0; wake(); });
  }

  function mount() {
    document.body.prepend(el);
    requestAnimationFrame(() => el.classList.add('is-ready'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
