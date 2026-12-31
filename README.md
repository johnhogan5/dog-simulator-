# Dog Simulator

Be a yellow Lab. Run around the house and yard, jump, bark and chase a tennis ball.

Made for an iPhone held sideways in Safari. Also works on a computer.

| | Phone | Keyboard |
|---|---|---|
| Move | left thumb | WASD or arrows |
| Look | drag on the right | follows by itself |
| Sprint | hold Sprint (slide that thumb to look) | Shift |
| Jump | Jump | Space |
| Bark | Bark | B |
| Ball | Throw, Grab or Drop | E |
| Sound | speaker button | M |

Run over the ball to pick it up. Letting go while running tosses it ahead. Leave the dog alone for five seconds and it sits.

## Run it
Plain static files, nothing to build. From this folder: `npm start`, then open `http://localhost:8080`. Any static web host works too. Opening `index.html` straight from disk does not.

For a host that refuses `.glb` files, `node tools/pack.mjs <folder>` makes a copy that works there.

## Where things are
- `src/dog.js` movement, `src/doganim.js` animation, `src/dogmodel.js` the dog's shape
- `src/physics.js` Rapier world, `src/terrain.js` turns `world.json` into walls and ledges
- `src/surfaces.js` which ground is grass, stone, driveway or mulch
- `src/camera.js`, `src/input.js`, `src/ball.js`, `src/particles.js`, `src/audio.js`, `src/scene.js`, `src/main.js`
- `vendor/` Three.js 0.188.0 (MIT) and Rapier 0.21.0 (Apache 2.0)

## Tests
- `npm test` movement over the whole map
- `node tests/route.mjs <folder> 1 trot` (or `sprint`) front lawn to back lawn and back with real touches at 844 x 390
- `node tests/controls.mjs <folder> 1` every button, two thumbs at once, the ball
- `node tests/camera.mjs <folder> 1` camera and throws, `node tests/sound.mjs <folder> 1` sounds

The browser tests need Playwright.
