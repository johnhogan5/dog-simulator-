# Ro Simulator: build brief

The game is called **Ro Simulator**. Ro is the dog. Use that name everywhere a player can see one: title, page title, home screen name, README.

A silly, simple browser game. You are a yellow Lab (a real one, see `dog.glb`) running around a real house and yard. It must play well on an iPhone held sideways, in Safari, with thumbs.

## What is in this folder
- `house_and_yard.glb`: the finished place, true size, in meters. It holds plain colors only. `real_light.js` lights it, so do not add other lights or shadows to it, and do not rebuild it.
- `world.json`: where the ground is, what is solid, what is a low bush, the lot corners and named spots.
- `world.js`: small tested reader for `world.json` with `ground(x, z)`, `block(x, z)` and `canStand(x, z, y)`.
- `gate.js`: opens and shuts the side gate by itself. How to use it is at the top of the file.
- `sharp.js`: keeps the picture as sharp as the phone can carry. How to use it is at the top of the file.
- `dog.glb`: the dog, finished. True size, facing -z, origin on the ground between her paws. About 20,000 triangles (it was 53,000, she looks the same), 33 bones, 3.7 MB. Do not rebuild her, recolor her or swap in a simpler dog.
- `real_light.js`: the sun, sky, clouds, shadows, sunset, a short night, lamps, lit windows and the fire. How to use it is at the top of the file.
- `real_ground.js`: real grass blades and mulch chips around the camera. How to use it is at the top of the file.
- `real_dog.js`: loads her, grows her fur, blends her moves and tricks, adds her lights and shadow (`real_light.js` steers both). How to use it is at the top of the file. Tested on three.js r147 and r188. Not the same thing as `src/dog.js`, which is the game's own movement code.
- `bark1.wav`, `bark2.wav`: her real bark, cut from a home video. 0.3 s each.
- `ball.glb`: her own ball, a mini red basketball with white seams, 17 cm across, origin at its center.
- `preview.png`: how the camera and buttons should feel. The dog in it is an old stand-in, use `dog.glb`.

Axes: x is right as seen from the street, y is up, the street is positive z and the backyard is negative z.

Model parts by name: `house`, `garage`, `patio_and_steps`, `outdoor_fireplace`, `garden_walls_and_fences`, `patio_and_yard_items`, `oak_trunk_pole_and_wires`, `plants`, `trees_beyond_the_yard`, `ground`, `land_beyond_the_yard_1` to `_4`.

The yard is made to be seen from dog height. The names above mean the same things as before and are still the shapes to collide with. New parts sit just in front of them and are only for looks, so never collide with them:
- `ground_grass`, `ground_mulch`, `ground_side`, `ground_driveway`, `ground_sidewalk`, `ground_walk`: what you see underfoot. `ground` is now 1.5 cm below them and is kept for collisions and for reading the lawn's light and shade.
- Every part starting with `close_`: walls, stones, slabs, shingles, bark, windows, shutters and garage doors, each with real thickness.
- Every part starting with `beyond_`: grass, street and sidewalk that carry on past the lot, so there is no hard edge.
- `gate`: the door of the side gate, a part of its own with its origin on the hinge. Shut at `rotation.y = 0`.
- `house_and_yard.glb` and `world.json` belong together. Always update both at once. The model is 25,093,348 bytes, `dog.glb` is 3,738,464.

## Build first
1. Three.js, plain static files, no server, no accounts. Keep every library in the repo.
2. Dog: use `loadDog()` from `real_dog.js`. Do not make your own dog. Call `dog.update(dt, {speed, grounded, vy, groundY})` every frame and she picks idle, walk, trot, sprint or jump by herself. `dog.bark()`, `dog.nudge()`, `dog.dig()` and `dog.trick('sit' | 'lie' | 'paw' | 'spin')` do the rest.
3. Camera behind and a little above the dog. It turns smoothly and never goes through walls or under the ground.
4. Touch: left thumb joystick to move, drag anywhere on the right to look, big Sprint button (hold), Jump, Bark. Keyboard too: WASD or arrows, Shift, Space, B.
5. Movement: about 2 m/s trotting, 7 m/s sprinting. Follow `ground()` for height. Slide along solid things instead of sticking. Step up 0.33 m by walking, jump higher than that, drop off walls freely. Low bushes slow the dog and rustle.
6. Keep the dog on the map. The street is the edge.
7. Start at the `front_lawn` spot facing the front door, with a Start button that also turns sound on. Make the sounds in code, except the bark, which is a recording of her.
8. Loading screen with real progress. The model is about 23 MB.

## Sharpness (new, do this first)
The old `watchSpeed()` in `src/main.js` only ever went down. One slow second while loading, or low power mode, left his iPhone 16 Pro drawing 1 pixel where the screen has 9. That is why the game looked blurry and fake next to the pictures.
- Delete `watchSpeed()` and everything that only it used (`slow`, `frames`, `capped`, `watching`, `fine`, `cap`). Nothing else may call `setFur`, `setAmount`, `setQuality` or change the ratio.
- `const sharp = new Sharp({ resize: r => { ratio = r; resize(); }, ro, cover, sun, fixed: params.has('ratio') });` after `sun` and `cover` exist.
- `sharp.tick(real);` every frame where `watchSpeed(real)` was, from the title screen on. `real` is the true time since the last frame, not the capped one.
- Three quick taps on the bone counter call `sharp.show()`: a small line with frames a second and sharpness, so he can send a picture of it. `#score` needs `pointer-events: auto` for that.
- `tests/sharp.mjs` checks it (it needs `sharp` in `window.game`). It replaces `tests/slow.mjs`.

