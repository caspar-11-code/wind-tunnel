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

Keyboard: `Space` pause, `D` draw, `E` erase, `M` move (then the arrow keys, with
`Shift` in bigger steps), `R` restart the flow.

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

It is **2D** and **low speed** (incompressible, so no shock waves), has **no
turbulence model** (the smallest eddies are not resolved), and the forces are
**estimates**. Use it to build intuition, not to certify anything.

## Files

| File | What it does |
| --- | --- |
| `sim.js` | the solver and the ready-made shapes, no drawing |
| `app.js` | the picture (colour, smoke, arrows), controls, quiz and academy |
| `i18n.js` | every text in English and Polish |
| `theme.js` | sets the dark or light theme before the page is drawn |
| `styles.css` | layout and both themes |
| `tools/verify-quiz.js` | runs every quiz case through the solver and checks its answer |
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

## License

Made by Kacper (KWH), copyright 2026. License: [PolyForm Noncommercial 1.0.0](LICENSE).

You may use, change and share this project for any noncommercial purpose. Every copy you pass on has to come with the license
and with the `Required Notice` line that says who made it. Commercial use needs a license from the author:
[write to me](https://gamestheory.org/meczydupek/en/#contact) or open an issue here.
