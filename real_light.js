// Real sun, sky and shadows for house_and_yard.glb, and a short night when the lamps come on.
//
//   import { RealLight } from './real_light.js';
//   const light = new RealLight({ THREE, renderer, scene, camera, place, dog, cover, world });
//       place: the scene loaded from house_and_yard.glb    dog: what loadDog() returned
//       cover: the RealGround                              world: the contents of world.json
//   light.add(ball.mesh);            // anything else that should stand in the same light: the ball, thrown up grass
//   light.update(dt, dogPosition);   // every frame, after the camera and the dog have moved, before renderer.render()
//   light.skip();                    // a button: the sky races ahead to night, or from night to morning
//   light.setQuality(0);             // for a slow phone: simpler shadows and flatter stone. 1 is the full look
//   light.night                      // 0 by day, 1 at night. Good for crickets
//
// The model itself holds plain colors and how much open sky each spot sees. Everything else is worked out here.
// One whole day takes about 8 minutes. It is dark for about a minute and a half of that, with the sunset and sunrise around it.

const DAY = 385, DUSK = 26, DARK = 50, DAWN = 24, LOOP = DAY + DUSK + DARK + DAWN;     // seconds
const LAMPS = 8, MAP = 2048, STEP = 3, BITE = 26000;                                               // lamps at once, shadow picture size, seconds between shadow pictures, triangles drawn into one per frame

// what the light is like when the sun stands this many degrees up: colors are red, green, blue
const LOOK = [
  //  up    sun or moon             sky overhead         sky at the horizon   light from the sky   light from the ground  glow round the sun   night
  [  62, [2.70, 2.50, 2.20], [.105, .255, .610], [.42, .60, .82], [1.02, 1.07, 1.15], [.56, .52, .43], [.50, .42, .30], 0 ],
  [  28, [2.75, 2.36, 1.84], [.110, .250, .580], [.50, .63, .80], [.98, 1.01, 1.07], [.55, .50, .39], [.70, .52, .32], 0 ],
  [  12, [2.80, 1.92, 1.08], [.110, .215, .480], [.76, .65, .54], [.84, .82, .87], [.46, .39, .29], [1.10, .66, .30], 0 ],
  [   4, [2.10, 1.02, .40], [.085, .145, .340], [.92, .54, .30], [.53, .50, .60], [.260, .200, .155], [1.35, .58, .20], .25 ],
  [   0, [0, 0, 0], [.050, .085, .240], [.86, .40, .22], [.40, .36, .50], [.160, .120, .115], [1.05, .36, .13], .60 ],
  [  -5, [0, 0, 0], [.018, .034, .115], [.34, .17, .19], [.27, .29, .46], [.092, .086, .112], [.34, .11, .07], .95 ],
  [ -10, [.14, .20, .33], [.008, .015, .052], [.052, .066, .128], [.160, .208, .345], [.054, .062, .090], [0, 0, 0], 1 ],
  [ -16, [.22, .31, .50], [.006, .012, .042], [.030, .046, .098], [.150, .200, .340], [.052, .062, .092], [0, 0, 0], 1 ],
];

const COMMON = `
uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyLow, uSkyAmb, uGndAmb, uGlow; uniform vec4 uRo; uniform float uNight, uBlend, uFine, uRoOn;
uniform highp sampler2DShadow uShadeA, uShadeB, uShadeRo; uniform mat4 uMatA, uMatB, uMatRo;
uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}];
float seeOne(highp sampler2DShadow m, mat4 M, vec3 W, float r) {
  vec3 c = (M * vec4(W, 1.)).xyz; vec2 e = min(c.xy, 1. - c.xy); if (min(e.x, e.y) < .003) return 1.; c.z = min(c.z, .9999);
  if (r <= 0.) return texture(m, c);
  return .25 * (texture(m, c + vec3(-r, -r * .4, 0.)) + texture(m, c + vec3(r * .4, -r, 0.)) + texture(m, c + vec3(r, r * .4, 0.)) + texture(m, c + vec3(-r * .4, r, 0.)));
}
float seeTwo(highp sampler2DShadow m, mat4 M, vec3 W, float r) {
  vec3 c = (M * vec4(W, 1.)).xyz; vec2 e = min(c.xy, 1. - c.xy); if (min(e.x, e.y) < .003) return 1.; c.z = min(c.z, .9999);
  return r <= 0. ? texture(m, c) : .5 * (texture(m, c + vec3(-r * .75, r * .45, 0.)) + texture(m, c + vec3(r * .75, -r * .45, 0.)));
}
float seeSun(vec3 W, float r) {
  if (uBlend <= 0.) return seeOne(uShadeA, uMatA, W, r); if (uBlend >= 1.) return seeOne(uShadeB, uMatB, W, r);
  return mix(seeTwo(uShadeA, uMatA, W, r), seeTwo(uShadeB, uMatB, W, r), uBlend);
}
float seeRo(vec3 W, float r) {
  if (uRoOn < .5) return 1.; vec3 c = (uMatRo * vec4(W, 1.)).xyz; vec2 e = min(c.xy, 1. - c.xy); if (min(e.x, e.y) < .004) return 1.; c.z = min(c.z, .9999);
  return r <= 0. ? texture(uShadeRo, c) : .25 * (texture(uShadeRo, c + vec3(-r, -r * .4, 0.)) + texture(uShadeRo, c + vec3(r * .4, -r, 0.)) + texture(uShadeRo, c + vec3(r, r * .4, 0.)) + texture(uShadeRo, c + vec3(-r * .4, r, 0.)));
}
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, uSunDir), 0.); vec3 c = mix(uSkyLow, uSkyTop, 1. - exp(-h * 3.4));
  return c + uGlow * (pow(s, 5.) * .30 * exp(-h * 1.6) + pow(s, 48.) * .55);
}
vec3 skyLight(vec3 N, float open) { return mix(uGndAmb, uSkyAmb, N.y * .5 + .5) * open; }
vec3 lamps(vec3 W, vec3 N, float round) {
  vec3 sum = vec3(0.); if (uNight < .02) return sum;
  for (int i = 0; i < ${LAMPS}; i++) { vec3 d = uLampAt[i].xyz - W; float q = dot(d, d), f = abs(uLampAt[i].w); if (q > f * f) continue;
    float k = 1. - q / (f * f); if (uLampAt[i].w < 0.) k *= smoothstep(-.10, .30, d.y / sqrt(q + .0001)); sum += uLampCol[i] * k * k / (.35 + q) * mix(max(dot(N, d) / sqrt(q + .0001), 0.) * .9 + .1, .55, round); }
  return sum;
}`;