## What changed in the yard (new)
- Everything on the patio is built from his photos: sofa, two rocking chairs, both tables, umbrella, covered grill, pots, urns, flower box, logs in the fireplace, a round rack with firewood. So are the painted wall and door on the lawn side of the garage, the black fence along the back, the downspouts, the front boards, the siding and every window. Same part names, plus `close_windows`, `close_weave` and `close_cloth`, which are only for looks.
- The covered step by the glass doors is open on the side by the grill. There is no wall there, she can walk in from that side. `world.json` already knows.
- `real_light.js`: rooms behind the windows and the yard mirrored in the glass, new flames with sparks, light right under each garden lamp, four small lights in the walls by the back stairs (`lights` in `world.json`), warmer shade, and much less shadow work per frame.
- `real_ground.js`: cooler green, and clover in the back lawn.

## The side gate
- It joins the driveway to the patio by the stepping stones around the chimney. It opens by itself when she gets close, always away from her, and shuts behind her.
- `const gate = new Gate(place)` once, then `const said = gate.update(dt, dog.pos)` every frame. `said` is `'open'` or `'shut'` at the moment it happens: play a short squeak and a light metal clank, made in code.
- The way through is always open in `world.json`, so nothing else has to change for her to walk through. Do not add a solid for the door.
- `src/scene.js` freezes every part of the house (`matrixAutoUpdate = false`). `gate.js` turns it back on for the door, so make the Gate after the house is loaded.
- `world.json` has `gate` with the hinge, the width and where each stepping stone is, in meters. The strip between the gate and the patio is grass and stone for the paw sounds.

## Real heights and real ground (new)
- Nothing sits flush anymore. The front walk is flat stones about 4 cm above the grass. The bed at the corner by the driveway is held up by a low stacked wall. From the side gate the stepping stones lead to a stone step, then a second step up to the patio. By the glass doors there is a small step and then the porch platform.
- `world.json` has the same heights, so she already steps up and down them. Nothing to change in `src/terrain.js` or `src/physics.js`.
- `world.json` also has `outlines` (`front_walk`, `step_below_the_patio`, `corner_bed`), lists of `[x, z]` in meters. Use them in `src/surfaces.js`: the first two sound like stone, the corner bed like mulch. The corner bed must come before the front walk there.
- Grass and mulch: `const cover = new RealGround(THREE, scene, place)` once, after the place is loaded, then `cover.update(dt, camera, dog.pos)` every frame after the camera has moved. Use her drawn position, the same one the leaves get.
- Bushes, hedges and trees are twigs of real leaf scans now, and every stone, window and shutter on the front wall stands out from it. They are inside `house_and_yard.glb` under the same names (`plants`, `trees_beyond_the_yard`, `close_...`), so the swaying, the see-through leaves and the camera work as before.
- Two pictures inside the model are WebP (`EXT_texture_webp`). The three.js loader in the repo reads them as is. Keep `alphaTest` as it is, and do not turn on `alphaToCoverage` for the leaves: it gives them white edges.
- It draws about 60,000 to 150,000 small triangles near the camera. `sharp.js` thins it on a slow phone.
- `tools/pack.mjs` has to copy `real_ground.js` too, next to `gate.js`.
- Put the new size of `house_and_yard.glb` in `FILES` in `src/scene.js` for the loading bar.

## Real sun, sky and night (new)
The model no longer has sunlight painted into it. It looks flat and wrong until `real_light.js` is running, so do all of this in one go.
- In `boot()` in `src/main.js`, after the dog, ball, `bits` and `cover` exist:
  `const sun = new RealLight({ THREE, renderer, scene, camera: cam3, place, dog: ro, cover, world: json });`
  `sun.add(ball.mesh); sun.add(bits.bits); sun.add(bits.puffs);`
  Anything else added to the scene later needs `sun.add(it)` too, or it glows at night.
