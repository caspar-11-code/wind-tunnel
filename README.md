# Wind Tunnel

**[tunnel.gamestheory.org](https://tunnel.gamestheory.org)**

[![Wind Tunnel: a wing in real airflow, with drag and lift arrows](og-image.jpg)](https://tunnel.gamestheory.org)

A tiny wind tunnel that runs in your browser. Draw any 2D shape, or drop in a
cylinder, a wing, a plate or an ellipse, and watch real airflow bend around it:
smoke lines, wake, flow separation and vortex shedding. Live readings show the
Reynolds number, drag, lift and the kind of flow.

Plain HTML, CSS and JavaScript. No dependencies, no build step, no accounts, no
tracking, strict Content-Security-Policy. English and Polish, dark and light
theme. Part of [gamestheory.org](https://gamestheory.org).

## What is inside

- **Sandbox**: draw, erase, change the wind, the viscosity and the angle of
  attack. Colour the air by speed, rotation or pressure. Move the shape while the
  wind blows: drag it, tap the four arrows around it or use the arrow keys.
- **Guess the flow**: 42 cases, six a round, from a humming wire and a kite to
  cyclists riding in line. You predict, then the tunnel shows who was right. No
  question comes back until you have seen them all.
- **Academy**: 15 short tasks in five chapters, from the Reynolds number to a
  wing of your own design.
- **3D** (beta): a ball, a cube, a wing, a car, a racing car or a cow in a whole
  tunnel of air. Look around with a finger or the mouse, slide a coloured slice
  through the air, turn the shape to the wind. It runs on the graphics card and
  needs a browser with WebGPU. Without it the other tabs work as usual.

Keyboard: `Space` pause, `D` draw, `E` erase, `M` move (then the arrow keys, with
`Shift` in bigger steps), `R` restart the flow. In 3D: arrow keys look around, `+`
and `-` zoom, `0` brings the view back.

## The physics

The flow is computed with a **Lattice Boltzmann** solver (D2Q9, single
relaxation time, BGK). At low speed this recovers the **incompressible
Navier-Stokes equations**, so the streamlines, the wake and the vortex street
come out of the calculation. Nothing is a scripted animation.

- Solid cells use half-way **bounce-back** (no-slip walls).
- The inlet, top and bottom are driven at the wind speed; the outlet is open
  (zero gradient).
- A shape that is being moved takes the air along (bounce-back off a moving wall).
  The speed of that wall is capped, because the model is made for slow flows.
- The force on the shape is the **surface pressure** ((rho - 1)/3) summed over
  the boundary and smoothed over time. It is shown as a *relative* reading, not
  as a certified coefficient: a small 2D grid in a finite tunnel cannot give
  textbook C_d and C_l values.

Everything is in lattice units. The number that really governs the flow, the
**Reynolds number**, is on the screen.

### Honest simplifications

The 2D tunnel is **2D** and **low speed** (incompressible, so no shock waves), has **no
turbulence model** (the smallest eddies are not resolved), and the forces are
**estimates**. Use it to build intuition, not to certify anything.

### The 3D tunnel

The same method in space (D3Q19, BGK) on the graphics card, with a simple model of
the smallest eddies (Smagorinsky, constant 0.14). The tunnel is twice as long as it
is high. The grid has 48, 64, 96 or 128 cells per height: Auto measures the card
once, picks a grid and drops to a coarser one when the picture is not smooth.

- Cars and the cow stand on a road without friction, which stands in for a road
  that moves with the wind.
- Shapes are built from soft parts that melt into each other, like clay. The grid
  and the picture come from the same description.
- Drag and lift are the momentum the air gives to the surface, per frontal area.

A coarse grid reads too much drag, and the error shrinks as the grid gets finer.
Ball at Reynolds number 100, textbook value about 1.09:

| Cells per height | 48 | 64 | 96 | 128 |
| --- | --- | --- | --- | --- |
| Drag coefficient | 1.39 | 1.32 | 1.27 | 1.25 |

The Reynolds number reaches a few thousand. A real car has millions. So the 3D
tunnel compares shapes and does not predict the drag of a real car.

## Files

| File | What it does |
| --- | --- |
| `sim.js` | the solver and the ready-made shapes, no drawing |
| `app.js` | the picture (colour, smoke, arrows), controls, quiz and academy |
| `sim3d.js` | the 3D solver (WebGPU, with a small twin on the processor for tests) and the 3D shapes |
| `view3d.js` | the 3D picture, camera, controls and choice of the grid; loaded with `sim3d.js` when the tab is opened |
| `i18n.js` | every text in English and Polish |
| `theme.js` | sets the dark or light theme before the page is drawn |
| `styles.css` | layout and both themes |
| `tools/verify-quiz.js` | runs every quiz case through the solver and checks its answer |
| `tools/verify-3d.js` | checks the 3D solver and shapes on the processor |
| `tools/verify-3d.html` | checks the 3D solver on the graphics card, against the processor and for drag and lift |
| `tools/verify-ui.js` | uses the page like a visitor: layout, mouse, touch, keys, the 3D tab |
| `tools/bench-3d/` | the early speed test that decided whether 3D makes sense |
| `404.html` | the page for addresses that do not exist, with its own `404.css` and `404.js` |

## Run locally

Any static server works, for example:

```
npx serve .
```

After a change in the solver or in the quiz cases, check that every answer still
holds (about a minute, needs Node):

```
node tools/verify-quiz.js
```

After a change in the 3D tunnel run these two (under a minute each), and open
`tools/verify-3d.html` from the local server in a browser with WebGPU:

```
node tools/verify-3d.js
node tools/verify-ui.js
```

`verify-ui.js` also checks the layout of the whole page, so it is worth running after
any change of the look. It needs Node 22 and Chrome.

## License

Made by Kacper (KWH), copyright 2026. License: [PolyForm Noncommercial 1.0.0](LICENSE).

You may use, change and share this project for any noncommercial purpose. Every copy you pass on has to come with the license
and with the `Required Notice` line that says who made it. Commercial use needs a license from the author:
[write to me](https://gamestheory.org/meczydupek/en/#contact) or open an issue here.