const PLACE_FRAG = `varying vec3 vWorld, vFace, vCam; uniform vec4 uKind; uniform float uClock;
vec3 lightUp(vec3 a, float open, vec3 pic) {
  vec3 V = normalize(cameraPosition - vWorld), N; float far = length(vCam), round = 0., own = dot(vFace, vFace);
  #ifdef LEAF
    N = normalize(vFace + vec3(0., .12, 0.)); round = 1.;
  #else
    N = normalize(cross(dFdx(vCam), dFdy(vCam)));
    if (own > .4) { vec3 flat1 = (vec4(N, 0.) * viewMatrix).xyz; N = normalize(vFace); if (dot(N, flat1) < 0.) N = -N; } else {
      if (uKind.x > 0. && uFine > .5 && far < 9.) { vec3 sx = dFdx(vCam), sy = dFdy(vCam), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1), h = dot(pic, vec3(.33)), k = uKind.x * smoothstep(9., 1.5, far);
        vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); N = normalize(abs(det) * N - k * g); }
      N = (vec4(N, 0.) * viewMatrix).xyz; }
  #endif
  float ndl = dot(N, uSunDir), r = uFine > .5 ? .00052 : 0.; vec3 L = vec3(0.), shine = vec3(0.);
  float near = smoothstep(.06, .62, length((vWorld - uRo.xyz) * vec3(1., 1.5, 1.))); open = (.24 + .76 * open) * mix(.55, 1., near);
  #ifdef LEAF
    open = .30 + .70 * open;
  #endif
  #ifdef LEAF
    float see = seeSun(vWorld + uSunDir * .20, r * 1.6); if (see > 0.) see *= seeRo(vWorld, r * 2.);
    float through = pow(max(dot(-V, uSunDir), 0.), 3.) * .55;
    L = uSunCol * see * (max(ndl * .50 + .19, 0.) + through * vec3(.95, 1.15, .40));
    shine = uSunCol * see * pow(max(dot(N, normalize(V + uSunDir)), 0.), 14.) * .010;
  #else
    if (ndl > 0.) { float see = seeSun(vWorld + N * .035 + uSunDir * .015, r); if (see > 0.) see *= seeRo(vWorld + N * .012, r * 2.4);
      L = uSunCol * see * ndl; shine = uSunCol * see * pow(max(dot(N, normalize(V + uSunDir)), 0.), uKind.z) * uKind.y; }
  #endif
  L += skyLight(N, open) + lamps(vWorld, N, round) * (.45 + .55 * open);
  #ifdef LEAF
    a = max(mix(vec3(dot(a, vec3(.3, .6, .1))), a, 1.02), 0.);
  #endif
  a *= mix(vec3(1.), vec3(.80, .94, .86), uKind.w);      // the lawn: cooler green
  vec3 c = a * L + shine;
  #ifdef ROOM
    // a window: the room behind it, and the sky and the trees across the yard mirrored in the glass
    { vec3 bent = normalize(N + .010 * vec3(sin(vWorld.y * 9. + vWorld.x * 3.), sin(vWorld.x * 7. + vWorld.z * 8.), sin(vWorld.y * 6. - vWorld.z * 4.))), R = reflect(-V, bent);
      float edge = 1. - max(dot(N, V), 0.), f = .13 + .82 * edge * edge * edge * edge, way = atan(R.z, R.x), line = .21 + .07 * sin(way * 7.) + .035 * sin(way * 19. + 1.) + .018 * sin(way * 53.);
      vec3 woods = vec3(.030, .050, .020) * (uSkyAmb.g + .35 * uSunCol.g) * (1. + .35 * sin(way * 97.) * sin(R.y * 71.)), m = mix(woods, skyAt(vec3(R.x, max(R.y, .0), R.z)), smoothstep(line - .035, line + .035, R.y));
      float lum = dot(pic, vec3(.3, .6, .1)), see = ndl > 0. ? seeSun(vWorld + N * .05, 0.) : 0.;
      c = a * (uSkyAmb * .42 * (.3 + .7 * open) + uSunCol * see * ndl * .16) * (1. - f) + m * f * (.35 + .65 * open) + uSunCol * pow(max(dot(R, uSunDir), 0.), 700.) * 5. * see;
      float lit = own < .4 ? vFace.y / .30 : 0.; if (lit > .02 && uNight > .02) { float on = smoothstep(.45 + .35 * lit, .62 + .35 * lit, uNight), lamp = smoothstep(.50, .66, lum) * step(.7, lit); c += pic * vec3(1., .70, .36) * on * (.55 + .75 * lit) * (1. + 1.3 * lamp); } }
  #endif
  #ifdef GLASS
    // windows: the sky mirrored by day, a lamp behind them at night
    if (pic.b > pic.r * 1.42 && pic.b < .22) {
      float edge = 1. - max(dot(N, V), 0.), f = .10 + .80 * edge * edge * edge * edge; vec3 R = reflect(-V, N); vec3 m = skyAt(R); m = mix(vec3(.035, .05, .035) * (uSkyAmb.g + .3 * uSunCol.g), m, smoothstep(-.02, .22, R.y + .05 * sin(R.x * 19.) + .03 * sin(R.x * 47.)));
      c = a * .35 * L + m * f + uSunCol * pow(max(dot(R, uSunDir), 0.), 900.) * 6. * seeSun(vWorld + N * .05, 0.);
      float lit = own < .4 ? vFace.y / .30 : 0.; if (lit > .02 && uNight > .02) {
        vec2 p = vFace.xz * 5.; float on = smoothstep(.45 + .35 * lit, .62 + .35 * lit, uNight), fold = .80 + .20 * sin(p.x * 34.), drape = smoothstep(.50, .62, abs(p.x));
        float glow = exp(-dot(p - vec2(.18, -.30), p - vec2(.18, -.30)) * 1.1); vec3 room = vec3(1., .62, .27) * (.20 + .95 * glow) * mix(1., .42 * fold, drape);
        if (lit > .7) { vec2 q = p - vec2(.18, -.34); float shade = step(abs(q.x), .20 - .16 * q.y) * step(-.16, q.y) * step(q.y, .20); room = mix(room, vec3(1.9, 1.35, .72), shade); room *= 1. - .75 * step(abs(q.x), .022) * step(q.y, -.16) * step(-.60, q.y); }
        c += room * on * (.35 + .65 * lit) * .95; }
    }
  #endif
  float haze = 1. - exp(-max(far - 14., 0.) * .0048); vec3 d = -V; d.y = max(d.y, .015); return mix(c, skyAt(d), haze);
}`;

