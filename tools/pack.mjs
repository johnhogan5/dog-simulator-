// Makes a copy of the game for hosts that will not serve .glb or .wav files (such as a Claude page).
// Each one is stored as base64 text in a .json file. Usage: node tools/pack.mjs <empty output folder>
import fs from 'node:fs'; import path from 'node:path';
const root = new URL('..', import.meta.url).pathname, out = process.argv[2];
if (!out) throw new Error('say where to put it');
fs.mkdirSync(out, { recursive: true });
for (const f of ['style.css', 'world.js', 'world.json', 'gate.js', 'real_ground.js', 'real_light.js', 'sharp.js', 'real_dog.js', 'src', 'vendor']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
for (const f of ['house_and_yard.glb', 'dog.glb', 'ball.glb', 'bark1.wav', 'bark2.wav'])
  fs.writeFileSync(path.join(out, path.parse(f).name + '.json'), JSON.stringify(fs.readFileSync(path.join(root, f)).toString('base64')));
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), body = '<body class="loading">';
if (!page.includes(body)) throw new Error('index.html changed, update this script');
fs.writeFileSync(path.join(out, 'index.html'), page.replace(body, '<body class="loading" data-packed>').replace(/<link rel="(apple-touch-icon|manifest)".*\n/g, ''));
for (const l of ['three', 'rapier']) fs.renameSync(path.join(out, 'vendor', l, 'LICENSE'), path.join(out, 'vendor', l, 'LICENSE.txt'));
