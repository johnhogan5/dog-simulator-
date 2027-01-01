# Ro Simulator

Be Ro, a yellow Lab. Run around the house and yard, jump, bark, do tricks and chase your red ball.

Made for an iPhone held sideways in Safari. Also works on a computer.

| | Phone | Keyboard |
|---|---|---|
| Move | left thumb | WASD or arrows |
| Look | drag on the right | follows by itself |
| Sprint | hold Sprint (slide that thumb to look) | Shift |
| Jump | Jump | Space |
| Bark | Bark | B |
| Ball | Ball kicks it out for her, Push noses it | E |
| Tricks | Tricks, then Sit, Lie Down, Paw or Spin | 1 to 4, or T for the menu |
| Dig | hold Dig, in a garden bed | F |
| Night or morning | moon or sun button | N |
| Sound | speaker button | M |

The ball is too big to carry. Trot up to it and she pushes it with her nose, or hit it at a sprint to send it flying. Moving ends a trick. Leave her alone for a few seconds and she sits.

Twelve bones are hidden round the yard, one near each corner worth seeing. Run over one to find it. Sprinting fills the zoomies meter, and a full one sets her off.

## Run it
Plain static files, nothing to build. From this folder: `npm start`, then open `http://localhost:8080`. Any static web host works too. Opening `index.html` straight from disk does not.

**Full screen on iPhone:** open the game from your own web address in Safari, tap Share, then Add to Home Screen, and start it from that icon. Safari itself never lets a page hide its bars.

For a host that refuses `.glb` or `.wav` files, `node tools/pack.mjs <folder>` makes a copy that works there.

## Where things are
- `src/dog.js` movement, `real_dog.js` and `dog.glb` Ro herself, `src/title.js` intro and menu
- `src/physics.js` Rapier world, `src/terrain.js` turns `world.json` into walls and ledges
- `real_light.js` sun, sky, shadows, the short night and its lamps
- `sharp.js` how sharp the picture is, and how much fur and grass, for the phone it runs on. Three quick taps on the bone counter show the speed
- `real_ground.js` grass blades and mulch chips near the camera, `gate.js` the side gate
- `src/bones.js` where the bones hide
- `src/surfaces.js` which ground is grass, stone, driveway or mulch
- `src/camera.js`, `src/input.js`, `src/ball.js`, `src/particles.js`, `src/audio.js`, `src/scene.js`, `src/main.js`
- `vendor/` Three.js 0.188.0 (MIT) and Rapier 0.21.0 (Apache 2.0)

## Tests
- `npm test` movement over the whole map
- `node tests/route.mjs <folder> 1 trot` (or `sprint`) front lawn to back lawn and back with real touches at 844 x 390
- `node tests/strip.mjs <folder> 1` nothing cut off or overlapping at the sizes an iPhone gives, the ball marker included
- `node tests/route.mjs <folder> 1 sprint 100 gate` driveway, side gate, patio and back (or `trot`)
- `node tests/sharp.mjs <folder> 3` a slow spell makes the picture lighter, and it comes back
- `node tests/sky.mjs <folder> 1` afternoon, sunset, night and morning, with pictures
- `node tests/leaves.mjs <folder> 1` the camera keeps out of leaves and off the ground
- `node tests/controls.mjs <folder> 1` every button, two thumbs at once, tricks, the ball
- `node tests/extras.mjs <folder> 1` bones, zoomies and digging
- `node tests/title.mjs <folder> 1` intro and menu, `node tests/camera.mjs <folder> 1` camera and kicks, `node tests/sound.mjs <folder> 1` sounds

The browser tests need Playwright.