const SKY_FRAG = `varying vec3 vDir; uniform sampler2D uNoise; uniform float uClock; uniform vec3 uMoonDir, uCloudLit, uCloudDark, uDisc;
float cloud(vec2 p) { return texture2D(uNoise, p).r * .56 + texture2D(uNoise, p * 2.7 + .31).g * .28 + texture2D(uNoise, p * 6.9 + .17).b * .16; }
void main() {
  vec3 d = normalize(vDir); vec3 c = skyAt(d);
  if (d.y > -.02) {
    float s = max(dot(d, uSunDir), 0.); c += uDisc * smoothstep(.99955, .99975, s) * 7.;
    if (uNight > .05) {
      vec3 g = d * 118., i = floor(g), f = fract(g) - .5; float h = fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5453), h2 = fract(h * 917.);
      vec3 o = (vec3(h2, fract(h * 377.), fract(h * 611.)) - .5) * .5; float star = step(.985, h) * smoothstep(.16, .02, length(f - o)) * (.35 + .65 * h2) * (.75 + .25 * sin(uClock * (1.5 + 3. * h2) + h * 90.));
      c += star * vec3(.85, .92, 1.) * uNight * uNight * smoothstep(.02, .25, d.y) * 1.3;
      float m = dot(d, uMoonDir); vec3 q = d - uMoonDir; float spots = texture2D(uNoise, q.xy * 9. + .4).r; float up = smoothstep(.5, 1., uNight);
      c += up * (smoothstep(.99905, .99925, m) * vec3(1.25, 1.22, 1.08) * (.62 + .55 * spots) + pow(max(m, 0.), 260.) * vec3(.10, .13, .20) + pow(max(m, 0.), 20.) * vec3(.016, .024, .045));
    }
    vec2 p = d.xz / (d.y + .16) * .085 + vec2(uClock * .00042, uClock * .00016); float n = cloud(p), a = smoothstep(.50, .70, n) * smoothstep(.015, .20, d.y);
    if (a > .003) { float thick = smoothstep(.50, .86, n), toSun = cloud(p + normalize(uSunDir.xz + .0001) * .010); float side = clamp((n - toSun) * 5. + .62, 0., 1.);
      vec3 k = mix(uCloudDark, uCloudLit, side * (1. - .45 * thick)); k += uGlow * pow(s, 9.) * (1. - thick) * .55; c = mix(c, k, a * .93); }
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// [roughness from the picture in meters, shine, how tight the shine is]
const KIND = {
  stone: [.0060, .05, 18], ledgestone: [.0075, .035, 14], slabs: [.0035, .09, 26], bluestone: [.0035, .09, 26], ledge: [.010, .03, 12], mulch: [.012, .012, 10], bark: [.016, .02, 10],
  siding: [.0016, .02, 14], stucco: [.002, .015, 12], concrete: [.0022, .03, 16], asphalt: [.0045, .05, 14], trim: [0, .05, 24], weave: [.0030, .008, 8], cloth: [.0008, .012, 10], windows: [0, 0, 20], grass: [.010, 0, 10], sidegrass: [.010, 0, 10], house_photos: [0, .06, 26],
};
const HIDDEN = /^(ground|beyond|land_beyond|close_(ledgestone|slabs|mulch|bluestone|stone|siding|stucco|windows|ledge))/;       // these never throw a shadow worth drawing

const lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class RealLight {
  constructor({ THREE, renderer, scene, camera, place, dog = null, cover = null, world = null, start = .645, quality = 1 }) {
    Object.assign(this, { T: THREE, renderer, scene, camera, place, dog, cover }); const V3 = (...a) => new THREE.Vector3(...a);
    this.clock = 0; this.time = start * DAY; this.night = 0; this.race = null; this.running = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true;
    const none = this.shade(1);
    this.u = {
      uSunDir: { value: V3(0, 1, 0) }, uSunCol: { value: V3() }, uSkyTop: { value: V3() }, uSkyLow: { value: V3() }, uSkyAmb: { value: V3() }, uGndAmb: { value: V3() }, uGlow: { value: V3() },
      uRo: { value: new THREE.Vector4(0, -99, 0, 0) }, uRoOn: { value: 0 }, uNight: { value: 0 }, uBlend: { value: 0 }, uFine: { value: quality }, uClock: { value: 0 },
      uShadeA: { value: none.depthTexture }, uShadeB: { value: none.depthTexture }, uShadeRo: { value: none.depthTexture }, uMatA: { value: new THREE.Matrix4() }, uMatB: { value: new THREE.Matrix4() }, uMatRo: { value: new THREE.Matrix4() },
      uLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 1)) }, uLampCol: { value: Array.from({ length: LAMPS }, () => V3()) },
      uMoonDir: { value: V3(-.42, .62, .66).normalize() }, uCloudLit: { value: V3() }, uCloudDark: { value: V3() }, uDisc: { value: V3() }, uAll: { value: V3() },
    };
    // the old painted sky steps aside
    for (const o of scene.children) if (o.isMesh && o.material?.side === THREE.BackSide && o.geometry?.type === 'SphereGeometry') o.visible = false;
    scene.fog = null; scene.background = this.back = new THREE.Color();
    this.paintPlace(); this.makeSky(); this.makeCasters(); this.pieces(); this.makeLamps(world?.lights || []); if (cover) this.paintCover(); if (dog) this.paintDog();
    this.fresh = true; this.palette();
  }

  setQuality(k) { this.u.uFine.value = k; }
  // Race ahead to the next night, or to the next morning when it is night.
  skip() { if (this.race) return; const dark = this.time > DAY - 8, to = dark ? LOOP + DAY * .075 : DAY + DUSK * .9; this.race = { from: this.time, to, t: 0, long: 4.2 }; }
  get hour() { return this.time < DAY ? this.time / DAY : 1 + (this.time - DAY) / (LOOP - DAY); }       // 0 sunrise, 1 sunset, 2 next sunrise

  // ---------- where the sun is. She lives at 41 degrees north, and it is always early summer
  sun(time) {
    time = ((time % LOOP) + LOOP) % LOOP; const out = new this.T.Vector3(), lat = .7155, dec = .384, most = Math.acos(-Math.tan(lat) * Math.tan(dec)) * .985;
    let up, H; const at = h => { const e = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)); return e; };
    if (time <= DAY) { const u = time / DAY * 2 - 1; H = most * (u + .085 * Math.sin(2 * Math.PI * u)); up = at(H); }        // it hurries a little around noon, when shadows are short
    else { const k = time - DAY; up = -(k < DUSK ? k / DUSK : k < DUSK + DARK ? 1 : 1 - (k - DUSK - DARK) / DAWN) * .28; H = k < DUSK + DARK * .5 ? most * (1 + .05 * k / DUSK) : -most * (1 + .05 * Math.max(0, LOOP - time) / DAWN); }
    const east = -Math.cos(dec) * Math.sin(H), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H), a = Math.atan2(north, -east) + .62, c = Math.cos(up);
    out.set(Math.cos(a) * c, Math.sin(up), Math.sin(a) * c); out.up = up * 57.2958; return out;
  }

  palette() {
    const u = this.u, s = this.sun(this.time), up = s.up, set = (v, a, b, t) => v.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
    let i = 0; while (i < LOOK.length - 2 && up < LOOK[i + 1][0]) i++;
    const A = LOOK[i], B = LOOK[i + 1], t = Math.max(0, Math.min(1, (A[0] - up) / (A[0] - B[0])));
    set(u.uSunCol.value, A[1], B[1], t); set(u.uSkyTop.value, A[2], B[2], t); set(u.uSkyLow.value, A[3], B[3], t); set(u.uSkyAmb.value, A[4], B[4], t); set(u.uGndAmb.value, A[5], B[5], t); set(u.uGlow.value, A[6], B[6], t);
    this.night = u.uNight.value = lerp(A[7], B[7], t); this.up = up;
    const moon = up < -4.5; u.uSunDir.value.copy(moon ? u.uMoonDir.value : s); this.toLight = u.uSunDir.value; this.moon = moon;
    u.uDisc.value.copy(up > -3 ? u.uSunCol.value : { x: 0, y: 0, z: 0 }); if (up > -3 && up < 4) u.uDisc.value.set(1.6, .7, .25);
    const S = u.uSunCol.value, K = u.uSkyAmb.value, G = u.uGlow.value, L = u.uSkyLow.value;
    u.uCloudLit.value.set(S.x * .34 + K.x * .5 + L.x * .18, S.y * .34 + K.y * .5 + L.y * .16, S.z * .36 + K.z * .5 + L.z * .16).addScaledVector(G, .10); u.uCloudDark.value.set(K.x * .72 + L.x * .20, K.y * .74 + L.y * .20, K.z * .80 + L.z * .22);
    u.uAll.value.set(S.x * .5 + K.x * .8, S.y * .5 + K.y * .8, S.z * .5 + K.z * .8); this.back.setRGB(L.x, L.y, L.z);
    if (this.dog) {
      const d = this.dog, hemi = d.lights.children[0], most = Math.max(S.x, S.y, S.z, .0001); d.sun.color.setRGB(S.x / most, S.y / most, S.z / most); d.sun.intensity = most * Math.PI * .54; d.sun.userData.dir.copy(this.toLight).multiplyScalar(3.9);
      hemi.color.setRGB(K.x * 1.04, K.y * .95, K.z * .80); hemi.groundColor.setRGB(u.uGndAmb.value.x * 1.25, u.uGndAmb.value.y * 1.25, u.uGndAmb.value.z * 1.25); hemi.intensity = Math.PI * .66;
    }
  }

  // ---------- the house and yard
  paintPlace() {
    const T = this.T, seen = new Map(); this.leaf = null;
    // things with stored directions (round things, leaves, lit windows) and flat ones get their own copy of a material they share
    const flat = new Map(), faces = new Set(); this.place.traverse(o => { if (o.isMesh && o.geometry.attributes._face) faces.add(o.material); });
    this.place.traverse(o => { if (!o.isMesh || o.geometry.attributes._face || !faces.has(o.material)) return; let c = flat.get(o.material); if (!c) { c = o.material.clone(); c.onBeforeCompile = o.material.onBeforeCompile; c.customProgramCacheKey = o.material.customProgramCacheKey; flat.set(o.material, c); } o.material = c; });
    this.place.traverse(o => {
      if (!o.isMesh || seen.has(o.material)) return; const m = o.material, before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), name = m.name, leaf = name === 'leaves', glass = name === 'trim', room = name === 'windows';
      seen.set(m, 1); if (leaf) this.leaf = m; const face = !!o.geometry.attributes._face, kind = { value: new T.Vector4(...(KIND[name] || [0, .02, 14]), /^(grass|far_ground)$/.test(name) ? 1 : 0) };
      m.defines = { ...(m.defines || {}), ...(leaf ? { LEAF: 1 } : {}), ...(face ? { FACE: 1 } : {}), ...(glass ? { GLASS: 1 } : {}), ...(room ? { ROOM: 1 } : {}) }; m.fog = false;
      m.onBeforeCompile = (s, r) => {
        before?.call(m, s, r); Object.assign(s.uniforms, this.u, { uKind: kind });
        s.vertexShader = '#ifdef FACE\nattribute vec3 _face;\n#endif\nvarying vec3 vWorld, vFace, vCam; uniform float uClock;\n' + s.vertexShader.replace('#include <project_vertex>', (leaf ? `{ // tall trees lean slowly, more the higher up
          float high = max(position.y + 1.5, 0.), g = sin(uClock * .23 + position.x * .03) * .5 + .8; transformed.x += (sin(uClock * .71 + position.x * .16 + position.z * .11) + .4 * sin(uClock * 1.63 + position.z * .3)) * high * high * .00062 * g; transformed.z += sin(uClock * .58 + position.z * .15 + 1.) * high * high * .00042 * g; }
          ` : '') + `#include <project_vertex>
          vWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vCam = mvPosition.xyz;