- Every frame, call `sun.update(dt, at)` where `ro.setLight(...)` was called, after the camera and Ro have moved. `at` is her drawn position.
- Delete what it replaces: `shadeMap`, the `light` variable and `ro.setLight(...)` in `src/main.js`; `sky()`, `scene.fog` and `scene.background` in `src/scene.js`. It sets tone mapping, turns on shadows and hides her old flat shadow by itself.
- Put the sizes above in `FILES` in `src/scene.js` for the loading bar. `tools/pack.mjs` has to copy `real_light.js` and `sharp.js` too.
- One day takes about 8 minutes. About a minute and a half of it is dark, with a sunset and a sunrise around it. Play starts in the afternoon. Do not make the night longer.
- A small sun and moon button next to the speaker, same style, and the N key: `sun.skip()`. The sky races to night in about 4 seconds, or from night to morning. Show a moon while `sun.night < .5`, a sun otherwise. Include it in the checks in `tests/strip.mjs`.
- Slow phone: `sharp.js` takes care of fur, grass, light and sharpness. Nothing else may touch them.
- `sun.night` goes from 0 to 1. Soft crickets made in code when it is above .6 would be nice, muted by the speaker button.
- It draws the big parts in smaller pieces so nothing behind the camera costs anything. The whole parts stay under their own names but hidden, so collisions and the camera still find them.
- The far trees and the oak sway by themselves now. Leave `swaying` in `src/scene.js` as it is, the two add up.
- `world.json` has `lights`: where every lamp is. Nothing else in the game needs it.
- `real_ground.js` changed as well, take the new one.

## Then add, one at a time
- Her red ball (`ball.glb`): it is too big to carry, so she chases it, pounces and pushes it with her nose. Call `dog.nudge()` when her nose is about 0.35 m away and knock the ball forward 0.2 s later. A Ball button kicks it back out for her.
- Squirrels that bolt when you get close.
- Zoomies meter that fills while sprinting.
- Hidden bones at the named spots, with a counter.
- Dig in the garden beds (`dog.dig(true)` while the button is held).

## The dog, in detail
- Size: about 0.6 m at the shoulder, 0.76 m to the top of her head, 1.07 m from nose to tail tip. Nose sits about 0.5 m ahead of the origin.
- Swapping her into the game that is already built (`src/`):
  - `src/dog.js`, `src/physics.js` and `src/terrain.js` stay as they are. She replaces `src/dogmodel.js` and `src/doganim.js`; delete those two when nothing uses them.
  - The game's heading 0 faces +z and hers faces -z. Set `dog.object.rotation.y = heading + Math.PI` or she runs backward.
  - Each frame: `update(dt, {speed, grounded, vy, groundY, look})`. `look` is the point she turns her head to, such as the ball.
  - `dog.steps` lists the paws that landed this frame. Use it for the paw sounds and grass bits that `anim.steps` feeds now.
  - (Older note, `real_light.js` does this now.) `dog.setLight(k)` replaces the game's `skyLight` and `sun` for her, so she still dims in the tree shade. Remove those two lights: hers light the ball as well, and two sets would wash her out. Turn on `renderer.shadowMap.enabled` for her shadow.
  - She brings her own ground shadow, `dog.shadow`. Remove the old dog blob.
  - `src/` hides the dog when the camera gets too close. Hide `dog.object` and `dog.shadow` the same way.
  - `tools/pack.mjs` makes the copy for hosts that refuse `.glb`. It has to pack `dog.glb`, `ball.glb` and both bark files too, or the shared version will be missing them.
- Moves in `dog.glb`: `idle`, `walk` (made for 1.1 m/s), `trot` (2.3 m/s), `sprint` (7 m/s), `jump`, `sit`, `sit_idle`, `lie`, `lie_idle`, `paw`, `nudge`, `dig`, plus `wag`, `bark` and `pant`, which play on top of the others. `rest` is the plain standing pose. All moves are in place: the game moves her. Spin is done by `real_dog.js`, once around in 1.2 s.
- Sit and lie hold until she moves or `dog.trick('up')`. Paw makes her sit first. Moving or jumping cancels any trick.
- `dog.mouth` and `dog.head` are points to attach things to.
- If a phone struggles, lower the fur first: `loadDog({fur: 6})`, or `dog.setFur(6)` while playing. 10 looks best, 0 is smooth.
- Collar: pink with a black clip. No name or number on it.

## Title screen
- Feel: switching on a handheld or a cube-shaped console in the early 2000s. Short, bright, bouncy, a bit silly. Make it original: no real console's logo, startup sound, lettering or music.
- iPhone plays no sound until the first tap. So: loading, then a plain "Tap to start", then the intro with sound, then the menu.
- Intro, about 4 seconds, any tap skips it: chunky "RO" letters drop in one by one and bounce, each with a chime note, "Simulator" pops in under them, the real Ro trots in, sits, tilts her head and barks once.
- Menu: slow camera drift around the front yard behind the logo, Ro idling, a blinking "Press Start", a soft looping tune that fades out when play begins.
- Jingle and tune are made in code with simple tones, bright and bell-like. The speaker button mutes them too.

## Bark
- Play `bark1.wav` or `bark2.wav`, picked at random, at 0.94 to 1.06 speed so two barks never sound the same. A quick double tap gives a double bark about 0.33 s apart.
- Send a little of it to the outdoor echo that is already there. Call `dog.bark()` at the same moment.
- Delete the old made-up bark.

## Rules
- Aim for 60 frames a second on a recent iPhone. `sharp.js` decides the pixel ratio: it starts at 2, goes up to 2.5 when there is room, and never stays low after a slow spell.
- Do not show the street address or any person's name in the game or the repo. The dog's name, Ro, is fine.
- The house is a solid shell. There is no inside yet.
- Test on a 844 x 390 screen with touch, and check that you can run front lawn to back lawn and back again.
