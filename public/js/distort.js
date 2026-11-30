/*
 * Slide distortion for the project viewer, plain WebGL1 (no three.js).
 *
 * A displacement transition in the style of Robin Delaporte's hover-effect:
 * the outgoing image is pushed along a striped displacement map while the
 * incoming one is pulled in from the other side, then they cross-fade.
 * The stripes are computed in the shader, so there is no map to download.
 *
 * draw(pos) renders any position between slides, so the same glide that
 * drives the viewer (clicks, keys, drag, wheel) also drives the effect.
 * Returns null without WebGL; the viewer then shows its plain sliding track.
 */
window.createDistortion = (container, { intensity = .1 } = {}) => {
  const canvas = document.createElement("canvas");
  canvas.className = "viewer-gl";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false });
  if (!gl) return null;

  const vert = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;
  const frag = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uA;
    uniform sampler2D uB;
    uniform vec2 uFitA;       // image size within the frame (object-fit: contain)
    uniform vec2 uFitB;
    uniform float uProgress;  // 0 = A, 1 = B
    uniform float uIntensity;
    uniform float uShift;     // rubber-band overshoot past either end
    uniform vec3 uBg;

    // Sample an image fitted with object-fit: contain, displaced sideways by dx.
    // The displacement is clamped to the image, so its sides never tear; only
    // pixels that were already outside the image (letterbox, rubber band) show
    // the background.
    vec3 contain(sampler2D tex, vec2 fit, vec2 uv, float dx) {
      vec2 p = (uv - 0.5) / fit + 0.5;
      p.x = clamp(p.x + dx / fit.x, min(p.x, 0.0), max(p.x, 1.0));
      if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return uBg;
      return texture2D(tex, p).rgb;
    }

    // Striped displacement map, 0..1.
    float stripes(vec2 uv) {
      return fract(uv.y * 14.0 + 0.35 * sin(uv.x * 9.0));
    }

    void main() {
      vec2 uv = vec2(vUv.x + uShift, vUv.y);
      float d = stripes(vUv) * uIntensity;
      vec3 a = contain(uA, uFitA, uv, uProgress * d);
      vec3 b = contain(uB, uFitB, uv, -(1.0 - uProgress) * d);
      gl_FragColor = vec4(mix(a, b, uProgress), 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("distort shader:", gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  }
  const vs = compile(gl.VERTEX_SHADER, vert);
  const fs = compile(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // One triangle covering the canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name) => gl.getUniformLocation(program, name);
  const uFitA = u("uFitA"), uFitB = u("uFitB"), uProgress = u("uProgress"), uShift = u("uShift");
  gl.uniform1i(u("uA"), 0);
  gl.uniform1i(u("uB"), 1);
  gl.uniform1f(u("uIntensity"), intensity);
  gl.uniform3f(u("uBg"), 24 / 255, 22 / 255, 20 / 255); // --surface #181614
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  container.append(canvas);

  let slides = []; // { texture, aspect } once each image has loaded
  let onReady = () => {};

  function upload(img) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Photos are not powers of two: clamp and no mipmaps (WebGL1 rules).
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    return { texture, aspect: img.naturalWidth / img.naturalHeight };
  }

  function setImages(images) {
    slides.forEach((slide) => slide && gl.deleteTexture(slide.texture));
    slides = images.map(() => null);
    const current = slides;
    images.forEach((img, i) => {
      const ready = () => {
        if (slides !== current) return; // project changed while loading
        slides[i] = upload(img);
        onReady();
      };
      if (img.complete && img.naturalWidth) ready();
      else img.addEventListener("load", ready, { once: true });
    });
  }

  function fit(aspect, frameAspect) {
    return aspect > frameAspect ? [1, frameAspect / aspect] : [aspect / frameAspect, 1];
  }

  // Draw the viewer at a continuous position. Returns false if the needed
  // images are not ready yet (the caller then shows the plain track).
  function draw(pos) {
    const last = slides.length - 1;
    const shift = pos < 0 ? pos : pos > last ? pos - last : 0;
    const p = Math.min(Math.max(pos, 0), last);
    const i = Math.min(Math.floor(p), Math.max(0, last - 1));
    const progress = last > 0 ? p - i : 0;
    const a = slides[i];
    const b = slides[Math.min(last, i + 1)];
    if (!a || !b || !container.clientWidth) { // not loaded yet, or the dialog is still closed
      canvas.classList.remove("is-live");
      return false;
    }

    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(container.clientWidth * scale);
    const h = Math.round(container.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const frameAspect = w / h;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a.texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.texture);
    gl.uniform2fv(uFitA, fit(a.aspect, frameAspect));
    gl.uniform2fv(uFitB, fit(b.aspect, frameAspect));
    gl.uniform1f(uProgress, progress);
    gl.uniform1f(uShift, shift * .3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add("is-live");
    return true;
  }

  return {
    setImages,
    draw,
    set onReady(fn) { onReady = fn; },
  };
};
