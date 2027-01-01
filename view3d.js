/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the picture and the controls of the 3D tab.
   Physics and shapes: sim3d.js. Dangling parts: loose3d.js.
   Clay: clay3d.js and build3d.js. Texts: i18n.js.

   Everything happens on the graphics card (WebGPU): each frame
   moves the air by a few steps, turns the result into a small 3D
   picture of speed and pressure, carries the smoke along with it
   and draws the scene. Only the force comes back to this file.

   Loaded by app.js when the tab is opened for the first time.
   `host` is what app.js lends to this file (texts, theme, state).
   ============================================================ */
"use strict";

(function (root) {
  const T = root.WindTunnel3D, Move = root.WindTunnelMove, Loose = root.WindTunnelLoose, K = root.WindTunnelClay;
  const LEVELS = [48, 64, 96, 128];             // cells per height of the tunnel
  const QKEY = "gt.tunnel.3d";                  // the chosen accuracy and the measured speed of the card
  const SMOKING = { points: 300, life: 3, usual: 72, most: 3000 };   // puffs in a line and the heights of the tunnel one travels; lines at first and at most
  // The slider of the lines: every 20 steps twice as many. Expert mode goes further both ways.
  const LINES = { unit: "", digits: 0, wide: [12, SMOKING.most], get: (v) => 36 * Math.pow(2, v / 20), set: (r) => 20 * Math.log2(r / 36) };
  const WARM = 2;                               // heights of wind before the forces are shown
  const RAD = Math.PI / 180;

  /* ---------------- small matrix kit (columns first, depth 0..1) ---------------- */
  function perspective(fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far / (near - far), -1, 0, 0, near * far / (near - far), 0];
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  function lookAt(eye, to) {
    const z = unit(sub(eye, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
    return { m: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1], x, y };
  }
  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3];
    return o;
  }
  const hexRgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };

  /* ---------------- shaders of the picture ---------------- */
  const SCENE = `
struct View { vp: mat4x4f, model: mat4x4f, eye: vec4f, px: vec4f, opt: vec4f, puff: vec4f, smoke: vec4f, line: vec4f, calm: vec4f, spins: array<vec4f, 32> };
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var airT: texture_3d<f32>;
@group(0) @binding(2) var smooth_: sampler;
@group(0) @binding(3) var lutT: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> parts: array<vec4f>;
const LIGHT = vec3f(-0.40, 0.80, 0.45);
fn air(p: vec3f) -> vec4f { return textureSampleLevel(airT, smooth_, p / vec3f(2.0, 1.0, 1.0), 0.0); }
fn ramp(v: f32) -> vec3f { return textureSampleLevel(lutT, smooth_, vec2f(clamp(v * 0.5 + 0.5, 0.001, 0.999), 0.5), 0.0).rgb; }
fn ground() -> f32 { return V.puff.w / V.px.z; }              // the road is one cell thick
fn soft(v: f32) -> f32 { return v / (1.0 + abs(v)); }

// ---- the shape. A part picked in the clay workshop has normals twice as long (see clay3d.js) and glows.
struct Body { @builtin(position) at: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec3f };
// What turns is drawn as an instance of its own: its hub and angle, its axis and radius are in V.spins. Number 0 is what stands still.
fn spun(v: vec3f, k: u32) -> vec3f { let a = V.spins[2u * k + 1u].xyz; let c = cos(V.spins[2u * k].w); return v * c + cross(a, v) * sin(V.spins[2u * k].w) + a * dot(a, v) * (1.0 - c); }
fn turned(p: vec3f, k: u32) -> vec4f { let h = V.spins[2u * k].xyz; return V.model * vec4f(h + spun(p - h, k), 1.0); }
@vertex fn bodyV(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec3f, @builtin(instance_index) k: u32) -> Body {
  var o: Body; let w = turned(p, k);
  o.at = V.vp * w; o.p = w.xyz; o.n = (V.model * vec4f(spun(n, k), 0.0)).xyz; o.c = c; return o;
}
@fragment fn bodyF(i: Body) -> @location(0) vec4f {
  var N = normalize(i.n); let E = normalize(V.eye.xyz - i.p); let L = normalize(LIGHT); let picked = smoothstep(1.3, 1.6, length(i.n));
  var base = i.c; var gloss = 1.0;
  if (V.opt.x == 2.0) {                                      // pressure on the skin, read a little off the wall
    let h = 1.0 / V.px.z;
    let cp = 0.5 * (air(i.p + N * 1.3 * h).w + air(i.p + N * 2.2 * h).w);
    let v = soft(1.2 * cp);
    base = mix(mix(vec3f(dot(base, vec3f(0.3, 0.6, 0.1))), vec3f(0.82), 0.6), ramp(v), smoothstep(0.03, 0.22, abs(v)));
    gloss = 0.5;
  }
  // a sheet out of a file is seen from both sides; its normals are half as long as others (model3d.js)
  if (length(i.n) < 0.75 && dot(N, E) < 0.0) { N = -N; }
  let key = max(dot(N, L), 0.0); let sky = 0.5 + 0.5 * N.y;
  var c = base * (0.30 + 0.30 * sky + 0.56 * key);
  c += gloss * 0.22 * pow(max(dot(N, normalize(L + E)), 0.0), 36.0);
  c += gloss * 0.14 * pow(1.0 - max(dot(N, E), 0.0), 3.0) * sky;
  c = mix(c, vec3f(0.16, 0.80, 1.0), picked * (select(0.20, 0.0, V.opt.x == 2.0) + 0.70 * pow(1.0 - max(dot(N, E), 0.0), 2.0)));
  if (V.puff.w > 0.5) { c *= mix(0.62, 1.0, smoothstep(0.0, 0.10, i.p.y - ground())); }
  return vec4f(c, 1.0);
}
@vertex fn shadeV(@location(0) p: vec3f, @builtin(instance_index) k: u32) -> @builtin(position) vec4f {
  var w = turned(p, k).xyz;
  let q = max(w.y - ground(), 0.0);
  w = vec3f(w.x - 0.55 * q * LIGHT.x / LIGHT.y, ground() + 0.002, w.z - 0.55 * q * LIGHT.z / LIGHT.y);
  return V.vp * vec4f(w, 1.0);
}
@fragment fn shadeF() -> @location(0) vec4f { return vec4f(0.0, 0.0, 0.0, V.calm.w); }

// ---- a propeller at work: too quick for the eye, so its blades are a smear on a clear disc
struct Vane { @builtin(position) at: vec4f, @location(0) q: vec2f, @location(1) turn: f32 };
@vertex fn vaneV(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> Vane {
  let q = 1.03 * (vec2f(f32(i & 1u), f32((i >> 1u) & 1u)) * 2.0 - 1.0); var o: Vane;
  o.at = V.vp * V.model * vec4f(V.spins[2u * k].xyz + V.spins[2u * k + 1u].w * vec3f(0.0, q), 1.0); o.q = q; o.turn = V.spins[2u * k].w; return o;
}
@fragment fn vaneF(i: Vane) -> @location(0) vec4f {
  let r = length(i.q); let w = fwidth(r) + 0.004; let s = abs(dot(i.q / max(r, 0.01), vec2f(cos(i.turn), sin(i.turn))));
  let blade = pow(s, 14.0); let tip = smoothstep(0.88, 0.89 + w, r);
  let c = mix(vec3f(0.30, 0.34, 0.40), vec3f(0.96, 0.77, 0.19), 0.85 * tip);
  return vec4f(c, (0.13 + 0.10 * tip + 0.50 * blade) * smoothstep(0.10, 0.18, r) * (1.0 - smoothstep(1.0 - w, 1.0, r)));
}

// ---- the frame of the tunnel and the road (its lines run with the wind)
struct Line { @builtin(position) at: vec4f, @location(0) a: f32 };
@vertex fn lineV(@location(0) p: vec3f, @location(1) k: vec2f) -> Line {
  var o: Line; var w = p;
  if (k.y == 1.0) { w.x += V.px.w; }
  w.y = max(w.y, ground() + 0.0008);
  o.at = V.vp * vec4f(w, 1.0); o.a = k.x;
  if (k.y > 0.0 && V.puff.w < 0.5) { o.a = 0.0; }
  return o;
}
@fragment fn lineF(i: Line) -> @location(0) vec4f { return vec4f(V.line.rgb, V.line.a * i.a); }

// ---- the slice
struct Cut { @builtin(position) at: vec4f, @location(0) p: vec3f, @location(1) q: vec2f };
@vertex fn cutV(@builtin(vertex_index) k: u32) -> Cut {
  let q = vec2f(f32(k & 1u), f32((k >> 1u) & 1u)); let s = V.opt.z; var p: vec3f;
  if (V.opt.y == 1.0) { p = vec3f(2.0 * q.x, q.y, s); } else if (V.opt.y == 2.0) { p = vec3f(2.0 * q.x, s, q.y); } else { p = vec3f(2.0 * s, q.y, q.x); }
  var o: Cut; o.at = V.vp * vec4f(p, 1.0); o.p = p; o.q = q; return o;
}
@fragment fn cutF(i: Cut) -> @location(0) vec4f {
  let h = 1.0 / V.px.z; let X = vec3f(h, 0.0, 0.0); let Y = vec3f(0.0, h, 0.0); let Z = vec3f(0.0, 0.0, h);
  let edge = min(min(i.q.x, 1.0 - i.q.x) / fwidth(i.q.x), min(i.q.y, 1.0 - i.q.y) / fwidth(i.q.y));
  var v = 0.0;
  if (V.opt.x == 0.0) {
    let q = length(air(i.p).xyz); v = select(1.6 * (q - 1.0) / (q - 0.4), q - 1.0, q < 1.0);
  } else if (V.opt.x == 1.0) {                               // rotation as seen by the viewer
    var w = 0.0; var side = 0.0;
    if (V.opt.y == 1.0) { w = air(i.p + X).y - air(i.p - X).y - air(i.p + Y).x + air(i.p - Y).x; side = V.eye.z - i.p.z; }
    else if (V.opt.y == 2.0) { w = air(i.p + Z).x - air(i.p - Z).x - air(i.p + X).z + air(i.p - X).z; side = V.eye.y - i.p.y; }
    else { w = air(i.p + Y).z - air(i.p - Y).z - air(i.p + Z).y + air(i.p - Z).y; side = V.eye.x - i.p.x; }
    v = soft(0.045 * w / h) * sign(side);
  } else if (V.opt.x == 2.0) { v = soft(1.2 * air(i.p).w); }
  let a = max(0.94 * smoothstep(0.02, 0.24, abs(v)), 0.05);
  let c = mix(V.line.rgb, ramp(v), smoothstep(0.0, 0.05, abs(v)));
  let rim = 1.0 - smoothstep(0.6, 1.8, edge);
  return vec4f(mix(c, V.line.rgb, rim), max(a, rim * 0.75));
}

// ---- smoke: short strokes along the wind that join into threads
struct Puff { @builtin(position) at: vec4f, @location(0) q: f32, @location(1) a: f32 };
@vertex fn puffV(@builtin(vertex_index) k: u32, @builtin(instance_index) i: u32) -> Puff {
  var o: Puff; let s = parts[i];
  o.at = vec4f(2.0, 2.0, 2.0, 1.0); o.q = 0.0; o.a = 0.0;
  if (s.w < 0.0 || s.x < 0.0) { return o; }
  let v = air(s.xyz).xyz; let l = max(length(v), 0.02);
  let half_ = v / l * clamp(l, 0.35, 1.6) * V.puff.y;
  let A = V.vp * vec4f(s.xyz - half_, 1.0); let B = V.vp * vec4f(s.xyz + half_, 1.0);
  let a = A.xy / A.w * V.px.xy; let b = B.xy / B.w * V.px.xy;
  var d = b - a; let n = length(d); d = select(vec2f(1.0, 0.0), d / n, n > 0.001);
  let side = f32(k & 1u) * 2.0 - 1.0; let end = f32((k >> 1u) & 1u);
  let P = mix(A, B, end); let wide = max(V.puff.x * V.px.y / P.w, 1.3);
  o.at = P + vec4f(vec2f(-d.y, d.x) * side * wide / V.px.xy * P.w, 0.0, 0.0);
  o.q = side;
  o.a = smoothstep(0.0, 0.10, s.x) * (1.0 - smoothstep(1.80, 2.0, s.x)) * (1.0 - smoothstep(0.85, 1.0, s.w));
  return o;
}
@fragment fn puffF(i: Puff) -> @location(0) vec4f { let e = 1.0 - i.q * i.q; return vec4f(V.smoke.rgb, V.smoke.a * i.a * e); }

// ---- flat arrows on top
struct Flat { @builtin(position) at: vec4f, @location(0) c: vec4f };
@vertex fn flatV(@location(0) p: vec2f, @location(1) c: vec4f) -> Flat { var o: Flat; o.at = vec4f(p, 0.0, 1.0); o.c = c; return o; }
@fragment fn flatF(i: Flat) -> @location(0) vec4f { return i.c; }
`;

  // Smoke comes out of a grid of nozzles at a steady rate, so every thread is what a real smoke wand would draw.
  const SMOKE = `
struct S { nozzle: vec4f, area: vec4f, t: vec4f, gates: array<vec4f, 6> };         // the lowest nozzle and the puffs in a line; height, width, lines, rows; phase, life, way, all anew; two engines
@group(0) @binding(0) var<storage, read_write> parts: array<vec4f>;
@group(0) @binding(1) var airT: texture_3d<f32>;
@group(0) @binding(2) var smooth_: sampler;
@group(0) @binding(3) var<uniform> s: S;
@group(0) @binding(4) var<storage, read> m: array<u32>;
fn air(p: vec3f) -> vec3f { return textureSampleLevel(airT, smooth_, p / vec3f(2.0, 1.0, 1.0), 0.0).xyz; }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; let points = u32(s.nozzle.w); let lines = u32(s.area.z); let rows = u32(s.area.w); let line = i / points;
  if (i >= arrayLength(&parts)) { return; }
  if (line >= lines) { parts[i] = vec4f(-1.0); return; }         // fewer lines than a moment ago
  let age = fract(s.t.x + f32(i % points) / f32(points)); let gone = age * s.t.y;
  let row = line * rows / lines; let first = (row * lines + rows - 1u) / rows; let cols = ((row + 1u) * lines + rows - 1u) / rows - first;
  // every row stands a little aside of the one below, so from above the lines do not hide behind each other
  let way = vec2f(f32(row) / f32(rows - 1u), (f32(line - first) + fract(0.5 + f32(row) * 0.618034)) / f32(cols));
  let home = s.nozzle.xyz + vec3f(0.0, s.area.xy * way);
  var p = parts[i];
  if (s.t.w > 0.5 || gone < s.t.z) { p = vec4f(home + vec3f(gone, 0.0, 0.0), age); }
  else if (p.w >= 0.0) {
    let v = air(p.xyz); let half_ = air(p.xyz + v * 0.5 * s.t.z);
    p = vec4f(p.xyz + half_ * s.t.z, age);
  }
  let n = textureDimensions(airT).y;
  if (p.x > 2.0 || p.x < 0.0 || p.y < 0.0 || p.y > 1.0 || p.z < 0.0 || p.z > 1.0) { p.w = -1.0; }
  else {
    let c = min(vec3u(p.xyz * f32(n)), vec3u(2u * n - 1u, n - 1u, n - 1u));
    if ((m[c.x + 2u * n * (c.y + n * c.z)] & ${T.SOLID}u) != 0u) {
      // What a jet engine swallows comes out behind, at the same place of its narrower end. A gate: the mouth and its radius, the way through, the way out's radius.
      var gone_ = true;
      for (var k = 0u; k < 6u; k += 3u) {
        let mouth = s.gates[k]; if (mouth.w <= 0.0) { continue; }
        let way = s.gates[k + 1u].xyz; let long = s.gates[k + 1u].w; let q = p.xyz - mouth.xyz; let on_ = dot(q, way); let off_ = q - on_ * way;
        if (on_ > -0.04 && on_ < 0.4 * long && length(off_) < mouth.w) { p = vec4f(mouth.xyz + way * (long + 1.6 / f32(n)) + off_ * s.gates[k + 2u].x / mouth.w, p.w); gone_ = false; }
      }
      if (gone_) { p.w = -1.0; }
    }
  }
  parts[i] = p;
}`;

  /* ============================================================ */
  async function create(host) {
    const { el, all, t, clamp } = host, canvas = el("view3d");
    const saved = (() => { try { return JSON.parse(host.store.get(QKEY)) || {}; } catch { return {}; } })();
    const save = () => host.store.set(QKEY, JSON.stringify(saved));

    /* ---------------- the card ---------------- */
    if (!navigator.gpu) throw Object.assign(new Error("no WebGPU"), { why: "none" });
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) throw Object.assign(new Error("no adapter"), { why: "none" });
    const half = adapter.features.has("shader-f16"), lim = adapter.limits;
    const dev = await adapter.requestDevice({
      requiredFeatures: half ? ["shader-f16"] : [],
      requiredLimits: { maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize },
    });
    const info = adapter.info || {}, card = [info.vendor, info.architecture].filter(Boolean).join(" ") || "WebGPU";
    const room = Math.min(lim.maxStorageBufferBindingSize, lim.maxBufferSize);
    const fits = (n) => T.Q * 2 * n * n * n * (half ? 2 : 4) <= room && lim.maxTextureDimension3D >= 2 * n;
    let lost = false, complaint = "";
    // The end of this view: it stops listening to the page, so a new one can take over the same buttons.
    const life = new AbortController(), alive = { signal: life.signal };
    function die(why) { if (lost) return; if (shop) shop.stop(true); lost = true; life.abort(); dev.destroy(); host.fail(why); }
    dev.lost.then(() => die("lost"));
    dev.addEventListener("uncapturederror", (e) => { if (!complaint) { complaint = e.error.message; console.error(complaint); } });

    /* ---------------- things to draw with ---------------- */
    const B = GPUBufferUsage, X = GPUTextureUsage, format = navigator.gpu.getPreferredCanvasFormat(), gl = canvas.getContext("webgpu");
    gl.configure({ device: dev, format, alphaMode: "opaque" });
    const buffer = (data, usage) => { const b = dev.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | B.COPY_DST }); dev.queue.writeBuffer(b, 0, data); return b; };
    const viewU = dev.createBuffer({ size: 752, usage: B.UNIFORM | B.COPY_DST }), smokeU = dev.createBuffer({ size: 144, usage: B.UNIFORM | B.COPY_DST });
    const sampler = dev.createSampler({ magFilter: "linear", minFilter: "linear" });
    const lut = dev.createTexture({ size: [1024, 1], format: "rgba8unorm", usage: X.TEXTURE_BINDING | X.COPY_DST });
    const puffs = dev.createBuffer({ size: 16 * SMOKING.most * SMOKING.points, usage: B.STORAGE });
    const arrows = dev.createBuffer({ size: 24 * 18 * 8, usage: B.VERTEX | B.COPY_DST });      // up to eight arrows

    const VS = GPUShaderStage.VERTEX, FS = GPUShaderStage.FRAGMENT, both = VS | FS;
    const layout = dev.createBindGroupLayout({ entries: [
      { binding: 0, visibility: both, buffer: { type: "uniform" } },
      { binding: 1, visibility: both, texture: { sampleType: "float", viewDimension: "3d" } },
      { binding: 2, visibility: both, sampler: { type: "filtering" } },
      { binding: 3, visibility: FS, texture: { sampleType: "float" } },
      { binding: 4, visibility: VS, buffer: { type: "read-only-storage" } },
    ] });
    const module = dev.createShaderModule({ code: SCENE }), pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] });
    const DEPTH = "depth24plus-stencil8", SAMPLES = 4;
    const alpha = { color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } };
    const attrs = (stride, ...list) => { let o = 0; return [{ arrayStride: stride, attributes: list.map((k, i) => { const a = { shaderLocation: i, offset: o, format: "float32x" + k }; o += 4 * k; return a; }) }]; };
    const once = { compare: "equal", passOp: "increment-clamp" };
    const pipe = (name, buffers, topology, o = {}) => dev.createRenderPipelineAsync({
      layout: pl, multisample: { count: SAMPLES },
      vertex: { module, entryPoint: name + "V", buffers },
      fragment: { module, entryPoint: name + "F", targets: [{ format, blend: o.opaque ? undefined : alpha }] },
      primitive: { topology, cullMode: o.cull || "none" },
      depthStencil: { format: DEPTH, depthWriteEnabled: !!o.opaque, depthCompare: o.top ? "always" : "less-equal", ...(o.stencil ? { stencilFront: once, stencilBack: once } : {}) },
    });
    const smokeModule = dev.createShaderModule({ code: SMOKE });
    const [pBody, pShade, pVane, pLine, pCut, pPuff, pFlat, pSmoke] = await Promise.all([
      pipe("body", attrs(36, 3, 3, 3), "triangle-list", { opaque: true, cull: "back" }),
      pipe("shade", attrs(36, 3), "triangle-list", { stencil: true }),
      pipe("vane", [], "triangle-strip"),
      pipe("line", attrs(20, 3, 2), "line-list"),
      pipe("cut", [], "triangle-strip"),
      pipe("puff", [], "triangle-strip"),
      pipe("flat", attrs(24, 2, 4), "triangle-list", { top: true }),
      dev.createComputePipelineAsync({ layout: "auto", compute: { module: smokeModule, entryPoint: "main" } }),
    ]);

    // the frame of the tunnel; kind 0: always, 1: runs with the road, 2: only with the road
    const lines = [], seg = (a, b, s, kind) => lines.push(...a, s, kind, ...b, s, kind);
    for (const y of [0, 1]) for (const z of [0, 1]) seg([0, y, z], [2, y, z], 0.55, 0);
    for (const x of [0, 2]) { for (const y of [0, 1]) seg([x, y, 0], [x, y, 1], 0.55, 0); for (const z of [0, 1]) seg([x, 0, z], [x, 1, z], 0.55, 0); }
    for (let k = 0; k < 20; k++) seg([k * 0.1, 0.0008, 0], [k * 0.1, 0.0008, 1], 0.34, 1);
    for (let k = 1; k < 10; k++) seg([0, 0.0008, k * 0.1], [2, 0.0008, k * 0.1], 0.34, 2);
    const lineB = buffer(new Float32Array(lines), B.VERTEX), lineN = lines.length / 5;

    /* ---------------- state ---------------- */
    const ctl = { works: saved.works !== false, lock: [], push: false, shape: "car", pitch: 0, yaw: 0, speed: 88, visc: 22, cut: "side", at: 50, level: LEVELS.includes(saved.level) ? saved.level : 0, lines: LINES.set(clamp(+saved.lines || SMOKING.usual, ...LINES.wide)) };
    const HOME = { yaw: -24, pitch: 12, zoom: 1 };
    const cam = { ...HOME, to: null };
    let g = null, sim = null, body = null, clay = null, pose = null, mesh = null, scene = null, smokeGroup = null, targets = null;
    let dirtyShape = true, freshAir = true, dirtyView = true, busy = false, active = false;
    let perFrame = 4, inflight = 0, gpuMs = 8, lastDone = 0, slow = 0, paced = 0, frames = 0, shift = 0, phase = 0, resetSmoke = true, swept = SMOKING.most, owed = 0;            // smoke: lines to be cleared or made by the next step, and the way it still has to go while the air is stopped
    let force = null, reading = false, warmFrom = 0, scale = 1, spoken = "", lastRo = 0, lastMove = 0, fps = 60, lastFrame = 0, lutKey = "";
    const meshes = {}, clays = {};
    let shop = null, cssW = 1, cssH = 1, glide = null, before = null;              // the clay workshop; the size on the page; the camera on its way, and where it was before the workshop
    const mold = { on: false, skin: null, fine: null, draft: null, left: null, chosen: -1, pull: 0, limit: 20, mesh: null, all: false, todo: null, rough: false, late: false, heavy: false, cost: 0, air: null };        // the shape in the workshop
    let dangle = null, lastSway = 0;                 // the parts of the shape that flutter, if it has any
    let skein = null, places = null, lastTurn = 0, lastAir = 0, calmFrom = 0;                  // the geese, when they take turns in front
    let grown = 1;                                   // a model whose size is being set: its picture until the sums are done
    let own = null, aim = null, mean = null;         // the visitor's settings while a question is shown; the angle a scene turns to; averaged forces
    const forget = () => { force = mean = null; warmFrom = sim ? sim.steps : 0; calmFrom = 0; };
    const u0Of = host.u0Of, nuOf = host.nu3Of, viscOf = host.visc3Of;
    const threads = () => Math.round(LINES.get(ctl.lines));
    const cap = (n) => Math.round(n * 3 / 16);   // more steps than this and the wind is too quick for the eye

    /* ---------------- accuracy ---------------- */
    // Millions of cells a second this card can move. Measured once, on the second grid, in short bursts: a card that was
    // idle needs a moment to reach its full pace, so the bursts go on until they stop getting faster.
    async function speedOf(s) {
      const go = async (k) => { const e = dev.createCommandEncoder(); s.advance(e, k); dev.queue.submit([e.finish()]); await dev.queue.onSubmittedWorkDone(); };
      await go(10);
      const begin = performance.now();
      let k = 10, best = 0, calm = 0;
      while (calm < 3 && performance.now() - begin < 1800) {
        const t0 = performance.now(); await go(k);
        const ms = Math.max(1, performance.now() - t0), rate = s.g.N * k / ms / 1000;
        if (ms > 40) calm = rate > best * 1.06 ? 0 : calm + 1;
        best = Math.max(best, rate);
        k = clamp(Math.round(k * 90 / ms), 10, 600);
      }
      return best;
    }
    // The finest grid on which the wind still moves at half of its full pace, with 40 % of the time left for the picture.
    const bestFor = (mlups) => [...LEVELS].reverse().find((n) => fits(n) && mlups * 0.6 * 1e6 > 60 * 0.5 * cap(n) * 2 * n ** 3) || LEVELS[0];
    async function build(n) {
      dev.pushErrorScope("out-of-memory");
      const grid = T.grid(n), s = await T.createGpu(dev, grid, half), err = await dev.popErrorScope();
      if (err) { s.destroy(); if (n === LEVELS[0]) throw Object.assign(new Error("memory"), { why: "memory" }); return build(LEVELS[LEVELS.indexOf(n) - 1]); }
      return s;
    }
    let wanted = null;                               // picked while another grid was being built: its turn comes right after
    const catchUp = () => { const level = wanted; wanted = null; return level === null ? undefined : setLevel(level); };
    async function setLevel(level) {
      ctl.level = saved.level = level; save(); syncUI();
      if (busy) { wanted = level; return; }
      busy = true;
      try {
        let n = level || (saved.mlups && saved.card === card ? bestFor(saved.mlups) : LEVELS[1]);
        if (level && !fits(n)) n = [...LEVELS].reverse().find(fits);
        let next = sim && g.n === n ? sim : await build(n);
        if (next !== sim) use(next);
        if (!level && !(saved.mlups && saved.card === card)) {
          saved.mlups = Math.round(await speedOf(sim)); saved.card = card; save();
          n = bestFor(saved.mlups);
          if (n !== g.n) use(await build(n));
        }
      } finally { busy = false; }
      slow = 0; syncUI();
      await catchUp();
    }
    function use(next) {
      const before = sim;
      sim = next; g = next.g; perFrame = Math.max(1, Math.round(cap(g.n) / 3));
      scene = dev.createBindGroup({ layout, entries: [{ buffer: viewU }, sim.air.createView(), sampler, lut.createView(), { buffer: puffs }].map((resource, binding) => ({ binding, resource })) });
      smokeGroup = dev.createBindGroup({ layout: pSmoke.getBindGroupLayout(0), entries: [{ buffer: puffs }, sim.air.createView(), sampler, { buffer: smokeU }, { buffer: sim.mask }].map((resource, binding) => ({ binding, resource })) });
      if (before) before.destroy();
      freshAir = true; stamp();
    }

    /* ---------------- shape ---------------- */
    function fly() {                                 // puts every bird of the picture where it is now
      const { birds, who, home, data } = skein;
      for (let i = 0; i < who.length; i++) for (let a = 0; a < 3; a++) data[9 * i + a] = home[9 * i + a] + birds.by[3 * who[i] + a];
      dev.queue.writeBuffer(mesh.v, 0, data);
      places = T.middles(T.SHAPES[ctl.shape], pose, birds.by); dirtyView = true;
    }
    // The picture of a shape. An own shape is a new object after every change, so an old picture is noticed by itself.
    function picture(key) {
      const s = T.SHAPES[key], old = meshes[key];
      if (old && old.of === s) return old;
      if (old) scrap(old);
      const [first, ...bits] = Move.pieces(s), card = (m) => ({ v: buffer(m.data, B.VERTEX), i: buffer(m.index, B.INDEX), n: m.index.length });
      const m = first ? T.portrait(first.shape, s.flock ? Math.min(PLAIN, 1.5 * s.fine) : PLAIN, 0) : { data: new Float32Array(9), index: new Uint32Array(3) }, made = meshes[key] = { of: s, ...card(m) };
      made.turns = bits.map((b) => ({ ...b.spin, angle: 0, ...card(T.portrait(b.shape, Math.min(PLAIN, 1.5 * b.shape.fine), 0)) }));       // what goes round is drawn on its own
      if (m.who) made.flock = { birds: Loose.flock(s.apart), who: m.who, home: m.data, data: m.data.slice() };       // which bird each point belongs to
      if (s.loose) made.loose = dangling(s, T.compile(s, true));
      made.span = first ? spanOf(m.data, m.index, m.index.length) : [2 * bits[0].spin.r, 2 * bits[0].spin.r, 2 * s.parts[0].size[2]];
      return made;
    }
    // How long, high and wide a picture is, in heights of the tunnel.
    function spanOf(data, index, used) {
      const lo = [9, 9, 9], hi = [-9, -9, -9];
      for (let k = 0; k < used; k++) for (let a = 0, i = 9 * index[k]; a < 3; a++) { const v = data[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
      return lo[0] > hi[0] ? null : hi.map((v, a) => v - lo[a]);
    }
    // The fine picture takes up to a second, so it is made in a worker (mesh3d.js) while the plain one is already on the screen.
    // Without a worker the plain one stays. One at a time: of those that wait only the last is still looked at.
    const PLAIN = 0.0095, maker = { worker: null, broken: false, job: null, next: null, id: 0 };
    function refine(key) {
      const s = T.SHAPES[key], m = meshes[key];
      if (maker.broken || !m || m.of !== s || m.fine || s.model) return;       // a model from a file has one picture only
      if (maker.job) { maker.next = key; return; }
      const stop = () => { maker.broken = true; maker.job = null; if (maker.worker) maker.worker.terminate(); maker.worker = null; };
      try {
        if (!maker.worker) {
          maker.worker = new Worker(host.mesher.file); maker.worker.onerror = (e) => { e.preventDefault(); stop(); };
          maker.worker.onmessage = ({ data }) => { const j = maker.job, next = maker.next; if (!j || j.id !== data.id) return; maker.job = maker.next = null; if (!lost) swap(j, data); if (next) refine(next); };
          life.signal.addEventListener("abort", stop);
        }
        maker.job = { id: ++maker.id, key, of: s };
        maker.worker.postMessage({ files: host.mesher.needs, id: maker.id, shapes: Move.pieces(s).filter(Boolean).map(({ shape: p }) => ({ color: p.color, fine: p.fine, parts: p.parts, paint: p.paint, flock: p.flock, apart: p.apart })) });
      } catch { stop(); }
    }
    function swap({ key, of }, { made }) {
      const m = meshes[key];
      if (!m || m.of !== of || T.SHAPES[key] !== of) return;       // the visitor has changed it in the meantime
      // what comes from the workshop is one piece, and only now its wheels are cut out of it
      const [first, ...bits] = Move.pieces(of), turns = bits.map((b, k) => (m.turns && m.turns[k]) || { ...b.spin, angle: 0 }), all = first ? [m, ...turns] : turns;
      m.turns = turns; if (!first) m.n = 0;
      made.forEach(({ data, index }, k) => { const o = all[k]; if (o.v) { o.v.destroy(); o.i.destroy(); } Object.assign(o, { v: buffer(data, B.VERTEX), i: buffer(index, B.INDEX), n: index.length }); });
      m.fine = true;
      if (m.flock) { const [{ data, who }] = made; Object.assign(m.flock, { who, home: data, data: data.slice() }); if (skein === m.flock) fly(); }
      dirtyView = true;
    }
    const dangling = (s, skin) => { const body = Loose.create(s.loose, skin); return { body, v: buffer(body.data, B.VERTEX), i: buffer(body.index, B.INDEX), n: body.index.length }; };
    const scrap = (m) => { for (const x of [m, ...(m.turns || []), ...(m.loose ? [m.loose] : [])]) { x.v.destroy(); x.i.destroy(); } };
    // moving: the birds are changing places, so the air and the forces go on as they are.
    function stamp(moving) {
      const key = ctl.shape, s = T.SHAPES[key];
      if (moving) { fly(); if (performance.now() - lastAir < 7000 / g.n) return; }       // the picture moves in every frame, the air about once for each cell of the way
      lastAir = performance.now(); mold.air = null; mold.rough = mold.late = false; mold.pull = 0;
      if (!clays[key] || clays[key].shape !== s) clays[key] = T.compile(s);
      clay = clays[key];
      if (mold.on) { sculpt(); mesh = mold.mesh; } else { mesh = picture(key); refine(key); }
      pose = T.pose(s, ctl.pitch, ctl.yaw);
      if (mesh.loose && mesh.loose !== dangle) mesh.loose.body.reset();
      hangUp();
      if (skein !== (mesh.flock || null) || (skein && own)) { skein = mesh.flock || null; if (skein) skein.birds.reset(); }     // in a question every bird stays in its place
      if (skein) { clay.shift(skein.birds.by); fly(); } else places = T.middles(s, pose);
      body = Move.drive(g, T.buildMask(g, T.voxelize(g, clay, pose, !!skein), !!s.floor, places), s, pose, works());
      flow();
      sim.setShape(body, freshAir);
      if (shop) shop.shuts(body.area);
      if (freshAir) { resetSmoke = true; phase = 0; }
      if (!moving) forget();
      freshAir = false; dirtyShape = false; dirtyView = true;
      if (!moving) { sizeUp(); notes(); }
    }
    // While the clay is being pulled the air learns of it in three steps, one in a frame, so that no frame gets long: the cells, the walls,
    // the card. The cells are the quick kind; the exact ones come when the finger lets go.
    function breathe() {
      const t0 = performance.now(), a = mold.air;
      if (!a) {
        mold.late = false;
        const s = T.SHAPES[ctl.shape], ps = T.pose(s, ctl.pitch, ctl.yaw), c = T.compile(s);
        mold.air = { s, c, ps, places: T.middles(s, ps), solid: T.voxelize(g, c, ps, true), body: null, cost: performance.now() - t0 };
        return;
      }
      if (!a.body) { a.body = Move.drive(g, T.buildMask(g, a.solid, !!a.s.floor, a.places), a.s, a.ps, works()); a.cost += performance.now() - t0; return; }
      mold.air = null; clays[ctl.shape] = clay = a.c; pose = a.ps; places = a.places; body = a.body;
      flow(); sim.setShape(body, false); mold.rough = true;
      if (shop) shop.shuts(body.area);
      forget(); sizeUp(); dirtyView = true;
      lastAir = performance.now(); mold.cost = a.cost + lastAir - t0;
    }
    // Wheels roll, the propeller and the engines work, unless the visitor has stopped them. In questions and tasks they always work,
    // in a lesson as the lesson says.
    const works = () => (own ? !own.lab || own.lab.works !== false : ctl.works);
    // Turns the picture by the way the air has gone. A wheel rolls exactly as fast as the road; a propeller and a fan are far too
    // quick to be seen, so they are shown slower.
    const SLOW = { prop: 12, jet: 7 };
    function roll(dist) { if (mesh && mesh.turns && works()) for (const s of mesh.turns) s.angle = (s.angle + (s.k === "wheel" ? dist * pose.m[0] / s.r : dist * SLOW[s.k] * s.way)) % (2 * Math.PI); }
    // Any wind and any viscosity, brought to what the grid can carry (see lattice() in sim.js).
    function flow() { const [u, nu] = host.lattice(u0Of(ctl.speed), nuOf(ctl.visc) * g.n, 0.09); sim.setFlow(u, nu); }
    // How much air has passed since the last change, in heights of the tunnel. In honey the fluid itself hardly moves and
    // the change spreads by friction, which is far quicker; inside the ordinary sliders the wind always wins.
    const blown = () => (sim.steps - warmFrom) * Math.max(sim.u0, 10 * sim.nu / g.n) / g.n;
    const settled = () => blown() > WARM;
    const reynolds = () => u0Of(ctl.speed) * body.size / nuOf(ctl.visc);

    /* ---------------- camera ---------------- */
    const middle = () => (T.SHAPES[ctl.shape].floor ? [0.8, 0.27, 0.5] : [0.82, 0.5, 0.5]);
    function camera(w, h) {
      const aspect = w / h, fov = 25 * RAD, to = cam.to || middle(), wide = 1.95 / cam.zoom, d = Math.max(wide / (2 * Math.tan(fov / 2) * aspect), 0.95 / cam.zoom / (2 * Math.tan(fov / 2)));
      const a = cam.yaw * RAD, b = cam.pitch * RAD, eye = [to[0] + d * Math.sin(a) * Math.cos(b), to[1] + d * Math.sin(b), to[2] + d * Math.cos(a) * Math.cos(b)];
      const look = lookAt(eye, to);
      return { vp: mul(perspective(fov, aspect, 0.05, 12), look.m), eye, x: look.x, y: look.y, to, d, unit: 2 * d * Math.tan(fov / 2) / h };
    }
    const turn = (dx, dy) => { glide = null; cam.yaw = (cam.yaw - dx) % 360; cam.pitch = clamp(cam.pitch + dy, -12, 89); dirtyView = true; };
    const zoom = (k) => { glide = null; cam.zoom = clamp(cam.zoom * k, 0.55, 6); dirtyView = true; };
    function pan(dx, dy) {                                        // in CSS pixels
      const c = camera(canvas.clientWidth, canvas.clientHeight), to = cam.to || middle();
      glide = null;
      cam.to = to.map((v, i) => clamp(v - (dx * c.x[i] - dy * c.y[i]) * c.unit, 0, i ? 1 : 2)); dirtyView = true;
    }
    // Where a place of the tunnel (in its heights) is in the picture, in CSS pixels, and which place of the slice lies under a pixel of the page.
    function onPage(p) { const c = camera(cssW, cssH), q = [0, 1, 3].map((r) => c.vp[r] * p[0] + c.vp[4 + r] * p[1] + c.vp[8 + r] * p[2] + c.vp[12 + r]); return [(q[0] / q[2] + 1) / 2 * cssW, (1 - q[1] / q[2]) / 2 * cssH]; }
    function onSlice(x, y) {
      const a = { side: 2, top: 1, front: 0 }[ctl.cut]; if (a === undefined) return null;
      const r = canvas.getBoundingClientRect(), c = camera(r.width, r.height), dx = (x - r.left - r.width / 2) * c.unit, dy = (y - r.top - r.height / 2) * c.unit, d = c.to.map((v, i) => v + c.x[i] * dx - c.y[i] * dy - c.eye[i]);
      const level = ctl.at / 100 * (a ? 1 : 2), k = (level - c.eye[a]) / d[a];
      return k > 0 && Number.isFinite(k) ? c.eye.map((v, i) => (i === a ? level : v + k * d[i])) : null;
    }
    const goHome = () => { glide = null; if (mold.on) { glideTo({ ...HOME, ...closeUp() }); return; } Object.assign(cam, HOME, { to: null }, T.SHAPES[ctl.shape].view, own && own.home); dirtyView = true; };      // a shape may have a view of its own

    // The camera on its way to another place, a third of a second long.
    function glideTo(o) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      glide = { from: { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom, to: cam.to || middle() }, end: { yaw: cam.yaw, pitch: cam.pitch, ...o }, since: calm ? -1e9 : performance.now() }; dirtyView = true;
    }
    function glideOn() {
      const { from, end, since } = glide, k = clamp((performance.now() - since) / 350, 0, 1), s = k * k * (3 - 2 * k), mix = (a, b) => a + (b - a) * s, goal = end.to || middle();
      Object.assign(cam, { yaw: mix(from.yaw, end.yaw), pitch: mix(from.pitch, end.pitch), zoom: from.zoom * Math.pow(end.zoom / from.zoom, s), to: from.to.map((v, i) => mix(v, goal[i])) });
      if (k === 1) { cam.to = end.to; glide = null; }
      dirtyView = true;
    }

    /* ---------------- the clay workshop (build3d.js) ---------------- */
    // From the page to the shape's own coordinates and back.
    const where = () => { const p = T.pose(T.SHAPES[ctl.shape], ctl.pitch, ctl.yaw); if (p.at[1] === null) p.at[1] = g ? T.groundOf(g) : 0; return p; };
    function ray(x, y) {
      const r = canvas.getBoundingClientRect(), c = camera(r.width, r.height), dx = (x - r.left - r.width / 2) * c.unit, dy = (y - r.top - r.height / 2) * c.unit;
      const d = unit(c.to.map((v, i) => v + c.x[i] * dx - c.y[i] * dy - c.eye[i])), { m, at } = where(), o = sub(c.eye, at), back = (v) => [0, 1, 2].map((k) => m[k] * v[0] + m[3 + k] * v[1] + m[6 + k] * v[2]);
      return { o: back(o), d: back(d) };
    }
    function toScreen(p) {                                       // CSS pixels in the picture, how far away, and pixels for one height of the tunnel there
      const { m, at } = where(), w = [0, 1, 2].map((r) => m[3 * r] * p[0] + m[3 * r + 1] * p[1] + m[3 * r + 2] * p[2] + at[r]), c = camera(cssW, cssH);
      const q = [0, 1, 3].map((r) => c.vp[r] * w[0] + c.vp[4 + r] * w[1] + c.vp[8 + r] * w[2] + c.vp[12 + r]);
      return [(q[0] / q[2] + 1) / 2 * cssW, (1 - q[1] / q[2]) / 2 * cssH, q[2], c.d / (c.unit * q[2])];
    }
    // As near as the shape allows, with room left to pull it.
    function closeUp() {
      const s = T.SHAPES[ctl.shape], c = T.compile(s, true), { m, at } = where(), mid = [0, 1, 2].map((a) => (c.lo[a] + c.hi[a]) / 2), size = [0, 1, 2].map((a) => c.hi[a] - c.lo[a]);
      const aspect = cssW / cssH, wide = Math.max(1.75 * Math.max(size[0], size[2]), 1.7 * size[1] * aspect, 0.8);
      return { zoom: clamp(Math.max(1.95, 0.95 * aspect) / wide, 0.9, 2.6), to: [0, 1, 2].map((r) => m[3 * r] * mid[0] + m[3 * r + 1] * mid[1] + m[3 * r + 2] * mid[2] + at[r]) };
    }
    // Brings the picture of the clay up to date: all of it, or the piece around what has changed.
    function sculpt() {
      if (!mold.on || !(mold.all || mold.todo || (mold.left && !mold.rough))) return;
      const s = T.SHAPES[ctl.shape], c = T.compile(s, true), whole = mold.all;
      if (!mold.fine) {                                          // a slow device gets a skin of larger cells, so that it can keep up with the finger
        const coarse = K.skin(0.0105); coarse.update(c, !!s.floor);
        const t0 = performance.now(); coarse.update(c, !!s.floor);
        mold.skin = mold.fine = performance.now() - t0 < 60 ? K.skin() : coarse;
      }
      const t0 = performance.now();
      if (mold.rough && !whole && (mold.left || mold.pull > mold.limit)) {        // a big part takes too long: a draft of larger cells follows the finger, the fine skin is back when it lets go
        const rough = mold.heavy ? 2.2 : 1.6;                    // still too slow the last time: larger cells from the next pull on
        if (!mold.draft || (!mold.left && mold.draft.h < 0.99 * rough * mold.fine.h)) mold.draft = K.skin(rough * mold.fine.h);
        if (!mold.left) mold.draft.choose(mold.chosen);
        mold.draft.update(c, !!s.floor, mold.left ? mold.todo : null);
        if (mold.left && performance.now() - t0 > 50) mold.heavy = true;
        mold.left = K.join(mold.left, mold.todo); mold.skin = mold.draft;
      } else {
        mold.fine.update(c, !!s.floor, whole ? null : K.join(mold.left, mold.todo));
        mold.left = null; mold.skin = mold.fine;
        if (mold.rough && !whole) mold.pull += (performance.now() - t0 - mold.pull) / 2;
      }
      mold.all = false; mold.todo = null;
      pour();
      if (!whole) return;
      const m = mold.mesh, now = { pick: (...a) => mold.skin.clay.pick(...a), dist: (...a) => mold.skin.clay.dist(...a) };
      if (m.loose) { m.loose.v.destroy(); m.loose.i.destroy(); }
      m.loose = s.loose ? dangling(s, now) : null;
      if (mesh === m) hangUp();
    }
    function hangUp() { dangle = mesh.loose || null; if (dangle) dangle.body.place(pose, T.groundOf(g)); }
    function pour() {                                            // the mold to the card
      const { data, index, top, used } = mold.skin, m = mold.mesh || (mold.mesh = { v: null, i: null, n: 0, loose: null });
      if (!m.v || m.v.size < data.byteLength) { if (m.v) m.v.destroy(); m.v = dev.createBuffer({ size: data.byteLength, usage: B.VERTEX | B.COPY_DST }); }
      if (!m.i || m.i.size < index.byteLength) { if (m.i) m.i.destroy(); m.i = dev.createBuffer({ size: index.byteLength, usage: B.INDEX | B.COPY_DST }); }
      dev.queue.writeBuffer(m.v, 0, data, 0, 9 * top); dev.queue.writeBuffer(m.i, 0, index, 0, used);
      m.n = used; dirtyView = true;
    }
    function pick(key, stay) {                                   // stay: the angles to keep, when it is the same shape in other clay
      const s = T.SHAPES[key], was = T.SHAPES[ctl.shape], other = key !== ctl.shape; grown = 1;
      ctl.shape = key; ctl.pitch = stay && !s.floor ? stay.pitch : s.pitch || 0; ctl.yaw = stay ? stay.yaw : 0;
      if (!stay) { if (other && (s.view || was.view)) goHome(); else if (!!was.floor !== !!s.floor) cam.to = null; }             // otherwise the visitor's view stays
      freshAir = freshAir || (other && !stay); dirtyShape = true; fit(); syncUI();
    }
    const env = {
      scale: () => scaleOf(ctl.shape), S: S3, rescaled: rescale,
      host, alive, ctl, ray, toScreen, pick, closeUp, get size() { return [cssW, cssH]; },
      get view() { return { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom, to: cam.to }; }, go: (o) => glideTo(o),
      // a view straight along the direction n of the shape, with u to the right, at a place of the shape, with w by h around it in the picture
      facing(n, u, at, w, h) {
        const { m, at: o } = where(), out = (p) => [0, 1, 2].map((r) => m[3 * r] * p[0] + m[3 * r + 1] * p[1] + m[3 * r + 2] * p[2]), d = out(n), r = out(u), aspect = cssW / cssH, yaw = (Math.abs(d[1]) > 0.94 ? Math.atan2(-r[2], r[0]) : Math.atan2(d[0], d[2])) / RAD;      // straight from above only the direction to the right tells how to stand
        return { yaw: yaw + 360 * Math.round((cam.yaw - yaw) / 360), pitch: clamp(Math.asin(clamp(d[1], -1, 1)) / RAD, -89, 89), zoom: Math.min(Math.max(1.95, 0.95 * aspect) / w, Math.max(1.95 / aspect, 0.95) / h), to: out(at).map((v, i) => v + o[i]) };
      },
      hit(r) { sculpt(); return mold.skin.hit(r.o, r.d); },
      span() { sculpt(); return mold.skin.span(); },              // from the lowest to the highest point of the clay
      // models from files (load3d.js)
      get grid() { return g ? g.n : 64; },
      swell(k) { grown = k; dirtyView = true; },
      renew(key, air) { grown = 1; if (ctl.shape !== key) return; if (T.SHAPES[key].floor) ctl.pitch = 0; if (air) { freshAir = true; cam.to = null; } dirtyShape = dirtyView = true; syncUI(); },
      scrap(key) { if (key === ctl.shape) return; if (meshes[key] && meshes[key] !== mesh) scrap(meshes[key]); delete meshes[key]; delete clays[key]; delete T.SHAPES[key]; },
      reload() { mold.all = true; dirtyShape = dirtyView = true; },
      // the shape went from the road into the air or back: other air, another middle to look at
      stands() { if (T.SHAPES[ctl.shape].floor) ctl.pitch = 0; if (before) before.to = null; freshAir = true; mold.all = dirtyShape = true; syncUI(); glideTo(closeUp()); },
      changed(box) { mold.todo = K.join(mold.todo, box); mold.rough = mold.late = true; dirtyView = true; },
      settled() { if (mold.rough) dirtyShape = true; },
      glow(i) { if (!mold.on) return; sculpt(); mold.chosen = i; mold.fine.choose(i); if (mold.left) mold.draft.choose(i); pour(); },
      focus(on, look) {                                          // look: the angles of the camera to go back to
        if (on === mold.on) return;
        if (on) { host.touched(); before = { zoom: cam.zoom, to: cam.to }; mold.on = mold.all = true; glideTo(closeUp()); return; }
        mold.rough = false; sculpt(); mold.chosen = -1; mold.fine.choose(-1); pour();
        const key = ctl.shape, m = mold.mesh, old = meshes[key]; m.span = measures();
        if (old) { if (mesh === old) { mesh = m; hangUp(); } scrap(old); }
        meshes[key] = m; m.of = T.SHAPES[key]; mold.mesh = null; mold.on = false; dirtyShape = true;
        glideTo({ ...before, ...look });
      },
    };

    const hands = new Map();
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), alive);
    canvas.addEventListener("pointerdown", (e) => {
      if (hands.size >= 2) return;
      if (shop.busy) {                                           // one finger holds the clay or a knob already: if it has hardly moved, both belong to the camera
        const was = shop.yields();
        if (!was) return;
        hands.set(was.id, { x: was.x, y: was.y, x0: was.x, y0: was.y });
        try { canvas.setPointerCapture(was.id); } catch { /**/ }
      }
      const first = [...hands.values()][0];
      if (first) first.two = true;
      const clay = !first && !e.button && !e.shiftKey && shop.down(e);
      hands.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, clay, two: !!first, pan: e.button > 0 || e.shiftKey });
      try { canvas.setPointerCapture(e.pointerId); } catch { /**/ }
      canvas.dataset.cur = clay ? "clay" : "grabbing"; host.touched();
    }, alive);
    canvas.addEventListener("pointermove", (e) => {
      const p = hands.get(e.pointerId);
      if (!p) { if (shop.on && !hands.size && e.pointerType === "mouse") canvas.dataset.cur = shop.cursor(e); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (p.clay) { p.x = e.clientX; p.y = e.clientY; shop.drag(e); return; }
      if (hands.size === 1) { if (p.pan) pan(dx, dy); else turn(dx * 0.35, dy * 0.3); p.x = e.clientX; p.y = e.clientY; return; }
      const o = [...hands.entries()].find(([id]) => id !== e.pointerId)[1], before = Math.hypot(p.x - o.x, p.y - o.y);
      p.x = e.clientX; p.y = e.clientY;
      const after = Math.hypot(p.x - o.x, p.y - o.y);
      if (before > 8 && after > 8) zoom(after / before);
      pan(dx / 2, dy / 2);
    }, alive);
    const release = (e) => {
      const p = hands.get(e.pointerId), up = e.type === "pointerup";
      if (!p) return;
      hands.delete(e.pointerId);
      if (!hands.size) canvas.dataset.cur = "grab";
      if (p.clay) { if (up) shop.drop(); else shop.cancel(); } else if (up && !p.two && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6) { if (own && own.lab && own.lab.tap) own.lab.tap(e.clientX, e.clientY); else shop.tapAway(); }
    };
    canvas.addEventListener("pointerup", release, alive);
    canvas.addEventListener("pointercancel", release, alive);
    canvas.addEventListener("dblclick", (e) => { if (!(own && own.lab && own.lab.tap) && !shop.over(e)) goHome(); }, alive);
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * 0.0016)); }, { passive: false, signal: life.signal });
    canvas.dataset.cur = "grab";

    /* ---------------- controls ---------------- */
    // What the tunnel means in metres and in m/s: the scale of the shape in it, or that of a small model (scale.js).
    const SC = host.scales, OWN = { top: SC.OWN.top / 3.6, h: SC.OWN.h };
    function scaleOf(key) { return SC.of(key) || (shop && shop.scaleOf(key)) || OWN; }
    function S3() { return host.real ? scaleOf(ctl.shape) : SC.MODEL; }
    const WIND = host.windOf(S3), VISC = host.viscosity(nuOf, viscOf, S3, () => S3().h * 1000, host.TUNNEL_MM);
    // the force at a coefficient of 1, in newtons
    const push = () => { const U = WIND.ms(ctl.speed), side = S3().h; return 0.5 * host.AIR * U * U * body.area * side * side; };
    const slider = (k, fmt, real) => host.slider("in3-" + k, "out3-" + k, fmt, real, (v) => {
      ctl[k] = v; host.paintSlider(sl[k], v); dirtyView = true;
      if (k === "pitch" || k === "yaw") dirtyShape = true;
      if (k === "lines") { el("lines-note").hidden = true; saved.lines = threads(); save(); owed = SMOKING.life; }
      if (k === "speed" || k === "visc") { if (sim && !busy) { flow(); forget(); } notes(); }
    });
    function notes() {
      const thing = SC.THINGS[ctl.shape], straight = body && Math.abs(ctl.yaw) < 1 && Math.abs(ctl.pitch - (T.SHAPES[ctl.shape].pitch || 0)) < 1;
      host.legend(); host.sameAir("same3-air", WIND.ms(ctl.speed), VISC.mm2(ctl.visc), { cd: thing && straight && !dirtyShape ? thing.cd : null, one: body ? push() : 0 }); host.wideNote("wide3-note", nuOf(ctl.visc) * Math.min(1, 0.09 / u0Of(ctl.speed)) < 0.999e-5);
    }
    const sl = {
      pitch: slider("pitch", host.degrees, host.ANGLE), yaw: slider("yaw", host.degrees, host.ANGLE),
      speed: slider("speed", host.windText(WIND), WIND), visc: slider("visc", host.viscText(VISC), VISC), at: slider("at", host.percent, host.PLAIN),
      lines: slider("lines", (v) => host.num(LINES.get(v), 0), LINES),
    };
    for (const k in sl) sl[k].in.addEventListener("input", () => sl[k].use(sl[k].read()), alive);
    // How long a shape of the visitor's own is in reality. The ready ones have their own measures.
    const long = host.slider("in3-long", "out3-long", (v) => host.lengthText(host.LENGTH.get(v)), host.LENGTH, (v) => { const m = measures(); if (m) shop.setLong(ctl.shape, host.LENGTH.get(v), m[0]); });
    long.in.addEventListener("input", () => long.use(long.read()), alive);
    function measures() {
      const m = meshes[ctl.shape];
      if (mold.on && mold.skin) return spanOf(mold.skin.data, mold.skin.index, mold.skin.used);
      return m && m.of === T.SHAPES[ctl.shape] ? m.span.map((v) => v * grown) : null;
    }
    function sizeUp() {
      const ready = SC.sizes && SC.THINGS[ctl.shape], m = ready ? null : measures(), h = scaleOf(ctl.shape).h;
      host.paintSize("size3", ready ? SC.sizes(ctl.shape) : m && [["long", m[0] * h], ["wide", m[2] * h], ["tall", m[1] * h]], h, SC.MODEL.h);
      el("long3-row").hidden = !m || !host.real;
      if (m) host.paintSlider(long, host.LENGTH.set(m[0] * h));
    }
    // What expert mode has set for one thing may be more than air can do for a larger one.
    function fit() {
      if (own || !host.expert) return;
      let other = false;
      for (const k of ["speed", "visc"]) { const v = clamp(ctl[k], ...host.bounds(sl[k])); if (Math.abs(v - ctl[k]) > 1e-9) { ctl[k] = v; other = true; } }
      if (other && sim && body && !busy) { flow(); forget(); }
    }
    function rescale() { if (!active) return; fit(); lastRo = 0; syncUI(); sizeUp(); }
    all("[data-works3]").forEach((b) => b.addEventListener("click", () => {
      const on = b.dataset.works3 === "1";
      if (on === ctl.works) return;
      ctl.works = saved.works = on; save(); dirtyShape = true; syncUI(); host.announce(t(on ? "a_works" : "a_still"));
    }, alive));
    const reField = host.reynoldsField("ty3-re", {
      get: () => (body && !ctl.lock.includes("visc") ? reynolds() : 0),
      range: () => host.bounds(sl.visc).map((v) => u0Of(ctl.speed) * body.size / nuOf(v)).reverse(),
      set: (re) => { const [a, b] = host.bounds(sl.visc); sl.visc.use(clamp(viscOf(u0Of(ctl.speed) * body.size / re), a, b)); },
    });
    all("[data-shape3]").forEach((b) => { if (!el("mine3").contains(b)) b.addEventListener("click", () => pick(b.dataset.shape3), alive); });      // the visitor's own ones: build3d.js
    all("[data-cut3]").forEach((b) => b.addEventListener("click", () => slice(b.dataset.cut3), alive));
    all("[data-level3]").forEach((b) => b.addEventListener("click", () => setLevel(+b.dataset.level3).catch(() => die("memory")), alive));

    function syncUI() {
      const free = !T.SHAPES[ctl.shape].floor;
      all("[data-shape3]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.shape3 === ctl.shape)));
      all("[data-cut3]").forEach((b) => host.press(b, b.dataset.cut3 === ctl.cut));
      all("[data-level3]").forEach((b) => { host.press(b, +b.dataset.level3 === ctl.level); b.disabled = +b.dataset.level3 > 0 && !fits(+b.dataset.level3); });
      for (const k in sl) sl[k].in.disabled = ctl.lock.includes(k);          // a task may hold the wind still
      sl.pitch.in.disabled = !free; el("row3-pitch").classList.toggle("is-off", !free);
      sl.lines.in.disabled = !host.smoke; el("row3-lines").classList.toggle("is-off", !host.smoke);
      sl.at.in.disabled = ctl.cut === "none"; el("row3-at").classList.toggle("is-off", ctl.cut === "none");
      for (const k in sl) host.paintSlider(sl[k], ctl[k]);
      notes();
      if (shop) shop.ui();
      const s = T.SHAPES[ctl.shape], kinds = own ? [] : [["wheels", Move.wheels(s).length], ["prop", Move.engines(s).some((e) => e.k === "prop")], ["jet", Move.engines(s).some((e) => e.k === "jet")]].filter(([, on]) => on);
      el("move3").hidden = !kinds.length;
      if (kinds.length) { el("lbl3-move").textContent = t("mv_" + kinds[0][0]); if (!ctl.works) el("move3-note").textContent = t("mv_still"); }
      all("[data-works3]").forEach((b) => host.press(b, (b.dataset.works3 === "1") === ctl.works));
      sizeUp();
      el("hint3-shape").textContent = t(["racer", "plane", "jet"].includes(ctl.shape) ? "hint3_" + ctl.shape : !free ? "hint3_road" : T.SHAPES[ctl.shape].flock ? "hint3_geese" : "hint3_free");
      el("info3").textContent = g ? host.fill("info3", { card, grid: g.nx + " × " + g.ny + " × " + g.nz }) : "";
    }

    /* ---------------- live readings (the same gauges as in 2D) ---------------- */
    function regime(Re) { return Re < 20 ? "creep" : Re < 210 ? "attached" : Re < 800 ? "street" : "turb"; }
    function readings(now) {
      if (now - lastRo < 160 || !body) return;
      lastRo = now;
      el("ro-fps").textContent = Math.round(fps);
      if (host.quiet) return;                                      // in the quiz the readings would give the answer away
      const Re = reynolds(), r = regime(Re), live = settled() ? force : null, dash = t("dash"), one = push();
      const said = host.paintForces(now, live && { cd: live[0], cl: live[1], one }), f = said && [said.cd, said.cl];
      el("ro-re").textContent = host.reText(Re);
      el("ro-regime").textContent = t("reg3_" + r);
      el("gauges").dataset.regime = r;
      el("re-mark").style.left = (clamp(Math.log10(Math.max(Re, 1)) / Math.log10(4000), 0, 1) * 100).toFixed(1) + "%";
      const dw = f ? t(f[0] < 0.8 ? "drag_low" : f[0] < 1.2 ? "drag_mod" : f[0] < 1.8 ? "drag_high" : "drag_vhigh") : dash;
      const lw = f ? t(f[1] > 0.2 ? "lift_up" : f[1] < -0.2 ? (T.SHAPES[ctl.shape].floor ? "lift_press" : "lift_down") : "lift_none") : dash;
      el("ro-drag-word").textContent = dw; el("ro-lift-word").textContent = lw;
      // the marks of the bar (low, moderate, high) sit at 22, 44 and 72 %, see .meter--drag in styles.css
      const mark = (c) => (c < 0.8 ? c / 0.8 * 22.2 : c < 1.2 ? 22.2 + (c - 0.8) / 0.4 * 22.2 : c < 1.8 ? 44.4 + (c - 1.2) / 0.6 * 27.8 : Math.min(100, 72.2 + (c - 1.8) / 1.2 * 27.8));
      el("ro-drag-bar").style.width = (f ? Math.max(2, mark(Math.max(0, f[0]))) : 0) + "%";
      const mag = f && Math.abs(f[1]) > 0.2 ? Math.min(1, Math.abs(f[1]) / 1.6) * 50 : 0;
      el("ro-lift-bar").style.left = (f && f[1] < 0 ? 50 - mag : 50) + "%"; el("ro-lift-bar").style.width = mag + "%";
      const ld = f && f[0] > 0.01 ? f[1] / f[0] : NaN;
      el("ro-ld").textContent = Number.isFinite(ld) ? (ld < -0.05 ? "−" : "") + host.num(Math.abs(ld), 1) : dash;
      if (host.expert) reField.paint();
      if (ctl.works && !own && !el("move3").hidden && now - lastMove > 700) {
        lastMove = now;
        const wheels = body.wheels && live && live[0] > 0.01 && live.length > 3 ? t("mv_wheels_say").replace("{p}", host.percent(clamp(100 * live[3] / live[0], 0, 100))) : null;
        const fast = host.real && ctl.speed > 100.5 ? " " + t("mv_fast") : "";       // quicker than such a plane climbs, and the push is a share of the wind
        el("move3-note").textContent = wheels || (body.thrust > 0 ? host.fill(body.jet ? "mv_jet_say" : "mv_prop_say", { f: host.newtons(body.thrust * one) }) + fast : t("mv_wait"));
      }
      if (f && !host.paused) { const s = host.fill("sr_status", { r: t("reg3_" + r), d: dw, l: lw }); if (s !== spoken) { spoken = s; el("sr-status").textContent = s; } }
    }

    /* ---------------- one frame ---------------- */
    function resize() {
      const ratio = Math.min(2, root.devicePixelRatio || 1) * scale;
      cssW = canvas.clientWidth || 1; cssH = canvas.clientHeight || 1;
      const w = Math.max(2, Math.round(cssW * ratio)), h = Math.max(2, Math.round(cssH * ratio));
      if (targets && canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      if (targets) targets.forEach((x) => x.destroy());
      const make = (f) => dev.createTexture({ size: [w, h], sampleCount: SAMPLES, format: f, usage: X.RENDER_ATTACHMENT });
      targets = [make(format), make(DEPTH)]; dirtyView = true;
    }
    const FIELD = { speed: 0, curl: 1, pressure: 2, none: 3 }, CUT = { none: 0, side: 1, top: 2, front: 3 };
    function uniforms(c) {
      const pal = host.pal, dark = host.theme === "dark", s = T.SHAPES[ctl.shape], m = pose.m, y0 = pose.at[1] === null ? T.groundOf(g) : pose.at[1];
      const v = new Float32Array(188);
      v.set(c.vp, 0);
      if (mesh.turns) mesh.turns.forEach((s, k) => v.set([...s.at, s.angle, ...s.axis, s.r], 68 + 8 * k));       // number 0 stays empty: no turn

      v.set([m[0] * grown, m[3] * grown, m[6] * grown, 0, m[1] * grown, m[4] * grown, m[7] * grown, 0, m[2] * grown, m[5] * grown, m[8] * grown, 0, pose.at[0], y0, pose.at[2], 1], 16);
      v.set([...c.eye, 1], 32);
      v.set([canvas.width, canvas.height, g.n, shift], 36);
      v.set([FIELD[host.field], CUT[ctl.cut], ctl.at / 100, dark ? 1 : 0], 40);
      const gap = SMOKING.life / SMOKING.points, thin = Math.min(1, Math.pow(SMOKING.usual / threads(), 0.5));
      v.set([0.0042, gap * 0.8, SMOKING.points, s.floor ? 1 : 0], 44);
      v.set(dark ? [0.86, 0.92, 1, 0.42 * thin] : [0.10, 0.17, 0.30, 0.40 * thin], 48);
      v.set(dark ? [0.45, 0.56, 0.74, 0.55] : [0.42, 0.51, 0.66, 0.60], 52);
      v.set([...hexRgb(pal.neutral), dark ? 0.38 : 0.16], 56);
      dev.queue.writeBuffer(viewU, 0, v);
      const key = host.theme + host.field;
      if (key !== lutKey) { lutKey = key; dev.queue.writeTexture({ texture: lut }, host.lut(host.field), { bytesPerRow: 4096 }, [1024, 1]); }
    }
    function smokeStep(enc, dist) {
      const h = 1 / g.n, b = body.box, floor = T.SHAPES[ctl.shape].floor, { points, life } = SMOKING, n = threads();
      const y0 = floor ? 0.018 : Math.max(0.03, b.y0 * h - 0.10), y1 = Math.min(0.97, (b.y1 + 1) * h + 0.11);
      const zc = (b.z0 + b.z1 + 1) / 2 * h, zr = Math.min(0.46, (b.z1 - b.z0 + 1) / 2 * h + 0.07);
      const z0 = clamp(zc - zr, 0.02, 0.98), z1 = clamp(zc + zr, 0.02, 0.98), rows = clamp(Math.round(Math.sqrt(n * (y1 - y0) / (z1 - z0))), 2, n >> 1);      // as far from each other upwards as sideways
      phase = (phase + dist / life) % 1;
      const u = new Float32Array(36); u.set([0.012, y0, z0, points, y1 - y0, z1 - z0, n, rows, phase, life, dist, resetSmoke ? 1 : 0]);
      if (works()) Move.engines(T.SHAPES[ctl.shape]).filter((e) => e.k === "jet").slice(0, 2).forEach((e, k) => {
        const { m, at } = where(), out = (p) => [0, 1, 2].map((r) => m[3 * r] * p[0] + m[3 * r + 1] * p[1] + m[3 * r + 2] * p[2]), mouth = out([e.front, e.at[1], e.at[2]]);
        u.set([...mouth.map((v, a) => v + at[a]), e.r, ...out([1, 0, 0]), e.back - e.front, e.out, 0, 0, 0], 12 + 12 * k);
      });
      dev.queue.writeBuffer(smokeU, 0, u);
      const c = enc.beginComputePass();
      c.setPipeline(pSmoke); c.setBindGroup(0, smokeGroup); c.dispatchWorkgroups(Math.ceil(Math.max(n, swept) * points / 64)); c.end();
      resetSmoke = false; swept = n; owed -= dist;
    }
    // drag and lift as flat arrows, laid over the picture; tips: where the last ones ended, for the names beside them
    let tips = [];
    function arrowData(c) {
      const f = settled() && force, out = [], lab = own && own.lab;
      tips = [];
      if (lab ? !lab.arrows : !f || !host.forces) return out;
      const W = canvas.width, H = canvas.height, dpr = W / canvas.clientWidth, b = body.box, h = 1 / g.n, from = [(b.x0 + b.x1 + 1) / 2 * h, (b.y0 + b.y1 + 1) / 2 * h, (b.z0 + b.z1 + 1) / 2 * h];
      const at = (p) => { const q = [0, 1, 2, 3].map((r) => c.vp[r] * p[0] + c.vp[4 + r] * p[1] + c.vp[8 + r] * p[2] + c.vp[12 + r]); return [(q[0] / q[3] + 1) / 2 * W, (1 - q[1] / q[3]) / 2 * H]; };
      const put = (list, col) => { for (const p of list) out.push(p[0] / W * 2 - 1, 1 - p[1] / H * 2, ...col); };
      const arrow = (dir, len, hex, halo) => {
        const A = at(from), Z = at(from.map((v, i) => v + dir[i] * len)), dx = Z[0] - A[0], dy = Z[1] - A[1], L = Math.hypot(dx, dy);
        if (L < 6 * dpr) return;
        tips.push([Z[0] / dpr, Z[1] / dpr, dx / L, dy / L]);
        const x = dx / L, y = dy / L, head = Math.min(13 * dpr, L * 0.6);
        for (const [grow, col] of [[2.4 * dpr, halo], [0, [...hexRgb(hex), 1]]]) {
          const w = 2.4 * dpr + grow, hw = 7.5 * dpr + grow * 1.6, s = [A[0] - x * grow, A[1] - y * grow], n = [Z[0] - x * (head + grow * 0.4), Z[1] - y * (head + grow * 0.4)], tip = [Z[0] + x * grow * 1.6, Z[1] + y * grow * 1.6];
          const q = (p, k) => [p[0] - y * k, p[1] + x * k];
          put([q(s, w), q(s, -w), q(n, w), q(n, w), q(s, -w), q(n, -w), q(n, hw), q(n, -hw), tip], col);
        }
      };
      const halo = host.theme === "dark" ? [0.03, 0.05, 0.09, 0.8] : [1, 1, 1, 0.9];
      if (lab) {                                                // a lesson says itself what to draw: [direction, length, colour, name]
        for (const [dir, len, col, name] of lab.arrows()) { const k = tips.length; arrow(dir, len, host.pal[col], halo); if (tips.length > k) tips[k].push(name); }
        return out;
      }
      const s = T.SHAPES[ctl.shape], each = places, whole = from.slice();
      if (each) {                                               // several bodies: an arrow for each, in the same measure
        each.forEach((c, k) => { from.splice(0, 3, c[0], c.length > 2 ? c[2] : whole[1], c[1]); arrow([1, 0, 0], clamp(f[3 + 2 * k] * each.length * (s.arrow || 0.3), 0, 0.75), host.pal.drag, halo); });
        from.splice(0, 3, ...whole);
      } else arrow([1, 0, 0], clamp(f[0] * 0.3 * (ctl.push ? body.area / 0.075 : 1), 0, 0.9), host.pal.drag, halo);
      if (!(each && s.hidden) && Math.abs(f[1]) > 0.1) arrow([0, Math.sign(f[1]), 0], clamp(Math.abs(f[1]) * 0.3, 0, 0.5), host.pal.lift, halo);
      return out;
    }
    // Runs on the clock, not on the steps of the air, so it is just as quick on a slow card.
    function sway(now) {
      const dt = Math.min(0.05, Math.max(0, (now - lastSway) / 1000)); lastSway = now;
      if (!dangle) return;
      if (!host.paused) dangle.body.move(dt, clamp((ctl.speed - 20) / 80, 0, 1.8), 3.6 * WIND.ms(ctl.speed));
      dev.queue.writeBuffer(dangle.v, 0, dangle.body.skin());
    }
    function draw(enc) {
      const c = camera(canvas.width, canvas.height), n = hexRgb(host.pal.neutral), s = T.SHAPES[ctl.shape];
      uniforms(c);
      const p = enc.beginRenderPass({
        colorAttachments: [{ view: targets[0].createView(), resolveTarget: gl.getCurrentTexture().createView(), clearValue: { r: n[0], g: n[1], b: n[2], a: 1 }, loadOp: "clear", storeOp: "discard" }],
        depthStencilAttachment: { view: targets[1].createView(), depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "discard", stencilClearValue: 0, stencilLoadOp: "clear", stencilStoreOp: "discard" },
      });
      p.setBindGroup(0, scene);
      const turns = mesh.turns || [], smear = (m) => m.k === "prop" && works() && !host.paused;       // a propeller at work is a smear, a stopped picture shows its blades
      const solid = () => { [mesh, ...turns, ...(dangle ? [dangle] : [])].forEach((m, k) => { if (!m.n || smear(m)) return; p.setVertexBuffer(0, m.v); p.setIndexBuffer(m.i, "uint32"); p.drawIndexed(m.n, 1, 0, 0, m === dangle ? 0 : k); }); };
      p.setPipeline(pBody); solid();
      if (s.floor && c.eye[1] > 0) { p.setPipeline(pShade); p.setStencilReference(0); solid(); }
      p.setPipeline(pLine); p.setVertexBuffer(0, lineB); p.draw(lineN);
      turns.forEach((m, k) => { if (smear(m)) { p.setPipeline(pVane); p.draw(4, 1, 0, k + 1); } });
      if (ctl.cut !== "none" && host.field !== "none") { p.setPipeline(pCut); p.draw(4); }
      if (host.smoke) { p.setPipeline(pPuff); p.draw(4, swept * SMOKING.points); }
      const a = arrowData(c);
      if (a.length) { dev.queue.writeBuffer(arrows, 0, new Float32Array(a)); p.setPipeline(pFlat); p.setVertexBuffer(0, arrows); p.draw(a.length / 6); }
      p.end();
    }
    // The probe of a lesson: the air at one place, read from the card's own small picture of the speed and the pressure.
    // Four cells each way, the near ones weigh more: that also evens out the small check pattern of the pressure. Cells of the body are left out.
    let feeler = null, feeling = false, feltB = null;
    const half2 = (h) => { const e = h >> 10 & 31, m = h & 1023; return (h & 0x8000 ? -1 : 1) * (e === 31 ? (m ? NaN : Infinity) : e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); };
    function feel(enc) {
      const size = [g.nx, g.ny, g.nz], at = feeler.at, q = at.map((v) => v * g.n - 0.5), c = q.map((v, a) => clamp(Math.floor(v) - 1, 0, size[a] - 4)), who = sim, { mask } = body, grid = g, to = feeler;
      if (!feltB) feltB = dev.createBuffer({ size: 4096, usage: B.MAP_READ | B.COPY_DST });
      enc.copyTextureToBuffer({ texture: sim.air, origin: c }, { buffer: feltB, bytesPerRow: 256, rowsPerImage: 4 }, [4, 4, 4]);
      feeling = true;
      return async () => {
        try {
          await feltB.mapAsync(GPUMapMode.READ);
          const raw = new Uint16Array(feltB.getMappedRange().slice(0)); feltB.unmap();
          if (who !== sim || to !== feeler) return;
          const cell = at.map((v, a) => clamp(Math.floor(v * grid.n), 0, size[a] - 1)), solid = !!(mask[cell[0] + grid.nx * (cell[1] + grid.ny * cell[2])] & T.SOLID), sum = [0, 0, 0, 0]; let all = 0;
          for (let k = 0; k < 64; k++) {
            const o = [k & 3, k >> 2 & 3, k >> 4], w = o.reduce((s, b, a) => s * Math.max(0, 1 - Math.abs(q[a] - c[a] - b) / 2), 1);
            if (mask[c[0] + o[0] + grid.nx * (c[1] + o[1] + grid.ny * (c[2] + o[2]))] & T.SOLID) continue;
            for (let a = 0; a < 4; a++) sum[a] += w * half2(raw[128 * (o[1] + 4 * o[2]) + 4 * o[0] + a]);
            all += w;
          }
          to.say(solid || all < 1e-6 ? null : sum.map((v) => v / all), blown());
        } catch { /* the card is gone or the grid was changed */ } finally { feeling = false; }
      };
    }
    function measure(enc) {
      // While the birds change places their cells jump, and each jump would count as a blow: the arrows wait until the air is calm.
      if (reading || (calmFrom && (sim.steps - calmFrom) * sim.u0 / g.n < 0.8)) return null;
      reading = true;
      return sim.measure(enc);
    }
    async function take(read, owner) {
      try {
        const f = await read();
        if (owner !== sim) return;
        if (!f.every(Number.isFinite)) { restart(); host.announce(t("a_unstable")); return; }
        if (body.jet) f[0] += body.thrust;                      // the engines push the aeroplane: without that push, what the air holds it back with
        force = force && settled() && force.length === f.length ? force.map((v, i) => v + 0.12 * (f[i] - v)) : f;
        if (own && own.lab && own.lab.meter && !dirtyShape) own.lab.meter(f, blown(), body);
        if (settled()) mean = mean && mean.f.length === f.length ? { k: mean.k + 1, f: mean.f.map((v, i) => v + (f[i] - v) / (mean.k + 1)) } : { k: 1, f };
      } catch { /* the grid was changed in the meantime */ } finally { reading = false; }
    }
    // Keeps the card busy but the page smooth: as many steps as fit, a smaller picture, and at last a coarser grid.
    function pace(now) {
      const top = cap(g.n), dt = Math.min(500, now - paced);
      paced = now;
      if (gpuMs > 21 && perFrame > 1) perFrame = Math.max(1, Math.floor(perFrame * 0.85));
      else if (gpuMs < 12 && perFrame < top) perFrame = Math.min(top, perFrame + 1);
      slow = perFrame < top * 0.25 && gpuMs > 17 ? slow + dt : Math.max(0, slow - 2 * dt);
      if (slow < 5000) return;                 // five seconds of a jerky picture
      slow = 0;
      const thick = host.smoke && threads() > 1.5 * SMOKING.usual;                    // the visitor's own choice, so they decide, and the air keeps its grid
      if (thick && el("lines-note").hidden) { el("lines-note").hidden = false; return; }
      if (scale > 0.6 && canvas.width > 900) { scale *= 0.75; return; }
      const k = LEVELS.indexOf(g.n);
      if (thick || ctl.level || k < 1 || busy) return;
      while (saved.mlups > 1 && bestFor(saved.mlups) >= g.n) saved.mlups = Math.round(saved.mlups * 0.7);     // remembered for the next visit
      save();
      busy = true;
      build(LEVELS[k - 1]).then((s) => { use(s); host.announce(t("a3_coarser")); }).finally(() => { busy = false; syncUI(); }).then(catchUp).catch(() => die("memory"));
    }
    function frame(now) {
      if (!active || lost || !sim || inflight > 1) return;
      const dt = now - lastFrame; lastFrame = now;
      if (dt > 0 && dt < 1000) fps += (1000 / dt - fps) * 0.08;
      resize();
      if (aim !== null && !busy) {                              // a scene that turns by itself
        const left = aim - ctl.yaw; ctl.yaw += clamp(left, -4, 4); dirtyShape = true;
        if (Math.abs(left) <= 4) aim = null;
        host.paintSlider(sl.yaw, ctl.yaw);
      }
      if (glide) glideOn();
      if (dangle && !host.paused) dirtyView = true;            // it swings even while the air waits
      const run = !host.paused && !host.hold && !busy;
      const turn = Math.min(0.1, Math.max(0, (now - lastTurn) / 1000)); lastTurn = now;
      if (dirtyShape && !busy) { if (mold.on && mold.left) { mold.rough = false; sculpt(); } else stamp(); }        // the finger let go: the fine skin, and in the next frame the exact air
      else if (mold.on && (mold.todo || mold.late || mold.air)) { sculpt(); if (!busy && (mold.air || performance.now() - lastAir > Math.max(7000 / g.n, 5 * mold.cost))) breathe(); }      // the clay follows the finger in every frame, the air as often as it can
      else if (skein && run && !own && settled() && skein.birds.move(turn)) { stamp(true); calmFrom = sim.steps; }
      if (shop.on) shop.place();
      if (!run && !dirtyView) { readings(now); return; }
      dirtyView = false; frames++; sway(now);
      const enc = dev.createCommandEncoder();
      let read = null, felt = null;
      if (run) {
        const dist = perFrame * sim.u0 / g.n;
        sim.advance(enc, perFrame);
        sim.picture(enc);
        smokeStep(enc, dist);
        shift = (shift + dist) % 0.1; roll(dist);
        if (frames % 3 === 0) read = measure(enc);
        if (feeler && !feeling && !dirtyShape) felt = feel(enc);
      } else {
        sim.picture(enc);
        if (resetSmoke) smokeStep(enc, 0);
        else if (host.paused && owed > 0) { smokeStep(enc, 0.015); dirtyView = true; }        // other lines while the air is stopped: the smoke alone goes through it once
      }
      draw(enc);
      const sent = performance.now();
      dev.queue.submit([enc.finish()]);
      if (read) take(read, sim);
      if (felt) felt();
      inflight++;
      dev.queue.onSubmittedWorkDone().then(() => {
        inflight--;
        const done = performance.now();
        if (run) { gpuMs += (done - Math.max(sent, lastDone) - gpuMs) * 0.15; if (frames % 6 === 0) pace(done); }
        lastDone = done;
      }).catch(() => { inflight--; });          // the card is gone, dev.lost says so to the visitor
      readings(now);
    }
    function restart() { if (!sim || busy) return; sim.restart(); resetSmoke = true; phase = 0; forget(); dirtyView = true; }

    /* ---------------- scenes for the questions and the academy ---------------- */
    const KEEP = ["shape", "pitch", "yaw", "speed", "visc", "cut", "at"];
    function settle(o, view) {
      const floor = !!T.SHAPES[ctl.shape].floor;
      glide = null;
      Object.assign(ctl, { push: false, lock: [] }, o); Object.assign(cam, HOME, { to: null }, view);
      if (floor !== !!T.SHAPES[ctl.shape].floor && !(view && view.to)) cam.to = null;
      aim = null; freshAir = dirtyShape = true; forget(); syncUI();
    }
    // Shows a scene; the visitor's own settings are put aside until back(). lab: the hooks of a lesson (lab3.js): works, whether wheels and
    // engines run; meter(forces, blown, body) with every measurement; tap(x, y), a click on the picture; arrows(), what to draw on it.
    function show(o, view, lab) {
      if (!own) own = { set: Object.fromEntries(KEEP.map((k) => [k, ctl[k]])), cam: { ...cam } };
      own.lab = lab || null; own.home = lab ? view : null; feeler = null;
      settle({ pitch: 0, yaw: 0, cut: "side", at: 50, ...o }, view);
    }
    // Changes a part of the scene and leaves the camera and the air as they are. again: the shape or its engines are others under the same name.
    function tune(o, again) {
      if (!own) return;
      let body = !!again, wind = false;
      for (const k in o) { if (ctl[k] === o[k]) continue; ctl[k] = o[k]; if (k === "shape" || k === "pitch" || k === "yaw") body = true; else if (k === "speed" || k === "visc") wind = true; }
      if (body) dirtyShape = true;
      if (wind && sim && !busy) { flow(); forget(); }
      dirtyView = true;
    }
    // the slice the visitor would get from the buttons, or one at an exact place
    function slice(cut, at) { ctl.cut = cut; ctl.at = at || (cut === "front" ? 52 : cut === "top" && T.SHAPES[ctl.shape].floor ? 12 : 50); dirtyView = true; syncUI(); }
    // Expert mode is off: what was typed beyond the sliders comes back to the nearest end.
    function tame() {
      if (!host.expert) {
        ctl.lines = clamp(ctl.lines, sl.lines.min, sl.lines.max);
        const o = own ? own.set : ctl, was = o.pitch;
        for (const k of ["pitch", "yaw", "speed", "visc"]) o[k] = clamp(o[k], sl[k].min, sl[k].max);
        if (!own) { if (o.pitch !== was) dirtyShape = true; if (sim && !busy) { flow(); forget(); } dirtyView = true; }
      }
      if (active) syncUI();
    }
    function back() { if (own) { const o = own; own = null; feeler = null; settle(o.set, o.cam); } }
    // What a scene has measured: the air that has passed since the last change (in heights of the tunnel), and the mean forces after it settled.
    function state() {
      return {
        ...ctl, busy: busy || dirtyShape || aim !== null, blown: sim && !dirtyShape ? blown() : 0, field: host.field,
        drag: mean && settled() ? mean.f[0] : NaN, lift: mean && settled() ? mean.f[1] : NaN, push: mean && settled() ? mean.f[0] * body.area : NaN,
        wind: WIND.ms(ctl.speed), each: places && mean && settled() ? mean.f.slice(3).filter((v, i) => i % 2 === 0) : [],
      };
    }

    /* ---------------- what app.js uses ---------------- */
    const api = {
      frame, restart, goHome, show, tune, back, state, slice, tame, rescale, onPage, onSlice, turnTo(yaw) { aim = yaw; }, get tips() { return tips; }, get blown() { return sim && !dirtyShape && !busy ? blown() : 0; },
      // the probe at a place of the tunnel in its heights; say([vx, vy, vz, pressure] or null inside the body, blown). null takes it away
      feel(at, say) { feeler = at ? { at, say } : null; },
      enter() { active = true; dirtyView = true; lastFrame = performance.now(); spoken = ""; syncUI(); },
      leave() { shop.stop(true); active = false; hands.clear(); if (own) back(); },
      get shop() { return shop; },
      refresh() { dirtyView = true; lastRo = 0; spoken = ""; syncUI(); shop.refresh(); },     // language, theme, colour or a switch has changed
      key(k, shift_) {
        if (shop.key(k)) return true;
        const s = shift_ ? 12 : 4, way = { arrowleft: [s, 0], arrowright: [-s, 0], arrowup: [0, s], arrowdown: [0, -s] }[k];
        if (way) turn(way[0], way[1]); else if (k === "+" || k === "=") zoom(1.12); else if (k === "-") zoom(1 / 1.12); else if (k === "0") goHome(); else return false;
        return true;
      },
      // test hook: the state in numbers, and frames by hand in a hidden tab
      debug: { ctl, cam, setLevel, dev, mold, maker, toScreen, ray, get mesh() { return mesh; }, get sim() { return sim; }, get body() { return body; }, get force() { return force; }, get flock() { return skein && skein.birds; }, get loose() { return dangle && dangle.body; }, get stats() { return { n: g.n, perFrame, gpuMs, mlups: saved.mlups, scale, fps, card, complaint, settled: settled(), Re: reynolds() }; },
        async tick(k) { for (let i = 0; i < k; i++) { frame(performance.now()); await dev.queue.onSubmittedWorkDone(); } } },
    };
    shop = root.WindTunnelBuild.create(env);
    await setLevel(ctl.level);
    return api;
  }

  root.WindTunnel3DView = { create };
})(window);
