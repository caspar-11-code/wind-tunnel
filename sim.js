/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: physics core (no DOM).
   Lattice-Boltzmann D2Q9, single-relaxation-time (BGK).
   Recovers incompressible Navier-Stokes in the low-Mach limit.

   Runs in the browser (window.WindTunnelSim) and in Node
   (module.exports) so the exact shipping code can be unit-tested
   headlessly.
   ============================================================ */
"use strict";

(function (root) {
  // dirs: 0 rest, 1 E, 2 N(+y up), 3 W, 4 S, 5 NE, 6 NW, 7 SW, 8 SE
  const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
  const EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
  const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
  const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
  const FINE = 0.01199;                                       // just under the smallest viscosity of the sliders, see collideFine()
  const LES = 18 * Math.SQRT2 * 0.14 * 0.14;                  // Smagorinsky's constant 0.14, as in sim3d.js
  const VMAX = 0.4;                                           // cells a step; sound goes at 0.58

  function nacaThickness(xc) {
    const tk = 0.14; // 14% chord, a touch thick so it rasterises cleanly
    return 5 * tk * (0.2969 * Math.sqrt(xc) - 0.1260 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1015 * xc * xc * xc * xc);
  }
  function nacaCamber(xc) {
    const m = 0.02, p = 0.4;
    if (xc < p) return m / (p * p) * (2 * p * xc - xc * xc);
    return m / ((1 - p) * (1 - p)) * ((1 - 2 * p) + 2 * p * xc - xc * xc);
  }

  // Only the Reynolds number decides what a flow looks like, so a wind too quick for the grid is the same picture as a slower
  // one in thinner air. wind, nu: what the sliders say, in units of the grid. Back: what the grid can really carry, with the
  // same Reynolds number. Inside the ordinary sliders nothing changes, to the last bit.
  const THICK = 0.6;                                          // a thicker fluid slips along the walls of the grid
  function lattice(wind, nu, most) {
    let k = 1;
    if (wind > most + 1e-9) k = most / wind;
    if (nu * k > THICK) k = THICK / nu;
    return k === 1 ? [wind, nu] : [wind * k, nu * k];
  }

  function createSim(nx, ny) {
    const N = nx * ny;
    const f = [], ftmp = [];
    for (let d = 0; d < 9; d++) { f[d] = new Float32Array(N); ftmp[d] = new Float32Array(N); }
    const rho = new Float32Array(N);
    const ux = new Float32Array(N);
    const uy = new Float32Array(N);
    const barrier = new Uint8Array(N);
    let stale = false;   // the solid changed since rebuildBarrierMeta()

    const S = {
      nx, ny, N, f, ftmp, rho, ux, uy, barrier,
      EX, EY, W, OPP,
      u0: 0.064, nu: 0.061, omega: 1 / (3 * 0.061 + 0.5),
      Fx: 0, Fy: 0,
      boundaryLinks: [],
      bbox: null,
      hasShape: false,
      warmup: 0,
      wall: null,        // { x, y, rest }: the solid is being slid at this speed (cells per step)
    };

    function idx(x, y) { return x + y * nx; }

    function setEquil(i, vx, vy, r) {
      const usq = vx * vx + vy * vy;
      for (let d = 0; d < 9; d++) {
        const eu = EX[d] * vx + EY[d] * vy;
        f[d][i] = W[d] * r * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * usq);
      }
    }
    S.setEquil = setEquil;

    S.setParams = function (u0, nu) {
      S.u0 = u0; S.nu = nu; S.omega = 1 / (3 * nu + 0.5);
    };

    // The same for any wind and any viscosity (expert mode). In very thin air a shape that fills half of the tunnel squeezes
    // the wind to seven times its speed, so there the wind takes smaller steps: 0.06 held in every case of verify-wide.js.
    S.setAir = function (wind, nu) {
      let to = lattice(wind, nu, 0.09);
      if (to[1] < FINE) to = lattice(wind, nu, 0.06);
      const k = to[0] / S.u0;
      S.setParams(to[0], to[1]);
      if (k !== 1) scaleFlow(k);
    };
    // Another wind: all the air in the tunnel takes it at once, as in a real tunnel, where the pressure runs through with the speed
    // of sound. If the new wind only came in at the inlet, the old one would leave its mark for good (the outlet holds no pressure of
    // its own): after a move of the slider the drag stayed up to a quarter too small or a half too large, until the restart.
    S.scaleFlow = scaleFlow;
    function scaleFlow(k) {
      for (let i = 0; i < N; i++) if (!barrier[i]) { rho[i] = 1 + (rho[i] - 1) * k * k; ux[i] *= k; uy[i] *= k; setEquil(i, ux[i], uy[i], rho[i]); }
      S.Fx *= k * k; S.Fy *= k * k;
    }

    S.resetFlow = function () {
      const u0 = S.u0;
      for (let i = 0; i < N; i++) {
        rho[i] = 1; uy[i] = 0;
        if (barrier[i]) { for (let d = 0; d < 9; d++) f[d][i] = 0; ux[i] = 0; }
        else { setEquil(i, u0, 0, 1); ux[i] = u0; }
      }
      S.Fx = 0; S.Fy = 0; S.warmup = 0;
    };

    S.setBoundaries = function () {
      const u0 = S.u0;
      for (let y = 0; y < ny; y++) {
        const iL = idx(0, y);
        setEquil(iL, u0, 0, 1); rho[iL] = 1; ux[iL] = u0; uy[iL] = 0;
      }
      for (let x = 0; x < nx; x++) {
        const iB = idx(x, 0), iT = idx(x, ny - 1);
        setEquil(iB, u0, 0, 1); rho[iB] = 1; ux[iB] = u0; uy[iB] = 0;
        setEquil(iT, u0, 0, 1); rho[iT] = 1; ux[iT] = u0; uy[iT] = 0;
      }
      for (let y = 0; y < ny; y++) {
        const iR = idx(nx - 1, y), iN = idx(nx - 2, y);
        for (let d = 0; d < 9; d++) f[d][iR] = f[d][iN];
        rho[iR] = rho[iN]; ux[iR] = ux[iN]; uy[iR] = uy[iN];
      }
    };

    // Below the viscosity of the ordinary sliders (expert mode only) the grid is too coarse for the smallest eddies and the
    // plain method blows up. There the eddies too small to see get a viscosity of their own (Smagorinsky, as in the 3D tunnel).
    // A separate function, so that everything else stays bit for bit what the quiz and the academy were checked with.
    function collideFine() {
      const tau = 1 / S.omega, tt = tau * tau;
      const [f0, f1, f2, f3, f4, f5, f6, f7, f8] = f, w0 = W[0], w1 = W[1], w5 = W[5];
      for (let y = 1; y < ny - 1; y++) {
        for (let i = 1 + y * nx, end = i + nx - 2; i < end; i++) {
          if (barrier[i]) continue;
          const a0 = f0[i], a1 = f1[i], a2 = f2[i], a3 = f3[i], a4 = f4[i], a5 = f5[i], a6 = f6[i], a7 = f7[i], a8 = f8[i];
          const r = a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7 + a8, ir = 1 / r;
          let vx = (a1 + a5 + a8 - a3 - a6 - a7) * ir, vy = (a2 + a5 + a6 - a4 - a7 - a8) * ir;
          const v2 = vx * vx + vy * vy;
          if (v2 > VMAX * VMAX) { const k = VMAX / Math.sqrt(v2); vx *= k; vy *= k; }      // a squeeze through a narrow gap, as in sim3d.js
          rho[i] = r; ux[i] = vx; uy[i] = vy;
          const xx = vx * vx, yy = vy * vy, c = 1 - 1.5 * (xx + yy), ra = w1 * r, rb = w5 * r, p = vx + vy, q = vx - vy;
          const xe = ra * (c + 4.5 * xx), xo = 3 * ra * vx, ye = ra * (c + 4.5 * yy), yo = 3 * ra * vy;
          const pe = rb * (c + 4.5 * p * p), po = 3 * rb * p, qe = rb * (c + 4.5 * q * q), qo = 3 * rb * q;
          // the distance from balance; its second moment says how strongly the air is sheared here
          const n1 = xe + xo - a1, n3 = xe - xo - a3, n2 = ye + yo - a2, n4 = ye - yo - a4, n5 = pe + po - a5, n7 = pe - po - a7, n8 = qe + qo - a8, n6 = qe - qo - a6;
          const up = n5 + n7, down = n6 + n8, slant = up + down, sx = n1 + n3 + slant, sy = n2 + n4 + slant, sxy = up - down;
          const om = 2 / (tau + Math.sqrt(tt + LES * Math.sqrt(sx * sx + sy * sy + 2 * sxy * sxy) * ir));
          f0[i] = a0 + om * (w0 * r * c - a0); f1[i] = a1 + om * n1; f2[i] = a2 + om * n2; f3[i] = a3 + om * n3; f4[i] = a4 + om * n4;
          f5[i] = a5 + om * n5; f6[i] = a6 + om * n6; f7[i] = a7 + om * n7; f8[i] = a8 + om * n8;
        }
      }
    }

    S.collide = function () {
      if (stale) S.rebuildBarrierMeta();
      if (S.nu < FINE) return collideFine();
      const omega = S.omega;
      const f0 = f[0], f1 = f[1], f2 = f[2], f3 = f[3], f4 = f[4],
        f5 = f[5], f6 = f[6], f7 = f[7], f8 = f[8];
      const w0 = W[0], w1 = W[1], w5 = W[5];       // rest, straight, diagonal
      for (let y = 1; y < ny - 1; y++) {
        for (let i = 1 + y * nx, end = i + nx - 2; i < end; i++) {
          if (barrier[i]) continue;
          const a0 = f0[i], a1 = f1[i], a2 = f2[i], a3 = f3[i], a4 = f4[i],
            a5 = f5[i], a6 = f6[i], a7 = f7[i], a8 = f8[i];
          const r = a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7 + a8;
          const vx = (a1 + a5 + a8 - a3 - a6 - a7) / r;
          const vy = (a2 + a5 + a6 - a4 - a7 - a8) / r;
          rho[i] = r; ux[i] = vx; uy[i] = vy;
          const usq = 1.5 * (vx * vx + vy * vy);
          // Opposite directions share their terms. The order of the operations is kept on purpose:
          // it gives bit-for-bit the results the quiz answers and level goals were checked with.
          const ra = w1 * r, rb = w5 * r, p = vx + vy, q = vx - vy;
          const x1 = 3 * vx, x2 = 4.5 * vx * vx, y1 = 3 * vy, y2 = 4.5 * vy * vy;
          const p1 = 3 * p, p2 = 4.5 * p * p, q1 = 3 * q, q2 = 4.5 * q * q;
          f0[i] = a0 + omega * (w0 * r * (1 - usq) - a0);
          f1[i] = a1 + omega * (ra * (1 + x1 + x2 - usq) - a1);
          f2[i] = a2 + omega * (ra * (1 + y1 + y2 - usq) - a2);
          f3[i] = a3 + omega * (ra * (1 - x1 + x2 - usq) - a3);
          f4[i] = a4 + omega * (ra * (1 - y1 + y2 - usq) - a4);
          f5[i] = a5 + omega * (rb * (1 + p1 + p2 - usq) - a5);
          f6[i] = a6 + omega * (rb * (1 - q1 + q2 - usq) - a6);
          f7[i] = a7 + omega * (rb * (1 - p1 + p2 - usq) - a7);
          f8[i] = a8 + omega * (rb * (1 + q1 + q2 - usq) - a8);
        }
      }
    };

    // Every direction moves by one fixed offset, so whole blocks are copied at once. Air that
    // would run into the solid bounces back instead (boundaryLinks), then the two buffers swap.
    // The outer frame needs no care here: setBoundaries() rewrites it before every step.
    S.stream = function () {
      const from = nx + 1, to = (ny - 1) * nx - 1;
      for (let d = 0; d < 9; d++) {
        const shift = EX[d] + EY[d] * nx;
        ftmp[d].set(f[d].subarray(from - shift, to - shift), from);
      }
      const links = S.boundaryLinks, wall = S.wall;
      for (let k = 0; k < links.length; k++) {
        const i = links[k].i, d = links[k].d;
        ftmp[OPP[d]][i] = f[d][i];
        // a wall in motion takes the air along (bounce-back off a moving wall)
        if (wall && !(wall.rest && wall.rest[i + EX[d] + EY[d] * nx])) ftmp[OPP[d]][i] -= 6 * W[d] * rho[i] * (EX[d] * wall.x + EY[d] * wall.y);
      }
      for (let d = 0; d < 9; d++) { const old = f[d]; f[d] = ftmp[d]; ftmp[d] = old; }
    };

    S.step = function () { S.setBoundaries(); S.collide(); S.stream(); };

    // Force on the shape by integrating SURFACE PRESSURE over the solid
    // boundary. In lattice units p = cs^2 * rho = rho/3; we use gauge
    // pressure (rho-1)/3. Pressure drag dominates for bluff bodies and,
    // unlike the raw momentum-exchange (which mixes in staircase shear
    // noise), it reproduces the correct ordering bluff >> streamlined and
    // the correct lift sign. Reported as an exponential moving average so
    // the number is steady even while vortices shed.
    S.computeForces = function () {
      let fx = 0, fy = 0;
      const links = S.boundaryLinks;
      for (let k = 0; k < links.length; k++) {
        const i = links[k].i, d = links[k].d;
        const p = (rho[i] - 1) / 3;
        fx += p * EX[d];
        fy += p * EY[d];
      }
      const a = 0.06;
      S.Fx += a * (fx - S.Fx);
      S.Fy += a * (fy - S.Fy);
    };

    S.rebuildBarrierMeta = function () {
      stale = false;
      const links = [];
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, any = false;
      for (let y = 1; y < ny - 1; y++) {
        for (let x = 1; x < nx - 1; x++) {
          if (!barrier[x + y * nx]) continue;
          any = true;
          if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y;
        }
      }
      for (let y = 1; y < ny - 1; y++) {
        for (let x = 1; x < nx - 1; x++) {
          const i = x + y * nx;
          if (barrier[i]) continue;
          for (let d = 1; d < 9; d++) {
            const nxp = x + EX[d], nyp = y + EY[d];
            if (nxp < 0 || nxp >= nx || nyp < 0 || nyp >= ny) continue;
            if (barrier[nxp + nyp * nx]) links.push({ i, d });
          }
        }
      }
      S.boundaryLinks = links;
      S.hasShape = any;
      S.bbox = any ? { minx, maxx, miny, maxy } : null;
      if (!any) { S.Fx = 0; S.Fy = 0; }
    };

    S.charLength = function () { return S.bbox ? (S.bbox.maxy - S.bbox.miny + 1) : 0; };

    S.setCell = function (i, solid) {
      stale = true;
      if (solid) {
        if (!barrier[i]) { barrier[i] = 1; for (let d = 0; d < 9; d++) f[d][i] = 0; rho[i] = 1; ux[i] = 0; uy[i] = 0; }
      } else {
        if (barrier[i]) { barrier[i] = 0; setEquil(i, S.u0, 0, 1); rho[i] = 1; ux[i] = S.u0; uy[i] = 0; }
      }
    };

    S.clearShape = function () {
      for (let i = 0; i < N; i++) if (barrier[i]) S.setCell(i, false);
      S.rebuildBarrierMeta();
    };

    // build a preset mask and diff it onto the grid (preserving surrounding flow)
    // Rasterise one shape into `mask` centred at (cx,cy). Shared by the
    // single-shape preset and the two-shape (drag comparison) stamp.
    // How long a ready shape is, in cells: the cylinder across, the plate from end to end, the ellipse and the wing along the wind.
    S.lengthOf = function (shape, sc = 1) {
      return shape === "circle" ? 2 * Math.max(5, Math.round(ny * 0.11 * sc)) + 1 : shape === "square" ? Math.max(9, Math.round(ny * 0.22 * sc))
        : shape === "ellipse" ? 2 * Math.max(12, Math.round(ny * 0.26 * sc)) : Math.max(22, Math.round(nx * 0.22 * sc));
    };
    function fillMask(mask, shape, aoaDeg, cx, cy, scale) {
      const sc = scale || 1;
      const alpha = (aoaDeg) * Math.PI / 180; // +AoA -> nose up -> lift up (screen y is up)
      const ca = Math.cos(alpha), sa = Math.sin(alpha);
      if (shape === "circle") {
        const R = Math.max(5, Math.round(ny * 0.11 * sc));
        for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= R * R) mask[x + y * nx] = 1;
        }
      } else if (shape === "square") {
        const H = Math.max(9, Math.round(ny * 0.22 * sc)), Tk = Math.max(2, Math.round(ny * 0.03 * sc));
        for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
          const dx = x - cx, dy = y - cy;
          const xr = dx * ca - dy * sa, yr = dx * sa + dy * ca;
          if (Math.abs(xr) <= Tk && Math.abs(yr) <= H / 2) mask[x + y * nx] = 1;
        }
      } else if (shape === "ellipse") {
        const A = Math.max(12, Math.round(ny * 0.26 * sc)), B = Math.max(5, Math.round(ny * 0.10 * sc));
        for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
          const dx = x - cx, dy = y - cy;
          const xr = dx * ca - dy * sa, yr = dx * sa + dy * ca;
          if ((xr * xr) / (A * A) + (yr * yr) / (B * B) <= 1) mask[x + y * nx] = 1;
        }
      } else if (shape === "airfoil") {
        const Lc = Math.max(22, Math.round(nx * 0.22 * sc));
        const leX = cx - Lc * 0.5, leY = cy;
        for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
          const dx = x - leX, dy = y - leY;
          const xr = dx * ca - dy * sa, yr = dx * sa + dy * ca;
          const xc2 = xr / Lc;
          if (xc2 < 0 || xc2 > 1) continue;
          const yt = nacaThickness(xc2) * Lc;
          const yc = nacaCamber(xc2) * Lc;
          if (yr >= yc - yt && yr <= yc + yt) mask[x + y * nx] = 1;
        }
      }
    }
    function applyMask(mask) {
      for (let i = 0; i < N; i++) {
        if (mask[i] && !barrier[i]) S.setCell(i, true);
        else if (!mask[i] && barrier[i]) S.setCell(i, false);
      }
      S.rebuildBarrierMeta();
      S.kick();
    }

    S.stampPreset = function (shape, aoaDeg, cx, cy) {     // cx, cy: a cell; left out = the usual place
      const mask = new Uint8Array(N);
      fillMask(mask, shape, aoaDeg, cx === undefined ? Math.round(nx * 0.34) : cx, cy === undefined ? Math.round(ny * 0.5) : cy, 1);
      applyMask(mask);
    };

    // Slides solid cells to a new place while the wind keeps blowing: `cells` (indices) go by (dx, dy), solid cells
    // marked in `rest` stay. The air left behind takes over the state of its neighbours, so no gap or streak shows.
    // Returns the indices of the moved cells.
    const tag = new Uint8Array(N);
    S.slide = function (cells, dx, dy, rest) {
      const by = dx + dy * nx, to = cells.map((i) => i + by);
      for (const i of to) tag[i] = 1;
      let left = [];
      for (const i of cells) if (!tag[i] && !(rest && rest[i])) left.push(i);
      const freed = left;
      for (const i of to) { S.setCell(i, true); tag[i] = 0; }
      while (left.length) {                                 // from the edge inwards; `left` is still solid here
        const next = [], air = [];
        for (const i of left) {
          let n = 0, r = 0, vx = 0, vy = 0;
          for (let d = 1; d < 9; d++) {
            const j = i + EX[d] + EY[d] * nx;
            if (!barrier[j]) { n++; r += rho[j]; vx += ux[j]; vy += uy[j]; }
          }
          if (n) air.push(i, vx / n, vy / n, r / n); else next.push(i);
        }
        if (!air.length) { for (const i of next) S.setCell(i, false); break; }
        for (let k = 0; k < air.length; k += 4) {
          const i = air[k];
          barrier[i] = 0; ux[i] = air[k + 1]; uy[i] = air[k + 2]; rho[i] = air[k + 3];
          setEquil(i, ux[i], uy[i], rho[i]);
        }
        left = next;
      }
      S.rebuildBarrierMeta();
      blend(freed);
      calm();
      return to;
    };
    // A solid that jumps a few cells at a time leaves thin layers of slow and fast air behind it, which would show as
    // stripes. The freed cells and the air around them are smoothed a little.
    function blend(freed) {
      const near = [], G = 3;
      for (const i of freed) {
        const x = i % nx, y = (i - x) / nx;
        for (let Y = Math.max(1, y - G); Y <= Math.min(ny - 2, y + G); Y++) for (let X = Math.max(1, x - G); X <= Math.min(nx - 2, x + G); X++) {
          const j = X + Y * nx;
          if (!tag[j] && !barrier[j]) { tag[j] = 1; near.push(j); }
        }
      }
      for (const j of near) tag[j] = 0;
      const out = new Float32Array(near.length * 3);
      for (let pass = 0; pass < 3; pass++) {
        for (let k = 0; k < near.length; k++) {
          const i = near[k];
          let n = 0, r = 0, vx = 0, vy = 0;
          for (let d = 0; d < 9; d++) {
            const j = i + EX[d] + EY[d] * nx;
            if (barrier[j]) continue;
            const c = W[d];
            n += c; r += c * rho[j]; vx += c * ux[j]; vy += c * uy[j];
          }
          out[3 * k] = r / n; out[3 * k + 1] = vx / n; out[3 * k + 2] = vy / n;
        }
        for (let k = 0; k < near.length; k++) { const i = near[k]; rho[i] = out[3 * k]; ux[i] = out[3 * k + 1]; uy[i] = out[3 * k + 2]; }
      }
      for (const i of near) setEquil(i, ux[i], uy[i], rho[i]);
    }
    // A solid moved by a hasty hand hits the air harder than this low-speed model can take. While it moves, the density
    // and the speed of the air are kept within the limits of the model: the air gets stirred, the flow never breaks.
    function calm() {
      const R = 0.12, V = 0.17, V2 = V * V;
      const f0 = f[0], f1 = f[1], f2 = f[2], f3 = f[3], f4 = f[4], f5 = f[5], f6 = f[6], f7 = f[7], f8 = f[8];
      for (let y = 1; y < ny - 1; y++) {
        for (let i = 1 + y * nx, end = i + nx - 2; i < end; i++) {
          if (barrier[i]) continue;
          const r = f0[i] + f1[i] + f2[i] + f3[i] + f4[i] + f5[i] + f6[i] + f7[i] + f8[i];
          const vx = (f1[i] + f5[i] + f8[i] - f3[i] - f6[i] - f7[i]) / r, vy = (f2[i] + f5[i] + f6[i] - f4[i] - f7[i] - f8[i]) / r;
          const v2 = vx * vx + vy * vy;
          if (r > 1 - R && r < 1 + R && v2 < V2) continue;
          const c = v2 < V2 ? 1 : V / Math.sqrt(v2);
          setEquil(i, vx * c || 0, vy * c || 0, Math.min(1 + R, Math.max(1 - R, r || 1)));
        }
      }
    }

    // Two shapes stacked vertically (a = upper, b = lower), for the
    // drag-comparison quiz. Each: { shape, aoa, cx, cy, scale } in fractions.
    S.stampTwo = function (a, b) {
      const mask = new Uint8Array(N);
      fillMask(mask, a.shape, a.aoa || 0, Math.round(nx * (a.cx || 0.34)), Math.round(ny * a.cy), a.scale || 0.82);
      fillMask(mask, b.shape, b.aoa || 0, Math.round(nx * (b.cx || 0.34)), Math.round(ny * b.cy), b.scale || 0.82);
      applyMask(mask);
    };

    // Drag (pressure) on solid cells in a y-band [y0,y1): lets the quiz
    // score two stacked shapes independently.
    S.pressureDragBand = function (y0, y1) {
      let fx = 0;
      const links = S.boundaryLinks;
      for (let k = 0; k < links.length; k++) {
        const i = links[k].i, d = links[k].d;
        const yy = (i / nx) | 0;
        if (yy < y0 || yy >= y1) continue;
        fx += ((rho[i] - 1) / 3) * EX[d];
      }
      return fx;
    };

    // A brief, localised upward puff just behind the shape. Real wakes are
    // triggered by tiny disturbances; on a perfectly symmetric grid a
    // centred bluff body can sit in an artificial symmetric state for a
    // very long time before shedding. This one-time nudge breaks that
    // symmetry so the vortex street forms promptly when the regime allows.
    S.kick = function (column) {                              // column: somewhere else than behind the shape (the gap between two bodies)
      if (!S.bbox) return;
      const cx = column || Math.min(nx - 3, S.bbox.maxx + 3);
      const cy = Math.round((S.bbox.miny + S.bbox.maxy) / 2);
      const R = 4;                                  // soft, circular, tapered, no sharp square edges
      for (let y = cy - R; y <= cy + R; y++) {
        if (y < 1 || y >= ny - 1) continue;
        for (let x = cx - R; x <= cx + R; x++) {
          if (x < 1 || x >= nx - 1) continue;
          const i = x + y * nx;
          if (barrier[i]) continue;
          const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 > R * R) continue;
          const w = Math.exp(-d2 / (R * R * 0.45));  // Gaussian falloff
          setEquil(i, ux[i] || S.u0, (uy[i] || 0) + 0.42 * S.u0 * w, rho[i] || 1);
        }
      }
    };

    S.unstable = function () {
      for (let s = 0; s < 24; s++) {
        const x = 2 + ((s * 37) % (nx - 4));
        const y = 2 + ((s * 53) % (ny - 4));
        const i = x + y * nx;
        if (barrier[i]) continue;
        const r = rho[i];
        if (!(r > 0.2 && r < 3)) return true;
        const sp = ux[i] * ux[i] + uy[i] * uy[i];
        if (!(sp < 0.25) || Number.isNaN(sp)) return true;
      }
      return false;
    };

    S.resetFlow();
    return S;
  }

  // the airfoil formulas are shared with the view, so the drawn outline matches the mask
  const api = { createSim, nacaThickness, nacaCamber, EX, EY, FINE, lattice };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelSim = api;
})(typeof window !== "undefined" ? window : this);
