// The octopus on the home page: turn it, take its supports away, run through its layers. Loaded by site.js when it
// comes near the screen. Without WebGL 2 the picture that is already there stays.
(() => {
  const box = document.querySelector("[data-demo]");
  if (!box || box.dataset.on) return;
  box.dataset.on = "1";
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, stencil: true });
  if (!gl) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (name) => box.querySelector(`[data-demo-${name}]`);
  const [stage, slider, said, supportsBtn, playBtn] = ["stage", "layer", "said", "supports", "play"].map($);
  const LAYERS = Number(slider.max);

  const VS = `#version 300 es
    in vec3 pos; in vec3 nor; uniform mat4 cam; uniform vec3 low, size; out vec3 at, n;
    void main() { at = low + pos * size; n = nor; gl_Position = cam * vec4(at, 1.0); }`;
  const FS = `#version 300 es
    precision highp float; in vec3 at, n; out vec4 col;
    uniform vec3 paint, eye, sun, sky; uniform float top, flat_, plate, cutting;
    void main() {
      if (plate > 1.5) { col = vec4(paint, 1.0); return; }
      if (plate > 0.5) {
        vec2 g = abs(fract(at.xy / 10.0 - 0.5) - 0.5) / fwidth(at.xy / 10.0);
        float line = 1.0 - min(min(g.x, g.y), 1.0), fade = 1.0 - smoothstep(26.0, 52.0, length(at.xy));
        float a = (0.32 + line * 0.35) * fade; col = vec4(mix(vec3(0.09, 0.13, 0.22), vec3(0.24, 0.33, 0.46), line) * a, a); return;
      }
      if (at.z > top || (!gl_FrontFacing && at.z < 1.2 && top > 1.4)) discard; // the second: hairlines in the feet of the supports
      vec3 N = flat_ > 0.5 ? normalize(cross(dFdx(at), dFdy(at))) : normalize(n), V = normalize(eye - at);
      if (dot(N, V) < 0.0) N = -N;
      if (flat_ > 0.5 && abs(at.z - 0.9) < 0.15) N = vec3(0.0, 0.0, 1.0);
      float key = max(dot(N, sun), 0.0), fill = max(dot(N, sky), 0.0);
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 c = paint * (0.30 + 0.16 * N.z + 0.62 * key + 0.16 * fill) + rim * vec3(0.18, 0.26, 0.34);
      float glow = cutting * smoothstep(0.9, 0.0, top - at.z);
      col = vec4(mix(c, vec3(0.65, 0.55, 0.98), glow * 0.75), 1.0);
    }`;
  const shader = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(prog, 0, "pos");
  gl.bindAttribLocation(prog, 1, "nor");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  const u = Object.fromEntries(["cam", "low", "size", "paint", "eye", "sun", "sky", "top", "flat_", "plate", "cutting"].map((n) => [n, gl.getUniformLocation(prog, n)]));

  /** Smooth directions for the model: each corner takes the mean of its triangles, large ones counting more. */
  const directions = (p, tri, size) => {
    const sum = new Float32Array(p.length);
    for (let i = 0; i < tri.length; i += 3) {
      const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3];
      const e = [0, 1, 2].map((k) => (p[b + k] - p[a + k]) * size[k]);
      const f = [0, 1, 2].map((k) => (p[c + k] - p[a + k]) * size[k]);
      const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const v of [a, b, c]) for (let k = 0; k < 3; k += 1) sum[v + k] += x[k];
    }
    return sum;
  };
  const shape = (p, tri, nor) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const put = (slot, data, type, norm) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 3, type, norm, 0, 0);
    };
    put(0, p, p instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.FLOAT, p instanceof Uint16Array);
    if (nor) put(1, nor, gl.FLOAT, false);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
    return { vao, n: tri.length };
  };

  let model, sup, low, size, mid;
  const plate = shape(new Float32Array([-60, -60, 0, 60, -60, 0, 60, 60, 0, -60, 60, 0]), new Uint16Array([0, 1, 2, 0, 2, 3]));
  const read = (buf) => {
    const d = new DataView(buf);
    if (d.getUint32(0, false) !== 0x55564431) throw new Error("not the demo file");
    const counts = [4, 8, 12, 16].map((at) => d.getUint32(at, true));
    const ends = [0, 1, 2, 3, 4, 5].map((i) => d.getFloat32(20 + i * 4, true));
    low = ends.slice(0, 3);
    size = [0, 1, 2].map((i) => ends[i + 3] - low[i]);
    mid = [low[0] + size[0] / 2, low[1] + size[1] / 2, low[2] + size[2] * 0.40];
    let at = 44;
    const take = (n) => { const a = new Uint16Array(buf, at, n); at += n * 2; return a; };
    const [mp, mt, sp, st] = [take(counts[0] * 3), take(counts[1] * 3), take(counts[2] * 3), take(counts[3] * 3)];
    model = shape(mp, mt, directions(mp, mt, size));
    sup = shape(sp, st);
  };

  // ------------------------------------------------------------------ the view
  let yaw = 2.3, pitch = 0.36, layer = LAYERS, supports = true, turning = !calm.matches, growing = 0, near = false, asked = 0, last = 0;
  const camera = () => {
    const wide = canvas.width / canvas.height, half = Math.tan(0.31), far = Math.max(34 / half, 40 / (half * wide));
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const back = [sy * cp, -cy * cp, sp], right = [cy, sy, 0], up = [-sy * sp, cy * sp, cp];
    const eye = back.map((v, i) => mid[i] + v * far), dot = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const [n, f] = [far - 70, far + 90], [a, b, c, d] = [1 / (half * wide), 1 / half, -(f + n) / (f - n), (-2 * f * n) / (f - n)];
    const light = (r, t, b2) => { const v = right.map((x, i) => x * r + up[i] * t + back[i] * b2), l = Math.hypot(...v); return v.map((x) => x / l); };
    return { eye, sun: light(-0.55, 0.75, 0.55), sky: light(0.9, 0.1, 0.35), m: [right[0] * a, up[0] * b, back[0] * c, -back[0], right[1] * a, up[1] * b, back[1] * c, -back[1],
      right[2] * a, up[2] * b, back[2] * c, -back[2], dot(right) * a, dot(up) * b, dot(back) * c + d, -dot(back)] };
  };
  const draw = (now) => {
    asked = 0;
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (growing) {
      growing = Math.min(growing + step / 6, 1);
      setLayer(Math.max(1, Math.round(LAYERS * growing)));
      if (growing === 1) { growing = 0; label(); }
    }
    if (turning) yaw += step * 0.28;
    const px = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(stage.clientWidth * px), h = Math.round(stage.clientHeight * px);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog);
    const { eye, sun, sky, m } = camera();
    gl.uniformMatrix4fv(u.cam, false, m);
    gl.uniform3fv(u.eye, eye);
    gl.uniform3fv(u.sun, sun);
    gl.uniform3fv(u.sky, sky);
    const one = (s, at, by, paint, flat, isPlate) => {
      gl.uniform3fv(u.low, at);
      gl.uniform3fv(u.size, by);
      gl.uniform3fv(u.paint, paint);
      gl.uniform1f(u.flat_, flat);
      gl.uniform1f(u.plate, isPlate);
      gl.bindVertexArray(s.vao);
      gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0);
    };
    one(plate, [0, 0, -0.05], [1, 1, 1], [0, 0, 0], 0, 1);
    const cut = layer < LAYERS, top = low[2] + (size[2] * layer) / LAYERS;
    gl.uniform1f(u.top, cut ? top : 1e6);
    gl.uniform1f(u.cutting, cut ? 1 : 0);
    // Where the nearest wall is seen from its inside, you look into the cut shape: only there it gets a flat face.
    const whole = (s, paint, flat, face) => {
      if (!cut) { one(s, low, size, paint, flat, 0); return; }
      gl.enable(gl.STENCIL_TEST);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      gl.stencilFunc(gl.ALWAYS, 1, 1);
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.ZERO);
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.REPLACE);
      one(s, low, size, paint, flat, 0);
      gl.stencilFunc(gl.EQUAL, 1, 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      one(plate, [0, 0, top], [1, 1, 1], face, 0, 2);
      gl.disable(gl.STENCIL_TEST);
    };
    whole(model, [0.80, 0.83, 0.88], 0, [0.65, 0.55, 0.98]);
    if (supports) whole(sup, [0.10, 0.74, 0.53], 1, [0.80, 0.74, 1.0]);
    if (near && (turning || growing)) again();
  };
  const again = () => {
    if (asked || !model) return;
    asked = requestAnimationFrame((now) => { if (now - last > 200) last = now; draw(now); });
  };

  // ------------------------------------------------------------------ what people do with it
  const label = () => { playBtn.textContent = growing ? "Stop" : "Print it"; };
  const setLayer = (n) => {
    layer = n;
    slider.value = n;
    slider.style.setProperty("--done", `${(n / LAYERS) * 100}%`);
    said.textContent = `Layer ${n} of ${LAYERS}`;
  };
  slider.addEventListener("input", () => { growing = 0; turning = false; label(); setLayer(Number(slider.value)); again(); });
  supportsBtn.addEventListener("click", () => {
    supports = !supports;
    supportsBtn.setAttribute("aria-pressed", String(supports));
    again();
  });
  playBtn.addEventListener("click", () => {
    growing = growing ? 0 : 0.001;
    if (!growing) setLayer(LAYERS);
    label();
    again();
  });
  const turn = (dx, dy) => {
    turning = false;
    yaw -= dx;
    pitch = Math.max(-0.12, Math.min(1.35, pitch + dy));
    again();
  };
  let held = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    held = [e.clientX, e.clientY];
    turning = false;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!held) return;
    turn((e.clientX - held[0]) * 0.009, (e.clientY - held[1]) * 0.007);
    held = [e.clientX, e.clientY];
  });
  for (const end of ["pointerup", "pointercancel"]) stage.addEventListener(end, () => { held = null; });
  stage.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
    if (!by) return;
    e.preventDefault();
    turn(...by);
  });
  canvas.addEventListener("webglcontextlost", () => { model = null; box.classList.remove("live"); });
  new ResizeObserver(again).observe(stage);

  fetch(box.dataset.demo).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((buf) => {
    read(buf);
    stage.append(canvas);
    stage.tabIndex = 0;
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "The octopus in 3D. Use the arrow keys to turn it.");
    box.classList.add("live");
    setLayer(LAYERS);
    let first = !calm.matches;
    new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      if (near && first && e.intersectionRatio > 0.45) { first = false; growing = 0.001; label(); }
      again();
    }, { threshold: [0, 0.5] }).observe(stage);
    label();
    again();
  }).catch(() => {});
})();
