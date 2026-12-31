// Makes a copy of the game for hosts that will not serve .glb files (such as a Claude page).
// The model is stored as base64 text in a .json file. Usage: node tools/pack.mjs <empty output folder>
import fs from 'node:fs'; import path from 'node:path';
const root = new URL('..', import.meta.url).pathname, out = process.argv[2];
if (!out) throw new Error('say where to put it');
fs.mkdirSync(out, { recursive: true });
for (const f of ['style.css', 'world.js', 'world.json', 'src', 'vendor']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
fs.writeFileSync(path.join(out, 'house_and_yard.json'), JSON.stringify(fs.readFileSync(path.join(root, 'house_and_yard.glb')).toString('base64')));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('<body class="loading">', '<body class="loading" data-model="house_and_yard.json">'));
for (const l of ['three', 'rapier']) fs.renameSync(path.join(out, 'vendor', l, 'LICENSE'), path.join(out, 'vendor', l, 'LICENSE.txt'));
