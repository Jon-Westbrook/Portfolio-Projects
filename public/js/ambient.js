/*
 * Ambient aurora background (Neon dusk), plain WebGL1.
 *
 * Two layers of 100-degree stripes, as in a CSS "aurora" background: a dark
 * banding layer over a pink → amber → violet gradient, combined with a
 * lighten blend against a slowly drifting copy. The result is muted
 * (32% opacity, 70% saturation, 85% brightness) and fades in from the top-right.
 *
 * On a fine pointer, a cursor lens brightens the aurora locally, bends the
 * stripes away from the cursor and reveals a 48px grid.
 *
 * Animates on every device. Pauses while the tab is hidden. Reduced motion
 * renders one still frame. Without WebGL the page keeps its plain background.
 */
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const canvas = document.createElement('canvas');
  canvas.className = 'ambient';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return;

  const vert = `
    attribute vec2 aPos;
    void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const frag = `
    precision mediump float;
    uniform vec2 uRes;      // canvas size in device pixels
    uniform float uScale;   // device pixels per CSS pixel
    uniform float uTime;
    uniform vec2 uMouse;    // device pixels, origin bottom-left
    uniform float uLens;    // 0..1 lens strength

    const vec3 BG = vec3(0.059, 0.055, 0.051);      // #0F0E0D
    const vec3 PINK = vec3(1.0, 0.239, 0.431);      // #FF3D6E
    const vec3 AMBER = vec3(1.0, 0.624, 0.263);     // #FF9F43
    const vec3 VIOLET = vec3(0.545, 0.361, 1.0);    // #8B5CFF

    // CSS stops: pink 10%, amber 15%, violet 20%, amber 25%, pink 30% (period 30%)
    vec3 palette(float f) {
      if (f < 0.3333) return PINK;
      if (f < 0.5) return mix(PINK, AMBER, (f - 0.3333) / 0.1667);
      if (f < 0.6667) return mix(AMBER, VIOLET, (f - 0.5) / 0.1667);
      if (f < 0.8333) return mix(VIOLET, AMBER, (f - 0.6667) / 0.1667);
      return mix(AMBER, PINK, (f - 0.8333) / 0.1667);
    }

    // Dark banding: bg 0-7%, clear 10-12%, bg 16% (period 16%), softened.
    float dark(float f) {
      float a = 1.0 - smoothstep(0.38, 0.66, f);
      a += smoothstep(0.72, 1.0, f);
      return clamp(a, 0.0, 1.0);
    }

    vec3 layer(float t, float darkPeriod, float colourPeriod, float phase) {
      vec3 c = palette(fract(t / colourPeriod + phase));
      return mix(c, BG, dark(fract(t / darkPeriod + phase * 0.7)));
    }

    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main() {
      vec2 p = gl_FragCoord.xy / uScale;            // CSS pixels
      vec2 res = uRes / uScale;
      vec2 uv = p / res;
      vec2 m = uMouse / uScale;

      // Cursor lens: strength falls off over 240px.
      float d = distance(p, m);
      float lens = uLens * (1.0 - smoothstep(0.0, 240.0, d));

      // Stripe coordinate along the 100deg gradient direction, with a gentle wobble.
      vec2 dir = vec2(0.9848, -0.1736);
      float t = dot(p, dir) / res.x;
      t += 0.018 * sin(p.y * 0.0035 + uTime * 0.05);
      // Bend away from the cursor, up to ~18px.
      t += lens * 18.0 / res.x * sign(dot(p - m, dir));

      vec3 a = layer(t, 0.48, 0.60, 0.0);
      vec3 b = layer(t, 0.32, 0.30, uTime / 60.0);
      // Lighten blend keeps every hue inside the palette (difference adds greens).
      vec3 col = max(a, b);

      // Mute: saturation 70%, brightness 85%.
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 0.7 + 0.3 * lens) * (0.85 + 0.6 * lens);

      // Fade in from the top-right corner.
      vec2 q = (uv - vec2(1.0, 1.0)) * vec2(1.0 / 0.8, 1.0 / 0.55);
      float mask = 1.0 - smoothstep(0.1, 0.7, length(q));
      mask = max(mask, lens * 0.7);

      vec3 outc = mix(BG, col, 0.42 * mask + 0.25 * lens);

      // 48px grid inside the lens.
      vec2 g = abs(fract(p / 48.0 + 0.5) - 0.5) * 48.0;
      float line = 1.0 - smoothstep(0.0, 1.0, min(g.x, g.y));
      outc = mix(outc, PINK, line * lens * 0.14);

      // Dither to avoid banding in the dark gradients.
      outc += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
      gl_FragColor = vec4(outc, 1.0);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('ambient shader:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, vert);
  const fs = compile(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  // One triangle covering the screen.
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = name => gl.getUniformLocation(prog, name);
  const uRes = u('uRes'), uScale = u('uScale'), uTime = u('uTime'), uMouse = u('uMouse'), uLens = u('uLens');

  // The aurora is soft, so render below device resolution: cheap on every GPU.
  let scale = 1;
  function resize() {
    scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;
    const w = Math.max(1, Math.round(innerWidth * scale));
    const h = Math.max(1, Math.round(innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  // Damped cursor (λ = 6) and lens strength.
  const target = { x: innerWidth * 0.7, y: innerHeight * 0.3, lens: 0 };
  const mouse = { x: target.x, y: target.y, lens: 0 };
  if (finePointer && !reduceMotion) {
    addEventListener('pointermove', e => { target.x = e.clientX; target.y = e.clientY; target.lens = 1; }, { passive: true });
    document.addEventListener('pointerleave', () => { target.lens = 0; });
    addEventListener('blur', () => { target.lens = 0; });
  }

  const start = performance.now();
  let last = start;
  let raf = 0;

  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const k = 1 - Math.exp(-6 * dt);
    mouse.x += (target.x - mouse.x) * k;
    mouse.y += (target.y - mouse.y) * k;
    mouse.lens += (target.lens - mouse.lens) * k;

    resize();
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uScale, scale);
    gl.uniform1f(uTime, (now - start) / 1000);
    gl.uniform2f(uMouse, mouse.x * scale, (innerHeight - mouse.y) * scale);
    gl.uniform1f(uLens, mouse.lens);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  function play() {
    if (reduceMotion || raf || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  addEventListener('resize', () => { if (!raf) draw(performance.now()); }, { passive: true });

  function mount() {
    document.body.prepend(canvas);
    draw(performance.now());
    requestAnimationFrame(() => canvas.classList.add('is-ready'));
    play();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
