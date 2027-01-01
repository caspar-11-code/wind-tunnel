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
- **Real sizes and speeds**: the car is 4.6 m long and drives at up to 130 km/h, the airliner is 39.5 m
  long. The same thing is as large in 2D as in 3D. Press the speed for km/h or m/s, press the size to see
  the same tunnel as a small model. The flow stays the same, only the numbers change. A shape of
  your own has a slider for its real length.
- **Expert mode**: a switch above the controls. Every value can be typed in, also the
  Reynolds number itself. Beside drag and lift there are the coefficient and the force. In the
  sandbox and in 3D the sliders reach much further: a wind from 0.5 to 1000 km/h (278 m/s),
  anything from real air to honey, any angle.
  With clay it opens free drawing, turning in every direction, edges and joints.
- **Something to compare with**: under the wind there is its name on the Beaufort scale. Another
  line says how many times stickier than real air the air of the tunnel is, and what drag the real
  thing has where that is well known. For the small model it says which wind, or which size, gives
  the same flow in ordinary air.
- **Guess the flow**: 42 cases, six a round, from a humming wire and a kite to
  cyclists riding in line. You predict, then the tunnel shows who was right. No
  question comes back until you have seen them all. A second deck has 12 cases in the
  3D tunnel, and the tunnel shows the measured drag beside the answer.
- **Academy**: a course in aerodynamics, step by step. Every lesson goes the same way: guess, look in
  the tunnel, read why, do a task, and keep one sentence and one use from everyday life. There is a probe that
  shows speed and pressure where you point, a bench for measuring with a chart, two tunnels to compare,
  sums to work out and shapes to draw. You hear the tone of a humming wire, rock a bridge deck, race two puffs
  of smoke over and under a wing, and design a wing that pays off. Twelve chapters (moving air, viscosity and
  the Reynolds number, drag, the wake, lift, a wing that pays off, the third dimension, propulsion, a car on the
  road, downforce, when to trust a measurement, your own project): 56 lessons, a test after each of the first
  eleven chapters and sources in every lesson. A question you got wrong comes back after one, three and seven days.
  Twenty lessons take place in the 3D tunnel and need WebGPU: a probe on a slice of air, wings and vans to measure,
  a propeller, a jet engine, rolling wheels, side wind, a racing car and its rear wing. In the last chapter you build
  three things of your own in the clay workshop (a vehicle that saves energy, a glider, a racing car) and the tunnel
  compares them with where you started. Then there is an exam of 20 questions and a diploma you can save as a picture.
  A switch on the first card turns on the real exam: no task can be skipped, the exam waits for every lesson and test, and the
  diploma gets a gold frame, a seal and a note in brackets. The progress can be cleared there too, after two questions.
- **3D** (beta): a ball, a cube, a wing, a car, a racing car, a truck, a skein of geese, a small
  plane, an airliner or a cow (a crazy one) in a whole tunnel of air. Look around with a finger or the mouse, slide a coloured slice
  through the air, turn the shape to the wind, set how many lines of smoke there are. The geese take turns in front, because the leader gets
  tired. Wheels roll and tell their part of the drag, the propeller pulls and leaves turning air behind it,
  jet engines swallow air and blow it out quicker. A switch stops them, so you can compare. It runs on the graphics card and
  needs a browser with WebGPU. Without it the other tabs work as usual.
- **Your own shapes** (in the 3D tab): start from a lump of clay or open any ready-made shape
  and remodel it. Drag a part, stretch it by its knobs, press Add and touch the clay to grow
  a new one, keep both sides alike with the mirror, undo as much as you like. A part can be a
  ball, a box, a cylinder, a cone, a wedge or a wing, and it can be turned. The wind
  blows all the time, so you see what each change does. Up to 12 shapes stay in your
  browser. A switch puts a shape on the road or into the air. Give it a name if you like.
  A link holds a whole shape with its name, and a file holds one shape or the whole list,
  so you can send or keep them without any server.
- **Edges**: touch one edge of a piece and pull it to make it round or sharp, alone, together with
  its partner on the other side, or all at once.
- **Models from files** (in the 3D tab): drop in an STL, OBJ or GLB, for example from Blender, a CAD program or
  a scanning app. Turn it in quarters, set its size, put it on the road or into the air. A mesh with holes still
  works. The file never leaves your device, and up to 8 models stay in your browser.