#ifdef FACE
 vFace = _face;
#else
 vFace = vec3(0.);
#endif`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON + PLACE_FRAG)
          .replace('#include <color_fragment>', 'vec3 picture = diffuseColor.rgb; float open = 1.;\n#ifdef USE_COLOR_ALPHA\n diffuseColor.rgb *= vColor.rgb; open = vColor.a;\n#endif')
          .replace('#include <opaque_fragment>', 'outgoingLight = lightUp(diffuseColor.rgb, open, picture);\n#include <opaque_fragment>').replace('#include <fog_fragment>', '');
      };
      m.customProgramCacheKey = () => 'light_' + name + face + (key ? key() : ''); m.needsUpdate = true;
    });
  }

  // Big parts wrap all the way around the lot. Drawn in smaller pieces, whatever is behind the camera costs nothing.
  // The whole part stays in place under its own name, hidden, for physics and anything else that looks it up.
  pieces() {
    const T = this.T, all = []; this.place.updateMatrixWorld(true); this.place.traverse(o => { if (o.isMesh && o.name !== 'gate' && o.geometry.index.count > 4500) all.push(o); }); const v = new T.Vector3();
    for (const o of all) {
      const g = o.geometry, I = g.index.array, P = g.attributes.position, cell = /beyond/.test(o.name) ? 26 : 10, n = P.count, at = new Float32Array(n * 3), bins = new Map();
      for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3);
      for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, k = Math.floor((at[a] + at[b] + at[c]) / 3 / cell + .5) * 1000 + Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / 3 / cell); let q = bins.get(k); if (!q) bins.set(k, q = []); q.push(i); }
      const J = new I.constructor(I.length), index = new T.BufferAttribute(J, 1), back = o.matrixWorld.clone().invert(); let w = 0;
      for (const q of bins.values()) {
        const from = w, box = new T.Box3(); for (const i of q) for (let j = 0; j < 3; j++) { const x = I[i + j]; J[w++] = x; box.expandByPoint(v.fromArray(at, x * 3)); }
        const p = new T.BufferGeometry(); p.setIndex(index); for (const [name, a] of Object.entries(g.attributes)) p.setAttribute(name, a); p.setDrawRange(from, w - from); p.boundingSphere = box.getBoundingSphere(new T.Sphere()); p.boundingSphere.radius += .4; p.boundingSphere.applyMatrix4(back);
        const m = new T.Mesh(p, o.material); m.matrixAutoUpdate = false; m.matrix.copy(o.matrix); m.name = 'piece_of_' + o.name; m.raycast = () => {}; o.parent.add(m); m.updateMatrixWorld(true);
      }
      o.visible = false;
    }
  }

  paintCover() {
    for (const l of this.cover.layers) {
      const m = l.material, before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.defines = { ...(m.defines || {}), REAL_LIGHT: 1 }; m.fog = false;
      m.onBeforeCompile = (s, r) => {
        before(s, r); Object.assign(s.uniforms, this.u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON + `
          vec3 bladeLight(vec3 at, float up, float open, float lean) {
            vec3 V = normalize(cameraPosition - at); float see = seeSun(at + vec3(0., .05, 0.), 0.) * seeRo(at + vec3(0., .02 + .05 * up, 0.), .004), high = uSunDir.y;
            vec3 thru = vec3(.95, 1.10, .40) * pow(max(dot(-V, uSunDir), 0.), 3.) * up * .75;
            return uSunCol * see * (high * .62 + .16 + lean * .5 + thru) + skyLight(vec3(0., 1., 0.), .20 + .80 * open) + lamps(at, vec3(0., 1., 0.), .4) * (.5 + .5 * open);
          }`);
        s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '');
      };
      m.customProgramCacheKey = () => 'light_' + key; m.needsUpdate = true;
    }
  }

  // Ro stands in the same shadows. Two small lamps follow her at night.
  paintDog() {
    const T = this.T, d = this.dog, own = [d.object]; d.setLight = () => {}; this.near = [0, 1].map(() => { const p = new T.PointLight(0xffffff, 0, 0, 2); this.scene.add(p); return p; });
    const s = d.sun.shadow; s.radius = 3; s.camera.far = 9; s.camera.updateProjectionMatrix();
    for (const o of d.shadow.children) if (o.material?.isShadowMaterial) o.scale.setScalar(0); else { this.blob = o; }
    own.forEach(o => this.add(o));
  }

  // Put something else into this light. Things drawn with a plain, unlit material just get darker and lighter with the day.
  add(object) {
    object.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) {
      if (m.userData.inLight) continue; m.userData.inLight = true; const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), lit = m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial; m.fog = false;
      m.onBeforeCompile = (s, r) => {
        before?.call(m, s, r);
        if (!lit) { s.uniforms.uAll = this.u.uAll; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAll;').replace('#include <opaque_fragment>', 'outgoingLight *= uAll;\n#include <opaque_fragment>'); return; }
        Object.assign(s.uniforms, this.u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vInYard;').replace('#include <project_vertex>', '#include <project_vertex>\nvInYard = (modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInYard;\n' + COMMON).replace('#include <lights_fragment_begin>', 'float inSun = seeSun(vInYard + uSunDir * .03, uFine > .5 ? .0007 : 0.);\n' + T_LIGHTS(this.T));
      };
      m.customProgramCacheKey = () => 'yard_' + (key ? key() : ''); m.needsUpdate = true;
    } });
  }

  // ---------- sky
  makeSky() {
    const T = this.T, N = 256, px = new Uint8Array(N * N * 4), grid = (n, s) => { let a = s; const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) { a = a * 16807 % 2147483647; g[i] = a / 2147483647; } return g; };
    const sm = t => t * t * (3 - 2 * t), layer = seed => { const o = [[6, .55], [13, .27], [29, .18]].map(([n, w], k) => [n, w, grid(n, seed * 97 + k * 31 + 7)]); return (x, y) => { let v = 0; for (const [n, w, g] of o) { const a = x * n, b = y * n, i = Math.floor(a), j = Math.floor(b), u = sm(a - i), z = sm(b - j), G = (p, q) => g[(q % n) * n + p % n]; v += w * lerp(lerp(G(i, j), G(i + 1, j), u), lerp(G(i, j + 1), G(i + 1, j + 1), u), z); } return v; }; };
    const f = [layer(3), layer(11), layer(23)]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; for (let c = 0; c < 3; c++) px[k + c] = 255 * f[c](x / N, y / N); px[k + 3] = 255; }
    const tex = new T.DataTexture(px, N, N); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { ...this.u, uNoise: { value: tex } }, vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: COMMON + SKY_FRAG });
    this.sky = new T.Mesh(new T.BoxGeometry(2, 2, 2), m); this.sky.frustumCulled = false; this.sky.renderOrder = .5; this.sky.name = 'real_sky'; this.sky.raycast = () => {}; this.scene.add(this.sky);
  }

  // ---------- shadows of everything that stands still. Two pictures from the sun, one fading into the next
  shade(size) {
    const T = this.T, t = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, type: T.UnsignedByteType, magFilter: T.NearestFilter, minFilter: T.NearestFilter, generateMipmaps: false, stencilBuffer: false });
    t.depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType); t.depthTexture.compareFunction = T.LessEqualCompare; t.depthTexture.magFilter = t.depthTexture.minFilter = T.LinearFilter;
    if (size === 1) { const old = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(t); this.renderer.clear(); this.renderer.setRenderTarget(old); } return t;
  }
  makeCasters() {
    const T = this.T, solid = new T.ShaderMaterial({ side: T.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
    const leaf = new T.ShaderMaterial({ side: T.DoubleSide, colorWrite: false, uniforms: { map: { value: this.leaf?.map } }, vertexShader: 'varying vec2 vU; varying vec3 vP; void main() { vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec3 vP; void main() { if (vP.y > 6.5 && (abs(vP.x) > 15.5 || vP.z > 18.5 || vP.z < -34.)) discard; /* trees past the lot stay low, or the house would never see the evening sun */ if (texture2D(map, vU, -1.).a < .42) discard; gl_FragColor = vec4(1.); }' });
    this.stage = new T.Scene(); this.casters = []; this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 1, 400); this.place.updateMatrixWorld(true);
    this.place.traverse(o => { if (!o.isMesh || HIDDEN.test(o.name) || o.name.startsWith('piece_of_')) return; const all = o.geometry.index.count;
      for (let from = 0; from < all; from += BITE * 3) { let g = o.geometry; if (all > BITE * 3) { g = new T.BufferGeometry(); g.setIndex(o.geometry.index); g.setAttribute('position', o.geometry.attributes.position); if (o.geometry.attributes.uv) g.setAttribute('uv', o.geometry.attributes.uv); g.setDrawRange(from, Math.min(BITE * 3, all - from)); }
        const c = new T.Mesh(g, o.material === this.leaf ? leaf : solid); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.frustumCulled = false; c.userData.of = o; c.userData.size = Math.min(BITE, (all - from) / 3); c.visible = false; this.stage.add(c); this.casters.push(c); } });
    this.maps = [this.shade(MAP), this.shade(MAP)]; this.front = 0; this.at = -1; this.fade = 0; this.u.uShadeA.value = this.maps[0].depthTexture; this.u.uShadeB.value = this.maps[1].depthTexture;
    const b = new T.Box3(new T.Vector3(-15.5, -3.2, -34), new T.Vector3(15.5, 9.5, 20.5)); this.corners = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) this.corners.push(new T.Vector3(x, y, z));
  }
  aim(dir) {     // fit the lot into the picture, seen from the sun
    const e = this.eye, v = new this.T.Vector3(); e.position.copy(dir).multiplyScalar(160).add(v.set(0, 0, -7)); e.up.set(0, 1, 0); if (Math.abs(dir.y) > .97) e.up.set(0, 0, -1); e.lookAt(0, 0, -7); e.updateMatrixWorld(); e.matrixWorldInverse.copy(e.matrixWorld).invert();
    let l = 1e9, r = -1e9, t = -1e9, b = 1e9; for (const c of this.corners) { v.copy(c).applyMatrix4(e.matrixWorldInverse); l = Math.min(l, v.x); r = Math.max(r, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y); }
    Object.assign(e, { left: l, right: r, top: t, bottom: b, near: 20, far: 300 }); e.updateProjectionMatrix();
    return new this.T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
  }
  draw(map, from, to, first) {
    const r = this.renderer, old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate; this.casters.forEach((c, i) => { c.visible = i >= from && i < to; if (c.visible) { const o = c.userData.of; c.matrix.copy(o.matrixWorld); c.matrixWorldNeedsUpdate = true; } });
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.autoClear = false; r.setRenderTarget(map); if (first) r.clear(true, true, false); r.render(this.stage, this.eye); r.setRenderTarget(old); r.autoClear = auto; r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = need;
  }
  shadows(dt) {
    const n = this.casters.length, u = this.u, back = 1 - this.front, setBlend = k => { u.uBlend.value = this.front === 0 ? k : 1 - k; };
    if (this.fresh) { this.fresh = false; (this.front ? u.uMatB : u.uMatA).value.copy(this.aim(this.toLight)); this.draw(this.maps[this.front], 0, n, true); this.drawn = this.toLight.clone(); this.at = -1; this.fade = 0; setBlend(0); }
    const long = this.race ? .22 : STEP;
    if (this.at < 0) {        // begin the next picture, for where the sun will be when it has faded in
      if (this.moon && this.drawn.distanceTo(this.toLight) < .01) return;
      const s = this.sun(this.time + (this.race ? 0 : long)), dir = s.up < -4.5 ? u.uMoonDir.value : s; if (dir.y < .012) { dir.y = .012; dir.normalize(); }
      (back ? u.uMatB : u.uMatA).value.copy(this.aim(dir)); this.next = dir.clone(); this.view = { p: this.eye.position.clone(), q: this.eye.quaternion.clone(), b: [this.eye.left, this.eye.right, this.eye.top, this.eye.bottom] }; this.at = 0; this.fade = 0;
    }
    if (this.at < n) { let some = this.at, sum = 0; while (some < n && (some === this.at || sum + this.casters[some].userData.size <= BITE)) sum += this.casters[some++].userData.size; if (this.race) some = n; this.draw(this.maps[back], this.at, some, this.at === 0); this.at = some; return; }
    this.fade += dt / long; setBlend(soft(0, 1, this.fade)); if (this.fade >= 1) { this.front = back; this.drawn = this.next; this.at = -1; this.fade = 0; setBlend(0); }
  }

  // ---------- lamps
  makeLamps(list) {
    const T = this.T; this.lamps = list.map((l, i) => ({ at: new T.Vector3(...l.at), kind: l.kind, reach: l.reach ?? 6, color: new T.Vector3(...(l.color || [1, .62, .28])).multiplyScalar(l.power ?? 1), k: 0, order: (i * .618) % 1 }));
    const seen = this.lamps.filter(l => l.kind !== 'window' && l.kind !== 'fire'), g = new T.BufferGeometry(), P = new Float32Array(seen.length * 3), S = new Float32Array(seen.length * 2); seen.forEach((l, i) => { l.at.toArray(P, i * 3); S[i * 2] = l.kind === 'path' ? .42 : l.kind === 'wall' ? .60 : l.kind === 'fire' ? 1.5 : .95; S[i * 2 + 1] = l.order; }); this.seen = seen;
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aSize', new T.BufferAttribute(S, 2));
    this.halo = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...this.u, uTall: { value: 400 } }, vertexShader: 'attribute vec2 aSize; uniform float uTall, uNight, uClock; varying float vOn; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - .16 / max(length(p.xyz), .4); float fire = step(1.2, aSize.x); vOn = smoothstep(.35 + .3 * aSize.y, .5 + .3 * aSize.y, uNight) * mix(1., .8 + .2 * sin(uClock * 9.) * sin(uClock * 5.3), fire); gl_Position = projectionMatrix * p; gl_PointSize = min(aSize.x * uTall / max(-p.z, .3), 420.); }', fragmentShader: 'varying float vOn; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1. || vOn < .01) discard; float k = 1. - r; gl_FragColor = vec4(vec3(1., .66, .32) * (k * k * .20 + pow(k, 9.) * 1.8) * vOn, 1.);\n#include <colorspace_fragment>\n}' }));
    this.halo.frustumCulled = false; this.halo.renderOrder = 30; this.halo.raycast = () => {}; this.scene.add(this.halo);
    const fire = this.lamps.find(l => l.kind === 'fire'); if (!fire) return;
    this.makeFire(list.find(l => l.kind === 'fire'));
  }
  // Flames that lick up in tongues from between the logs, embers that breathe under them, and a few sparks going up the chimney
  makeFire(f) {
    const T = this.T, box = new T.Group(), u = { uClock: this.u.uClock, uNight: this.u.uNight, uNoise: this.sky.material.uniforms.uNoise }; box.position.set(...(f.flame || f.at)); box.position.y -= .245; box.rotation.y = f.turn || 0;
    const glow = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending };
    const flame = (w, h, seed, power) => new T.Mesh(new T.PlaneGeometry(w, h).translate(0, h / 2, 0), new T.ShaderMaterial({ ...glow, uniforms: { ...u, uSeed: { value: seed }, uPower: { value: power } }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; uniform float uClock, uNight, uSeed, uPower; uniform sampler2D uNoise;
        void main() {
          vec2 p = vec2(vU.x * 2. - 1., vU.y); float t = uClock + uSeed * 7.3;
          vec3 a = texture2D(uNoise, vec2(p.x * .16 + uSeed, p.y * .13 - t * .17)).rgb, b = texture2D(uNoise, vec2(p.x * .46 - uSeed, p.y * .30 - t * .41)).rgb;
          float x = p.x + ((a.r - .5) * 1.15 + (b.g - .5) * .55) * p.y, heat = 0.;
          for (int i = 0; i < 6; i++) { float k = float(i), c = (k - 2.5) * .29 + .05 * sin(t * 1.3 + k * 2.4), life = texture2D(uNoise, vec2(k * .173 + uSeed, t * .075)).r;
            float top = (1.02 - .62 * abs(c)) * (.42 + .95 * smoothstep(.28, .72, life)), y = p.y / top, w = .215 * pow(max(1. - y, 0.), .62) * (.55 + .8 * smoothstep(0., .22, y)) + .002; float d = abs(x - c - .10 * y * sin(t * 2.1 + k * 1.7)) / w;
            heat += smoothstep(1., .05, d) * (1.08 - y) * step(y, 1.); }
          heat -= (1. - b.b) * .42 * (.35 + p.y) + smoothstep(.80, 1., abs(p.x)) * 1.5; float body = smoothstep(.10, .34, heat) * smoothstep(0., .05, p.y);
          vec3 c = mix(vec3(.95, .13, .012), vec3(1.55, .50, .045), smoothstep(.12, .48, heat)); c = mix(c, vec3(1.9, 1.15, .30), smoothstep(.45, .95, heat)); c = mix(c, vec3(2.1, 1.75, .95), smoothstep(.95, 1.55, heat) * smoothstep(.55, .05, p.y));
          gl_FragColor = vec4(c * body * uPower * smoothstep(.35, .7, uNight), 1.);
          #include <colorspace_fragment>
        }` }));
    const back = flame(.98, .62, .37, .34), mid = flame(.86, .68, .11, .46), front = flame(.60, .40, .71, .30); back.position.z = -.14; mid.position.z = -.02; front.position.z = .11;
    const coals = new T.Mesh(new T.PlaneGeometry(.98, .46).rotateX(-Math.PI / 2), new T.ShaderMaterial({ ...glow, uniforms: u, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vU; uniform float uClock, uNight; uniform sampler2D uNoise; void main() { vec2 p = vU * 2. - 1.; float n = texture2D(uNoise, vU * vec2(1.9, .9)).b, m = texture2D(uNoise, vU * .6 + uClock * .035).r; float k = smoothstep(.42, .70, n * .75 + m * .35) * smoothstep(1., .35, length(p * vec2(.95, 1.))); gl_FragColor = vec4(mix(vec3(.9, .10, .01), vec3(1.9, .75, .14), k) * k * 1.3 * smoothstep(.3, .6, uNight), 1.);\n#include <colorspace_fragment>\n}' })); coals.position.y = -.05;
    const n = 16, g = new T.BufferGeometry(), P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = i / n; P[i * 3 + 1] = i * .618 % 1; P[i * 3 + 2] = i * .381 % 1; } g.setAttribute('position', new T.BufferAttribute(P, 3));
    const sparks = new T.Points(g, new T.ShaderMaterial({ ...glow, uniforms: { ...u, uTall: this.halo.material.uniforms.uTall }, vertexShader: 'uniform float uClock, uTall, uNight; varying float vK; void main() { float l = fract(uClock * (.28 + .25 * position.y) + position.x); vec3 p = vec3((position.y - .5) * .62 + .10 * sin(l * 9. + position.x * 40.) * l, .10 + l * 1.05, (position.z - .5) * .22); vK = (1. - l) * smoothstep(0., .1, l) * smoothstep(.4, .7, uNight) * step(.45, fract(position.x * 7.3 + floor(uClock * (.28 + .25 * position.y) + position.x) * .37)); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = max(.011 * uTall / max(-q.z, .3), 1.5); }',
      fragmentShader: 'varying float vK; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1. || vK < .01) discard; gl_FragColor = vec4(vec3(2., .85, .22) * vK * (1. - r * r), 1.);\n#include <colorspace_fragment>\n}' }));
    [coals, back, mid, sparks, front].forEach((m, i) => { m.renderOrder = 29 + i * .1; m.raycast = () => {}; m.frustumCulled = false; box.add(m); }); this.flame = box; this.scene.add(box); this.tongues = [back, mid, front]; this.turn = box.rotation.y;
  }
  light(dt) {
    const u = this.u, eye = this.camera.position, on = this.night > .02; this.halo.visible = on; if (this.flame) this.flame.visible = on; this.halo.material.uniforms.uTall.value = this.renderer.getDrawingBufferSize(new this.T.Vector2()).y / (2 * Math.tan(this.camera.fov * .00872665));
    if (!on) { for (const c of u.uLampCol.value) c.setScalar(0); this.near?.forEach(p => { p.intensity = 0; }); return; }
    for (const l of this.lamps) { l.d = l.at.distanceTo(eye) - l.reach; const go = soft(.35 + .3 * l.order, .5 + .3 * l.order, this.night) * soft(20, 13, l.d); l.k = go * (l.kind === 'fire' ? .86 + .12 * Math.sin(this.clock * 7.1) * Math.sin(this.clock * 4.3 + 1) + .07 * Math.sin(this.clock * 13.7) + .05 * Math.sin(this.clock * 2.1) : 1); }
    if (this.tongues) { const a = Math.atan2(eye.x - this.flame.position.x, eye.z - this.flame.position.z) - this.turn, t = Math.max(-.6, Math.min(.6, Math.atan2(Math.sin(a), Math.cos(a)))); for (const m of this.tongues) m.rotation.y = t; }
    const by = [...this.lamps].sort((a, b) => a.d - b.d);
    for (let i = 0; i < LAMPS; i++) { const l = by[i]; if (!l) { u.uLampCol.value[i].setScalar(0); continue; } u.uLampAt.value[i].set(l.at.x, l.at.y, l.at.z, l.kind === 'path' ? -l.reach : l.reach); u.uLampCol.value[i].copy(l.color).multiplyScalar(l.k); }
    if (this.near) { const p = this.dog.object.position; for (const l of this.lamps) { const q = l.at.distanceToSquared(p); l.near = l.k * Math.max(0, 1 - q / (l.reach * l.reach)) ** 2 / (.35 + q); } by.sort((a, b) => b.near - a.near); this.near.forEach((s, i) => { const l = by[i]; if (!l || l.near <= 0) { s.intensity = 0; return; } s.position.copy(l.at); s.distance = l.reach; s.color.setRGB(l.color.x, l.color.y, l.color.z); s.intensity = l.k * Math.PI * .9; }); }
  }

  update(dt, ro) {
    dt = Math.min(dt, .1); this.clock += dt; this.u.uClock.value = this.clock;
    if (this.race) { const r = this.race; r.t = Math.min(1, r.t + dt / r.long); this.time = lerp(r.from, r.to, soft(0, 1, r.t)); if (r.t >= 1) this.race = null; }
    else if (this.running) this.time += dt; if (this.time >= LOOP && !this.race) this.time -= LOOP;
    this.palette(); this.shadows(dt); this.light(dt);
    if (ro) this.u.uRo.value.set(ro.x, ro.y + .10, ro.z, 1);
    if (this.dog) { const s = this.dog.sun.shadow, t = s.map?.depthTexture; if (t?.compareFunction) { this.u.uShadeRo.value = t; this.u.uMatRo.value = s.matrix; this.u.uRoOn.value = this.dog.object.visible ? 1 : 0; } if (this.blob) this.blob.scale.setScalar(.0001); }
  }
}

const T_LIGHTS = T => T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= inSun;');
