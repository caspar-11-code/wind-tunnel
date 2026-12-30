/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the 3D solver on this device's graphics card (open tools/verify-3d.html over http://localhost). */
"use strict";
(function () {
  const T = window.WindTunnel3D, out = document.getElementById("out"), clays = {};
  const clayOf = (k) => clays[k] || (clays[k] = T.compile(T.SHAPES[k]));
  function setup(name, n, pitch, yaw) {
    const g = T.grid(n), s = T.SHAPES[name], pose = T.pose(s, pitch === undefined ? s.pitch : pitch, yaw);
    return { g, built: T.buildMask(g, T.voxelize(g, clayOf(name), pose), !!s.floor, T.middles(s, pose)) };
  }
  async function device(pref) {
    const ad = await navigator.gpu.requestAdapter({ powerPreference: pref || "high-performance" }), half = ad.features.has("shader-f16");
    const dev = await ad.requestDevice({ requiredFeatures: half ? ["shader-f16"] : [], requiredLimits: { maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize, maxBufferSize: ad.limits.maxBufferSize } });
    dev.addEventListener("uncapturederror", (e) => { out.textContent += "GPU ERROR " + e.error.message.slice(0, 400) + "\n"; T.gpuError = e.error.message; });
    return { dev, half, name: [ad.info.vendor, ad.info.architecture].join(" ") };
  }
  // runs `heights` tunnel heights of wind and averages the coefficients over the last part
  async function measure(D, name, o) {
    const { g, built } = setup(name, o.n, o.pitch, o.yaw), S = await T.createGpu(D.dev, g, o.half === undefined ? D.half : o.half), u0 = o.u0 || 0.08;
    S.setFlow(u0, o.nu || u0 * built.size * g.n / o.Re); S.setShape(built, true);
    const total = Math.round(o.heights * g.n / u0), chunk = Math.max(2, Math.round(3e7 / g.N)), F = new Array(3 + 2 * built.ends.length).fill(0), t0 = performance.now();
    let k = 0, peak = 0;
    while (S.steps < total) {
      const enc = D.dev.createCommandEncoder();
      S.advance(enc, chunk);
      const read = S.measure(enc);
      D.dev.queue.submit([enc.finish()]);
      const c = await read();
      if (S.steps > total * 0.7) { k++; for (let a = 0; a < c.length; a++) F[a] += c[a]; peak = Math.max(peak, ...c.map(Math.abs)); }
    }
    const secs = (performance.now() - t0) / 1000;
    S.destroy();
    return { cd: F[0] / k, cl: F[1] / k, cz: F[2] / k, each: F.slice(3).map((v) => v / k), area: built.area, peak, D: built.size * g.n, mlups: g.N * S.steps / secs / 1e6, secs };
  }
  // the same start on both sides, compared number by number
  async function compare(D, name, n, steps, half) {
    const { g, built } = setup(name, n), u0 = 0.08, nu = 0.002, S = await T.createGpu(D.dev, g, half), ref = T.createCpu(g, built, { u0, nu });
    S.setFlow(u0, nu);
    S.setShape(built, true);
    const bytes = T.Q * g.N * (half ? 2 : 4), rb = D.dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    // the picture-friendly waviness of the start is taken over from the card, so both begin alike
    const read = async () => {
      const enc = D.dev.createCommandEncoder(); enc.copyBufferToBuffer(S.pops(), 0, rb, 0, bytes); D.dev.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ);
      const raw = rb.getMappedRange().slice(0); rb.unmap();
      return half ? Float32Array.from(new Float16Array(raw), (v) => v / T.SCALE) : new Float32Array(raw);
    };
    ref.pops().set(await read());
    const enc = D.dev.createCommandEncoder(); S.advance(enc, steps); D.dev.queue.submit([enc.finish()]);
    for (let s = 0; s < steps; s++) ref.step();
    const a = await read(), b = ref.pops();
    let worst = 0, sum = 0, cells = 0;
    for (let i = 0; i < g.N; i++) {
      if (built.mask[i] & (T.SOLID | T.EDGE | T.OUT)) continue;
      let du = 0;
      for (let k = 0; k < 3; k++) { let x = 0, y = 0; for (let d = 1; d < T.Q; d++) { x += a[d * g.N + i] * T.C[d][k]; y += b[d * g.N + i] * T.C[d][k]; } du = Math.max(du, Math.abs(x - y)); }
      worst = Math.max(worst, du / u0); sum += du / u0; cells++;
    }
    S.destroy(); rb.destroy();
    return { worst, mean: sum / cells };
  }

  /* ---------------- the checks ---------------- */
  const f3 = (v) => +v.toPrecision(3);
  async function all(say) {
    const D = await device(), names = Object.keys(T.SHAPES).filter((k) => !T.SHAPES[k].hidden), t0 = performance.now(), info = {};
    let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    say("Card: " + D.name + (D.half ? ", 16-bit storage" : ", 32-bit storage"));

    for (const name of ["cow", "wing"]) {
      const a = await compare(D, name, 24, 20, false);
      test(a.worst < 1e-4, name + ": card and processor agree (32-bit)", { worst: f3(a.worst) });
      if (D.half) { const b = await compare(D, name, 24, 20, true); test(b.worst < 5e-3, name + ": card and processor agree (16-bit)", { worst: f3(b.worst) }); }
    }
    // Drag of the ball against the textbook. The error shrinks with the size of a cell, so two grids point at the limit.
    const c48 = await measure(D, "ball", { n: 48, Re: 100, heights: 3.5 }), c64 = await measure(D, "ball", { n: 64, Re: 100, heights: 3.5 }), c80 = await measure(D, "ball", { n: 80, Re: 100, heights: 3 });
    const limit = c80.cd + (c80.cd - c48.cd) * (1 / c80.D) / (1 / c48.D - 1 / c80.D);
    test(c48.cd > c64.cd && c64.cd > c80.cd && Math.abs(limit / 1.09 - 1) < 0.12, "ball, Re 100: drag closes in on the textbook 1.09", { n48: f3(c48.cd), n64: f3(c64.cd), n80: f3(c80.cd), limit: f3(limit) });
    info.speed = f3(c64.mlups);

    // Every shape in the strongest wind and the thinnest air the page allows: the flow must not blow up.
    for (const n of [48, 64]) for (const name of names) {
      const r = await measure(D, name, { n, nu: 1e-5 * n, u0: 0.09, heights: 4 });
      // the geese are small for the grid and their frontal area is tiny, so their coefficient is high by nature
      test(r.cd > 0.2 && r.cd < (name === "geese" ? 2.6 : 1.8) && r.peak < (name === "geese" ? 2.8 : 2.2), name + ", n = " + n + ": calm in the strongest wind", { cd: f3(r.cd), cl: f3(r.cl), side: f3(r.cz), peak: f3(r.peak) });
      info[name + n] = r.cd;
    }
    for (const [name, o] of [["wing", { pitch: 25 }], ["wing", { pitch: -25 }], ["car", { yaw: 90 }], ["racer", { yaw: 180 }], ["cow", { yaw: 45 }], ["cube", { pitch: 25, yaw: 30 }], ["geese", { pitch: 25 }], ["geese", { yaw: 90 }]]) {
      const r = await measure(D, name, { n: 48, nu: 48e-5, u0: 0.09, heights: 4, ...o });
      test(r.cd > 0.2 && r.cd < 2.6 && r.peak < 3.5, name + " " + JSON.stringify(o) + ": calm when turned", { cd: f3(r.cd), cl: f3(r.cl), side: f3(r.cz), peak: f3(r.peak) });
    }
    const lift = []; for (const pitch of [0, 6, 12]) lift.push((await measure(D, "wing", { n: 64, nu: 128e-5, heights: 3, pitch })).cl);
    test(lift[0] < lift[1] && lift[1] < lift[2], "wing: lift grows with the angle (0, 6, 12 degrees)", lift.map(f3));

    // The shape is turned while the wind blows: no jump, no blow-up.
    {
      const a = setup("car", 48, 0, 0), S = await T.createGpu(D.dev, a.g, D.half), peak = [];
      S.setFlow(0.08, 48e-5); S.setShape(a.built, true);
      const calm = D.dev.createCommandEncoder(); S.advance(calm, 1500); D.dev.queue.submit([calm.finish()]);
      for (let yaw = 0; yaw <= 60; yaw += 3) {
        S.setShape(setup("car", 48, 0, yaw).built, false);
        const enc = D.dev.createCommandEncoder(); S.advance(enc, 30); const read = S.measure(enc); D.dev.queue.submit([enc.finish()]);
        peak.push(Math.max(...(await read()).map(Math.abs)));
      }
      S.destroy();
      test(peak.every((v) => v < 4), "car turned in the wind: the air follows", { peak: f3(Math.max(...peak)) });
    }
    test(!T.gpuError, "no complaints from the card", { error: T.gpuError || "none" });
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s, speed at n = 64: " + info.speed + " million cells a second");
    return failed;
  }
  const btn = document.getElementById("start");
  async function go() {
    if (btn) btn.disabled = true;
    out.textContent = "";
    const say = (line) => { out.textContent += line + "\n"; console.log(line); };
    try { if (!navigator.gpu) throw new Error("this browser has no WebGPU"); await all(say); } catch (e) { say("FAIL  " + (e.stack || e)); }
    console.log("END"); if (btn) btn.disabled = false;
  }
  if (btn) btn.addEventListener("click", go);
  if (location.hash === "#auto") go();                     // for a run from the command line, the lines go to the console
  window.verify3d = { T, device, measure, compare, setup, go };
})();