- **Drawing in 3D**: the camera looks straight from the side, from above or from the front, and
  you draw on the picture or choose a ready outline. The drawing is then pulled out into a body or turned around its
  middle line, like on a lathe. Expert mode adds corners put down by tapping, several outlines
  at once, holes, and points that can be moved.

Keyboard: `Space` pause, `D` draw, `E` erase, `M` move (then the arrow keys, with
`Shift` in bigger steps), `R` restart the flow. In 3D: arrow keys look around, `+`
and `-` zoom, `0` brings the view back. With the clay open: `.` and `,` choose a part, then
the arrow keys and `Page Up`, `Page Down` move it, `Tab` goes to the knobs that stretch it,
`N` adds a part, `E` opens the edges (`.` and `,` choose one, the arrows make it rounder or sharper), `Delete` takes the part away, `Ctrl`+`Z` undoes, `Escape` lets go. On the
drawing pad `Enter` makes the body, `Backspace` takes back a step, `Escape` leaves.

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
  the boundary and smoothed over time, without skin friction. The brackets show it as a
  coefficient per frontal height and as a force for one metre of width (10 cm for the small
  model), in air of 1.2 kg/m³. These are not certified numbers: a coarse
  grid and close walls read more drag than a textbook.

The solver works in lattice units. The number that really governs the flow, the
**Reynolds number**, is on the screen. Metres, km/h and newtons are a scale put on top of it
(`scale.js`), so changing the scale never changes the flow. At the real size the tunnel air is
thousands of times stickier than real air, because no grid in a browser can show eddies smaller than
a millimetre. The page says so under the viscosity. As a small model the tunnel is 10 cm high (7 cm for the 2D
tunnel on a phone) and the sliders end at 1 m/s. Questions and tasks always use that one.

### Expert mode: up to 1000 km/h

Only the Reynolds number decides what the flow looks like, so a strong wind is not a
faster wind on the grid. It is the same wind in thinner air (`lattice()` in `sim.js`),
and the readings turn it back into real units. The range ends at 1000 km/h (278 m/s), a little
above the speed of an airliner. Above 360 km/h real air starts to compress and the method does
not count that, so the page says it and no longer compares the drag with that of real things.
Beyond the speed of sound there would be shock waves, so the range does not go there.

- Below the viscosity of the sliders the 2D tunnel switches to a second collision step
  with the same model of the smallest eddies as in 3D. Inside the sliders the numbers stay
  bit for bit what they were, so every quiz answer still holds.
- The grid gets no finer. From a Reynolds number of about 100,000 the drag hardly changes
  any more, and faint stripes of the grid may show in the picture.
- Tasks and questions keep the ordinary range, the one they were checked in.

### Honest simplifications

The 2D tunnel is **2D** and **low speed** (incompressible, so no shock waves), has **no
turbulence model** within the sliders (the smallest eddies are not resolved), and the forces are
**estimates**. Use it to build intuition, not to certify anything.

### The 3D tunnel

The same method in space (D3Q19, BGK) on the graphics card, with a simple model of
the smallest eddies (Smagorinsky, constant 0.14). The tunnel is twice as long as it
is high. The grid has 48, 64, 96 or 128 cells per height: Auto measures the card
once, picks a grid and drops to a coarser one when the picture is not smooth.

- Cars, the truck and the cow stand on a road without friction, which stands in for a road
  that moves with the wind.
- A wheel is an upright disc that stands on the road. It rolls as fast as the road, by itself, also one made of clay.
  Its cells push the air along but make none.
- The propeller is a whole disc that pushes and turns the air (an actuator disc). Its pull and torque are those of a light plane in a climb.
- A jet engine swallows as much air as it blows out, twice as fast as the wind and without heat. Four cells in front of its mouth hold
  stickier air, because thin air answered with a chequerboard of quick and slow cells.
- Shapes are built from soft parts that melt into each other, like clay. The grid
  and the picture come from the same description.
- Wings and tail planes are thinner than a cell of the grid, so the air sees a thicker stand-in.
  The planes show which way the lift points, not how well a real one flies.
- The picture is made twice: a plain mesh at once, then a fine one with sharp edges between
  colours, in a web worker, so the wind does not stop for it.
