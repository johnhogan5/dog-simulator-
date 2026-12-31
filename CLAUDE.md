# Dog simulator: build brief

A silly, simple browser game. You are a yellow Lab (a real one, see `dog.glb`) running around a real house and yard. It must play well on an iPhone held sideways, in Safari, with thumbs.

## What is in this folder
- `house_and_yard.glb`: the finished place, true size, in meters. Colors and photo textures are inside, already lit. Do not add shadows or lights to it, and do not rebuild it.
- `world.json`: where the ground is, what is solid, what is a low bush, the lot corners and named spots.
- `world.js`: small tested reader for `world.json` with `ground(x, z)`, `block(x, z)` and `canStand(x, z, y)`.
- `dog.glb`: the dog, finished. True size, facing -z, origin on the ground between her paws. About 53,000 triangles, 33 bones, 3.4 MB. Do not rebuild her, recolor her or swap in a simpler dog.
- `dog.js`: loads her, grows her fur, blends her moves, adds her lights and shadow. How to use it is at the top of the file. Tested on three.js r147 and r188.
- `ball.glb`: her own ball, a mini red basketball with white seams, 17 cm across, origin at its center.
- `preview.png`: how the camera and buttons should feel. The dog in it is an old stand-in, use `dog.glb`.

Axes: x is right as seen from the street, y is up, the street is positive z and the backyard is negative z.

Model parts by name: `house`, `garage`, `patio_and_steps`, `outdoor_fireplace`, `garden_walls_and_fences`, `patio_and_yard_items`, `oak_trunk_pole_and_wires`, `plants`, `trees_beyond_the_yard`, `ground`, `land_beyond_the_yard_1` to `_4`.

## Build first
1. Three.js, plain static files, no server, no accounts. Keep every library in the repo.
2. Dog: use `loadDog()` from `dog.js`. Do not make your own dog. Call `dog.update(dt, {speed, grounded, vy, groundY})` every frame and she picks idle, walk, trot, sprint or jump by herself. `dog.bark()`, `dog.sit()`, `dog.nudge()` and `dog.dig()` do the rest.
3. Camera behind and a little above the dog. It turns smoothly and never goes through walls or under the ground.
4. Touch: left thumb joystick to move, drag anywhere on the right to look, big Sprint button (hold), Jump, Bark. Keyboard too: WASD or arrows, Shift, Space, B.
5. Movement: about 2 m/s trotting, 7 m/s sprinting. Follow `ground()` for height. Slide along solid things instead of sticking. Step up 0.33 m by walking, jump higher than that, drop off walls freely. Low bushes slow the dog and rustle.
6. Keep the dog on the map. The street is the edge.
7. Start at the `front_lawn` spot facing the front door, with a Start button that also turns sound on. Make the bark and other sounds in code.
8. Loading screen with real progress. The model is about 19 MB.

## Then add, one at a time
- Her red ball (`ball.glb`): it is too big to carry, so she chases it, pounces and pushes it with her nose. Call `dog.nudge()` when her nose is about 0.35 m away and knock the ball forward 0.2 s later. A Ball button kicks it back out for her.
- Squirrels that bolt when you get close.
- Zoomies meter that fills while sprinting.
- Hidden bones at the named spots, with a counter.
- Dig in the garden beds (`dog.dig(true)` while the button is held).

## The dog, in detail
- Size: about 0.6 m at the shoulder, 0.76 m to the top of her head, 1.07 m from nose to tail tip. Nose sits about 0.5 m ahead of the origin.
- Moves in `dog.glb`: `idle`, `walk` (made for 1.1 m/s), `trot` (2.3 m/s), `sprint` (7 m/s), `jump`, `sit`, `sit_idle`, `nudge`, `dig`, plus `wag`, `bark` and `pant`, which play on top of the others. `rest` is the plain standing pose. All moves are in place: the game moves her.
- `dog.mouth` and `dog.head` are points to attach things to.
- If a phone struggles, lower the fur first: `loadDog({fur: 6})`, or `dog.setFur(6)` while playing. 10 looks best, 0 is smooth.
- Collar: pink with a black clip. No name or number on it.

## Rules
- Aim for 60 frames a second on a recent iPhone. Cap pixel ratio at 2.
- Do not show the street address or anyone's name in the game or the repo.
- The house is a solid shell. There is no inside yet.
- Test on a 844 x 390 screen with touch, and check that you can run front lawn to back lawn and back again.
