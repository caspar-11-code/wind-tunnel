/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the diploma of the course.
   Drawn on a canvas in the visitor's browser and saved as a PNG
   the size of an A4 sheet lying on its side. Nothing is sent
   anywhere and the name is not kept.

   The picture at the top is not an ornament: these are the lines
   of the air around a wing, computed from Joukowski's formula,
   the colour is the speed.
   ============================================================ */
"use strict";

(function (root) {
  const W = 1754, H = 1240, EDGE = 84, BAND = 500;
  const INK = "#101b2d", DIM = "#45556d", FAINT = "#5d6d85", LINE = "#c3cede", ACCENT = "#1d5fe0", PAPER = "#ffffff";

  /* ---- the air around a wing: a circle with the wind and a whirl around it, bent into a wing by z + 1/z ---- */
  const ANGLE = 9 * Math.PI / 180, CX = -0.09, CY = 0.1, R = Math.hypot(1 - CX, CY), WHIRL = 2 * R * Math.sin(ANGLE + Math.asin(CY / R));       // so strong that the air leaves the sharp end smoothly
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], inv = (a) => { const d = a[0] * a[0] + a[1] * a[1]; return [a[0] / d, -a[1] / d]; };
  const wing = (p) => { const i = inv(p); return [p[0] + i[0], p[1] + i[1]]; };
  // the speed on the plane of the circle, and how fast the air is at the wing itself
  function wind(p) {
    const q = [p[0] - CX, p[1] - CY], i = inv(q), i2 = mul(i, i), c = Math.cos(ANGLE), s = Math.sin(ANGLE), f = mul([c, s], i2);
    return [c - R * R * f[0] - WHIRL * i[1], -(-s - R * R * f[1] + WHIRL * i[0])];       // the two parts of the speed: of dW/dz with its second part turned over
  }
  const quick = (p, v) => { const i2 = mul(inv(p), inv(p)), d = Math.hypot(1 - i2[0], -i2[1]); return d > 0.02 ? Math.hypot(v[0], v[1]) / d : 1; };
  const LINES = [];
  function air() {
    if (LINES.length) return LINES;
    const c = Math.cos(ANGLE), s = Math.sin(ANGLE);
    for (let k = -17; k <= 17; k++) {
      const off = k * 0.235; let p = [-7.5 * c - off * s, -7.5 * s + off * c];
      const line = [];
      for (let n = 0; n < 1700; n++) {
        const v = wind(p), len = Math.hypot(v[0], v[1]) || 1e-6, step = 0.0125 / len, m = [p[0] + v[0] * step / 2, p[1] + v[1] * step / 2], u = wind(m), ul = Math.hypot(u[0], u[1]) || 1e-6;
        if (n % 6 === 0) line.push([...wing(p), quick(p, v)]);
        p = [p[0] + u[0] / ul * 0.0125, p[1] + u[1] / ul * 0.0125];
        if (Math.hypot(p[0] - CX, p[1] - CY) < R * 0.999) break;
      }
      LINES.push(line);
    }
    return LINES;
  }
  const mix = (a, b, t) => "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",") + ")";
  const tint = (v) => (v < 1 ? mix([150, 165, 188], [29, 95, 224], Math.max(0, (v - 0.55) / 0.45)) : mix([29, 95, 224], [221, 130, 16], Math.min(1, (v - 1) / 0.75)));

  function picture(ctx) {
    ctx.save();
    ctx.beginPath(); ctx.rect(EDGE - 34, EDGE - 34, W - 2 * EDGE + 68, BAND); ctx.clip();
    const c = Math.cos(-ANGLE), s = Math.sin(-ANGLE), k = 176, x0 = W * 0.67, y0 = EDGE + 232, at = ([x, y]) => [x0 + (x * c - y * s) * k, y0 - (x * s + y * c) * k];       // the wing with its nose up, the wind level
    ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const line of air()) for (let n = 1; n < line.length; n++) {
      const a = at(line[n - 1]), b = at(line[n]); if (b[0] < 0 || a[0] > W) continue;
      ctx.strokeStyle = tint(line[n][2]); ctx.globalAlpha = 0.72; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // it fades into the paper on the left, where the title stands, and below
    for (const [x1, y1, x2, y2, far] of [[EDGE - 34, 0, W * 0.56, 0, 0.7], [0, EDGE - 34 + BAND, 0, EDGE + BAND - 220, 0]]) {
      const g = ctx.createLinearGradient(x1, y1, x2, y2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(far, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = INK; ctx.beginPath();
    for (let n = 0; n <= 240; n++) { const t = 2 * Math.PI * n / 240; ctx[n ? "lineTo" : "moveTo"](...at(wing([CX + R * Math.cos(t), CY + R * Math.sin(t)]))); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // say: { top, title, of, what, score, done, day, topics, note, site, font }, all in the visitor's language
  function draw(canvas, name, say) {
    const ctx = canvas.getContext("2d"), font = (weight, size) => { ctx.font = weight + " " + size + "px " + say.font; };
    const fit = (text, weight, size, wide) => { do { font(weight, size); size -= 2; } while (ctx.measureText(text).width > wide && size > 20); };
    const write = (text, x, y, color) => { ctx.fillStyle = color; ctx.fillText(text, x, y); };
    // one text in as many lines as it needs; gives back where the next one would stand
    const block = (text, x, y, wide, tall, color) => {
      let line = "";
      for (const w of text.split(" ")) { const longer = line ? line + " " + w : w; if (line && ctx.measureText(longer).width > wide) { write(line, x, y, color); y += tall; line = w; } else line = longer; }
      write(line, x, y, color); return y + tall;
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    picture(ctx);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(EDGE - 34, EDGE - 34, W - 2 * EDGE + 68, H - 2 * EDGE + 68);

    const x = EDGE + 26, wide = W - 2 * x;
    font(700, 30); write(say.top, x, EDGE + 62, ACCENT);
    font(700, 118); write(say.title, x - 5, EDGE + 190, INK);
    font(500, 31); block(say.what, x, EDGE + 260, wide * 0.37, 43, DIM);

    font(600, 28); write(say.of, x, 620, FAINT);
    if (name) { fit(name, 700, 84, wide); write(name, x - 3, 716, INK); }
    ctx.fillStyle = LINE; ctx.fillRect(x, 744, wide, 2);

    const col = wide / 3;
    [say.score, say.done, [say.day[0], say.day[1]]].forEach(([small, large], k) => { font(600, 26); write(small, x + k * col, 810, FAINT); fit(large, 700, 42, col - 40); write(large, x + k * col, 862, INK); });
    font(500, 27); const y = block(say.topics, x, 942, wide, 40, DIM);
    font(500, 24); write(say.note, x, Math.max(y + 24, H - EDGE - 26), FAINT);
    ctx.textAlign = "right"; font(650, 26); write(say.site, W - x, Math.max(y + 24, H - EDGE - 26), ACCENT);
  }

  root.WindTunnelDiploma = { draw, W, H };
})(window);