- Your own shapes are made of the same clay, up to 48 parts. The picture follows the finger
  in every frame and only the part of the skin that changed is made again. The air gets the
  new shape a few times a second, and the exact one when you let go.
- A drawing becomes a table of distances once, so a body with many corners costs as much as a
  ball. It has up to 96 points in 8 outlines, and one outline inside another is a hole.
- A shape in the browser, in a link or in a file is a short text of its own format (`clay3d.js`). Old
  links have to open for ever, so `tools/clay-links.json` keeps a few for the tests. The
  browser does not send the part of an address after the `#`.
- Drag and lift are the momentum the air gives to the surface, per frontal area. The
  force in the brackets is for air of 1.2 kg/m³.
- Across a gap one cell wide between two walls the air stands still, and no air passes aslant
  where two cells touch only along an edge. Without these rules it bounced there for ever.
- Every edge of a piece of clay can have a rounding of its own, from sharp to as round as the piece allows.
- A model from a file becomes a field of distances with 256 steps per tunnel height, one for each
  grid. Whether a point is inside is decided by a vote of rays in six directions, so a mesh with holes or with
  faces turned the wrong way still makes a solid body. Walls thinner than a cell get about one cell of thickness.
  Limits: 200 MB, 3 million triangles, and above 400,000 the model is simplified. Compressed GLB (Draco, Meshopt) is not read.
- The wings of the racing car press it onto the road, on every grid. A real one is pressed down much
  harder, because its floor runs just above the asphalt, and the grid cannot show that gap.
- The force is the mean of the last two steps. In thin air it swings from step to step, on
  the coarsest grid by up to 44%.
- Several bodies at once (the geese, the pairs in the quiz) are measured one by one.
- The cow's tail, udder and tongue swing in the picture only, harder and quicker in a stronger wind, and from
  60 km/h on she wears goggles. The air sees a cow that stands still and without them, so they change neither
  the flow nor the readings.

A coarse grid reads too much drag, and the error shrinks as the grid gets finer.
Ball at Reynolds number 100, textbook value about 1.09:

| Cells per height | 48 | 64 | 96 | 128 |
| --- | --- | --- | --- | --- |
| Drag coefficient | 1.39 | 1.32 | 1.27 | 1.25 |

The sliders reach a Reynolds number of a few thousand. A real car has millions. Expert mode
lets you set that, but the smallest eddies are then only estimated. So the 3D tunnel
compares shapes and does not predict the drag of a real car.

## Files

