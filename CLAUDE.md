# Dog simulator: build brief

A silly, simple browser game. You are a yellow Lab running around a real house and yard. It must play well on an iPhone held sideways, in Safari, with thumbs.

## What is in this folder
- `house_and_yard.glb`: the finished place, true size, in meters. Colors and photo textures are inside, already lit. Do not add shadows or lights to it, and do not rebuild it.
- `world.json`: where the ground is, what is solid, what is a low bush, the lot corners and named spots.
- `world.js`: small tested reader for `world.json` with `ground(x, z)`, `block(x, z)` and `canStand(x, z, y)`.
- `preview.png`: how the camera and buttons should feel. The dog in it is only a stand-in.

Axes: x is right as seen from the street, y is up, the street is positive z and the backyard is negative z.

Model parts by name: `house`, `garage`, `patio_and_steps`, `outdoor_fireplace`, `garden_walls_and_fences`, `patio_and_yard_items`, `oak_trunk_pole_and_wires`, `plants`, `trees_beyond_the_yard`, `ground`, `land_beyond_the_yard_1` to `_4`.

## Build first
1. Three.js, plain static files, no server, no accounts. Keep every library in the repo.
2. Dog: friendly low-poly yellow Lab, about 0.6 m at the shoulder, red collar. Animate idle, walk, sprint, jump, sit and a wagging tail. Build it in code from simple shapes.
3. Camera behind and a little above the dog. It turns smoothly and never goes through walls or under the ground.
4. Touch: left thumb joystick to move, drag anywhere on the right to look, big Sprint button (hold), Jump, Bark. Keyboard too: WASD or arrows, Shift, Space, B.
5. Movement: about 2 m/s trotting, 7 m/s sprinting. Follow `ground()` for height. Slide along solid things instead of sticking. Step up 0.33 m by walking, jump higher than that, drop off walls freely. Low bushes slow the dog and rustle.
6. Keep the dog on the map. The street is the edge.
7. Start at the `front_lawn` spot facing the front door, with a Start button that also turns sound on. Make the bark and other sounds in code.
8. Loading screen with real progress. The model is about 19 MB.

## Then add, one at a time
- Tennis ball: throw it, chase it, bring it back.
- Squirrels that bolt when you get close.
- Zoomies meter that fills while sprinting.
- Hidden bones at the named spots, with a counter.
- Dig in the garden beds.

## Rules
- Aim for 60 frames a second on a recent iPhone. Cap pixel ratio at 2.
- Do not show the street address or anyone's name in the game or the repo.
- The house is a solid shell. There is no inside yet.
- Test on a 844 x 390 screen with touch, and check that you can run front lawn to back lawn and back again.
