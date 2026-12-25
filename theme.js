/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Runs in <head>, before the first paint, so the page never flashes in the wrong theme. */
"use strict";

(function () {
  let saved = null;
  try { saved = localStorage.getItem("gt.tunnel.theme"); } catch { /* storage may be blocked */ }
  const light = saved === "light";
  document.documentElement.dataset.theme = light ? "light" : "dark";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = light ? "#f3f6fb" : "#0a0e16";
})();
