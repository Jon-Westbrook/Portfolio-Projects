/*
 * Ambient aurora background (Neon dusk), plain WebGL1.
 *
 * A GPU port of the design boards' CSS aurora, so it matches the design:
 *   base:   repeating-linear-gradient(100deg) dark bands (300% wide) over a
 *           pink → amber → violet gradient (200% wide);
 *   ::after the same bands (200%) over the gradient (100%), difference-blended,
 *           the bands drifting by 5% of the page width per second (300% / 60s);
 *   then saturate(.7) brightness(.85) at 32% opacity, full width, fading out
 *   from 40% to 85% down the page (the Horizon + Ask Jon board's mask).
 *
 * Animates on every device. Pauses while the tab is hidden. Reduced motion
 * renders one still frame. Without WebGL the page keeps its plain background.
 */
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    uniform float uDrift;   // drifting band phase, 0..1 of one band period

    const vec3 BG = vec3(0.059, 0.055, 0.051);      // #0F0E0D
    const vec3 PINK = vec3(1.0, 0.239, 0.431);      // #FF3D6E
    const vec3 AMBER = vec3(1.0, 0.624, 0.263);     // #FF9F43
    const vec3 VIOLET = vec3(0.545, 0.361, 1.0);    // #8B5CFF
    const vec2 DIR = vec2(0.9848, -0.1736);         // 100deg, y up

    // Gradient-line length for a W x H tile at 100deg, as CSS computes it.
    float lineLen(float w, float h) { return w * 0.9848 + h * 0.1736; }

    // Stops: BG 0, BG 7%, clear 10%, clear 12%, BG 16% (period 16%). Returns BG alpha.
    float bands(float t) {
      float f = mod(t, 0.16);
      if (f < 0.07) return 1.0;
      if (f < 0.10) return 1.0 - (f - 0.07) / 0.03;
      if (f < 0.12) return 0.0;
      return (f - 0.12) / 0.04;
    }

    // Stops: pink 10%, amber 15%, violet 20%, amber 25%, pink 30% (period 20%).
    vec3 colours(float t) {
      float f = mod(t - 0.10, 0.20);
      if (f < 0.05) return mix(PINK, AMBER, f / 0.05);
      if (f < 0.10) return mix(AMBER, VIOLET, (f - 0.05) / 0.05);
      if (f < 0.15) return mix(VIOLET, AMBER, (f - 0.10) / 0.05);
      return mix(AMBER, PINK, (f - 0.15) / 0.05);
    }

    void main() {
      vec2 res = uRes / uScale;
      vec2 p = gl_FragCoord.xy / uScale - res * 0.5;   // CSS px from the centre
      float d = dot(p, DIR);
      float w = res.x, h = res.y;

      vec3 base = mix(colours(d / lineLen(2.0 * w, h) + 0.5), BG, bands(d / lineLen(3.0 * w, h) + 0.5));
      vec3 drift = mix(colours(d / lineLen(w, h) + 0.5), BG, bands(d / lineLen(2.0 * w, h) + 0.5 + uDrift * 0.16));
      vec3 col = abs(base - drift);                     // mix-blend-mode: difference

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 0.7) * 0.85;            // saturate(.7) brightness(.85)
      // Horizon board mask: full to 40% down the page, gone by 85%.
      float down = 1.0 - gl_FragCoord.y / uRes.y;
      float mask = 1.0 - clamp((down - 0.40) / 0.45, 0.0, 1.0);
      gl_FragColor = vec4(mix(BG, col, 0.32 * mask), 1.0); // opacity .32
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
  const uRes = u('uRes'), uScale = u('uScale'), uDrift = u('uDrift');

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

  const start = performance.now();
  let raf = 0;

  function draw(now) {
    resize();
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uScale, scale);
    // Bands move 5% of the page width per second along the 100deg line
    // (CSS: 300% over 60s); express that as a phase of one band period.
    const w = innerWidth, h = innerHeight;
    const period = 0.16 * (2 * w * 0.9848 + h * 0.1736);
    const travel = (w / 20) * 0.9848 * ((now - start) / 1000);
    gl.uniform1f(uDrift, (travel / period) % 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  function play() {
    if (reduceMotion || raf || document.hidden) return;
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
