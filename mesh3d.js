/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the fine picture of a shape, made beside the page.

   A web worker. The page draws a plain picture at once and asks
   for the fine one here (refine() in view3d.js), so that the wind
   never stops for the second it takes. The first message names the
   files to load, with the same numbers the page has loaded them by.
   ============================================================ */
"use strict";

let ready = false;
self.onmessage = ({ data: { files, id, shape } }) => {
  if (!ready) { importScripts(...files); ready = true; }
  const { data, index, count, who } = self.WindTunnel3D.portrait(shape);
  self.postMessage({ id, data, index, count, who }, [data.buffer, index.buffer, ...(who ? [who.buffer] : [])]);
};
