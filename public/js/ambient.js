/*
 * Ambient aurora background (Neon dusk), plain WebGL1.
 *
 * Two layers of 100-degree stripes, as in a CSS "aurora" background: a dark
 * banding layer over a pink → amber → violet gradient, combined with a
 * lighten blend against a slowly drifting copy. The result is muted
 * (70% saturation, 85% brightness) and covers the whole page, a little
 * stronger at the top so text lower down stays calm.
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
    uniform float uTime;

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

      // Stripe coordinate along the 100deg gradient direction, with a gentle wobble.
      vec2 dir = vec2(0.9848, -0.1736);
      float t = dot(p, dir) / res.x;
      t += 0.018 * sin(p.y * 0.0035 + uTime * 0.05);

      vec3 a = layer(t, 0.48, 0.60, 0.0);
      vec3 b = layer(t, 0.32, 0.30, uTime / 60.0);
      // Lighten blend keeps every hue inside the palette (difference adds greens).
      vec3 col = max(a, b);

      // Mute: saturation 70%, brightness 85%.
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 0.7) * 0.85;

      // Whole page: 55% at the top easing to 40% at the bottom.
      vec3 outc = mix(BG, col, mix(0.40, 0.55, uv.y));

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
  const uRes = u('uRes'), uScale = u('uScale'), uTime = u('uTime');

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
    gl.uniform1f(uTime, (now - start) / 1000);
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