| File | What it does |
| --- | --- |
| `sim.js` | the solver and the ready-made shapes, no drawing |
| `app.js` | the picture (colour, smoke, arrows), controls, quiz, and the stage for the lessons |
| `lab.js` | the bench of the lessons: probe, drag split into pressure and friction, one tunnel or two, measurements. No page needed |
| `lab3.js` | the same bench for the lessons in the 3D tunnel, and the shapes made for them: wings, a wheel, a propeller, an engine, vans, a rear wing, the starting shapes of the projects |
| `course.js` | the lessons without words: scene, sliders, when a task is done, a sample solution, sources, the order of the course |
| `lessons.js` | the words of the lessons, the tests and the exam in English and Polish |
| `diploma.js` | draws the diploma as a picture, in the browser, with nothing sent anywhere |
| `academy.js` | the Academy on the page: the card in five steps, bench, chart, tests, map, saved progress; loaded with the four files above when the tab is opened |
| `sim3d.js` | the 3D solver (WebGPU, with a small twin on the processor for tests) and what 3D shapes are made of |
| `shapes3d.js` | the ready-made 3D shapes, only descriptions |
| `move3d.js` | what turns and blows: finds the wheels, cuts them out for the picture, and says what wheels, propeller and engines add to the air |
| `scale.js` | real sizes and speeds of the ready shapes, in 2D and 3D, and the sums from the units of the solver and back |
| `mesh3d.js` | a web worker that makes the fine picture of a shape |
| `view3d.js` | the 3D picture, camera, controls and choice of the grid; loaded with the other 3D files when the tab is opened |
| `loose3d.js` | what moves by itself: the cow's tail, udder and tongue (about 40 points on strings, a quarter of a millisecond per frame), her goggles and the geese taking turns |
| `clay3d.js` | clay as numbers: parts, limits, mirror, the text of a shape, the skin that is made again piece by piece. No page needed, so Node tests it |
| `build3d.js` | the clay workshop: gestures, knobs, keys, bodies, single edges, the list of your own shapes, links and files |
| `model3d.js` | models from files: reads STL, OBJ and GLB, tells inside from outside, prepares the shape for every grid. The same file is a web worker, a script of the page and a Node module |
| `load3d.js` | models from files in the page: tiles, the panel (turn, size, unit, road or air), the browser's memory (IndexedDB) |
| `pad3d.js` | the drawing pad over the 3D picture: strokes, corners, ready outlines, moving points |
| `i18n.js` | every text in English and Polish |
| `theme.js` | sets the dark or light theme before the page is drawn |
| `styles.css` | layout and both themes |
| `tools/verify-quiz.js` | runs every quiz case through the solver and checks its answer |
| `tools/verify-course.js` | plays every lesson through the solver: not done at the start, done by the sample solution, and the numbers in the texts are the ones that come out. Of the 3D lessons it checks the sums and the shapes, `verify-ui.js course7` to `course12` plays them on the graphics card |
| `tools/verify-wide.js` | runs the 2D solver through the wide ranges of expert mode, from honey to 1000 km/h in water |
| `tools/verify-3d.js` | checks the 3D solver, the shapes, their real sizes and what turns and blows, on the processor |
| `tools/verify-loose.js` | checks that the dangling parts do not stretch, sink into the body, stop moving or cost much time |
| `tools/verify-clay.js` | builds at random for hundreds of steps and checks that the skin is closed, that made in pieces it is the same as made at once, that undo and the text of a shape bring back the same clay; opens the old links from `tools/clay-links.json` |
| `tools/verify-model.js` | makes STL, OBJ and GLB files of known bodies and reads them back: holes, faces turned the wrong way, thin plates, hundreds of damaged files. `tools/model-files.js` makes the files |
| `tools/verify-3d.html` | checks the 3D solver on the graphics card, against the processor and for drag and lift; with `#quiz` every 3D question and task, with `#limits` the wide ranges of expert mode, with `#forces` which way every shape is pushed (`#forces,96` for one grid), with `#moves` wheels, propeller and engines (`#moves,96,jet` for one part: `wheels`, `plane` or `jet`) |
| `tools/verify-ui.js` | uses the page like a visitor: layout, mouse, touch, keys, typing, the 3D tab, the clay, single edges, drawings, names and files, 3D models, real sizes, questions and tasks, and the whole course on a computer and a phone |
| `tools/bench-3d/` | the early speed test that decided whether 3D makes sense |
| `404.html` | the page for addresses that do not exist, with its own `404.css` and `404.js` |

## Run locally

Any static server works, for example:

```
npx serve .
```

After a change in the solver, in the quiz cases or in the lessons, check that every answer still
holds and that nothing blows up in expert mode (about a minute each, needs Node):

```
node tools/verify-quiz.js
node tools/verify-wide.js
node tools/verify-course.js
```

After a change in the 3D tunnel run these five (a minute or two each at most), and open
`tools/verify-3d.html` from the local server in a browser with WebGPU. After a change in
the 3D questions or tasks open `tools/verify-3d.html#quiz` too, after a change in the solver
or in a shape also `tools/verify-3d.html#limits`, `#forces` and `#moves`:

```
node tools/verify-3d.js
node tools/verify-loose.js
node tools/verify-clay.js
node tools/verify-model.js
node tools/verify-ui.js
```

`verify-ui.js` also checks the layout of the whole page, so it is worth running after
any change of the look. It needs Node 22 and Chrome. One part alone:
`node tools/verify-ui.js tasks` (or `start`, `course0`, `course1`, `course2`, `course4`, `course5`, `course6`, `course7`, `course8`, `course9`, `course10`, `course11`, `course12`, `layout`, `gestures`, `life`, `expert`, `clay`, `draw`, `own`, `rims`, `models`, `scale`).
`node tools/verify-clay.js 7` runs another random series.

## License

Made by Kacper (KWH), copyright 2026. License: [PolyForm Noncommercial 1.0.0](LICENSE).

You may use, change and share this project for any noncommercial purpose. Every copy you pass on has to come with the license
and with the `Required Notice` line that says who made it. Commercial use needs a license from the author:
[write to me](https://gamestheory.org/meczydupek/en/#contact) or open an issue here.
