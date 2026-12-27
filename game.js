// Betty Lou's Farm Hop: hop across the farm before the sun sets, then grow the Fish Pond back home.
// One cell = one world unit. Row r sits at z = -r, so "forward" is -z.
// Playable columns are -COLS..COLS. The world is drawn wider than that, and
// the cells outside the playable strip are shaded darker, like Crossy Road.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createMusic, songHit, chordArp, chordAt, SCALES, SONGS, SEASONAL, inScale } from './music.js';
import { STRINGS, LANGS } from './lang.js';
import { joinFarm } from './guest.js';
import { createAccount } from './account/tuko-account.js';
import { createWinter } from './winter.js';
import { UPDATES } from './updates.js';

// ---------- moving house ----------
// Each website keeps its own saves, so the old address (tuckermills.com/farmhop)
// forwards here with the farm in the link: #move=<the bl-* settings as JSON>.
// It's taken only if this browser has no farm here yet, before anything reads a
// setting, and the link is tidied up straight away.
(() => {
  const m = location.hash.match(/[#&]move=([^&]*)/);
  if (!m) return;
  try {
    const here = Object.keys(localStorage).some(k => k.startsWith('bl-'));
    const farm = JSON.parse(decodeURIComponent(m[1]));
    if (!here && farm && typeof farm === 'object') {
      for (const [k, v] of Object.entries(farm)) if (/^bl-[\w-]+$/.test(k) && typeof v === 'string' && v.length < 4000) localStorage.setItem(k, v);
    }
  } catch { /* a broken link just starts a new farm */ }
  history.replaceState(null, '', location.pathname + location.search);
})();

// ---------- language ----------
// English, Spanish or Mandarin; the device's language picks the first time, Settings after that.
const guessLang = () => { const n = (navigator.language || 'en').toLowerCase(); return n.startsWith('es') ? 'es' : n.startsWith('zh') ? 'zh' : 'en'; };
let lang = (() => { try { const v = JSON.parse(localStorage.getItem('bl-lang')); return STRINGS[v] ? v : guessLang(); } catch { return guessLang(); } })();
// t('death.squash'), t('best', { n: 3 }): falls back to English for anything missing.
function t(key, vars = {}) {
  const get = L => key.split('.').reduce((o, k) => (o == null ? o : o[k]), STRINGS[L]);
  const s = get(lang) ?? get('en') ?? key;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s;
}
const heroName = id => t('heroes.' + id);

// ---------- a friend's farm ----------
// An invite link (#join=<room>) opens the game as a guest on the host's farm:
// before anything reads a setting, wait for the host to send it (guest.js). The
// farm's settings then come from the host and are only kept in memory, so this
// device's own farm is never touched.
const FARM_KEYS = ['bl-owned', 'bl-decor', 'bl-layout', 'bl-pond', 'bl-bunk', 'bl-stage', 'bl-sushibar', 'bl-porch', 'bl-dance', 'bl-coins', 'bl-top', 'bl-dnb', 'bl-song', 'bl-song-winter', 'bl-land', 'bl-wide', 'bl-ne', 'bl-nw', 'bl-key', 'bl-scale', 'bl-pumpkins', 'bl-canes', 'bl-wear', 'bl-cane-guitar', 'bl-organ', 'bl-pond-skins', 'bl-pond-skin'];
const joinArgs = new URLSearchParams(location.hash.slice(1));
const GUEST = /^[A-Za-z0-9_-]{22,64}$/.test(joinArgs.get('join') || '') ? joinArgs.get('join') : null;
// A signed-in guest has a farm of their own to go back to.
const signedIn = () => { try { return !!JSON.parse(localStorage.getItem('tuko-signed-in')); } catch { return false; } };   // (set by account/tuko-account.js)
const goHome = () => { history.replaceState(null, '', location.pathname + location.search); location.reload(); };
const guestNet = GUEST && window.FARMHOP_RELAY_URL
  ? await joinFarm(GUEST, joinArgs.get('relay') || window.FARMHOP_RELAY_URL, t, () => { try { return sessionStorage.getItem('bl-guest-hero') || JSON.parse(localStorage.getItem('bl-hero')); } catch { return null; } },
    () => { try { return { sup: !!JSON.parse(localStorage.getItem('bl-supporter')) }; } catch { return {}; } }, signedIn() ? goHome : null)
  : null;
let guestKeys = guestNet ? { ...guestNet.farm.keys, 'bl-owned-v2': true } : null;
let guestKey = guestNet?.farm.me || null;   // which hopper on the farm is ours: 'p' + our slot
const farmKey = k => FARM_KEYS.includes(k) || k === 'bl-hero' || k === 'bl-owned-v2';
let onFarmSave = null;   // the host tells its guests when the farm changes
let onLocalSave = null;  // ...and the Google account gets a copy

// ---------- tuning ----------
const COLS = 4;                 // playable columns either side of centre
const VIS = 16;                 // columns drawn either side
const SPAN = 2 * VIS + 10;      // loop length that moving things wrap around
const AHEAD = 27, BEHIND = 22;  // rows kept around the camera
const HOP_T = 0.13;             // seconds per hop
const CAM_OFF = new THREE.Vector3(2.4, 5.6, 7.2); // behind-right, a low 36° look across the fields
const _feet = new THREE.Vector3();
// Is a spot on the ground (x, z) below the bottom edge of the screen? Hoppers can't back off-screen.
const _view = new THREE.Vector3();
const belowScreen = (x, z, cam = camera) => {
  _feet.set(x, 0, z);
  // The Behind camera follows the hopper back, so there only stepping under or behind it is ruled out.
  if (cam.isPerspectiveCamera) return _view.copy(_feet).applyMatrix4(cam.matrixWorldInverse).z > -1.5;
  return _feet.project(cam).y < -0.92;
};
const RAINBOW = [0xff4b4b, 0xff9a2e, 0xffd93b, 0x5fd35f, 0x46a6ff, 0x9b6bff];
const GREENS = [0x5cb83a, 0x4faa38, 0x68c444, 0x55b03f];

// rnd is Math.random, except while a lane of the road is being built: then it's
// that row's own seeded generator, so every screen in Co-Op Hop builds the same road.
let rnd = Math.random;
const rand = (a, b) => a + rnd() * (b - a);
const ri = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
function seeded(seed) {   // mulberry32: small, quick, and the same everywhere
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rowSeed = (r, salt = 0) => (Math.imul(game.seed, 2654435761) ^ Math.imul(r + 4096, 40503) ^ Math.imul(salt + 1, 9973)) >>> 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const colKey = (r, g, b) => Math.round(r * 1000) * 1e6 + Math.round(g * 1000) * 1e3 + Math.round(b * 1000);   // a colour as a number, to look it up by
// Difficulty. The opening is calm: OPEN rows of plain grass, the centre column
// kept clear on grass until STRAIGHT, one hazard lane at a time, slow traffic
// with wide gaps. warm() fades that easing out; diff() keeps ramping speed and
// density after that. Tougher hazards unlock by row.
// PACE stretches every one of those distances: at PACE 2 the curve climbs half
// as fast as at PACE 1 (row 100 plays like row 50 did), and full difficulty
// arrives at row 460 instead of 230. Row numbers below are in PACE-1 terms.
const PACE = 2;
const OPEN = 8 * PACE, STRAIGHT = 25 * PACE;
const UNLOCK = Object.fromEntries(Object.entries({ pasture: 8, water: 10, pads: 15, wagon: 18, multiRoad: 20, wheat: 25, geese: 25, kayak: 30, bull: 40, crops: 60, pastureBull: 80 }).map(([k, v]) => [k, v * PACE]));
const diff = r => clamp((r - 10 * PACE) / (220 * PACE), 0, 1);
const warm = r => clamp(r / (60 * PACE), 0, 1);
const speedK = r => 0.6 + 0.4 * warm(r);
const gapK = r => 1.7 - 0.7 * warm(r);

const store = {
  get(k, d) {
    if (guestKeys && farmKey(k)) return guestKeys[k] ?? d;
    try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    if (guestKeys && farmKey(k)) { guestKeys[k] = v; return; }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ }
    if (FARM_KEYS.includes(k)) onFarmSave?.();
    onLocalSave?.();   // signed in: copied to the account a few seconds later
  },
};

// ---------- the season's event ----------
// One event runs at a time: the first here that isn't over (once they all are, the last, over
// and done with). Each turns the hopping road into something else for a while (the engine is
// called "spooky" after the first of them): its own pickup starts it, its own currency (purse)
// comes up in place of sunflowers, and its strings are in lang.js under `str`. until: midnight
// at the end of the last day, Pacific time. ?debug&season=spooky brings an old one back to look at.
const EVENTS = {
  spooky: { id: 'spooky', str: 'event', until: Date.UTC(2026, 10, 9, 8), purse: 'bl-pumpkins' },   // the Pumpkin Harvest: to Nov 8
  winter: { id: 'winter', str: 'winter', until: Date.UTC(2027, 0, 12, 8), purse: 'bl-canes' },     // Winter Wonderland: to Jan 11
};
const SEASON = (() => {
  const q = new URLSearchParams(location.search), asked = q.has('debug') && EVENTS[q.get('season')];
  if (asked) asked.until = Math.max(asked.until, Date.now() + 864e5);
  return asked || Object.values(EVENTS).find(e => Date.now() < e.until) || EVENTS.winter;
})();
const WINTER = SEASON.id === 'winter';
const eventOn = () => Date.now() < SEASON.until;
const ev = (key, v) => t(SEASON.str + '.' + key, v);   // the event's own words

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
// No antialias on the canvas itself: it only ever shows the finished picture; the scene is smoothed in rtColor.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;   // soft-edged shadows, so they blend rather than step

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2f6e3a);
const orthoCam = new THREE.OrthographicCamera(-5, 5, 5, -5, -60, 120);
const perspCam = new THREE.PerspectiveCamera(60, 1, 0.3, 80);
let camera = orthoCam;   // the active camera: orthoCam for the farm, Classic and Low; perspCam for Behind
const GROUND_BG = scene.background;

const hemi = new THREE.HemisphereLight(0xfff4ec, 0x7d6fa8, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3dc, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);
// The sun's shadow covers ±half around what's in view, and its push off each surface
// grows with the size of a shadow-map texel. Too little push and the ground fills with
// stripes of false shadow ("acne"), and phones (smaller maps, less exact GPUs) show it first.
function setShadowSpan(half = sun.shadow.camera.right) {
  const sc = sun.shadow.camera;
  if (sc.right !== half) {
    Object.assign(sc, { left: -half, right: half, top: half, bottom: -half });
    sc.updateProjectionMatrix();
  }
  sun.shadow.normalBias = Math.max(0.02, 2 * half / sun.shadow.mapSize.x * 1.5);
}
setShadowSpan();
const SUN_OFF = new THREE.Vector3(-5, 12, 4);

// ---------- graphics quality ----------
// High is the full picture. Medium and Low draw fewer pixels (the ink lines are
// redrawn at screen size, so they stay crisp), use a smaller shadow map and, on Low,
// skip edge smoothing. Auto starts where it last settled and steps down if frames drop.
const QUALITY = {
  high: { scale: dpr => Math.min(dpr, 2), samples: 4, shadow: 2048 },
  medium: { scale: dpr => Math.min(dpr, 1.5), samples: 4, shadow: 1024 },
  low: { scale: dpr => Math.max(0.75, Math.min(dpr, 1.25) * 0.8), samples: 0, shadow: 1024 },
};
const Q_LEVELS = ['high', 'medium', 'low'];
let gfx = store.get('bl-gfx', 'auto');
if (!QUALITY[gfx]) gfx = 'auto';
const autoQ = { level: QUALITY[store.get('bl-gfx-auto')] ? store.get('bl-gfx-auto') : 'high', dts: [], calm: 0, tried: false, noUp: false };
const qualityLevel = () => gfx === 'auto' ? autoQ.level : gfx;
let qualityNow = null;
function applyQuality() {
  const name = qualityLevel(), q = QUALITY[name];
  if (name === qualityNow) return;
  qualityNow = name;
  renderer.setPixelRatio(q.scale(window.devicePixelRatio || 1));
  if (rtColor.samples !== q.samples) { rtColor.samples = q.samples; rtColor.dispose(); }
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;   // three.js makes a new one at the new size
    setShadowSpan();
  }
  resize();
}
function setAuto(level) {
  autoQ.level = level;
  store.set('bl-gfx-auto', level);
  applyQuality();
  if (settingsOpen()) renderSettings();
}
// Fed the real time between frames. Two seconds under ~45 fps steps down a level;
// half a minute of smooth frames tries one step back up, once, and if that is
// too much it steps down again and stays there.
function watchFrames(dt) {
  if (gfx !== 'auto' || document.hidden || dt > 0.1) return;   // skip hitches from tab switches and loading
  const a = autoQ;
  a.dts.push(dt);
  if (a.dts.length < 120) return;
  const avg = a.dts.reduce((s, x) => s + x, 0) / a.dts.length;
  a.dts.length = 0;
  const i = Q_LEVELS.indexOf(a.level);
  if (avg > 1 / 45) {
    a.calm = 0;
    if (a.tried) a.noUp = true;
    if (i < Q_LEVELS.length - 1) setAuto(Q_LEVELS[i + 1]);
  } else if (avg < 1 / 58 && i > 0 && !a.noUp && ++a.calm >= 15) {
    a.calm = 0;
    a.tried = true;
    setAuto(Q_LEVELS[i - 1]);
  }
}

// ---------- cel shading ----------
// Lighting snaps to flat bands via a toon gradient, then a screen-space pass
// draws ink outlines wherever depth or surface direction jumps.
function ramp(levels) {
  const t = new THREE.DataTexture(new Uint8Array(levels), levels.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
// The look: a soft three-band toon with plum ink.
const look = { ramp: ramp([95, 175, 255]), sky: 0xfff4ec, ground: 0x7d6fa8, hemi: 1.15, sun: 2.9, ink: 0x2b1d33, inkMix: 0.9, line: 1, sat: 1 };
const toons = [];
const toon = opts => {
  const m = new THREE.MeshToonMaterial({ gradientMap: look.ramp, ...opts });
  toons.push(m);
  return m;
};

const INK = new THREE.Color(0x2b1d33);
const rtColor = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });   // no stencil: multisampled stencil costs ~8 ms a frame on Windows
rtColor.texture.colorSpace = THREE.SRGBColorSpace;
const rtNormal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
rtNormal.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);   // float depth: precise enough for perspective outlines
const normalMat = new THREE.MeshNormalMaterial();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const LAMP_MAX = 40;   // night lights on the screen at once
const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tColor: { value: rtColor.texture },
    tNormal: { value: rtNormal.texture },
    tDepth: { value: rtNormal.depthTexture },
    texel: { value: new THREE.Vector2() },
    texelN: { value: new THREE.Vector2() },
    depthRange: { value: camera.far - camera.near },
    persp: { value: 0 }, cnear: { value: 0.3 }, cfar: { value: 80 },
    fadeNear: { value: 20 }, fadeFar: { value: 38 },
    ink: { value: INK },
    inkMix: { value: 0.9 },
    grade: { value: new THREE.Color(1, 1, 1) },   // time-of-day tint over the whole picture
    sat: { value: 1 },
    // Night lights (torches, fireflies, the players' hoppers): ellipses on the screen
    // (centre and radii, in uv) where the night tint gives way to warm light.
    lamps: { value: Array.from({ length: LAMP_MAX }, () => new THREE.Vector4()) },
    lampS: { value: new Array(LAMP_MAX).fill(0) },
    lampC: { value: Array.from({ length: LAMP_MAX }, () => new THREE.Color(1, 0.96, 0.82)) },   // each halo's colour (warm white, unless it's something green, say)
    lampW: { value: new Array(LAMP_MAX).fill(1) },   // 1: warm torchlight; 0: white, so a glowing thing keeps its own colour; -1: plain white light, no halo (stage lighting)
    lampN: { value: 0 },
    lampK: { value: 0 },   // how dark it is: 0 in the day, 1 at night
    lampCol: { value: new THREE.Color(1, 0.8, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tColor, tNormal, tDepth;
    uniform vec2 texel, texelN;  // silhouette lines vs thinner interior lines
    uniform float depthRange;
    uniform float persp, cnear, cfar, fadeNear, fadeFar;
    uniform vec3 ink;
    uniform float inkMix, sat;
    uniform vec3 grade;
    uniform vec4 lamps[${LAMP_MAX}];
    uniform float lampS[${LAMP_MAX}];
    uniform float lampW[${LAMP_MAX}];
    uniform vec3 lampC[${LAMP_MAX}];
    uniform int lampN;
    uniform float lampK;
    uniform vec3 lampCol;
    varying vec2 vUv;
    // Orthographic depth is linear, so a flat (even sloped) surface has zero second
    // difference. With perspective the raw depth buffer is linear in 1/distance, which
    // keeps that property; the result is rescaled to world units below.
    float D(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      return persp > 0.5 ? (cfar - d * (cfar - cnear)) / (cnear * cfar) : d * depthRange;
    }
    vec3 N(vec2 uv) { return texture2D(tNormal, uv).xyz; }
    void main() {
      vec3 col = texture2D(tColor, vUv).rgb;
      float lit = 0., warm = 0., halo = 0.;
      vec3 haloC = vec3(0.);
      for (int i = 0; i < ${LAMP_MAX}; i++) {
        if (i >= lampN) break;
        vec2 q = (vUv - lamps[i].xy) / lamps[i].zw;
        float f = max(0., 1. - dot(q, q));
        lit += f * f * lampS[i];
        warm += f * f * lampS[i] * max(lampW[i], 0.);
        halo += f * lampS[i] * (lampW[i] < 0. ? 0. : 1. - lampW[i]);
        haloC += f * lampS[i] * (lampW[i] < 0. ? 0. : 1. - lampW[i]) * lampC[i];   // things that glow themselves (the players' sunflowers): a soft halo
      }
      vec3 tint = mix(vec3(1.), lampCol, warm / max(lit, 1e-4));
      lit = min(lit, 1.) * lampK;
      col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, sat), 0.) * mix(grade, max(grade, tint), lit) + tint * lit * 0.05 + min(haloC, vec3(1.)) * lampK * 0.28;
      vec2 dx = vec2(texel.x, 0.), dy = vec2(0., texel.y);
      float dc = D(vUv);
      // second difference: flat (even sloped) ground cancels out, steps don't
      float de = max(abs(D(vUv - dx) + D(vUv + dx) - 2. * dc), abs(D(vUv - dy) + D(vUv + dy) - 2. * dc));
      vec3 nc = N(vUv);
      vec2 nx = vec2(texelN.x, 0.), ny = vec2(0., texelN.y);
      float ne = max(max(distance(nc, N(vUv + nx)), distance(nc, N(vUv - nx))),
                     max(distance(nc, N(vUv + ny)), distance(nc, N(vUv - ny))));
      float fade = 1.0;
      if (persp > 0.5) {
        float L = 1.0 / dc;   // distance from the camera
        de *= L * L;
        fade = 1.0 - smoothstep(fadeNear, fadeFar, L);   // far lanes melt into the fog without ink
      }
      float edge = max(smoothstep(0.04, 0.09, de), smoothstep(0.25, 0.45, ne)) * fade;
      gl_FragColor = vec4(mix(col, ink, edge * inkMix), 1.);
      #include <colorspace_fragment>
    }`,
  depthTest: false,
  depthWrite: false,
});
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
renderer.shadowMap.autoUpdate = false;

const GLOW_LAYER = 1;
// Split screen draws each half with its own camera into its own part of the same
// targets; the outline pass then runs once over the whole picture (and inks the seam).
function renderCel() {
  const views = splitViews() || [null];
  const bg = scene.background;
  for (const rt of [rtColor, rtNormal]) {
    for (const v of views) {
      const cam = v ? v.cam : camera;
      if (v) { rt.viewport.set(...v.rect); rt.scissor.set(...v.rect); rt.scissorTest = true; }
      renderer.setRenderTarget(rt);
      if (rt === rtColor) {
        if (v) aimSun(v.x, v.z);
        renderer.shadowMap.needsUpdate = true;
        cam.layers.enable(GLOW_LAYER);    // glowing bits (fireflies) are drawn but get no ink outline
        cam.layers.enable(XRAY_LAYER);
        renderer.render(scene, cam);
        cam.layers.disable(GLOW_LAYER);
        cam.layers.disable(XRAY_LAYER);
      } else {
        scene.overrideMaterial = normalMat;
        scene.background = null;
        renderer.render(scene, cam);
        scene.overrideMaterial = null;
        scene.background = bg;
      }
    }
    rt.viewport.set(0, 0, rt.width, rt.height);
    rt.scissorTest = false;
  }
  renderer.setRenderTarget(null);
  placeLamps(views);
  renderer.render(postQuad, postCam);
}
let lineScale = 1;
function resizeCel() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  rtColor.setSize(size.x, size.y);
  rtNormal.setSize(size.x, size.y);
  // lines about 2 CSS px wide on phones, never thinner than one pixel
  const dpr = renderer.getPixelRatio();
  const px = Math.max(1, dpr * lineScale), pn = Math.max(1, dpr * Math.min(lineScale, 1));
  postMat.uniforms.texel.value.set(px / size.x, px / size.y);
  postMat.uniforms.texelN.value.set(pn / size.x, pn / size.y);
}
function applyLook() {
  const L = look;
  for (const m of toons) m.gradientMap = L.ramp;
  hemi.color.setHex(L.sky);
  hemi.groundColor.setHex(L.ground);
  hemi.intensity = L.hemi;
  sun.intensity = L.sun;
  INK.setHex(L.ink);
  postMat.uniforms.inkMix.value = L.inkMix;
  postMat.uniforms.sat.value = L.sat;
  lineScale = L.line;
  resizeCel();
}

// ---------- the farming day ----------
// Daylight (1 = full, 0 = night) runs down while you dawdle and comes back with
// every new row reached. When it runs out, night falls and the farming day is
// over. The drain matches the old camera creep: on average you need to reach
// that many new rows per second to keep the sun up.
const DAY_GAIN = 0.05;   // daylight per new row
const dayDrain = r => DAY_GAIN * (0.22 + 0.12 * warm(r) + 0.3 * diff(r));
// Lighting keyframes: daylight, sun colour, sun strength, sky, ground bounce,
// ambient strength, whole-picture tint, sun height (lower = longer shadows).
const DAY_KEYS = [
  [1.0, 0xfff3dc, 1.0, 0xfff4ec, 0x7d6fa8, 1.0, 0xffffff, 12, 0xa8dcff],    // midday
  [0.45, 0xffcf94, 1.0, 0xffe4c8, 0x8a6fa8, 0.95, 0xfff0dc, 7, 0xffd8b0],    // golden hour
  [0.2, 0xffd6c4, 0.8, 0xdcc8ff, 0x6a5aa0, 0.9, 0xece4fa, 4, 0xcdb6f0],    // dusk: lavender, grass stays green
  [0.0, 0xa8bcff, 0.5, 0x7088d0, 0x30306a, 0.72, 0x93a8ee, 6, 0x2c3470],    // night, moonlit blue
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
const mixHex = (a, b, t, out) => out.copy(_ca.setHex(a)).lerp(_cb.setHex(b), t);
function updateDay() {
  const d = clamp(game.light, 0, 1);
  let i = 0;
  while (i < DAY_KEYS.length - 2 && d < DAY_KEYS[i + 1][0]) i++;
  const A = DAY_KEYS[i], B = DAY_KEYS[i + 1], t = clamp((A[0] - d) / (A[0] - B[0]), 0, 1);
  mixHex(A[1], B[1], t, sun.color);
  sun.intensity = look.sun * lerp(A[2], B[2], t);
  mixHex(A[3], B[3], t, hemi.color);
  mixHex(A[4], B[4], t, hemi.groundColor);
  hemi.intensity = look.hemi * lerp(A[5], B[5], t);
  mixHex(A[6], B[6], t, postMat.uniforms.grade.value);
  SUN_OFF.y = lerp(A[7], B[7], t);
  if (game.where === 'farm') SUN_OFF.x = farmSunX();   // the sun crosses the farm by day, the moon by night
  else SUN_OFF.x = -5;
  mixHex(A[8], B[8], t, skyCol);   // the sky behind the Behind view, and its fog
  const sk = game.where === 'farm' && snowyFarm() ? 0.9 : spooky.k;   // the spooky farm: a purple night with a green-tinged moon (and a snowy farm has winter's light)
  if (sk > 0 && WINTER) {   // winter: a clear, cold, pale-blue day (dusk still falls, softer: snow keeps the light)
    const w = sk * (0.45 + 0.55 * d);
    sun.color.lerp(_ca.setHex(0xfff1e4), w);
    hemi.color.lerp(_ca.setHex(0xdfeaff), w);
    hemi.groundColor.lerp(_ca.setHex(0x8fa4d6), w);
    postMat.uniforms.grade.value.lerp(_ca.setHex(0xeaf2ff), w);
    skyCol.lerp(_ca.setHex(0xbcdcf8), w);
  } else if (sk > 0) {
    sun.color.lerp(_ca.setHex(0xb8a8ff), sk);
    hemi.color.lerp(_ca.setHex(0x8a6fc8), sk);
    hemi.groundColor.lerp(_ca.setHex(0x2a1a40), sk);
    postMat.uniforms.grade.value.lerp(_ca.setHex(0xb4a2ec), sk);
    skyCol.lerp(_ca.setHex(0x2a1838), sk);
  }
  postMat.uniforms.sat.value = look.sat * (1 - (WINTER ? 0 : 0.08) * sk);   // barely greyer: the glowing things (ectoplasm, jack-o'-lanterns) keep their colour
  fog.color.copy(skyCol);
}

// Fireflies come out at dusk: little glowing dots drifting around the hopper.
const flies = [];
const FLY_MAT = new THREE.MeshBasicMaterial({ color: 0xfff27a });
function updateFlies(dt) {
  if (game.day < 0.35 && game.state === 'play' && flies.length < 30 && Math.random() < dt * 14) {
    const m = new THREE.Mesh(PGEO, FLY_MAT);
    m.layers.set(GLOW_LAYER);
    const f = roadFocus();
    m.position.set(f.x + rand(-5, 5), rand(0.3, 1.4), f.z + rand(-9, 3));
    scene.add(m);
    flies.push({ m, t: 0, life: rand(2, 4), ph: rand(0, 6) });
  }
  // On the farm after dark: drifting over the pond, and here and there in the yard.
  if (game.where === 'farm' && game.state === 'farm' && farm.pond && flies.length < 36 * nightK() && Math.random() < dt * 10) {
    const m = new THREE.Mesh(PGEO, FLY_MAT);
    m.layers.set(GLOW_LAYER);
    const base = farm.group.position;
    if (Math.random() < 0.65) {
      const [rx, rz] = farm.pondR, a = rand(0, Math.PI * 2), r = rand(0.5, 1.5);
      farm.pond.localToWorld(m.position.set(Math.cos(a) * rx * r, rand(0.25, 1.1), Math.sin(a) * rz * r));
    } else m.position.set(base.x + rand(YARD.x0, YARD.x1), rand(0.3, 1.3), base.z + rand(YARD.z0, YARD.z1));
    scene.add(m);
    flies.push({ m, t: 0, life: rand(3, 6), ph: rand(0, 6) });
  }
  for (let i = flies.length - 1; i >= 0; i--) {
    const f = flies[i];
    f.t += dt;
    f.m.position.x += Math.cos(f.t * 2 + f.ph) * dt * 0.25;
    f.m.position.y += Math.sin(f.t * 3 + f.ph) * dt * 0.3;
    f.m.scale.setScalar(0.1 * Math.max(0, Math.sin(Math.PI * f.t / f.life)));
    if (f.t > f.life) { scene.remove(f.m); flies.splice(i, 1); }
  }
}

// ---------- voxel builder: many boxes -> one vertex-coloured mesh ----------
const FACES = [
  { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _w = new THREE.Vector3(), _sc = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _nm = new THREE.Matrix3();
const PRIMS = {};
const prim = (key, make) => (PRIMS[key] ||= make());
// Flat outline -> soft-edged solid, centred on z = 0 (stars, the leaf).
function extrudeShape(shape, depth, bevelSize, bevelThickness, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, curveSegments, bevelEnabled: true, bevelSize, bevelThickness, bevelSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const leafGeo = () => prim('leaf', () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.bezierCurveTo(0.36, -0.3, 0.32, 0.22, 0, 0.5);
  s.bezierCurveTo(-0.32, 0.22, -0.36, -0.3, 0, -0.42);
  return extrudeShape(s, 0.07, 0.03, 0.03);
});
const VMAT = toon({ vertexColors: true });

class VB {
  // d = detail: 1 for the hoppers, lower for traffic and scenery (fewer facets per curve)
  constructor(d = 1) { this.p = []; this.n = []; this.c = []; this.i = []; this.d = d; }
  seg(n, min = 5) { return Math.max(min, Math.round(n * this.d)); }
  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    _c.set(color);
    const rot = rx || ry || rz;
    if (rot) _q.setFromEuler(_e.set(rx, ry, rz));
    for (const f of FACES) {
      const base = this.p.length / 3;
      _n.fromArray(f.n);
      if (rot) _n.applyQuaternion(_q);
      for (const k of f.c) {
        _v.set(k[0] * w / 2, k[1] * h / 2, k[2] * d / 2);
        if (rot) _v.applyQuaternion(_q);
        this.p.push(_v.x + x, _v.y + y, _v.z + z);
        this.n.push(_n.x, _n.y, _n.z);
        this.c.push(_c.r, _c.g, _c.b);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat = VMAT) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  // Append any geometry, placed, turned and scaled. `color` is a hex, or
  // (x, y, z) => hex | THREE.Color in model space, for stripes and gradients.
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m4.compose(_w.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _sc.set(sx, sy, sz));
    _nm.getNormalMatrix(_m4);
    const pos = g.attributes.position, nor = g.attributes.normal, base = this.p.length / 3;
    const fn = typeof color === 'function';
    if (!fn) _c.set(color);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(_m4);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      if (fn) { const k = color(_v.x, _v.y, _v.z); if (typeof k === 'number') _c.set(k); else _c.copy(k); }
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
    return this;
  }
  // Rounded primitives. Shared geometry is cached by size, so repeated parts are cheap to build.
  ball(rx, ry, rz, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 8), b = this.seg(14, 5); return this.add(prim(`ball${a}`, () => new THREE.SphereGeometry(1, a, b)), color, x, y, z, ax, ay, az, rx, ry, rz); }
  hiBall(rx, ry, rz, x, y, z, color, ax = 0, ay = 0, az = 0) { return this.add(prim('hiBall', () => new THREE.SphereGeometry(1, 40, 28)), color, x, y, z, ax, ay, az, rx, ry, rz); }
  cap(r, len, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(6, 2), b = this.seg(14, 6); return this.add(prim(`cap${r}/${len}/${b}`, () => new THREE.CapsuleGeometry(r, len, a, b)), color, x, y, z, ax, ay, az); }
  rbox(w, h, d, x, y, z, color, rad, ax = 0, ay = 0, az = 0) { const a = this.seg(4, 2); return this.add(prim(`rbox${w}/${h}/${d}/${rad}/${a}`, () => new RoundedBoxGeometry(w, h, d, a, rad)), color, x, y, z, ax, ay, az); }
  cone(r, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(18, 6); return this.add(prim(`cone${r}/${h}/${a}`, () => new THREE.ConeGeometry(r, h, a)), color, x, y, z, ax, ay, az); }
  cyl(rt, rb, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 7); return this.add(prim(`cyl${rt}/${rb}/${h}/${a}`, () => new THREE.CylinderGeometry(rt, rb, h, a)), color, x, y, z, ax, ay, az); }
  // Gable roof: a triangular prism, ridge along x, apex up; flat-shaded. h squashes its height.
  roof(w, len, h, x, y, z, color) { return this.add(prim(`roof${w}`, () => { const g = new THREE.CylinderGeometry(w / Math.sqrt(3), w / Math.sqrt(3), 1, 3).toNonIndexed(); g.computeVertexNormals(); return g; }), color, x, y, z, -Math.PI / 2, 0, Math.PI / 2, 1, len, h); }
  torus(R, tube, arc, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(10, 4), b = this.seg(28, 8); return this.add(prim(`torus${R}/${tube}/${arc}/${b}`, () => new THREE.TorusGeometry(R, tube, a, b, arc)), color, x, y, z, ax, ay, az); }
}
const shade = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();

// ---------- models ----------
// The low cameras let trees and traffic stand in front of the hopper, so a flat
// silhouette is drawn wherever something else covers her. No stencil buffer for this:
// a multisampled stencil is very slow on Windows. Instead, after everything else the
// silhouette is drawn where she is hidden (greater depth), and then her visible
// pixels are drawn again on top, wiping the bits of silhouette that landed on her own body.
const GIRL_MAT = toon({ vertexColors: true });
const XRAY_LAYER = 2;   // only the colour pass draws these (not the outline or shadow passes)
const XRAY_MAT = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.8, depthWrite: false, depthFunc: THREE.GreaterDepth });
const REDRAW_MAT = toon({ vertexColors: true, transparent: true, depthWrite: false });
// The redraw for a part with its own material (the Pumpking's carved head and face, say,
// which have no vertex colours for REDRAW_MAT): a see-through copy of that material.
const REDRAWS = new Map();
function redrawOf(mat) {
  if (!REDRAWS.has(mat)) {
    const c = mat.clone();
    c.transparent = true;
    c.depthWrite = false;
    if (c.isMeshToonMaterial) toons.push(c);
    REDRAWS.set(mat, c);
  }
  return REDRAWS.get(mat);
}
function addXray(model) {   // only the hopper you're playing needs it
  const meshes = [];
  model.group.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) for (const [mat, order] of [[XRAY_MAT, 10], [m.geometry.attributes.color ? REDRAW_MAT : redrawOf(m.material), 11]]) {
    const c = new THREE.Mesh(m.geometry, mat);
    c.renderOrder = order;
    c.receiveShadow = true;
    c.layers.set(XRAY_LAYER);
    m.add(c);
  }
  return model;
}

// ---------- the four hoppers, built from rounded "toy" shapes ----------
const hairAt = x => RAINBOW[clamp(Math.floor((x + 0.27) / 0.54 * 6), 0, 5)];   // rainbow stripes, side to side

function buildGirl() {
  const SKIN = 0xffd3b4, DENIM = 0x3e6fd8, DENIM_D = 0x2c56b0, SHIRT = 0xff8fc8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.075, 0.05, 0.1, s * 0.09, 0.05, -0.03, 0xffffff);          // sneakers
    b.ball(0.08, 0.022, 0.105, s * 0.09, 0.022, -0.03, 0xff5fa2);
    b.cap(0.055, 0.1, s * 0.09, 0.18, 0, DENIM);                        // legs
    b.rbox(0.13, 0.045, 0.13, s * 0.09, 0.115, 0, DENIM_D, 0.02);      // rolled cuffs
    b.ball(0.065, 0.06, 0.07, s * 0.19, 0.53, 0, SHIRT);               // puffy sleeves
    b.cap(0.038, 0.09, s * 0.2, 0.43, 0, SKIN, 0, 0, s * 0.12);        // arms
    b.ball(0.048, 0.05, 0.048, s * 0.21, 0.35, -0.01, SKIN);           // hands
    b.cap(0.022, 0.2, s * 0.08, 0.59, 0, DENIM, Math.PI / 2, 0, 0);    // straps over the shoulders
    b.ball(0.022, 0.022, 0.012, s * 0.075, 0.53, -0.148, 0xffd23f);   // buttons
    b.ball(0.032, 0.046, 0.02, s * 0.085, 0.8, -0.222, 0x222222);      // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.085 + 0.01, 0.818, -0.24, 0xffffff);
    b.ball(0.04, 0.022, 0.01, s * 0.15, 0.73, -0.178, 0xff9eb5);       // cheeks
    b.ball(0.065, 0.12, 0.09, s * 0.23, 0.82, 0.08, hairAt);            // side hair, behind the cheeks
  }
  b.ball(0.2, 0.16, 0.16, 0, 0.34, 0, DENIM);                          // overalls
  b.ball(0.17, 0.13, 0.14, 0, 0.48, 0, SHIRT);                         // shirt
  b.rbox(0.2, 0.15, 0.05, 0, 0.47, -0.12, DENIM, 0.022);               // bib
  b.rbox(0.09, 0.05, 0.02, 0, 0.455, -0.146, DENIM_D, 0.008);          // bib pocket
  b.hiBall(0.25, 0.23, 0.23, 0, 0.8, 0, SKIN);                         // head
  b.hiBall(0.268, 0.17, 0.25, 0, 0.93, 0.02, hairAt);                   // rainbow hair, hairline above the eyes
  for (const x of [-0.12, -0.04, 0.04, 0.12]) b.ball(0.06, 0.04, 0.04, x, 0.885, -0.2, hairAt);  // little fringe
  b.torus(0.035, 0.009, Math.PI, 0, 0.712, -0.214, 0xc2475f, 0, 0, Math.PI); // smile
  inner.add(b.mesh());
  const tails = [];                                                    // high pigtails, puffs of rainbow
  for (const s of [-1, 1]) {
    const t = new VB();
    t.ball(0.055, 0.055, 0.055, 0, 0, 0, 0xff5fa2);
    [[0.07, 0.09, 0.075], [0.15, 0.13, 0.072], [0.23, 0.12, 0.068], [0.29, 0.06, 0.063], [0.32, -0.03, 0.058], [0.33, -0.13, 0.05]]
      .forEach(([x, y, r], i) => t.ball(r, r, r * 0.9, s * x, y, 0, RAINBOW[i]));
    tails.push(wobble(inner, t, s * 0.25, 1.0, 0.03, s));
  }
  return finishHero(group, inner, tails);
}

// Shared by every playable character: scale and material.
// `wobbles` are pivoted meshes that bounce when hopping (pigtails, tails...);
// userData.side sets direction and userData.axis the rotation axis (default z).
function finishHero(group, inner, wobbles) {
  group.scale.setScalar(1.3);
  const meshes = [];
  group.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    m.material = GIRL_MAT;
    m.castShadow = true;
  }
  return { group, inner, tails: wobbles };
}
// Free a hopper's GPU buffers once it leaves the scene (every hopper is built fresh, so nothing is shared).
function disposeHero(model) {
  model.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
}
function wobble(inner, vb, x, y, z, side, axis = 'z') {
  const m = vb.mesh();
  m.position.set(x, y, z);
  m.userData.side = side;
  m.userData.axis = axis;
  inner.add(m);
  return m;
}
// A plump cartoon star: five rounded tips, soft valleys, bevelled edges.
// `color` is a hex, or (x, y) => THREE.Color for gradients such as rainbowAt.
function starMesh(r, depth, color) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r;
    pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  const s = new THREE.Shape();
  pts.forEach((p, i) => {
    const k = i % 2 ? 0.22 : 0.2;   // how much each corner is rounded off
    const a = p.clone().lerp(pts[(i + 9) % 10], k), b = p.clone().lerp(pts[(i + 1) % 10], k);
    if (i === 0) s.moveTo(a.x, a.y); else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  s.closePath();
  return new VB().add(extrudeShape(s, depth, r * 0.07, depth * 0.4, 4), color).mesh();   // finishHero gives it the hero material
}
const rainbowAt = (x, y) => new THREE.Color().setHSL((Math.atan2(y, x) / (2 * Math.PI) + 1.25) % 1, 0.95, 0.58);

function buildAxolotl() {
  const PINK = 0xffb3d1, PINK_D = 0xff8fbf, BELLY = 0xffe0ec, GILL = 0xff4f9a, GOLD = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.04, 0.09, s * 0.1, 0.04, -0.03, PINK_D);            // feet
    b.cap(0.05, 0.06, s * 0.1, 0.12, 0, PINK);                          // legs
    b.cap(0.04, 0.1, s * 0.2, 0.37, -0.02, PINK, 0, 0, s * 0.5);       // arms
    b.ball(0.045, 0.045, 0.045, s * 0.245, 0.29, -0.03, PINK_D);       // hands
    b.ball(0.035, 0.042, 0.02, s * 0.165, 0.745, -0.198, 0x222222);    // eyes, set wide
    b.ball(0.012, 0.014, 0.008, s * 0.165 + 0.01, 0.762, -0.215, 0xffffff);
    b.ball(0.045, 0.022, 0.01, s * 0.22, 0.665, -0.163, 0xff7aa8);    // cheeks
    b.cone(0.026, 0.1, s * 0.075, 0.95, -0.085, GOLD, -0.2, 0, -s * 0.15); // tiara side points
    b.ball(0.022, 0.022, 0.014, s * 0.075, 0.915, -0.11, GILL);
  }
  b.ball(0.2, 0.19, 0.17, 0, 0.32, 0, PINK);                           // body
  b.ball(0.13, 0.14, 0.05, 0, 0.31, -0.135, BELLY);
  b.hiBall(0.32, 0.2, 0.24, 0, 0.7, 0, PINK);                          // wide, round head
  b.torus(0.06, 0.01, Math.PI, 0, 0.655, -0.228, 0xc2475f, 0, 0, Math.PI); // wide smile
  b.torus(0.1, 0.02, Math.PI * 2, 0, 0.885, -0.01, GOLD, Math.PI / 2, 0, 0);  // tiara band
  b.cone(0.032, 0.14, 0, 0.97, -0.095, GOLD, -0.2, 0, 0);
  b.ball(0.032, 0.032, 0.02, 0, 0.93, -0.12, 0x46a6ff);                // gem
  inner.add(b.mesh());
  const wob = [];
  for (const s of [-1, 1]) {                                          // three frilly gill fronds a side
    const g = new VB();
    for (const [a, len] of [[0.9, 0.13], [0.25, 0.15], [-0.4, 0.12]]) {
      const dx = s * Math.cos(a), dy = Math.sin(a), rz = Math.atan2(-dx, dy);
      g.cap(0.03, len, dx * (len / 2 + 0.03), dy * (len / 2 + 0.03), 0, GILL, 0, 0, rz);
      g.ball(0.042, 0.042, 0.036, dx * (len + 0.06), dy * (len + 0.06), 0, 0xff8cc0);
    }
    wob.push(wobble(inner, g, s * 0.3, 0.72, 0.04, s));
  }
  const t = new VB();                                                 // wagging tail with a fin
  t.ball(0.07, 0.075, 0.16, 0, 0, 0.12, PINK);
  t.ball(0.022, 0.1, 0.13, 0, 0.03, 0.2, PINK_D);
  wob.push(wobble(inner, t, 0, 0.26, 0.13, 1, 'y'));
  return finishHero(group, inner, wob);
}

function buildCatstar() {
  const K = 0x262630, W = 0xffffff, PINK = 0xff8fb0, STAR = 0xffcf2a, CAP = 0x8a5cff;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, W);               // white feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, K);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, K, 0, 0, s * 0.25);      // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, W);             // paws
    b.ball(0.07, 0.055, 0.05, s * 0.05, 0.645, -0.185, W);             // muzzle puffs
    b.ball(0.044, 0.05, 0.02, s * 0.1, 0.77, -0.187, 0x9ee34a);        // green eyes
    b.ball(0.012, 0.04, 0.01, s * 0.1, 0.77, -0.205, 0x111111);        // slit pupils
    b.ball(0.01, 0.012, 0.006, s * 0.1 + 0.015, 0.785, -0.208, W);
    b.cap(0.006, 0.13, s * 0.17, 0.65, -0.17, W, 0, 0, Math.PI / 2 + s * 0.12);  // whiskers
    b.cap(0.006, 0.13, s * 0.17, 0.625, -0.17, W, 0, 0, Math.PI / 2 - s * 0.08);
    b.cone(0.075, 0.15, s * 0.14, 0.92, 0, K, 0, 0, -s * 0.3);         // ears
    b.cone(0.045, 0.09, s * 0.14, 0.905, -0.04, PINK, 0, 0, -s * 0.3);
    b.cap(0.02, 0.22, s * 0.09, 0.5, 0, 0xe2412f, Math.PI / 2, 0, 0);  // backpack straps
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, K);                             // body
  b.ball(0.1, 0.12, 0.04, 0, 0.38, -0.115, W);                         // white chest
  b.hiBall(0.25, 0.2, 0.21, 0, 0.72, 0, K);                            // head
  b.ball(0.05, 0.035, 0.04, 0, 0.6, -0.17, W);                         // chin
  b.ball(0.035, 0.07, 0.02, 0, 0.76, -0.2, W);                         // blaze
  b.ball(0.026, 0.018, 0.015, 0, 0.675, -0.228, PINK);                 // nose
  b.ball(0.13, 0.055, 0.13, 0, 0.915, 0, CAP);                         // little cap for the spring
  b.ball(0.09, 0.015, 0.07, 0, 0.9, -0.115, CAP);
  inner.add(b.mesh());
  const pack = starMesh(0.2, 0.07, STAR);                             // star backpack
  pack.position.set(0, 0.4, 0.17);
  inner.add(pack);
  const t = new VB();                                                 // swishy tail, white tip
  for (const [y, z] of [[0.02, 0.06], [0.1, 0.11], [0.19, 0.14], [0.28, 0.14]]) t.ball(0.05, 0.055, 0.05, 0, y, z, K);
  t.ball(0.055, 0.06, 0.055, 0, 0.36, 0.12, W);
  const sp = new VB();                                                // coiled spring on the cap
  for (let i = 0; i < 5; i++) sp.torus(0.045, 0.012, Math.PI * 2, i % 2 ? 0.008 : -0.008, 0.03 + i * 0.045, 0, 0xcfd6e0, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) sp.ball(0.016, 0.022, 0.01, s * 0.032, 0.315, -0.045, 0x111111);  // the star's eyes
  const spring = wobble(inner, sp, 0, 0.95, 0, 1, 'x');
  spring.userData.boing = true;                                       // stretches as well as sways
  const hatStar = starMesh(0.11, 0.05, STAR);
  hatStar.position.set(0, 0.3, 0);
  spring.add(hatStar);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.24, 0.12, 1), spring]);
}

function buildLeafWish() {
  const LEAF = 0x7ad653, LEAF_D = 0x4fa83a, VEIN = 0xc4f59a, TWIG = 0x6b4a2a, STEM = 0x4c7a2a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  const leafShade = (x, y) => new THREE.Color(LEAF_D).lerp(new THREE.Color(LEAF), clamp((y - 0.24) / 0.9, 0, 1));
  b.add(leafGeo(), leafShade, 0, 0.66, 0);                            // the leaf itself: pointed tip, soft edges
  for (const s of [-1, 1]) {
    b.cap(0.025, 0.14, s * 0.08, 0.12, 0, TWIG);                       // twig legs
    b.ball(0.05, 0.03, 0.065, s * 0.08, 0.03, -0.02, TWIG);
    b.ball(0.033, 0.045, 0.015, s * 0.095, 0.76, -0.068, 0x222222);    // eyes
    b.ball(0.012, 0.014, 0.006, s * 0.095 + 0.01, 0.777, -0.08, 0xffffff);
    b.ball(0.04, 0.02, 0.008, s * 0.155, 0.69, -0.066, 0xff9eb5);      // cheeks
    for (const y of [0.5, 0.66, 0.82]) b.cap(0.009, 0.14, s * 0.07, y, 0.062, VEIN, 0, 0, -s * 0.9); // back veins
  }
  b.cap(0.012, 0.7, 0, 0.67, 0.064, VEIN);                             // midrib on the back
  b.torus(0.035, 0.009, Math.PI, 0, 0.685, -0.07, 0xc2475f, 0, 0, Math.PI); // smile
  b.cap(0.02, 0.16, -0.27, 0.58, -0.02, TWIG, 0, 0, -0.6);             // left arm
  b.cap(0.02, 0.14, 0.28, 0.52, -0.04, TWIG, 0, 0, 0.9);               // right arm, holding the wand
  inner.add(b.mesh());
  const st = new VB();                                                // curly stem on top
  st.cap(0.018, 0.06, 0, 0.04, 0, STEM);
  st.torus(0.045, 0.016, Math.PI * 1.3, 0.045, 0.1, 0, STEM, 0, 0, Math.PI * 0.6);
  const w = new VB();                                                 // wishing wand
  w.cap(0.018, 0.38, 0, 0.19, 0, 0xb48cff);
  for (const [x, y] of [[0.12, 0.52], [-0.1, 0.56], [0.08, 0.32]]) w.ball(0.022, 0.022, 0.022, x, y, 0, 0xffffff);
  const wand = wobble(inner, w, 0.34, 0.45, -0.06, -1, 'x');
  const wishStar = starMesh(0.14, 0.05, rainbowAt);                    // rainbow star tip
  wishStar.position.set(0, 0.46, 0);
  wand.add(wishStar);
  return finishHero(group, inner, [wobble(inner, st, 0, 1.15, 0, 1), wand]);
}

function buildTuko() {
  const FOX = 0xff8a2a, FOX_D = 0xe0661a, W = 0xfff4e6, K = 0x2e2230, HAT = 0x3f8fe0, HAT_D = 0x2c6fc0;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, K);               // dark socks
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FOX);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FOX, 0, 0, s * 0.25);    // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, K);             // paws
    b.ball(0.07, 0.05, 0.05, s * 0.07, 0.64, -0.17, W);                // white cheeks
    b.ball(0.034, 0.044, 0.02, s * 0.095, 0.765, -0.19, 0x222222);     // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.095 + 0.01, 0.782, -0.208, 0xffffff);
    b.cone(0.1, 0.22, s * 0.15, 0.95, 0.02, FOX, 0, 0, -s * 0.28);     // big pointed ears, poking through the cap
    b.cone(0.06, 0.13, s * 0.145, 0.93, -0.03, W, 0, 0, -s * 0.28);
    b.cone(0.048, 0.08, s * 0.172, 1.024, 0.02, K, 0, 0, -s * 0.28);    // dark ear tips
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FOX);                           // body
  b.ball(0.1, 0.12, 0.04, 0, 0.37, -0.115, W);                         // white chest
  b.hiBall(0.25, 0.2, 0.21, 0, 0.72, 0, FOX);                          // head
  b.ball(0.08, 0.06, 0.12, 0, 0.64, -0.14, W);                         // pointy snout
  b.ball(0.03, 0.022, 0.02, 0, 0.66, -0.265, K);                       // nose
  b.torus(0.028, 0.008, Math.PI, 0, 0.605, -0.21, 0xc2475f, 0, 0, Math.PI); // grin
  b.ball(0.2, 0.09, 0.19, 0, 0.87, 0.01, HAT);                         // baseball cap, worn backwards
  b.ball(0.025, 0.02, 0.025, 0, 0.958, 0.01, HAT_D);                   // button on top
  b.ball(0.15, 0.02, 0.13, 0.1, 0.85, 0.19, HAT_D, 0, 0.5, 0);        // brim out the back, a little to one side
  b.ball(0.07, 0.05, 0.03, -0.05, 0.9, 0.16, 0xffffff, 0, 0.5, 0);    // the white front panel ends up at the back too
  b.torus(0.05, 0.012, Math.PI, 0, 0.83, -0.185, HAT_D, 0, 0, 0);      // snapback strap across the forehead
  inner.add(b.mesh());
  const t = new VB();                                                 // big bushy tail, white tip
  for (const [y, z, r] of [[0.0, 0.06, 0.07], [0.07, 0.13, 0.09], [0.16, 0.18, 0.1], [0.26, 0.2, 0.095]]) t.ball(r, r, r, 0, y, z, FOX_D);
  t.ball(0.085, 0.09, 0.085, 0, 0.35, 0.19, W);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.24, 0.12, 1)]);
}

// The Pumpking: a little gold crown, a royal purple robe trimmed with ermine, vine arms
// and a pumpkin sceptre. His head is a ribbed pumpkin carved like a jack-o'-lantern: triangle eyes and nose and a
// blocky grin with square teeth left in, lit from inside. The carving is real 3D (raised a
// touch off the pumpkin and following its curve), so it gets ink outlines like every other
// hopper's face; the ribs are painted on.
let pumpkingSkin = null;
function pumpkingHeadMat() {
  if (pumpkingSkin) return pumpkingSkin;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 64;
  g.fillStyle = '#ff8a1a';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#e0670c';
  for (let i = 0; i < 16; i++) g.fillRect((i + 0.5) * 32 - 4, 0, 8, 64);   // ribs
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (pumpkingSkin = toon({ map: t }));
}
// The carving's shapes, in face units (1 = about 0.0017 world units across, 0.00155 down,
// from the middle of the face), extruded and bent onto the pumpkin's front.
const PK_TRI = (w, h, dx, dy) => [[-w, h], [w, h], [0, -h]].map(([x, y]) => [x + dx, y + dy]);
const PK_GLOW = [
  PK_TRI(26, 23, -62, -52), PK_TRI(26, 23, 62, -52),   // eyes
  PK_TRI(11, 10, 0, -12),                               // nose
  [[-105, 10], [-60, 22], [-44, 22], [-44, 40], [-20, 40], [-20, 24], [20, 24], [20, 40], [44, 40], [44, 22], [60, 22], [105, 10],   // the grin's top edge, two teeth hanging in...
    [90, 40], [55, 68], [16, 78], [16, 58], [-16, 58], [-16, 78], [-55, 68], [-90, 40]].map(([x, y]) => [x, y + 12]),            // ...its bottom, one tooth standing up
];
const PK_PUPILS = [PK_TRI(10, 9, -62, -45), PK_TRI(10, 9, 62, -45)];
// Split the carving's big flat front and back into small triangles, so once bent onto the
// pumpkin they follow its curve (a big flat one cuts across it, and the pumpkin shows through).
function pkSubdivide(geo) {
  const src = geo.toNonIndexed(), p = src.attributes.position, out = [];
  const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
  const split = (a, b, c, n) => {
    if (!n) { out.push(...a, ...b, ...c); return; }
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    split(a, ab, ca, n - 1); split(ab, b, bc, n - 1); split(ca, bc, c, n - 1); split(ab, bc, ca, n - 1);
  };
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map(j => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]);
    split(v[0], v[1], v[2], v[0][2] === v[1][2] && v[1][2] === v[2][2] ? 4 : 0);   // the flat front and back; the side walls run front to back already
  }
  geo.dispose();
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}
function pumpkingFace(shapes, out) {   // flat shapes -> 3D pieces standing `out` proud of the pumpkin's surface
  const front = (x, y) => -0.29 * Math.sqrt(Math.max(0.02, 1 - (x / 0.3) ** 2 - ((y - 0.8) / 0.26) ** 2));
  const geos = shapes.map(pts => {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * 0.0017, 0.8 - y * 0.00155)));
    const g = pkSubdivide(new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 })), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), k = p.getZ(i);   // k: 0 at the face side, 1 at the back
      p.setZ(i, front(x, y) - out * (1 - k) + 0.02 * k);   // its face just off the surface, its back sunk inside
    }
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    return g;
  });
  return geos;
}
let PK_GLOW_MAT = null, PK_PUPIL_MAT = null;
function buildPumpking() {
  const ROBE = 0x5b2a8a, ROBE_D = 0x45206a, ERM = 0xf6f2ea, VINE = 0x4f8a2f, GOLD = 0xffcf3a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.08, 0.06, 0.11, s * 0.09, 0.05, -0.02, 0x2e2633);              // boots
    b.cap(0.055, 0.08, s * 0.09, 0.15, 0, VINE);                            // legs
    b.cap(0.04, 0.22, s * 0.22, 0.4, -0.02, VINE, 0, 0, s * 0.5);           // vine arms
    b.ball(0.06, 0.03, 0.08, s * 0.31, 0.29, -0.04, 0x6fb84a, 0.3, 0, s * 0.3);   // leaf hands
  }
  b.cyl(0.15, 0.25, 0.42, 0, 0.36, 0, ROBE);                                // robe
  b.rbox(0.08, 0.36, 0.03, 0, 0.36, -0.2, ROBE_D, 0.02);                    // a front panel
  b.torus(0.235, 0.035, Math.PI * 2, 0, 0.16, 0, ERM, Math.PI / 2, 0, 0);   // ermine hem...
  b.torus(0.15, 0.04, Math.PI * 2, 0, 0.56, 0, ERM, Math.PI / 2, 0, 0);     // ...and collar
  for (const [x, y, z] of [[-0.12, 0.16, -0.19], [0.12, 0.16, -0.19], [0, 0.16, -0.235], [0.07, 0.565, -0.15], [-0.07, 0.565, -0.15]]) b.ball(0.012, 0.018, 0.01, x, y, z, 0x2a2033);   // its black tips
  b.rbox(0.42, 0.44, 0.03, 0, 0.36, 0.235, 0xa3122e, 0.04, -0.26, 0, 0);   // a red cape behind: from under the collar, flaring out clear of the robe
  b.cyl(0.13, 0.12, 0.08, 0, 1.08, 0, GOLD);                              // crown band, straight and centred on top of his head
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    b.cone(0.03, 0.08, Math.cos(a) * 0.115, 1.15, Math.sin(a) * 0.11, GOLD);
    b.ball(0.018, 0.018, 0.018, Math.cos(a) * 0.125, 1.08, Math.sin(a) * 0.12, i % 2 ? 0xd8233a : 0x3a7fe0);   // jewels
  }
  b.cap(0.018, 0.4, 0.33, 0.42, -0.06, GOLD, 0, 0, -0.1);                   // the sceptre...
  b.ball(0.06, 0.05, 0.06, 0.35, 0.66, -0.06, PUMPKIN(0.35, -0.06));        // ...topped with a little pumpkin
  inner.add(b.mesh());
  const hg = new THREE.SphereGeometry(1, 48, 32);
  hg.scale(0.3, 0.26, 0.29).translate(0, 0.8, 0);   // sized and placed in the shape itself, so sitting on the swing (bendBody) reads it right
  const head = new THREE.Mesh(hg, pumpkingHeadMat());   // the carved pumpkin head
  const hero = finishHero(group, inner, []);
  head.castShadow = true;
  inner.add(head);   // (after finishHero, which gives every mesh the shared hopper material: these keep their own)
  PK_GLOW_MAT ??= toon({ color: 0xffd25a, emissive: 0xffa21a, emissiveIntensity: 0.85 });
  PK_PUPIL_MAT ??= toon({ color: 0x2a1838 });
  for (const g of pumpkingFace(PK_GLOW, 0.012)) inner.add(new THREE.Mesh(g, PK_GLOW_MAT));     // the carving, lit from inside
  for (const g of pumpkingFace(PK_PUPILS, 0.02)) inner.add(new THREE.Mesh(g, PK_PUPIL_MAT));   // and little black triangle pupils on top
  return hero;
}

// Captain Awesome: a big 55-year-old with a white beard and a stern brow who turns out
// to be the friendliest guy on the farm. A baseball cap worn forwards, a black shirt,
// jeans and work boots, and his acoustic guitar slung on his back.
function buildCaptain() {
  const SKIN = 0xf5caa8, DENIM = 0x3d5f9a, DENIM_D = 0x2e4a7a, BOOT = 0x6b4226, W = 0xf6f4ef, W_D = 0xe4e0d8;
  const HAT = 0x2f4566, HAT_D = 0x22344f, SHIRT = 0x2a2a30;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.085, 0.055, 0.115, s * 0.095, 0.05, -0.03, BOOT);           // work boots
    b.cap(0.06, 0.1, s * 0.095, 0.18, 0, DENIM);                         // jeans
    b.rbox(0.135, 0.04, 0.135, s * 0.095, 0.115, 0, DENIM_D, 0.02);      // turned-up cuffs
    b.cap(0.043, 0.12, s * 0.22, 0.42, 0, SKIN, 0, 0, s * 0.18);         // bare forearms...
    b.cap(0.058, 0.03, s * 0.2, 0.51, 0, SHIRT, 0, 0, s * 0.18);         // ...under short sleeves
    b.ball(0.055, 0.055, 0.055, s * 0.245, 0.31, -0.01, SKIN);           // big hands
    b.ball(0.034, 0.037, 0.02, s * 0.085, 0.785, -0.214, 0x2a2420);      // eyes, round and kind under the brows
    b.ball(0.014, 0.014, 0.008, s * 0.085 + 0.011, 0.796, -0.231, 0xffffff);
    b.rbox(0.095, 0.034, 0.034, s * 0.088, 0.838, -0.21, W, 0.014, 0, 0, s * 0.12);   // bushy white brows, a little stern
    b.ball(0.042, 0.024, 0.01, s * 0.155, 0.725, -0.188, 0xff9e9e);     // rosy cheeks: a big softie really
    b.ball(0.07, 0.11, 0.1, s * 0.215, 0.79, 0.05, W);                   // white hair round the sides...
    b.ball(0.075, 0.042, 0.04, s * 0.058, 0.69, -0.214, W, 0, 0, s * 0.25);   // moustache
    b.cone(0.05, 0.07, s * 0.07, 0.635, -0.135, SHIRT, Math.PI / 2 - 0.5, 0, s * 0.4);   // shirt collar points
  }
  b.ball(0.14, 0.1, 0.1, 0, 0.8, 0.165, W);                               // ...and round the back
  b.ball(0.22, 0.12, 0.17, 0, 0.28, 0, DENIM);                           // jeans
  b.cyl(0.2, 0.2, 0.04, 0, 0.36, 0, 0x5a3a24);                      // belt
  b.rbox(0.07, 0.05, 0.02, 0, 0.36, -0.195, 0xd8b04a, 0.01);              // buckle
  b.ball(0.215, 0.19, 0.17, 0, 0.49, 0, SHIRT);                          // black shirt, a big frame
  for (const y of [0.42, 0.48, 0.54, 0.6]) b.ball(0.014, 0.014, 0.01, 0, y, -0.168, 0xf4ead8);   // buttons
  b.hiBall(0.235, 0.225, 0.215, 0, 0.79, 0, SKIN);                       // head: mostly bald
  b.ball(0.036, 0.032, 0.03, 0, 0.75, -0.232, 0xeeac8c);                 // nose
  b.ball(0.19, 0.125, 0.12, 0, 0.66, -0.085, W);                         // big white beard
  b.ball(0.12, 0.08, 0.09, 0, 0.61, -0.11, W_D);
  b.torus(0.03, 0.008, Math.PI, 0, 0.665, -0.205, 0x8a3a3a, 0, 0, Math.PI);   // a smile peeking out of the beard
  // a baseball cap, worn forwards, a button on top and a little patch on the front
  b.ball(0.245, 0.165, 0.232, 0, 0.935, 0.005, HAT);                        // crown
  b.ball(0.022, 0.014, 0.022, 0, 1.099, 0.005, HAT_D);                    // button
  b.ball(0.175, 0.018, 0.125, 0, 0.9, -0.245, HAT_D, -0.12, 0, 0);       // bill, curved down at the front
  b.ball(0.055, 0.045, 0.012, 0, 0.99, -0.218, 0xf4ead8, -0.35, 0, 0);    // patch
  b.ball(0.03, 0.016, 0.01, 0, 0.99, -0.226, 0x3a7fc0, -0.35, 0, 0);     // a little fish on it
  b.cap(0.018, 0.4, 0.005, 0.49, -0.168, 0x5a3a24, 0, 0, 0.87);          // guitar strap, shoulder to hip, under the beard
  inner.add(b.mesh());
  const gm = guitarMesh();                                              // the acoustic guitar on his back
  gm.name = 'backGuitar';                                               // (swung round to his front on the Jam Stage)
  gm.position.set(0.02, 0.5, 0.2);
  gm.rotation.set(0.12, 0, -0.55);
  inner.add(gm);
  return finishHero(group, inner, []);
}

// Captain Awesome's acoustic guitar: the sound hole faces +z, the neck points up.
function guitarMesh() {
  const WOOD = 0xd9984e, WOOD_D = 0x8a5a2b, NECK = 0x6b4226, g = new VB();
  g.ball(0.17, 0.19, 0.06, 0, 0, 0, WOOD);                              // lower bout
  g.ball(0.13, 0.13, 0.06, 0, 0.2, 0, WOOD);                            // upper bout
  g.cyl(0.05, 0.05, 0.01, 0, 0.06, 0.06, 0x2a1a10, Math.PI / 2, 0, 0);  // sound hole
  g.rbox(0.08, 0.03, 0.02, 0, -0.08, 0.06, WOOD_D, 0.008);              // bridge
  g.rbox(0.055, 0.42, 0.04, 0, 0.5, 0.01, NECK, 0.012);                 // neck
  g.rbox(0.085, 0.12, 0.04, 0, 0.75, 0.0, WOOD_D, 0.015);               // headstock
  for (const s of [-1, 1]) for (const y of [0.71, 0.75, 0.79]) g.ball(0.012, 0.012, 0.012, s * 0.055, y, 0, 0xd8d8d8);   // tuning pegs
  for (const x of [-0.015, -0.005, 0.005, 0.015]) g.cyl(0.003, 0.003, 0.74, x, 0.29, 0.045, 0xe8e8f0);   // strings
  return g.mesh();
}

// A little heart, facing out from the front (for Spicy Spider's shirt).
function heartOn(v, x, y, z, s, color) {
  for (const side of [-1, 1]) v.ball(s * 0.55, s * 0.55, s * 0.3, x + side * s * 0.42, y + s * 0.22, z, color);
  v.cone(s * 0.7, s * 1.0, x, y - s * 0.38, z, color, Math.PI, 0, 0);
}

function buildSpicySpider() {   // Spicy Spider: a spider queen in a shirt covered in blue hearts
  const K = 0x3d2f52, K2 = 0x5a4774, SHIRT = 0xf6f2ff, HEART = 0x3f7fe0, GOLD = 0xffd23f, W = 0xffffff;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, K2);               // feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, K);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, K, 0, 0, s * 0.25);       // arms
    b.ball(0.065, 0.06, 0.065, s * 0.16, 0.48, -0.01, SHIRT);           // short sleeves
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, K2);             // hands
    b.ball(0.052, 0.06, 0.025, s * 0.09, 0.74, -0.188, W);              // two big eyes...
    b.ball(0.027, 0.034, 0.015, s * 0.09, 0.735, -0.208, 0x1a1020);
    b.ball(0.01, 0.012, 0.006, s * 0.09 + 0.012, 0.75, -0.22, W);
    b.ball(0.022, 0.024, 0.012, s * 0.055, 0.845, -0.168, 0xff5f9e);    // ...and four little ones above
    b.ball(0.016, 0.018, 0.01, s * 0.14, 0.825, -0.16, 0xff5f9e);
    b.ball(0.036, 0.018, 0.01, s * 0.16, 0.66, -0.172, 0xff9ec4);       // cheeks
    b.cone(0.012, 0.045, s * 0.032, 0.615, -0.188, W, Math.PI, 0, 0);    // two tiny fangs
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, SHIRT);                         // the shirt
  heartOn(b, 0, 0.42, -0.142, 0.05, HEART);                            // blue hearts all over it
  heartOn(b, -0.075, 0.3, -0.128, 0.035, HEART);
  heartOn(b, 0.08, 0.31, -0.128, 0.035, HEART);
  heartOn(b, -0.12, 0.43, -0.09, 0.03, HEART);
  heartOn(b, 0.125, 0.42, -0.09, 0.03, HEART);
  b.hiBall(0.25, 0.21, 0.21, 0, 0.72, 0, K);                           // head
  b.torus(0.035, 0.009, Math.PI, 0, 0.665, -0.198, 0xff7fb8, 0, 0, Math.PI);   // smile
  b.cyl(0.095, 0.105, 0.06, 0, 0.955, 0, GOLD);                        // a queen's crown
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 - Math.PI / 2;
    b.cone(0.024, 0.07, Math.cos(a) * 0.088, 1.02, Math.sin(a) * 0.088, GOLD);
  }
  b.ball(0.022, 0.022, 0.014, 0, 0.955, -0.104, 0xff5f9e);              // its jewel
  inner.add(b.mesh());
  const wob = [];
  for (const s of [-1, 1]) {                                          // four more legs, waving
    const L = new VB();
    for (const [dy, dz] of [[0.05, -0.04], [-0.07, 0.05]]) {
      L.cap(0.02, 0.15, s * 0.1, dy + 0.05, dz, K, 0, 0, -s * 1.05);
      L.cap(0.018, 0.11, s * 0.2, dy - 0.02, dz, K, 0, 0, s * 0.45);
      L.ball(0.025, 0.025, 0.025, s * 0.225, dy - 0.085, dz, K2);
    }
    wob.push(wobble(inner, L, s * 0.13, 0.38, 0.02, s));
  }
  return finishHero(group, inner, wob);
}

function buildLyla() {   // Lyla: a grey American bulldog in a green onesie and a green crown
  const FUR = 0xa9a9b6, FUR_D = 0x80808f, W = 0xf6f4f2, K = 0x2e2230, SUIT = 0x5fbf5a, SUIT_D = 0x46a043, CROWN = 0x4cc35a, GEM = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.075, 0.045, 0.1, s * 0.1, 0.045, -0.03, SUIT_D);           // onesie feet
    b.cap(0.06, 0.08, s * 0.1, 0.16, 0, SUIT);                          // sturdy legs
    b.cap(0.045, 0.12, s * 0.2, 0.41, -0.02, SUIT, 0, 0, s * 0.25);     // arms
    b.ball(0.05, 0.048, 0.05, s * 0.225, 0.31, -0.03, FUR);             // paws
    b.ball(0.075, 0.06, 0.05, s * 0.085, 0.585, -0.235, W);             // droopy jowls either side of the jaw
    b.ball(0.034, 0.04, 0.02, s * 0.12, 0.77, -0.19, 0x222222);         // wide-set eyes
    b.ball(0.012, 0.014, 0.008, s * 0.12 + 0.011, 0.785, -0.208, 0xffffff);
    b.ball(0.06, 0.022, 0.04, s * 0.115, 0.815, -0.175, FUR_D, 0, 0, -s * 0.25);   // a frowny bulldog brow
    b.ball(0.085, 0.07, 0.025, s * 0.2, 0.85, -0.09, FUR_D, -0.7, 0, s * 0.5);     // ears folding forward at the corners
    b.cone(0.012, 0.03, s * 0.055, 0.59, -0.27, W);                      // an underbite
  }
  b.ball(0.19, 0.17, 0.15, 0, 0.36, 0, SUIT);                          // a stocky chest, in the onesie
  b.ball(0.09, 0.07, 0.04, 0, 0.47, -0.13, W);                         // white chest peeking out
  for (const y of [0.4, 0.33, 0.26]) b.ball(0.017, 0.017, 0.01, 0, y, -0.15, W);   // the onesie's buttons
  b.ball(0.2, 0.13, 0.1, 0, 0.6, 0.13, SUIT_D);                        // its hood, down at the back
  b.rbox(0.46, 0.33, 0.38, 0, 0.72, 0, FUR, 0.13);                    // a broad, square bulldog head
  b.rbox(0.07, 0.2, 0.03, 0, 0.78, -0.19, W, 0.03);                    // white blaze
  b.rbox(0.26, 0.15, 0.14, 0, 0.635, -0.2, W, 0.06);                   // short, square muzzle
  b.ball(0.06, 0.04, 0.035, 0, 0.7, -0.275, K);                        // big black nose
  b.ball(0.028, 0.016, 0.012, 0, 0.575, -0.27, 0xff7fa0);              // tongue
  b.cyl(0.11, 0.12, 0.06, 0, 0.92, 0.01, CROWN);                       // a green crown
  for (let i = 0; i < 5; i++) {
    const ang = i / 5 * Math.PI * 2 - Math.PI / 2;
    b.cone(0.026, 0.07, Math.cos(ang) * 0.1, 0.985, 0.01 + Math.sin(ang) * 0.1, CROWN);
  }
  b.ball(0.024, 0.024, 0.014, 0, 0.92, -0.11, GEM);
  inner.add(b.mesh());
  const t = new VB();                                                 // a little stub of a tail
  t.ball(0.04, 0.04, 0.045, 0, 0, 0.03, SUIT);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.26, 0.14, 1)]);
}

// Ollie, the fun by tuko astronaut: a retro space suit gone hippie. His mirrored visor stays shut,
// so nobody has ever seen his face. He comes from Cosmic Ollie (bytuko.fun/cosmicollie, ollie.js
// there); keep the copies in step.
const OL = { SUIT: 0xfff1d8, SUIT_D: 0xecd6b0, ORANGE: 0xff8a3d, YEL: 0xffc93c, TEAL: 0x35b8a8, TEAL_D: 0x23897f, PINK: 0xff6fa8, PURPLE: 0x9b6bff, GOLD: 0xe8a92e, K: 0x3a2430, W: 0xffffff };
const OL_DYE = [0xff7a4a, 0xffc93c, 0x5fcf8a, 0x3fb4e8, 0x9b6bff, 0xff6fa8];
// a daisy lying flat on a surface that faces -z (dir -1) or +z (dir 1)
function daisy(b, x, y, z, r, dir = -1, petal = OL.W) {
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.ball(r * 0.42, r * 0.42, r * 0.16, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, z, petal); }
  b.ball(r * 0.36, r * 0.36, r * 0.22, x, y, z + dir * r * 0.1, OL.YEL);
}
// the same daisy on a surface that faces sideways (s: -1 left, 1 right)
function daisySide(b, s, x, y, z, r) {
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.ball(r * 0.18, r * 0.42, r * 0.42, x, y + Math.sin(a) * r * 0.62, z + Math.cos(a) * r * 0.62, OL.W); }
  b.ball(r * 0.24, r * 0.36, r * 0.36, x + s * r * 0.1, y, z, OL.YEL);
}
// one leg: moon boot and flared bell-bottom, with the foot at (x, y)
function ollieLeg(b, x, y, lean = 0) {
  b.ball(0.078, 0.05, 0.11, x, y + 0.045, -0.03, OL.ORANGE).ball(0.082, 0.02, 0.114, x, y + 0.015, -0.03, OL.K);
  const cx = x - Math.sin(lean) * 0.07;
  b.cyl(0.058, 0.108, 0.15, cx, y + 0.145, 0, (px, py, pz) => OL_DYE[((Math.floor(Math.atan2(pz, px - cx) / Math.PI * 5 + 10.2) % 6) + 6) % 6], 0, 0, lean);   // rainbow stripes down the flare
  b.torus(0.1, 0.016, Math.PI * 2, x, y + 0.08, 0, OL.SUIT, Math.PI / 2, 0, 0);
}
function ollieBody(b, y = 0.36) {
  // the tie-dye: a rainbow swirl that starts at his heart
  b.hiBall(0.18, 0.18, 0.15, 0, y, 0, (px, py) => { const dx = px + 0.03, dy = py - y - 0.03, s = Math.atan2(dy, dx) / (Math.PI * 2) + Math.hypot(dx, dy) * 5.5; return OL_DYE[((Math.floor(s * 6) % 6) + 6) % 6]; });
  b.torus(0.165, 0.026, Math.PI * 2, 0, y - 0.105, 0, OL.K, Math.PI / 2, 0, 0, 1, 0.84, 1).ball(0.035, 0.03, 0.02, 0, y - 0.105, -0.15, OL.GOLD);    // belt
  b.torus(0.125, 0.034, Math.PI * 2, 0, y + 0.17, 0, OL.SUIT_D, Math.PI / 2, 0, 0);                             // the neck ring his helmet locks onto
  b.rbox(0.27, 0.27, 0.13, 0, y + 0.03, 0.18, OL.TEAL, 0.045).rbox(0.2, 0.05, 0.14, 0, y + 0.17, 0.18, OL.TEAL_D, 0.02);                    // life-support pack
  for (const s of [-1, 1]) b.cap(0.035, 0.16, s * 0.155, y + 0.03, 0.19, OL.ORANGE).cap(0.018, 0.17, s * 0.1, y + 0.07, -0.115, OL.TEAL_D, 0.25, 0, -s * 0.12);
  daisy(b, 0, y + 0.02, 0.25, 0.095, 1);
}
// one arm hanging from the shoulder; (x, y) is its middle
function ollieArm(b, s, x, y, lean = s * 0.25) {
  const c = Math.cos(lean), n = Math.sin(lean), at = (d) => [x - n * d, y + c * d];
  b.cap(0.05, 0.12, x, y, -0.02, OL.SUIT, 0, 0, lean);
  [[0.045, OL.PINK], [0.018, OL.ORANGE], [-0.009, OL.YEL], [-0.036, OL.TEAL]].forEach(([d, col]) => { const [ax, ay] = at(d); b.torus(0.047, 0.013, Math.PI * 2, ax, ay, -0.02, col, Math.PI / 2, lean, 0); });
  const [hx, hy] = at(-0.11); b.ball(0.052, 0.052, 0.052, hx, hy, -0.025, OL.ORANGE);
}
function ollieHead(b, y = 0.74) {
  b.hiBall(0.275, 0.26, 0.255, 0, y + 0.03, 0.065, 0xfffaf0);                             // the helmet shell
  const SUNSET = [0x5b3fd0, 0xa845d8, 0xff5f9e, 0xff8a3d, 0xffd24a].map(c => new THREE.Color(c));
  b.hiBall(0.216, 0.19, 0.175, 0, y + 0.005, -0.085, (px, py) => { const k = Math.min(3.999, Math.max(0, (y + 0.17 - py) / 0.34 * 4)), n = Math.floor(k); return SUNSET[n].clone().lerp(SUNSET[n + 1], k - n); });   // the visor: a mirrored cosmic sunset
  b.torus(0.216, 0.032, Math.PI * 2, 0, y + 0.01, -0.105, OL.YEL, 0, 0, 0, 1, 0.94, 1);        // its rim
  b.ball(0.062, 0.028, 0.012, -0.085, y + 0.1, -0.222, OL.W, -0.5, 0.35, 0.5).ball(0.018, 0.016, 0.01, -0.148, y + 0.045, -0.212, OL.W, -0.2, 0.6, 0);        // two glints
  [[-0.052, OL.PINK], [0, OL.ORANGE], [0.052, OL.TEAL]].forEach(([x, col]) => b.torus(0.264, 0.022, Math.PI * 0.72, x, y + 0.03, 0.068, col, 0, -Math.PI / 2, 0));   // racing stripes over the top
  for (const s of [-1, 1]) { b.ball(0.035, 0.09, 0.09, s * 0.262, y + 0.03, 0.05, OL.PURPLE); daisySide(b, s, s * 0.3, y + 0.03, 0.05, 0.075); }      // daisies over his ears
}
// the daisy on a spring that he uses for an antenna; it wobbles, so it is its own mesh, rooted at 0
function ollieAntenna(b) { b.cap(0.01, 0.13, 0, 0.07, 0, OL.K); daisy(b, 0, 0.17, 0, 0.055, -1); daisy(b, 0, 0.17, 0.008, 0.055, 1); }
function buildOllie() {
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) { ollieLeg(b, s * 0.095, 0); ollieArm(b, s, s * 0.205, 0.41); }
  ollieBody(b);
  ollieHead(b);
  inner.add(b.mesh());
  const a = new VB();
  ollieAntenna(a);
  return finishHero(group, inner, [wobble(inner, a, 0.2, 0.92, 0.12, 1, 'x')]);
}

function buildCarla() {   // Carla: a capybara in a yellow princess dress and yellow heels
  const FUR = 0xa8754a, FUR_D = 0x86593a, K = 0x2e2230, DRESS = 0xffd84a, DRESS_D = 0xf2b52a, HEEL = 0xffc61a, GOLD = 0xffcf2a, GEM = 0xff7fb8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.cap(0.042, 0.09, s * 0.08, 0.13, 0, FUR);                         // capybara legs below the skirt
    b.ball(0.05, 0.03, 0.085, s * 0.08, 0.035, -0.03, HEEL);            // yellow heels...
    b.cyl(0.012, 0.008, 0.06, s * 0.08, 0.03, 0.045, HEEL);             // ...with a little heel at the back
    b.cap(0.042, 0.12, s * 0.2, 0.41, -0.02, FUR, 0, 0, s * 0.25);      // arms
    b.ball(0.085, 0.072, 0.08, s * 0.2, 0.5, 0, DRESS);                 // puffy sleeves
    b.ball(0.042, 0.042, 0.042, s * 0.225, 0.31, -0.03, FUR_D);         // paws
    b.ball(0.034, 0.02, 0.015, s * 0.105, 0.85, -0.172, K);             // calm, half-closed eyes, up above the snout
    b.ball(0.01, 0.008, 0.005, s * 0.105 + 0.012, 0.857, -0.185, 0xffffff);
    b.ball(0.042, 0.036, 0.03, s * 0.15, 0.91, 0.04, FUR_D);            // little round ears
    b.ball(0.012, 0.009, 0.006, s * 0.032, 0.745, -0.262, K);            // nostrils
    b.ball(0.035, 0.018, 0.01, s * 0.15, 0.75, -0.17, 0xff9ec4);         // cheeks
  }
  b.ball(0.2, 0.18, 0.17, 0, 0.4, 0, FUR);                             // a round, barrel-shaped capybara body
  b.cyl(0.2, 0.27, 0.26, 0, 0.28, 0, DRESS);                           // the princess skirt, flaring from the waist, legs showing below
  b.torus(0.27, 0.03, Math.PI * 2, 0, 0.16, 0, DRESS_D, Math.PI / 2, 0, 0);     // its ruffled hem
  b.torus(0.205, 0.024, Math.PI * 2, 0, 0.36, 0, DRESS_D, Math.PI / 2, 0, 0);    // a sash at the waist
  b.ball(0.214, 0.17, 0.195, 0, 0.41, 0, DRESS);                       // the bodice, up to a modest neckline
  b.torus(0.15, 0.02, Math.PI * 2, 0, 0.555, -0.005, DRESS_D, Math.PI / 2, 0, 0);   // its neckline trim
  b.ball(0.055, 0.032, 0.02, 0, 0.45, -0.2, GEM);                      // a pink bow
  b.hiBall(0.22, 0.2, 0.22, 0, 0.77, 0, FUR);                          // head
  b.ball(0.13, 0.1, 0.14, 0, 0.71, -0.12, FUR);                        // the big blunt capybara snout
  b.ball(0.085, 0.045, 0.05, 0, 0.74, -0.215, 0x9a6a42);              // its darker nose pad
  b.torus(0.028, 0.008, Math.PI, 0, 0.665, -0.24, 0xc2475f, 0, 0, Math.PI);  // a small smile
  inner.add(b.mesh());
  const tiara = new VB();                                             // a tiara, bobbing a little
  tiara.torus(0.075, 0.014, Math.PI, 0, 0, 0, GOLD, -0.3, 0, 0);
  for (const [x, h] of [[-0.05, 0.05], [0, 0.08], [0.05, 0.05]]) tiara.cone(0.018, h, x, 0.06 + h / 2 - 0.02, -0.02, GOLD);
  tiara.ball(0.02, 0.02, 0.012, 0, 0.06, -0.035, GEM);
  return finishHero(group, inner, [wobble(inner, tiara, 0, 0.95, 0.02, 1, 'x')]);
}

function buildSiracha() {   // Sir Racha: a cool white duck in shades, a black beanie and a black hoodie lined in red
  const W = 0xffffff, K = 0x24222c, K2 = 0x3a3846, RED = 0xe53935, BILL = 0xffc21a, BILL_D = 0xf2a20a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.09, 0.022, 0.12, s * 0.095, 0.022, -0.06, BILL);            // yellow webbed feet...
    for (const dx of [-0.045, 0, 0.045]) b.cap(0.012, 0.07, s * 0.095 + dx, 0.03, -0.13, BILL_D, Math.PI / 2, 0, 0);   // ...with their toes
    b.cap(0.026, 0.09, s * 0.09, 0.12, 0, BILL);                        // thin duck legs
    b.cap(0.045, 0.12, s * 0.19, 0.41, -0.02, K, 0, 0, s * 0.25);       // hoodie sleeves
    b.ball(0.05, 0.026, 0.05, s * 0.212, 0.34, -0.03, RED);             // red cuffs
    b.ball(0.045, 0.05, 0.045, s * 0.222, 0.3, -0.03, W);               // white wing tips for hands
    b.rbox(0.12, 0.08, 0.03, s * 0.078, 0.775, -0.2, K, 0.025, 0, s * 0.35, 0);   // cool black sunglasses, wrapping round the face
    b.rbox(0.03, 0.012, 0.01, s * 0.064, 0.795, -0.218, 0x8a8aa0, 0.004, 0, s * 0.35, 0);   // a glint on each lens
    b.cap(0.01, 0.12, s * 0.15, 0.785, -0.1, K, Math.PI / 2, 0, 0);      // their arms back to the ears
    b.cap(0.007, 0.07, s * 0.04, 0.45, -0.152, W);                       // hoodie drawstrings
  }
  b.ball(0.17, 0.18, 0.15, 0, 0.37, 0, K);                             // the black hoodie
  b.ball(0.1, 0.05, 0.03, 0, 0.29, -0.135, K2);                        // its front pocket
  b.ball(0.18, 0.11, 0.1, 0, 0.55, 0.12, K);                           // the hood, down at the back...
  b.ball(0.135, 0.08, 0.07, 0, 0.58, 0.1, RED);                        // ...showing its red lining
  b.torus(0.13, 0.024, Math.PI * 2, 0, 0.55, 0.02, RED, Math.PI / 2, 0, 0);   // the red-lined edge of the hood, round his neck
  b.hiBall(0.21, 0.21, 0.2, 0, 0.74, 0, W);                            // white duck head
  b.ball(0.13, 0.045, 0.1, 0, 0.665, -0.18, BILL);                     // a wide yellow bill
  b.ball(0.11, 0.03, 0.08, 0, 0.625, -0.165, BILL_D);
  b.rbox(0.05, 0.015, 0.02, 0, 0.79, -0.213, K, 0.006);                // the shades' bridge
  b.ball(0.205, 0.12, 0.195, 0, 0.88, 0.01, K);                        // a black beanie
  b.cyl(0.2, 0.21, 0.06, 0, 0.84, 0.01, K2);                           // its folded brim
  inner.add(b.mesh());
  const t = new VB();                                                 // a perky white tail tuft
  t.cone(0.06, 0.12, 0, 0.03, 0.05, W, -1.1, 0, 0);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.3, 0.13, 1)]);
}

function buildRibbit() {   // DJ Ribbit: a frog in big headphones
  const FROG = 0x6fd24a, FROG_D = 0x4fae36, BELLY = 0xe9f7b0, W = 0xffffff, K = 0x2e2230, PHONE = 0x8a5cff, PHONE_D = 0x5a3cc0, PAD = 0xff7fb8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.09, 0.035, 0.12, s * 0.1, 0.035, -0.04, FROG_D);           // big flat feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FROG);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FROG, 0, 0, s * 0.25);    // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, FROG_D);         // hands
    b.ball(0.085, 0.085, 0.08, s * 0.12, 0.86, -0.05, FROG);            // eyes up on top
    b.ball(0.062, 0.064, 0.03, s * 0.12, 0.87, -0.115, W);
    b.ball(0.03, 0.036, 0.015, s * 0.12, 0.865, -0.142, K);
    b.ball(0.011, 0.013, 0.006, s * 0.12 + 0.012, 0.882, -0.156, W);
    b.ball(0.042, 0.022, 0.01, s * 0.17, 0.655, -0.185, 0xff9eb5);      // cheeks
    b.ball(0.07, 0.09, 0.09, s * 0.275, 0.73, 0.03, PHONE);             // headphone cups
    b.ball(0.025, 0.065, 0.065, s * 0.33, 0.73, 0.03, PAD);
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FROG);                          // body
  b.ball(0.11, 0.12, 0.04, 0, 0.36, -0.115, BELLY);                    // pale tummy
  b.hiBall(0.27, 0.17, 0.21, 0, 0.7, 0, FROG);                         // wide head
  b.torus(0.08, 0.011, Math.PI, 0, 0.665, -0.19, 0xc2475f, 0, 0, Math.PI);   // a big wide grin
  b.torus(0.285, 0.024, Math.PI, 0, 0.73, 0.06, PHONE_D);             // the headband, over the top
  inner.add(b.mesh());
  const n = new VB();                                                 // a music note bobbing over one ear
  n.cap(0.008, 0.11, 0, 0.06, 0, K);
  n.ball(0.03, 0.022, 0.02, -0.024, 0, 0, K, 0, 0, 0.4);
  n.cap(0.008, 0.035, 0.02, 0.105, 0, K, 0, 0, -1.2);
  return finishHero(group, inner, [wobble(inner, n, 0.36, 0.9, 0.04, 1, 'x')]);
}

function buildMoonbun() {   // Moonbun: a lavender bunny with a crescent-moon clip
  const FUR = 0xcdb8ff, FUR_D = 0xa98be8, W = 0xfff8ff, PINK = 0xff9ec4, MOON = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  const wob = [];
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.13, s * 0.09, 0.045, -0.05, W);               // big bunny feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FUR);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FUR, 0, 0, s * 0.25);     // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, W);              // paws
    b.ball(0.06, 0.045, 0.04, s * 0.04, 0.645, -0.18, W);               // muzzle
    b.ball(0.033, 0.043, 0.02, s * 0.095, 0.765, -0.19, 0x2e2230);      // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.095 + 0.01, 0.782, -0.208, W);
    b.ball(0.04, 0.02, 0.01, s * 0.16, 0.67, -0.17, PINK);              // cheeks
    const e = new VB();                                               // long ears that flop as she hops
    e.ball(0.06, 0.21, 0.04, 0, 0.2, 0, FUR, 0, 0, -s * 0.12);
    e.ball(0.034, 0.15, 0.01, 0, 0.2, -0.035, PINK, 0, 0, -s * 0.12);
    wob.push(wobble(inner, e, s * 0.1, 0.86, 0.02, s));
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FUR);                           // body
  b.ball(0.1, 0.12, 0.04, 0, 0.37, -0.115, W);                         // white tummy
  b.hiBall(0.24, 0.2, 0.2, 0, 0.72, 0, FUR);                           // head
  b.ball(0.026, 0.018, 0.015, 0, 0.68, -0.215, PINK);                  // nose
  b.cap(0.012, 0.03, -0.012, 0.62, -0.19, W, 0, 0, 0.2);               // two front teeth
  b.cap(0.012, 0.03, 0.012, 0.62, -0.19, W, 0, 0, -0.2);
  b.torus(0.055, 0.02, Math.PI * 1.25, 0.15, 0.86, -0.1, MOON, 0, 0, -0.5);   // crescent-moon hair clip
  b.ball(0.05, 0.04, 0.05, 0, 0.92, 0.0, FUR_D);                       // a little tuft
  inner.add(b.mesh());
  const t = new VB();                                                 // cotton tail
  t.ball(0.075, 0.075, 0.075, 0, 0, 0.06, W);
  wob.push(wobble(inner, t, 0, 0.26, 0.12, 1));
  return finishHero(group, inner, wob);
}

// ---------- Hop Supporters ----------
// $5 on Ko-fi (see support/): supporters get DJ Ribbit and Moonbun, a badge, and the
// drum and bass, house and psytrance versions of the farm tune, which their guests hear too. bl-supporter
// holds their code once it's paid; bl-sup-pending the one they're paying with.
const SUPPORT_URL = (new URLSearchParams(location.search).get('support') || window.FARMHOP_SUPPORT_URL || '').replace(/\/$/, '');
const KOFI_URL = 'https://ko-fi.com/funbytuko';
const STRIPE_LINK = new URLSearchParams(location.search).get('stripe') || window.FARMHOP_STRIPE_LINK || '';   // a Stripe Payment Link: the code rides along as client_reference_id
const SUP_CODE = /^HOP-[A-HJKMNP-Z2-9]{6}$/;
const supCode = () => { const v = store.get('bl-supporter', null); return SUP_CODE.test(v) ? v : null; };
let supporter = !!supCode();

const HEROES = [
  { id: 'betty', name: 'Betty Lou', build: () => buildGirl(), bg: '#ffd6ec', pad: '#ff7fb8' },
  { id: 'axolotl', name: 'Axolotl Princess', build: buildAxolotl, bg: '#d9f2ff', price: 20, pad: '#7fd0ff' },
  { id: 'catstar', name: 'Catstar', build: buildCatstar, bg: '#fff1b8', price: 20, pad: '#ffd24a' },
  { id: 'leafwish', name: 'LeafWish', build: buildLeafWish, bg: '#e6dcff', price: 20, pad: '#7ad653' },
  { id: 'tuko', name: 'Tuko', build: buildTuko, bg: '#ffe1c4', price: 20, pad: '#ff9a3c' },
  { id: 'ollie', name: 'Ollie', build: buildOllie, bg: '#d5f3ec', price: 20, pad: '#35b8a8' },
  { id: 'spider', name: 'Spicy Spider', build: buildSpicySpider, bg: '#e2e8ff', price: 20, pad: '#4f8fe6' },
  { id: 'lyla', name: 'Lyla', build: buildLyla, bg: '#e2f5dc', price: 20, pad: '#5fbf5a' },
  { id: 'carla', name: 'Carla', build: buildCarla, bg: '#fff3c4', price: 20, pad: '#ffb84a' },
  { id: 'siracha', name: 'Sir Racha', build: buildSiracha, bg: '#ffe4e0', price: 20, pad: '#ff5a4a' },
  { id: 'ribbit', name: 'DJ Ribbit', build: buildRibbit, bg: '#dcf7c8', pad: '#6fd24a', supporter: true },
  { id: 'moonbun', name: 'Moonbun', build: buildMoonbun, bg: '#efe6ff', pad: '#cdb8ff', supporter: true },
  { id: 'captain', name: 'Captain Awesome', build: buildCaptain, bg: '#ffe0d6', price: 20, pad: '#d8473a' },
  { id: 'pumpking', name: 'Pumpking', build: buildPumpking, bg: '#ffd9b0', pad: '#ff8a1a', event: true },   // the Pumpkin Harvest's: traded for pumpkins, not invited
  // Winter Wonderland's, traded for Candy Canes
  { id: 'santa', name: 'Santa Claus', build: () => winter.buildSanta(), bg: '#ffd9d6', pad: '#e0323f', event: true },
  { id: 'rudolph', name: 'Comet', build: () => winter.buildComet(), bg: '#f3e2cc', pad: '#c98a4e', event: true },
  { id: 'bunnycap', name: 'Bunny Captain', build: () => winter.buildBunnyCaptain(), bg: '#ffe0f0', pad: '#ff9ecb', event: true, outfitOf: 'captain' },
];
// An outfit is a hopper's other self: its own card and looks, the same voice. Whichever of
// them was picked last is the one that lives on the farm.
const selfOf = id => HEROES.find(h => h.id === id)?.outfitOf || id;
const wornBy = base => selfOf(heroId) === base ? heroId : store.get('bl-wear', {})[base] || base;
const SUP_HEROES = HEROES.filter(h => h.supporter).map(h => h.id);   // live on every supporter's farm
const STARTERS = ['betty'];   // owned from the start; everyone else is invited from the Bunkhouse
// Farms from before only Betty Lou came free keep the three friends they started with.
if (!store.get('bl-owned-v2', false)) {
  const played = ['bl-top', 'bl-coins', 'bl-hero', 'bl-pond'].some(k => store.get(k, null) !== null);
  if (played) store.set('bl-owned', [...new Set([...store.get('bl-owned', []), 'axolotl', 'catstar', 'leafwish'])]);
  store.set('bl-owned-v2', true);
}
const owned = new Set([...STARTERS, ...store.get('bl-owned', []), ...(supporter ? SUP_HEROES : [])].filter(id => HEROES.some(h => h.id === id)));
const ownedHeroes = () => HEROES.filter(h => owned.has(h.id));
let heroId = store.get('bl-hero', 'betty');
if (!owned.has(heroId) && !GUEST) heroId = 'betty';   // a guest may bring a hopper from their own farm
const hero = () => HEROES.find(h => h.id === heroId) || HEROES[0];

// ---------- traffic & animals: rounded, with moving parts ----------
// Each kind builds a body plus parts that move: legs swing from the hip,
// wheels roll, the combine's reel and the plane's propeller spin.
// Everything faces +x; spawnMover turns it round for lanes heading the other way.
const TRAFFIC_D = 0.6;   // detail level for traffic (the hoppers use 1, scenery less)
const part = (geo, x, y, z, role, extra = {}) => ({ geo, x, y, z, role, ...extra });
function centred(m, minX, maxX) {   // shift body and parts so the model is centred on x = 0
  const dx = -(minX + maxX) / 2;
  m.geo.translate(dx, 0, 0);
  m.glow?.translate(dx, 0, 0);
  for (const p of m.parts) p.x += dx;
  return m;
}
function wheelGeo(r, w, tire, hub) {
  const v = new VB(TRAFFIC_D);
  v.cyl(r, r, w, 0, 0, 0, tire, Math.PI / 2, 0, 0);
  v.cyl(r * 0.5, r * 0.5, w + 0.02, 0, 0, 0, hub, Math.PI / 2, 0, 0);
  v.rbox(r * 1.3, r * 0.22, w + 0.04, 0, 0, 0, hub, r * 0.1);       // a spoke, so you can see it turn
  return v.geometry();
}
// A leg hanging from a hip at height `hip`, reaching the ground.
function legGeo(hip, r, col, hoof) {
  const v = new VB(TRAFFIC_D), len = hip - 1.7 * r;
  v.cap(r, len, 0, -len / 2 - r * 0.5, 0, col);
  v.ball(r * 1.15, r * 0.7, r * 1.15, 0, -len - r, 0, hoof);
  return v.geometry();
}

function buildTractor(col, hub, wagon, sp = false, wn = false) {   // sp: spooky, with glowing lamps and a load of pumpkins; wn: decked out for winter, with presents
  const b = new VB(TRAFFIC_D), dark = 0x2a2a2a, glass = sp ? 0x4a3a6a : 0xbfe9ff, glow = sp || wn ? new VB(TRAFFIC_D) : null;
  b.rbox(1.5, 0.14, 0.42, 0.15, 0.32, 0, 0x3a3a3a, 0.05);              // chassis
  b.rbox(0.85, 0.38, 0.5, 0.45, 0.56, 0, col, 0.12);                    // rounded hood
  b.rbox(0.86, 0.03, 0.12, 0.45, 0.755, 0, hub, 0.012);
  b.rbox(0.62, 0.42, 0.66, -0.35, 0.6, 0, col, 0.1);                    // cab
  b.rbox(0.54, 0.36, 0.6, -0.35, 0.99, 0, glass, 0.08);
  b.rbox(0.8, 0.08, 0.8, -0.35, 1.24, 0, sp ? 0x5b3f8a : 0xffffff, 0.035);   // roof
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.03, 0.03, 0.42, -0.35 + sx * 0.29, 1.0, sz * 0.32, col);
  b.rbox(0.06, 0.26, 0.38, 0.88, 0.55, 0, 0x444444, 0.02);             // grille
  for (const s of [-1, 1]) (glow || b).cyl(0.05, 0.05, 0.03, 0.9, 0.63, s * 0.17, sp ? 0xb8ff6a : 0xfff3a0, 0, 0, Math.PI / 2);
  b.cyl(0.035, 0.035, 0.38, 0.55, 0.92, 0.12, 0x555555);                // exhaust
  b.ball(0.05, 0.03, 0.05, 0.55, 1.12, 0.12, 0x333333);
  if (wn) {   // a wreath on the grille, snow on top, fairy lights round the roof
    b.torus(0.12, 0.045, Math.PI * 2, 0.93, 0.56, 0, 0x2f8a4a, 0, Math.PI / 2, 0);
    b.ball(0.03, 0.045, 0.06, 0.965, 0.45, 0, 0xe0323f);
    b.ball(0.4, 0.09, 0.4, -0.35, 1.28, 0, 0xffffff);
    b.ball(0.3, 0.05, 0.2, 0.45, 0.77, 0, 0xffffff);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) glow.ball(0.035, 0.04, 0.035, -0.72 + i * 0.15, 1.17, s * 0.41, [0xff4b5c, 0xffd23f, 0x5fe07a, 0x5bc8ff][i % 4]);
  }
  const big = wheelGeo(0.31, 0.2, dark, hub), small = wheelGeo(0.17, 0.14, dark, hub), parts = [];
  for (const s of [-1, 1]) {
    parts.push(part(big, -0.4, 0.31, s * 0.38, 'wheel', { r: 0.31 }));
    parts.push(part(small, 0.68, 0.17, s * 0.3, 'wheel', { r: 0.17 }));
  }
  let minX = -0.75;
  if (wagon) {
    const hay = 0xe8c45c, band = 0xc9a23e;
    b.cap(0.03, 0.28, -0.85, 0.3, 0, 0x555555, 0, 0, Math.PI / 2);      // hitch
    b.rbox(1.25, 0.12, 0.74, -1.6, 0.42, 0, 0x9c6b3c, 0.04);
    for (const s of [-1, 1]) b.rbox(1.25, 0.14, 0.05, -1.6, 0.54, s * 0.36, 0x8a5a33, 0.02);
    for (const [x, y] of [[-1.3, 0.7], [-1.9, 0.7], [-1.6, 1.08]]) {     // round bales
      if (sp) {                                                         // (or pumpkins)
        b.ball(0.26, 0.21, 0.26, x, y - 0.02, 0, (px, py, pz) => (Math.atan2(pz, px - x) * 8 / Math.PI & 1 ? 0xff8a1a : 0xe8700f));
        b.cyl(0.03, 0.04, 0.1, x, y + 0.22, 0, 0x4a6a2a);
        continue;
      }
      if (wn) { winter.presentInto(b, x, y - 0.21, 0, 0.44, 0.36, y > 1 ? 0xffffff : x < -1.6 ? 0x5bb4ff : 0xe0323f, y > 1 ? 0xe0323f : 0xffcf3a, 0.15); continue; }
      b.cyl(0.22, 0.22, 0.6, x, y, 0, hay, Math.PI / 2, 0, 0);
      for (const s of [-1, 1]) b.torus(0.12, 0.018, Math.PI * 2, x, y, s * 0.3, band);
    }
    const wg = wheelGeo(0.16, 0.12, dark, hub);
    for (const s of [-1, 1]) parts.push(part(wg, -1.6, 0.16, s * 0.36, 'wheel', { r: 0.16 }));
    minX = -2.22;
  }
  return centred({ geo: b.geometry(), parts, glow: glow?.geometry() }, minX, 0.95);
}

const COW_SPOTS = [[-0.2, 0.75, 0.27, 0.15], [0.2, 0.62, -0.27, 0.13], [-0.25, 0.6, -0.26, 0.12], [0.05, 0.9, 0.05, 0.14], [0.32, 0.78, 0.22, 0.1], [-0.42, 0.7, 0.05, 0.12]];
const cowSpots = (x, y, z) => COW_SPOTS.some(([sx, sy, sz, r]) => (x - sx) ** 2 + (y - sy) ** 2 + (z - sz) ** 2 < r * r) ? 0x222222 : 0xfafafa;
function buildCow() {
  const b = new VB(TRAFFIC_D), W = 0xfafafa, PINK = 0xffb3c6;
  b.ball(0.48, 0.28, 0.29, 0, 0.64, 0, cowSpots);
  b.ball(0.1, 0.06, 0.1, -0.15, 0.37, 0, PINK);                         // udder
  b.ball(0.19, 0.18, 0.17, 0.56, 0.84, 0, (x, y, z) => z > 0.06 && y > 0.82 ? 0x222222 : W);  // head, one eye patch
  b.ball(0.1, 0.09, 0.14, 0.72, 0.77, 0, PINK);                         // snout
  b.ball(0.06, 0.06, 0.06, 0.5, 0.63, 0, 0xffcf3a);                     // bell
  b.cap(0.02, 0.3, -0.5, 0.6, 0, W, 0, 0, 0.25);                        // tail
  b.ball(0.045, 0.07, 0.045, -0.54, 0.42, 0, 0x222222);
  for (const s of [-1, 1]) {
    b.ball(0.02, 0.025, 0.02, 0.815, 0.79, s * 0.05, 0x9b4a5e);         // nostrils
    b.ball(0.026, 0.032, 0.02, 0.67, 0.88, s * 0.135, 0x222222);        // eyes
    b.cone(0.026, 0.1, 0.52, 1.0, s * 0.1, 0xfff1cc, -s * 0.4, 0, 0);   // horns
    b.ball(0.09, 0.03, 0.05, 0.5, 0.92, s * 0.2, W, -s * 0.4, 0, 0);    // ears
  }
  const lg = legGeo(0.5, 0.055, W, 0x444444), parts = [];
  for (const [x, z, ph] of [[0.28, 0.16, 0], [0.28, -0.16, Math.PI], [-0.28, 0.16, Math.PI], [-0.28, -0.16, 0]]) parts.push(part(lg, x, 0.5, z, 'leg', { ph }));
  return centred({ geo: b.geometry(), parts }, -0.56, 0.84);
}

function buildBull(sp = false) {   // sp: a spooky black bull whose red eyes glow
  const b = new VB(TRAFFIC_D), B = sp ? 0x1f0d12 : 0x4a2a1c, HORN = sp ? 0x4a0a0a : 0xfff1d6, glow = sp ? new VB(TRAFFIC_D) : null;   // sp: demon red-black, dark red horns
  b.ball(0.52, 0.3, 0.31, 0, 0.68, 0, B);
  b.ball(0.26, 0.16, 0.26, 0.2, 0.92, 0, shade(B, 1.15));               // hump
  b.ball(0.2, 0.19, 0.19, 0.62, 0.74, 0, B);                            // lowered head
  b.ball(0.1, 0.11, 0.15, 0.8, 0.68, 0, sp ? 0x3a1a20 : 0xc9a07a);       // snout
  b.torus(0.045, 0.012, Math.PI * 2, 0.89, 0.6, 0, 0xffd23f, 0, Math.PI / 2, 0); // nose ring
  b.cap(0.02, 0.32, -0.55, 0.64, 0, B, 0, 0, 0.3);                      // tail
  b.ball(0.045, 0.07, 0.045, -0.6, 0.45, 0, 0x111111);
  for (const s of [-1, 1]) {
    b.cap(0.035, 0.16, 0.6, 0.92, s * 0.22, HORN, s * 1.1, 0, 0);       // horns sweep out...
    b.cone(0.035, 0.12, 0.62, 1.03, s * 0.34, HORN, -s * 0.35, 0, 0);   // ...then up
    if (sp) {
      glow.ball(0.045, 0.038, 0.03, 0.77, 0.81, s * 0.115, 0xff2a2a);       // burning red eyes
      b.cone(0.03, 0.18, 0.5, 1.08, s * 0.16, HORN, -s * 0.5, 0, 0.5);     // a second pair of horns, swept back
    }
    else b.ball(0.03, 0.026, 0.02, 0.77, 0.81, s * 0.11, 0xff2020);     // angry red eyes
  }
  const lg = legGeo(0.52, 0.065, B, sp ? 0xff6a1a : 0x111111), parts = [];   // (sp: hooves of fire)
  // galloping: front legs together, back legs together, slightly offset
  for (const [x, z, ph] of [[0.3, 0.18, 0], [0.3, -0.18, 0.5], [-0.3, 0.18, Math.PI], [-0.3, -0.18, Math.PI + 0.5]]) parts.push(part(lg, x, 0.52, z, 'leg', { ph }));
  return centred({ geo: b.geometry(), parts, glow: glow?.geometry() }, -0.65, 0.92);
}

// A mother goose leading three goslings, all one mover.
function buildGeese() {
  const b = new VB(TRAFFIC_D), parts = [], ORANGE = 0xff9a2e;
  const goose = (x, s, body, baby) => {
    if (baby) {                                                         // fluffy round gosling
      b.ball(0.2 * s, 0.17 * s, 0.16 * s, x, 0.32 * s, 0, body);
      b.ball(0.12 * s, 0.11 * s, 0.11 * s, x + 0.16 * s, 0.52 * s, 0, body);
      b.cone(0.03 * s, 0.08 * s, x + 0.29 * s, 0.5 * s, 0, ORANGE, 0, 0, -Math.PI / 2);
      for (const z of [-1, 1]) b.ball(0.018 * s, 0.022 * s, 0.015 * s, x + 0.22 * s, 0.54 * s, z * 0.075 * s, 0x111111);
    } else {
      b.ball(0.22 * s, 0.15 * s, 0.14 * s, x, 0.3 * s, 0, body);
      b.cone(0.07 * s, 0.15 * s, x - 0.24 * s, 0.34 * s, 0, body, 0, 0, Math.PI / 2);   // tail
      b.cap(0.045 * s, 0.2 * s, x + 0.16 * s, 0.52 * s, 0, body, 0, 0, -0.25);         // neck
      b.ball(0.085 * s, 0.075 * s, 0.075 * s, x + 0.22 * s, 0.7 * s, 0, body);
      b.cone(0.035 * s, 0.11 * s, x + 0.33 * s, 0.68 * s, 0, ORANGE, 0, 0, -Math.PI / 2);
      for (const z of [-1, 1]) b.ball(0.016 * s, 0.02 * s, 0.014 * s, x + 0.26 * s, 0.72 * s, z * 0.055 * s, 0x111111);
    }
    for (const z of [-1, 1]) b.ball(0.15 * s, 0.07 * s, 0.03 * s, x - 0.02 * s, 0.33 * s, z * 0.13 * s, shade(body, 0.9)); // wings
    const v = new VB(TRAFFIC_D);
    v.cap(0.016 * s, 0.1 * s, 0, -0.07 * s, 0, ORANGE);
    v.ball(0.05 * s, 0.015 * s, 0.04 * s, 0.03 * s, -0.145 * s, 0, ORANGE);       // webbed foot
    const lg = v.geometry();
    for (const z of [-1, 1]) parts.push(part(lg, x, 0.16 * s, z * 0.06 * s, 'leg', { ph: z > 0 ? 0 : Math.PI }));
  };
  goose(0.75, 1.15, 0xffffff);
  for (const x of [0.05, -0.4, -0.85]) goose(x, 0.62, 0xffe46b, true);
  return { geo: b.geometry(), parts };
}

function buildCombine(sp = false, wn = false) {   // wn: an icy blue snow blower
  const b = new VB(TRAFFIC_D), G = sp ? 0x2b2433 : wn ? 0x3f86d8 : 0x2f9a3a, Y = sp ? 0xff8a1a : wn ? 0xdff3ff : 0xffd23f, dark = 0x2a2a2a;
  if (wn) { b.ball(0.62, 0.1, 0.38, -0.3, 1.14, 0, 0xffffff); b.ball(0.32, 0.08, 0.34, 0.25, 1.65, 0, 0xffffff); }   // snow on its back
  b.rbox(1.5, 0.75, 0.82, -0.25, 0.7, 0, G, 0.16);                      // body
  b.rbox(0.62, 0.12, 0.84, -0.25, 1.1, 0, Y, 0.05);                     // stripe
  b.rbox(0.54, 0.5, 0.62, 0.25, 1.32, 0, sp ? 0x4a3a6a : 0xbfe9ff, 0.1);   // cab glass
  b.rbox(0.64, 0.07, 0.7, 0.25, 1.6, 0, 0xffffff, 0.03);
  b.rbox(0.45, 0.42, 0.45, -0.65, 1.28, 0, G, 0.12);                    // grain tank
  b.cyl(0.05, 0.05, 0.9, -0.75, 1.55, 0.3, Y, 0, 0, 1.2);               // unloading auger
  b.rbox(0.14, 0.3, 1.15, 0.75, 0.32, 0, Y, 0.05);                      // header, a little wider than the body
  b.rbox(0.34, 0.06, 1.15, 0.86, 0.12, 0, Y, 0.025);
  for (let z = -0.5; z <= 0.51; z += 0.125) b.cone(0.03, 0.14, 1.06, 0.12, z, 0xb0b0b0, 0, 0, -Math.PI / 2); // teeth
  b.cyl(0.035, 0.035, 0.4, -0.2, 1.35, -0.25, 0x555555);                // exhaust
  const parts = [];
  const big = wheelGeo(0.33, 0.2, dark, Y), small = wheelGeo(0.2, 0.16, dark, Y);
  for (const s of [-1, 1]) {
    parts.push(part(big, 0.15, 0.33, s * 0.44, 'wheel', { r: 0.33 }));
    parts.push(part(small, -0.75, 0.2, s * 0.4, 'wheel', { r: 0.2 }));
  }
  const reel = new VB(TRAFFIC_D);                                       // spinning reel
  reel.cyl(0.035, 0.035, 1.05, 0, 0, 0, 0xd63a2f, Math.PI / 2, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    reel.cyl(0.025, 0.025, 1.05, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, Y, Math.PI / 2, 0, 0);
    for (const z of [-0.48, 0, 0.48]) reel.rbox(0.42, 0.035, 0.035, 0, 0, z, 0xd63a2f, 0.012, 0, 0, a);
  }
  parts.push(part(reel.geometry(), 0.95, 0.5, 0, 'spin', { axis: 'z', rate: -5 }));
  return centred({ geo: b.geometry(), parts }, -1.05, 1.15);
}

// Crop duster biplane: flies low along its lane, wings overhang the lanes either side.
function buildPlane(sp = false) {   // sp: black and purple, with a witch at the stick
  const b = new VB(TRAFFIC_D), Y = sp ? 0x2b2433 : 0xffcf2a, R = sp ? 0x6a3fa0 : 0xe2412f;
  b.cap(0.15, 1.0, -0.05, 0.75, 0, Y, 0, 0, Math.PI / 2);              // fuselage
  b.cyl(0.17, 0.15, 0.16, 0.6, 0.75, 0, R, 0, 0, Math.PI / 2);          // cowling
  b.rbox(0.42, 0.05, 2.1, 0.2, 0.6, 0, Y, 0.024);                       // lower wing
  b.rbox(0.42, 0.05, 2.1, 0.25, 1.08, 0, R, 0.024);                     // upper wing
  b.rbox(0.3, 0.05, 0.7, -0.6, 0.82, 0, R, 0.024);                      // tail plane
  b.rbox(0.28, 0.3, 0.05, -0.62, 0.98, 0, R, 0.024);                    // fin
  b.ball(0.11, 0.11, 0.11, 0.05, 0.96, 0, sp ? 0x8fd16a : 0x6b4a8a);     // pilot
  if (sp) { b.cyl(0.2, 0.2, 0.02, 0.05, 1.06, 0, 0x1c1824); b.cone(0.1, 0.26, 0.02, 1.2, 0, 0x1c1824, 0, 0, 0.3); }   // her pointy hat
  b.cyl(0.02, 0.02, 0.5, -0.1, 0.56, 0, 0xbfbfbf, Math.PI / 2, 0, 0);   // spray boom
  for (const s of [-1, 1]) {
    b.cyl(0.02, 0.02, 0.44, 0.25, 0.84, s * 0.85, 0x8a5a33);            // wing struts
    b.cyl(0.015, 0.015, 0.3, 0.3, 0.43, s * 0.17, 0x555555);
    b.ball(0.07, 0.07, 0.04, 0.3, 0.26, s * 0.22, 0x2a2a2a);            // wheels
    b.torus(0.03, 0.01, Math.PI * 2, 0.15, 0.99, s * 0.045, 0x111111, 0, Math.PI / 2, 0); // goggles
  }
  const prop = new VB(TRAFFIC_D);
  prop.cone(0.06, 0.12, 0.03, 0, 0, 0xcccccc, 0, 0, -Math.PI / 2);
  prop.rbox(0.03, 0.6, 0.09, 0, 0, 0, 0x333333, 0.014);
  return { geo: b.geometry(), parts: [part(prop.geometry(), 0.7, 0.75, 0, 'spin', { axis: 'x', rate: 40 })] };
}

const KAYAKS = [0xff4b4b, 0xffcf2a, 0x46a6ff, 0xff8fc8];
function buildKayak(len, col) {
  const b = new VB(TRAFFIC_D);
  b.ball(len / 2 + 0.12, 0.12, 0.26, 0, 0, 0, col);                     // hull, pointed at both ends
  b.ball(len / 2 - 0.05, 0.035, 0.2, 0, 0.085, 0, shade(col, 1.15));   // deck
  for (let i = 0; i < len - 1; i++) b.ball(0.24, 0.035, 0.15, -(len - 2) / 2 + i, 0.105, 0, 0x4a3a66);   // cockpits
  b.cap(0.015, 0.8, 0.15, 0.15, 0, 0x8a5a33, Math.PI / 2, 0, 0);       // paddle across the deck
  for (const s of [-1, 1]) b.ball(0.06, 0.015, 0.11, 0.15, 0.15, s * 0.47, 0xffffff);
  return { geo: b.geometry(), parts: [] };
}

function buildLog(len, sp = false) {
  const b = new VB(TRAFFIC_D), BARKC = sp ? 0x3e2c22 : 0x8a5a33;
  b.cyl(0.17, 0.17, len, 0, 0, 0, BARKC, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {                                            // cut ends with rings
    b.cyl(0.15, 0.15, 0.02, s * len / 2, 0, 0, 0xd9b27c, 0, 0, Math.PI / 2);
    b.cyl(0.07, 0.07, 0.025, s * len / 2, 0, 0, 0xb88a52, 0, 0, Math.PI / 2);
  }
  b.ball(0.06, 0.06, 0.06, len * 0.2, 0.08, 0.15, 0x7a4c2a);            // knot
  b.cyl(0.04, 0.06, 0.18, -len * 0.25, 0.17, 0.05, BARKC, 0, 0, 0.6);   // stubby branch
  return { geo: b.geometry(), parts: [] };
}

// ---------- spooky farm: Halloween stand-ins for the traffic ----------
// (The pattern for every seasonal look to come, winter, spring and the rest: a stand-in
// model per mover kind, chosen in dress(); the lanes, speeds and lengths never change.)
// The same movers in the same places (so every screen still agrees): only what they
// look like changes. Tractors go black (or turn into a pair of ghosts), cows become
// mummies or a vampire, geese a swarm of bats, bulls black with glowing red eyes.
const SPOOK_W = 0xf3f0ff, SPOOK_INK = 0x2a2033;
function buildGhosts() {   // two sheet ghosts, bobbing side by side (a tractor's length)
  const b = new VB(TRAFFIC_D), parts = [];
  const g = new VB(TRAFFIC_D);
  g.ball(0.3, 0.32, 0.28, 0, 0.3, 0, SPOOK_W);                            // head and shoulders
  g.cyl(0.3, 0.37, 0.34, 0, 0.04, 0, SPOOK_W);                            // the sheet falling
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.ball(0.09, 0.08, 0.09, Math.cos(a) * 0.32, -0.14, Math.sin(a) * 0.32, SPOOK_W); }   // a wavy hem
  for (const s of [-1, 1]) {
    g.ball(0.05, 0.075, 0.03, s * 0.1, 0.36, 0.25, SPOOK_INK);           // eyes
    g.ball(0.1, 0.05, 0.06, s * 0.33, 0.1, 0.06, SPOOK_W, 0, 0, s * 0.5);   // little arms
  }
  g.ball(0.045, 0.06, 0.03, 0, 0.22, 0.265, SPOOK_INK);                   // "oooo"
  const geo = g.geometry();
  for (const [x, ph] of [[-0.42, 0], [0.42, 2.2]]) {
    b.ball(0.26, 0.012, 0.2, x, 0.012, 0, 0x8a78b8);                      // a glow on the ground under each
    parts.push(part(geo, x, 0.62, 0, 'float', { rate: 2.6, ph, amp: 0.1 }));
  }
  return { geo: b.geometry(), parts, noFlip: true };
}
function buildMummies() {   // two mummies shuffling along, arms out (a cow's length)
  const b = new VB(TRAFFIC_D), glow = new VB(TRAFFIC_D), parts = [], A = 0xe9e2c8, B = 0xc9bf9c;
  const band = (x, y) => ((Math.floor(y * 20 + x * 4) % 2) + 2) % 2 ? A : B;
  const lg = legGeo(0.5, 0.065, A, B);
  for (const [mx, ph] of [[0.33, 0], [-0.33, Math.PI]]) {
    b.cap(0.16, 0.3, mx, 0.74, 0, band);                                   // wrapped body
    b.ball(0.15, 0.16, 0.15, mx + 0.02, 1.1, 0, band);                     // wrapped head
    for (const s of [-1, 1]) {
      b.cap(0.055, 0.3, mx + 0.2, 0.92, s * 0.14, band, 0, 0, Math.PI / 2);   // arms out in front
      glow.ball(0.026, 0.03, 0.02, mx + 0.155, 1.12, s * 0.06, 0x9dff6a);    // glowing green eyes
      parts.push(part(lg, mx, 0.5, s * 0.08, 'leg', { ph: ph + (s > 0 ? 0 : Math.PI) }));
    }
    b.cap(0.022, 0.24, mx - 0.12, 0.5, 0.13, A, 0.5, 0, 0.7);              // a loose bandage trailing
  }
  return { geo: b.geometry(), parts, glow: glow.geometry() };
}
function buildVampire() {   // a vampire gliding sideways, cape spread wide (a cow's length)
  const b = new VB(TRAFFIC_D), glow = new VB(TRAFFIC_D), SKIN = 0xdfe6ef, SUIT = 0x1c1824, CAPE = 0x231a2e, LINE = 0xa3122e, HAIR = 0x15121a;
  b.cyl(0.15, 0.24, 0.62, 0, 0.4, 0, SUIT);                                // long coat
  b.rbox(0.12, 0.2, 0.04, 0, 0.6, 0.15, 0xffffff, 0.02);                  // shirt front
  b.ball(0.05, 0.03, 0.02, 0, 0.7, 0.17, LINE);                           // a red bow
  b.ball(0.17, 0.19, 0.17, 0, 0.9, 0, SKIN);                              // pale face
  b.ball(0.18, 0.11, 0.18, 0, 1.0, -0.02, HAIR);                          // slicked hair...
  b.cone(0.05, 0.08, 0, 0.99, 0.15, HAIR, Math.PI, 0, 0);                  // ...with a widow's peak
  b.ball(0.05, 0.012, 0.01, 0, 0.83, 0.16, 0x5a1020);                     // mouth
  for (const s of [-1, 1]) {
    glow.ball(0.032, 0.026, 0.015, s * 0.062, 0.92, 0.155, 0xff2a3a);     // glowing red eyes
    b.cone(0.012, 0.035, s * 0.025, 0.815, 0.162, 0xffffff, Math.PI, 0, 0);   // fangs
    b.rbox(0.17, 0.26, 0.03, s * 0.15, 0.94, -0.06, LINE, 0.02, 0, s * 0.45, 0);   // tall collar
    b.ball(0.07, 0.04, 0.1, s * 0.07, 0.04, 0.03, SUIT);                   // shoes
  }
  const parts = [];
  for (const s of [-1, 1]) {
    const w = new VB(TRAFFIC_D);
    w.rbox(0.56, 0.64, 0.03, s * 0.28, -0.3, -0.02, CAPE, 0.03);          // a cape wing, held out...
    w.rbox(0.5, 0.58, 0.02, s * 0.27, -0.3, 0.005, LINE, 0.03);           // ...red lining to the front
    parts.push(part(w.geometry(), s * 0.12, 0.76, -0.04, 'flap', { axis: 'y', s, rate: 3, ph: 0, amp: 0.25 }));
  }
  return { geo: b.geometry(), parts, glow: glow.geometry(), noFlip: true };
}
function buildBats() {   // a swarm of four bats, wings flapping (the geese's length)
  const b = new VB(TRAFFIC_D), glow = new VB(TRAFFIC_D), parts = [], BAT = 0x2a2033;
  const wing = s => {
    const v = new VB(TRAFFIC_D);
    v.ball(0.13, 0.014, 0.17, 0.0, 0, s * 0.15, BAT);
    v.ball(0.1, 0.014, 0.12, -0.06, 0, s * 0.3, BAT);
    v.ball(0.07, 0.014, 0.08, 0.06, 0, s * 0.29, BAT);
    return v.geometry();
  };
  const wings = [wing(-1), wing(1)];
  [[0.75, 0.8, 0], [0.22, 1.1, 1.3], [-0.32, 0.65, 2.6], [-0.82, 0.98, 4]].forEach(([x, y, ph]) => {
    b.ball(0.13, 0.11, 0.1, x, y, 0, BAT);                                // body
    b.ball(0.09, 0.085, 0.085, x + 0.12, y + 0.05, 0, BAT);               // head
    for (const s of [-1, 1]) {
      b.cone(0.035, 0.09, x + 0.12, y + 0.16, s * 0.05, BAT);             // pointy ears
      glow.ball(0.022, 0.022, 0.016, x + 0.2, y + 0.07, s * 0.04, 0xff3a3a);   // red eyes
      parts.push(part(wings[s > 0 ? 1 : 0], x, y + 0.02, 0, 'flap', { axis: 'x', s, rate: 16, ph, amp: 0.8 }));
    }
  });
  return { geo: b.geometry(), parts, glow: glow.geometry() };
}
function buildSkeletons(len) {   // cute skeletons floating on their backs, head to toe, a log's length (still good to hop along)
  const b = new VB(TRAFFIC_D), BONE = 0xf4ecd8, BONE_D = 0xd8ccb0, INK = SPOOK_INK;
  for (let i = 0; i < len; i++) {
    const cx = -(len - 1) / 2 + i;
    b.ball(0.2, 0.15, 0.19, cx + 0.27, 0.03, 0, BONE);                       // a round skull, face up
    for (const s of [-1, 1]) {
      b.ball(0.065, 0.03, 0.06, cx + 0.31, 0.15, s * 0.075, INK);            // big round eye sockets...
      b.ball(0.02, 0.012, 0.02, cx + 0.335, 0.172, s * 0.075 + 0.018, 0xffffff);   // ...with a twinkle
      b.cap(0.024, 0.2, cx - 0.36, 0.03, s * 0.07, BONE, 0, 0, Math.PI / 2);   // legs
      b.ball(0.04, 0.035, 0.045, cx - 0.48, 0.03, s * 0.07, BONE);           // knobbly feet
      b.cap(0.02, 0.2, cx + 0.04, 0.1, s * 0.02, BONE, Math.PI / 2, 0, s * 0.6);   // arms folded over the chest
    }
    b.ball(0.022, 0.015, 0.02, cx + 0.24, 0.165, 0, INK);                     // a little nose
    for (const z of [-0.05, 0, 0.05]) b.ball(0.018, 0.012, 0.018, cx + 0.17 + Math.abs(z) * 0.6, 0.15, z, INK);   // and a smile
    b.cap(0.03, 0.42, cx - 0.04, 0.04, 0, BONE_D, 0, 0, Math.PI / 2);         // spine
    for (let k = 0; k < 3; k++) b.cap(0.02, 0.22, cx + 0.07 - k * 0.08, 0.06, 0, BONE, Math.PI / 2, 0, 0);   // ribs
    b.ball(0.08, 0.05, 0.12, cx - 0.22, 0.04, 0, BONE);                       // hips
  }
  return { geo: b.geometry(), parts: [] };
}
function buildStyxBoat(len) {   // a ferry on the river Styx: a long black boat, a green lamp at the prow, a hooded ferryman at the back and ghostly passengers
  const b = new VB(TRAFFIC_D), glow = new VB(TRAFFIC_D), HULL = 0x2a2230, CLOAK = 0x2a2033;
  b.ball(len / 2 + 0.12, 0.14, 0.3, 0, 0, 0, HULL);
  b.ball(len / 2 - 0.05, 0.04, 0.24, 0, 0.09, 0, 0x3e3448);                 // deck
  for (const s of [-1, 1]) b.cap(0.05, 0.32, s * (len / 2 + 0.04), 0.2, 0, HULL, 0, 0, -s * 0.55);   // prow and stern curl up
  b.cap(0.015, 0.52, len / 2 - 0.12, 0.36, 0, 0x5a4a3a);                    // the lamp's pole...
  glow.ball(0.065, 0.075, 0.065, len / 2 - 0.12, 0.65, 0, 0x9dff6a);       // ...and its green flame
  const fx = -len / 2 + 0.35;
  b.cone(0.17, 0.56, fx, 0.37, 0, CLOAK);                                   // the ferryman's cloak...
  b.ball(0.11, 0.12, 0.11, fx, 0.67, 0, CLOAK);                             // ...and hood
  for (const s of [-1, 1]) glow.ball(0.02, 0.018, 0.012, fx + 0.095, 0.67, s * 0.035, 0x9dff6a);   // two eyes in the dark
  b.cap(0.015, 0.95, fx + 0.14, 0.42, 0.15, 0x8a6a4a, 0.3, 0, -0.4);        // his pole
  for (let x = fx + 0.65; x < len / 2 - 0.35; x += 0.7) {                   // a ghost passenger in each seat
    b.ball(0.13, 0.15, 0.12, x, 0.27, 0, SPOOK_W);
    b.cyl(0.13, 0.15, 0.12, x, 0.15, 0, SPOOK_W);
    for (const z of [-1, 1]) for (const s of [-1, 1]) b.ball(0.02, 0.03, 0.012, x + s * 0.045, 0.31, z * 0.115, SPOOK_INK);   // eyes (on both sides)
  }
  return { geo: b.geometry(), parts: [], glow: glow.geometry() };
}
const _bf = new THREE.Vector3();
function demonBull(m, dt) {   // a spooky bull trails red smoke from its eyes and kicks up fire from its hooves
  if (!m.active || !m.mesh.visible || Math.abs(m.x) > VIS || Math.random() > dt * 24) return;
  const s = Math.random() < 0.5 ? 1 : -1;
  m.mesh.localToWorld(_bf.set(0.64, 0.81, s * 0.115));
  burst(_bf.x, _bf.y, _bf.z, [0xff2a2a, 0xb01010, 0x6a0a0a], 1, 0.35, 0.6, 0.07, 0.6, true);
  m.mesh.localToWorld(_bf.set(Math.random() * 0.8 - 0.4, 0.04, Math.random() * 0.36 - 0.18));
  burst(_bf.x, _bf.y, _bf.z, [0xffb02a, 0xff6a1a, 0xffe07a], 1, 0.8, 2.5, 0.05, 0.35, true);
}
function snowBull(m, dt) {   // the mammoth throws up snow as it charges
  if (!m.active || !m.mesh.visible || Math.abs(m.x) > VIS || Math.random() > dt * 26) return;
  m.mesh.localToWorld(_bf.set(Math.random() * 0.8 - 0.5, 0.08, Math.random() * 0.5 - 0.25));
  burst(_bf.x, _bf.y, _bf.z, [0xffffff, 0xd9ecff], 2, 1.1, 2.8, 0.11, 0.5, true);
}
function buildWitch() {   // a witch on her broomstick (a crop duster's length): hat, cape, stripy stockings and her cat
  const b = new VB(TRAFFIC_D), glow = new VB(TRAFFIC_D), DRESS = 0x4a2a6a, SKIN = 0x8fd16a, HAT = 0x1c1824, STRAW = 0xd9a84a, INK = SPOOK_INK;
  b.cap(0.035, 1.3, 0, 0.62, 0, 0x8a5a33, 0, 0, Math.PI / 2);                // the broomstick, nose to tail
  b.cone(0.17, 0.42, -0.72, 0.62, 0, STRAW, 0, 0, Math.PI / 2);             // its bristles, fanning out behind
  b.cyl(0.07, 0.07, 0.05, -0.5, 0.62, 0, 0x8a3a2a, 0, 0, Math.PI / 2);       // and their binding
  b.cone(0.2, 0.42, -0.04, 0.78, 0, DRESS);                                   // her dress...
  b.ball(0.13, 0.15, 0.12, 0, 0.94, 0, DRESS);                                // ...and shoulders
  for (const s of [-1, 1]) {
    b.cap(0.035, 0.26, 0.06, 0.46, s * 0.08, (x, y) => (Math.floor(y * 30) % 2 ? 0xffffff : 0x9b2dff), 0, 0, 0.3);   // stripy stockings
    b.ball(0.06, 0.04, 0.045, 0.12, 0.33, s * 0.08, HAT);                     // pointy boots
    b.cap(0.03, 0.22, 0.12, 0.8, s * 0.1, DRESS, 0, 0, -1.1);                  // arms, hands on the broom
    b.ball(0.035, 0.035, 0.035, 0.22, 0.66, s * 0.06, SKIN);
    b.ball(0.02, 0.026, 0.012, 0.135, 1.18, s * 0.045, INK);                  // eyes
    b.ball(0.025, 0.015, 0.01, 0.13, 1.12, s * 0.07, 0xff9ec0);               // rosy cheeks
  }
  b.ball(0.12, 0.12, 0.11, 0.03, 1.15, 0, SKIN);                              // her face
  b.cone(0.025, 0.1, 0.17, 1.14, 0, SKIN, 0, 0, -Math.PI / 2);                // a long nose
  b.ball(0.12, 0.1, 0.13, -0.06, 1.12, 0, 0xff8a1a);                          // orange hair behind
  b.cyl(0.21, 0.21, 0.02, 0.01, 1.25, 0, HAT);                                // her hat: the brim...
  b.cyl(0.11, 0.11, 0.04, 0.0, 1.28, 0, 0x9b2dff);                            // ...a purple band...
  b.cone(0.1, 0.34, -0.04, 1.44, 0, HAT, 0, 0, 0.4);                          // ...and the point, flopping back
  b.ball(0.07, 0.06, 0.06, -0.42, 0.7, 0, HAT);                               // her black cat, riding behind
  b.ball(0.055, 0.05, 0.05, -0.36, 0.78, 0, HAT);
  for (const s of [-1, 1]) { b.cone(0.02, 0.05, -0.36, 0.84, s * 0.03, HAT); glow.ball(0.014, 0.016, 0.01, -0.31, 0.79, s * 0.025, 0xffd23f); }
  b.cap(0.012, 0.16, -0.5, 0.78, 0, HAT, 0, 0, 0.7);                          // its tail
  const cape = new VB(TRAFFIC_D);
  cape.rbox(0.36, 0.03, 0.3, -0.18, 0, 0, 0x2a1838, 0.012);
  return { geo: b.geometry(), glow: glow.geometry(), parts: [part(cape.geometry(), -0.04, 1.02, 0, 'flap', { axis: 'z', s: 1, rate: 9, ph: 0, amp: 0.3 })] };
}
const SPOOKY_TRACTORS = [[0x2b2433, 0xff8a1a], [0x3a1f4a, 0x9dff6a], [0x1c1824, 0xb070ff], [0x4a1a1a, 0xffb02a]];
// Winter's models (winter.js), built with the game's own tools.
const winter = createWinter({
  THREE, VB, prim, shade, toon, part, legGeo, centred, buildTractor, buildCombine, finishHero, wobble, guitarMesh, glowAt, GLOW_LAYER,
  get GLOW_VMAT() { return GLOW_VMAT; }, get lamps() { return lamps; },
});
function buildSpooky(kind) {
  if (kind === 'ghosts') return buildGhosts();
  if (kind === 'mummies') return buildMummies();
  if (kind === 'vampire') return buildVampire();
  if (kind === 'bats') return buildBats();
  if (kind.startsWith('tractor')) { const [c, h] = SPOOKY_TRACTORS[+kind.slice(7)]; return buildTractor(c, h, false, true); }
  if (kind.startsWith('wagon')) { const [c, h] = SPOOKY_TRACTORS[+kind.slice(5)]; return buildTractor(c, h, true, true); }
  if (kind.startsWith('kayak')) return buildStyxBoat(+kind[5]);
  if (kind === 'bull') return buildBull(true);
  if (kind === 'combine') return buildCombine(true);
  if (kind === 'plane') return buildWitch();
  return buildSkeletons(LEN[kind]);   // the logs
}
// What got you, on the spooky farm (for the sign): ghosts, mummies, a vampire, bats, a haunted tractor...
const spookyCulprit = m => { const k = spookKind(m).slice(3); if (WINTER) return k.replace(/\d+$/, '').replace('plane', 'sleigh'); return k.startsWith('tractor') ? 'tractor' : k.startsWith('wagon') ? 'wagon' : k === 'plane' ? 'witch' : k; };
// Which stand-in a mover wears: its own skin roll mixes ghosts in with the tractors, mummies with vampires.
function spookKind(m) {
  if (WINTER) return 'wn:' + winter.trafficKind(m);
  if (m.kind.startsWith('tractor')) return m.skin < 0.45 ? 'sp:ghosts' : 'sp:' + m.kind;
  if (m.kind === 'cow') return m.skin < 0.5 ? 'sp:mummies' : 'sp:vampire';
  if (m.kind === 'geese') return 'sp:bats';
  return 'sp:' + m.kind;
}
const GLOW_VMAT = new THREE.MeshBasicMaterial({ vertexColors: true });   // eyes and lamps that shine in the dark

const LEN = { cow: 1.35, bull: 1.45, log2: 2, log3: 3, log4: 4, geese: 2.2, combine: 2.6, plane: 1.6 };
const TRACTORS = [[0xd63a2f, 0xffd23f], [0x3aa340, 0xffd23f], [0x3b7be0, 0xffffff], [0xff8a2a, 0x333333]];
TRACTORS.forEach((_, i) => { LEN['tractor' + i] = 1.7; LEN['wagon' + i] = 3.15; });
KAYAKS.forEach((_, i) => { LEN['kayak2_' + i] = 2.2; LEN['kayak3_' + i] = 3.2; });
const MODELS = {};
function model(kind) {
  if (MODELS[kind]) return MODELS[kind];
  const was = rnd;
  rnd = Math.random;
  try { return (MODELS[kind] = buildModel(kind)); } finally { rnd = was; }
}
function buildModel(kind) {
  let m;
  if (kind.startsWith('sp:')) m = buildSpooky(kind.slice(3));
  else if (kind.startsWith('wn:')) m = winter.buildTraffic(kind.slice(3), LEN);
  else if (kind.startsWith('tractor')) { const [c, h] = TRACTORS[+kind.slice(7)]; m = buildTractor(c, h, false); }
  else if (kind.startsWith('wagon')) { const [c, h] = TRACTORS[+kind.slice(5)]; m = buildTractor(c, h, true); }
  else if (kind.startsWith('kayak')) m = buildKayak(+kind[5], KAYAKS[+kind.slice(7)]);
  else if (kind === 'cow') m = buildCow();
  else if (kind === 'bull') m = buildBull();
  else if (kind === 'geese') m = buildGeese();
  else if (kind === 'combine') m = buildCombine();
  else if (kind === 'plane') m = buildPlane();
  else m = buildLog(LEN[kind]);
  return m;
}
// How fast legs cycle per unit of ground covered, and how far they swing.
const GAIT = { cow: [7, 0.4], bull: [3.2, 0.75], geese: [11, 0.6] };

// Sunflowers are the collectible. Built standing on the ground at the origin.
const FLOWER_GEO = (() => {
  const b = new VB(0.6);
  b.cap(0.025, 0.42, 0, 0.25, 0, 0x3f8f2f);
  b.ball(0.1, 0.025, 0.05, 0.09, 0.24, 0, 0x4faa38, 0, 0, 0.4);
  b.ball(0.1, 0.025, 0.05, -0.09, 0.33, 0, 0x4faa38, 0, 0, -0.4);
  for (let i = 0; i < 12; i++) {                                        // petals, pointing out from the middle
    const a = i * Math.PI / 6;
    b.ball(0.035, 0.085, 0.022, Math.cos(a) * 0.13, 0.66 + Math.sin(a) * 0.13, 0.02, i % 2 ? 0xffcc1a : 0xffb000, 0, 0, a - Math.PI / 2);
  }
  b.cyl(0.1, 0.1, 0.07, 0, 0.66, 0.04, 0x7a4a1c, Math.PI / 2, 0, 0);
  return b.geometry();
})();
const FLOWER_MAT = toon({ vertexColors: true, emissive: 0x3a2400 });

// A swinging farm gate, hinged at the origin, its panel reaching along -z.
const GATE_GEO = (() => {
  const v = new VB(TRAFFIC_D), W = 0xf4ead8, R = 0xc9473a;
  for (const y of [0.22, 0.5, 0.78]) v.rbox(0.07, 0.07, 0.92, 0, y, -0.48, W, 0.025);      // rails
  v.rbox(0.06, 0.06, 1.06, 0, 0.5, -0.48, W, 0.022, Math.atan2(0.56, 0.85), 0, 0);        // diagonal brace
  v.rbox(0.09, 0.82, 0.09, 0, 0.42, -0.04, R, 0.03);                                     // hinge stile
  v.rbox(0.09, 0.82, 0.09, 0, 0.42, -0.92, R, 0.03);                                     // latch stile
  v.cyl(0.03, 0.03, 0.1, 0, 0.5, -0.98, 0x777777, Math.PI / 2, 0, 0);                    // latch
  return v.geometry();
})();

// ---------- audio (tiny synth, no files) ----------
let music = null;   // created with the audio context on the first tap
// The song's key and scale, bought in the shop's Music tab: semitones from D (the tune's
// own key), kept within -6..5 so nothing goes too low or shrill, and a scale from SCALES
// (music.js). Farm settings: guests hear the host's key. Every hopper sound follows
// keyNow(), the key the tune is playing right now, so hops, pads and fishing notes
// never clash with the music while it changes over.
const tuneScale = () => music?.haunted === 'spooky' ? 'spooky' : music?.haunted || songStyle() === 'winter' ? 'major' : songScale();   // the season's own while it has the song: harmonic minor for Halloween, major for winter
const SONG_KEYS = [['C', -2], ['Db', -1], ['D', 0], ['Eb', 1], ['E', 2], ['F', 3], ['Fs', 4], ['G', 5], ['Ab', -6], ['A', -5], ['Bb', -4], ['B', -3]];
const KEY_PRICE = 50;
const songKey = () => { const n = store.get('bl-key', 0); return SONG_KEYS.some(k => k[1] === n) ? n : 0; };
const songScale = () => { const sc = store.get('bl-scale', 'major'); return SCALES[sc] && !SCALES[sc].hidden ? sc : 'major'; };
const keyNow = () => (music ? [music.key, music.scale] : [songKey(), songScale()]);
// A note of the D major tune (MIDI) in the key and scale the song's playing in, in Hz.
const noteHz = (m, [k, sc] = keyNow()) => 440 * 2 ** ((inScale(m, sc, k) - 69) / 12);
const ARP_WALK = [0, 1, 2, 3, 2, 1];   // up root, 3rd, 5th, octave, and back down
// Step i of the key's pentatonic (0 = the key note near D4, 5 = an octave up, ...), in Hz.
function pentHz(i, [k, sc] = keyNow()) {
  const p = SCALES[sc].pent, o = Math.floor(i / p.length);
  return 293.66 * 2 ** ((k + p[i - o * p.length] + 12 * o) / 12);
}
// The pads play the whole scale: a major or minor key's seven notes (each a step of D major,
// moved by the scale's deg), or a scale's own five if it has no seven.
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const padSteps = (sc = keyNow()[1]) => { const s = SCALES[sc]; return s.deg ? MAJOR_STEPS.map((m, i) => m + s.deg[i]) : s.pent; };
// Step i of the key's whole scale (0 = the key note near D4, 7 = an octave up in major), in Hz.
function scaleHz(i, [k, sc] = keyNow()) {
  const p = padSteps(sc), o = Math.floor(i / p.length);
  return 293.66 * 2 ** ((k + p[i - o * p.length] + 12 * o) / 12);
}
// A sound effect's little tune, written in D major, in the song's key and scale.
function inKey(f) {
  const [k, sc] = keyNow(), m = Math.round(69 + 12 * Math.log2(f / 440));
  return f * 2 ** ((inScale(m, sc, k) - m) / 12);
}
const sfx = (() => {
  // Signal flow: effects -> master (effects volume) -> out (mute); music -> musicBus (music volume) -> out.
  let ctx = null, master = null, out = null, musicBus = null, noiseBuf = null, hushed = false;
  let muted = store.get('bl-mute', false);
  const vol = { music: store.get('bl-vol-music', 0.8), fx: store.get('bl-vol-fx', 0.9) };
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });   // the shortest delay the device allows: the Jam Stage needs it
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.55;
      // A safety limit so loud moments never clip in headphones: a soft clipper, straight-through
      // at normal levels and rounding off only the peaks. (A compressor would hold every sound
      // back ~6 ms to look ahead, and every millisecond shows when you jam.)
      const limit = ctx.createWaveShaper(), curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); }
      limit.curve = curve;
      out.connect(limit).connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = vol.fx;
      master.connect(out);
      musicBus = ctx.createGain();
      musicBus.gain.value = vol.music;
      musicBus.connect(out);
      music = createMusic(ctx, musicBus);   // the sound button mutes both
      music.setStyle(songStyle());
      music.setKey(songKey(), tuneScale());
      music.start();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();   // 'suspended', or iOS's 'interrupted' after a call or the app going to the background
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.15, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  // ---- hop voices ----
  // Two octaves of the key's pentatonic (D major's: D E F# A B): climbs from the key note
  // up to the top, then walks back down.
  const TAP_LEN = 0.12;   // how long a quick tap on a Jam Stage pad is held
  const HOP_TUNE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 8, 7, 6, 5, 4, 3, 2, 1];   // steps for pentHz()
  let hopStep = 0, pulse = null;
  function env(g, t, vol, dur, attack = 0.004) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function sweep(type, f0, f1, t, dur, vol) {                  // a quick pitch glide
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    env(g, t, vol, dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function pulseWave() {                                       // a thin pulse: the banjo-ish colour
    if (!pulse) {
      const k = 32, re = new Float32Array(k), im = new Float32Array(k);
      for (let i = 1; i < k; i++) im[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * 0.2);
      pulse = ctx.createPeriodicWave(re, im);
    }
    return pulse;
  }
  function pluck(f, t, dur, vol) {                             // thin pulse, bright attack that mellows: banjo-ish
    const o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), g = ctx.createGain();
    o.setPeriodicWave(pulseWave());
    o.frequency.value = f;
    f1.type = 'lowpass';
    f1.frequency.setValueAtTime(5000, t);
    f1.frequency.exponentialRampToValueAtTime(700, t + dur);
    env(g, t, vol, dur, 0.002);
    o.connect(f1).connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // A twangy guitar string: saw and triangle through a resonant filter that snaps down
  // from bright to the note's own harmonics, the pitch settling a hair from sharp onto the
  // note as the pick lets go, and a click of the pick.
  function guitar(f, t, dur, vol) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), mix = ctx.createGain(), f1 = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle';
    for (const x of [o, o2]) {
      x.frequency.setValueAtTime(f * 1.01, t);
      x.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    }
    mix.gain.value = 0.8;
    f1.type = 'lowpass';
    f1.Q.value = 7;
    f1.frequency.setValueAtTime(Math.min(6000, f * 14), t);
    f1.frequency.exponentialRampToValueAtTime(f * 3, t + 0.12);
    f1.frequency.exponentialRampToValueAtTime(f * 1.5, t + dur);
    env(g, t, vol, dur, 0.002);
    o.connect(f1); o2.connect(mix).connect(f1); f1.connect(g).connect(master);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), pg = ctx.createGain();
    s.buffer = noiseBuf;
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    env(pg, t, vol * 0.5, 0.012, 0.001);
    s.connect(hp).connect(pg).connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + 0.03);
  }
  function boing(f, t, dur, vol, glide = true) {               // up-glide, then a wobble that dies away
    const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * (glide ? 0.6 : 1.3), t);   // no glide: straight onto the note
    if (glide) o.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.06);
    lfo.frequency.value = 17;
    depth.gain.setValueAtTime(f * 0.25, t + 0.04);
    depth.gain.exponentialRampToValueAtTime(1, t + dur);
    lfo.connect(depth).connect(o.frequency);
    env(g, t, vol, dur);
    o.connect(g).connect(master);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }
  function chime(f, t, dur, vol) {                             // a struck bell: the note, and its brighter partials dying away first
    for (const [k, v, d] of [[1, 1, 1], [2.76, 0.35, 0.45], [5.4, 0.16, 0.22]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * k;
      env(g, t, vol * v, dur * d, 0.002);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + dur * d + 0.02);
    }
  }
  function jingle(t, vol) {                                    // a shake of sleigh bells: a few tiny grains, very high up
    for (const [dt, k] of [[0, 1], [0.022, 0.7], [0.05, 0.85], [0.085, 0.4]]) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf;
      f.type = 'bandpass'; f.frequency.value = 8200 + dt * 14000; f.Q.value = 5;
      env(g, t + dt, vol * k * 3, 0.07, 0.002);
      s.connect(f).connect(g).connect(master);
      s.start(t + dt, Math.random() * 0.5); s.stop(t + dt + 0.1);
    }
  }
  function rustle(t, dur, vol) {                               // noise through a rising band: leaves brushing
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(1600, t);
    f.frequency.exponentialRampToValueAtTime(5200, t + dur);
    env(g, t, vol, dur, 0.02);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  // A duck's quack: a buzzy sawtooth on the note through a nasal "aa" that opens and
  // closes, with a twang on top. The pitch never moves, so it stays in tune.
  function quack(f, t, dur, vol) {
    const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), nose = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = f;
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(800, t);
    bp.frequency.linearRampToValueAtTime(1500, t + dur * 0.3);
    bp.frequency.exponentialRampToValueAtTime(650, t + dur);
    nose.type = 'peaking';
    nose.frequency.value = 2600;
    nose.Q.value = 2;
    nose.gain.value = 9;
    env(g, t, vol, dur, 0.008);
    o.connect(bp).connect(nose).connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // A dog's woof: a low buzzy note through a "wuh" that opens and closes, with a puff
  // of breath. The pitch never moves, so it stays in tune.
  function woof(f, t, dur, vol) {
    const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = f;
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(380, t);
    bp.frequency.linearRampToValueAtTime(950, t + dur * 0.25);
    bp.frequency.exponentialRampToValueAtTime(320, t + dur);
    env(g, t, vol, dur, 0.006);
    o.connect(bp).connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
    const s = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain();   // the breath
    s.buffer = noiseBuf;
    nf.type = 'bandpass';
    nf.frequency.value = 900;
    nf.Q.value = 1.2;
    env(ng, t, vol * 0.35, dur * 0.5, 0.004);
    s.connect(nf).connect(ng).connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  // A frog's croak: a low reedy pulse whose loudness rattles on and off at an eighth
  // of the note's own frequency, so the rasp is in tune with it.
  function croak(f, t, dur, vol) {
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), am = ctx.createGain(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    o.setPeriodicWave(pulseWave());
    o.frequency.value = f;
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    lp.Q.value = 1.6;
    lfo.type = 'square';
    lfo.frequency.value = f / 8;
    am.gain.value = 0.5;
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(am.gain);
    env(g, t, vol, dur, 0.006);
    o.connect(lp).connect(am).connect(g).connect(master);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }
  // Something a little spooky: two glassy sines a hair apart that shimmer against each
  // other, trembling as they ring.
  function eerie(f, t, dur, vol) {
    for (const cents of [-10, 10]) {
      const o = ctx.createOscillator(), mix = ctx.createGain(), g = ctx.createGain(), trem = ctx.createOscillator(), depth = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = cents;
      trem.frequency.value = 7.5;
      depth.gain.value = 0.45;
      mix.gain.value = 0.55;
      trem.connect(depth).connect(mix.gain);
      env(g, t, vol, dur, 0.012);
      o.connect(mix).connect(g).connect(master);
      o.start(t); trem.start(t); o.stop(t + dur + 0.02); trem.stop(t + dur + 0.02);
    }
  }
  // The Spooky Organ: a cathedral pipe organ with every stop pulled, like the Phantom's.
  // Each note sounds its 16', 8', 4' and mixture pipes (slightly apart, so they beat
  // and shimmer), speaks with a breath, and rings on in a long stone-hall reverb.
  let organWave = null, organHall = null;
  function pipes(n, t, vol, len = 0) {
    if (!organWave) {
      const amp = [0, 1, 0.8, 0.6, 0.55, 0.35, 0.3, 0.15, 0.25, 0.1, 0.12];
      organWave = ctx.createPeriodicWave(new Float32Array(amp.length), new Float32Array(amp));
      organHall = ctx.createConvolver();
      const L = Math.floor(ctx.sampleRate * 3.4), b = ctx.createBuffer(2, L, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 2.6; }
      organHall.buffer = b;
      const wet = ctx.createGain();
      wet.gain.value = 0.5;
      organHall.connect(wet).connect(master);
    }
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(9000, n * 10);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.05);   // pipes take a moment to speak
    lp.connect(g);
    g.connect(master);
    g.connect(organHall);
    const oscs = [[0.5, 0.6, 0], [1, 0.9, -4], [1, 0.55, 5], [2, 0.45, 2], [3, 0.16, -1], [4, 0.13, 3]].map(([m, v, det]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.setPeriodicWave(organWave);
      o.frequency.value = n * m;
      o.detune.value = det;
      og.gain.value = v;
      o.connect(og).connect(lp);
      o.start(t);
      return o;
    });
    noise(0.07, vol * 0.5, 'bandpass', Math.min(8000, n * 6), Math.max(0, t - ctx.currentTime));   // the chiff of air
    let done = false, cap = 0;
    const release = (at = ctx.currentTime) => {
      if (done) return;
      done = true;
      clearTimeout(cap);
      if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(at); else g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(0.0001, at, 0.12);
      for (const o of oscs) o.stop(at + 0.9);
    };
    if (len > 0) release(t + len);
    else cap = setTimeout(() => release(), 20000);   // never drone forever if a release is missed
    return release;
  }
  // A ghost's laugh: five breathy, wobbling "ha"s, each a little lower, off to one side and echoing in the organ's hall.
  function ghostLaugh(t, f0, pan) {
    const out = ctx.createGain();
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p).connect(master); } else out.connect(master);
    if (organHall) out.connect(organHall);
    for (let i = 0; i < 5; i++) {
      const at = t + i * 0.13, f = f0 * (1 - i * 0.06);
      const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), vib = ctx.createOscillator(), vd = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.15, at);
      o.frequency.exponentialRampToValueAtTime(f * 0.85, at + 0.11);
      vib.frequency.value = 11;
      vd.gain.value = f * 0.04;
      vib.connect(vd).connect(o.frequency);
      bp.type = 'bandpass';
      bp.frequency.value = 900 + (i % 2) * 300;   // between an "ah" and an "eh"
      bp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.07, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
      o.connect(bp).connect(g).connect(out);
      o.start(at); o.stop(at + 0.14);
      vib.start(at); vib.stop(at + 0.14);
    }
    noise(0.7, 0.025, 'highpass', 3000, Math.max(0, t - ctx.currentTime));   // a breath of air under it
  }
  function noise(dur, vol, type, freq, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur);
  }
  return {
    ensure,
    get muted() { return muted; },
    get delayMs() { return ctx ? Math.round(((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000) : 0; },   // this device's sound delay
    toggle() {
      muted = !muted;
      store.set('bl-mute', muted);
      if (out) out.gain.value = muted || hushed ? 0 : 0.55;
      return muted;
    },
    hush(on) {   // fade everything out (the Game Lounge's game has its own sound), and back
      hushed = on;
      if (out) out.gain.setTargetAtTime(muted || on ? 0 : 0.55, ctx.currentTime, 0.12);
    },
    get volumes() { return { ...vol }; },
    setVolume(which, v) {   // which: 'music' or 'fx', v: 0..1
      vol[which] = v;
      store.set(which === 'music' ? 'bl-vol-music' : 'bl-vol-fx', v);
      const bus = which === 'music' ? musicBus : master;
      if (bus) bus.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    // A hop sounds exactly like a quick tap on that hopper's Jam Stage pad: its voice,
    // and the sustain tone at the Jam Stage's sustain setting, let go as a tap would be.
    // The notes walk a major pentatonic line in the soundtrack's key, so a run of hops
    // plays a little tune. delay: seconds from now, for sounds that must land on a beat.
    sustain: store.get('bl-sustain', 0.35),
    hop(id, delay = 0) { this.note(id, pentHz(HOP_TUNE[hopStep++ % HOP_TUNE.length]) * (music?.haunted === 'spooky' ? 0.5 : 1), delay); },   // an octave down on the spooky farm
    note(id, n, delay = 0) {
      this.voice(id, n, false, delay);
      this.hold(id, n, this.sustain, delay, TAP_LEN);
    },
    // One hopper's voice at pitch n: the same sound for a hop on the farm and a pad on
    // the Jam Stage, so each hopper sounds like itself everywhere. Every layer starts
    // right on the note (a little echo of the old hop may follow it), and only
    // octaves and fifths of n are used, so it's always in key and tight on the beat.
    // (tight is still passed by the Jam Stage; the sound is the same either way.)
    voice(id, n, _tight, delay = 0) {
      if (!ctx || muted) return;
      id = selfOf(id);
      const t = ctx.currentTime + Math.max(0, delay);
      if (id === 'organ') { pipes(n, t, 0.03, 0.45); return; }   // the Spooky Organ, tapped
      if (id === 'cane') {                                      // the Candy Cane Guitar: a bright upstroke, the note and its octave, with bells ringing off it
        guitar(n, t, 0.6, 0.085);
        guitar(n * 2, t + 0.022, 0.5, 0.07);
        chime(n * 2, t + 0.01, 0.6, 0.045);
        chime(n * 4, t + 0.05, 0.4, 0.026);
        jingle(t + 0.01, 0.055);
        return;
      }
      if (id === 'axolotl') {                                   // a watery bloop, and a little bubble after
        sweep('sine', n * 0.94, n * 1.06, t, 0.13, 0.17);
        sweep('triangle', n * 4, n * 4, t, 0.1, 0.02);
        sweep('sine', n * 2, n * 2, t + 0.05, 0.06, 0.05);
      } else if (id === 'catstar') {                            // the spring in her cap, and a star chime
        boing(n / 2 / 1.3, t, 0.3, 0.15, false);
        sweep('triangle', n * 2, n * 2, t, 0.18, 0.035);
      } else if (id === 'leafwish') {                           // a leafy rustle and a wind-chime twinkle
        rustle(t, 0.1, 0.12);
        sweep('triangle', n * 2, n * 2, t, 0.45, 0.05);
        sweep('sine', n * 3, n * 3, t + 0.02, 0.3, 0.015);
      } else if (id === 'tuko') {                               // a woodblock tok, then a quick little fox yip a fifth up
        sweep('sine', n * 2, n * 2, t, 0.06, 0.16);
        sweep('triangle', n * 4, n * 4, t, 0.03, 0.04);
        sweep('triangle', n * 3, n * 3, t + 0.05, 0.05, 0.04);
      } else if (id === 'ollie') {                              // far out: a theremin sliding up to the note, with a little echo
        sweep('sine', n * 1.5, n * 2, t, 0.2, 0.12);
        sweep('triangle', n * 1.5, n * 2, t, 0.14, 0.03);
        sweep('sine', n * 2, n * 2, t + 0.17, 0.14, 0.035);
      } else if (id === 'spider') {                             // a little creepy: a shimmering, trembling glass note, and legs skittering
        eerie(n * 2, t, 0.42, 0.11);
        sweep('sine', n * 3, n * 3, t, 0.3, 0.02);
        for (const dt of [0, 0.035, 0.07]) sweep('square', n * 4, n * 4, t + dt, 0.012, 0.008);
      } else if (id === 'lyla') {                               // a bulldog's "woof!" on the note, with a soft chest thump
        woof(n / 2, t, 0.17, 0.22);
        sweep('sine', n / 2, n / 2, t, 0.09, 0.1);
      } else if (id === 'carla') {                              // a gentle capybara whistle, "kwee-kwee"
        sweep('sine', n * 2, n * 2, t, 0.12, 0.12);
        sweep('triangle', n, n, t, 0.12, 0.05);
        sweep('sine', n * 2, n * 2, t + 0.11, 0.09, 0.06);
      } else if (id === 'siracha') {                            // a proper duck's quack, on the note
        quack(n, t, 0.17, 0.34);
        sweep('sine', n / 2, n / 2, t, 0.1, 0.05);
      } else if (id === 'ribbit') {                             // "rib-bit": a froggy croak an octave down, then a shorter one a fifth up
        croak(n / 2, t, 0.13, 0.15);
        croak(n * 0.75, t + 0.12, 0.08, 0.11);
      } else if (id === 'moonbun') {                            // a soft thump and a little moon bell
        sweep('sine', n / 2, n / 2, t, 0.07, 0.09);
        sweep('sine', n * 2, n * 2, t, 0.5, 0.1);
        sweep('sine', n * 3, n * 3, t, 0.35, 0.03);
      } else if (id === 'pumpking') {                           // the Pumpking: a pipe-organ stab, the note with its octave and twelfth
        sweep('sine', n, n, t, 0.5, 0.08);
        sweep('sine', n * 2, n * 2, t, 0.4, 0.05);
        sweep('sine', n * 3, n * 3, t, 0.3, 0.03);
        sweep('square', n / 2, n / 2, t, 0.22, 0.015);
      } else if (id === 'santa') {                              // Santa: a warm "ho!" on the note, and a handbell over it
        woof(n / 2, t, 0.24, 0.17);
        chime(n * 2, t, 0.7, 0.06);
        sweep('sine', n / 2, n / 2, t, 0.16, 0.08);
      } else if (id === 'rudolph') {                            // Comet: his sleigh bell, jingling over a soft note
        chime(n * 2, t, 0.4, 0.07);
        jingle(t, 0.09);
        sweep('sine', n, n, t, 0.1, 0.1);
      } else if (id === 'captain') {                            // Captain Awesome: two strings of his acoustic, the note and its octave
        guitar(n / 2, t, 0.55, 0.1);
        guitar(n, t + 0.012, 0.45, 0.08);
      } else {                                                  // Betty Lou: a banjo pluck
        pluck(n, t, 0.28, 0.11);
        pluck(n / 2, t, 0.2, 0.05);
      }
    },
    // A soft tone in the hopper's own colour that rings under the hop sound while a
    // Jam Stage pad is held, then fades out once it's let go. amt (0..1) is the
    // sustain slider: louder and a longer fade the higher it is. Returns release().
    // With len, it's a tap of known length (a hop): let go on the audio clock, no release().
    hold(id, n, amt, delay = 0, len = 0) {
      if (id === 'organ') return ctx && !muted ? pipes(n, ctx.currentTime + Math.max(0, delay), 0.03, len) : null;   // an organ holds for as long as the key does
      if (!ctx || muted || amt <= 0) return null;
      const t = ctx.currentTime + Math.max(0, delay), o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), g = ctx.createGain();
      const V = { cane: ['triangle', 2, 5.5], santa: ['triangle', 0.5, 4], rudolph: ['sine', 2, 5], pumpking: ['sine', 1, 4], captain: ['triangle', 1, 0], betty: ['pulse', 1, 0], axolotl: ['sine', 1, 5], catstar: ['triangle', 1, 6.5], leafwish: ['triangle', 2, 0], tuko: ['sawtooth', 2, 0], ollie: ['sine', 2, 6.5], siracha: ['sawtooth', 1, 0], ribbit: ['triangle', 0.5, 14], moonbun: ['sine', 2, 4], spider: ['sine', 2, 9], lyla: ['triangle', 0.5, 0], carla: ['sine', 2, 3] }[selfOf(id)] || ['triangle', 1, 0];
      const [wave, oct, wob] = V;
      if (wave === 'pulse') o.setPeriodicWave(pulseWave()); else o.type = wave;
      o.frequency.value = n * oct;   // octaves of the pad's note, so it stays in key
      let lfo = null;
      if (wob) {                      // a little vibrato for the bubbly and springy voices
        lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = wob;
        depth.gain.value = n * oct * 0.012;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
      }
      f1.type = 'lowpass';
      f1.frequency.value = Math.min(9000, n * oct * 3.5);
      const lvl = 0.02 + 0.06 * amt;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(lvl, t + 0.012);
      g.gain.setTargetAtTime(lvl * 0.7, t + 0.012, 0.4);   // settles a touch below the attack
      o.connect(f1).connect(g).connect(master);
      o.start(t);
      if (len > 0) {
        const r = t + len, rel = 0.08 + amt * 1.2;
        g.gain.setValueAtTime(lvl * 0.9, r);   // about where it has settled by then
        g.gain.exponentialRampToValueAtTime(0.0001, r + rel);
        o.stop(r + rel + 0.05);
        lfo?.stop(r + rel + 0.05);
        return null;
      }
      let done = false;
      const release = () => {
        if (done) return;
        done = true;
        clearTimeout(cap);
        const r = ctx.currentTime, rel = 0.08 + amt * 1.2;
        g.gain.cancelScheduledValues(r);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), r);
        g.gain.exponentialRampToValueAtTime(0.0001, r + rel);
        o.stop(r + rel + 0.05);
        lfo?.stop(r + rel + 0.05);
      };
      const cap = setTimeout(release, 12000);   // never ring forever if a release is missed
      return release;
    },
    // The Jam Stage drum kit, all synthesised: 0 kick, 1 snare, 2 closed hi-hat,
    // 3 open hi-hat, 4 clap, 5 low tom, 6 high tom, 7 cowbell.
    drum(i) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const hit = (type, f0, f1, drop, dur, vol) => {   // a pitched thump that drops
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + drop);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(master);
        o.start(t); o.stop(t + dur + 0.02);
      };
      const hiss = (type, freq, q, dur, vol, at = 0) => {   // filtered noise: hats, snare wires, claps
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf;
        f.type = type; f.frequency.value = freq; f.Q.value = q;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.setValueAtTime(vol, t + at);
        g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
        s.connect(f).connect(g).connect(master);
        s.start(t, Math.random() * 0.5); s.stop(t + at + dur + 0.02);
      };
      if (i === 0) { hit('sine', 165, 42, 0.11, 0.4, 0.95); hiss('lowpass', 3000, 0.7, 0.012, 0.3); }
      else if (i === 1) { hit('triangle', 210, 165, 0.05, 0.13, 0.35); hiss('bandpass', 2300, 0.8, 0.19, 0.5); }
      else if (i === 2) hiss('highpass', 7500, 0.7, 0.05, 0.32);
      else if (i === 3) hiss('highpass', 7000, 0.7, 0.4, 0.26);
      else if (i === 4) { for (const at of [0, 0.011, 0.022]) hiss('bandpass', 1300, 1.2, 0.03, 0.45, at); hiss('bandpass', 1200, 1, 0.16, 0.32, 0.033); }
      else if (i === 5) hit('sine', 150, 92, 0.22, 0.36, 0.65);
      else if (i === 6) hit('sine', 245, 160, 0.17, 0.28, 0.6);
      else {
        const f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'bandpass'; f.frequency.value = 820; f.Q.value = 1.2;
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        f.connect(g).connect(master);
        for (const fr of [545, 815]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + 0.34); }
      }
    },
    bump() { tone(220, 150, 0.07, 'square', 0.07); },
    // The spooky farm wakes: an organ blast in the song's key (a flourish up top, then a big
    // minor chord over the 16' pipe), a rush of wind with the mist, and ghosts laughing as it rolls on.
    spookyWave() {
      if (WINTER) { this.winterWave(); return; }
      if (!ctx || muted) return;
      // It leads the song into its spooky key (your key, harmonic minor): your key's own chord,
      // then the spooky key's dominant seventh, landing on its minor chord.
      const t = ctx.currentTime + 0.02, st = n => 293.66 * 2 ** (n / 12), k = songKey(), third = SCALES[songScale()].deg[2] < 0 ? 3 : 4;
      const chord = (notes, at, len) => notes.forEach((n, i) => pipes(st(n), t + at, i === 0 ? 0.03 : 0.022, len));
      let d = k + 7; if (d > 4) d -= 12;                                                                                      // the dominant, kept near the key note
      chord([k - 12, k, k + third, k + 7, k + 12], 0, 0.32);                                                                   // from here...
      chord([d - 12, d, d + 4, d + 7, d + 10], 0.32, 0.32);                                                                    // ...through its dominant seventh...
      chord([k - 12, k, k + 3, k + 7, k + 12], 0.64, 2.4);                                                                     // ...to the spooky minor
      noise(1.5, 0.1, 'lowpass', 520, 0.5);                                                                            // the mist's rush
      ghostLaugh(t + 0.85, 640, -0.6);
      ghostLaugh(t + 1.25, 780, 0.6);
      ghostLaugh(t + 1.7, 560, 0.1);
    },
    // Winter sweeps in: bells running up your key's chord, sleigh bells shaking over them, and a gust of snow.
    winterWave() {
      if (!ctx || muted) return;
      const t = ctx.currentTime + 0.02, k = songKey(), st = n => 293.66 * 2 ** ((n + k) / 12);
      [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => chime(st(n) * 2, t + i * 0.075, 1.3, 0.05));
      for (const n of [-12, 0, 7, 16]) chime(st(n), t + 0.6, 2.4, 0.07);
      for (let i = 0; i < 9; i++) jingle(t + i * 0.13, 0.05 + 0.01 * i);
      noise(1.5, 0.12, 'bandpass', 1500, 0.2);
    },
    cane() {   // a Candy Cane: two little bells, the key note and its fifth, with a shake
      if (!ctx || muted) return;
      const t = ctx.currentTime, r = 293.66 * 2 ** (keyNow()[0] / 12);
      chime(r * 4, t, 0.3, 0.075);
      chime(r * 6, t + 0.07, 0.5, 0.07);
      jingle(t, 0.05);
    },
    sleigh() { if (ctx && !muted) for (let i = 0; i < 6; i++) jingle(ctx.currentTime + i * 0.15, 0.1); },
    glide() { noise(0.35, 0.07, 'highpass', 4200); },
    // these little tunes are in D too, so they move with the song's key
    pick() { tone(inKey(587), inKey(880), 0.08, 'triangle', 0.07); },
    place() { tone(inKey(880), null, 0.05, 'triangle', 0.07); tone(inKey(1175), null, 0.12, 'triangle', 0.06, 0.05); },
    // Pickups ring on the song's own key note, so they always fit: a sunflower's a bright chime
    // up the octave; a pumpkin's a hollow plop on the key note, falling to the fifth below.
    coin() { const r = 293.66 * 2 ** (keyNow()[0] / 12); tone(r * 2, null, 0.08, 'square', 0.07); tone(r * 4, null, 0.2, 'square', 0.07, 0.08); },
    pumpkin() {   // (or whatever the season's picking up)
      if (WINTER) { this.cane(); return; }
      const r = 293.66 * 2 ** (keyNow()[0] / 12);
      tone(r * 2.5, r * 2, 0.07, 'triangle', 0.12);
      tone(r * 1.5, null, 0.26, 'sine', 0.1, 0.07);
      tone(r * 3, null, 0.12, 'triangle', 0.025, 0.07);
    },
    squash() { noise(0.3, 0.5, 'lowpass', 700); tone(180, 60, 0.3, 'sawtooth', 0.12); },
    splash() { noise(0.55, 0.45, 'bandpass', 1400); tone(600, 180, 0.25, 'sine', 0.1); },
    moo() { tone(150, 105, 0.7, 'sawtooth', 0.07); tone(152, 108, 0.7, 'triangle', 0.12); },
    rumble(k = 1) { noise(0.55, 0.55 * k, 'lowpass', 140); tone(58, 44, 0.5, 'sine', 0.18 * k); },
    creak() { tone(320, 170, 0.45, 'sawtooth', 0.035); tone(260, 210, 0.3, 'square', 0.02, 0.15); },
    snort() { noise(0.35, 0.35, 'bandpass', 500); tone(90, 60, 0.3, 'sawtooth', 0.1); },
    dayDing(n) {   // a little bell, a step higher for each number
      const f = [1319, 1319, 1047, 880][n] || 880;
      tone(f, f, 0.32, 'sine', 0.1);
      tone(f * 2, f * 2, 0.2, 'sine', 0.035);
      tone(f * 3, f * 3, 0.1, 'triangle', 0.018);
    },
    timeStop(on) {   // time winding down, or back up
      tone(on ? 900 : 200, on ? 200 : 900, 0.5, 'triangle', 0.08);
      tone(on ? 1350 : 300, on ? 300 : 1350, 0.5, 'sine', 0.04);
    },
    dash() { tone(300, 1400, 0.28, 'sawtooth', 0.04); tone(600, 2000, 0.22, 'sine', 0.06, 0.04); },
    rooster() { tone(700, 900, 0.12, 'sawtooth', 0.045); tone(900, 760, 0.12, 'sawtooth', 0.045, 0.13); tone(760, 1020, 0.14, 'sawtooth', 0.045, 0.27); tone(1020, 640, 0.55, 'sawtooth', 0.045, 0.43); },
    upgrade() { tone(inKey(784), null, 0.1, 'square', 0.06); tone(inKey(988), null, 0.1, 'square', 0.06, 0.1); tone(inKey(1319), null, 0.32, 'square', 0.06, 0.2); noise(0.4, 0.25, 'bandpass', 1400, 0.05); },
    lullaby() { tone(784, null, 0.4, 'triangle', 0.08); tone(659, null, 0.4, 'triangle', 0.08, 0.35); tone(523, null, 0.9, 'triangle', 0.08, 0.7); },
    launch() { tone(300, 1200, 0.4, 'square', 0.07); },
    cast() { tone(900, 380, 0.2, 'sine', 0.06); noise(0.18, 0.12, 'highpass', 2500); },
    plop() { noise(0.12, 0.25, 'bandpass', 900); tone(520, 260, 0.12, 'sine', 0.08); },
    bite() { tone(1046, null, 0.06, 'square', 0.06); tone(1319, null, 0.08, 'square', 0.06, 0.09); noise(0.2, 0.3, 'bandpass', 1500); },
    lost() { tone(440, 220, 0.35, 'triangle', 0.07); },
    honk() { tone(420, 330, 0.18, 'sawtooth', 0.09); tone(430, 340, 0.2, 'sawtooth', 0.09, 0.2); },
    buzz() { tone(110, 120, 0.45, 'sawtooth', 0.025); },
    cackle() { if (ctx && !muted) ghostLaugh(ctx.currentTime, 1050, 0); },
    chomp() { noise(0.4, 0.4, 'bandpass', 900); tone(140, 70, 0.35, 'square', 0.08); },
  };
})();

// ---------- particles ----------
const PGEO = new THREE.SphereGeometry(0.6, 8, 6);   // round puffs for dust, splashes and petals
const pmats = {};
const pmat = c => (pmats[c] ||= toon({ color: c }));
const parts = [];
// soft = see-through puffs with no ink outline (dust, spray), so they read as clouds, not pebbles
const softMats = {};
const softMat = c => (softMats[c] ||= new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false }));
function burst(x, y, z, colors, n, spd = 3, up = 4, size = 0.12, life = 0.7, soft = false) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(PGEO, soft ? softMat(pick(colors)) : pmat(pick(colors)));
    if (soft) m.layers.set(GLOW_LAYER);
    const s = size * rand(0.7, 1.3);
    m.scale.setScalar(s);
    m.position.set(x, y, z);
    scene.add(m);
    parts.push({ m, s, vx: rand(-1, 1) * spd, vy: rand(0.4, 1) * up, vz: rand(-1, 1) * spd, life, max: life });
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.vy -= 14 * dt;
    p.m.position.x += p.vx * dt;
    p.m.position.y += p.vy * dt;
    p.m.position.z += p.vz * dt;
    p.life -= dt;
    p.m.scale.setScalar(p.s * Math.max(0, p.life / p.max));
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
}

// ---------- lanes ----------
const lanes = new Map();
let genRow = 0, queue = [];

function strip(vb, top, color, dark) {
  const inner = 2 * COLS + 1, outer = VIS - COLS;
  vb.box(inner, 1, 1, 0, top - 0.5, 0, color);
  for (const s of [-1, 1]) vb.box(outer, 1, 1, s * (COLS + 0.5 + outer / 2), top - 0.5, 0, dark);
}
const LANE_Y = { grass: 0, forest: 0, road: -0.02, pasture: 0, bull: 0, wheat: 0, crops: 0, water: 0.05, pads: -0.15 };

// ---------- trees: a mix of species, each nudged and turned a little ----------
const BARK = 0x7a4f2c;
// Tiered conifer: overlapping cones that shrink upward.
function conifer(vb, x, z, tiers, base, top, h, green, trunkH = 0.22) {
  vb.cyl(0.06, 0.08, trunkH, x, trunkH / 2, z, BARK);
  const step = h / tiers;
  for (let i = 0; i < tiers; i++) {
    const w = lerp(base, top, i / (tiers - 1));
    vb.cone(w / 2, step * 1.7, x, trunkH + step * (i + 0.75), z, i % 2 ? shade(green, 1.1) : green, 0, i * 0.7, 0);
  }
}
const pine = (vb, x, z) => conifer(vb, x, z, 4, 0.85, 0.35, rand(1.3, 1.7), 0x2f7a3a);
const fir = (vb, x, z) => conifer(vb, x, z, 6, 0.6, 0.2, rand(1.7, 2.2), 0x2f7f66, 0.16);
function poplar(vb, x, z) {          // tall, skinny column (Italian cypress / Lombardy poplar)
  vb.cyl(0.05, 0.06, 0.2, x, 0.1, z, BARK);
  const g = pick([0x3c8f3a, 0x4a9a3c]), h = rand(1.6, 2.1);
  vb.ball(0.2, h / 2, 0.2, x, 0.16 + h / 2, z, g);
  vb.ball(0.15, h * 0.3, 0.15, x + 0.05, 0.16 + h * 0.62, z - 0.04, shade(g, 1.12));
}
function dogwood(vb, x, z) {         // low spreading tiers dotted with white blossoms
  vb.cyl(0.05, 0.06, 0.42, x, 0.21, z, BARK);
  vb.cap(0.03, 0.2, x + 0.1, 0.4, z, BARK, 0, 0, -0.6);
  for (const [dx, y, dz, w] of [[0, 0.5, 0, 0.8], [0.12, 0.72, -0.05, 0.62], [-0.1, 0.9, 0.06, 0.44]]) {
    vb.ball(w / 2, 0.11, w * 0.45, x + dx, y, z + dz, 0x5fb84a);
    for (let i = 0; i < 5; i++) {
      const a = rand(0, Math.PI * 2), rr = rand(0.2, 0.85);
      vb.ball(0.05, 0.03, 0.05, x + dx + Math.cos(a) * w * 0.4 * rr, y + 0.09, z + dz + Math.sin(a) * w * 0.36 * rr, pick([0xffffff, 0xfff0f5]));
    }
  }
}
function crepeMyrtle(vb, x, z) {     // several smooth pale trunks, puffs of pink bloom
  for (const a of [-0.35, 0, 0.35]) vb.cap(0.03, 0.55, x + a * 0.25, 0.3, z + a * 0.1, 0xc9a98a, 0, 0, a);
  const pinks = pick([[0xff6fb5, 0xe64a9a], [0xd77bff, 0xb35ae0], [0xff8fa3, 0xf2607e]]);
  vb.ball(0.26, 0.08, 0.2, x, 0.6, z, 0x5fa83a);
  for (const [dx, y, dz, s] of [[-0.18, 0.72, 0, 0.19], [0.18, 0.76, 0.04, 0.18], [0, 0.95, -0.04, 0.2], [0.02, 0.68, 0.18, 0.15]]) {
    vb.ball(s, s * 0.85, s, x + dx, y, z + dz, pinks[0]);
    vb.ball(s * 0.6, s * 0.5, s * 0.6, x + dx + 0.05, y + s * 0.5, z + dz, pinks[1]);
  }
}
function birch(vb, x, z) {           // white bark with dark marks, small airy crown
  vb.cyl(0.055, 0.065, 0.85, x, 0.425, z, 0xf2efe6);
  for (const y of [0.2, 0.45, 0.7]) vb.cyl(0.068, 0.068, 0.03, x, y, z, 0x333333);
  const g = 0x8fd15a;
  vb.ball(0.24, 0.19, 0.24, x, 0.95, z, g);
  vb.ball(0.16, 0.14, 0.16, x + 0.12, 1.16, z, shade(g, 1.08));
  vb.ball(0.14, 0.12, 0.14, x - 0.14, 0.82, z + 0.08, shade(g, 0.92));
}
function appleTree(vb, x, z) {       // big round crown, red apples
  vb.cyl(0.08, 0.1, 0.38, x, 0.19, z, BARK);
  const g = pick(GREENS);
  vb.ball(0.4, 0.3, 0.37, x, 0.66, z, g);
  vb.ball(0.24, 0.17, 0.22, x - 0.05, 0.93, z - 0.02, shade(g, 1.1));
  for (let i = 0; i < 6; i++) {
    const a = rand(-0.3, Math.PI * 0.8), yy = rand(0.5, 0.8);
    vb.ball(0.045, 0.045, 0.045, x + Math.cos(a) * 0.38, yy, z + Math.sin(a) * 0.35, 0xff3b3b);
  }
}
// Playable lanes get the shorter species so they don't hide oncoming traffic
// at the low camera angle; the tall, skinny ones stand along the edges.
const SHORT_TREES = [dogwood, crepeMyrtle, appleTree, birch];
const ALL_TREES = [pine, pine, fir, fir, poplar, poplar, dogwood, crepeMyrtle, appleTree, birch];
function tree(vb, x, tall) {
  pick(tall ? ALL_TREES : SHORT_TREES)(vb, x + rand(-0.08, 0.08), rand(-0.08, 0.08));
}
function bush(vb, x) {
  vb.ball(0.3, 0.22, 0.26, x - 0.1, 0.2, 0, 0x4fae3f);
  vb.ball(0.24, 0.2, 0.22, x + 0.14, 0.18, 0.04, 0x58b844);
  vb.ball(0.2, 0.17, 0.18, x, 0.38, -0.02, 0x5cbf48);
}
function hay(vb, x) {                // a round bale lying on its side
  vb.cyl(0.28, 0.28, 0.56, x, 0.28, 0, 0xe8c45c, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) for (const r of [0.08, 0.17]) vb.torus(r, 0.016, Math.PI * 2, x, 0.28, s * 0.28, 0xc9a23e);
}
function rock(vb, x) {
  vb.ball(0.3, 0.17, 0.26, x, 0.12, 0, 0x9aa0a6);
  vb.ball(0.17, 0.11, 0.15, x - 0.08, 0.27, 0.02, 0xb4babf);
}
function pumpkin(vb, x) {            // ribbed: a ring of overlapping lobes
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    vb.ball(0.15, 0.19, 0.15, x + Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12, i % 2 ? 0xf08a24 : 0xe07a1a);
  }
  vb.cyl(0.03, 0.04, 0.14, x, 0.43, 0, 0x4c7a2a, 0, 0, 0.2);
  vb.ball(0.08, 0.015, 0.05, x + 0.08, 0.4, 0, 0x5fa83a);
}
function flowers(vb, x) {
  for (let i = 0; i < ri(1, 3); i++) {
    const fx = x + rand(-0.35, 0.35), fz = rand(-0.35, 0.35);
    vb.cyl(0.015, 0.015, 0.12, fx, 0.06, fz, 0x3f8f2f);
    vb.ball(0.07, 0.04, 0.07, fx, 0.14, fz, pick([0xff6fae, 0xffd93b, 0xffffff, 0xb48cff]));
  }
}
function blocker(vb, x, outer) {
  const k = rnd();
  if (outer) return k < 0.85 ? tree(vb, x, true) : bush(vb, x);
  if (k < 0.5) tree(vb, x, false);
  else if (k < 0.65) hay(vb, x);
  else if (k < 0.77) rock(vb, x);
  else if (k < 0.89) pumpkin(vb, x);
  else bush(vb, x);
}

// Which playable columns of this grass lane can Betty Lou actually stand in
// and get onward from, given how she could have arrived from the lane before?
function reachOf(blocked, prev) {
  const free = c => Math.abs(c) <= COLS && !blocked.has(c);
  const stack = [];
  for (let c = -COLS; c <= COLS; c++) {
    if (!free(c)) continue;
    if (prev && prev.type === 'grass' && !prev.reach.has(c)) continue;
    if (prev && prev.type === 'pads' && !prev.padCols.has(c)) continue;
    stack.push(c);
  }
  const reach = new Set();
  while (stack.length) {
    const c = stack.pop();
    if (reach.has(c)) continue;
    reach.add(c);
    for (const n of [c - 1, c + 1]) if (free(n) && !reach.has(n)) stack.push(n);
  }
  return reach;
}

// The spooky sunflower: the sunflower in negative. Picking it turns the road into a
// ghostly farm for two minutes (the stand-ins above, a purple night, an eerie tune);
// when that ends, another one turns up a few rows on.
// In Winter Wonderland it's a glittering snowflake.
const SPOOKY_FLOWER_GEO = WINTER ? winter.snowflakeGeo() : (() => {
  const g = FLOWER_GEO.clone(), c = g.attributes.color;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, 1 - c.getX(i), 1 - c.getY(i), 1 - c.getZ(i));
  return g;
})();
const SPOOKY_FLOWER_MAT = toon({ vertexColors: true, emissive: WINTER ? 0x5aa8e8 : 0x24104a });
const SPOOKY_SECS = 120;
// Its aura follows its own outline: copies of the flower puffed out along its surface, drawn
// from behind only, so they show as a purple rim round the stem, leaves and petals.
function puffed(geo, d) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  return g;
}
const SPOOKY_AURA = (WINTER ? [[0.03, 0.95], [0.085, 0.5]] : [[0.035, 0.75], [0.08, 0.35]]).map(([d, o]) => ({ geo: puffed(SPOOKY_FLOWER_GEO, d), mat: new THREE.MeshBasicMaterial({ color: WINTER ? 0x2f9cff : 0x9b2dff, side: THREE.BackSide, transparent: true, opacity: o, depthWrite: false }), o }));
const spooky = { on: false, t: 0, k: 0, next: Infinity, flower: null };
// The colours the season's change comes in: the mist's front as it arrives and as it lifts, the
// wisps at its foot, the sparks along each row, what comes off the water, and a pickup's burst.
const TINT = WINTER ? {
  start: [0xffffff, 0xbfeaff, 0x7fd0ff, 0xffd9f0], mist: [0xeaf6ff, 0xfff3c4], wisps: [0xffffff, 0xd6eeff, 0xaadcff, 0xf4faff],
  sparks: [0xffffff, 0xbfeaff, 0x8fd6ff], wet: [0xffffff, 0xd6f3ff, 0xaee6fb], coin: [0xe0323f, 0xffffff, 0xff9aa4], spray: [0xffffff, 0xffe066, 0xbfeaff],
} : {
  start: [0x9b6bff, 0x6bff9b, 0xff8a1a, 0xffffff], mist: [0x9b5cff, 0xfff3c4], wisps: [0x6a2a9a, 0x3a1a5a, 0xb070ff, 0x1a0d26],
  sparks: [0x9b6bff, 0x6bff9b, 0xc8f6ff], wet: [0x9dff9a, 0x6bff7a, 0xe0ffd8], coin: [0xff8a1a, 0xffb02a, 0x4f8a2f], spray: [0xb070ff, 0x9dff6a, 0xffd25a],
};
function plantSpooky(lane, at = null) {   // on a free spot of a grass lane that can be reached (at: the host says where)
  if (!eventOn()) return false;   // only while the season's event is on
  const free = [...lane.reach].filter(c => !lane.coins.some(o => o.c === c));
  if (!free.length && at === null) return false;
  const c = at ?? free[Math.abs(lane.r * 7) % free.length];
  const m = new THREE.Mesh(SPOOKY_FLOWER_GEO, SPOOKY_FLOWER_MAT);
  m.position.set(c, LANE_Y[lane.type], 0);
  m.castShadow = true;
  for (const a of SPOOKY_AURA) {   // a pulsing purple rim, so it's hard to miss
    const aura = new THREE.Mesh(a.geo, a.mat);
    aura.layers.set(GLOW_LAYER);
    m.add(aura);
  }
  if (WINTER) {   // bigger, with a soft glow behind it: nobody should miss it
    m.scale.setScalar(1.25);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0x8fd8ff, transparent: true, depthWrite: false, opacity: 0.9 }));
    halo.position.y = 0.62;
    halo.scale.setScalar(1.7);
    halo.layers.set(GLOW_LAYER);
    m.add(halo);
  }
  lane.group.add(m);
  lane.coins.push({ c, m, spooky: true });
  spooky.flower = m;
  spooky.at = [lane.r, c];
  spooky.next = Infinity;
  return true;
}
function dropFlower() {   // gone from this screen: a friend got to it first
  for (const lane of lanes.values()) {
    const coin = lane.coins.find(o => o.spooky);
    if (coin) { lane.group.remove(coin.m); lane.coins.splice(lane.coins.indexOf(coin), 1); }
  }
  spooky.flower = spooky.at = null;
}
// The sunflowers already out on the road turn into pumpkins as the farm goes spooky (during the
// harvest), and the pumpkins back into sunflowers when it's over.
function swapCoins(lane, toPumpkins) {
  for (const coin of [...lane.coins]) {
    if (coin.spooky || !!coin.pumpkin === toPumpkins) continue;
    lane.group.remove(coin.m);
    lane.coins.splice(lane.coins.indexOf(coin), 1);
    if (toPumpkins && coin.extra) continue;   // only a row's own sunflowers become pumpkins
    if (toPumpkins) addPumpkin(lane, coin.c); else addSunflower(lane, coin.c);
  }
}
// The spooky farm doesn't arrive (or leave) all at once: it spreads out row by row from
// where the spooky sunflower was picked, a shimmer of sparks running along each row as
// it turns.
const WAVE_SPEED = 42;   // rows a second
// The wave's front is a wall of mist rolling out across the land: purple as the farm turns
// spooky, pale gold as it lifts. Two tall soft curtains, drifting, gone once they're past.
let mistTex = null;
const MIST_MAT = new THREE.MeshBasicMaterial({ color: 0x9b5cff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
const mistWalls = [];
function mistWall() {
  if (!mistTex) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 256; c.height = 128;
    for (let i = 0; i < 110; i++) {   // soft puffs, thickest low down
      const x = Math.random() * 256, y = 30 + Math.random() * 98, r = 12 + Math.random() * 28, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255, 255, 255, .4)'); gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.globalCompositeOperation = 'destination-in';   // and thinning out to nothing at the top
    const f = g.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, 'rgba(0, 0, 0, 0)'); f.addColorStop(0.5, 'rgba(0, 0, 0, .75)'); f.addColorStop(1, 'rgba(0, 0, 0, 1)');
    g.fillStyle = f; g.fillRect(0, 0, 256, 128);
    mistTex = new THREE.CanvasTexture(c);
    mistTex.wrapS = THREE.RepeatWrapping;
    mistTex.repeat.x = 4;
    MIST_MAT.map = mistTex;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * VIS + 2, 2.8), MIST_MAT);
  m.layers.set(GLOW_LAYER);
  scene.add(m);
  return m;
}
function flipLane(lane, on, near) {
  lane.spooked = on;
  spookGround(lane, on);
  for (const m of lane.movers) dress(m, on);
  if (!on || eventOn()) swapCoins(lane, on);
  if (!on && sushi.sunny && eventOn()) { lane.sunny = false; sunnyLane(lane); }   // back from the spooky farm: the Sunny Roll's extras again
  if (near) for (let k = 0; k < 1; k++) burst(Math.random() * 2 * COLS - COLS, 0.25, -lane.r + Math.random() * 0.6 - 0.3, on ? TINT.sparks : [0xffffff, 0xfff3a0, 0x9fe86b], 3, 1.2, 2.5, 0.07, 0.6, true);
}
function updateWave(dt) {
  const w = spooky.wave;
  for (const m of mistWalls) m.visible = !!w;
  if (!w) return;
  w.t += dt;
  const reach = 0.5 + w.t * WAVE_SPEED;
  if (!mistWalls.length) mistWalls.push(mistWall(), mistWall());
  MIST_MAT.color.setHex(TINT.mist[spooky.on ? 0 : 1]);
  MIST_MAT.opacity = clamp((26 - reach) / 10, 0, 1) * 0.9;   // fades as it rolls on out of sight
  mistTex.offset.x += dt * 0.12;
  mistWalls.forEach((m, i) => m.position.set(0, 1.25, -(w.row + (i ? -1 : 1) * reach)));
  if (reach < 14) {   // nightmare wisps boil up at the foot of the mist (only near the player, where it's seen)
    const cols = spooky.on ? TINT.wisps : [0xfff3a0, 0xffffff, 0xbfe9ff];
    for (const side of [1, -1]) burst(Math.random() * (2 * COLS + 6) - COLS - 3, 0.12, -(w.row + side * reach) + Math.random() * 0.8 - 0.4, cols, 1, 0.5, 3.4, 0.14, 0.9, true);
  }
  let left = false;
  for (const lane of lanes.values()) {
    if (lane.spooked === spooky.on) continue;
    const d = Math.abs(lane.r - w.row);
    if (d <= reach) flipLane(lane, spooky.on, d < 9); else left = true;
  }
  if (!left) spooky.wave = null;
}
function startSpooky(h, told = false) {   // told: the host said so, it wasn't our hop
  spooky.on = true;
  spooky.t = SPOOKY_SECS;
  spooky.flower = spooky.at = null;
  spooky.row = h.r;
  spooky.wave = { row: h.r, t: 0 };   // out from here
  if (GUEST && !told) { spooky.sure = game.time + 1.5; guestNet.send({ t: 'rf', r: h.r }); }   // the host turns the rest of the team's farm
  sfx.spookyWave();
  burst(h.x, 0.6, h.z, TINT.start, 18, 2, 4, 0.1, 0.8);
}
function endSpooky() {
  spooky.on = false;
  const lead = game.crew.filter(c => c.alive && !c.parked).sort((a, b) => b.r - a.r)[0] || P;
  spooky.wave = { row: lead.r, t: 0 };   // back to normal, out from the leading hopper
  if (GUEST) return;   // the host plants the next one
  planSpooky(4, 8);   // another one soon
}
function planSpooky(min, max) {   // min to max rows on (in the next grass lane built, if those are built already)
  spooky.next = game.score + min + Math.floor(Math.random() * (max - min + 1));
  for (let r = spooky.next; r < genRow; r++) { const lane = lanes.get(r); if (lane?.type === 'grass' && plantSpooky(lane)) break; }
}
// Everyone's gone on past it, a few rows clear: it's gone, and another grows further up the road.
function missedSpooky() {
  const team = game.crew.filter(c => c.alive && !c.parked);
  if (!team.length || Math.min(...team.map(c => c.r)) < spooky.at[0] + 3) return;
  dropFlower();
  planSpooky(8, 16);
}
function updateSpooky(dt) {
  keepTempo();
  updateWave(dt);
  const road = game.where === 'road';
  if (spooky.on && road && (game.state === 'play' || game.state === 'title')) { spooky.t -= dt; if (spooky.t <= 0 && !GUEST) endSpooky(); }
  spooky.k = clamp(spooky.k + (spooky.on && road ? dt : -dt) / 1.5, 0, 1);
  if (!GUEST && road && game.state === 'play' && spooky.at) missedSpooky();
  if (spooky.flower?.parent) {   // the spooky sunflower turns and bobs, so you notice it
    spooky.flower.rotation.y += dt * 2.2;
    spooky.flower.position.y = Math.abs(Math.sin(game.time * 3)) * 0.12;
    const p = 0.5 + 0.5 * Math.sin(game.time * 4);   // the aura breathes
    for (const a of SPOOKY_AURA) a.mat.opacity = a.o * (0.55 + 0.45 * p);
    if (WINTER && Math.random() < dt * 14) {   // glitter
      spooky.flower.getWorldPosition(_t);
      burst(_t.x + rand(-0.45, 0.45), _t.y + rand(0.3, 1.2), _t.z + rand(-0.2, 0.3), [0xffffff, 0x8fe0ff, 0xffe9a8], 1, 0.3, 0.9, 0.07, 0.6, true);
    }
  }
  updateSnow();
  const haunt = spooky.on && road ? SEASON.id : jam.open && jamTrack() !== 'farm' && jamTrack();   // the spooky farm (or winter), or its song on the Jam Stage
  if (music && music.haunted !== haunt) {   // the tune (and with it every hop and pad) goes to the spooky scale on the organ, and back
    music.setHaunted(haunt);
    music.setKey(songKey(), tuneScale());   // your own key, in the season's scale
  }
  ECTO_MAT.visible = spooky.k > 0;
  BONE_PAD_MAT.visible = spooky.k > 0.5;
  BLADE_MAT.visible = !WINTER && spooky.k > 0.5;
  if (spooky.k > 0 && WINTER) {   // the water goes glassy and pale, with frost sparkling off it
    ECTO_MAT.opacity = (0.36 + 0.06 * Math.sin(game.time * 1.7)) * spooky.k;
    ECTO_MAT.color.setHex(0xeaf9ff);
  } else if (spooky.k > 0) {   // the ectoplasm glows and shimmers, and bubbles now and then
    ECTO_MAT.opacity = 0.96 * spooky.k;
    ECTO_MAT.color.setHSL(0.3 + 0.02 * Math.sin(game.time * 1.3), 1, 0.42 + 0.06 * Math.sin(game.time * 2.1)).multiplyScalar(1.5);   // yellow-green, and brighter than bright: it glows through the purple night
    if (spooky.k > 0.5 && Math.random() < dt * 8) {
      const wets = [...lanes.values()].filter(l => l.type === 'water' || l.type === 'pads');
      if (wets.length) { const l = pick(wets); burst(rand(-COLS, COLS), -0.15, -l.r + rand(-0.3, 0.3), TINT.wet, 3, 0.6, 2, 0.05, 0.7); }
    }
  }
  const pill = $('spookyPill'), show = spooky.on && road;
  pill.hidden = !show;
  if (show) {
    const s = Math.max(0, Math.ceil(spooky.t)), say = t(WINTER ? 'winterTime' : 'spookyTime', { t: Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }) + '|' + (eventOn() ? pumpkins : '');
    if (say !== pillSaid) {
      pillSaid = say;
      const [text, n] = say.split('|');
      pill.textContent = text;
      if (n) pill.insertAdjacentHTML('beforeend', ' ' + PUMPKIN_TAG_SVG + n);
    }
  }
}
let pillSaid = '';
// Falling snow: thick and slow on the winter road, and on the farm while the event's on, a
// light fall with a heavier flurry now and then. Made to cost next to nothing: it's one draw of
// little round flakes that the graphics chip moves by itself (each falls through a box of air
// that follows the view and wraps round), with fewer of them at lower Graphics settings.
const SNOW_N = { high: 420, medium: 300, low: 190 };
let snow = null;
function updateSnow() {
  if (!WINTER) return;
  const road = game.where === 'road', k = road ? spooky.k : eventOn() && !lounge.on ? flurry(game.time) : 0;
  if (!snow) {
    if (!k) return;
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(SNOW_N.high * 4).map(() => Math.random());
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    snow = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, mid: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3() }, size: { value: 0.1 } },
      vertexShader: `
        attribute vec4 seed;
        uniform float time, size;
        uniform vec3 mid, box;
        varying vec2 q;
        void main() {
          q = position.xy * 2.0;
          vec3 p = seed.xyz * box;
          p.y = mod(p.y - time * mix(0.7, 1.5, seed.w), box.y);
          p.x += sin(time * 0.7 + seed.w * 40.0) * 0.5 + time * 0.35;
          p.z += cos(time * 0.5 + seed.w * 60.0) * 0.35;
          vec2 from = mid.xz - box.xz * 0.5;
          p.xz = from + mod(p.xz - from, box.xz);
          vec4 v = viewMatrix * vec4(p, 1.0);
          v.xy += position.xy * size * (0.55 + seed.w);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        varying vec2 q;
        void main() {
          float d = dot(q, q);
          if (d > 1.0) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - d * d) * 0.95);
        }`,
    }));
    snow.frustumCulled = false;
    snow.layers.set(GLOW_LAYER);
    scene.add(snow);
  }
  snow.visible = k > 0.02;
  if (!snow.visible) return;
  const U = snow.material.uniforms;
  snow.geometry.instanceCount = Math.round(SNOW_N[qualityLevel()] * Math.min(1, k));
  U.time.value = game.time % 3600;
  if (road) { const f = roadFocus(); U.mid.value.set(f.x, 0, f.z - 7); U.box.value.set(24, 9, 30); U.size.value = 0.1; }
  else { U.mid.value.set(farm.group.position.x + farmCam.x, 0, farm.group.position.z + farmCam.z - 2); U.box.value.set(34, 9, 34); U.size.value = 0.13; }
}
function flurry(t) {   // how hard it's snowing on the farm: mostly lightly, then about once a minute it picks up for a while
  const u = (t % 70) / 70, ease = (a, b) => { const x = clamp((u - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  return 0.3 + 0.7 * (ease(0.42, 0.55) - ease(0.74, 0.92));
}
// Snow lying on the farm. Painted into the models' own colours, once, as each is built, so it
// costs nothing after that: white wherever something faces the sky, ice on the river and lakes.
const FARM_ICE = (() => {
  const m = new Map();
  for (const [a, b] of [[0x5ccaf0, 0xa5dcf6], [0x4ab4e4, 0x8fcdf0], [0x8edcf6, 0xd9f3ff]]) { const c = new THREE.Color(a); m.set(colKey(c.r, c.g, c.b), new THREE.Color(b)); }
  return m;
})();
// Which pieces, and how high up it starts to lie on them: nothing on the floors people use, or on what's already wintry.
const SNOW_FROM = { pond: Infinity, rink: Infinity, xmastree: Infinity, cabin: Infinity, dancesquare: Infinity, swing: 1.4, stage: 1.7, sushi: 1.5, noticeboard: 2.1, campfire: Infinity, cauldron: Infinity };
const _sn = new THREE.Matrix3(), _sc0 = new THREE.Color();
function snowOver(root, from, ground = false) {
  root.updateWorldMatrix(true, true);
  root.traverse(o => {
    if (!o.isMesh || o.material !== VMAT || o.geometry.userData.snowy) return;
    o.geometry.userData.snowy = true;
    const G = o.geometry.attributes, a = G.color.array, e = o.matrixWorld.elements, n = _sn.getNormalMatrix(o.matrixWorld).elements, base = farm.group.position.y;
    for (let i = 0; i < G.position.count; i++) {
      const j = i * 3, up = (n[1] * G.normal.getX(i) + n[4] * G.normal.getY(i) + n[7] * G.normal.getZ(i)) / Math.hypot(n[1], n[4], n[7]);
      if (up < 0.24) continue;
      const y = e[1] * G.position.getX(i) + e[5] * G.position.getY(i) + e[9] * G.position.getZ(i) + e[13] - base;
      if (y < from) continue;
      const ice = ground && FARM_ICE.get(colKey(a[j], a[j + 1], a[j + 2]));
      if (ice) { a[j] = ice.r; a[j + 1] = ice.g; a[j + 2] = ice.b; continue; }
      const flat = ground && y < 0.2, k = clamp((up - 0.24) / 0.56, 0, 1) * (flat ? a[j] > a[j + 1] * 1.15 ? 0.78 : 0.9 : 1), w = _sc0.setHex(flat ? 0xd9e6f8 : 0xf4f9ff);   // (a ploughed field shows through a little)
      a[j] += (w.r - a[j]) * k; a[j + 1] += (w.g - a[j + 1]) * k; a[j + 2] += (w.b - a[j + 2]) * k;
    }
    G.color.needsUpdate = true;
  });
}
const snowyFarm = () => WINTER && eventOn();
let snowCheck = 0;
function snowPieces(dt = 1) {   // anything new, rebuilt or upgraded gets its share (a glance about once a second)
  if (!snowyFarm() || (snowCheck -= dt) > 0) return;
  snowCheck = 0.8;
  for (const p of Object.values(farm.pieces)) {
    const from = SNOW_FROM[PIECES[p.id].copyOf || p.id] ?? 0.1;
    if (from < 9) snowOver(p.group, from);
  }
}
// ---------- the Pumpkin Harvest ----------
// Until the end of November 8 (Pacific time), the spooky farm grows pumpkins: its
// sunflowers come up as pumpkins, with more besides. 300 trade for the Pumpking; when
// the harvest is over, any pumpkins left turn into sunflowers, one for one.
const PUMPKING_PRICE = 300, ORGAN_PRICE = 500, GOO_PRICE = 200;
const GOO_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#3a2442" stroke-width="2" stroke-linejoin="round"><ellipse cx="32" cy="40" rx="27" ry="15" fill="#5a4a3a"/><ellipse cx="32" cy="38" rx="23" ry="12" fill="#7dff5a"/></g><ellipse cx="25" cy="35" rx="9" ry="4" fill="#d8ffc8"/><g stroke="#3a2442" stroke-width="1.6" fill="#b8ff9a"><circle cx="40" cy="30" r="4"/><circle cx="46" cy="22" r="2.6"/><circle cx="36" cy="18" r="1.8"/></g><path d="M18 46q4 6 8 0" fill="none" stroke="#3fae2a" stroke-width="2.4" stroke-linecap="round"/></svg>');
const rowDice = (r, i) => { const x = Math.sin(game.seed * 0.0001 + r * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };   // the same on every friend's screen
let pumpkins = store.get(SEASON.purse, 0);   // the season's currency: pumpkins, or Candy Canes
// Each one a little jack-o'-lantern: its carved face lit from inside, in a warm halo.
let pumpkinGeo = null, pumpkinFace = null;
const PUMPKIN_COIN_MAT = toon({ vertexColors: true, emissive: 0x7a3200 });
const PUMPKIN_HALO_GEO = new THREE.SphereGeometry(0.36, 16, 12);
const PUMPKIN_HALO_MAT = new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
// Winter's: a striped Candy Cane with a green bow, turning, in a rosy halo.
const CANE_COIN_MAT = toon({ vertexColors: true, emissive: 0x4a1a20 });
let caneHalo = null;
function addCane(lane, c) {
  pumpkinGeo ||= winter.caneGeo();
  const m = new THREE.Mesh(pumpkinGeo, CANE_COIN_MAT), halo = new THREE.Sprite(caneHalo ||= new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xff5a6e, transparent: true, opacity: 0.75, depthWrite: false }));
  m.position.set(c, LANE_Y[lane.type], 0);
  m.castShadow = true;
  halo.position.y = 0.4;
  halo.scale.setScalar(1.15);
  halo.layers.set(GLOW_LAYER);
  m.add(halo);
  lane.group.add(m);
  lane.coins.push({ c, m, pumpkin: true });
}
function addPumpkin(lane, c) {
  if (WINTER) { addCane(lane, c); return; }
  if (!pumpkinGeo) {
    const v = new VB(0.6), f = new VB(0.6);
    v.ball(0.21, 0.17, 0.21, 0, 0.18, 0, PUMPKIN(0, 0));
    v.cyl(0.025, 0.035, 0.08, 0, 0.38, 0, 0x5a7a2a, 0, 0, 0.25);
    v.ball(0.07, 0.015, 0.045, 0.07, 0.37, 0, 0x4f8a2f, 0, 0.3, 0.3);
    for (const s of [-1, 1]) f.ball(0.065, 0.055, 0.02, s * 0.08, 0.225, 0.212, 0xffe07a, 0, 0, -s * 0.45);   // carved eyes (facing the camera)
    f.ball(0.025, 0.022, 0.015, 0, 0.17, 0.218, 0xffe07a);                                                  // nose
    f.torus(0.1, 0.03, Math.PI, 0, 0.14, 0.205, 0xffc23a, 0, 0, Math.PI);                                 // grin
    pumpkinGeo = v.geometry();
    pumpkinFace = f.geometry();
  }
  const m = new THREE.Mesh(pumpkinGeo, PUMPKIN_COIN_MAT);
  m.position.set(c, LANE_Y[lane.type], 0);
  m.castShadow = true;
  const face = new THREE.Mesh(pumpkinFace, GLOW_VMAT), halo = new THREE.Mesh(PUMPKIN_HALO_GEO, PUMPKIN_HALO_MAT);
  halo.position.y = 0.2;
  for (const o of [face, halo]) { o.layers.set(GLOW_LAYER); m.add(o); }
  lane.group.add(m);
  lane.coins.push({ c, m, pumpkin: true });
}
function gainPumpkin(h) {
  pumpkins++;
  game.todayPk++;
  store.set(SEASON.purse, pumpkins);
  sfx.pumpkin();
  burst(h.x, 0.6, h.z, TINT.coin, 10, 1.5, 4, 0.08, 0.5);
  markEvent();
}
function addSunflower(lane, c) {
  if (lane.spooked && eventOn()) return addPumpkin(lane, c);   // on the spooky farm, during the harvest
  const m = new THREE.Mesh(FLOWER_GEO, FLOWER_MAT);
  m.position.set(c, LANE_Y[lane.type], 0);
  m.castShadow = true;
  lane.group.add(m);
  lane.coins.push({ c, m });
}

function addMovers(lane, kindFn, gapMin, gapMax, y = 0) {
  lane.speed *= speedK(lane.r);
  if (lane.type !== 'water') { gapMin *= gapK(lane.r); gapMax *= gapK(lane.r); } // wider water gaps would be harder, not easier
  let x = -SPAN / 2 + rand(gapMin, gapMax);
  for (;;) {
    const kind = kindFn(), len = LEN[kind];
    if (x + len > SPAN / 2) break;
    lane.movers.push(spawnMover(lane, kind, x + len / 2, y));
    x += len + rand(gapMin, gapMax);
  }
  const shift = rand(0, SPAN);
  for (const m of lane.movers) { m.x += shift; wrap(m); m.mesh.position.x = m.x; }
}
function spawnMover(lane, kind, x, y = 0) {
  const mesh = new THREE.Mesh(undefined, VMAT);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(x, y, 0);
  lane.group.add(mesh);
  const m = { kind, len: LEN[kind], x, y, mesh, parts: [], dir: lane.dir, skin: Math.random(), active: true, bob: 0, phase: rand(0, 6), walk: rand(0, 6), buzz: 0, t: 0 };
  dress(m, lane.spooked);
  return m;
}
// Put a mover's model on (its own, or its spooky stand-in): the body, then its moving parts
// (legs, wheels, reel, propeller, wings) and anything that glows.
function dress(m, on = spooky.on) {
  const mdl = model(on ? spookKind(m) : m.kind), mesh = m.mesh;
  mesh.geometry = mdl.geo;
  for (const c of [...mesh.children]) mesh.remove(c);
  mesh.rotation.y = m.dir < 0 && !mdl.noFlip ? Math.PI : 0;
  m.parts = mdl.parts.map(p => {
    const pm = new THREE.Mesh(p.geo, VMAT);
    pm.position.set(p.x, p.y, p.z);
    pm.castShadow = true;
    pm.userData = p;
    mesh.add(pm);
    return pm;
  });
  if (mdl.glow) {
    const g = new THREE.Mesh(mdl.glow, GLOW_VMAT);
    g.layers.set(GLOW_LAYER);
    mesh.add(g);
  }
}
// Legs swing with distance travelled, wheels roll, spinners spin.
function animateParts(m, speed, dt) {
  const gait = GAIT[m.kind];
  if (gait) m.walk += dt * Math.min(speed * gait[0], 30);
  m.t += dt;
  for (const p of m.parts) {
    const u = p.userData;
    if (u.role === 'leg') p.rotation.z = Math.sin(m.walk + u.ph) * (gait ? gait[1] : 0.4);
    else if (u.role === 'wheel') p.rotation.z -= dt * speed / u.r;
    else if (u.role === 'flap') p.rotation[u.axis] = u.s * Math.sin(m.t * u.rate + u.ph) * u.amp;   // wings, a cape
    else if (u.role === 'float') { p.position.y = u.y + Math.sin(m.t * u.rate + u.ph) * u.amp; p.rotation.z = Math.sin(m.t * u.rate * 0.5 + u.ph) * 0.08; }   // ghosts bob and sway
    else p.rotation[u.axis] += dt * u.rate;
  }
}
function wrap(m) {   // round to the other side, well off screen
  const lo = -SPAN / 2 - m.len / 2;
  m.x = lo + (((m.x - lo) % SPAN) + SPAN) % SPAN;
}

function nextType(r, prev) {
  if (!queue.length) {
    const d = diff(r), last = prev.type, early = r < STRAIGHT, on = k => r >= UNLOCK[k];
    let t;
    // a grass break after every hazard until STRAIGHT, tapering to 45% of the time by row 60
    if (last !== 'grass' && rnd() < lerp(1, 0.45, clamp((r - STRAIGHT) / (35 * PACE), 0, 1))) t = 'grass';
    else {
      const w = [['grass', 0.2], ['road', 0.24 + 0.05 * d], ['pasture', on('pasture') ? 0.16 : 0], ['water', on('water') ? 0.2 : 0],
        ['bull', on('bull') ? 0.08 + 0.05 * d : 0], ['wheat', on('wheat') ? 0.1 : 0], ['crops', on('crops') ? 0.07 + 0.05 * d : 0]];
      let k = rnd() * w.reduce((s, x) => s + x[1], 0);
      t = w.find(x => (k -= x[1]) < 0)[0];
      if (t === last && t !== 'grass') t = 'grass';
    }
    if (t === 'grass') queue = Array(early ? ri(2, 3) : ri(1, 3)).fill('grass');
    else if (t === 'road') queue = Array(on('multiRoad') ? ri(1, 2 + Math.round(2 * d)) : 1).fill('road');
    else if (t === 'pasture') queue = Array(early ? 1 : ri(1, 2)).fill('pasture');
    else if (t === 'bull') queue = Array(ri(1, d > 0.4 ? 2 : 1)).fill('bull');
    else if (t === 'wheat') queue = Array(r < 40 * PACE ? 1 : ri(1, 2)).fill('wheat');
    else if (t === 'crops') queue = ['crops'];
    else if (on('pads') && last === 'grass' && rnd() < 0.3) queue = ['pads', 'grass'];
    else queue = Array(r < 30 * PACE ? 1 : ri(1, 2 + Math.round(d))).fill('water');
  }
  return queue.shift();
}

// Each row is built from its own seeded generator, and its traffic is moved on to
// where it is at this moment of the round (game.roadT), so a lane comes out the
// same on every screen whenever that screen gets round to building it.
function addLane(r) {
  const was = rnd;
  rnd = seeded(rowSeed(r));
  try { buildLane(r); } finally { rnd = was; }
  if (lanes.get(r).spooked) spookGround(lanes.get(r), true);
  catchUp(lanes.get(r), game.roadT);
  moreFlowers(lanes.get(r));
  if (sushi.sunny) sunnyLane(lanes.get(r));
}
// Extra sunflowers on top of each row's own, placed by dice every screen shares. They aren't
// part of the harvest: where the spooky farm grows pumpkins they don't appear, so pumpkins stay as they were.
const FLOWER_ODDS = { grass: 0.16, road: 0.1, wheat: 0.12 };   // how often each kind of row grows its own
function extraFlower(lane, i) {
  const spots = lane.type === 'grass' ? [...lane.reach] : Array.from({ length: COLS * 2 + 1 }, (_, c) => c - COLS);
  const free = spots.filter(c => !lane.coins.some(o => o.c === c));
  if (!free.length) return;
  addSunflower(lane, free[Math.floor(rowDice(lane.r, i) * free.length)]);
  lane.coins.at(-1).extra = true;
}
const harvesting = lane => lane.spooked && eventOn();
function moreFlowers(lane) {   // a fifth more than each row grows by itself
  const odds = FLOWER_ODDS[lane.type];
  if (odds && !harvesting(lane) && (lane.type !== 'grass' || lane.r > 3) && rowDice(lane.r, 5) < odds * 0.2) extraFlower(lane, 6);
}
function sunnyLane(lane) {     // the Sunny Roll: as many again
  if (lane.sunny || harvesting(lane)) return;
  lane.sunny = true;
  lane.coins.filter(c => !c.spooky && !c.pumpkin).forEach((_, i) => extraFlower(lane, 7 + i));
}
function catchUp(lane, T) {
  if (!(T > 0)) return;
  if (lane.type === 'bull') { for (let t = 0; t < T; t += 0.05) updateStampede(lane, Math.min(0.05, T - t), true); return; }
  for (const m of lane.movers) { m.x += lane.dir * lane.speed * T; wrap(m); m.mesh.position.x = m.x; }
}
// On the spooky farm the water turns to glowing green ectoplasm: a lit surface laid over
// every river and pond row, faded in and out with the spooky farm and shimmering.
const ECTO_GEO = new THREE.PlaneGeometry(2 * VIS + 2, 1);
const ECTO_MAT = new THREE.MeshBasicMaterial({ color: 0x6bff7a, transparent: true, opacity: 0, depthWrite: false });
// ...and its lily pads are bone: a pale disc with crossed bones on top, laid over each pad.
const BONE_PAD_MAT = toon({ vertexColors: true, emissive: WINTER ? 0x1a3040 : 0x4a4436 });   // a touch of glow, so they stay bone-pale in the purple night
let bonePadGeo = null;
function bonePad() {
  if (WINTER) bonePadGeo ||= winter.floeGeo();   // (in winter, a floe of ice)
  if (!bonePadGeo) {
    const v = new VB(0.4), BONE = 0xeee4cf, BONE_D = 0xc9bd9f;
    v.cyl(0.37, 0.37, 0.05, 0, 0, 0, BONE);
    v.torus(0.34, 0.025, Math.PI * 2, 0, 0.026, 0, BONE_D, Math.PI / 2, 0, 0);
    for (const a of [0.75, -0.75]) {
      const dx = Math.sin(a), dz = Math.cos(a);
      v.cap(0.035, 0.34, 0, 0.05, 0, 0xfaf4e6, Math.PI / 2, a, 0);                  // a bone...
      for (const e of [-1, 1]) for (const p of [-1, 1]) v.ball(0.045, 0.04, 0.045, dx * e * 0.2 + dz * p * 0.03, 0.05, dz * e * 0.2 - dx * p * 0.03, 0xfaf4e6);   // ...knobbly at each end
    }
    bonePadGeo = v.geometry();
  }
  return new THREE.Mesh(bonePadGeo, BONE_PAD_MAT);
}
// ...and the fields go a dark purple with glowing pale-blue grass, the dirt (pasture, the
// bulls' track, the crop rows) black stone: each lane's ground colours swap over (and
// back), and a few lit blades stand up in the grass.
const SPOOKY_GROUND = (() => {
  const m = new Map(), key = c => c.r.toFixed(3) + ',' + c.g.toFixed(3) + ',' + c.b.toFixed(3);
  for (const [a, b] of [[0xaee667, 0x3b2b58], [0xa2dc5c, 0x34264f], [shade(0xaee667, 0.74), shade(0x3b2b58, 0.74)], [shade(0xa2dc5c, 0.74), shade(0x34264f, 0.74)], [0x6cbf3f, 0x9fe8ff], [0x4f8f30, 0x6fc8ee],
    [0xcfa66b, 0x34313d], [shade(0xcfa66b, 0.72), shade(0x34313d, 0.72)], [0xb58e58, 0x46424f], [0x8a6c43, 0x3a3744],
    [0xb86b45, 0x2e2b36], [shade(0xb86b45, 0.72), shade(0x2e2b36, 0.72)], [0x9a5434, 0x403c4a], [0x6e3c25, 0x2a2731], [0x8f4f30, 0x1e1c24],
    [0x8a5e3c, 0x302d38], [shade(0x8a5e3c, 0.72), shade(0x302d38, 0.72)], [0x6e4a2e, 0x46424f]]) m.set(key(new THREE.Color(a)), new THREE.Color(b));
  return m;
})();
// Winter's: fields under snow, the roads iced over, the dirt trodden to slush...
const WINTER_GROUND = (() => {
  const m = new Map(), key = c => colKey(c.r, c.g, c.b), pair = (a, b, k = 0.74) => [[a, b], [shade(a, k), shade(b, 0.8)]];
  for (const [a, b] of [...pair(0xaee667, 0xeef4fd), ...pair(0xa2dc5c, 0xdfe9f7), [0x6cbf3f, 0xb4cbe8], [0x4f8f30, 0x9ab4d6],
    ...pair(0xcfa66b, 0xd9cbc2, 0.72), [0xb58e58, 0xbda99c], [0x8a6c43, 0x968376],
    ...pair(0xb86b45, 0xcf9a8c, 0.72), [0x9a5434, 0xae7466], [0x6e3c25, 0x865a50], [0x8f4f30, 0xa0685a],
    ...pair(0x8a5e3c, 0xb09c92, 0.72), [0x6e4a2e, 0x94817a], ...pair(0xe9c46a, 0xf3e8cf), [0xd4a83f, 0xdcc78c], [0xa88430, 0xb09c6c],
    ...pair(0x5f5c66, 0x8493b0, 0.72), ...pair(0x56c3ee, 0x8ed3f2), [0xd9c48a, 0xf4f8ff], [0x3fae49, 0xcfeaf6]]) m.set(key(new THREE.Color(a)), new THREE.Color(b));
  return m;
})();
// ...and snow settles on whatever stands up from it, wherever it faces the sky: trees, bales, rocks, fences.
const SNOW_IN = new THREE.Color(0xf7fbff), SNOW_OUT = new THREE.Color(0xcfdcf0);
function snowGround(lane) {
  const G = lane.static.geometry.attributes, a = G.color.array, base = lane.ground, pos = G.position, nor = G.normal;
  for (let i = 0; i < pos.count; i++) {
    const j = i * 3, to = WINTER_GROUND.get(colKey(base[j], base[j + 1], base[j + 2]));
    let r = base[j], g = base[j + 1], b = base[j + 2];
    if (to) { r = to.r; g = to.g; b = to.b; }
    else if (pos.getY(i) > 0.05) {
      const k = clamp((nor.getY(i) - 0.24) / 0.56, 0, 1), w = Math.abs(pos.getX(i)) <= COLS + 0.5 ? SNOW_IN : SNOW_OUT;
      r += (w.r - r) * k; g += (w.g - g) * k; b += (w.b - b) * k;
    }
    a[j] = r; a[j + 1] = g; a[j + 2] = b;
  }
  G.color.needsUpdate = true;
}
function spookGround(lane, on) {
  const col = lane.static.geometry.attributes.color;
  if (on && !lane.ground) lane.ground = col.array.slice();   // the first time: keep its own colours
  if (!lane.ground) return;
  if (on && WINTER) { snowGround(lane); return; }
  const a = col.array, base = lane.ground;
  for (let i = 0; i < a.length; i += 3) {
    const to = on && SPOOKY_GROUND.get(base[i].toFixed(3) + ',' + base[i + 1].toFixed(3) + ',' + base[i + 2].toFixed(3));
    a[i] = to ? to.r : base[i]; a[i + 1] = to ? to.g : base[i + 1]; a[i + 2] = to ? to.b : base[i + 2];
  }
  col.needsUpdate = true;
}
const BLADE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
function buildLane(r) {
  const prev = lanes.get(r - 1) || null;
  const type = r < 0 ? 'forest' : r < OPEN ? 'grass' : nextType(r, prev);
  const lane = {
    r, type, movers: [], blocked: new Set(), reach: new Set(), coins: [], spooked: spooky.on,
    dir: rnd() < 0.5 ? 1 : -1, speed: 0, group: new THREE.Group(),
  };
  lane.group.position.z = -r;
  const vb = new VB(0.4);   // scenery: low detail, it's everywhere
  const d = diff(r);

  if (type === 'forest' || type === 'grass') {
    const c = Math.abs(r) % 2 === 0 ? 0xaee667 : 0xa2dc5c;
    strip(vb, 0, c, shade(c, 0.74));
    for (let x = -VIS; x <= VIS; x++) {
      if (Math.abs(x) <= COLS || Math.abs(x) > 11) continue;   // nothing past what the widest screen shows
      if (type === 'forest' || rnd() < 0.7) blocker(vb, x, true);
      else if (rnd() < 0.4) flowers(vb, x);
    }
    if (type === 'forest') {
      for (let x = -COLS; x <= COLS; x++) { tree(vb, x, r < -3); lane.blocked.add(x); }  // short trees nearest the start
    } else {
      const forced = new Set(prev && prev.type === 'pads' ? prev.padCols : []);
      if (r < STRAIGHT) forced.add(0);
      let blocked = new Set(), reach = new Set();
      for (let attempt = 0; attempt < 14 && !reach.size; attempt++) {
        blocked = new Set();
        const n = r < STRAIGHT ? ri(0, 2) : ri(1, 3 + Math.round(d * 1.5));
        for (let k = 0; k < n; k++) {
          const x = ri(-COLS, COLS);
          if (forced.has(x) || (r < OPEN && Math.abs(x) < 2)) continue;
          blocked.add(x);
        }
        reach = reachOf(blocked, prev);
      }
      if (!reach.size) { blocked = new Set(); reach = reachOf(blocked, prev); }
      lane.blocked = blocked;
      lane.reach = reach;
      for (let x = -COLS; x <= COLS; x++) {
        if (blocked.has(x)) blocker(vb, x, false);
        else if (rnd() < 0.18) flowers(vb, x);
      }
      if (r > 3 && rnd() < 0.16 && reach.size) addSunflower(lane, pick([...reach]));
      if (!GUEST && r >= spooky.next && !spooky.on && reach.size) plantSpooky(lane);
      if (lane.spooked && eventOn() && reach.size) {   // more pumpkins besides: one, and often a second (off the row's own dice, so the rest stays the same)
        for (let k = rowDice(r, 0) < 0.5 ? 2 : 1; k > 0; k--) {
          const free = [...reach].filter(c => !lane.coins.some(o => o.c === c));
          if (free.length) addPumpkin(lane, free[Math.floor(rowDice(r, k) * free.length)]);
        }
      }
    }
  } else if (type === 'road') {
    strip(vb, -0.02, 0x5f5c66, shade(0x5f5c66, 0.72));
    if (prev && prev.type === 'road') {
      for (let x = -VIS; x <= VIS; x += 2) {
        vb.rbox(0.7, 0.025, 0.1, x, -0.01, 0.5, Math.abs(x) <= COLS ? 0xf4f4f4 : 0xa8a8a8, 0.012);
      }
    }
    lane.speed = rand(1.5, 2.9) * (1 + 0.7 * d);
    const color = ri(0, TRACTORS.length - 1);
    addMovers(lane, () => (r >= UNLOCK.wagon && rnd() < 0.25 ? 'wagon' : 'tractor') + (rnd() < 0.5 ? color : ri(0, TRACTORS.length - 1)), 3, 7.5 - 2 * d);
    if (rnd() < 0.1) addSunflower(lane, ri(-COLS, COLS));
    if (lane.spooked && eventOn() && rowDice(r, 3) < 0.25) { const c = Math.floor(rowDice(r, 4) * (2 * COLS + 1)) - COLS; if (!lane.coins.some(o => o.c === c)) addPumpkin(lane, c); }   // and some on the roads
  } else if (type === 'pasture') {
    strip(vb, 0, 0xcfa66b, shade(0xcfa66b, 0.72));
    for (let i = 0; i < 14; i++) {
      const x = rand(-VIS, VIS);
      vb.box(0.14, 0.01, 0.1, x, 0.005, rand(-0.35, 0.35), Math.abs(x) <= COLS + 0.5 ? 0xb58e58 : 0x8a6c43);
    }
    const k = rnd();
    if (r >= UNLOCK.pastureBull && k < 0.3) {
      lane.speed = rand(5, 6.5) * (1 + 0.3 * d);
      addMovers(lane, () => 'bull', 9, 15);
    } else if (r >= UNLOCK.geese && k < 0.62) {
      lane.speed = rand(1.1, 1.7) * (1 + 0.4 * d);
      addMovers(lane, () => 'geese', 2.8, 6);
    } else {
      lane.speed = rand(0.6, 1.15) * (1 + 0.4 * d);
      addMovers(lane, () => 'cow', 2.4, 5.5);
    }
  } else if (type === 'bull') {
    strip(vb, 0, 0xb86b45, shade(0xb86b45, 0.72));
    for (const z of [-0.28, 0.28]) {
      vb.box(2 * COLS + 1, 0.012, 0.07, 0, 0.006, z, 0x9a5434);
      for (const s of [-1, 1]) vb.box(VIS - COLS, 0.012, 0.07, s * (COLS + 0.5 + (VIS - COLS) / 2), 0.006, z, 0x6e3c25);
    }
    for (let i = 0; i < 26; i++) {                         // hoofprints pressed into the dirt
      const hx = rand(-11, 11);
      vb.ball(0.05, 0.01, 0.04, hx, 0.004, rand(-0.36, 0.36), Math.abs(hx) <= COLS + 0.5 ? 0x8f4f30 : 0x6e3c25);
    }
    // The bulls wait in a little corral off one edge. A gate at each end of the lane,
    // just outside the playable columns, swings open before they charge. The camera
    // looks slightly from the side, so whichever end is on screen, one gate is in view.
    const out = -lane.dir;                                 // the corral side
    lane.gates = [];
    for (const side of [-1, 1]) {
      const gx = side * (COLS + 0.6);
      for (const z of [-0.5, 0.5]) {
        vb.cyl(0.075, 0.085, 1.0, gx, 0.5, z, 0x7a4f2c);                      // gate posts
        vb.ball(0.085, 0.05, 0.085, gx, 1.02, z, 0x8a5a33);
        if (side === out) {                                                   // corral fence on the bulls' side
          for (let i = 1; i <= 4; i++) vb.cyl(0.05, 0.06, 0.8, gx + out * i, 0.4, z, 0x7a4f2c);
          for (const y of [0.35, 0.65]) vb.rbox(4, 0.07, 0.05, gx + out * 2, y, z, 0xb88a5a, 0.022);
        }
      }
      const gate = new THREE.Mesh(GATE_GEO, VMAT);
      gate.position.set(gx, 0, 0.47);                      // hinged on the near post, panel across the lane
      gate.castShadow = true;
      gate.userData.open = -side * Math.PI / 2 * 0.95;     // swings outward, away from the field
      lane.group.add(gate);
      lane.gates.push(gate);
    }
    lane.speed = 19 + 5 * d;
    for (let i = 0; i < 3; i++) {
      const m = spawnMover(lane, 'bull', 999);
      m.active = false;
      m.mesh.visible = false;
      lane.movers.push(m);
    }
    lane.stamp = { state: 'wait', t: rand(1.5, 4), cue: 0, ang: 0 };
    lane.rng = seeded(rowSeed(r, 7));   // when the bulls come, and how many: the same on every screen
  } else if (type === 'wheat') {
    strip(vb, 0, 0xe9c46a, shade(0xe9c46a, 0.74));
    for (let x = -VIS; x <= VIS; x++) {                   // stubble tufts, purely decoration
      for (let i = 0; i < 2; i++) {
        const tx = x + rand(-0.4, 0.4), tz = rand(-0.38, 0.38);
        vb.cone(0.028, rand(0.1, 0.18), tx, 0.06, tz, Math.abs(tx) <= COLS + 0.5 ? 0xd4a83f : 0xa88430);
      }
    }
    lane.speed = rand(0.9, 1.5) * (1 + 0.5 * d);
    addMovers(lane, () => 'combine', 5, 9 - 2 * d);
    if (rnd() < 0.12) addSunflower(lane, ri(-COLS, COLS));
  } else if (type === 'crops') {
    strip(vb, 0, 0x8a5e3c, shade(0x8a5e3c, 0.72));
    for (const z of [-0.3, 0.3]) {
      vb.box(2 * VIS + 1, 0.03, 0.18, 0, 0.015, z, 0x6e4a2e);  // furrows
      for (let x = -VIS; x <= VIS; x++) {
        const out = Math.abs(x) > COLS;
        vb.ball(0.15, 0.1, 0.13, x + 0.25, 0.08, z, out ? 0x3f8a33 : 0x5cbf48);  // cabbages
        vb.ball(0.09, 0.06, 0.08, x + 0.25, 0.15, z, out ? 0x56a845 : 0x8fe070);
      }
    }
    lane.speed = rand(6.5, 8.5) * (1 + 0.25 * d);
    addMovers(lane, () => 'plane', 14, 24);
  } else if (type === 'water' || type === 'pads') {
    strip(vb, -0.22, 0x56c3ee, shade(0x56c3ee, 0.74));
    if (type === 'water') {
      if (prev && prev.type === 'water') lane.dir = -prev.dir;
      if (r >= UNLOCK.kayak && rnd() < 0.35) {
        // a flotilla of kayaks: quicker than logs, and shorter
        lane.speed = rand(1.4, 2.3) * (1 + 0.4 * d);
        const col = ri(0, KAYAKS.length - 1);
        addMovers(lane, () => 'kayak' + (rnd() < 0.6 ? 2 : 3) + '_' + (rnd() < 0.5 ? col : ri(0, KAYAKS.length - 1)), 1.3, 2.4 + d, -0.1);
      } else {
        lane.speed = rand(0.9, 1.9) * (1 + 0.45 * d);
        const lens = r < 30 * PACE ? ['log3', 'log4', 'log4'] : d > 0.5 ? ['log2', 'log2', 'log3'] : ['log2', 'log3', 'log3', 'log4'];
        addMovers(lane, () => pick(lens), 1.2, 2.4 + d, -0.1);
      }
    } else {
      const cands = [...prev.reach];
      lane.padCols = new Set();
      const want = Math.min(cands.length, ri(2, 4));
      while (lane.padCols.size < want) lane.padCols.add(pick(cands));
      for (const x of lane.padCols) {
        const bp = bonePad();   // (only seen on the spooky farm)
        bp.position.set(x, -0.165, 0);
        lane.group.add(bp);
        vb.add(prim('pad', () => new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16, 1, false, 0.5, Math.PI * 2 - 0.6)), 0x3fae49, x, -0.18, 0);   // round pad with a notch
        if (rnd() < 0.5) {   // a water lily
          for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; vb.ball(0.035, 0.07, 0.035, x - 0.12 + Math.cos(a) * 0.05, -0.1, -0.12 + Math.sin(a) * 0.05, 0xff8fc8, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); }
          vb.ball(0.03, 0.03, 0.03, x - 0.12, -0.08, -0.12, 0xffd93b);
        }
      }
    }
  }

  // soft rounded banks wherever water meets dry land, and tufts in the grass
  const wet = t => t === 'water' || t === 'pads';
  if (prev && wet(type) !== wet(prev.type)) vb.cap(0.08, 2 * VIS, 0, -0.07, 0.5, 0xd9c48a, 0, 0, Math.PI / 2);
  if (type === 'grass' || type === 'pasture') {
    for (let i = 0; i < 10; i++) {
      const tx = rand(-VIS, VIS);
      vb.cone(0.035, 0.11, tx, 0.045, rand(-0.42, 0.42), Math.abs(tx) <= COLS + 0.5 ? 0x6cbf3f : 0x4f8f30);
    }
  }
  if (!WINTER && (type === 'grass' || type === 'forest' || type === 'pasture')) {   // the spooky farm's glowing blades (off the row's own dice)
    const bl = new VB(0.4);
    for (let i = 0; i < 16; i++) {
      const bx = Math.random() * 2 * VIS - VIS, bz = Math.random() * 0.84 - 0.42;
      bl.cone(0.03, 0.16, bx, 0.07, bz, Math.abs(bx) <= COLS + 0.5 ? 0xc8f6ff : 0x8fd8f0, Math.random() * 0.4 - 0.2, 0, Math.random() * 0.4 - 0.2);
    }
    const bm = new THREE.Mesh(bl.geometry(), BLADE_MAT);
    bm.layers.set(GLOW_LAYER);
    lane.group.add(bm);
    lane.blades = bm;
  }
  if (wet(type)) {
    const e = new THREE.Mesh(ECTO_GEO, ECTO_MAT);
    e.rotation.x = -Math.PI / 2;
    e.position.y = -0.205;   // over the water, under the lily pads and logs
    e.layers.set(GLOW_LAYER);
    lane.group.add(e);
  }
  lane.static = vb.mesh();
  lane.group.add(lane.static);
  scene.add(lane.group);
  lanes.set(r, lane);
}

function removeLane(lane) {
  scene.remove(lane.group);
  lane.static.geometry.dispose();
  lanes.delete(lane.r);
}

function updateLane(lane, dt, time) {
  if (lane.spooked) for (const m of lane.movers) if (m.kind === 'bull') (WINTER ? snowBull : demonBull)(m, dt);
  if (lane.type === 'bull') return updateStampede(lane, dt);
  for (const m of lane.movers) {
    m.x += lane.dir * lane.speed * dt;
    wrap(m);
    m.mesh.position.x = m.x;
    animateParts(m, lane.speed, dt);
    if (m.kind === 'cow') {
      m.mesh.position.y = Math.abs(Math.cos(m.walk)) * 0.025;            // a gentle step bob
    } else if (m.kind === 'bull') {
      m.mesh.position.y = Math.abs(Math.sin(m.walk)) * 0.07;             // galloping: bound and rock
      m.mesh.rotation.z = Math.sin(m.walk) * 0.06;
    } else if (m.kind === 'geese') {
      m.mesh.rotation.x = Math.sin(m.walk) * 0.07;                       // waddle
      m.mesh.position.y = Math.abs(Math.sin(m.walk)) * 0.02;
    } else if (m.kind === 'plane') {
      m.mesh.position.y = Math.sin(time * 3 + m.phase) * 0.05;
      if (Math.abs(m.x) < VIS && Math.random() < dt * 25) {
        burst(m.x - lane.dir * 0.4, 0.5, -lane.r + rand(-0.5, 0.5), lane.spooked ? TINT.spray : [0xf3f0d0, 0xdff5c8], 1, 0.4, 0.3, lane.spooked ? 0.12 : 0.2, 0.9, true);   // crop spray, or the witch's sparkles
      }
      m.buzz -= dt;
      if (m.buzz <= 0 && game.state === 'play' && crewNear(lane.r, m.x, 4, 9)) {
        if (lane.spooked) { m.buzz = 2.5; if (WINTER) sfx.sleigh(); else sfx.cackle(); }   // the witch cackles as she swoops past (or Santa's bells ring)
        else { m.buzz = 0.45; sfx.buzz(); }
      }
    } else if (lane.type === 'water') {
      m.bob = Math.max(0, m.bob - dt * 0.6);
      m.mesh.position.y = m.y - Math.sin(m.bob * 40) * m.bob * 0.6 + Math.sin(time * 2 + m.phase) * 0.012;
    } else {
      m.mesh.position.y = Math.sin(time * 40 + m.phase) * 0.008;
    }
  }
}

// Stampede lane: wait, then a warning (the gate rattles and swings open while
// the ground rumbles and dust lifts), then the bulls charge through.
const WARN_T = 1.6;
function updateStampede(lane, dt, quiet = false) {
  const s = lane.stamp, playing = game.state === 'play' && !quiet;
  const near = Math.min(99, ...game.crew.filter(h => h.alive && !h.parked).map(h => Math.abs(lane.r - h.r)));
  const gx = -lane.dir * (COLS + 0.6);                    // the gate the bulls come through
  s.t -= dt;
  let open = s.state === 'charge', rattle = 0;
  if (s.state === 'wait') {
    if (s.t <= 0) { s.state = 'warn'; s.t += WARN_T; s.cue = 0; }
  } else if (s.state === 'warn') {
    const k = 1 - s.t / WARN_T;                            // 0 -> 1 through the warning
    open = k > 0.45;
    rattle = open ? 0 : 0.07;
    if (near < 7 && playing) game.shake = Math.max(game.shake, 0.7 * (0.3 + 0.7 * k) * (1 - near / 7));
    if (!quiet && Math.random() < dt * (30 + 90 * k)) {   // dust lifting off the lane, thickest by the gate
      const x = lerp(gx, -gx, Math.random() ** 1.5);
      burst(x, 0.05, -lane.r + rand(-0.4, 0.4), [0xe8d2b0, 0xdcc09a, 0xf2e2c8], 1, 0.3, 2.6, 0.24 + 0.12 * k, 0.9, true);
    }
    if (!quiet && Math.random() < dt * 25 * k) {          // pebbles jumping on the shaking ground
      burst(rand(-COLS, COLS), 0.03, -lane.r + rand(-0.4, 0.4), [0x9aa0a6, 0x7a6a5a], 1, 0.15, 3.2, 0.06, 0.5);
    }
    s.cue -= dt;
    if (s.cue <= 0) {
      s.cue = 0.5;
      if (near < 8 && playing) { sfx.rumble(0.4 + 0.6 * k); rumblePad(0.3 + 0.6 * k, 420); }
    }
    if (open && !s.creaked) { s.creaked = true; if (near < 8 && playing) sfx.creak(); }
    if (s.t <= 0) {
      s.state = 'charge';
      s.creaked = false;
      const n = 1 + Math.floor(lane.rng() * (diff(lane.r) > 0.3 ? 3 : 2)), late = -s.t;
      lane.movers.forEach((m, i) => {
        m.active = i < n;
        m.mesh.visible = m.active;
        m.x = -lane.dir * (VIS + 2 + i * 1.9) + lane.dir * lane.speed * late;
        m.mesh.position.x = m.x;
      });
      s.t = (2 * VIS + 5 + (n - 1) * 1.9) / lane.speed - late;   // until the last one is through
      if (near < 8 && playing) sfx.snort();
    }
  } else {
    let any = false;
    for (const m of lane.movers) {
      if (!m.active) continue;
      m.x += lane.dir * lane.speed * dt;
      m.mesh.position.x = m.x;
      animateParts(m, lane.speed, dt);
      m.mesh.position.y = Math.abs(Math.sin(m.walk)) * 0.09;
      m.mesh.rotation.z = Math.sin(m.walk) * 0.07;
      if (lane.dir * m.x > VIS + 3) { m.active = false; m.mesh.visible = false; }
      else {
        any = true;
        if (near < 7 && playing && crewNear(lane.r, m.x, 7, 6)) game.shake = Math.max(game.shake, 0.5 * (1 - near / 7));
        if (!quiet && Math.random() < dt * 30 && Math.abs(m.x) < VIS) {
          burst(m.x - lane.dir * 0.7, 0.1, -lane.r + rand(-0.3, 0.3), [0xe8d2b0, 0xdcc09a], 1, 0.6, 2.5, 0.2, 0.6, true);
        }
      }
    }
    if (s.t <= 0) {
      for (const m of lane.movers) { m.active = false; m.mesh.visible = false; }
      s.state = 'wait';
      s.t += 2.5 + lane.rng() * 3.5;
    }
  }
  // Swing the gate: snaps open fast, drifts shut slowly once the bulls are through.
  if (quiet) return;
  s.ang = lerp(s.ang, open ? 1 : 0, Math.min(1, dt * (open ? 7 : 2.5)));
  for (const g of lane.gates) g.rotation.y = g.userData.open * s.ang + rattle * Math.sin(game.time * 45 + g.position.x);
}

// ---------- the hoppers on the road ----------
// P is the hopper played on this screen (touch, keys or a controller). In Co-Op Hop,
// friends on phones (joined through the QR code, see "jam with phones") each bring
// their own hopper: everyone shares the road, the daylight, the sunflowers and the
// score. A knocked-out hopper drops back in beside the team a few seconds later;
// the round ends when everyone is down at once, or when the sun sets.
// Every function here takes the hopper it acts on (default P), so playing alone is
// exactly the one-hopper game it always was.
const P = { slot: 0 };
const game = { state: 'farm', where: 'farm', light: 1, dawn: 1, today: 0, day: 1, shake: 0, score: 0, top: store.get('bl-top', 0), coins: store.get('bl-coins', 0), camX: 0, camZ: 0, time: 0, crew: [P] };
const coop = () => game.crew.length > 1;
// In Co-Op Hop with friends on their own devices, each device moves its own
// hopper ("local") and shows the others as they report their hops ("remote").
// The host's screen also moves the hoppers of phones used as controllers.
function localCrew() { return game.crew.filter(h => !h.remote); }
const RESPAWN_T = 4;                                              // seconds before a knocked-out hopper drops back in
// Each player's colour, by slot: the host (player 1) red, then blue, yellow, green,
// and purple for a fifth. The farm's sunflowers, the road's markers and the phones' dots use it.
const MARK_COLORS = [0xff4b4b, 0x46a6ff, 0xffd23f, 0x5fd35f, 0xb48cff];
const MARK_CSS = ['#ff4b4b', '#46a6ff', '#ffd23f', '#5fd35f', '#b48cff'];
const MARK_GEO = new THREE.ConeGeometry(0.11, 0.22, 4).rotateX(Math.PI);   // a little diamond pointing down

// (Re)build hopper h as hero `id`, standing on row r, column x.
function freshHopper(h, id, x = 0, r = 0) {
  // Classic and Low start turned toward the camera; Behind starts facing down the road, back to the camera.
  const startFace = roadView().ortho ? Math.PI + 0.36 : 0;
  if (h.model) { scene.remove(h.model.group); disposeHero(h.model); }
  const lane = laneAt(r);
  Object.assign(h, {
    hero: id, x, z: -r, y: lane ? LANE_Y[lane.type] : 0, r, hop: null, queue: null, log: null, alive: true, parked: false, back: 0,
    face: startFace, faceTarget: startFace, held: false, sy: 1, jelly: 9,
    tailAng: 0, tailVel: 0, death: null, deathT: 0, vx: 0, vy: 0, vz: 0,
    model: addXray(HEROES.find(o => o.id === id).build()),
  });
  if (h.slot || (h.remote && h.key === 'h')) {   // friends' hoppers (and the host's, on a guest's screen) wear their player's colour
    const mark = new THREE.Mesh(MARK_GEO, toon({ color: MARK_COLORS[h.col ?? h.slot] }));
    mark.position.y = 1.62;   // above even Catstar's spring
    h.model.group.add(mark);
    h.mark = mark;
  }
  scene.add(h.model.group);
}
function resetPlayer() {
  P.active = false;
  freshHopper(P, heroId);
}

function laneAt(r) { return lanes.get(r); }
// Co-Op Hop keeps the team together: nobody gets more than LEASH rows ahead of the
// hindmost teammate still hopping (the camera follows that one).
const LEASH = 7;
const tooFarAhead = (h, r) => coop() && game.crew.some(o => o !== h && o.alive && !o.parked && o.active && r - o.r > (splitActive() || o.remote ? 30 : LEASH));
const camOf = h => (splitActive() && h.cam?.c) || camera;   // in split screen each hopper has its own

function move(dx, dr, h = P) {
  if (game.state === 'title') startGame();
  if (game.state !== 'play') return;
  if (h.parked) { h.active = true; respawn(h); return; }   // sat out so far: hop in beside the team
  if (!h.alive) return;
  h.active = true;
  if (h.hop) { h.queue = [dx, dr]; return; }
  h.faceTarget = dr > 0 ? 0 : dr < 0 ? Math.PI : dx < 0 ? Math.PI / 2 : -Math.PI / 2;
  const tr = h.r + dr;
  const lane = laneAt(tr);
  if (!lane) return;
  const land = lane.type !== 'water';
  let tx = h.x + dx;
  if (land) tx = Math.round(tx);
  const blocked = Math.abs(tx) > COLS + (land ? 0 : 0.49) || ((lane.type === 'grass' || lane.type === 'forest') && lane.blocked.has(tx))
    || (dr < 0 && belowScreen(tx, -tr, camOf(h)))     // can't back off the bottom of the screen
    || (dr > 0 && tooFarAhead(h, tr));                // ...or, with friends, run too far ahead
  if (blocked) {
    h.hop = { fx: h.x, fz: h.z, fy: h.y, tx: h.x, tz: h.z, ty: h.y, t: 0, fromR: h.r, toR: h.r, h: 0.15, bump: true };
    sfx.bump();
    roadSend({ t: 'rh', k: h.key, fx: h.x, fr: h.r, tx: h.x, tr: h.r, face: h.faceTarget, bump: true });
    return;
  }
  roadSend({ t: 'rh', k: h.key, fx: h.x, fr: h.r, tx, tr, face: h.faceTarget });
  h.hop = { fx: h.x, fz: h.z, fy: h.y, tx, tz: -tr, ty: LANE_Y[lane.type], t: 0, fromR: h.r, toR: tr, h: 0.5 };
  h.log = null;
  h.tailVel += 9;
  sfx.hop(h.hero);
}

// Each hopper kicks up their own little puff on landing.
const PUFFS = {
  betty: [RAINBOW, false],                                  // rainbow sparkles
  axolotl: [[0xbfe9ff, 0xffffff, 0xff8fc8], true],          // bubbles
  catstar: [[0xffd23f, 0xfff3a0, 0xffffff], false],         // little stars
  leafwish: [[0x6cc94a, 0x8fe070, 0x4fa83a], false],        // leaves
  tuko: [[0xff8a2a, 0xffb24a, 0xd2541a], false],            // autumn leaves
  ollie: [[0xffffff, 0xffc93c, 0xff6fa8], false],           // daisy petals
  spider: [[0x3f7fe0, 0xffffff, 0x9fc4ff], false],          // blue-heart confetti
  lyla: [[0x5fbf5a, 0xc9c9d2, 0xffffff], true],             // a puff of dust
  carla: [[0xffd84a, 0xfff4b0, 0xff7fb8], false],           // princess sparkles
  siracha: [[0xffffff, 0xe53935, 0xffc21a], true],          // a flurry of feathers
  ribbit: [[0x8a5cff, 0xff7fb8, 0x6fd24a], false],          // disco confetti
  moonbun: [[0xffd23f, 0xfff4b0, 0xcdb8ff], false],         // moon dust
};
function hopPuff(h = P) {
  const [cols, soft] = PUFFS[h.hero] || PUFFS.betty;
  burst(h.x, h.y + 0.05, h.z, cols, 6, 1, 2, soft ? 0.13 : 0.08, 0.45, soft);
}

function land(h = P) {
  const hp = h.hop;
  h.hop = null;
  h.x = hp.tx; h.z = hp.tz; h.y = hp.ty; h.r = hp.toR;
  if (hp.bump) { h.jelly = 0.12; if (h.queue) { const q = h.queue; h.queue = null; move(...q, h); } return; }
  const lane = laneAt(h.r);
  if (!lane) return;   // a friend's hopper out beyond the rows this screen keeps
  if (lane.type === 'water') {
    const m = lane.movers.find(m => Math.abs(m.x - h.x) < m.len / 2 + 0.12);
    if (!m) { if (h.remote) return; return die('splash', null, lane, h); }
    const left = m.x - m.len / 2;
    const off = clamp(Math.floor(h.x - left) + 0.5, 0.5, m.len - 0.5);
    h.x = left + off;
    h.log = m;
    m.bob = 0.12;
  } else if (lane.type === 'pads' && !lane.padCols.has(h.x) && !h.remote) {
    return die('splash', null, lane, h);
  }
  h.jelly = 0;   // start the landing wobble
  hopPuff(h);
  const coin = !h.remote && lane.coins.find(c => c.c === h.x);   // a friend's device reports their own pickups, and they're shared by the whole team
  if (coin) pickUp(h, lane, coin);
  if (mealOf(h) === 'magnet') for (const o of lane.coins.filter(c => !c.spooky)) pickUp(h, lane, o);   // the Magnet Roll: the whole row
  if (!h.remote && h.r > (P.far || 0)) {   // new ground for this screen's players, phones included (a friend on their own device may be ahead, so not the team's score)
    P.far = h.r;
    if (buddyHere()) questAdd('hop');
  }
  if (h.r > game.score) {   // new ground: the sun climbs back up a little
    game.day = Math.min(1, game.day + DAY_GAIN * (h.r - game.score));
    game.score = h.r;
    hud();
  }
  if (h.queue) { const q = h.queue; h.queue = null; move(...q, h); }
}

function pickUp(h, lane, coin) {
  lane.group.remove(coin.m);
  lane.coins.splice(lane.coins.indexOf(coin), 1);
  if (coin.spooky) startSpooky(h);   // the spooky sunflower: the whole team's farm turns
  else if (coin.pumpkin) {           // a harvest pumpkin
    roadSend({ t: 'rc', r: h.r, c: coin.c, p: 1 });
    gainPumpkin(h);
  } else {
    roadSend({ t: 'rc', r: h.r, c: coin.c });
    if (buddyHere()) questAdd('flowers');
    game.coins++;
    game.today++;
    store.set('bl-coins', game.coins);
    sfx.coin();
    burst(coin.c, 0.6, h.z, [0xffd23f, 0xffe680, 0xffffff], 10, 1.5, 4, 0.08, 0.5);
    hud();
  }
}

// Which death each moving thing causes, and which animation each death uses.
const HIT_BY = { bull: 'launch', cow: 'bonk', geese: 'goose', combine: 'harvest', plane: 'dusted' };
const FLAT = new Set(['squash', 'harvest']), KNOCK = new Set(['bonk', 'goose']), FLY = new Set(['launch', 'dusted']);

function die(kind, mover, lane, h = P) {
  if (!h.alive) return;
  if (!h.remote) roadSend({ t: 'rd', k: h.key, kind, x: h.x, r: h.r, dir: lane?.dir || 1, type: lane?.type || 'grass' });
  h.alive = false;
  h.death = kind;
  h.deathSay = !spooky.on ? kind : mover ? (WINTER ? 'wn_' : 'sp_') + spookyCulprit(mover) : kind === 'splash' || kind === 'swept' ? (WINTER ? 'wn_ice' : 'sp_slime') : kind;   // what the sign says: the spooky farm's creature, if that's what it was
  h.deathT = 0;
  h.hop = null;
  h.queue = null;
  h.log = null;
  const { inner } = h.model;
  if (FLAT.has(kind)) {
    h.y = LANE_Y[lane.type];
    inner.scale.set(1.35, 0.12, 1.35);
    if (kind === 'harvest') {
      sfx.chomp();
      burst(h.x, 0.3, h.z, [0xe9c46a, 0xf2d37a, 0xc9a23e, ...RAINBOW], 22, 2.5, 5, 0.1, 0.8);
    } else {
      sfx.squash();
      burst(h.x, 0.2, h.z, [0xff8fc8, 0x3e6fd8, ...RAINBOW], 14, 2.5, 3, 0.1, 0.6);
    }
  } else if (KNOCK.has(kind)) {
    h.y = 0;
    h.vx = lane.dir;
    if (kind === 'goose') {
      sfx.honk();
      burst(h.x, 0.6, h.z, [0xffffff, 0xf2f2f2, 0xffe46b], 14, 1.5, 3, 0.09, 1.0);
    } else {
      sfx.moo();
      burst(h.x, 1.1, h.z, [0xffd93b, 0xffffff], 8, 1.2, 3, 0.1, 0.8);
    }
  } else if (FLY.has(kind)) {
    if (kind === 'dusted') {
      h.vx = lane.dir * 5; h.vy = 7; h.vz = rand(-1, 1);
      sfx.launch();
      burst(h.x, 0.7, h.z, [0xf3f0d0, 0xdff5c8, 0xffffff], 18, 2, 2, 0.2, 1.0);
    } else {
      h.vx = lane.dir * 7; h.vy = 11; h.vz = rand(-1.5, 1.5);
      sfx.launch();
      burst(h.x, 0.3, h.z, [0xc89a6a, 0xa87a4a], 12, 2, 3, 0.15, 0.7);
    }
  } else if (kind === 'splash' || kind === 'swept') {
    sfx.splash();
    burst(h.x, 0, h.z, [0xffffff, 0xbfe9ff, 0x56c3ee], 18, 1.8, 5, 0.12, 0.7);
  } else if (kind === 'night') {        // the sun went down: turn round, yawn, lie down for the night
    h.faceTarget = Math.PI + 0.36;
    if (h === game.crew.find(o => o.death === 'night')) sfx.lullaby();
  }
  game.lastDeath = h;
  if (GUEST) { if (!h.remote && kind !== 'night') h.back = RESPAWN_T; return; }   // the host's screen ends the round
  if (coop() && kind !== 'night' && game.crew.some(o => o.alive && !o.parked)) {   // friends still going: back in a moment
    if (h.remote) return;   // their own device drops them back in
    h.back = RESPAWN_T;
    tellHopper(h);
    return;
  }
  if (game.state === 'dead') return;   // the round is already ending
  if (sushi.life && kind !== 'night' && game.state === 'play') {   // the Second-Chance Roll: everyone's down, so back up we get
    sushi.life = false;
    sushi.rise = true;
    for (const o of game.crew) if (!o.remote && !o.alive) o.back = 1.5;
    return;
  }
  game.state = 'dead';
  for (const o of game.crew) o.back = 0;
  if (game.score > game.top) { game.top = game.score; store.set('bl-top', game.top); game.record = true; }
  setTimeout(gameOver, kind === 'night' ? 1800 : 1100);
}

// Back onto the road beside the hindmost teammate who's still going: the nearest
// grass row at or behind them that's on screen, in the closest open column.
function respawn(h) {
  const team = game.crew.filter(o => o !== h && o.alive && !o.parked);
  if (!team.length && sushi.rise && game.state === 'play') { sushiRise(h); return; }
  if (!team.length || game.state !== 'play') { h.back = 0.5; return; }
  const anchor = team.reduce((a, b) => (b.r < a.r ? b : a));
  if (!laneAt(anchor.r)) { sushiRise(h); return; }   // they're so far behind that this screen's dropped those rows (a dash can do that): land near where we are
  const cols = Array.from({ length: COLS * 2 + 1 }, (_, i) => i - COLS).sort((a, b) => Math.abs(a - anchor.x) - Math.abs(b - anchor.x));
  for (let r = anchor.r; r >= anchor.r - 8; r--) {
    const lane = laneAt(r);
    if (!lane || (!anchor.remote && belowScreen(anchor.x, -r, camOf(anchor)))) break;
    if (lane.type !== 'grass' && lane.type !== 'forest') continue;
    const x = cols.find(c => !lane.blocked.has(c) && !game.crew.some(o => o !== h && o.alive && o.r === r && Math.round(o.x) === c));
    if (x == null) continue;
    freshHopper(h, h.hero, x, r);
    h.active = true;
    h.hop = { fx: x, fz: -r, fy: 2.4, tx: x, tz: -r, ty: LANE_Y[lane.type], t: 0, fromR: r, toR: r, h: 0 };   // drops in from above
    burst(x, 1.2, -r, [0xffd23f, 0xffffff, MARK_COLORS[h.col ?? h.slot] || 0xff8fc8], 14, 1.5, 3, 0.09, 0.7);
    sfx.place();
    tellHopper(h);
    roadSend({ t: 'rb', k: h.key, x, r });
    return;
  }
  h.back = 0.5;   // nowhere safe just now: try again shortly
}

function updatePlayer(dt) {
  for (const h of [...game.crew]) updateHopper(h, dt);
}
function updateHopper(h, dt) {
  if (h.parked) return;
  const { group, inner, tails } = h.model;
  if (h.safe) {   // untouchable: blinking
    const on = h.safe > game.time;
    group.visible = !on || Math.sin(game.time * 30) > 0;
    if (!on) h.safe = 0;
  }

  if (h.alive) {
    if (h.hop) {
      const hp = h.hop;
      hp.t += dt / (hp.len || HOP_T);
      const t = Math.min(1, hp.t);
      h.x = lerp(hp.fx, hp.tx, t);
      h.z = lerp(hp.fz, hp.tz, t);
      h.y = lerp(hp.fy, hp.ty, t) + Math.pow(Math.sin(Math.PI * t), 0.6) * hp.h;   // a floaty, flat-topped arc
      if (hp.t >= 1) land(h);
    } else if (h.log) {
      const lane = laneAt(h.r);
      if (!(game.stopT > 0)) h.x += lane.dir * lane.speed * dt;
      h.y = LANE_Y.water + h.log.mesh.position.y - h.log.y;
      if (Math.abs(h.x) > COLS + 1.1 && !h.remote) die('swept', null, lane, h);
    }
    // In Co-Op Hop a hopper nobody has moved yet sits the round out once the team leaves it behind.
    if (coop() && !h.remote && !h.active && !h.hop && game.state === 'play' && belowScreen(h.x, h.z, camOf(h))) {
      h.parked = true;
      group.visible = false;
      roadSend({ t: 'rp', k: h.key });
      return;
    }
  } else if (!h.remote && h.back > 0 && (h.back -= dt) <= 0) {
    respawn(h);
    if (h.alive) return;
  }

  // collisions with traffic
  if (h.alive && !h.remote && game.state === 'play' && !h.safe && !(game.stopT > 0)) {
    const row = h.hop ? (h.hop.t > 0.5 ? h.hop.toR : h.hop.fromR) : h.r;
    const lane = laneAt(row);
    if (lane && (lane.movers.length && lane.type !== 'water')) {
      for (const m of lane.movers) {
        if (!m.active) continue;
        if (Math.abs(m.x - h.x) < m.len / 2 + 0.2) {
          if (h.hop) { h.x = Math.round(h.hop.t > 0.5 ? h.hop.tx : h.hop.fx); h.z = -row; }
          h.r = row;
          die(HIT_BY[m.kind] || 'squash', m, lane, h);
          break;
        }
      }
    }
  }

  // death animations
  if (!h.alive) {
    h.deathT += dt;
    const t = h.deathT;
    if (FLY.has(h.death)) {
      h.vy -= 22 * dt;
      h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt;
      inner.rotation.x += 13 * dt;
      inner.rotation.z += 7 * dt;
    } else if (KNOCK.has(h.death)) {
      inner.rotation.z = lerp(inner.rotation.z, -h.vx * Math.PI / 2, Math.min(1, dt * 14));
      if (t < 0.35) h.x += h.vx * 2.5 * dt;
    } else if (h.death === 'splash' || h.death === 'swept') {
      h.y = lerp(h.y, -1.3, Math.min(1, dt * 4));
    } else if (h.death === 'night' && t > 0.5) {
      inner.rotation.x = lerp(inner.rotation.x, 1.35, Math.min(1, dt * 3));   // settles onto her back
    }
    if (h.back > 0 && t > 1.2) group.visible = Math.floor(t * 8) % 2 === 0;   // blinks while waiting to drop back in
  }

  // squash & stretch, facing, pigtail bounce
  // The hop: crouch while held, stretch tall and lean into the hop on take-off,
  // tuck into a squash coming down, then settle with a jelly wobble.
  if (!FLAT.has(h.death)) {
    const flying = h.alive && h.hop && !h.hop.bump, k = flying ? Math.min(1, h.hop.t) : 0;
    if (flying) h.sy = 1 + 0.16 * Math.cos(Math.PI * k);                       // 1.16 at take-off -> 0.84 at touch-down
    else if (h.alive && h.held) h.sy = lerp(h.sy, 0.78, Math.min(1, dt * 25));  // wind-up crouch
    else if (h.alive) { h.jelly += dt; h.sy = 1 - 0.17 * Math.exp(-h.jelly * 7) * Math.cos(h.jelly * 26); }
    else h.sy = lerp(h.sy, 1, Math.min(1, dt * 25));
    inner.scale.set(1 + (1 - h.sy) * 0.55, h.sy, 1 + (1 - h.sy) * 0.55);
    if (h.alive) inner.rotation.x = flying ? -0.34 * Math.sin(Math.PI * k) : lerp(inner.rotation.x, 0, Math.min(1, dt * 14));
  }
  let da = h.faceTarget - h.face;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  h.face += da * Math.min(1, dt * 20);
  h.tailVel += (-70 * h.tailAng - 7 * h.tailVel) * dt;
  h.tailAng += h.tailVel * dt;
  const idle = Math.sin(game.time * 3 + h.slot) * 0.04;
  for (const t of tails) {
    t.rotation[t.userData.axis || 'z'] = t.userData.side * (h.tailAng * 0.12 + idle);
    if (t.userData.boing) t.scale.y = 1 + h.tailAng * 0.3 + idle;   // Catstar's spring
  }
  if (h.mark) { h.mark.position.y = 1.62 + Math.sin(game.time * 4 + h.slot) * 0.05; h.mark.rotation.y += dt * 2; }

  group.position.set(h.x, h.y, h.z);
  group.rotation.y = h.face;
}
// Where the road camera looks: the hopper alone, or in Co-Op Hop the hindmost of
// the team still going (so nobody is left behind), centred on everyone across.
function roadFocus() {
  if (localCrew().length < 2) return P;
  const going = localCrew().filter(h => h.alive && !h.parked);
  const movers = going.filter(h => h.active);
  const set = movers.length ? movers : going;
  if (!set.length) return { x: game.camX, z: game.camZ + roadView().lead, alive: false };
  const hind = set.reduce((a, b) => (b.z > a.z ? b : a));
  return { x: set.reduce((s, h) => s + h.x, 0) / set.length, z: hind.z, alive: true };
}
const crewNear = (r, x, dr, dx) => game.crew.some(h => h.alive && !h.parked && Math.abs(r - h.r) < dr && (x == null || Math.abs(x - h.x) < dx));

// ---------- camera ----------
//   The road:  a perspective camera just behind the hopper, about 20 degrees down,
//              with sky above the fields and distant lanes fading into it.
//   The farm:  orthographic, about 36 degrees down, from behind and to the right.
// lead = how far ahead of the hopper the camera looks; ahead/behind = rows kept loaded.
const ROAD_VIEW = { id: 'behind', ortho: false, off: new THREE.Vector3(0, 3.2, 8.4), lead: 5, ahead: 32, behind: 16, shadow: 26, lookY: 0.3 };
const FARM_VIEW = { id: 'classic', ortho: true, off: CAM_OFF, lead: 4, ahead: AHEAD, behind: BEHIND, shadow: 24 };
const roadView = () => ROAD_VIEW;
const activeView = () => game.where === 'road' ? roadView() : FARM_VIEW;
const fog = new THREE.Fog(0xa8dcff, 22, 40);
const skyCol = new THREE.Color(0xa8dcff);
function useCamera(c) {
  if (camera === c) return;
  camera = c;
  const persp = !!c.isPerspectiveCamera, u = postMat.uniforms;
  u.persp.value = persp ? 1 : 0;
  u.cnear.value = c.near;
  u.cfar.value = c.far;
  u.depthRange.value = c.far - c.near;
  scene.fog = persp ? fog : null;
  scene.background = persp ? skyCol : GROUND_BG;
}
function orthoHalf(a) {   // how much of the world an orthographic view of aspect a shows
  let halfW, halfH;
  if (a < 1) { halfW = 4.3; halfH = halfW / a; }
  else { halfH = 6.2; halfW = Math.min(halfH * a, 11); halfH = halfW / a; }
  return [halfW, halfH];
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight, a = w / h;
  renderer.setSize(w, h, false);
  resizeCel();
  const [halfW, halfH] = orthoHalf(a);
  Object.assign(orthoCam, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
  orthoCam.updateProjectionMatrix();
  perspCam.aspect = a;
  perspCam.fov = a < 1 ? 78 : 52;   // tall phone screens need a wider lens to see the lanes ahead
  perspCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

const _t = new THREE.Vector3(), _look = new THREE.Vector3(), _off = new THREE.Vector3();
// ---------- split screen (Co-Op Hop, two players) ----------
// Settings > Co-Op screen > Split gives two players a half each (side by side on a
// wide screen, one above the other on a tall one), each camera following its own
// hopper. With three or more, or if one hopper sits the round out, the team shares one view.
let splitPref = store.get('bl-split', true);   // two players on one screen: each their own half, unless Settings says Shared
const splitActive = () => splitPref && game.where === 'road' && localCrew().length === 2 && localCrew().every(h => !h.parked && h.model);
const _sz = new THREE.Vector2();
function splitRects() {   // drawing-buffer pixels: the first hopper (the TV's) on the left or top
  const { x: W, y: H } = renderer.getDrawingBufferSize(_sz);
  return W >= H ? [[0, 0, W >> 1, H], [W >> 1, 0, W - (W >> 1), H]] : [[0, H >> 1, W, H - (H >> 1)], [0, 0, W, H >> 1]];
}
function splitViews() {
  if (!splitActive() || !localCrew().every(h => h.cam)) return null;
  const rects = splitRects();
  return localCrew().map((h, i) => ({ cam: h.cam.c, rect: rects[i], x: h.cam.x, z: h.cam.z }));
}
function aimSun(x, z) {   // shadows are drawn around whichever half is being drawn
  sun.position.set(x, 0, z).add(SUN_OFF);
  sun.target.position.set(x, 0, z);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
}
function splitCam(h, V) {
  const c = h.cam ||= {};
  if (!c.c || !!c.c.isOrthographicCamera !== !!V.ortho) {
    c.c = (V.ortho ? orthoCam : perspCam).clone();
    c.x = h.x;
    c.z = h.z - V.lead;
    c.size = '';
  }
  const wide = window.innerWidth >= window.innerHeight;
  const w = window.innerWidth / (wide ? 2 : 1), ht = window.innerHeight / (wide ? 1 : 2), key = w + 'x' + ht;
  if (c.size !== key) {   // a lens for half the screen
    c.size = key;
    const a = w / ht;
    if (c.c.isPerspectiveCamera) { c.c.aspect = a; c.c.fov = a < 1 ? 78 : 52; }
    else { const [hw, hh] = orthoHalf(a); Object.assign(c.c, { left: -hw, right: hw, top: hh, bottom: -hh }); }
    c.c.updateProjectionMatrix();
  }
  return c;
}
function updateSplit(dt, V) {
  for (const h of localCrew()) {
    const c = splitCam(h, V), going = h.alive && !h.parked;
    const desired = h.z - V.lead;
    if (going && (desired < c.z || !V.ortho)) c.z += (desired - c.z) * Math.min(1, dt * 5);
    const follow = V.ortho ? clamp(h.x, -2.5, 2.5) * 0.6 : h.x;
    if (going) c.x += (follow - c.x) * Math.min(1, dt * (V.ortho ? 3 : 6));
    _t.set(c.x, 0, c.z);
    c.c.position.copy(_t).add(V.off);
    _look.copy(_t);
    _look.y = V.lookY || 0;
    c.c.lookAt(_look);
    if (game.shake > 0.002) {
      c.c.position.x += (Math.random() - 0.5) * game.shake * 0.18;
      c.c.position.y += (Math.random() - 0.5) * game.shake * 0.18;
    }
    c.c.updateMatrixWorld();
  }
  if (game.shake > 0.002) game.shake *= Math.exp(-dt * 5);
  useCamera(localCrew()[0].cam.c);
  game.camX = localCrew()[0].cam.x;
  game.camZ = Math.max(...localCrew().map(h => h.cam.z));   // the hindmost half, for anything that reads one camera
  setShadowSpan(V.shadow);
}
let splitShown = '';
function markSplit() {   // the ink line between the halves
  const on = splitActive(), tall = window.innerWidth < window.innerHeight, key = on ? (tall ? 'v' : 'h') : '';
  if (key === splitShown) return;
  splitShown = key;
  document.body.classList.toggle('split', on);
  document.body.classList.toggle('splitV', on && tall);
}

let fishCamHook = null;   // fishing's own camera (set up with the fishing, further down)
function updateCamera(dt) {
  if (game.where === 'farm' && (loungeCamHook(dt) || jamCamHook(dt) || fishCamHook?.(dt) || swingCamHook(dt))) return;
  if (game.where === 'road') skyClouds(dt, camera.position.x, camera.position.z);   // the hopping game's sky has clouds too
  else clouds.visible = false;                                                       // the farm from above has no sky
  const V = activeView();
  markSplit();
  if (splitActive()) return updateSplit(dt, V);
  useCamera(V.ortho ? orthoCam : perspCam);
  if (game.where === 'farm') trackPlayers(dt);
  const zoom = game.where === 'farm' ? farmCam.zoom * farmCam.fit : 1;
  if (orthoCam.zoom !== zoom) { orthoCam.zoom = zoom; orthoCam.updateProjectionMatrix(); }
  if (game.where === 'farm') {   // the farm: framed, but you can drag and zoom to look around; zoomed right out, the whole farm sits in the middle
    const out = clamp((FARM_ZOOM0 - farmCam.zoom) / (FARM_ZOOM0 - FARM_ZOOM[0]), 0, 1);
    _t.set(lerp(farmCam.x, viewMid(), out * out), 0, FARM_Z - 1.4 + lerp(farmCam.z, viewMidZ(), out * out));
  }
  else {
    const F = roadFocus();
    const desired = F.z - V.lead;
    // Classic and Low only ever move forward; Behind follows the hopper both ways, like a third-person camera.
    if (F.alive && (desired < game.camZ || !V.ortho)) game.camZ += (desired - game.camZ) * Math.min(1, dt * 5);
    // Classic and Low drift gently with the hopper; Behind keeps the hopper centred.
    const follow = V.ortho ? clamp(F.x, -2.5, 2.5) * 0.6 : F.x;
    if (F.alive) game.camX += (follow - game.camX) * Math.min(1, dt * (V.ortho ? 3 : 6));
    _t.set(game.camX, 0, game.camZ);
  }
  // Co-Op Hop's Behind camera sits further back and higher, so the whole team fits.
  const pull = game.where === 'road' && localCrew().length > 1 && !V.ortho ? 1.45 : 1;
  camera.position.copy(_t).add(_off.copy(V.off).multiplyScalar(pull));
  _look.copy(_t);
  _look.y = V.lookY || 0;
  camera.lookAt(_look);
  if (game.shake > 0.002) {             // the ground rumbles when bulls are about to charge
    camera.position.x += (Math.random() - 0.5) * game.shake * 0.18;
    camera.position.y += (Math.random() - 0.5) * game.shake * 0.18;
    game.shake *= Math.exp(-dt * 5);
  }
  sun.position.copy(_t).add(SUN_OFF);
  sun.target.position.copy(_t);
  setShadowSpan(V.shadow);
  camera.updateMatrixWorld();
}

function ensureLanes() {
  const V = activeView();
  const rows = splitActive() && localCrew().every(h => h.cam) ? localCrew().map(h => Math.round(-h.cam.z)) : [Math.round(-game.camZ)];
  while (genRow <= Math.max(...rows) + V.ahead) addLane(genRow++);
  for (const lane of [...lanes.values()]) if (lane.r < Math.min(...rows) - V.behind) removeLane(lane);
}

// ---------- Betty Lou's farm: the hub between rounds ----------
// Built far behind the road (z = FARM_Z) in the same scene, so the same camera,
// lights and ink outlines draw it. While you're at the farm the road is paused.
const FARM_Z = 160;
// The farm has its own day, ten minutes long: sunrise, a long bright day, a golden
// sunset, a lavender dusk and about three minutes of moonlit night. It runs off the
// clock, so friends on the same farm see the same sky. Torches around the pond and
// along the house path light up from dusk, fireflies come out, and a soft glow
// stays around the players' hoppers so nobody gets lost in the dark.
const FARM_DAY = 600;
let farmTimeAt = null;   // tests: hold the farm at one time of day (0..1)
const farmClock = () => farmTimeAt ?? ((Date.now() / 1000) % FARM_DAY) / FARM_DAY;
// [time of day, daylight] keyframes; 0 is just before sunrise.
const FARM_SKY = [[0, 0.12], [0.05, 0.7], [0.14, 0.95], [0.3, 1], [0.48, 0.85], [0.56, 0.42], [0.62, 0.16], [0.67, 0], [0.94, 0], [1, 0.12]];
function farmLight(k = farmClock()) {
  let i = 0;
  while (i < FARM_SKY.length - 2 && k > FARM_SKY[i + 1][0]) i++;
  const [ka, la] = FARM_SKY[i], [kb, lb] = FARM_SKY[i + 1], t = clamp((k - ka) / (kb - ka), 0, 1);
  return lerp(la, lb, t * t * (3 - 2 * t));
}
function farmSunX(k = farmClock()) {   // east to west through the day (0 to 0.73 after dawn), back again by moon
  const d = (k + 0.06) % 1;
  return d < 0.73 ? lerp(-9, 9, d / 0.73) : lerp(9, -9, (d - 0.73) / 0.27);
}

// ---------- night lights ----------
// Anything that lights up the dark: a torch's flame, a firefly, a player's hopper.
// Each frame the brightest few are placed on the screen for the outline pass.
const lamps = [];   // { o: Object3D, r: radius of light on the ground, s: strength, torch }
const FLAME_GEO = new THREE.ConeGeometry(0.11, 0.34, 8);
const FLAME_MAT = new THREE.MeshBasicMaterial({ color: 0xffd25a });
const EMBER_MAT = new THREE.MeshBasicMaterial({ color: 0xff6a2a });
// A bamboo garden torch with a little flame, in a piece's own space.
function torch(g, x, z, h = 0.85) {
  const v = new VB(0.6);
  v.cyl(0.03, 0.04, h, x, h / 2, z, 0xc79a52);                    // bamboo
  for (const y of [0.3, 0.62]) v.cyl(0.042, 0.042, 0.025, x, y * h, z, 0x8a6236);
  v.cyl(0.08, 0.045, 0.13, x, h + 0.04, z, 0x5a3a24);             // the cup
  g.add(v.mesh());
  const f = new THREE.Group();
  f.position.set(x, h + 0.24, z);
  const outer = new THREE.Mesh(FLAME_GEO, FLAME_MAT), inner = new THREE.Mesh(FLAME_GEO, EMBER_MAT);
  inner.scale.setScalar(0.55);
  inner.position.y = -0.04;
  for (const m of [outer, inner]) { m.layers.set(GLOW_LAYER); f.add(m); }
  f.userData.flame = true;
  g.add(f);
  lamps.push({ o: f, r: 2.4, s: 1, torch: true, ph: Math.random() * 6 });
  lamps.push({ o: f, r: 0.32, s: 1.2, torch: true, flame: true, ph: Math.random() * 6 });   // and the flame's own glow
}
const TORCH_AT = [1.75, 3.55, 4.75, 5.95];   // around the pond (radians), clear of the dock and the reeds
function inScene(o) { while (o) { if (o === scene) return true; o = o.parent; } return false; }
const nightK = () => clamp((0.4 - game.light) / 0.32, 0, 1);
const _lp = new THREE.Vector3(), _lq = new THREE.Vector3();
function placeLamps(views) {
  const U = postMat.uniforms, k = game.where === 'farm' && game.state === 'farm' ? nightK() : 0;
  U.lampK.value = k;
  U.lampN.value = 0;
  for (let i = lamps.length - 1; i >= 0; i--) if (!inScene(lamps[i].o)) lamps.splice(i, 1);   // its piece was rebuilt or moved
  if (!k) return;
  // the players' own hoppers glow a little, and so do a few fireflies
  const list = [];
  const close = camera.isPerspectiveCamera;   // the fishing camera, right beside them: light their whole body
  for (const w of playerMarks().map(([w]) => w)) if (w && !w.hidden) list.push({ o: w.m.group, r: close ? 0.9 : 1.5, s: close ? 0.95 : 0.75, y: close ? 0.6 + (w.y || 0) : 0.35 });
  for (const m of farm.markers || []) if (m.visible) list.push({ o: m, r: 0.42, s: 1.3, w: 0, flame: true });   // the players' sunflowers glow, in their own colours
  for (const L of lamps) if (!L.flame) list.push(L);      // if there's ever too many: the pools of light first, the flames' own glow after
  for (const L of lamps) if (L.flame) list.push(L);
  for (const f of flies.slice(0, 4)) list.push({ o: f.m, r: 0.7, s: 0.5 * Math.min(1, f.m.scale.x * 12), y: 0, fly: true });
  const W = rtColor.width, H = rtColor.height;
  let n = 0;
  for (const v of views) {
    const cam = v ? v.cam : camera, [rx0, ry0, rw, rh] = v ? v.rect : [0, 0, W, H];
    const toUv = p => [(rx0 + (p.x * 0.5 + 0.5) * rw) / W, (ry0 + (p.y * 0.5 + 0.5) * rh) / H];
    for (const L of list) {
      if (n >= LAMP_MAX) break;
      L.o.getWorldPosition(_lp);
      if (!L.flame) _lp.y = L.y ?? 0.35;                    // light on the ground and on whoever stands there
      _lq.copy(_lp).project(cam);
      if (Math.abs(_lq.x) > 1.4 || Math.abs(_lq.y) > 1.4 || _lq.z > 1) continue;   // well off this view
      const [cx, cy] = toUv(_lq);
      let ex = 0, ey = 0;
      for (const [dx, dz] of [[L.r, 0], [0, L.r]]) {          // the ground circle's size on the screen
        const [ux, uy] = toUv(_lq.copy(_lp).add({ x: dx, y: 0, z: dz }).project(cam));
        ex = Math.max(ex, Math.abs(ux - cx)); ey = Math.max(ey, Math.abs(uy - cy));
      }
      if (L.fly && ex > 0.06) continue;                      // a firefly right by the camera: not a big blob of light
      U.lamps.value[n].set(cx, cy, ex + 0.001, L.flame ? ex * W / H + 0.001 : ey * 1.35 + 0.01);   // a little taller: it lights the hoppers standing in it
      U.lampS.value[n] = L.s * (L.torch ? 0.9 + 0.1 * Math.sin(game.time * 9 + L.ph) : 1);
      U.lampW.value[n] = L.w ?? 1;
      if (L.c) U.lampC.value[n].setRGB(...L.c); else U.lampC.value[n].setRGB(1, 0.96, 0.82);
      n++;
    }
  }
  U.lampN.value = n;
}
// Flames flicker once it's dark enough to light them; by day the torches stand unlit.
function updateTorches(t) {
  const k = nightK();
  for (const L of lamps) {
    if (!L.torch || L.flame) continue;
    L.o.visible = k > 0.02;
    const s = Math.min(1, k * 3);
    L.o.scale.set(s * (1 + Math.sin(t * 13 + L.ph) * 0.08), s * (1 + Math.sin(t * 9 + L.ph * 2) * 0.18), s);
  }
}
// What each Fish Pond level adds. Level n costs n sunflowers (1, 2, 3, ...).
// One thing at each level: a new look for the pond here, or a new kind of fish (their lvl, in FISH).
const POND_LOOKS = { lily: 3, dock: 7, ducks: 11, rim: 15, fountain: 19, frog: 23, lanterns: 26 }, POND_MAX = 29;
const pondNext = lvl => {   // what the next level brings
  const look = Object.keys(POND_LOOKS).find(k => POND_LOOKS[k] === lvl + 1), sp = FISH.find(f => f.lvl === lvl + 1);
  return look ? t('pondLook.' + look) : sp ? t('pondNewFish', { name: fishName(sp.id) }) : t('pondMax');
};
const pondCost = lvl => lvl + 1;

// Ponds from when each level unlocked several things: on to the level that keeps all of it.
if (!GUEST && !store.get('bl-pond-v2', false)) {
  const was = store.get('bl-pond', null);
  if (was !== null) store.set('bl-pond', [0, 5, 8, 12, 14, 17, 20, 22, 24, 26, 27, 28, 29][Math.min(was, 12)]);
  store.set('bl-pond-v2', true);
}
const farm = { group: new THREE.Group(), pieces: {}, fish: [], ducks: [], spray: 0, hero: null, level: store.get('bl-pond', 0) };
farm.group.position.set(0, 0, FARM_Z);
// The Bunkhouse: a staked-out plot until it's built, then a log cabin where new hoppers move in.
const BUNK_COST = 10;
farm.bunkBuilt = store.get('bl-bunk', false);
// The Jam Stage: a plot until it's built, then a little stage where your hopper plays the banjo.
const STAGE_COST = 1;
const LAND_COST = 500;
farm.stageBuilt = store.get('bl-stage', false);
// The Sushi Bar: a plot until it's built, then a modern little kitchen counter.
const SUSHI_COST = 50;
farm.sushiBuilt = store.get('bl-sushibar', false);
// The swing's upgrade, for Buddy Tokens: a porch swing with room for two.
const PORCH_COST = 10;
farm.porch = store.get('bl-porch', false);
scene.add(farm.group);
// Everything in the Farm Buildings menu (the Fish Pond has its own button). Each is
// built once; levels come later, so a finished one is level 1 for now.
const BUILDINGS = [
  { id: 'bunk', flag: 'bunkBuilt', name: 'bunkhouse', cost: BUNK_COST, draw: () => buildBunk(), open: () => openBunk() },
  { id: 'stage', flag: 'stageBuilt', name: 'jamStage', cost: STAGE_COST, draw: () => buildStage(), open: () => farm.stageBuilt ? openJam() : openStage() },
  { id: 'sushi', flag: 'sushiBuilt', name: 'sushiBar', cost: SUSHI_COST, draw: () => buildSushi(), open: () => openSushi() },
  { id: 'plot', flag: 'wide', name: 'moreLand', cost: LAND_COST, draw: () => drawPlotIcon(), open: () => openLand() },
];
const buildLevel = b => b.id === 'plot' ? FIELDS.filter(f => farm[f.flag]).length : farm[b.flag] ? 1 : 0;   // More Land: a level for each field bought

// ---------- the farm layout ----------
// The house, barn, pond, Bunkhouse, sunflower patch, mailbox and any decorations
// you buy are "pieces": each is its own group, moved and turned in Decorate mode
// and saved on the device. A piece's footprint is given in its own space, front
// (+z) toward the camera: `foot` must stay clear of other pieces and inside the
// fence; `block` (default: foot) is where the hoppers can't walk.
const FARM_BOUNDS = { x0: -7.2, x1: 7.2, z0: -11, z1: 7.2 };   // inside the fence and trees: twice the old farm's area
// More Land: three more fields, each as big as the farm was, bought one after another:
// the one to the right (east), then the one behind that (northeast), then the one behind
// the farm (northwest). The next one for sale lies past the trees inside a faint rope
// fence with its price (none shows until the field before it is bought); once bought the
// trees move round it and the countryside reaches further out that way.
const WIDE_X1 = 21.6, NORTH = 18.2, NORTH_Z0 = FARM_BOUNDS.z0 - NORTH;
const FIELDS = [   // plot: the rope fence round it while it's for sale
  { flag: 'wide', key: 'bl-wide', cost: LAND_COST, say: 'landPlan', plot: { x0: 11.6, x1: WIDE_X1 + 0.6, z0: -11.6, z1: 7.8 } },
  { flag: 'ne', key: 'bl-ne', cost: 1000, say: 'landPlanNE', plot: { x0: 6.6, x1: WIDE_X1 + 0.6, z0: NORTH_Z0 - 0.6, z1: -14.8 } },
  { flag: 'nw', key: 'bl-nw', cost: 2000, say: 'landPlanNW', plot: { x0: -7.8, x1: 2.7, z0: NORTH_Z0 - 0.6, z1: -14.8 } },
];
for (const f of FIELDS) farm[f.flag] = store.get(f.key, false);
const forSale = () => FIELDS.find(f => !farm[f.flag]);   // the next field, or none: they're all yours
// FARM_BOUNDS is the box round every field you own. With the northeast field but not the
// northwest one the farm is an L: the corner behind the first field is the "hole".
const HOLE = { x1: FARM_BOUNDS.x1, z1: FARM_BOUNDS.z0 };
const farmHole = () => farm.ne && !farm.nw;
const inHole = (x, z, m = 0) => farmHole() && x < HOLE.x1 + m && z < HOLE.z1 + m;
function fitBounds() {
  if (farm.wide) FARM_BOUNDS.x1 = WIDE_X1;
  if (farm.ne) FARM_BOUNDS.z0 = NORTH_Z0;
}
fitBounds();
const farmRects = () => { const B = FARM_BOUNDS; return farmHole() ? [{ ...B, z0: HOLE.z1 }, { ...B, x0: HOLE.x1 }] : [B]; };
const farmMid = () => (FARM_BOUNDS.x0 + FARM_BOUNDS.x1) / 2;
// Zoomed right out: the farm, and the field for sale too, in the middle (z: from where the view starts)
const viewMid = () => (FARM_BOUNDS.x0 + Math.max(FARM_BOUNDS.x1, forSale()?.plot.x1 ?? -Infinity)) / 2;
const viewMidZ = () => (Math.min(FARM_BOUNDS.z0, forSale()?.plot.z0 ?? Infinity) - HOLE.z1) / 2;
const GRID = 0.5;
const PIECES = {
  house: { build: buildHouse, foot: [-1.7, 1.7, -1.4, 4.2], block: [-1.7, 1.7, -1.4, 2.0], at: [-2.5, -7.5, 0] },
  barn: { build: buildBarn, foot: [-2.05, 1.6, -1.6, 1.95], at: [4, -8.5, 0] },
  pond: { build: g => { farm.pond = g; buildPond(); }, foot: [-2.8, 2.8, -2.1, 2.1], at: [2, 2, 0], pond: true },   // room for its biggest size
  bunk: { build: g => { farm.bunk = g; buildBunk(); }, foot: [-1.3, 1.3, -1.1, 1.45], block: [-1.3, 1.3, -1.1, 1.0], at: [0.5, -3.5, 0] },
  sushi: { build: g => { farm.sushi = g; buildSushi(); }, foot: [-1.7, 2.3, -1.25, 1.35], at: [4.9, -3.5, 0] },
  stage: {
    build: g => { farm.stage = g; buildStage(); return stageTick; }, at: [-4.5, -1.5, 0],
    get foot() { const k = stageK(); return [-1.3 * k, 1.3 * k, -1.0 * k, 1.25 * k]; },   // the Big Jam Stage takes more room
    get block() { const k = stageK(); return [-1.3 * k, 1.3 * k, -1.0 * k, 1.0 * k]; },
  },
  flowers: { build: buildFlowers, foot: [-0.75, 0.75, -0.75, 0.75], at: [-4.5, 2.5, 0] },
  mailbox: { build: buildMailbox, foot: [-0.35, 0.35, -0.35, 0.35], at: [-3, 6, 0] },
  noticeboard: { build: buildNoticeboard, foot: [-1.05, 1.05, -0.35, 0.35], at: [0, 6.85, 0] },   // always on the farm (new farms: mid front, by the fence): the season's poster
  scarecrow: { build: buildScarecrow, foot: [-0.75, 0.75, -0.45, 0.45], decor: true, price: 10, bg: '#fff1b8' },
  swing: { build: buildSwing, foot: [-1.1, 1.1, -0.9, 0.9], decor: true, price: 10, bg: '#d9f2ff', icon: 0.78 },   // icon: smaller in the shop, it's tall
  drums: { build: buildDrumKit, decor: true, onStage: true, price: 1, bg: '#ffd6ec' },   // sits on the Jam Stage, not in the yard
  disco: { build: buildDiscoBall, decor: true, onStage: true, price: 100, bg: '#e6dcff' },   // turns on top of the Jam Stage's sign
  bigstage: { build: buildBigStageIcon, decor: true, onStage: true, needsStage: true, price: 200, bg: '#ffe0b8' },   // the Jam Stage, a third bigger
  // Halloween
  pumpkins: { build: buildPumpkins, foot: [-0.7, 0.7, -0.5, 0.5], decor: true, price: 15, bg: '#ffd9b0' },
  tombstones: { build: buildTombstones, foot: [-0.6, 0.65, -0.45, 0.5], decor: true, price: 20, bg: '#e3dcf0' },
  cauldron: { build: buildCauldron, foot: [-0.5, 0.5, -0.5, 0.5], decor: true, price: 30, bg: '#d9f5d0' },
  ghost: { build: buildGhostDecor, foot: [-0.45, 0.45, -0.4, 0.4], decor: true, price: 40, bg: '#ece6ff' },
  spookytree: { build: buildSpookyTree, foot: [-0.75, 0.75, -0.4, 0.4], decor: true, price: 25, bg: '#e0d6f0', icon: 0.8 },
  // Lights for the dark. max: how many you can own
  tiki: { build: buildTiki, foot: [-0.25, 0.25, -0.25, 0.25], decor: true, price: 10, max: 10, bg: '#ffe3b0', icon: 0.85 },
  streetlamp: { build: buildStreetLamp, foot: [-0.25, 0.25, -0.25, 0.25], decor: true, price: 10, max: 10, bg: '#dbe6e0', icon: 0.68 },
  lantern: { build: buildLantern, foot: [-0.55, 0.55, -0.25, 0.25], decor: true, price: 10, max: 10, bg: '#f3e2c8', icon: 0.85 },
  campfire: { build: buildCampfire, foot: [-0.55, 0.55, -0.55, 0.55], decor: true, price: 50, max: 2, bg: '#ffd2b0' },
  // Winter Wonderland, traded for Candy Canes
  xmastree: { build: g => winter.buildXmasTree(g), foot: [-0.8, 0.8, -0.8, 0.95], decor: true, reward: true, icon: 0.8 },
  cabin: { build: g => winter.buildCabin(g), foot: [-1.5, 1.85, -1.2, 1.6], decor: true, reward: true, icon: 0.62 },
  rink: { build: g => winter.buildRink(g), foot: [-3.4, 3.4, -2.4, 3.05], block: [-3.15, 3.15, -2.15, 2.15], decor: true, reward: true, icon: 0.34 },
  // Earned, not bought (see Fishing Mastery). Hoppers can walk all over it: only the DJ's end is solid.
  dancesquare: { build: buildDanceSquare, foot: [-2.55, 2.55, -2.8, 2.25], block: [-1, 1, -2.7, -2.05], decor: true, reward: true },
};
// Each extra one of a max piece is a piece of its own ('tiki-2', 'tiki-3'...), saved and moved like any other.
for (const id of Object.keys(PIECES)) for (let i = 2; i <= (PIECES[id].max || 1); i++) PIECES[`${id}-${i}`] = { ...PIECES[id], copyOf: id };
const DECOR = Object.keys(PIECES).filter(id => PIECES[id].decor && !PIECES[id].copyOf && !PIECES[id].reward);
const ownedDecor = new Set(store.get('bl-decor', []).filter(id => PIECES[id]?.decor));
const decorCopies = id => [id, ...Array.from({ length: (PIECES[id].max || 1) - 1 }, (_, i) => `${id}-${i + 2}`)];
const nextCopy = id => decorCopies(id).find(c => !ownedDecor.has(c));   // the next one to buy; none left: you have them all
const savedLayout = store.get('bl-layout', {});
const snap = v => Math.round(v / GRID) * GRID;
// A footprint turned r quarter turns (three.js y rotation), as an x0, x1, z0, z1 box.
function turnRect([x0, x1, z0, z1], r) {
  return [[x0, x1, z0, z1], [z0, z1, -x1, -x0], [-x1, -x0, -z1, -z0], [-z1, -z0, x0, x1]][r & 3];
}
function worldRect(rect, x, z, r) {
  const [a, b, c, d] = turnRect(rect, r);
  return [a + x, b + x, c + z, d + z];
}
function placeOk(id, x, z, r) {
  const [a, b, c, d] = worldRect(PIECES[id].foot, x, z, r), B = FARM_BOUNDS;
  if (a < B.x0 || b > B.x1 || c < B.z0 || d > B.z1 || inHole(a, c)) return false;
  for (const p of Object.values(farm.pieces)) {
    if (p.id === id) continue;
    const [e, f, g, h] = worldRect(PIECES[p.id].foot, p.x, p.z, p.r);
    if (a < f && b > e && c < h && d > g) return false;
  }
  return true;
}
function findSpot(id, x, z, r) {   // the nearest clear grid spot to (x, z), rings outward
  for (let k = 0; k <= 36; k++) for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== k) continue;
    const px = snap(x) + i * GRID, pz = snap(z) + j * GRID;
    if (placeOk(id, px, pz, r)) return [px, pz];
  }
  return null;
}
function setPiece(p, x, z, r) {
  Object.assign(p, { x, z, r: r & 3 });
  p.group.position.x = x;
  p.group.position.z = z;
  p.group.rotation.y = p.r * Math.PI / 2;
}
function addPiece(id, near) {
  const p = { id, group: new THREE.Group() };
  farm.group.add(p.group);
  p.update = PIECES[id].build(p.group);   // a few pieces return a little animation
  const saved = savedLayout[id];
  let [x, z, r] = near || (saved ? [saved.x, saved.z, saved.r] : PIECES[id].at || [0, 0, 0]);   // (a decoration with no saved spot: the nearest free one to the middle)
  if (!placeOk(id, x, z, r)) [x, z] = findSpot(id, x, z, r) || [x, z];
  farm.pieces[id] = p;
  setPiece(p, x, z, r);
  return p;
}
function saveLayout() {
  const out = {};
  for (const p of Object.values(farm.pieces)) out[p.id] = { x: p.x, z: p.z, r: p.r };
  store.set('bl-layout', out);
}
const pieceToFarm = (p, lx, lz) => {   // a point in a piece's own space, in farm space
  const a = p.r * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
};

function buildFarm() {
  farm.scenery = new THREE.Group();
  farm.group.add(farm.scenery);
  buildScenery();
  for (const id of Object.keys(PIECES)) if (!PIECES[id].onStage && (!PIECES[id].decor || ownedDecor.has(id))) addPiece(id);
  snowPieces();
}
// Everything round the pieces: the ground, the fence along the front, the trees all
// round, and the countryside. Built again when the farm grows.
function buildScenery() {
  const g = farm.scenery;
  for (const c of [...g.children]) {
    g.remove(c);
    c.traverse(o => { o.geometry?.dispose(); if (o.userData.tag) { o.material.map.dispose(); o.material.dispose(); } });
  }
  const vb = new VB(0.45);
  const GRASS = 0x9bd85a, B = FARM_BOUNDS, [lx0, lx1] = landX(), mid = farmMid();
  const [lz0, lz1] = landZ();
  vb.rbox(lx1 - lx0 + 4, 1, lz1 - lz0 + 4, (lx0 + lx1) / 2, -0.51, (lz0 + lz1) / 2, GRASS, 0.3);    // the ground, big enough to zoom out over (the land grid lies on top)
  for (let i = 0; i < 80 * (B.x1 - B.x0) / 14.4 * (B.z1 - B.z0 + 6) / 24.2; i++) vb.cone(0.035, 0.11, rand(B.x0 - 4.8, B.x1 + 4.8), 0.045, rand(B.z0 - 3, 10), 0x7cc24a);  // tufts

  // fence along the front, trees all round
  const fz = B.z1 + 0.6, fx0 = Math.ceil(B.x0 - 0.6), fx1 = Math.floor(B.x1 + 0.6);
  for (let x = fx0; x <= fx1; x += 1) {
    vb.cyl(0.05, 0.06, 0.6, x, 0.3, fz, 0xf4ead8);
    vb.ball(0.06, 0.04, 0.06, x, 0.62, fz, 0xf4ead8);
  }
  for (const y of [0.25, 0.48]) vb.rbox(fx1 - fx0 + 0.2, 0.06, 0.05, (fx0 + fx1) / 2, y, fz, 0xf4ead8, 0.02);
  for (let x = B.x0 - 5.8; x <= B.x1 + 5.8; x += 1.3) for (const z of [B.z0 - 1.3, B.z0 - 2.9]) pick(ALL_TREES)(vb, x + rand(-0.3, 0.3), z + rand(-0.3, 0.3));
  for (let z = B.z0; z <= B.z1 + 1.5; z += 1.4) for (const d of [1.2, 2.5, 3.9]) for (const x of [B.x0 - d, B.x1 + d]) pick(ALL_TREES)(vb, x + rand(-0.3, 0.3), z + rand(-0.3, 0.3));
  if (farmHole()) {   // the L's inside corner: trees along both edges of the field still for sale
    for (let x = B.x0 - 5.8; x <= HOLE.x1 - 0.9; x += 1.3) for (const z of [HOLE.z1 - 1.3, HOLE.z1 - 2.9]) pick(ALL_TREES)(vb, x + rand(-0.3, 0.3), z + rand(-0.3, 0.3));
    for (let z = B.z0; z <= HOLE.z1 - 3.5; z += 1.4) for (const d of [1.2, 2.5, 3.9]) pick(ALL_TREES)(vb, HOLE.x1 - d + rand(-0.3, 0.3), z + rand(-0.3, 0.3));
  }
  bush(vb, B.x0 - 0.5, 3.4); bush(vb, B.x1 + 0.5, -1.6);
  const sale = forSale();
  if (sale) {   // the next field: a faint rope fence round it, and its price
    const P = sale.plot, posts = [];
    for (let x = P.x0; x <= P.x1 + 0.01; x += (P.x1 - P.x0) / 10) posts.push([x, P.z0], [x, P.z1]);
    for (let z = P.z0; z <= P.z1 + 0.01; z += (P.z1 - P.z0) / 12) posts.push([P.x0, z], [P.x1, z]);
    for (const [x, z] of posts) vb.cyl(0.025, 0.03, 0.3, x, 0.15, z, 0xe6dcc2);
    for (const z of [P.z0, P.z1]) vb.rbox(P.x1 - P.x0, 0.015, 0.015, (P.x0 + P.x1) / 2, 0.25, z, 0xd8ccb0, 0.005);
    for (const x of [P.x0, P.x1]) vb.rbox(0.015, 0.015, P.z1 - P.z0, x, 0.25, (P.z0 + P.z1) / 2, 0xd8ccb0, 0.005);
    costTag(g, sale.cost, (P.x0 + P.x1) / 2, 1.3, (P.z0 + P.z1) / 2);
  }
  g.add(vb.mesh());
  g.add(buildLand());
  if (snowyFarm()) snowOver(g, -Infinity, true);
}
const inPlot = (x, z) => { const P = forSale()?.plot; return !!P && x > P.x0 && x < P.x1 && z > P.z0 && z < P.z1; };
// For the Farm Buildings card: a little fenced field with a sign.
function drawPlotIcon() {
  const g = farm.plot, v = new VB(0.6);
  v.rbox(2.6, 0.08, 2.0, 0, 0.04, 0, 0x9bd85a, 0.06);
  for (let i = 0; i < 9; i++) v.cone(0.05, 0.16, -1 + (i % 3) * 1, 0.14, -0.6 + Math.floor(i / 3) * 0.6, 0x7cc24a);
  for (let i = 0; i <= 6; i++) for (const z of [-0.95, 0.95]) v.cyl(0.03, 0.035, 0.35, -1.25 + i * 2.5 / 6, 0.2, z, 0xe6dcc2);
  for (let i = 0; i <= 4; i++) for (const x of [-1.25, 1.25]) v.cyl(0.03, 0.035, 0.35, x, 0.2, -0.95 + i * 1.9 / 4, 0xe6dcc2);
  v.cyl(0.04, 0.04, 0.9, 0.5, 0.45, 0.3, 0x9c6b3c);                                // a sign with a sunflower on it
  v.rbox(0.7, 0.42, 0.06, 0.5, 0.95, 0.32, 0xfff1d8, 0.06);
  v.cyl(0.11, 0.11, 0.03, 0.5, 0.95, 0.36, 0xffcc1a, Math.PI / 2, 0, 0);
  v.cyl(0.05, 0.05, 0.035, 0.5, 0.95, 0.37, 0x7a4a1c, Math.PI / 2, 0, 0);
  g.add(v.mesh());
}
// The More Land panel: the price and a Buy button; once it's bought, just a happy note.
const landOpen = () => $('land').classList.contains('show');
function refreshLand() {
  const f = forSale();
  $('landSay').textContent = t(f ? f.say : 'landDone');
  $('landBuy').hidden = !f;
  if (!f) { $('landNeed').textContent = ''; return; }
  $('landCost').textContent = f.cost;
  $('landBuy').disabled = game.coins < f.cost;
  $('landNeed').textContent = needText(f.cost - game.coins);
}
function openLand() {
  if (GUEST || game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeStage();
  refreshLand();
  $('land').classList.add('show');
  game.picking = true;
}
// The Game Lounge, in the barn. Tap the barn and your hopper hops over to its door and
// goes in: a cosy room (a fire, string lights, a rug and shelves of games) where it sits
// down at the games table, with a little Hearth & Highlands board laid out on it. A card
// picks the game: Play opens Hearth & Highlands (Tucker's hex trading game) full screen in
// a frame, on the Tuko account it shares with Farm Hop; its ✕ comes back to the table, and
// the room's ✕ walks your hopper back out of the door.
// The room is built once, far off to the side of the farm where nothing else is, and only
// shown while you're inside. While the game's open the farm stops drawing and its sounds hush.
const LOUNGE_URL = 'https://www.tuckermills.com/highlands/';
const ROOM_AT = [-160, 0];   // farm space: well away from the farm and its countryside
const lounge = { on: false, room: null, model: null, t: 0, fire: [], table: null, asked: null };
const loungeOpen = () => $('lounge').classList.contains('show');
const barnDoor = () => { const p = farm.pieces.barn; return p && pieceToFarm(p, 0, 2.5); };
function fadeThrough(fn) {   // a quick dip to dark and back, for walking through the door
  const f = $('loungeFade');
  f.classList.add('on');
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.remove('on')); }, 280);
}
function openLounge() {   // tap the barn (or hop up to it and press X): over to the door, then in
  if (game.state !== 'farm' || lounge.on || decor.on) return;
  const me = walkerOf(myKey()), door = barnDoor();
  if (!me || !door) return;
  sfx.ensure();
  if (me.sit) standUp(me);
  if (me.groove) endGroove(me);
  if (me.skate) return;
  if (Math.hypot(me.x - door[0], me.z - door[1]) < 0.6) { enterLounge(); return; }
  hopToward(me.key, door[0], door[1]);
  me.loungeGo = true;
}
function loungeArrive() {   // on the farm, each frame: there yet? (or given up on the way: in you go regardless)
  const me = walkerOf(myKey());
  if (!me?.loungeGo || me.leap || me.goal) return;
  me.loungeGo = false;
  if (game.state === 'farm' && !decor.on && !anyPanel()) enterLounge();
}
function enterLounge() {
  const me = walkerOf(myKey());
  if (!me || lounge.on) return;
  closeHeroes(); closePond(); closeBunk(); closeStage(); closeLand();
  sfx.creak();   // the big door
  lounge.on = true;
  game.picking = true;
  fadeThrough(() => {
    if (!lounge.on) return;
    lounge.room ||= buildLoungeRoom();
    if (lounge.model) { lounge.room.remove(lounge.model.group); disposeHero(lounge.model); }
    lounge.model = (HEROES.find(h => h.id === me.id) || hero()).build();   // a copy of your hopper, sat at the table
    bendBody({ id: me.id, m: lounge.model }, true);
    const [sx, sy, sz] = lounge.room.userData.seat;
    lounge.model.group.position.set(sx, sy - (HIPS[me.id] ?? 0.22) * 1.3 + 0.02, sz);
    lounge.model.group.rotation.y = Math.PI;   // facing the table (and the camera beyond it)
    lounge.room.add(lounge.model.group);
    lounge.room.visible = true;
    lounge.t = 0;
    me.inside = true;
    hideWalker(me, true);
    document.body.classList.add('lounging');
    $('loungeRoom').hidden = false;
    lounge.asked = null;   // (a game may have started or ended since last time)
    lookUpTable();
    $('loungePlay').focus({ preventScroll: true });
  });
}
function leaveLounge(now = false) {   // back out of the door onto the farm
  if (!lounge.on) return;
  if (loungeOpen()) closeLounge();
  const out = () => {
    lounge.on = false;
    if (lounge.room) lounge.room.visible = false;
    if (lounge.model) { lounge.room.remove(lounge.model.group); disposeHero(lounge.model); lounge.model = null; }
    perspCam.fov = perspCam.aspect < 1 ? 78 : 52;
    perspCam.updateProjectionMatrix();
    document.body.classList.remove('lounging');
    $('loungeRoom').hidden = true;
    game.picking = anyPanel();
    const me = walkerOf(myKey()), door = barnDoor();
    if (!me) return;
    me.inside = false;
    hideWalker(me, false);
    if (door) {
      me.x = me.tx = door[0]; me.z = me.tz = door[1];
      farmCam.x = clamp(door[0], FARM_PAN.x0, FARM_PAN.x1);   // the view comes round to the barn door
      farmCam.z = clamp(door[1] + 1.4, FARM_PAN.z0, FARM_PAN.z1);
    }
    me.face = (farm.pieces.barn?.r || 0) * Math.PI / 2;   // facing out of the door
    me.hop = 0.4;
    me.wait = rand(1, 3);
  };
  if (now) out();
  else { sfx.creak(); fadeThrough(out); }
}
// The table's card. Signed in, Farm Hop looks up your Hearth & Highlands save on the
// Tuko account (the same person, so the same account): with a game going, the card says
// so and Continue takes you straight back to your seat. The seat goes over in the link's
// #seat=, which never leaves this device. Signed out, it says where to sign in.
const HL_ROOM = /^highlands-[A-HJKMNP-Z2-9]{6}$/, HL_SEAT = /^[A-Za-z0-9_-]{8,64}$/;
function showLoungeCard() {
  const tb = lounge.table, code = tb && tb.room.slice(10, 13) + '-' + tb.room.slice(13);
  $('loungeSay').textContent = tb ? t(tb.playing ? 'loungeHHGame' : 'loungeHHLobby', { code }) : t('loungeHH');
  $('loungePlay').textContent = t(tb ? 'loungeGo' : 'loungePlay');
  $('loungeOther').hidden = !tb;
  $('loungeSignIn').hidden = !account || !account.state.ready || !!account.state.user;
}
async function lookUpTable() {
  const u = account?.state.user;
  showLoungeCard();
  if (!u || lounge.asked === u.uid) return;
  lounge.asked = u.uid;
  try {
    const tb = (await account.peek('highlands'))?.table;
    lounge.table = tb && HL_ROOM.test(tb.room) && HL_SEAT.test(tb.pid || '') ? { room: tb.room, pid: tb.pid, playing: !!tb.playing } : null;
  } catch (e) { console.warn('lounge', e); lounge.asked = null; }
  if (lounge.on) showLoungeCard();
}
function playLounge(home = false) {   // Play (or Continue): Hearth & Highlands, full screen
  if (!lounge.on || loungeOpen()) return;
  sfx.ensure();
  const tb = !home && lounge.table;
  $('loungeFrame').classList.add('loading');   // (shows once it's drawn: "Heading inside…" till then)
  $('loungeFrame').src = tb ? LOUNGE_URL + '?room=' + tb.room + '&join=1#seat=' + tb.pid : LOUNGE_URL;
  $('lounge').classList.add('show');
  game.picking = true;
  sfx.hush(true);
}
function closeLounge() {   // the game's ✕: back to the table
  if (!loungeOpen()) return;
  $('lounge').classList.remove('show');
  $('loungeFrame').src = 'about:blank';
  game.picking = anyPanel() || lounge.on;
  sfx.hush(false);
  if (lounge.on) $('loungePlay').focus({ preventScroll: true });
}
// The room, in its own space: the floor at y = 0, the games table in the middle, the camera
// out front (+z) looking in. A dollhouse: three walls and beams, no ceiling or front wall,
// and the shell casts no shadows, so the sun lights the room from above.
function buildLoungeRoom() {
  const g = new THREE.Group(), shell = new VB(0.5), v = new VB(0.6);
  const WOOD = 0xc8915a, PLANK = 0xb07a4a, WALL = 0xa8693f, BEAM = 0x6e4a2e, INK = 0x3a2442;
  // floor, walls and beams
  shell.rbox(8.4, 0.2, 10, 0, -0.1, 1.6, WOOD, 0.04);                          // (deep and tall enough to fill a phone held upright)
  for (let z = -3.1; z < 6.5; z += 0.55) shell.rbox(8.3, 0.02, 0.03, 0, 0.005, z, PLANK, 0.01);
  shell.rbox(8.4, 7.5, 0.25, 0, 3.75, -3.4, WALL, 0.05);
  for (let y = 0.5; y < 7.4; y += 0.5) shell.rbox(8.3, 0.03, 0.05, 0, y, -3.27, 0x8f5734, 0.01);
  for (const x of [-4.1, 4.1]) {
    shell.rbox(0.25, 7.5, 6.4, x, 3.75, -0.2, 0xb87a4c, 0.05);
    for (let y = 0.5; y < 7.4; y += 0.5) shell.rbox(0.05, 0.03, 6.3, x - Math.sign(x) * 0.13, y, -0.2, 0x9a6440, 0.01);
  }
  for (const z of [-2.2, -0.6, 1.0]) shell.rbox(8.2, 0.26, 0.26, 0, 3.7, z, BEAM, 0.05);
  shell.rbox(0.26, 0.26, 6.2, -2.6, 3.95, -0.2, BEAM, 0.05);
  shell.rbox(0.26, 0.26, 6.2, 2.6, 3.95, -0.2, BEAM, 0.05);
  // a window on the back wall, looking out at the sky
  shell.rbox(1.5, 1.2, 0.08, 1.2, 2.35, -3.24, 0xbfe6ff, 0.04);
  shell.rbox(1.7, 0.12, 0.14, 1.2, 1.72, -3.2, 0xfff1d8, 0.03);
  shell.rbox(1.7, 0.12, 0.12, 1.2, 2.98, -3.2, 0xfff1d8, 0.03);
  for (const x of [0.43, 1.2, 1.97]) shell.rbox(0.09, 1.3, 0.12, x, 2.35, -3.2, 0xfff1d8, 0.03);
  shell.rbox(1.6, 0.08, 0.12, 1.2, 2.35, -3.2, 0xfff1d8, 0.03);
  const sm = shell.mesh();
  sm.castShadow = false;
  sm.receiveShadow = true;
  g.add(sm);

  // the fireplace, on the back wall at the left
  const FX = -2.3, FZ = -3.0;
  for (let i = 0; i < 9; i++) {   // a stone surround: two jambs and a lintel
    const side = i < 3 ? -1 : i < 6 ? 1 : 0, k = i % 3;
    if (side) v.rbox(0.42, 0.5, 0.5, FX + side * 0.72, 0.25 + k * 0.5, FZ, [0x9aa0a6, 0xb4babf, 0x878d94][(i + k) % 3], 0.1);
    else v.rbox(0.62, 0.36, 0.5, FX - 0.62 + k * 0.62, 1.7, FZ, [0xb4babf, 0x9aa0a6, 0xc4c0b8][k], 0.1);
  }
  v.rbox(2.1, 0.14, 0.7, FX, 1.95, FZ + 0.05, BEAM, 0.04);                    // the mantel
  v.rbox(1.0, 1.3, 0.3, FX, 0.7, FZ - 0.08, 0x2b1d33, 0.05);                   // the dark firebox
  v.rbox(1.5, 0.08, 0.6, FX, 0.04, FZ + 0.45, 0x878d94, 0.03);                 // the hearthstone
  for (const a of [-0.35, 0.35]) v.cyl(0.08, 0.08, 0.75, FX, 0.18, FZ + 0.12, 0x7a4a1c, Math.PI / 2, a, 0);   // crossed logs
  for (const [x, h, c] of [[-0.18, 0.42, 0xff8a2a], [0.02, 0.58, 0xffb02a], [0.2, 0.38, 0xff8a2a], [0.02, 0.32, 0xffe08a]]) v.cone(0.13, h, FX + x, 0.25 + h / 2, FZ + 0.15, c);
  v.cyl(0.12, 0.1, 0.3, FX - 0.6, 2.17, FZ + 0.05, 0xd8473a);                  // on the mantel: a pot, a clock and a candle
  v.rbox(0.3, 0.36, 0.16, FX, 2.2, FZ + 0.05, 0xfff1d8, 0.06);
  v.cyl(0.11, 0.11, 0.03, FX, 2.22, FZ + 0.14, 0x5bb4ff, Math.PI / 2, 0, 0);
  v.cyl(0.05, 0.05, 0.24, FX + 0.6, 2.14, FZ + 0.05, 0xfff8ec);
  // shelves of games on the right wall, near the back
  for (const y of [0.9, 1.65, 2.4]) v.rbox(0.42, 0.08, 1.9, 3.75, y, -1.9, BEAM, 0.03);
  const BOXES = [0xd8473a, 0x5bb4ff, 0xffcc1a, 0x6bd864, 0xb070ff, 0xff8fc8, 0xff8a2a];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
    const w = 0.34 + ((i * 3 + r) % 3) * 0.06, hh = 0.42 + ((i + r) % 2) * 0.1;
    v.rbox(0.32, hh, w, 3.72, 0.94 + r * 0.75 + hh / 2, -2.6 + i * 0.47, BOXES[(i * 2 + r) % BOXES.length], 0.03);
  }
  v.cyl(0.13, 0.1, 0.22, 3.72, 2.55, -1.0, 0xd8473a);                          // a plant up top
  for (let i = 0; i < 6; i++) v.ball(0.1, 0.16, 0.1, 3.72 + Math.cos(i) * 0.1, 2.75 + (i % 2) * 0.08, -1.0 + Math.sin(i) * 0.1, 0x5fbf4a);
  // a round rug, the games table and its chairs
  const ring = (r, c, y) => v.cyl(r, r, 0.02, 0, y, 0, c);
  ring(2.0, 0xd8473a, 0.01); ring(1.75, 0xfff1d8, 0.016); ring(1.5, 0x5f7fd8, 0.022); ring(1.25, 0xfff1d8, 0.028); ring(1.0, 0xd8473a, 0.034);
  v.cyl(1.05, 1.05, 0.12, 0, 0.8, 0, 0x9c6b3c);                                // the table top
  v.cyl(0.16, 0.2, 0.75, 0, 0.4, 0, 0x7a4a1c);
  v.cyl(0.5, 0.55, 0.08, 0, 0.04, 0, 0x7a4a1c);
  const chair = (x, z, a) => {   // a chair at (x, z), its back away from the table
    const c = Math.cos(a), sn = Math.sin(a), at = (u, w) => [x + u * c + w * sn, z - u * sn + w * c];
    v.rbox(0.6, 0.08, 0.6, x, 0.5, z, 0xb88a5a, 0.03, 0, a, 0);
    for (const [u, w] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) { const [px, pz] = at(u, w); v.cyl(0.04, 0.04, 0.5, px, 0.25, pz, 0x9a6f45); }
    const [bx, bz] = at(0, -0.28);
    v.rbox(0.6, 0.62, 0.08, bx, 0.86, bz, 0xb88a5a, 0.03, 0, a, 0);
    for (const u of [-0.15, 0.15]) { const [px, pz] = at(u, -0.28); v.rbox(0.05, 0.5, 0.09, px, 0.86, pz, 0x9a6f45, 0.02, 0, a, 0); }
  };
  chair(0, -1.45, 0);                    // yours, across the table, facing out
  chair(-1.45, 0.05, Math.PI / 2);
  chair(1.45, 0.05, -Math.PI / 2);
  v.rbox(0.62, 0.05, 0.5, -1.47, 0.57, 0.12, 0x5f7fd8, 0.03, 0, Math.PI / 2, 0.08);   // a blanket over one, in blue and cream
  v.rbox(0.62, 0.052, 0.1, -1.47, 0.575, 0.12, 0xfff1d8, 0.02, 0, Math.PI / 2, 0.08);
  // the little Hearth & Highlands board on the table: seven hex tiles, a few pieces and the dice
  const HEX = () => prim('hex6', () => new THREE.CylinderGeometry(1, 1, 1, 6));
  const TILES = [0x6bd864, 0xe8c45c, 0x5fa8ff, 0xa070e0, 0xc9473a, 0x3f8f2f, 0xe9d8a6];
  TILES.forEach((c, i) => {
    const a = i * Math.PI / 3 + Math.PI / 6, d = i === 6 ? 0 : 0.33;
    v.add(HEX(), c, Math.cos(a) * d, 0.885, Math.sin(a) * d, 0, Math.PI / 6, 0, 0.18, 0.05, 0.18);
  });
  v.add(HEX(), 0x5ccaf0, 0, 0.865, 0, 0, Math.PI / 6, 0, 0.62, 0.02, 0.62);   // the sea round the island
  for (const [x, z, c] of [[0.16, 0.1, 0xff5fa2], [-0.2, -0.16, 0x5bb4ff], [0.05, -0.3, 0xffcc1a]]) {   // little houses
    v.rbox(0.08, 0.06, 0.08, x, 0.94, z, c, 0.015);
    v.cone(0.07, 0.06, x, 1.0, z, c, 0, Math.PI / 4, 0);
  }
  for (const [x, z, r] of [[0.62, 0.42, 0.3], [0.76, 0.3, -0.4]]) v.rbox(0.11, 0.11, 0.11, x, 0.92, z, 0xffffff, 0.025, 0, r, 0);   // the dice
  for (let i = 0; i < 4; i++) v.rbox(0.16, 0.012, 0.22, -0.7 + i * 0.02, 0.87 + i * 0.012, 0.38, [0xe8c45c, 0x5fa8ff, 0xa070e0, 0x6bd864][i], 0.01, 0, 0.3, 0);   // a hand of cards
  // string lights along the front beam
  const bulbs = [];
  for (let i = 0; i < 13; i++) {
    const x = -3.6 + i * 0.6, y = 3.48 - Math.sin(i / 12 * Math.PI) * 0.25;
    v.ball(0.06, 0.08, 0.06, x, y, 1.0, [0xffe08a, 0xff8fc8, 0x9be0ff][i % 3]);
    bulbs.push([x, y - 0.02, 1.0]);
  }
  const m = v.mesh();
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  // their glow, always on in here (the farm's own lights only glow after dark)
  const glow = (x, y, z, color, size, o) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: o }));
    sp.position.set(x, y, z);
    sp.scale.setScalar(size);
    sp.layers.set(GLOW_LAYER);
    g.add(sp);
    return sp;
  };
  bulbs.forEach(([x, y, z], i) => glow(x, y, z, [0xffe08a, 0xff8fc8, 0x9be0ff][i % 3], 0.5, 0.75));
  lounge.fire = [glow(FX, 0.55, FZ + 0.3, 0xff8a2a, 1.9, 0.9), glow(FX, 0.45, FZ + 0.35, 0xffd23f, 1.0, 0.8)];
  glow(FX + 0.6, 2.33, FZ + 0.08, 0xffe08a, 0.45, 0.8);                      // the candle
  g.userData.seat = [0, 0.54, -1.42];                                          // the seat of your chair
  g.position.set(ROOM_AT[0], 0, ROOM_AT[1]);
  g.visible = false;
  farm.group.add(g);
  return g;
}
// Inside: a camera out front looking in over the table, drifting a little, and the fire flickers.
function loungeCamHook(dt) {
  if (!lounge.on || !lounge.room?.visible) return false;
  if (game.state !== 'farm') { leaveLounge(true); return false; }
  lounge.t += dt;
  const t = lounge.t, tall = perspCam.aspect < 1;
  useCamera(perspCam);
  const fov = tall ? 64 : 42;
  if (perspCam.fov !== fov) { perspCam.fov = fov; perspCam.updateProjectionMatrix(); }
  const bx = farm.group.position.x + ROOM_AT[0], bz = farm.group.position.z + ROOM_AT[1];
  const back = tall ? 5.6 : 5.2, up = tall ? 3.0 : 2.6, side = !tall && window.innerHeight <= 520 ? 1.4 : 0;   // a phone on its side: the table to the left of the card
  camera.position.set(bx + side + Math.sin(t * 0.21) * 0.35, up + Math.sin(t * 0.17) * 0.06, bz + back);
  camera.lookAt(swingCam.look.set(bx + side, tall ? 0.7 : 1.05, bz - 0.6));
  camera.updateMatrixWorld();
  for (const [i, f] of lounge.fire.entries()) {
    f.scale.setScalar((i ? 1.0 : 1.9) * (1 + Math.sin(t * 11 + i * 2) * 0.05 + Math.sin(t * 17.3 + i) * 0.04));
    f.material.opacity = (i ? 0.8 : 0.9) * (0.88 + Math.sin(t * 9.7 + i * 3) * 0.12);
  }
  sun.position.copy(swingCam.look).add(SUN_OFF);
  sun.target.position.copy(swingCam.look);
  setShadowSpan(FISH_SHADOW);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  return true;
}
function closeLand() {
  $('land').classList.remove('show');
  game.picking = anyPanel();
}
function buyLand() {
  const f = forSale();
  if (!f) return;
  if (game.coins < f.cost) { sfx.bump(); return; }
  game.coins -= f.cost;
  store.set('bl-coins', game.coins);
  farm[f.flag] = true;
  store.set(f.key, true);
  growFarm();
  sfx.upgrade();
  cheer((f.plot.x0 + f.plot.x1) / 2, (f.plot.z0 + f.plot.z1) / 2);
  hud();
  closeLand();
  Object.assign(farmCam, { x: farmMid(), z: viewMidZ(), zoom: FARM_ZOOM[0] });   // look out over the whole farm
}
function growFarm() {   // the bounds, the yard, how far the view goes, and the scenery
  fitBounds();
  Object.assign(YARD, { x1: FARM_BOUNDS.x1 - 0.3, z0: FARM_BOUNDS.z0 + 0.3 });
  FARM_ZONE.z0 = farmZoneZ0();
  FARM_PAN.z0 = farmPanZ0();
  buildScenery();
  settleWalkers();
}

// ---------- the land around the farm ----------
// Past the fence and the ring of trees: meadows of different grasses, ploughed
// fields, rolling hills, a river with a footbridge, a lake or two, little groves
// and rock gardens. It's all laid out from a seed made once for each farm, so every
// farm's countryside is its own (and a visiting friend sees the host's).
// Flat things are stacked a hair apart in height so they never flicker.
const LAND_KEY = 'bl-land';
const LAND = 30;                                                   // how far out it goes, front to back
// ...and side to side: a little further right once the farm is bigger, so it stays in the middle
const landX = () => [-LAND, LAND + 2 * farmMid()];
// ...and further back once the fields out back are for sale
const landZ = () => [-LAND - (farm.wide ? NORTH : 0), LAND];
const farmZoneZ0 = () => farm.wide ? -15.5 - NORTH : -15.5;
const FARM_ZONE = { x0: -12.8, x1: WIDE_X1 + 5.6, z0: farmZoneZ0(), z1: 8.8 };   // the farm, the fields for it, and their trees
const LDISC = () => prim('ldisc', () => new THREE.CylinderGeometry(1, 1, 0.1, 22));
// A hill: a bell turned on a lathe, easing out flat into the grass so it never has the
// steep sides that the ink pass would hatch.
const HILL = () => prim('hill', () => new THREE.LatheGeometry(Array.from({ length: 33 }, (_, i) => new THREE.Vector2(1 - i / 32, (1 - Math.cos(Math.PI * i / 32)) / 2)), 128));
const MEADOW = [0x7fc049, 0x86c64c, 0x8fd052, 0x9ccf5e, 0xa8e06a, 0xb2e27a];   // darkest to palest: the ground blends along it
const YARD_GREEN = 0x9bd85a;
const HILLS = [0x6fb440, 0x78bd45, 0x66a93c, 0x82c34a];
const STONES = [0x9aa0a6, 0xb4babf, 0x878d94, 0xc4c0b8];
const BLOOMS = [0xff6fae, 0xffd93b, 0xffffff, 0xb48cff, 0xff8a5c];
function landSeed() {
  let s = store.get(LAND_KEY, null);
  if (!Number.isInteger(s)) { s = (Math.random() * 2 ** 32) >>> 0; store.set(LAND_KEY, s); }
  return s >>> 0;
}
// A flat oval lying on the ground with its top at y, turned `turn` about the vertical.
const oval = (vb, rx, rz, x, z, y, col, turn = 0) => vb.add(LDISC(), col, x, y - 0.05, z, 0, turn, 0, rx, 1, rz);
const nearFarm = (x, z, r) => x + r > FARM_ZONE.x0 && x - r < FARM_ZONE.x1 && z + r > FARM_ZONE.z0 && z - r < FARM_ZONE.z1;
const inYard = (x, z, r) => x + r > FARM_BOUNDS.x0 - 0.6 && x - r < FARM_BOUNDS.x1 + 0.6 && z + r > FARM_BOUNDS.z0 - 0.6 && z - r < FARM_BOUNDS.z1 + 0.6;
function buildLand() {
  const vb = new VB(0.45), hills = new VB(0.45), was = rnd, [LX0, LX1] = landX(), [LZ0, LZ1] = landZ();
  rnd = seeded(landSeed());
  const used = [], wet = [];                                       // circles taken by things, and by water: [x, z, r]
  const hits = (list, x, z, r) => list.some(([ux, uz, ur]) => Math.hypot(ux - x, uz - z) < ur + r);
  const free = (x, z, r) => x - r > LX0 && x + r < LX1 && z - r > LZ0 && z + r < LZ1 && !nearFarm(x, z, r) && !hits(used, x, z, r);
  const spot = (r, zone = () => true) => {                        // somewhere clear for a circle of radius r
    for (let i = 0; i < 80; i++) {
      const x = rand(LX0, LX1), z = rand(LZ0, LZ1);
      if (free(x, z, r) && zone(x, z)) { used.push([x, z, r]); return [x, z]; }
    }
    return null;
  };

  // The river wanders right across the land in front of the farm, down one side, or behind it.
  const way = ri(0, 2), side = rnd() < 0.5 ? -1 : 1;
  const base = way === 0 ? rand(12, 14.5) : way === 1 ? -rand(15.8, 18) : -rand(19, 23) + LZ0 + LAND;   // (behind: past the fields out back; down the left side: the right is kept for the field next door)
  const amp = rand(0.7, 1.9), freq = rand(0.12, 0.2), ph = rand(0, 6.3), w = rand(0.85, 1.2);
  const along = t => { const o = base + (Math.sin(t * freq + ph) + Math.sin(t * freq * 2.3 + ph) * 0.3) * amp; return way === 1 ? [o, t] : [t, o]; };
  const [t0, t1] = way === 1 ? [LZ0, LZ1] : [LX0, LX1];
  for (let t = t0 - 2; t <= t1 + 2; t += 0.7) {
    const [x, z] = along(t);
    oval(vb, w + 0.45, w + 0.45, x, z, 0.03, 0xd9c48a);           // sandy banks
    oval(vb, w, w, x, z, 0.036, 0x5ccaf0);                         // water
    oval(vb, w * 0.45, w * 0.45, x, z, 0.04, 0x4ab4e4);            // the deeper middle
    used.push([x, z, w + 0.5]); wet.push([x, z, w + 0.5]);
  }
  for (let i = 0; i < 14; i++) {                                   // glints on the water
    const t = rand(t0, t1), [x, z] = along(t), [x2, z2] = along(t + 0.2);
    oval(vb, rand(0.35, 0.6), 0.1, x + rand(-0.3, 0.3), z + rand(-0.3, 0.3), 0.044, 0x8edcf6, -Math.atan2(z2 - z, x2 - x));
  }
  {                                                                // a footbridge somewhere along it
    const t = rand(-14, 14) + (way === 1 ? 0 : side * 4), [x, z] = along(t), [x2, z2] = along(t + 0.2);
    const a = -Math.atan2(z2 - z, x2 - x) + Math.PI / 2, len = 2 * w + 1.3, c = Math.cos(a), s = Math.sin(a);
    vb.rbox(len, 0.08, 0.85, x, 0.2, z, 0xb88a5a, 0.02, 0, a, 0);
    for (let k = -2; k <= 2; k++) vb.rbox(0.05, 0.02, 0.86, x + c * k * len / 5, 0.25, z - s * k * len / 5, 0x9a6f45, 0.01, 0, a, 0);   // plank lines
    for (const e of [-1, 1]) {
      const rx = x - s * e * 0.42, rz = z - c * e * 0.42;
      vb.rbox(len, 0.05, 0.05, rx, 0.52, rz, 0xf4ead8, 0.02, 0, a, 0);           // rails
      for (const k of [-1, 0, 1]) vb.cyl(0.04, 0.04, 0.36, rx + c * k * len * 0.45, 0.36, rz - s * k * len * 0.45, 0xf4ead8);
    }
  }

  // A lake or two, with reeds, lily pads and sometimes a little rowing boat.
  for (let n = ri(1, 2), i = 0; i < n; i++) {
    const rx = rand(2.6, 4.2), rz = rx * rand(0.6, 0.85), turn = rand(0, Math.PI);
    const at = spot(rx + 1);
    if (!at) continue;
    const [x, z] = at, c = Math.cos(turn), s = Math.sin(turn), on = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    wet.push([x, z, rx + 1]);
    oval(vb, rx + 0.45, rz + 0.45, x, z, 0.03, 0xd9c48a, turn);
    oval(vb, rx, rz, x, z, 0.036, 0x5ccaf0, turn);
    oval(vb, rx * 0.55, rz * 0.5, x, z, 0.04, 0x4ab4e4, turn);
    oval(vb, rx * 0.4, rz * 0.2, ...on(rx * 0.2, -rz * 0.3), 0.044, 0x8edcf6, turn);
    for (let k = 0; k < 5; k++) {                                  // reeds and cattails in a clump
      const a = rand(0, Math.PI * 2), [px, pz] = on(Math.cos(a) * rx, Math.sin(a) * rz);
      for (let j = 0; j < 3; j++) {
        const qx = px + rand(-0.25, 0.25), qz = pz + rand(-0.25, 0.25), h = rand(0.45, 0.7);
        vb.cyl(0.015, 0.015, h, qx, h / 2, qz, 0x4f8f30);
        vb.cap(0.03, 0.08, qx, h, qz, 0x7a4a1c);
      }
    }
    for (let k = 0; k < ri(3, 6); k++) {                           // lily pads, some in flower
      const a = rand(0, Math.PI * 2), d = rand(0.3, 0.75), [px, pz] = on(Math.cos(a) * rx * d, Math.sin(a) * rz * d);
      oval(vb, 0.26, 0.26, px, pz, 0.05 + k * 0.001, 0x3fae49);
      if (rnd() < 0.5) vb.ball(0.06, 0.05, 0.06, px + 0.06, 0.08, pz, 0xff8fc8);
    }
    if (rnd() < 0.5) {                                             // a rowing boat drifting
      const [bx, bz] = on(rand(-0.4, 0.4) * rx, rand(-0.4, 0.4) * rz), ba = rand(0, Math.PI);
      vb.ball(0.62, 0.2, 0.26, bx, 0.06, bz, 0xc9473a, 0, ba, 0);
      vb.ball(0.54, 0.12, 0.2, bx, 0.15, bz, 0x8a5a33, 0, ba, 0);
      vb.rbox(0.08, 0.04, 0.4, bx, 0.2, bz, 0xb88a5a, 0.01, 0, ba, 0);
    }
  }

  // Rolling hills, tallest out behind and to the sides; only low ones in front.
  for (let n = ri(4, 7), i = 0; i < n; i++) {
    const rx = rand(3.5, 7), rz = rx * rand(0.55, 0.8), turn = rand(0, Math.PI);
    const at = spot(rx * 0.85, (x, z) => z < 9 || rnd() < 0.3);
    if (!at) continue;
    const [x, z] = at, h = Math.min(z > 9 ? rand(0.7, 1.1) : rand(1.4, 2.6), rz * 0.3), y0 = -0.04;   // never so steep the camera sees a slope edge-on (the ink pass hatches it)
    const foot = new THREE.Color(pick(HILLS)), top = foot.clone().multiplyScalar(1.18), _k = new THREE.Color();
    hills.add(HILL(), (_x, y) => _k.copy(foot).lerp(top, clamp(y / h, 0, 1)), x, y0, z, 0, turn, 0, rx, h, rz);   // sunnier toward the top
    const c = Math.cos(turn), s = Math.sin(turn);
    for (let k = 0; k < ri(6, 14); k++) {                          // wildflowers up its sides
      const u = rand(-0.75, 0.75), v = rand(-0.75, 0.75);
      if (u * u + v * v > 0.6) continue;
      const fy = y0 + h * (1 + Math.cos(Math.PI * Math.hypot(u, v))) / 2;
      vb.ball(0.07, 0.04, 0.07, x + u * rx * c + v * rz * s, fy, z - u * rx * s + v * rz * c, pick(BLOOMS));
    }
  }

  // Ploughed fields: furrows, some sprouting, some golden with wheat.
  for (let n = ri(1, 3), i = 0; i < n; i++) {
    const fw = rand(4, 6.5), fd = rand(3, 4.5), at = spot(Math.hypot(fw, fd) / 2 + 0.4);
    if (!at) continue;
    const [x, z] = at, turn = rand(-0.4, 0.4), c = Math.cos(turn), s = Math.sin(turn), crop = ri(0, 2);
    vb.rbox(fw, 0.06, fd, x, 0.0, z, 0x9a6b3e, 0.03, 0, turn, 0);
    for (let r = -fd / 2 + 0.3; r < fd / 2 - 0.1; r += 0.45) {
      const rx = x + r * s, rz = z + r * c;
      vb.rbox(fw - 0.3, 0.06, 0.16, rx, 0.04, rz, 0x84592f, 0.03, 0, turn, 0);
      if (crop === 0) continue;                                    // bare earth, freshly ploughed
      for (let u = -fw / 2 + 0.35; u < fw / 2 - 0.2; u += 0.4) {
        const px = rx + u * c, pz = rz - u * s;
        if (crop === 1) vb.ball(0.1, 0.08, 0.1, px, 0.1, pz, pick([0x5cb83a, 0x68c444]));
        else vb.cone(0.07, 0.3, px, 0.2, pz, pick([0xe8c45c, 0xf0d070]));
      }
    }
  }

  // Little groves of trees.
  for (let n = ri(2, 4), i = 0; i < n; i++) {
    const at = spot(1.8);
    if (at) for (let k = 0; k < ri(3, 6); k++) pick(ALL_TREES)(vb, at[0] + rand(-1.4, 1.4), at[1] + rand(-1.4, 1.4));
  }

  // Rock gardens: a gravel bed with stones big and small, moss, succulents and flowers.
  for (let n = ri(5, 9), i = 0; i < n; i++) {
    const r = rand(1.2, 2), at = spot(r + 0.2);
    if (!at) continue;
    const [x, z] = at, turn = rand(0, Math.PI);
    oval(vb, r, r * 0.75, x, z, 0.026 + i * 0.0006, 0xe2dccb, turn);
    for (let k = 0; k < 14; k++) {                                 // a ring of edging pebbles
      const a = k / 14 * Math.PI * 2, px = Math.cos(a) * r, pz = Math.sin(a) * r * 0.75;
      vb.ball(0.1, 0.06, 0.09, x + px * Math.cos(turn) + pz * Math.sin(turn), 0.03, z - px * Math.sin(turn) + pz * Math.cos(turn), pick(STONES));
    }
    for (let k = 0; k < ri(3, 6); k++) {
      const s = rand(0.22, 0.6), px = x + rand(-0.5, 0.5) * r, pz = z + rand(-0.4, 0.4) * r;
      vb.ball(s, s * rand(0.5, 0.8), s * rand(0.7, 1), px, s * 0.2, pz, pick(STONES), 0, rand(0, 3), 0);
      if (rnd() < 0.5) vb.ball(s * 0.5, s * 0.2, s * 0.45, px - s * 0.2, s * 0.62, pz, 0x6fae4a);   // moss on top
    }
    for (let k = 0; k < ri(2, 4); k++) {                           // succulents
      const px = x + rand(-0.6, 0.6) * r, pz = z + rand(-0.45, 0.45) * r;
      for (let j = 0; j < 5; j++) vb.cone(0.06, 0.2, px, 0.08, pz, 0x7fc6a4, Math.cos(j * 1.26) * 0.6, 0, Math.sin(j * 1.26) * 0.6);
    }
    for (let k = 0; k < ri(3, 7); k++) {
      const px = x + rand(-0.7, 0.7) * r, pz = z + rand(-0.5, 0.5) * r;
      vb.cyl(0.012, 0.012, 0.14, px, 0.07, pz, 0x3f8f2f);
      vb.ball(0.06, 0.035, 0.06, px, 0.15, pz, pick(BLOOMS));
    }
  }

  // The ground itself: a fine grid tinted by gentle noise into meadows of different
  // grasses, fading in from the yard's own green past the fence.
  const p1 = rand(0, 6.3), p2 = rand(0, 6.3), p3 = rand(0, 6.3), B = FARM_BOUNDS, _g = new THREE.Color(), _h = new THREE.Color();
  const gw = LX1 - LX0 + 4, gd = LZ1 - LZ0 + 4, rects = farmRects(), nd = Math.round(132 * gd / (2 * LAND + 4));
  vb.add(prim('landGrid' + gw + 'x' + gd, () => new THREE.PlaneGeometry(gw, gd, Math.round(nd * gw / gd), nd)), (x, y, z) => {
    const out = Math.min(...rects.map(R => Math.hypot(Math.max(R.x0 - x, 0, x - R.x1), Math.max(R.z0 - z, 0, z - R.z1 - 0.6))));
    const n = (Math.sin(x * 0.21 + p1) * Math.cos(z * 0.17 + p2) + Math.sin((x + z) * 0.11 + p3) * 0.6 + Math.sin(x * 0.53 - z * 0.47 + p2) * 0.25) / 1.85;
    const k = (clamp(n, -1, 1) + 1) / 2 * (MEADOW.length - 1), i = Math.min(Math.floor(k), MEADOW.length - 2);
    _h.set(MEADOW[i]).lerp(_g.set(MEADOW[i + 1]), k - i);
    return _g.set(YARD_GREEN).lerp(_h, clamp(out / 3, 0, 1));
  }, (LX0 + LX1) / 2, 0, (LZ0 + LZ1) / 2, -Math.PI / 2, 0, 0);
  for (let i = 0; i < 520 * (LX1 - LX0) * (LZ1 - LZ0) / (2 * LAND) ** 2; i++) {       // tufts, and flowers where it's a wildflower patch
    const x = rand(LX0, LX1), z = rand(LZ0, LZ1);
    if (inYard(x, z, 0.2) || hits(wet, x, z, 0.1) || hits(used, x, z, 0)) continue;
    if (Math.sin(x * 0.31 + ph) * Math.cos(z * 0.27 - ph) > 0.55) vb.ball(0.06, 0.035, 0.06, x, 0.07, z, pick(BLOOMS));
    else vb.cone(0.035, 0.11, x, 0.045, z, pick([0x7cc24a, 0x6fb440, 0x8fd052]));
  }

  rnd = was;
  const g = new THREE.Group(), hm = hills.mesh();
  hm.castShadow = false;   // a dome shading itself comes out as hatching
  g.add(vb.mesh(), hm);
  return g;
}

// farmhouse: cream walls, red gable roof, porch, door and windows, a path to the door
function buildHouse(g) {
  const vb = new VB(0.45), WOOD = 0x9c6b3c;
  vb.rbox(1.0, 0.04, 2.4, 0, 0.01, 3.0, 0xdcc08a, 0.3);                      // path from the porch
  vb.rbox(2.8, 1.6, 2.2, 0, 0.8, 0, 0xfff1d8, 0.08);
  vb.roof(2.6, 3.2, 0.62, 0, 1.6 + 2.6 / Math.sqrt(3) / 2 * 0.62, 0, 0xd8473a);   // sits on the walls
  vb.cyl(0.14, 0.14, 0.7, 0.8, 2.05, -0.3, 0xb35a3a);                       // chimney
  vb.rbox(0.5, 0.9, 0.06, 0, 0.45, 1.11, 0x8a5a33, 0.05);                   // door
  vb.ball(0.04, 0.04, 0.03, 0.15, 0.45, 1.15, 0xffd23f);
  for (const s of [-1, 1]) {
    vb.rbox(0.5, 0.5, 0.06, s * 0.85, 0.95, 1.11, 0xbfe9ff, 0.06);          // windows
    vb.rbox(0.56, 0.06, 0.08, s * 0.85, 0.68, 1.12, 0xffffff, 0.02);
    vb.rbox(0.56, 0.12, 0.14, s * 0.85, 0.62, 1.18, 0x8a5a33, 0.03);        // flower boxes
    for (let i = 0; i < 3; i++) vb.ball(0.05, 0.05, 0.05, s * 0.85 + (i - 1) * 0.16, 0.71, 1.2, [0xff6fae, 0xffd93b, 0xb48cff][i]);
  }
  vb.rbox(2.4, 0.12, 0.8, 0, 0.06, 1.5, WOOD, 0.04);                        // porch
  for (const s of [-1, 1]) vb.cyl(0.05, 0.05, 1.1, s * 1.1, 0.6, 1.85, 0xffffff);
  vb.rbox(2.5, 0.08, 0.9, 0, 1.18, 1.5, 0xd8473a, 0.03);                    // porch roof
  g.add(vb.mesh());
  for (const s of [-1, 1]) torch(g, s * 0.75, 3.3, 0.75);                    // torches along the path
}
// red barn with white trim and hay bales: the Game Lounge, with its sign over the door
function buildBarn(g) {
  const vb = new VB(0.45);
  vb.rbox(2.6, 2.0, 2.8, 0, 1.0, 0, 0xc9473a, 0.08);
  vb.roof(3.0, 3.0, 0.75, 0, 2.0 + 3.0 / Math.sqrt(3) / 2 * 0.75, 0, 0x6e3a3a);
  vb.rbox(1.1, 1.3, 0.06, 0, 0.65, 1.42, 0xa8352c, 0.04);                   // big door
  for (const s of [-1, 1]) vb.rbox(0.08, 1.6, 0.04, 0, 0.65, 1.46, 0xffffff, 0.02, 0, 0, s * 0.7);   // the X
  vb.rbox(1.2, 0.08, 0.05, 0, 1.32, 1.45, 0xffffff, 0.02);
  vb.rbox(1.5, 0.56, 0.08, 0, 1.76, 1.44, 0xfff1d8, 0.06);                  // the Game Lounge's sign: a hex tile and a die
  vb.rbox(1.62, 0.66, 0.05, 0, 1.76, 1.41, 0x3a2442, 0.06);
  vb.add(prim('hex6', () => new THREE.CylinderGeometry(1, 1, 1, 6)), 0x5fbf4a, -0.32, 1.76, 1.49, Math.PI / 2, 0, 0, 0.2, 0.05, 0.2);
  vb.add(prim('hex6', () => new THREE.CylinderGeometry(1, 1, 1, 6)), 0x3f8f2f, -0.32, 1.76, 1.47, Math.PI / 2, 0, 0, 0.24, 0.04, 0.24);
  vb.rbox(0.28, 0.28, 0.12, 0.3, 1.76, 1.5, 0xffffff, 0.05, 0, 0, 0.25);
  for (const [px, py] of [[-0.07, 0.07], [0, 0], [0.07, -0.07]]) vb.ball(0.026, 0.026, 0.02, 0.3 + px * Math.cos(0.25) - py * Math.sin(0.25), 1.76 + px * Math.sin(0.25) + py * Math.cos(0.25), 1.565, 0x3a2442);
  vb.cyl(0.26, 0.26, 0.5, -1.7, 0.26, 1.6, 0xe8c45c, Math.PI / 2, 0, 0);
  vb.cyl(0.26, 0.26, 0.5, -1.6, 0.72, 1.6, 0xe8c45c, Math.PI / 2, 0, 0);
  g.add(vb.mesh());
}
function buildFlowers(g) {   // the sunflower patch: three rows of three
  const vb = new VB(0.45);
  vb.rbox(1.4, 0.04, 1.4, 0, 0.01, 0, 0x8a6a3c, 0.2);
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.45 + rand(-0.06, 0.06), z = (Math.floor(i / 3) - 1) * 0.45;
    vb.cyl(0.02, 0.02, 0.55, x, 0.28, z, 0x3f8f2f);
    vb.cyl(0.13, 0.13, 0.04, x, 0.6, z + 0.02, 0xffc21a, Math.PI / 2, 0, 0);
    vb.cyl(0.06, 0.06, 0.05, x, 0.6, z + 0.04, 0x7a4a1c, Math.PI / 2, 0, 0);
  }
  g.add(vb.mesh());
}
function buildMailbox(g) {
  const vb = new VB(0.45);
  vb.cyl(0.04, 0.04, 0.8, 0, 0.4, 0, 0x9c6b3c);
  vb.rbox(0.36, 0.26, 0.24, 0, 0.9, 0, 0x5bb4ff, 0.1);
  vb.rbox(0.05, 0.16, 0.04, 0.2, 1.0, 0, 0xff4b4b, 0.02);
  g.add(vb.mesh());
}
// ---------- the noticeboard ----------
// A big wooden board that's always on the farm, with a poster for whatever's on: an event
// with its own art and a countdown (tap it for the event page), or a welcome when nothing
// is. Each poster has an end; the first one still running is shown. Christmas, spring and
// the rest go in POSTERS too, each with its own draw().
const POSTER_W = 512, POSTER_H = 384;
const POSTERS = [
  { until: EVENTS.spooky.until, draw: drawHalloweenPoster, tap: () => openEvent(), lights: 'halloween' },
  { until: EVENTS.winter.until, draw: drawWinterPoster, tap: () => openEvent(), lights: 'winter' },
];
const posterNow = () => POSTERS.find(p => Date.now() < p.until) || { until: Infinity, draw: drawWelcomePoster, tap: null };
function timeLeft(until) {   // "7 days left", then "23 hours left", then "59 minutes left"
  const ms = Math.max(0, until - Date.now()), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5);
  if (d >= 1) return t(d === 1 ? 'notice.day' : 'notice.days', { n: d });
  if (h >= 1) return t(h === 1 ? 'notice.hour' : 'notice.hours', { n: h });
  const m = Math.max(1, Math.ceil(ms / 6e4));
  return t(m === 1 ? 'notice.minute' : 'notice.minutes', { n: m });
}
const posterFont = (px, w = 700) => `${w} ${px}px Fredoka, 'Noto Sans SC', sans-serif`;
function posterText(c, text, x, y, px, fill, maxW, rot = 0) {   // big outlined poster lettering
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.font = posterFont(px);
  const w = c.measureText(text).width;
  if (w > maxW) c.scale(maxW / w, maxW / w);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = px * 0.2; c.strokeStyle = '#2a1838'; c.strokeText(text, 0, px * 0.06);
  c.fillStyle = fill; c.fillText(text, 0, 0);
  c.restore();
}
function posterPill(c, text, x, y, px, bg, fg) {
  c.font = posterFont(px);
  const w = c.measureText(text).width + px * 1.4, h = px * 1.55;
  c.fillStyle = 'rgba(42, 24, 56, .45)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2 + 5, w, h, h / 2); c.fill();
  c.fillStyle = bg; c.strokeStyle = '#2a1838'; c.lineWidth = 4;
  c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill(); c.stroke();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + px * 0.05);
}
function posterGhost(c, x, y, s, rot) {   // a little sheet ghost, waving its hem
  c.save();
  c.translate(x, y); c.rotate(rot); c.scale(s, s);
  c.beginPath();
  c.moveTo(-30, 10);
  c.bezierCurveTo(-30, -45, 30, -45, 30, 10);
  c.lineTo(30, 38);
  for (let i = 0; i < 4; i++) c.quadraticCurveTo(22 - i * 15, 30 + (i % 2 ? -10 : 10), 15 - i * 15, 38);
  c.lineTo(-30, 38);
  c.closePath();
  c.fillStyle = '#f3f0ff'; c.strokeStyle = '#2a1838'; c.lineWidth = 4 / s;
  c.fill(); c.stroke();
  c.fillStyle = '#2a1838';
  for (const ex of [-11, 11]) { c.beginPath(); c.ellipse(ex, -8, 5, 8, 0, 0, Math.PI * 2); c.fill(); }
  c.beginPath(); c.ellipse(0, 12, 5, 7, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}
function posterPumpkin(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#ff8a1a'; c.strokeStyle = '#2a1838'; c.lineWidth = 4;
  for (const dx of [-0.45, 0.45, 0]) { c.beginPath(); c.ellipse(dx * r, 0, r * 0.62, r * 0.8, 0, 0, Math.PI * 2); c.fill(); c.stroke(); }
  c.fillStyle = '#4f7a2a'; c.fillRect(-r * 0.1, -r * 1.05, r * 0.2, r * 0.32);
  c.fillStyle = '#ffd25a';
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.4, -r * 0.1); c.lineTo(s * r * 0.15, -r * 0.1); c.lineTo(s * r * 0.28, -r * 0.38); c.closePath(); c.fill(); }
  c.beginPath(); c.moveTo(-r * 0.45, r * 0.2); c.quadraticCurveTo(0, r * 0.65, r * 0.45, r * 0.2); c.quadraticCurveTo(0, r * 0.4, -r * 0.45, r * 0.2); c.fill();
  c.restore();
}
function drawHalloweenPoster(c, w, h, t0) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a1240'); g.addColorStop(1, '#5b2a6a');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(w * 0.82, h * 0.2, 42, 0, Math.PI * 2); c.fill();   // the moon...
  c.fillStyle = '#2a1240'; c.beginPath(); c.arc(w * 0.82 - 18, h * 0.2 - 8, 38, 0, Math.PI * 2); c.fill();   // ...a crescent
  c.fillStyle = 'rgba(255, 255, 255, .7)';
  for (const [sx, sy] of [[60, 40], [140, 90], [300, 30], [460, 120], [240, 70], [30, 150]]) { c.beginPath(); c.arc(sx, sy, 2.2, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#1a0d26';                                                     // the hills
  c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.82); c.quadraticCurveTo(w * 0.3, h * 0.68, w * 0.55, h * 0.82); c.quadraticCurveTo(w * 0.8, h * 0.94, w, h * 0.78); c.lineTo(w, h); c.fill();
  posterGhost(c, 70, 120 + Math.sin(t0) * 4, 1.05, -0.15);
  posterGhost(c, w - 64, 218 + Math.sin(t0 + 2) * 4, 0.9, 0.18);
  posterPumpkin(c, 64, h - 50, 34);
  posterPumpkin(c, w - 70, h - 46, 28);
  posterText(c, t('notice.halloween'), w / 2, 112, 64, '#ff8a1a', w - 150, -0.04);
  posterText(c, t('event.title'), w / 2, 182, 34, '#b8ff9a', w - 170, 0.02);
  posterPill(c, timeLeft(SEASON.until), w / 2, 262, 32, '#fff8ec', '#d24a8a');
  c.font = posterFont(20, 600); c.fillStyle = '#e9dcff'; c.textAlign = 'center';
  c.fillText(t('notice.tap'), w / 2, h - 34);
}
function drawWinterPoster(c, w, h, t0) {
  winter.drawPoster(c, w, h, t0, { text: (s, x, y, px, fill, maxW, rot) => posterText(c, s, x, y, px, fill, maxW, rot), pill: (s, x, y, px, bg, fg) => posterPill(c, s, x, y, px, bg, fg), font: posterFont,
    title: t('notice.winter'), sub: t('notice.winterSub'), left: timeLeft(SEASON.until), tap: t('notice.winterTap') });
}
function drawWelcomePoster(c, w, h) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#a8dcff'); g.addColorStop(1, '#fff3c4');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#6bd864'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.75); c.quadraticCurveTo(w / 2, h * 0.6, w, h * 0.75); c.lineTo(w, h); c.fill();
  posterText(c, t('notice.welcome'), w / 2, h * 0.42, 52, '#ff7fb8', w - 80, -0.03);
}
// A poster's string of lights round the board's frame: Halloween's are pumpkins, purple
// spiders and little skulls, glowing and twinkling (and lighting up the dark at night).
let halloweenBulbs = null;
function bulbGeos() {
  if (halloweenBulbs) return halloweenBulbs;
  const p = new VB(0.6), sp = new VB(0.6), sk = new VB(0.6);
  p.ball(0.075, 0.062, 0.075, 0, 0, 0, PUMPKIN(0, 0));                       // a pumpkin...
  p.cyl(0.012, 0.016, 0.04, 0, 0.07, 0, 0x4f8a2f);
  sp.ball(0.06, 0.055, 0.06, 0, 0, 0, 0xb070ff);                             // a spider: a purple glowing body...
  sp.ball(0.035, 0.03, 0.035, 0, 0.06, 0, 0xb070ff);
  for (const s of [-1, 1]) for (const a of [-0.5, -0.15, 0.2, 0.55]) sp.cap(0.008, 0.09, s * 0.07, a * 0.12, 0, 0x2a2033, 0, 0, s * (1.2 + a));   // ...and eight black legs
  sk.ball(0.068, 0.07, 0.065, 0, 0, 0, 0xf6efdc);                            // a little skull
  for (const s of [-1, 1]) for (const z of [-1, 1]) sk.ball(0.018, 0.02, 0.01, s * 0.025, 0.008, z * 0.06, 0x2a2033);   // eyes, on both faces
  return (halloweenBulbs = [p.geometry(), sp.geometry(), sk.geometry()]);
}
function boardLights(kind) {   // winter's are baubles, candy canes and stars
  const g = new THREE.Group(), geos = kind === 'winter' ? winter.bulbGeos() : bulbGeos(), cols = kind === 'winter' ? [0xff4b5c, 0xffd9df, 0xffe066] : [0xff8a1a, 0xb070ff, 0xfff1c8], bulbs = [], pts = [];
  for (let i = 0; i <= 8; i++) pts.push([-1.02 + i * 0.255, 2.12 - Math.sin(i / 8 * Math.PI) * 0.05]);   // along the top, drooping a little
  for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) pts.push([s * 1.04, 2.12 - i * 0.34]);           // and down each side
  const wire = new VB(0.4);
  wire.cap(0.008, 2.1, 0, 2.11, -0.08, 0x2a2033, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) wire.cap(0.008, 1.4, s * 1.04, 1.42, -0.08, 0x2a2033);
  g.add(wire.mesh());
  pts.forEach(([x, y], i) => {
    const b = new THREE.Mesh(geos[i % 3], GLOW_VMAT);
    b.position.set(x, y - 0.05, -0.08);
    g.add(b);
    bulbs.push([b, i * 0.9]);
    for (const z of [0.01, -0.17]) glowAt(g, x, y - 0.05, z, cols[i % 3], 0.6);   // each bulb's own glow after dark, front and back
  });
  g.userData.twinkle = t => { for (const [b, ph] of bulbs) b.scale.setScalar(1.3 * (0.88 + 0.14 * (0.5 + 0.5 * Math.sin(t * 3 + ph)))); };
  g.userData.kind = kind;
  return g;
}
function buildNoticeboard(g) {
  const v = new VB(0.6), WOOD = 0x9c6b3c, WOOD_D = 0x7a4f2c;
  for (const s of [-1, 1]) v.rbox(0.12, 2.2, 0.12, s * 0.95, 1.1, -0.06, WOOD_D, 0.03);   // posts
  v.rbox(2.1, 1.56, 0.08, 0, 1.36, -0.08, WOOD, 0.03);                                   // the board
  v.rbox(2.3, 0.1, 0.36, 0, 2.2, -0.04, 0xc9473a, 0.03, -0.25, 0, 0);                     // a little roof
  v.rbox(2.3, 0.1, 0.36, 0, 2.2, -0.2, 0xa83a2f, 0.03, 0.25, 0, 0);
  for (const [x, y] of [[-0.82, 2.04], [0.82, 2.04], [-0.82, 0.68], [0.82, 0.68]]) v.ball(0.035, 0.035, 0.02, x, y, -0.02, 0xd9d9d9);   // pins
  g.add(v.mesh());
  const can = document.createElement('canvas');
  can.width = POSTER_W; can.height = POSTER_H;
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(1.86, 1.4), mat = new THREE.MeshBasicMaterial({ map: tex });
  for (const back of [false, true]) {   // the same poster on both faces, so it reads whichever way the board is turned
    const poster = new THREE.Mesh(geo, mat);
    poster.position.set(0, 1.36, back ? -0.13 : -0.03);
    if (back) poster.rotation.y = Math.PI;
    g.add(poster);
  }
  const lights = boardLights(WINTER ? 'winter' : 'halloween');
  g.add(lights);
  farm.notice = { can, tex, at: 0, lights };
  drawNotice();
  return t => {
    if (Date.now() - farm.notice.at > 20000) drawNotice();   // the countdown keeps itself up to date
    if (lights.visible) lights.userData.twinkle(t);
  };
}
function drawNotice() {
  const n = farm.notice;
  if (!n) return;
  n.at = Date.now();
  const c = n.can.getContext('2d');
  c.clearRect(0, 0, POSTER_W, POSTER_H);
  const p = posterNow();
  p.draw(c, POSTER_W, POSTER_H, n.at / 900);
  n.tex.needsUpdate = true;
  n.lights.visible = p.lights === n.lights.userData.kind;   // the season's lights, only while its poster's up
}
document.fonts?.ready.then(() => drawNotice());

// ---------- Halloween decorations ----------
// Glowing bits (a carved face, a bubbling brew, lanterns) are lit from inside, and light
// up the dark around them at night like the torches.
const PUMPKIN = (cx, cz) => (x, y, z) => (Math.floor((Math.atan2(z - cz, x - cx) + Math.PI) * 8 / Math.PI) % 2 ? 0xff8a1a : 0xe0670c);
function buildPipeOrgan(g) {   // the Spooky Organ: a console of keys under a fan of gold pipes, candles either side
  const v = new VB(0.6), WOOD = 0x3a2230, WOOD_L = 0x5a3448;
  v.rbox(1.1, 0.62, 0.42, 0, 0.31, 0.1, WOOD, 0.05);                         // console
  v.rbox(0.96, 0.06, 0.18, 0, 0.64, 0.24, 0xfff8ec, 0.015);                  // keys
  for (let i = 0; i < 8; i++) v.rbox(0.05, 0.035, 0.1, -0.4 + i * 0.115, 0.685, 0.2, 0x2a2033, 0.01);   // black keys
  v.rbox(1.0, 0.08, 0.2, 0, 0.78, 0.02, WOOD_L, 0.02);                       // music stand
  v.rbox(1.3, 0.12, 0.3, 0, 0.9, -0.12, WOOD, 0.03);                         // pipe rack
  [0.5, 0.75, 0.95, 1.15, 1.25, 1.15, 0.95, 0.75, 0.5].forEach((h, i) => {
    const x = -0.56 + i * 0.14;
    v.cyl(0.055, 0.055, h, x, 0.96 + h / 2, -0.14, 0xe8c45c);                // a pipe...
    v.rbox(0.06, 0.03, 0.02, x, 1.06, -0.085, 0x2a2033, 0.005);             // ...its mouth
  });
  g.add(v.mesh());
  for (const s of [-1, 1]) {                                                 // candles
    const c = new VB(0.6);
    c.cyl(0.035, 0.04, 0.16, s * 0.6, 0.72, 0.18, 0xf4ead8);
    g.add(c.mesh());
    const f = new THREE.Mesh(FLAME_GEO, FLAME_MAT);
    f.position.set(s * 0.6, 0.86, 0.18);
    f.scale.setScalar(0.45);
    g.add(f);
  }
}
function buildPumpkins(g) {   // three pumpkins on a bed of straw, the big one carved and lit
  const v = new VB(0.6), face = new VB(0.6);
  v.ball(0.66, 0.035, 0.46, 0, 0.018, 0, 0xd9b45a);                          // straw
  for (const [x, z, r] of [[0, -0.02, 0.32], [-0.44, 0.12, 0.18], [0.42, 0.16, 0.2]]) {
    v.ball(r, r * 0.82, r, x, r * 0.82, z, PUMPKIN(x, z));
    v.cyl(0.03, 0.045, r * 0.45, x, r * 1.64 + 0.03, z, 0x5a7a2a, 0, 0, 0.25);   // stem
  }
  v.cap(0.015, 0.3, 0.2, 0.08, 0.3, 0x4f8a2f, Math.PI / 2, 0, 1.1);        // a curly vine
  v.ball(0.08, 0.02, 0.05, 0.32, 0.05, 0.36, 0x4f8a2f, 0, 0.4, 0);          // and a leaf
  for (const s of [-1, 1]) face.ball(0.06, 0.05, 0.02, s * 0.11, 0.35, 0.29, 0xffd25a, 0, 0, s * 0.5);   // eyes
  face.ball(0.035, 0.03, 0.02, 0, 0.27, 0.315, 0xffd25a);                   // nose
  face.torus(0.12, 0.03, Math.PI, 0, 0.23, 0.29, 0xffb02a, 0, 0, Math.PI);  // grin
  g.add(v.mesh());
  const lit = new THREE.Mesh(face.geometry(), GLOW_VMAT);
  g.add(lit);
  lamps.push({ o: lit, r: 1.4, s: 0.85, torch: true, ph: Math.random() * 6 });
}
function buildTombstones(g) {   // two headstones and a cross; a little ghost peeks out now and then
  const v = new VB(0.6), S = 0x9a96a8, S_D = 0x77738a, DIRT = 0x6b4a32;
  v.rbox(0.42, 0.5, 0.12, -0.18, 0.27, -0.08, S, 0.05);                     // the big headstone...
  v.cyl(0.21, 0.21, 0.12, -0.18, 0.52, -0.08, S, Math.PI / 2, 0, 0);         // ...round on top
  v.rbox(0.05, 0.22, 0.02, -0.18, 0.4, -0.015, S_D, 0.01);                  // a carved cross
  v.rbox(0.15, 0.05, 0.02, -0.18, 0.45, -0.015, S_D, 0.01);
  v.ball(0.22, 0.05, 0.28, -0.18, 0.02, 0.24, DIRT);                        // its mound
  v.rbox(0.07, 0.46, 0.07, 0.4, 0.23, -0.12, S_D, 0.02);                    // a stone cross
  v.rbox(0.26, 0.07, 0.07, 0.4, 0.33, -0.12, S_D, 0.02);
  v.rbox(0.26, 0.3, 0.09, 0.2, 0.14, 0.28, S, 0.05, -0.12, 0, 0.18);        // a little slab, leaning
  for (const [x, z] of [[0.02, 0.38], [0.5, 0.2], [-0.45, 0.35]]) v.ball(0.04, 0.04, 0.04, x, 0.04, z, 0xb070ff);   // purple flowers
  g.add(v.mesh());
  const gh = new VB(0.6);
  gh.ball(0.15, 0.16, 0.13, 0, 0, 0, SPOOK_W);
  for (const s of [-1, 1]) gh.ball(0.025, 0.035, 0.015, s * 0.05, 0.03, 0.12, SPOOK_INK);
  const ghost = gh.mesh();
  ghost.position.set(-0.18, 0.5, -0.2);
  g.add(ghost);
  return t => {   // peeks up over the stone, then ducks back down
    const k = Math.max(0, Math.sin(t * 0.7));
    ghost.position.y = 0.5 + k * k * 0.32;
    ghost.rotation.z = Math.sin(t * 2) * 0.12 * k;
  };
}
function buildCauldron(g) {   // a witch's pot on its fire, the green brew bubbling
  const v = new VB(0.6), K = 0x2a2433, brew = new VB(0.6);
  v.ball(0.36, 0.3, 0.36, 0, 0.44, 0, K);                                   // pot
  v.torus(0.3, 0.05, Math.PI * 2, 0, 0.68, 0, 0x3e3650, Math.PI / 2, 0, 0); // rim
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5; v.cyl(0.035, 0.025, 0.24, Math.cos(a) * 0.22, 0.12, Math.sin(a) * 0.22, K); }   // legs
  for (const a of [0.5, -0.5]) v.cyl(0.055, 0.055, 0.7, 0, 0.05, 0, 0x6b4226, 0, a, Math.PI / 2);   // firewood
  v.cap(0.025, 0.5, 0.18, 0.85, -0.05, 0x8a5a33, 0, 0, -0.6);               // a stirring stick
  brew.cyl(0.28, 0.28, 0.03, 0, 0.67, 0, 0x5aff3a);
  g.add(v.mesh());
  const lit = new THREE.Mesh(brew.geometry(), GLOW_VMAT);
  g.add(lit);
  lit.material = GOO_GLOW_MAT;   // lit up brighter than bright, neon green
  lamps.push({ o: lit, r: 1.5, s: 1.1, w: 0, c: [0.25, 1, 0.3] });   // and a green glow of its own
  const fire = new THREE.Group();
  fire.position.set(0, 0.12, 0);
  for (const [x, s] of [[-0.08, 0.8], [0.08, 0.7], [0, 1]]) {
    const f = new THREE.Mesh(FLAME_GEO, s === 1 ? FLAME_MAT : EMBER_MAT);
    f.position.x = x;
    f.scale.setScalar(s * 0.7);
    fire.add(f);
  }
  g.add(fire);
  const BUB = new THREE.SphereGeometry(0.05, 8, 6), bubMat = new THREE.MeshBasicMaterial({ color: 0xb8ff9a });
  const bubbles = [0, 1, 2].map(i => { const b = new THREE.Mesh(BUB, bubMat); g.add(b); return { b, ph: i / 3, x: [-0.12, 0.1, 0.02][i], z: [0.05, -0.08, 0.12][i] }; });
  return t => {
    for (const { b, ph, x, z } of bubbles) {   // rise, swell and pop
      const k = (t * 0.6 + ph) % 1;
      b.position.set(x, 0.68 + k * 0.28, z);
      b.scale.setScalar(k < 0.85 ? 0.6 + k : 0.01);
    }
    fire.scale.y = 1 + Math.sin(t * 13) * 0.12;
  };
}
function buildGhostDecor(g) {   // a friendly ghost, floating and waving
  const v = new VB(0.6);
  v.ball(0.4, 0.035, 0.3, 0, 0.018, 0, 0x8a78b8);                          // a soft glow on the grass
  g.add(v.mesh());
  const b = new VB(0.6);
  b.ball(0.32, 0.36, 0.3, 0, 0.34, 0, SPOOK_W);
  b.cyl(0.32, 0.4, 0.38, 0, 0.06, 0, SPOOK_W);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.ball(0.1, 0.09, 0.1, Math.cos(a) * 0.35, -0.14, Math.sin(a) * 0.35, SPOOK_W); }   // wavy hem
  for (const s of [-1, 1]) {
    b.ball(0.05, 0.07, 0.03, s * 0.11, 0.42, 0.27, SPOOK_INK);              // eyes
    b.ball(0.012, 0.016, 0.01, s * 0.11 + 0.015, 0.45, 0.295, 0xffffff);
    b.ball(0.05, 0.03, 0.015, s * 0.19, 0.32, 0.26, 0xffb3d1);              // rosy cheeks
  }
  b.torus(0.06, 0.014, Math.PI, 0, 0.32, 0.29, SPOOK_INK, 0, 0, Math.PI);   // a smile
  b.ball(0.1, 0.05, 0.06, -0.36, 0.14, 0.05, SPOOK_W, 0, 0, -0.5);          // one arm down
  const body = new THREE.Group(), mesh = b.mesh();
  body.add(mesh);
  const arm = new VB(0.6);
  arm.ball(0.06, 0.13, 0.06, 0, 0.1, 0, SPOOK_W);
  const wave = arm.mesh();
  wave.position.set(0.32, 0.3, 0.05);
  body.add(wave);
  body.position.y = 0.55;
  g.add(body);
  lamps.push({ o: body, r: 1.1, s: 0.55, w: 0 });
  return t => {
    body.position.y = 0.55 + Math.sin(t * 1.6) * 0.1;
    body.rotation.z = Math.sin(t * 0.8) * 0.06;
    wave.rotation.z = -0.4 + Math.sin(t * 5) * 0.45;   // waving hello
  };
}
function buildSpookyTree(g) {   // a bare, twisted tree with two jack-o'-lanterns swinging from it
  const v = new VB(0.6), BARK_D = 0x2e2633;
  v.cyl(0.1, 0.17, 1.05, 0, 0.52, 0, BARK_D);
  for (const s of [-1, 1]) v.cone(0.08, 0.3, s * 0.15, 0.1, 0.02, BARK_D, 0, 0, s * 1.1);   // roots
  v.cap(0.055, 0.55, -0.28, 1.12, 0, BARK_D, 0, 0, 0.95);                  // branches...
  v.cap(0.05, 0.55, 0.3, 1.2, 0, BARK_D, 0, 0, -1.0);
  v.cap(0.035, 0.3, -0.62, 1.4, 0, BARK_D, 0, 0, 0.25);                    // ...twisting up at the ends
  v.cap(0.035, 0.3, 0.62, 1.48, 0, BARK_D, 0, 0, -0.35);
  v.cap(0.045, 0.42, 0.04, 1.32, 0, BARK_D, 0, 0, -0.15);
  v.ball(0.07, 0.09, 0.03, 0, 0.62, 0.1, 0x15121a);                        // a knot hole
  g.add(v.mesh());
  const swings = [];
  for (const [x, y, ph] of [[-0.5, 1.22, 0], [0.5, 1.3, 1.7]]) {
    const hang = new THREE.Group();
    hang.position.set(x, y, 0.05);
    const s = new VB(0.6), face = new VB(0.6);
    s.cyl(0.006, 0.006, 0.3, 0, -0.15, 0, 0x2a2033);                        // string
    s.ball(0.11, 0.09, 0.11, 0, -0.38, 0, PUMPKIN(0, 0));
    s.cyl(0.015, 0.02, 0.05, 0, -0.27, 0, 0x5a7a2a);
    for (const k of [-1, 1]) face.ball(0.022, 0.02, 0.01, k * 0.04, -0.36, 0.1, 0xffd25a);
    face.torus(0.04, 0.012, Math.PI, 0, -0.4, 0.1, 0xffb02a, 0, 0, Math.PI);
    hang.add(s.mesh());
    const lit = new THREE.Mesh(face.geometry(), GLOW_VMAT);
    hang.add(lit);
    g.add(hang);
    lamps.push({ o: lit, r: 0.9, s: 0.7, torch: true, ph: Math.random() * 6 });
    swings.push([hang, ph]);
  }
  return t => { for (const [h, ph] of swings) h.rotation.z = Math.sin(t * 1.4 + ph) * 0.18; };
}

function buildScarecrow(g) {   // straw hat, patched red shirt, a crow on one arm
  const vb = new VB(0.6), WOOD = 0x9c6b3c, STRAW = 0xe8c45c, SHIRT = 0xd8473a;
  vb.cyl(0.05, 0.06, 1.5, 0, 0.75, -0.05, WOOD);
  vb.cyl(0.04, 0.04, 1.3, 0, 1.18, -0.05, WOOD, 0, 0, Math.PI / 2);
  vb.rbox(0.46, 0.32, 0.26, 0, 0.72, 0, 0x3e6fd8, 0.08);                   // overalls
  vb.rbox(0.5, 0.42, 0.28, 0, 1.08, 0, SHIRT, 0.1);
  vb.rbox(0.14, 0.14, 0.03, 0.1, 1.0, 0.145, 0xffd23f, 0.03);              // a patch
  vb.cyl(0.09, 0.09, 1.0, 0, 1.18, 0, SHIRT, 0, 0, Math.PI / 2);          // sleeves
  for (const s of [-1, 1]) {
    vb.cone(0.07, 0.14, s * 0.56, 1.18, 0, STRAW, 0, 0, -s * Math.PI / 2);   // straw hands
    vb.cone(0.05, 0.14, s * 0.12, 0.52, 0.02, STRAW, Math.PI, 0, 0);         // straw feet
    vb.ball(0.025, 0.025, 0.015, s * 0.07, 1.53, 0.18, 0x3a2442);            // button eyes
  }
  vb.ball(0.2, 0.2, 0.19, 0, 1.48, 0, 0xf0dca0);                            // sack head
  vb.torus(0.06, 0.012, Math.PI, 0, 1.44, 0.18, 0x3a2442, 0, 0, Math.PI);   // stitched smile
  vb.cone(0.035, 0.08, 0, 1.49, 0.21, 0xff8a2a, Math.PI / 2, 0, 0);          // carrot nose
  vb.cyl(0.36, 0.36, 0.03, 0, 1.64, 0, STRAW);                              // hat
  vb.cyl(0.16, 0.2, 0.22, 0, 1.76, 0, STRAW);
  vb.cyl(0.205, 0.205, 0.05, 0, 1.69, 0, SHIRT);
  vb.ball(0.08, 0.07, 0.11, 0.42, 1.33, 0, 0x2b2b38);                       // the crow
  vb.ball(0.055, 0.055, 0.055, 0.42, 1.43, 0.07, 0x2b2b38);
  vb.cone(0.02, 0.06, 0.42, 1.42, 0.14, 0xffb000, Math.PI / 2, 0, 0);
  vb.ball(0.012, 0.012, 0.01, 0.45, 1.45, 0.11, 0xffffff);
  g.add(vb.mesh());
}
// A wooden A-frame, tall enough for a hopper to sit under, with a pink seat on two ropes.
// It sways a little on its own and swings properly with someone on it.
const SWING_TOP = 2.3, SWING_ROPE = 1.82, SEAT_TOP = -SWING_ROPE + 0.005;   // the seat's top, below the bar
function buildSwing(g) {
  if (farm.porch) return buildPorchSwing(g);
  const vb = new VB(0.6), WOOD = 0x9c6b3c, spread = 0.75, leg = Math.hypot(SWING_TOP, spread), lean = Math.atan2(spread, SWING_TOP);
  vb.cyl(0.06, 0.06, 2.1, 0, SWING_TOP, 0, WOOD, 0, 0, Math.PI / 2);
  for (const x of [-0.95, 0.95]) for (const sz of [-1, 1]) vb.cyl(0.05, 0.05, leg, x, SWING_TOP / 2, sz * spread / 2, WOOD, -sz * lean, 0, 0);
  g.add(vb.mesh());
  const sv = new VB(0.6);
  for (const x of [-0.36, 0.36]) sv.cyl(0.012, 0.012, SWING_ROPE, x, -SWING_ROPE / 2, 0, 0xf4ead8);
  sv.rbox(0.86, 0.07, 0.36, 0, -SWING_ROPE - 0.03, 0, 0xff7fb8, 0.03);
  const seat = sv.mesh();
  seat.position.y = SWING_TOP;
  g.add(seat);
  return swingMotion(g, seat);
}
function swingMotion(g, seat) {
  g.userData.seat = seat;
  let swing = 0;
  return t => {
    const sat = (farm.walkers || []).filter(o => o.sit), on = sat.find(o => o.sit.leaving)?.sit || sat[0]?.sit;
    swing += ((on?.leaving ? 0.62 : on ? 0.36 : 0.1) - swing) * (on?.leaving ? 0.05 : 0.02);   // eases up to a real swing with someone on it, and higher to jump off
    seat.rotation.x = Math.sin(t * 1.7) * swing;
  };
}
// The upgrade: the same frame under a little shingled roof, with a slatted bench for two
// hung from it on chains, and a long pink cushion.
function buildPorchSwing(g) {
  const vb = new VB(0.6), WOOD = 0x9c6b3c, SHINGLE = 0xb5523a, spread = 0.75, leg = Math.hypot(SWING_TOP, spread), lean = Math.atan2(spread, SWING_TOP);
  vb.cyl(0.06, 0.06, 2.1, 0, SWING_TOP, 0, WOOD, 0, 0, Math.PI / 2);
  for (const x of [-0.95, 0.95]) for (const sz of [-1, 1]) vb.cyl(0.05, 0.05, leg, x, SWING_TOP / 2, sz * spread / 2, WOOD, -sz * lean, 0, 0);
  g.add(vb.mesh());
  const roof = new VB(0.6);
  for (const sz of [-1, 1]) roof.rbox(2.5, 0.06, 0.74, 0, SWING_TOP + 0.21, sz * 0.32, SHINGLE, 0.02, sz * 0.62, 0, 0);
  roof.cyl(0.04, 0.04, 2.5, 0, SWING_TOP + 0.42, 0, 0x8a4230, 0, 0, Math.PI / 2);   // the ridge
  const rm = roof.mesh();
  rm.castShadow = false;   // no shade over the hoppers: their faces stay bright for photos
  g.add(rm);
  const cord = new VB(0.6), glass = new VB(0.6);
  for (const x of [-0.42, 0.42]) {   // two bulbs hung from the front eave, lit after dark, right over the seat
    cord.cyl(0.008, 0.008, 0.16, x, SWING_TOP + 0.04, 0.36, 0x3a3236);
    cord.cyl(0.03, 0.03, 0.04, x, SWING_TOP - 0.05, 0.36, 0x3a3236);
    glass.ball(0.055, 0.07, 0.055, x, SWING_TOP - 0.12, 0.36, 0xffffff);
    glowAt(g, x, SWING_TOP - 0.12, 0.36, 0xffd98a, 0.7);
    const bulb = new THREE.Object3D();
    bulb.position.set(x, SWING_TOP - 0.12, 0.36);
    g.add(bulb);
    lamps.push({ o: bulb, r: 0.85, s: 1, y: 0.95 });   // a pool of light on the faces on the seat
    lamps.push({ o: bulb, r: 0.22, s: 1, flame: true });
  }
  const cm = cord.mesh();
  cm.castShadow = false;
  g.add(cm);
  nightGlass(g, glass);
  const sv = new VB(0.6), PAINT = 0xf4ead8, IRON = 0x4a4048, top = SEAT_TOP - 0.035;
  for (const x of [-0.74, 0.74]) {
    sv.cyl(0.012, 0.012, SWING_ROPE, x, -SWING_ROPE / 2, 0, IRON);             // the chains
    sv.rbox(0.05, 0.3, 0.05, x, top + 0.17, 0.16, PAINT, 0.01);                // arm posts
    sv.rbox(0.05, 0.04, 0.42, x, top + 0.31, -0.02, PAINT, 0.012);             // arms
    sv.rbox(0.05, 0.52, 0.05, x, top + 0.28, -0.2, PAINT, 0.01);               // the back's posts
  }
  sv.rbox(1.54, 0.07, 0.42, 0, top, 0, PAINT, 0.025);                          // the seat...
  sv.rbox(1.36, 0.045, 0.34, 0, top + 0.02, 0, 0xff7fb8, 0.02);                // ...its cushion...
  for (const y of [0.2, 0.33, 0.46]) sv.rbox(1.46, 0.08, 0.03, 0, top + y, -0.2, PAINT, 0.01);   // ...and the slats of its back
  const seat = sv.mesh();
  seat.castShadow = false;   // its back would shade the faces of whoever sits on it
  seat.position.y = SWING_TOP;
  g.add(seat);
  return swingMotion(g, seat);
}

// A price bubble floating over a plot: a sunflower and how many it takes to build.
// It always faces the camera and gets no ink outline.
function costTag(g, n, x, y, z) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const font = '600 80px Fredoka, system-ui, sans-serif';
  const paint = () => {
    const k = c.getContext('2d');
    k.clearRect(0, 0, c.width, c.height);
    k.beginPath();
    k.roundRect(6, 6, 244, 116, 58);
    k.fillStyle = '#fff4e0';
    k.fill();
    k.lineWidth = 7;
    k.strokeStyle = '#3a2442';
    k.stroke();
    for (let i = 0; i < 10; i++) {                       // the sunflower: petals, then the middle
      const a = i * Math.PI / 5;
      k.beginPath();
      k.ellipse(78 + Math.cos(a) * 22, 64 + Math.sin(a) * 22, 15, 9, a, 0, Math.PI * 2);
      k.fillStyle = i % 2 ? '#ffcc1a' : '#ffb000';
      k.fill();
    }
    k.beginPath();
    k.arc(78, 64, 16, 0, Math.PI * 2);
    k.fillStyle = '#7a4a1c';
    k.fill();
    k.font = font;
    k.fillStyle = '#3a2442';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText(n, 170, 70);
    tex.needsUpdate = true;
  };
  paint();
  document.fonts?.load(font).then(paint, () => {});   // again once the game's font is in
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  tag.scale.set(1.5, 0.75, 1);
  tag.position.set(x, y, z);
  tag.layers.set(GLOW_LAYER);
  tag.userData.tag = true;
  g.add(tag);
}
// Takes down a plot or building's meshes before it's built again.
function clearPiece(g) {
  for (const c of [...g.children]) {
    g.remove(c);
    c.traverse(o => o.geometry?.dispose());
    if (c.userData.tag) { c.material.map.dispose(); c.material.dispose(); }
  }
}

// The Big Jam Stage is the same stage a third bigger (everything on it too), with
// footlights along the front, speaker stacks and a gold edge.
const BIG_STAGE = 1.35, STAGE_KIT = 0.85;
const organOwned = () => store.get('bl-organ', false);
// Sushi: cooked from the Fish Backpack at the Sushi Bar. Eat one and it lasts your whole next
// round; only one at a time, so the next can't be eaten till you've been out hopping.
const SUSHI = [
  { id: 'sunny', col: '#ffd23f', fish: { minnow: 2, mudmuffin: 1 } },
  { id: 'magnet', col: '#ff7fb8', fish: { guppy: 2, picklefish: 1 } },
  { id: 'spare', col: '#7ad653', fish: { bluegill: 2, buttonfish: 1 } },
  { id: 'zoom', col: '#7fd0ff', fish: { goldfish: 1, candystripe: 1, koi: 1 } },
  { id: 'midnight', col: '#8a5cff', fish: { fireflyfry: 2, snoozefin: 1 } },
];
// Saved for a bigger menu later, not in any recipe yet: Haybelly, Grandpa Whiskers, Banjofin,
// Lanternfish, Tractortail, Sunflower Shiner, Cloudfin, Thunderbelly, Rainbow Ribbon and Wispfin.
const SUSHI_KEY = 'bl-sushi', SUSHI_NEXT = 'bl-sushi-next', DASH_ROWS = 10, DASH_MAX = 2, DASH_CD = 30, STOP_EVERY = 60, STOP_LEN = 10;
let sushiStock = store.get(SUSHI_KEY, {});   // id -> how many are cooked
const sushi = { on: null, life: false, rise: false, stops: false, sunny: false, charges: 0, cd: 0, stopIn: 0 };   // the one being enjoyed this round (life and stops: anyone's, for the team)
// Each hopper on this screen has their own: ours, or a phone's or a second controller's.
const mealOf = h => (h === P ? sushi.on : party.players.get(h.slot)?.meal) || null;
const sushiPic = col => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#2c3a2e" stroke="#3a2442" stroke-width="1.5"/><circle cx="12" cy="12" r="7" fill="#faf7ef"/><circle cx="12" cy="12" r="3.2" fill="${col}"/></svg>`;
const sushiOpen = () => $('sushi').classList.contains('show');
function openSushi() {
  if (GUEST || game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeStage();
  refreshSushi();
  $('sushi').classList.add('show');
  game.picking = true;
}
function closeSushi() {
  $('sushi').classList.remove('show');
  game.picking = anyPanel();
}
function buySushi() {
  if (farm.sushiBuilt) return;
  if (game.coins < SUSHI_COST) { sfx.bump(); $('sushiNeed').textContent = needText(SUSHI_COST - game.coins); return; }
  game.coins -= SUSHI_COST;
  store.set('bl-coins', game.coins);
  farm.sushiBuilt = true;
  store.set('bl-sushibar', true);
  buildSushi();
  settleWalkers();
  sfx.upgrade();
  cheer(farm.pieces.sushi.x, farm.pieces.sushi.z);
  hud();
  refreshSushi();
}
function canCook(r) { return Object.entries(r.fish).every(([id, n]) => (fishBag[id] || 0) >= n); }
function cookSushi(id) {
  const r = SUSHI.find(o => o.id === id);
  if (!canCook(r)) { sfx.bump(); return; }
  for (const [f, n] of Object.entries(r.fish)) {
    fishBag[f] -= n;
    if (fishBag[f] <= 0) delete fishBag[f];
  }
  store.set(BAG_KEY, fishBag);
  sushiStock[id] = (sushiStock[id] || 0) + 1;
  store.set(SUSHI_KEY, sushiStock);
  sfx.place();
  hud();
  refreshSushi();
}
function eatSushi(id) {
  if (store.get(SUSHI_NEXT, null) || !sushiStock[id]) { sfx.bump(); return; }
  sushiStock[id]--;
  store.set(SUSHI_KEY, sushiStock);
  store.set(SUSHI_NEXT, id);
  sfx.upgrade();
  refreshSushi();
}
// The host can feed friends too, one each: a guest's runs on their own device, and a phone's
// or a second controller's runs here for their hopper. If they leave before the round, it goes back on the plate.
function feedSushi(slot, id) {
  const pl = party.players.get(slot);
  if (!pl?.hero || pl.eat || !sushiStock[id]) { sfx.bump(); return; }
  sushiStock[id]--;
  store.set(SUSHI_KEY, sushiStock);
  pl.eat = id;
  questAdd('sushi');
  partySend(slot, { t: 'fed', id });
  sfx.upgrade();
  refreshSushi();
}
function refreshSushi() {
  const built = farm.sushiBuilt, next = store.get(SUSHI_NEXT, null), friends = [...party.players].filter(([, p]) => p.hero);
  $('sushiPlan').hidden = built;
  $('sushiHome').hidden = !built;
  $('sushiCost').innerHTML = FLOWER_SVG + SUSHI_COST;
  $('sushiNeed').textContent = '';
  $('sushiNext').textContent = [next ? t('sushi.eaten', { name: t('sushi.names.' + next) }) : t('sushi.hungry'),
    ...friends.filter(([, p]) => p.eat).map(([, p]) => t('sushi.fedTo', { who: heroName(p.hero), name: t('sushi.names.' + p.eat) }))].join(' ');
  $('sushiList').replaceChildren(...SUSHI.map(r => {
    const el = document.createElement('div'), n = sushiStock[r.id] || 0;
    el.className = 'sushiRow' + (next === r.id ? ' on' : '');
    el.innerHTML = `<div class="sushiHead">${sushiPic(r.col)}<div><b></b><p></p></div><i class="tag"></i></div>
      <div class="sushiFish"></div><div class="sushiBtns"><button class="actBtn bubble cook"></button><button class="buyBtn bubble eat"></button></div>`;
    el.querySelector('b').textContent = t('sushi.names.' + r.id);
    el.querySelector('p').textContent = t('sushi.does.' + r.id);
    el.querySelector('.tag').textContent = t('fish.count', { n });
    el.querySelector('.sushiFish').replaceChildren(...Object.entries(r.fish).map(([id, need]) => {
      const f = document.createElement('span'), have = fishBag[id] || 0;
      f.className = have >= need ? 'ok' : '';
      f.innerHTML = `<img alt="" src="${shots.fish[FISH.findIndex(o => o.id === id)]}"><em></em><small>${have}/${need}</small>`;
      f.querySelector('em').textContent = fishName(id);
      return f;
    }));
    const cook = el.querySelector('.cook'), eat = el.querySelector('.eat');
    cook.textContent = t('sushi.cook');
    cook.disabled = !canCook(r);
    cook.addEventListener('click', () => { sfx.ensure(); cookSushi(r.id); });
    eat.textContent = t('sushi.eat');
    eat.disabled = !n || !!next;
    eat.addEventListener('click', () => { sfx.ensure(); eatSushi(r.id); });
    for (const [slot, p] of friends) {
      const feed = document.createElement('button');
      feed.className = 'buyBtn bubble feed';
      feed.textContent = t('sushi.feed', { who: heroName(p.hero) });
      feed.disabled = !n || !!p.eat;
      feed.addEventListener('click', () => { sfx.ensure(); feedSushi(slot, r.id); });
      el.querySelector('.sushiBtns').append(feed);
    }
    return el;
  }));
}
// The round's sushi: taken from the plate as the day starts, so it's used up by this round alone.
function startSushi(fed) {   // fed: a guest's, from the host
  const id = fed === undefined ? store.get(SUSHI_NEXT, null) : fed;
  if (fed === undefined) store.set(SUSHI_NEXT, null);
  Object.assign(sushi, { on: id, life: id === 'spare', rise: false, stops: id === 'midnight', sunny: id === 'sunny', charges: DASH_MAX, cd: 0, stopIn: STOP_EVERY });
  game.stopT = 0;
  document.body.classList.toggle('dashing', id === 'zoom');
  updateSushiPill();
}
function tellDash(slot, p) { partySend(slot, { t: 'dash', n: p.meal === 'zoom' ? p.charges : null, cd: Math.ceil(p.cd) }); }
function endSushi() {
  for (const [slot, p] of party.players) {
    const had = p.meal === 'zoom';
    p.meal = null;
    if (had) tellDash(slot, p);
  }
  sushi.on = null;
  sushi.life = sushi.rise = sushi.stops = sushi.sunny = false;
  game.stopT = 0;
  document.body.classList.remove('dashing');
  updateSushiPill();
}
function updateSushi(dt) {
  if (game.state === 'play') {
    if (sushi.on === 'zoom' && sushi.charges < DASH_MAX && (sushi.cd -= dt) <= 0) {
      sushi.charges++;
      sushi.cd = sushi.charges < DASH_MAX ? DASH_CD : 0;
      sfx.coin();
    }
    for (const [slot, p] of party.players) {
      if (p.meal !== 'zoom' || p.charges >= DASH_MAX) continue;
      if ((p.cd -= dt) <= 0) { p.charges++; p.cd = p.charges < DASH_MAX ? DASH_CD : 0; sfx.coin(); }
      if (Math.ceil(p.cd) !== p.cdShown) { p.cdShown = Math.ceil(p.cd); tellDash(slot, p); }
    }
    if (sushi.stops && !GUEST) {   // the host keeps the team's clock, whoever ate it
      if (game.stopT > 0 && (game.stopT -= dt) <= 0) { game.stopT = 0; sfx.timeStop(false); }
      if ((sushi.stopIn -= dt) <= 0) { sushi.stopIn += STOP_EVERY; game.stopT = STOP_LEN; sfx.timeStop(true); }
    }
  }
  document.body.classList.toggle('timestop', game.stopT > 0);
  updateSushiPill();
}
function updateSushiPill() {
  const pill = $('sushiPill'), id = game.where === 'road' && game.state !== 'over' ? sushi.on : null;
  pill.hidden = !id;
  if (!id) return;
  const n = Math.ceil(game.stopT > 0 ? game.stopT : sushi.stopIn);
  pill.textContent = id === 'midnight' ? t(game.stopT > 0 ? 'sushi.stopped' : 'sushi.stopSoon', { n }) : id === 'spare' ? t(sushi.life ? 'sushi.lifeReady' : 'sushi.lifeUsed') : t('sushi.names.' + id);
  const b = $('dashBtn');
  b.querySelector('b').textContent = sushi.charges;
  b.querySelector('small').textContent = sushi.charges < DASH_MAX ? Math.ceil(sushi.cd) : '';
  b.classList.toggle('empty', sushi.charges < 1);
}
// The Zoom Roll: leap ten rows ahead, onto solid ground, and stay untouchable for a second after.
// Friends sharing a screen have to stay in view of each other, so it goes as far as that lets it.
function dash(h = P) {
  const st = h === P ? sushi : party.players.get(h.slot);
  if (mealOf(h) !== 'zoom' || (h === P && game.picking)) return;
  if (st.charges < 1 || !h.alive || h.hop || game.state !== 'play') { sfx.bump(); return; }
  const solid = l => l && l.type !== 'water' && l.type !== 'pads';
  let tr = null;
  for (const r of [10, 11, 12, 13, 9, 8, 7, 6, 5, 4, 3]) if (solid(laneAt(h.r + r)) && !tooFarAhead(h, h.r + r)) { tr = h.r + r; break; }
  if (tr === null) { sfx.bump(); return; }
  const lane = laneAt(tr), from = Math.round(h.x);
  const cols = Array.from({ length: COLS * 2 + 1 }, (_, i) => i - COLS).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
  const tx = cols.find(c => !lane.blocked.has(c)) ?? from;
  st.charges--;
  if (st.cd <= 0) st.cd = DASH_CD;
  if (h !== P) tellDash(h.slot, st);
  h.active = true;
  h.log = null;
  h.queue = null;
  h.faceTarget = 0;
  h.safe = game.time + 0.5 + 1;
  h.hop = { fx: h.x, fz: h.z, fy: h.y, tx, tz: -tr, ty: LANE_Y[lane.type], t: 0, fromR: h.r, toR: tr, h: 2.2, len: 0.5 };
  roadSend({ t: 'rh', k: h.key, fx: h.x, fr: h.r, tx, tr, face: 0 });
  sfx.dash();
  burst(h.x, 0.5, h.z, [0x7fd0ff, 0xffffff, 0xbfe9ff], 16, 2, 4, 0.1, 0.6);
}
// The Second-Chance Roll: everyone's fainted, so back up on the nearest safe ground.
function sushiRise(h) {
  const cols = Array.from({ length: COLS * 2 + 1 }, (_, i) => i - COLS).sort((a, b) => Math.abs(a - h.x) - Math.abs(b - h.x));
  for (let d = 0; d <= 14; d++) for (const r of d ? [h.r + d, h.r - d] : [h.r]) {
    const lane = laneAt(r);
    if (!lane || (lane.type !== 'grass' && lane.type !== 'forest')) continue;
    const x = cols.find(c => !lane.blocked.has(c));
    if (x == null) continue;
    sushi.rise = false;
    freshHopper(h, h.hero, x, r);
    h.active = true;
    h.safe = game.time + 2.5;
    h.hop = { fx: x, fz: -r, fy: 2.4, tx: x, tz: -r, ty: LANE_Y[lane.type], t: 0, fromR: r, toR: r, h: 0 };
    burst(x, 1.2, -r, [0x7ad653, 0xffffff, 0xffd23f], 18, 1.6, 3, 0.1, 0.8);
    sfx.upgrade();
    tellHopper(h);
    roadSend({ t: 'rb', k: h.key, x, r });
    return;
  }
  h.back = 0.5;
}
// The Sushi Bar: a clean, modern kitchen. Pale oak with straight lines, a white tiled wall,
// brushed steel and three pendant lamps over the counter.
function buildSushi() {
  const g = farm.sushi;
  if (!g) return;
  clearPiece(g);
  const v = new VB(0.6), OAK = 0xd9b98a, OAK_D = 0xb8925f, WHITE = 0xf4f1ea, STEEL = 0xb9c0c7, DARK = 0x3a3440;
  g.userData.chef = null;
  if (!farm.sushiBuilt) {   // a plot with a sign that has a fish on it
    v.rbox(2.7, 0.05, 1.7, 0, 0, 0, 0xc9a06a, 0.2);
    for (const [x, z] of [[-1.3, -0.8], [1.3, -0.8], [1.3, 0.8], [-1.3, 0.8]]) {
      v.cyl(0.03, 0.03, 0.42, x, 0.21, z, 0xf4ead8);
      v.ball(0.045, 0.03, 0.045, x, 0.43, z, 0x7fd0ff);
    }
    v.cyl(0.03, 0.03, 0.7, 0, 0.35, 0.3, OAK_D);
    v.rbox(0.56, 0.4, 0.05, 0, 0.75, 0.32, 0xf4ead8, 0.05);
    v.ball(0.15, 0.08, 0.03, -0.02, 0.76, 0.36, 0x5bb4ff);                     // a fish: body and tail
    v.cone(0.08, 0.1, 0.17, 0.76, 0.36, 0x5bb4ff, 0, 0, 1.57);
    g.add(v.mesh());
    costTag(g, SUSHI_COST, 0, 1.5, 0.3);
    return;
  }
  v.rbox(2.96, 0.08, 1.96, 0, 0.04, 0, 0xcfc8bc, 0.03);                        // a stone floor
  v.rbox(2.7, 1.5, 0.1, 0, 0.8, -0.75, WHITE, 0.02);                           // the tiled back wall
  for (let y = 0.36; y < 1.5; y += 0.22) v.rbox(2.68, 0.008, 0.01, 0, y, -0.695, 0xdcd7cd, 0.002);
  for (let x = -1.2; x < 1.3; x += 0.3) v.rbox(0.008, 1.45, 0.01, x, 0.8, -0.695, 0xdcd7cd, 0.002);
  v.rbox(2.8, 0.07, 0.4, 0, 1.58, -0.58, OAK, 0.015);                          // a slim oak roof line
  v.rbox(0.72, 1.2, 0.5, -1, 0.68, -0.44, STEEL, 0.03);                        // a steel fridge
  v.rbox(0.03, 0.34, 0.03, -0.72, 0.86, -0.17, 0x7f868e, 0.01);
  v.rbox(1.1, 0.05, 0.42, 0.55, 0.62, -0.44, 0xe2e5e8, 0.01);                  // the prep counter
  v.rbox(1.1, 0.5, 0.4, 0.55, 0.34, -0.44, OAK_D, 0.015);
  v.rbox(0.8, 0.03, 0.2, 0.55, 1.12, -0.62, OAK, 0.008);                       // a shelf, with bowls
  for (const x of [0.3, 0.55, 0.8]) v.cyl(0.08, 0.05, 0.07, x, 1.17, -0.62, [0x5bb4ff, WHITE, 0xff9a6a][Math.round((x - 0.3) * 4)]);
  v.rbox(2.5, 0.09, 0.62, 0, 0.8, 0.28, 0xf0dcb8, 0.015);                      // the bar top...
  v.rbox(2.42, 0.7, 0.5, 0, 0.42, 0.26, OAK, 0.015);                           // ...its oak front...
  for (let x = -1.1; x < 1.2; x += 0.2) v.rbox(0.03, 0.66, 0.015, x, 0.42, 0.515, OAK_D, 0.004);   // ...in clean upright slats
  for (const x of [-0.8, 0, 0.8]) {
    v.cyl(0.14, 0.14, 0.04, x, 0.56, 0.88, DARK);                              // stools
    v.cyl(0.02, 0.02, 0.5, x, 0.31, 0.88, STEEL);
    v.cyl(0.1, 0.12, 0.02, x, 0.09, 0.88, STEEL);
  }
  for (const x of [-1.32, 1.32]) v.rbox(0.05, 1.5, 0.05, x, 0.8, 0.3, OAK_D, 0.01);   // two thin posts and a beam
  v.rbox(2.7, 0.05, 0.05, 0, 1.55, 0.3, OAK_D, 0.01);
  for (const x of [-0.8, 0, 0.8]) {
    v.cyl(0.006, 0.006, 0.34, x, 1.37, 0.3, DARK);                             // pendant lamps
    v.cyl(0.04, 0.11, 0.09, x, 1.17, 0.3, DARK);
  }
  v.rbox(0.42, 0.03, 0.2, -0.45, 0.86, 0.26, DARK, 0.008);                     // a plate of rolls
  for (let i = 0; i < 4; i++) {
    const x = -0.59 + i * 0.09;
    v.cyl(0.04, 0.04, 0.05, x, 0.9, 0.26, 0x2c3a2e);
    v.cyl(0.03, 0.03, 0.052, x, 0.9, 0.26, 0xfaf7ef);
    v.cyl(0.013, 0.013, 0.054, x, 0.9, 0.26, [0xff8a5a, 0xffd23f, 0x7ad653, 0xff7fb8][i]);
  }
  v.rbox(0.3, 0.025, 0.2, 0.45, 0.86, 0.26, OAK_D, 0.008);                     // a cutting board
  v.cyl(0.05, 0.06, 0.1, 1.05, 0.9, 0.26, WHITE);                              // and a little plant
  v.ball(0.09, 0.1, 0.09, 1.05, 1.02, 0.26, 0x6cbf3f);
  g.add(v.mesh());
  // The lights: the pendants and a string of warm fairy bulbs swagged along the beam. They
  // glow softly after dark, and pool a little warm light over the bar.
  const warm = new VB(0.6);
  for (const x of [-0.8, 0, 0.8]) warm.ball(0.04, 0.03, 0.04, x, 1.11, 0.3, 0xfff1c4);
  const bulbs = [];
  for (const [a, b] of [[-1.3, 0], [0, 1.3]]) for (let i = 0; i <= 7; i++) {   // two swags, meeting in the middle
    const u = i / 7;
    if (a === 0 && !i) continue;
    bulbs.push([a + (b - a) * u, 1.5 - Math.sin(u * Math.PI) * 0.09]);
  }
  for (const [x, y] of bulbs) {
    warm.ball(0.02, 0.028, 0.02, x, y, 0.33, 0xffe6a8);
    glowAt(g, x, y, 0.34, 0xffe6a8, 0.17);
  }
  const PANEL = 0xffd98a, panels = new VB(0.6);
  for (const [edge, along, n] of [[0.92, 1.42, 10], [-0.92, 1.42, 10], [1.42, 0.84, 6], [-1.42, 0.84, 6]]) {   // LED panels set in the floor, all the way round its edge
    const long = n === 10;
    for (let i = 0; i < n; i++) {
      const u = -along + (i + 0.5) * 2 * along / n, x = long ? u : edge, z = long ? edge : u, size = 2 * along / n - 0.022;
      panels.rbox(long ? size : 0.08, 0.012, long ? 0.08 : size, x, 0.086, z, 0xffffff, 0.004);
      glowAt(g, x, 0.13, z, PANEL, 0.62);
    }
  }
  const lit = warm.mesh(MARKER_MAT), glowing = panels.mesh(NIGHT_MAT);
  lit.castShadow = glowing.castShadow = false;
  lit.layers.set(GLOW_LAYER);
  glowing.layers.set(GLOW_LAYER);
  g.add(lit, glowing);
  for (const x of [-0.8, 0, 0.8]) glowAt(g, x, 1.08, 0.3, 0xfff1c4, 0.5);
  const pool = new THREE.Object3D();
  pool.position.set(0, 0.8, 0.3);
  g.add(pool);
  lamps.push({ o: pool, r: 1.7, s: 0.55, y: 0.8 });
  // The sign, up on the roofline: cream letters on dark walnut, with a soft glow behind.
  const board = new VB(0.6);
  board.rbox(1.24, 0.34, 0.05, 0, 1.84, -0.55, 0x4a3a2c, 0.02);
  for (const x of [-0.45, 0.45]) board.rbox(0.05, 0.06, 0.05, x, 1.64, -0.55, OAK_D, 0.01);
  g.add(board.mesh());
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    const k = c.getContext('2d');
    k.fillStyle = '#4a3a2c';
    k.fillRect(0, 0, 512, 128);
    k.fillStyle = '#fff1d0';
    k.font = '700 84px Fredoka, system-ui, sans-serif';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText(t('sushi.sign'), 256, 68);
    tex.needsUpdate = true;
  };
  paint();
  document.fonts?.load('700 84px Fredoka').then(paint).catch(() => {});
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.295), new THREE.MeshBasicMaterial({ map: tex }));
  sign.position.set(0, 1.84, -0.522);
  sign.userData.tag = true;
  g.add(sign);
  glowAt(g, 0, 1.84, -0.6, 0xfff1d0, 1.7);
  g.userData.chef = buildChef(g);
  buildRedbud(g);
}
// A redbud in full flower beside the bar, its pink canopy draping over the corner of the
// roof, with glass globe lanterns hanging from its branches that light the scene after dark.
function buildRedbud(g) {
  const BARK = 0x4a3328, PINKS = [0xd6418f, 0xe85fa8, 0xf28fc0, 0xc9358a], v = new VB(0.45), glass = new VB(0.6);
  v.cyl(0.07, 0.11, 1.2, 1.72, 0.6, -0.3, BARK, 0, 0, 0.1);                     // the trunk, leaning in a little
  for (const [x, y, z, ax, az] of [[1.5, 1.42, -0.2, 0.3, 0.75], [1.8, 1.5, -0.1, 0.5, -0.5], [1.62, 1.55, -0.5, -0.5, 0.2]]) v.cyl(0.03, 0.05, 0.8, x, y, z, BARK, ax, 0, az);   // boughs
  const dot = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };   // the same tree every time
  for (let i = 0; i < 170; i++) {                                                // the blossom, in soft clumps
    const a = dot(i, 1) * Math.PI * 2, d = Math.sqrt(dot(i, 2)), x = 1.5 + Math.cos(a) * d * 0.72, z = -0.15 + Math.sin(a) * d * 0.62;
    const y = 2.02 - d * d * 0.42 + (dot(i, 3) - 0.5) * 0.3, r = 0.055 + dot(i, 4) * 0.055;
    v.ball(r, r * 0.8, r, x, y, z, PINKS[i % 4]);
  }
  for (const [x0, z0, n] of [[0.98, 0.02, 5], [1.12, 0.3, 4], [0.92, -0.32, 4], [1.28, 0.42, 3]]) {   // sprays draping down over the roof
    for (let i = 0; i < n; i++) v.ball(0.065 - i * 0.006, 0.075, 0.065 - i * 0.006, x0 - i * 0.02, 1.72 - i * 0.075, z0, PINKS[(i + n) % 4]);
  }
  const lit = [[1.06, 1.02, 0.62], [1.38, 0.86, 0.72], [1.98, 0.98, 0.6], [2.0, 1.14, 0.16]];   // with room for the chef to pass under the tree
  for (const [x, y, z] of lit) {
    v.cyl(0.005, 0.005, 1.68 - y, x, (1.68 + y) / 2 + 0.05, z, 0x3a3440);       // its cord
    v.cyl(0.03, 0.04, 0.02, x, y + 0.075, z, 0x3a3440);                         // its little cap
    glass.ball(0.075, 0.085, 0.075, x, y, z, 0xffdf8c);
    glowAt(g, x, y, z + 0.02, 0xffdf8c, 0.85);
  }
  g.add(v.mesh());
  const bulbs = glass.mesh(MARKER_MAT);
  bulbs.castShadow = false;
  bulbs.layers.set(GLOW_LAYER);
  g.add(bulbs);
  const pool = new THREE.Object3D();
  pool.position.set(1.55, 0.8, 0.3);
  g.add(pool);
  lamps.push({ o: pool, r: 2, s: 0.95, y: 0.6 });
}
// Glass lit only after dark (it's made in white and takes its colour from NIGHT_MAT).
function nightGlass(g, v) {
  const m = v.mesh(NIGHT_MAT);
  m.castShadow = false;
  m.layers.set(GLOW_LAYER);
  g.add(m);
}
function lampLight(g, x, y, z, size, r, s) {   // its glow, its pool of light on the ground, and the bright heart of it
  glowAt(g, x, y, z, 0xffd98a, size);
  const bulb = new THREE.Object3D();
  bulb.position.set(x, y, z);
  g.add(bulb);
  lamps.push({ o: bulb, r, s });
  lamps.push({ o: bulb, r: 0.3, s: 1, flame: true });
}
function buildTiki(g) {
  const v = new VB(0.6), h = 1.15;
  torch(g, 0, 0, h);
  v.cyl(0.085, 0.125, 0.15, 0, h - 0.1, 0, 0xd1a95c);                          // a raffia skirt under the cup...
  v.cyl(0.05, 0.06, 0.03, 0, h - 0.19, 0, 0x8a6236);                           // ...tied on with twine
  v.ball(0.09, 0.04, 0.09, 0, 0.02, 0, 0x8a6236);
  g.add(v.mesh());
}
// A Victorian street lamp in black iron: a fluted base, a tapering post, a ladder bar and a
// tall four-sided glass lantern under a little roof.
function buildStreetLamp(g) {
  const IRON = 0x2b3330, v = new VB(0.6), glass = new VB(0.6);
  v.cyl(0.11, 0.16, 0.12, 0, 0.06, 0, IRON);
  v.cyl(0.075, 0.105, 0.24, 0, 0.24, 0, IRON);
  v.ball(0.09, 0.04, 0.09, 0, 0.37, 0, IRON);
  v.cyl(0.03, 0.05, 1.2, 0, 0.96, 0, IRON);
  for (const y of [0.64, 1.2]) v.ball(0.056, 0.022, 0.056, 0, y, 0, IRON);
  v.cyl(0.012, 0.012, 0.44, 0, 1.5, 0, IRON, 0, 0, Math.PI / 2);               // the bar a lamplighter rests a ladder on
  for (const s of [-1, 1]) {
    v.ball(0.024, 0.024, 0.024, s * 0.22, 1.5, 0, IRON);
    v.torus(0.055, 0.011, Math.PI * 1.4, s * 0.08, 1.42, 0, IRON, 0, 0, s > 0 ? -0.5 : Math.PI + 0.5 - Math.PI * 0.4);   // and a scroll under each side
  }
  v.cyl(0.05, 0.04, 0.06, 0, 1.59, 0, IRON);
  v.cyl(0.095, 0.08, 0.03, 0, 1.63, 0, IRON);
  glass.cyl(0.145, 0.085, 0.36, 0, 1.82, 0, 0xffffff);
  for (let i = 0; i < 4; i++) {                                                // the panes' iron frame
    const a = Math.PI / 4 + i * Math.PI / 2;
    v.cyl(0.008, 0.008, 0.37, Math.cos(a) * 0.118, 1.82, Math.sin(a) * 0.118, IRON, Math.sin(a) * 0.165, 0, -Math.cos(a) * 0.165);
  }
  v.cyl(0.165, 0.15, 0.02, 0, 2.01, 0, IRON);
  v.cone(0.175, 0.16, 0, 2.1, 0, IRON);
  v.ball(0.03, 0.03, 0.03, 0, 2.2, 0, IRON);
  v.cone(0.012, 0.07, 0, 2.25, 0, IRON);
  g.add(v.mesh());
  nightGlass(g, glass);
  lampLight(g, 0, 1.82, 0, 1.5, 2.8, 1.1);
}
// An old iron lantern hung from a wooden crossbeam, swaying a little.
function buildLantern(g) {
  const WOOD = 0x7a5533, IRON = 0x2f2a28, v = new VB(0.6), iron = new VB(0.6), glass = new VB(0.6), hang = new THREE.Group();
  v.rbox(0.24, 0.06, 0.24, -0.34, 0.03, 0, 0x8f8a80, 0.02);
  v.rbox(0.13, 1.5, 0.13, -0.34, 0.77, 0, WOOD, 0.02);
  v.rbox(1.0, 0.12, 0.12, 0, 1.42, 0, WOOD, 0.02);
  v.rbox(0.07, 0.5, 0.07, -0.16, 1.2, 0, 0x5f4026, 0.01, 0, 0, -0.75);         // a brace
  g.add(v.mesh());
  iron.cyl(0.008, 0.008, 0.18, 0, -0.09, 0, IRON);                             // its chain
  iron.torus(0.03, 0.007, Math.PI * 2, 0, -0.2, 0, IRON);
  iron.cone(0.095, 0.09, 0, -0.27, 0, IRON);
  iron.cyl(0.1, 0.1, 0.02, 0, -0.325, 0, IRON);
  for (const [x, z] of [[-0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]]) iron.cyl(0.009, 0.009, 0.22, x, -0.44, z, IRON);
  iron.cyl(0.1, 0.085, 0.03, 0, -0.565, 0, IRON);
  glass.cyl(0.08, 0.08, 0.21, 0, -0.44, 0, 0xffffff);
  hang.add(iron.mesh());
  nightGlass(hang, glass);
  lampLight(hang, 0, -0.44, 0, 0.95, 2.2, 0.95);
  hang.position.set(0.28, 1.36, 0);
  g.add(hang);
  const ph = Math.random() * 6;
  return t => { hang.rotation.z = Math.sin(t * 1.2 + ph) * 0.045; };
}
function buildCampfire(g) {
  const LOG = 0x6a4428, v = new VB(0.6), f = new THREE.Group();
  v.cyl(0.3, 0.32, 0.02, 0, 0.01, 0, 0x4a4440);                                // the ash
  for (let i = 0; i < 10; i++) {                                               // a ring of stones
    const a = i / 10 * Math.PI * 2;
    v.ball(0.105, 0.075, 0.09, Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42, [0x8f8a80, 0x7c7870, 0xa39e92][i % 3], 0, -a, 0);
  }
  for (const a of [0.5, 2.6, 4.7]) {                                           // the logs, stacked like a tent
    v.cyl(0.035, 0.045, 0.56, Math.cos(a) * 0.13, 0.2, Math.sin(a) * 0.13, LOG, -Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6);
    v.cyl(0.045, 0.045, 0.5, Math.cos(a + 1) * 0.1, 0.07, Math.sin(a + 1) * 0.1, LOG, 0, a, Math.PI / 2);
  }
  g.add(v.mesh());
  for (const [x, z, k] of [[0, 0, 1.9], [0.11, 0.06, 1.2], [-0.1, 0.07, 1.1], [0.01, -0.11, 1.25]]) {
    const outer = new THREE.Mesh(FLAME_GEO, FLAME_MAT), inner = new THREE.Mesh(FLAME_GEO, EMBER_MAT);
    outer.position.set(x, (k - 1) * 0.15, z);
    outer.scale.setScalar(k);
    inner.position.set(x, (k - 1) * 0.15 - 0.04 * k, z);
    inner.scale.setScalar(k * 0.55);
    for (const m of [outer, inner]) { m.layers.set(GLOW_LAYER); f.add(m); }
  }
  f.position.y = 0.3;
  f.userData.flame = true;
  g.add(f);
  glowAt(g, 0, 0.5, 0, 0xffb45a, 1.8);
  const ph = Math.random() * 6;
  lamps.push({ o: f, r: 3.2, s: 1.15, torch: true, ph });
  lamps.push({ o: f, r: 0.55, s: 1.2, torch: true, flame: true, ph });
}
// ---------- the Dance Square ----------
// Fishing Mastery's rewards. Catch every fish on Classic and the square is yours to place.
// The other three songs each add something to it, and each can be switched on and off.
const danceHas = id => !!store.get('bl-dance', {})[id];
const DANCE_K = 0.82;   // it's built big, and set down a size that fits on the farm
function buildDanceSquare(g) {
  g.scale.setScalar(DANCE_K);
  const v = new VB(0.6), STONE = 0xc9c1b4, STONE_D = 0xb3aa9b, POST = 0x6a4a34, floorW = 4.8, floorD = 3.6;
  v.rbox(6, 0.08, 4.6, 0, 0.04, 0, STONE, 0.04);                               // the paving
  for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) v.rbox(0.47, 0.012, 0.47, -2.75 + i * 0.5, 0.086, -2 + j * 0.5, STONE_D, 0.01);
  const corners = [[-2.85, -2.15], [2.85, -2.15], [2.85, 2.15], [-2.85, 2.15]];
  const roof = danceHas('roof');
  for (const [x, z] of corners) {
    v.cyl(0.07, 0.09, roof ? 3.1 : 1.9, x, roof ? 1.55 : 0.95, z, POST);       // posts, taller to carry the festival roof
    v.ball(0.13, 0.1, 0.13, x, 0.1, z, STONE_D);
  }
  g.add(v.mesh());
  const lights = new VB(0.6), COLS = [0xffd23f, 0xff7fb8, 0x7fd0ff, 0x7ad653];
  corners.forEach(([x, z], c) => {                                             // strings of bulbs from post to post
    const [x2, z2] = corners[(c + 1) % 4];
    for (let i = 1; i < 9; i++) {
      const u = i / 9, bx = lerp(x, x2, u), bz = lerp(z, z2, u), by = 1.84 - Math.sin(u * Math.PI) * 0.26, col = COLS[i % 4];
      lights.ball(0.05, 0.065, 0.05, bx, by, bz, col);
      if (i % 2) glowAt(g, bx, by, bz, col, 0.42);
    }
  });
  const bulbs = lights.mesh(MARKER_MAT);
  bulbs.castShadow = false;
  bulbs.layers.set(GLOW_LAYER);
  g.add(bulbs);
  const pool = new THREE.Object3D();
  pool.position.set(0, 0.5, 0);
  g.add(pool);
  lamps.push({ o: pool, r: 4, s: 0.7, y: 0.4 });
  const moves = [];
  if (danceHas('booth')) moves.push(buildDjBooth(g));
  if (danceHas('led')) moves.push(buildLedFloor(g, floorW, floorD));
  if (roof) moves.push(buildFestivalRoof(g));
  return t => { for (const m of moves) m(t); };
}
function buildDjBooth(g) {
  const v = new VB(0.6), BLACK = 0x26222c, STEEL = 0x8a8f98, leds = new VB(0.6), z = -2.85;
  v.rbox(2.2, 0.08, 0.7, 0, 0.5, z, 0xd9b98a, 0.02);                           // the table...
  v.rbox(2.1, 0.46, 0.6, 0, 0.26, z, BLACK, 0.02);                             // ...its front...
  for (const x of [-0.62, 0.62]) {                                             // ...and two turntables
    v.cyl(0.25, 0.25, 0.04, x, 0.56, z, 0x3a3440);
    v.cyl(0.21, 0.21, 0.012, x, 0.585, z, 0x15131a);
    v.rbox(0.03, 0.02, 0.26, x + 0.2, 0.6, z - 0.04, STEEL, 0.008, 0, 0.4, 0);
  }
  v.rbox(0.42, 0.05, 0.42, 0, 0.56, z, 0x3a3440, 0.01);                        // the mixer
  for (const s of [-1, 1]) {                                                   // speakers either side
    v.rbox(0.56, 1.3, 0.52, s * 1.5, 0.71, z, BLACK, 0.03);
    v.cyl(0.21, 0.21, 0.04, s * 1.5, 0.48, z + 0.27, STEEL, Math.PI / 2, 0, 0);
    v.cyl(0.12, 0.12, 0.04, s * 1.5, 0.98, z + 0.27, STEEL, Math.PI / 2, 0, 0);
  }
  g.add(v.mesh());
  for (let i = -3; i <= 3; i++) leds.rbox(0.22, 0.09, 0.02, i * 0.27, 0.27, z + 0.31, [0xff4fd8, 0x4fd8ff, 0x7dff5a][(i + 3) % 3], 0.01);   // lights along the front
  const front = leds.mesh(MARKER_MAT);
  front.castShadow = false;
  front.layers.set(GLOW_LAYER);
  g.add(front);
  return () => { front.visible = !music || music.levels()[0] > 0.25; };   // flashing with the bass
}
// Rows of tiles lit from the song itself: rings ripple out on the beat in the song's colours,
// and the bass sets how bright they burn.
const LED_SONGS = { winter: [0.98, 0.36], classic: [0.12, 0.92], dnb: [0.46, 0.33], house: [0.9, 0.6], psy: [0.78, 0.3] };
function buildLedFloor(g, w, d) {
  const cols = 12, rows = 9, tw = w / cols, td = d / rows, geo = new THREE.BoxGeometry(tw * 0.9, 0.03, td * 0.9);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tiles = new THREE.InstancedMesh(geo, mat, cols * rows), m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    tiles.setMatrixAt(i * rows + j, m.makeTranslation((i - (cols - 1) / 2) * tw, 0.105, (j - (rows - 1) / 2) * td));
    tiles.setColorAt(i * rows + j, c.setRGB(0.06, 0.05, 0.1));
  }
  tiles.layers.set(GLOW_LAYER);
  tiles.castShadow = false;
  g.add(tiles);
  return t => {
    const lv = music ? music.levels() : [0.3, 0.2, 0.1], beats = music ? music.heard().pos / BEAT : t * 1.4;
    const [a, b] = LED_SONGS[music?.style] || LED_SONGS.classic;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = (i - (cols - 1) / 2) / 2.2, z = (j - (rows - 1) / 2) / 1.6, r = Math.hypot(x, z);
      const ring = (((r - beats) % 3) + 3) % 3 < 1, spark = (i * 7 + j * 13 + Math.floor(beats * 2) * 5) % 11 === 0;
      c.setHSL(ring ? a + r * 0.03 : b, 1, 0.12 + (ring ? 0.2 + lv[0] * 0.55 : lv[1] * 0.28) + (spark ? lv[2] * 0.7 : 0));
      tiles.setColorAt(i * rows + j, c);
    }
    tiles.instanceColor.needsUpdate = true;
  };
}
// Stretched lycra sails from the posts to two tall masts, printed with glowing psytrance swirls.
function buildFestivalRoof(g) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const k = c.getContext('2d'), mid = 128;
  k.fillStyle = '#17062e';
  k.fillRect(0, 0, 256, 256);
  [['#ff2fd0', 0], ['#2fe8ff', 2.1], ['#b6ff2f', 4.2]].forEach(([col, off]) => {
    k.strokeStyle = col;
    k.lineWidth = 7;
    k.beginPath();
    for (let a = 0; a < 15; a += 0.08) {
      const r = a * 12, x = mid + Math.cos(a + off) * r, y = mid + Math.sin(a + off) * r;
      if (a) k.lineTo(x, y); else k.moveTo(x, y);
    }
    k.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true, opacity: 0.58, depthWrite: false });
  const sail = (a, b, tip, drop) => {   // a point at the mast, swept down in a curve to two posts
    const n = 10, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const u = i / n, v = j / n, sag = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * drop;
      const px = lerp(lerp(tip[0], a[0], u), lerp(tip[0], b[0], u), v), pz = lerp(lerp(tip[1], a[1], u), lerp(tip[1], b[1], u), v);
      pos.push(px, lerp(tip[2], a[2], u) - sag, pz);
      uv.push(u, v);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const p = i * (n + 1) + j, q = p + n + 1;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat);
    m.layers.set(GLOW_LAYER);
    m.castShadow = false;
    return m;
  };
  const h = 3.05, top = 4.2, A = [-2.85, -2.15, h], B = [2.85, -2.15, h], C = [2.85, 2.15, h], D = [-2.85, 2.15, h], L = [-1.1, 0, top], R = [1.1, 0, top];
  const group = new THREE.Group();
  group.add(sail(A, D, L, 0.3), sail(B, C, R, 0.3), sail(A, B, [0, -0.85, 3.7], 0.22), sail(D, C, [0, 0.85, 3.7], 0.22));
  g.add(group);
  const masts = new VB(0.6);
  for (const [x, z, y] of [L, R]) masts.cyl(0.05, 0.08, y, x, y / 2, z, 0x4a4250);
  g.add(masts.mesh());
  for (const [x, z, y] of [L, R]) glowAt(g, x, y - 0.5, z, 0xff4fd8, 2.2);
  return t => { group.scale.y = 1 + Math.sin(t * 1.2) * 0.012; };
}
// Stand on the square and you dance: everyone who's stopped there hops on the beat, turning
// from side to side. Now and then a farm hopper wanders over to join in (the host decides).
const dance = { beat: -1, next: 6, flip: 1 };
// Tap the floor and your hopper hops over to dance right there; tap the DJ Booth and they hop up
// behind the decks. Either way the close-up camera comes round to watch, until you hop off.
function goDance(w, at, x, z) {
  const dq = farm.pieces.dancesquare;
  if (!w || !dq || decor.on || w.fishing || w.sit || w.flip || w.skate) return;
  if (w.groove) endGroove(w);
  if (at === 'booth') [x, z] = pieceToFarm(dq, 0, -1.55);   // the front of the booth, then up and round behind it
  hopToward(w.key, x, z);
  w.grooveGo = { at, x, z };
}
function startGroove(w, at) {
  const dq = farm.pieces.dancesquare;
  w.groove = { at };
  w.wait = Infinity;
  if (at === 'booth') {
    const [x, z] = pieceToFarm(dq, 0, -2.85);
    landLeap(w, x, z, 0.4, 0);
    if (GUEST) guestNet.send({ t: 'leap', x, z, up: 0.4 }); else toGuests({ t: 'leap', k: w.key, x, z, up: 0.4, y: 0 });
  }
  w.face = dq.r * Math.PI / 2 + Math.PI;   // facing the crowd
  document.body.classList.add('dancing');
  $('swingOff').setAttribute('aria-label', t('danceOffAria'));
  sfx.hop(w.id);
}
function endGroove(w) {
  if (!w?.groove) return;
  const dq = farm.pieces.dancesquare, booth = w.groove.at === 'booth';
  w.groove = null;
  w.wait = rand(1, 3);
  document.body.classList.remove('dancing');
  $('swingOff').setAttribute('aria-label', t('swingOffAria'));
  if (booth && dq) {   // back round to the front of the booth
    const [x, z] = pieceToFarm(dq, 0, -1.55);
    landLeap(w, x, z, 0.4, 0);
    if (GUEST) guestNet.send({ t: 'leap', x, z, up: 0.4 }); else toGuests({ t: 'leap', k: w.key, x, z, up: 0.4, y: 0 });
  }
}
function leaveCloseUp() {   // the hop-off button, Space or Escape, A or B
  const me = walkerOf(myKey());
  if (me?.skate) endSkate(me); else if (me?.groove) endGroove(me); else dismount(me);
}
function updateDance(dt, t) {
  const p = farm.pieces.dancesquare;
  const me = walkerOf(myKey());
  if (me?.groove && (!p || decor.on || game.state !== 'farm')) endGroove(me);
  if (me?.grooveGo && !me.leap && !me.goal) {   // arrived (or gave up on the way)
    const G = me.grooveGo;
    me.grooveGo = null;
    if (p && Math.hypot(me.x - G.x, me.z - G.z) < 0.7) startGroove(me, G.at);
  }
  if (!p || decor.on) return;
  const beat = Math.floor((music ? music.heard().pos : t) / BEAT);
  if (beat !== dance.beat) {
    dance.beat = beat;
    dance.flip = -dance.flip;
    const a = p.r * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (const w of farm.walkers) {
      const dx = w.x - p.x, dz = w.z - p.z, lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
      if (Math.abs(lx) > 2.4 || Math.abs(lz) > 1.8 || w.leap || w.goal || w.sit || w.flip || w.fishing || w.show || w.swingGo || w.skate || w.hidden || Math.hypot(w.tx - w.x, w.tz - w.z) > 0.1) continue;
      w.hop = 0.4;
      w.face = p.r * Math.PI / 2 + Math.PI + dance.flip * 0.5;
    }
    if (me?.groove?.at === 'booth' && !me.leap) {   // at the decks: a nod on every beat, a sway from side to side
      me.hop = 0.22;
      me.face = p.r * Math.PI / 2 + Math.PI + dance.flip * 0.22;
    }
  }
  if (GUEST || (dance.next -= dt) > 0) return;
  dance.next = rand(5, 12);
  const free = farm.walkers.filter(w => !w.hidden && !w.leap && !w.goal && !w.sit && !w.flip && !w.fishing && !w.show && !w.swingGo && !w.skate && !w.skateGo && !playerMarks().some(([o]) => o === w));
  const w = free[Math.floor(rnd() * free.length)];
  if (!w) return;
  const [x, z] = pieceToFarm(p, rand(-2, 2), rand(-1.5, 1.55));
  if (!pathClear(w.x, w.z, x, z)) return;
  w.tx = x; w.tz = z; w.dance = true;
  toGuests({ t: 'walk', k: w.key, x: w.x, z: w.z, tx: x, tz: z });
}
// ---------- the skating rink ----------
// Up to six hoppers at a time glide round the ice together, evenly spaced (slot 0 to 5), leaning
// into the turns. Tap the rink, hop up to it and press X, or just hop onto the ice, and yours
// joins in with the close-up camera; a tap or a hop is a spinning jump, and back (or the hop-off
// button) steps off. Farm hoppers come and go, and make room when a player wants on. Like the
// swing, a guest says they're on and the host tells everyone (it has the last word on slots).
const SKATERS = 6, rink = { next: 5 };
const rinkDoor = () => pieceToFarm(farm.pieces.rink, 0, 2.7);
function onIce(x, z) {
  const p = farm.pieces.rink;
  if (!p) return false;
  const [a, b, c, d] = worldRect(PIECES.rink.block, p.x, p.z, p.r);
  return x > a - 0.25 && x < b + 0.25 && z > c - 0.25 && z < d + 0.25;
}
function freeIce(w) {
  const used = farm.walkers.filter(o => o !== w && o.skate).map(o => o.skate.slot);
  return Array.from({ length: SKATERS }, (_, i) => i).find(i => !used.includes(i));
}
const canSkate = w => w && farm.pieces.rink && !decor.on && !w.hidden && !w.fishing && !w.sit && !w.flip && !w.skate && !w.inside && !w.band;
function tellSkate(w, on, slot = w.skate?.slot || 0) {
  const m = { t: 'skate', k: w.key, on, slot };
  if (!GUEST) toGuests(m);
  else if (w.key === myKey()) guestNet.send(m);
}
function goSkate(w) {   // over to the way on, then onto the ice
  if (!canSkate(w)) return;
  if (w.groove) endGroove(w);
  const [x, z] = rinkDoor();
  if (Math.hypot(w.x - x, w.z - z) < 0.5 || blockedAt(x, z)) { startSkate(w); return; }
  hopToward(w.key, x, z);
  w.skateGo = { x, z };
}
function startSkate(w, stay = Infinity) {   // false if the ice is full
  w.skateGo = null;
  if (!canSkate(w)) return false;
  let slot = freeIce(w);
  if (slot === undefined && aPlayer(w)) {   // full: a farm hopper gives up their place to a player
    const o = farm.walkers.find(c => c.skate && !aPlayer(c));
    if (o) { slot = o.skate.slot; if (GUEST) o.skate = null; else endSkate(o); }
  }
  if (slot === undefined) { if (w.key === myKey()) { sfx.bump(); bettySays(t('rinkFull')); } return false; }
  iceOn(w, slot, stay);
  tellSkate(w, true);
  sfx.glide();
  if (w.key === myKey()) {
    document.body.classList.add('dancing');
    $('swingOff').setAttribute('aria-label', t('rinkOffAria'));
    $('swingHint').textContent = t('rinkHint');
  }
  return true;
}
function iceOn(w, slot, stay = Infinity) {
  w.leap = w.goal = w.path = w.queued = null;
  w.swingGo = false;
  w.hop = 0;
  w.skate = { slot, stay, k: 0, x0: w.x, z0: w.z, trick: 0 };
}
function offIce(w) {   // this screen's bits, however they came off
  w.skate = null;
  w.m.inner.rotation.set(0, 0, 0);
  if (w.key !== myKey()) return;
  document.body.classList.remove('dancing');
  $('swingOff').setAttribute('aria-label', t('swingOffAria'));
  $('swingHint').textContent = t('swingLook');
}
function endSkate(w) {   // off at the way on, or wherever's clear if something's in it
  if (!w?.skate) return;
  tellSkate(w, false);
  offIce(w);
  let [x, z] = farm.pieces.rink ? rinkDoor() : [w.x, w.z];
  x += rand(-0.5, 0.5);
  if (blockedAt(x, z)) { const at = { x: 0, z: 0 }; freeSpot(at); [x, z] = [at.x, at.z]; }
  landLeap(w, x, z, 0.4, 0);
  if (GUEST) guestNet.send({ t: 'leap', x, z, up: 0.4 }); else toGuests({ t: 'leap', k: w.key, x, z, up: 0.4, y: 0 });
  w.wait = rand(2, 5);
}
function spinJump(w, told = false) {
  if (!w?.skate || w.skate.trick > 0) return;
  w.skate.trick = 0.8;
  sfx.hop(w.id);
  if (told) return;
  const m = { t: 'spin', k: w.key };
  if (!GUEST) toGuests(m); else if (w.key === myKey()) guestNet.send(m);
}
const _ice = new THREE.Vector3();
function skatePose(w, dt, t) {
  const p = farm.pieces.rink, S = w.skate;
  if (!p) { offIce(w); w.y = 0; return; }
  // round the oval, everyone at the same pace so nobody bumps, each on a slightly different line
  const a = t * 0.62 + Math.sin(t * 0.31) * 0.35 + S.slot * Math.PI * 2 / SKATERS, q = 0.72 + 0.13 * Math.sin(a * 2 + S.slot * 2.1);
  const [x, z] = pieceToFarm(p, Math.cos(a) * winter.RINK[0] * q, Math.sin(a) * winter.RINK[1] * q);
  S.k = Math.min(1, S.k + dt * 1.6);
  const e = S.k * S.k * (3 - 2 * S.k), nx = lerp(S.x0, x, e), nz = lerp(S.z0, z, e), dx = nx - w.x, dz = nz - w.z;
  if (Math.hypot(dx, dz) > 0.0005) w.face = Math.atan2(-dx, -dz);
  w.x = w.tx = nx; w.z = w.tz = nz;
  const { inner, group, tails } = w.m, stride = Math.sin(t * 3.4 + S.slot * 1.7);
  let spin = 0, up = 0;
  if (S.trick > 0) {
    S.trick = Math.max(0, S.trick - dt);
    const u = 1 - S.trick / 0.8;
    up = Math.sin(Math.PI * u) * 0.75;
    spin = Math.PI * 4 * (u * u * (3 - 2 * u));
    if (S.trick === 0) { group.getWorldPosition(_ice); burst(_ice.x, 0.12, _ice.z, [0xffffff, 0xd6f3ff], 8, 1.2, 2, 0.06, 0.5, true); sfx.glide(); }
  } else if (Math.random() < dt * 1.5) { group.getWorldPosition(_ice); burst(_ice.x, 0.1, _ice.z, [0xffffff, 0xd6f3ff], 1, 0.5, 1, 0.045, 0.4, true); }
  w.y = 0.07;
  inner.position.y = lerp(0.35 * Math.sin(Math.PI * e) * (S.k < 1 ? 1 : 0), 0, 0) + up;   // a hop on to start with
  inner.rotation.z = up ? 0 : 0.13 + stride * 0.09;   // leaning into the turn, foot to foot
  inner.rotation.y = up ? 0 : stride * 0.16;
  let da = w.face - (group.rotation.y - (S.spun || 0));
  da = Math.atan2(Math.sin(da), Math.cos(da));
  const turn = group.rotation.y - (S.spun || 0) + da * Math.min(1, dt * 9);
  S.spun = spin;
  group.rotation.y = turn + spin;
  group.position.set(w.x, w.y, w.z);
  for (const tl of tails) tl.rotation[tl.userData.axis || 'z'] = tl.userData.side * (stride * 0.16 + (up ? 0.5 : 0));
  if ((S.stay -= dt) <= 0 && !GUEST) endSkate(w);
}
function updateRink(dt) {
  const p = farm.pieces.rink, me = walkerOf(myKey());
  if (me?.skate && (!p || decor.on || game.state !== 'farm')) endSkate(me);
  if (!p || decor.on) return;
  for (const w of farm.walkers) {   // arrived at the way on (or gave up on the way)
    const G = w.skateGo;
    if (!G || w.leap || w.goal || Math.hypot(w.tx - w.x, w.tz - w.z) > 0.1) continue;
    w.skateGo = null;
    if (Math.hypot(w.x - G.x, w.z - G.z) < 0.8) startSkate(w, G.stay);
  }
  if (GUEST || (rink.next -= dt) > 0) return;   // now and then a farm hopper fancies a skate (the host decides); there's always a place or two left
  rink.next = rand(4, 11);
  if (farm.walkers.filter(w => w.skate || w.skateGo).length >= SKATERS - 1) return;
  const [x, z] = rinkDoor(), free = farm.walkers.filter(w => idleHopper(w) && pathClear(w.x, w.z, x, z)), w = free[Math.floor(rnd() * free.length)];
  if (!w) return;
  w.tx = x; w.tz = z;
  w.skateGo = { x, z, stay: rand(18, 40) };
  toGuests({ t: 'walk', k: w.key, x: w.x, z: w.z, tx: x, tz: z });
}
const idleHopper = w => !w.hidden && !w.leap && !w.goal && !w.sit && !w.flip && !w.fishing && !w.show && !w.swingGo && !w.skate && !w.skateGo && !w.band && !playerMarks().some(([o]) => o === w);
function skateRemote(w, m) {   // someone else's device says they're on the ice, or off it
  if (!w) return;
  if (!m.on) { if (w.skate) offIce(w); return; }
  let slot = clamp(m.slot | 0, 0, SKATERS - 1);
  const o = farm.walkers.find(c => c !== w && c.skate?.slot === slot);
  if (o && !GUEST) {   // the host sorts out a clash: a farm hopper steps off, or they get another place
    if (!aPlayer(o)) endSkate(o);
    else {
      slot = freeIce(w);
      if (slot === undefined) { const f = farm.walkers.find(c => c.skate && !aPlayer(c)); if (f) { slot = f.skate.slot; endSkate(f); } }
    }
  } else if (o) offIce(o);
  if (slot === undefined) return false;
  if (w.skate) w.skate.slot = slot; else iceOn(w, slot);
  return slot;
}

// Chef Salmón, who runs the bar: a Spanish grizzly in his whites and tall hat, with a red
// and gold neckerchief and a neat moustache.
function buildChef(g) {
  const FUR = 0x7a4f2c, FUR_D = 0x54341b, MUZZLE = 0xdcb88e, WHITE = 0xfaf7ef, v = new VB(0.6), chef = new THREE.Group();
  v.ball(0.27, 0.34, 0.21, 0, 0.62, 0, WHITE);                                 // his chef's jacket
  for (const y of [0.5, 0.62, 0.74]) v.ball(0.016, 0.016, 0.01, 0, y, 0.205, 0x8a8f98);
  for (const s of [-1, 1]) {
    v.ball(0.085, 0.2, 0.085, s * 0.27, 0.68, 0.08, WHITE, -0.7, 0, s * 0.35);  // arms, reaching for the board
    v.ball(0.075, 0.06, 0.08, s * 0.2, 0.84, 0.25, FUR);                       // paws
  }
  v.torus(0.135, 0.03, Math.PI * 2, 0, 0.92, 0, 0xc8102e, Math.PI / 2, 0, 0);   // his neckerchief
  v.ball(0.04, 0.035, 0.03, 0, 0.9, 0.14, 0xffc400);
  v.ball(0.21, 0.2, 0.2, 0, 1.09, 0, FUR);                                     // head
  v.ball(0.1, 0.075, 0.09, 0, 1.04, 0.17, MUZZLE);
  v.ball(0.038, 0.028, 0.025, 0, 1.08, 0.255, 0x2a1c14);                       // nose
  for (const s of [-1, 1]) {
    v.ball(0.07, 0.07, 0.04, s * 0.17, 1.26, 0, FUR);                          // round ears
    v.ball(0.04, 0.04, 0.02, s * 0.17, 1.26, 0.03, MUZZLE);
    v.ball(0.019, 0.022, 0.012, s * 0.08, 1.15, 0.18, 0x20140e);               // eyes
    v.ball(0.05, 0.012, 0.018, s * 0.05, 1.03, 0.25, FUR_D, 0, 0, s * 0.3);     // moustache
  }
  v.cyl(0.13, 0.12, 0.09, 0, 1.28, 0, WHITE);                                  // his tall hat
  v.ball(0.18, 0.11, 0.18, 0, 1.38, 0, WHITE);
  chef.add(v.mesh());
  const legs = [-1, 1].map(s => {                                              // dark trousers, swung from the hip
    const leg = new VB(0.6), hip = new THREE.Group();
    leg.cyl(0.075, 0.06, 0.24, 0, -0.12, 0, 0x3a3440);
    leg.ball(0.075, 0.04, 0.115, 0, -0.26, 0.03, 0x2a2430);
    hip.add(leg.mesh());
    hip.position.set(s * 0.1, 0.3, 0);
    chef.add(hip);
    return hip;
  });
  chef.position.set(0.42, 0.08, -0.14);
  chef.userData = { legs, yaw: 0, floor: 0.08, stride: 0, busy: 1, way: [], left: null };
  g.add(chef);
  return chef;
}
// His day, in the bar's own space: [x, z, which way he faces, how long he stays]. He potters
// between the jobs behind the bar, and now and then comes out from the tree end for a stroll
// right round the building, stopping to look over the stools and to admire his redbud.
const CHEF_SPEED = 0.75;
const CHEF_JOBS = [[0.42, -0.14, 0, 6], [-0.3, -0.14, 0, 4], [0.6, -0.14, Math.PI, 4], [-0.35, -0.34, -Math.PI / 2, 3.5]];   // the board, the rolls, the prep counter, the fridge
const CHEF_LAP = [[1.3, -0.14], [1.52, 0.05], [1.68, 0.6], [1.68, 1.22], [0, 1.22, 0, 3], [-1.6, 1.22], [-1.6, -1.12], [2.25, -1.12], [2.25, -0.3, -Math.PI / 2, 3.5], [2.25, 0.9], [1.68, 1.22], [1.68, 0.6], [1.52, 0.05], [1.3, -0.14]];
function chefLapClear() {   // the lap takes in a little ground past the bar: he stays in if something's been built there
  const p = farm.pieces.sushi, B = FARM_BOUNDS;
  return CHEF_LAP.every(([ax, az], i) => {
    const [bx, bz] = CHEF_LAP[i + 1] || [ax, az];
    for (let k = 0; k < 8; k++) {
      const [x, z] = pieceToFarm(p, lerp(ax, bx, k / 8), lerp(az, bz, k / 8));
      if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1 || blockedAt(x, z, p)) return false;
    }
    return true;
  });
}
function chefPlan() {   // Math.random: he's only for looking at, so he leaves the game's own dice alone
  const jobs = [...CHEF_JOBS].sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 2));
  return Math.random() < 0.6 && chefLapClear() ? [...jobs, ...CHEF_LAP] : jobs;
}
function updateChef(chef, dt, t) {
  const c = chef.userData, p = chef.position;
  if (!c.way.length) c.way = chefPlan();
  const [x, z, face, wait] = c.way[0], d = Math.hypot(x - p.x, z - p.z), walking = d > 0.01;
  let want = c.yaw;
  if (walking) {
    const step = Math.min(d, CHEF_SPEED * dt);
    p.x += (x - p.x) / d * step;
    p.z += (z - p.z) / d * step;
    want = Math.atan2(x - p.x, z - p.z);
  } else {
    if (face !== undefined) want = face;
    c.left ??= wait || 0;
    if ((c.left -= dt) <= 0) { c.way.shift(); c.left = null; }
  }
  const turn = want - c.yaw;
  c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
  c.busy += ((walking ? 0 : 1) - c.busy) * Math.min(1, dt * 4);
  c.stride += ((walking ? 0.65 : 0) - c.stride) * Math.min(1, dt * 10);
  c.legs[0].rotation.x = Math.sin(t * 8.5) * c.stride;
  c.legs[1].rotation.x = -c.legs[0].rotation.x;
  c.floor += ((Math.abs(p.x) < 1.48 && Math.abs(p.z) < 0.98 ? 0.08 : 0) - c.floor) * Math.min(1, dt * 10);   // up onto the stone floor and down again
  chef.rotation.y = c.yaw + Math.sin(t * 0.6) * 0.28 * c.busy;
  chef.position.y = c.floor + Math.abs(Math.sin(t * (walking ? 8.5 : 2.4))) * (walking ? 0.03 : 0.014);
}
function stageK() { return farm.stageBuilt && ownedDecor.has('bigstage') ? BIG_STAGE : 1; }
function buildStage() {
  const g = farm.stage;
  if (!g) return;
  clearPiece(g);
  g.scale.setScalar(stageK());
  const v = new VB(0.6), WOOD = 0x9c6b3c, WOOD_D = 0x7a4f2c, CURTAIN = 0x7d58d6, CURTAIN_L = 0x9b74ee;
  if (!farm.stageBuilt) {                                                     // a plot with a sign that has a music note on it
    v.rbox(2.3, 0.05, 1.8, 0, 0, 0, 0xc9a06a, 0.2);
    for (const [x, z] of [[-1.1, -0.85], [1.1, -0.85], [1.1, 0.85], [-1.1, 0.85]]) {
      v.cyl(0.03, 0.03, 0.42, x, 0.21, z, 0xf4ead8);
      v.ball(0.045, 0.03, 0.045, x, 0.43, z, 0xbd96ff);
    }
    v.cyl(0.03, 0.03, 0.7, 0, 0.35, 0.5, WOOD);
    v.rbox(0.56, 0.4, 0.05, 0, 0.75, 0.52, 0xf4ead8, 0.05);
    v.ball(0.07, 0.055, 0.03, -0.05, 0.66, 0.56, 0x3a2442);                   // a note: head, stem, flag
    v.rbox(0.02, 0.24, 0.02, 0.01, 0.78, 0.56, 0x3a2442, 0.005);
    v.rbox(0.09, 0.03, 0.02, 0.05, 0.88, 0.56, 0x3a2442, 0.005, 0, 0, -0.5);
    g.add(v.mesh());
    costTag(g, STAGE_COST, 0, 1.55, 0.5);
    return;
  }
  v.rbox(2.4, 0.3, 1.8, 0, 0.15, 0, WOOD, 0.05);                              // the stage floor
  for (let i = -3; i <= 3; i++) v.rbox(0.02, 0.01, 1.78, i * 0.33, 0.305, 0, WOOD_D, 0.005);
  v.rbox(0.8, 0.15, 0.32, 0, 0.075, 1.02, WOOD_D, 0.04);                       // step up
  v.rbox(2.4, 1.5, 0.12, 0, 1.05, -0.85, CURTAIN, 0.04);                       // curtain at the back, in folds
  for (let i = 0; i < 9; i++) v.cyl(0.11, 0.11, 1.45, -1.05 + i * 0.26, 1.03, -0.76, i % 2 ? CURTAIN : CURTAIN_L);
  v.rbox(1.5, 0.36, 0.08, 0, 1.92, -0.74, 0xfff1d8, 0.08);                     // a sign over the stage, with stars
  for (const s of [-1, 1]) {
    v.cyl(0.05, 0.05, 1.8, s * 1.13, 1.1, 0.82, WOOD_D);                       // front posts
    v.rbox(0.38, 0.55, 0.32, s * 0.82, 0.58, -0.4, 0x3a2f45, 0.05);            // speakers
    v.cyl(0.12, 0.12, 0.03, s * 0.82, 0.5, -0.23, 0x1d1626, Math.PI / 2, 0, 0);
    v.cyl(0.06, 0.06, 0.03, s * 0.82, 0.73, -0.23, 0x1d1626, Math.PI / 2, 0, 0);
  }
  // The lights: bulbs strung between the posts and the four on the sign. Unlit, so
  // they keep their colours, and after dark each one glows softly in its own colour.
  const bulbs = new VB(0.6), lit = [];
  for (let i = 0; i <= 10; i++) {
    const x = -1.13 + i * 0.226, y = 1.95 - Math.sin(i / 10 * Math.PI) * 0.22, c = [0xffd24a, 0xff7fb8, 0x7fd0ff, 0x7ad653][i % 4];
    bulbs.ball(0.045, 0.06, 0.045, x, y, 0.82, c);
    lit.push([x, y, 0.82, c, 0.46]);
  }
  [[-0.5, 0xff7fb8], [-0.17, 0x7fd0ff], [0.17, 0xffd24a], [0.5, 0x7ad653]].forEach(([x, c]) => { bulbs.ball(0.07, 0.07, 0.03, x, 1.92, -0.69, c); lit.push([x, 1.92, -0.66, c, 0.42]); });
  const glow = bulbs.mesh(MARKER_MAT);
  glow.castShadow = false;
  glow.layers.set(GLOW_LAYER);
  g.add(glow);
  for (const [x, y, z, c, size] of lit) glowAt(g, x, y, z, c, size);
  // Stage lighting: a spotlight on top of each front post, crossing to light the middle
  // of the stage. After dark their beams show and plain white light falls where they
  // land, and softly over the curtain, so a performer stands in the light.
  for (const sx of [-1, 1]) {
    const from = new THREE.Vector3(sx * 1.13, 2.05, 0.82), to = new THREE.Vector3(-sx * 0.3, 0.3, 0.05);
    const dir = from.clone().sub(to).normalize(), can = new THREE.Mesh(CAN_GEO, CAN_MAT);
    can.position.copy(from).addScaledVector(dir, -0.06);
    can.quaternion.setFromUnitVectors(_up, dir);
    can.castShadow = true;
    g.add(can);
    const len = from.distanceTo(to), b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.42, len, 18, 1, true), BEAM_MAT);
    b.position.copy(from).add(to).multiplyScalar(0.5);
    b.quaternion.setFromUnitVectors(_up, dir);   // the narrow end at the light
    b.layers.set(GLOW_LAYER);
    g.add(b);
    const o = new THREE.Object3D();
    o.position.copy(to);
    g.add(o);
    lamps.push({ o, r: 0.9 * stageK(), s: 1, w: -1, y: 0.4 * stageK() });
  }
  const back = new THREE.Object3D();
  back.position.set(0, 1, -0.7);
  g.add(back);
  lamps.push({ o: back, r: 1.25 * stageK(), s: 0.55, w: -1, y: stageK() });
  if (stageK() > 1) {
    const x = new VB(0.6), foot = new VB(0.6);
    x.rbox(2.44, 0.05, 0.05, 0, 0.29, 0.9, 0xe8c45c, 0.02);                    // a gold edge along the front
    for (const s of [-1, 1]) {
      x.rbox(0.36, 0.45, 0.3, s * 0.82, 1.08, -0.4, 0x3a2f45, 0.05);           // a second speaker on each
      x.cyl(0.1, 0.1, 0.03, s * 0.82, 1.08, -0.24, 0x1d1626, Math.PI / 2, 0, 0);
    }
    for (let i = 0; i < 7; i++) {                                               // footlights
      const fx = -0.9 + i * 0.3;
      x.rbox(0.12, 0.06, 0.08, fx, 0.33, 0.84, 0x2b2233, 0.02);
      foot.ball(0.035, 0.03, 0.02, fx, 0.35, 0.885, 0xfff1c4);
      glowAt(g, fx, 0.36, 0.9, 0xfff1c4, 0.22);
    }
    g.add(x.mesh());
    const fm = foot.mesh(MARKER_MAT);
    fm.castShadow = false;
    fm.layers.set(GLOW_LAYER);
    g.add(fm);
  }
  g.add(v.mesh());
  const mic = new VB(0.6);                                                     // a mic on a stand
  mic.cyl(0.015, 0.015, 0.9, 0.4, 0.75, 0.35, 0x9aa0a6);
  mic.cyl(0.12, 0.14, 0.03, 0.4, 0.31, 0.35, 0x9aa0a6);
  mic.ball(0.05, 0.065, 0.05, 0.4, 1.23, 0.35, 0x3a2f45);
  g.add(farm.stageMic = mic.mesh());
  farm.stageKit = null;
  if (organOwned()) {   // the Spooky Organ, at the back on the other side
    const organ = new THREE.Group();
    buildPipeOrgan(organ);
    organ.position.set(0.5, 0.3, -0.42);
    organ.rotation.y = -0.2;
    organ.scale.setScalar(0.5);
    g.add(organ);
  }
  if (ownedDecor.has('drums')) {   // the drum kit, at the back of the stage between the speakers
    const kit = new THREE.Group();
    buildDrumKit(kit);
    kit.position.set(-0.15, 0.3, -0.3);
    kit.scale.setScalar(STAGE_KIT);
    g.add(kit);
    farm.stageKit = kit;
  }
  farm.disco = farm.discoDots = null;
  if (ownedDecor.has('disco')) {   // the disco ball, turning on top of the sign, and its specks of light after dark
    const ball = new THREE.Group();
    buildDiscoBall(ball);
    ball.position.set(0, 1.85, -0.72);   // clear of whoever's performing
    g.add(ball);
    farm.disco = ball;
    glowAt(g, 0, 2.4, -0.68, 0xf4f8ff, 0.75);
    farm.discoDots = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(DOT_GEO, new THREE.MeshBasicMaterial({ color: [0xffffff, 0xffc8ec, 0xc8ecff, 0xfff1b8][i % 4] }));
      m.layers.set(GLOW_LAYER);
      m.rotation.x = -Math.PI / 2;
      m.userData = { a: i * 2.4, r: 0.35 + (i * 0.37) % 2 };
      g.add(m);
      return m;
    });
  }
}
// For the shop: a little Big Jam Stage, with its sign, footlights and speaker stacks.
function buildBigStageIcon(g) {
  const v = new VB(0.6), WOOD = 0x9c6b3c;
  v.rbox(2.6, 0.3, 1.6, 0, 0.15, 0, WOOD, 0.05);
  v.rbox(2.64, 0.05, 0.05, 0, 0.29, 0.8, 0xe8c45c, 0.02);
  v.rbox(2.6, 1.4, 0.12, 0, 1.0, -0.74, 0x7d58d6, 0.04);
  for (let i = 0; i < 9; i++) v.cyl(0.1, 0.1, 1.35, -1.15 + i * 0.29, 0.98, -0.66, i % 2 ? 0x7d58d6 : 0x9b74ee);
  v.rbox(1.6, 0.36, 0.08, 0, 1.85, -0.64, 0xfff1d8, 0.08);
  [[-0.5, 0xff7fb8], [-0.17, 0x7fd0ff], [0.17, 0xffd24a], [0.5, 0x7ad653]].forEach(([x, c]) => v.ball(0.07, 0.07, 0.03, x, 1.85, -0.59, c));
  for (const s of [-1, 1]) for (const y of [0.55, 1.0]) v.rbox(0.36, 0.42, 0.3, s * 0.9, y, -0.3, 0x3a2f45, 0.05);
  for (let i = 0; i < 7; i++) v.ball(0.04, 0.035, 0.03, -0.9 + i * 0.3, 0.34, 0.78, 0xfff1c4);
  const m = v.mesh();
  m.scale.setScalar(0.78);
  g.add(m);
}
// A mirrored disco ball: little silver tiles all over, a few catching colour, on a stand.
function buildDiscoBall(g) {
  const v = new VB(0.6), R = 0.2;
  v.ball(R * 0.95, R * 0.95, R * 0.95, 0, 0.55, 0, 0x6a7280);
  for (let i = 1; i < 8; i++) {
    const th = i / 8 * Math.PI, n = Math.max(4, Math.round(16 * Math.sin(th)));
    for (let j = 0; j < n; j++) {
      const ph = (j + (i % 2) * 0.5) / n * Math.PI * 2, x = Math.sin(th) * Math.cos(ph) * R, z = Math.sin(th) * Math.sin(ph) * R;
      const c = (i * 7 + j * 3) % 11 === 0 ? pick([0xffc8ec, 0xc8ecff, 0xfff1b8]) : [0xe8edf3, 0xc4ccd6, 0xf8fbff, 0xaab4c2][(i + j) % 4];
      v.box(0.07, 0.07, 0.07, x, 0.55 + Math.cos(th) * R, z, c, th, -ph, 0);
    }
  }
  v.cyl(0.025, 0.035, 0.2, 0, 0.27, 0, 0x9aa0a6);   // the stand it turns on
  v.cyl(0.08, 0.09, 0.04, 0, 0.17, 0, 0x6a7280);
  g.add(v.mesh());
}
const DOT_GEO = new THREE.CircleGeometry(0.045, 8);
// A light's own glow: a soft dot of its colour, added on top, that fades in after dark.
// One material per colour, shared, so they all brighten together.
const GLOW_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const k = c.getContext('2d'), gr = k.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.fillStyle = gr;
  k.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const GLOW_MATS = new Map();
const NIGHT_MAT = new THREE.MeshBasicMaterial({ vertexColors: true }), NIGHT_OFF = new THREE.Color(0xdcd6ca), NIGHT_ON = new THREE.Color(0xffd98a);   // lights that are plain frosted glass by day: the bar's floor panels, the lamps
const _up = new THREE.Vector3(0, 1, 0);
const CAN_GEO = new THREE.CylinderGeometry(0.07, 0.1, 0.16, 12), CAN_MAT = new THREE.MeshLambertMaterial({ color: 0x2b2233 });
// A spotlight's beam: brightest at the light, fading toward the boards.
const BEAM_MAT = new THREE.MeshBasicMaterial({
  map: (() => {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 64;
    const k = c.getContext('2d'), gr = k.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0.12)');
    k.fillStyle = gr;
    k.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(c);
  })(),
  color: 0xfff6e6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
function glowAt(g, x, y, z, color, size) {
  if (!GLOW_MATS.has(color)) GLOW_MATS.set(color, new THREE.SpriteMaterial({ map: GLOW_TEX, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  const sp = new THREE.Sprite(GLOW_MATS.get(color));
  sp.position.set(x, y, z);
  sp.scale.setScalar(size);
  sp.layers.set(GLOW_LAYER);
  g.add(sp);
}
// The lights glow after dark; the disco ball turns, and its specks of light sweep over
// the boards and the grass.
function stageTick(t) {
  const k = nightK();
  for (const m of GLOW_MATS.values()) { m.opacity = k; m.visible = k > 0.02; }
  NIGHT_MAT.color.lerpColors(NIGHT_OFF, NIGHT_ON, k);
  BEAM_MAT.opacity = 0.16 * k;
  BEAM_MAT.visible = k > 0.02;
  if (!farm.disco) return;
  farm.disco.rotation.y = t * 0.8;
  const on = nightK() > 0.05;
  for (const m of farm.discoDots) {
    const a = m.userData.a + t * 0.8, x = Math.cos(a) * m.userData.r * 1.1, z = 0.4 + Math.sin(a) * m.userData.r;
    m.visible = on && z > -0.7;
    m.position.set(x, Math.abs(x) < 1.18 && z < 0.88 ? 0.315 : 0.02, z);   // on the stage floor, or down on the grass
  }
}
// A little red drum kit: bass drum with a star on it, snare, a tom, hi-hat and a crash.
function buildDrumKit(g) {
  const v = new VB(0.6), RED = 0xd8473a, HEAD = 0xfff4e0, METAL = 0x9aa0a6, BRASS = 0xe8c45c;
  v.cyl(0.32, 0.32, 0.3, 0, 0.33, 0, RED, Math.PI / 2, 0, 0);                  // bass drum, facing out
  v.cyl(0.29, 0.29, 0.02, 0, 0.33, 0.155, HEAD, Math.PI / 2, 0, 0);
  v.torus(0.31, 0.022, Math.PI * 2, 0, 0.33, 0.16, 0xf4ead8);
  v.ball(0.07, 0.07, 0.02, 0, 0.33, 0.17, 0xffd24a);
  v.cyl(0.13, 0.13, 0.13, -0.12, 0.74, 0.04, RED, 0.45, 0, 0);                 // a tom on top
  v.cyl(0.12, 0.12, 0.01, -0.12, 0.8, 0.07, HEAD, 0.45, 0, 0);
  v.cyl(0.016, 0.016, 0.5, 0.42, 0.25, 0.18, METAL);                          // snare on its stand
  v.cyl(0.16, 0.16, 0.12, 0.42, 0.53, 0.18, 0xf4ead8);
  v.cyl(0.155, 0.155, 0.01, 0.42, 0.595, 0.18, HEAD);
  v.cyl(0.016, 0.016, 0.85, -0.46, 0.43, 0.16, METAL);                        // hi-hat
  v.cyl(0.18, 0.18, 0.012, -0.46, 0.85, 0.16, BRASS);
  v.cyl(0.18, 0.18, 0.012, -0.46, 0.83, 0.16, BRASS);
  v.cyl(0.016, 0.016, 1.05, 0.38, 0.52, -0.2, METAL);                         // crash cymbal, tipped toward you
  v.cyl(0.24, 0.24, 0.012, 0.38, 1.05, -0.2, BRASS, 0.3, 0, 0);
  g.add(v.mesh());
}

function buildBunk() {
  const g = farm.bunk;
  if (!g) return;
  clearPiece(g);
  const v = new VB(0.6);
  const LOG = 0xc98a4b, LOG_D = 0xa86c34, END = 0xf0c48a, WOOD = 0x8a5a33;
  if (!farm.bunkBuilt) {                                                     // a plot: dirt, stakes and string, a pile of logs
    v.rbox(1.9, 0.05, 1.5, 0, 0.0, 0, 0xc9a06a, 0.2);
    for (const [x, z] of [[-0.9, -0.7], [0.9, -0.7], [0.9, 0.7], [-0.9, 0.7]]) {
      v.cyl(0.03, 0.03, 0.42, x, 0.21, z, 0xf4ead8);
      v.ball(0.045, 0.03, 0.045, x, 0.43, z, 0xff7a3c);
    }
    for (const [x, z, len, ry] of [[0, -0.7, 1.8, 0], [0, 0.7, 1.8, 0], [-0.9, 0, 1.4, Math.PI / 2], [0.9, 0, 1.4, Math.PI / 2]])
      v.cyl(0.008, 0.008, len, x, 0.36, z, 0xff7a3c, 0, ry, Math.PI / 2);   // string between the stakes
    for (const [x, y, z] of [[-0.3, 0.1, 0.1], [-0.3, 0.1, -0.12], [-0.3, 0.28, -0.01]]) {     // log pile
      v.cyl(0.1, 0.1, 0.9, x, y, z, LOG, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) v.cyl(0.085, 0.085, 0.01, x + sx * 0.455, y, z, END, 0, 0, Math.PI / 2);
    }
    v.cyl(0.03, 0.03, 0.7, 0.5, 0.35, 0.45, WOOD);                           // a sign with a sunflower on it
    v.rbox(0.5, 0.34, 0.05, 0.5, 0.72, 0.47, 0xf4ead8, 0.04);
    v.cyl(0.09, 0.09, 0.03, 0.5, 0.72, 0.51, 0xffc21a, Math.PI / 2, 0, 0);
    v.cyl(0.04, 0.04, 0.035, 0.5, 0.72, 0.52, 0x7a4a1c, Math.PI / 2, 0, 0);
    g.add(v.mesh());
    costTag(g, BUNK_COST, 0.5, 1.5, 0.45);
    return;
  }
  const W = 1.8, D = 1.4, H = 1.0, r = 0.09;
  v.rbox(W + 0.16, 0.12, D + 0.16, 0, 0.06, 0, 0xb4babf, 0.05);              // stone footing
  const logs = Math.round(H / (r * 2));
  for (let i = 0; i < logs; i++) {                                           // stacked log walls, ends crossing at the corners
    const y = 0.12 + r + i * r * 2, c = i % 2 ? LOG : LOG_D;
    for (const sz of [-1, 1]) v.cyl(r, r, W + 0.24, 0, y, sz * D / 2, c, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) v.cyl(r, r, D + 0.24, sx * W / 2, y + r * 0.5, 0, i % 2 ? LOG_D : LOG, Math.PI / 2, 0, 0);
  }
  v.rbox(W - 0.1, H, D - 0.1, 0, 0.12 + H / 2, 0, LOG_D, 0.02);             // fills the gaps between logs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < logs; i++)
    v.cyl(r * 0.8, r * 0.8, 0.02, sx * (W / 2 + 0.121), 0.12 + r + i * r * 2, sz * D / 2, END, 0, 0, Math.PI / 2);   // cut log ends
  const top = 0.12 + logs * r * 2;
  v.roof(D + 0.5, W + 0.5, 0.72, 0, top + (D + 0.5) / Math.sqrt(3) / 2 * 0.72, 0, 0x5fb84a);
  v.add(prim('roofRidge', () => new THREE.CylinderGeometry(0.06, 0.06, 1, 10)), 0x3f8f2f, 0, top + (D + 0.5) / Math.sqrt(3) * 0.72 * 1.45, 0, 0, 0, Math.PI / 2, 1, W + 0.55, 1);
  v.rbox(0.42, 0.66, 0.06, -0.3, 0.45, D / 2 + 0.09, WOOD, 0.05);           // door
  v.ball(0.03, 0.03, 0.025, -0.17, 0.45, D / 2 + 0.13, 0xffd23f);
  v.cyl(0.17, 0.17, 0.05, 0.42, 0.66, D / 2 + 0.09, 0xfff1d8, Math.PI / 2, 0, 0);   // round window
  v.cyl(0.13, 0.13, 0.06, 0.42, 0.66, D / 2 + 0.1, 0xffe08a, Math.PI / 2, 0, 0);
  v.rbox(0.03, 0.26, 0.03, 0.42, 0.66, D / 2 + 0.13, WOOD, 0.01);
  v.rbox(0.26, 0.03, 0.03, 0.42, 0.66, D / 2 + 0.13, WOOD, 0.01);
  v.rbox(0.36, 0.12, 0.14, 0.42, 0.42, D / 2 + 0.16, WOOD, 0.03);          // flower box
  for (let i = 0; i < 3; i++) v.ball(0.045, 0.045, 0.045, 0.3 + i * 0.12, 0.5, D / 2 + 0.18, [0xff8a2a, 0xffd93b, 0xff6fae][i]);
  v.rbox(0.3, 0.8, 0.3, -0.55, top + 0.45, -0.25, 0x9aa0a6, 0.06);          // stone chimney
  v.rbox(0.9, 0.22, 0.06, 0, top - 0.05, D / 2 + 0.11, 0xf4ead8, 0.05);     // name board over the door
  for (let i = 0; i < 3; i++) v.ball(0.035, 0.035, 0.02, -0.18 + i * 0.18, top - 0.05, D / 2 + 0.15, [0xff7fb8, 0x5bb4ff, 0x6bd864][i]);
  v.rbox(0.9, 0.06, 0.5, -0.3, 0.03, D / 2 + 0.36, WOOD, 0.02);            // doorstep
  g.add(v.mesh());
}

// Little animated bits for the pond: fish and ducks are their own meshes so they can swim.
function fishMesh(colors) {
  const v = new VB(0.6);
  v.ball(0.14, 0.07, 0.07, 0, 0, 0, (x, y, z) => colors.length > 1 && (x > 0.04 || (z > 0.02 && x < -0.03)) ? colors[1] : colors[0]);
  v.cone(0.06, 0.12, -0.16, 0, 0, colors[0], 0, 0, Math.PI / 2);
  v.ball(0.015, 0.015, 0.015, 0.1, 0.025, 0.05, 0x111111);
  const mesh = v.mesh();
  farm.pond.add(mesh);
  return mesh;
}
function duckMesh(s) {
  const v = new VB(0.6);
  v.ball(0.2 * s, 0.12 * s, 0.13 * s, 0, 0.08 * s, 0, s > 0.8 ? 0xffffff : 0xffe46b);
  v.ball(0.09 * s, 0.09 * s, 0.09 * s, 0.14 * s, 0.24 * s, 0, s > 0.8 ? 0xffffff : 0xffe46b);
  v.cone(0.035 * s, 0.09 * s, 0.25 * s, 0.22 * s, 0, 0xff9a2e, 0, 0, -Math.PI / 2);
  for (const z of [-1, 1]) v.ball(0.015 * s, 0.018 * s, 0.012 * s, 0.18 * s, 0.27 * s, z * 0.06 * s, 0x111111);
  const mesh = v.mesh();
  farm.pond.add(mesh);
  return mesh;
}

// Rebuild the pond for its current level. Everything up to that level is there.
// ---------- fish you can catch ----------
// Each Fish Pond level lets new kinds in (lvl). rhy = how tricky its rhythm is to
// reel in, 1 (taps right on the beat) to 9 (runs of sixteenths): a new pond level can
// bring an easy fish as well as a hard one. w = how often it bites compared with the
// others, cm = smallest and biggest, price = sunflowers it sells for, wiggle = how
// hard it fights on the line, night = only bites after dark.
const FISH = [
  { id: 'minnow', lvl: 1, rhy: 1, w: 10, cm: [4, 9], price: 1, wiggle: 0.6, col: [0xa9b8c4, 0xe8eef2], shape: { long: 0.85, tall: 0.75 } },
  { id: 'guppy', lvl: 2, rhy: 1, w: 8, cm: [2, 5], price: 1, wiggle: 0.5, col: [0x7fd0ff, 0xff7fb8], shape: { long: 0.7, tall: 0.85, fan: true } },
  { id: 'bluegill', lvl: 4, rhy: 2, w: 8, cm: [10, 22], price: 2, wiggle: 0.9, col: [0x4f7fc4, 0xffb347], shape: { tall: 1.25 } },
  { id: 'boot', lvl: 5, rhy: 1, w: 3, cm: [24, 30], price: 0, wiggle: 0.3 },
  { id: 'buttonfish', lvl: 6, rhy: 1, w: 6, cm: [8, 18], price: 2, wiggle: 0.8, col: [0xf7e4b8, 0xe0663c], shape: { tall: 1.35, long: 0.8 } },
  { id: 'goldfish', lvl: 8, rhy: 3, w: 6, cm: [6, 15], price: 3, wiggle: 1.1, col: [0xff9a2a, 0xffd23f] },
  { id: 'picklefish', lvl: 9, rhy: 2, w: 5, cm: [12, 28], price: 3, wiggle: 1, col: [0x6fa83c, 0xd7e88a], shape: { long: 1.15, tall: 0.75, stripes: 0x3f7a2a } },
  { id: 'candystripe', lvl: 10, rhy: 4, w: 5, cm: [15, 30], price: 4, wiggle: 1.3, col: [0xff7fb8, 0xffffff], shape: { stripes: 0xffffff } },
  { id: 'fireflyfry', lvl: 12, rhy: 3, w: 4, cm: [8, 16], price: 6, wiggle: 1.2, col: [0xffe066, 0xfff7c8], shape: { long: 0.85, glow: true }, night: true },
  { id: 'mudmuffin', lvl: 13, rhy: 2, w: 4, cm: [30, 70], price: 5, wiggle: 1.2, col: [0x9a6a3c, 0xe8c89a], shape: { long: 0.95, tall: 1.2, whiskers: true } },
  { id: 'koi', lvl: 14, rhy: 5, w: 4, cm: [30, 60], price: 6, wiggle: 1.5, col: [0xffffff, 0xff6a2a], shape: { koi: true, long: 1.1 } },
  { id: 'haybelly', lvl: 16, rhy: 4, w: 3, cm: [25, 55], price: 7, wiggle: 1.6, col: [0xe0b84a, 0xfff0b8], shape: { long: 1.1, tall: 1.1, stripes: 0xb8862a } },
  { id: 'whiskers', lvl: 17, rhy: 6, w: 3, cm: [40, 90], price: 8, wiggle: 1.7, col: [0x8a8f98, 0xf0ece0], shape: { long: 1.15, tall: 0.8, whiskers: true } },
  { id: 'snoozefin', lvl: 18, rhy: 5, w: 2.5, cm: [40, 100], price: 12, wiggle: 2.1, col: [0x3a3f7a, 0xbdb8f0], shape: { long: 1.9, tall: 0.42 }, night: true },
  { id: 'banjofin', lvl: 20, rhy: 7, w: 3, cm: [25, 55], price: 10, wiggle: 2, col: [0xc8935a, 0xfff1d8], shape: { long: 0.9, tall: 1.3, fan: true } },
  { id: 'lanternfish', lvl: 21, rhy: 6, w: 2, cm: [10, 25], price: 16, wiggle: 2.2, col: [0x2f3f7a, 0x8fa8e6], shape: { tall: 1.1, lure: true }, night: true },
  { id: 'tractortail', lvl: 22, rhy: 7, w: 2, cm: [50, 100], price: 14, wiggle: 2.3, col: [0xe0522c, 0xffd23f], shape: { long: 1.4, tall: 0.65 } },
  { id: 'shiner', lvl: 24, rhy: 8, w: 1.2, cm: [40, 70], price: 20, wiggle: 2.6, col: [0xffd23f, 0x7a4a1c], shape: { koi: true, long: 1.1 } },
  { id: 'cloudfin', lvl: 25, rhy: 9, w: 0.8, cm: [20, 40], price: 30, wiggle: 2.9, col: [0xf4f8ff, 0xa8dcff], shape: { long: 0.8, tall: 1.5 } },
  { id: 'thunderbelly', lvl: 27, rhy: 7, w: 1, cm: [80, 180], price: 24, wiggle: 2.7, col: [0x4a5270, 0xffe066], shape: { long: 1.6, tall: 0.7, whiskers: true, stripes: 0xffe066 } },
  { id: 'ribbon', lvl: 28, rhy: 8, w: 0.8, cm: [40, 75], price: 28, wiggle: 2.8, col: [0xff7fb8, 0x7fd0ff], shape: { long: 1.7, tall: 0.55, fan: true } },
  { id: 'wispfin', lvl: 29, rhy: 9, w: 0.6, cm: [20, 45], price: 36, wiggle: 3, col: [0xb070ff, 0xc8ffe8], shape: { long: 1.05, tall: 1.1, glow: true }, night: true },
];
// A fish side on, nose toward +x, about a unit long and centred half a unit up
// (for the Fish Book's pictures and the catch cards).
function fishModel(sp) {
  const v = new VB(1);
  if (sp.id === 'boot') {
    const LEATHER = 0x8a5a33;
    v.rbox(0.36, 0.6, 0.3, -0.16, 0.62, 0, LEATHER, 0.1);                       // the leg
    v.rbox(0.72, 0.26, 0.32, 0.04, 0.3, 0, LEATHER, 0.1);                       // the foot
    v.rbox(0.76, 0.07, 0.34, 0.04, 0.16, 0, 0x4a3020, 0.03);                    // the sole
    v.cyl(0.13, 0.13, 0.04, -0.16, 0.92, 0, 0x4a3020);                          // the way in
    for (let i = 0; i < 3; i++) v.rbox(0.18, 0.03, 0.02, -0.02, 0.5 - i * 0.09, 0.16, 0xf4ead8, 0.01, 0, 0, 0.3);   // laces
    v.ball(0.07, 0.03, 0.07, 0.22, 0.45, 0.05, 0x5fb84a);                       // a bit of pond weed
    return { group: v.mesh() };
  }
  const [a, b] = sp.col, s = sp.shape || {}, L = s.long || 1, H = s.tall || 1;
  const skin = (x, y, z) => {
    if (s.koi) return Math.sin(x * 9 + 1) * Math.cos(y * 11 + z * 5) > 0.15 ? b : a;   // patches
    if (s.trout) return Math.abs(y - 0.5) < 0.035 ? b : y < 0.45 ? 0xf2f0e6 : a;         // a pink stripe down the side
    if (s.stripes && y > 0.47 && Math.sin(x * 20) > 0.5) return s.stripes;
    return y < 0.45 ? b : a;                                                              // pale belly
  };
  v.ball(0.42 * L, 0.24 * H, 0.13, 0, 0.5, 0, skin);
  const fin = (x, y, rz, sx, sy) => v.add(prim('fin', () => new THREE.ConeGeometry(1, 1, 12)), a, x, y, 0, 0, 0, rz, sx, sy, 0.035);
  fin(-0.48 * L, 0.5, -Math.PI / 2, (s.fan ? 0.34 : 0.2) * H, s.fan ? 0.38 : 0.3);   // tail (a guppy's is a big fan)
  fin(-0.04 * L, 0.5 + 0.24 * H, 0.2, 0.15, 0.16);                           // back fin
  fin(0.02, 0.38, Math.PI - 0.6, 0.06, 0.12);                                // a little side fin
  for (const z of [-1, 1]) {
    v.ball(0.05, 0.05, 0.03, 0.28 * L, 0.55, z * 0.1, 0xffffff);
    v.ball(0.026, 0.026, 0.02, 0.3 * L, 0.55, z * 0.12, 0x111111);
  }
  if (s.whiskers) for (const z of [-1, 1]) v.cyl(0.008, 0.008, 0.3, 0.46 * L, 0.42, z * 0.08, 0x3a2442, 0, 0, -1.1);
  if (s.lure) {                                                                // a lanternfish's little light on a stalk
    v.cyl(0.01, 0.01, 0.26, 0.24 * L, 0.84, 0, a, 0, 0, -0.6);
    v.ball(0.055, 0.055, 0.055, 0.34 * L, 0.95, 0, 0xfff27a);
  }
  if (s.glow) for (const [x, y] of [[-0.15, 0.6], [0.05, 0.56], [0.18, 0.47], [-0.25, 0.47]]) v.ball(0.03, 0.03, 0.02, x * L, y, 0.12, 0xffffff);   // glowing spots
  return { group: v.mesh() };
}

// Pond styles: the classic blue, the Pumpkin Harvest's Glowing Goo and Winter Wonderland's Ice Pond.
const POND_SKINS = ['classic', 'goo', 'ice'];
const GOO_GLOW_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1, 0.25).multiplyScalar(1.8) });   // the cauldron's brew, brighter than bright
const GOO_MAT = new THREE.MeshBasicMaterial({ color: 0x6bff7a, transparent: true, opacity: 0.9, depthWrite: false });
const pondSkins = () => ['classic', ...store.get('bl-pond-skins', [])].filter(s => POND_SKINS.includes(s));
const pondSkin = () => { const s = store.get('bl-pond-skin', 'classic'); return pondSkins().includes(s) ? s : 'classic'; };
function buildPond() {
  const g = farm.pond, L = farm.level;
  for (const c of [...g.children]) { g.remove(c); if (c.geometry !== PGEO) c.geometry?.dispose(); }   // PGEO is shared with particles (and a torch's flame is a group)
  farm.fish = []; farm.ducks = [];
  const s = L >= POND_LOOKS.rim ? 1.3 : 1, rx = 1.7 * s, rz = 1.15 * s;
  farm.pondR = [rx, rz];
  const v = new VB(0.6), goo = pondSkin() === 'goo', ice = pondSkin() === 'ice';
  v.add(prim('disc', () => new THREE.CylinderGeometry(1, 1, 0.1, 28)), goo ? 0x5a4a3a : ice ? 0xe9f2fd : 0xd9c48a, 0, -0.02, 0, 0, 0, 0, rx + 0.18, 1, rz + 0.18);   // sandy edge (or a slimy one)
  v.add(prim('disc', () => new THREE.CylinderGeometry(1, 1, 0.1, 28)), goo ? 0x2f8a2a : ice ? 0x9fe0f7 : 0x5ccaf0, 0, 0.0, 0, 0, 0, 0, rx, 1, rz);                   // water
  if (!goo) v.add(prim('disc', () => new THREE.CylinderGeometry(1, 1, 0.1, 28)), ice ? 0xc9f1fd : 0x8edcf6, 0.2, 0.012, -0.15, 0, 0, 0, rx * 0.55, 1, rz * 0.4); // shine
  else {   // Glowing Goo: a lit green surface over it, glowing in the dark and bubbling
    const s = new THREE.Mesh(prim('disc', () => new THREE.CylinderGeometry(1, 1, 0.1, 28)), GOO_MAT);
    s.scale.set(rx * 0.98, 0.2, rz * 0.98);
    s.position.y = 0.045;
    g.add(s);
    lamps.push({ o: s, r: rx + 0.6, s: 1.1, w: 0, c: [0.25, 1, 0.3] });   // a neon-green glow round it
    farm.goo = s;
  }
  if (!goo) farm.goo = null;
  const dockAt = Math.atan2(rz * 0.75, rx * 0.55);
  farm.iceTick = ice ? winter.dressIcePond(g, v, rx, rz, TORCH_AT, a => L >= POND_LOOKS.dock && Math.abs(Math.atan2(Math.sin(a - dockAt), Math.cos(a - dockAt))) < 0.55) : null;   // (clear of the dock)
  for (const a of [2.4, 2.7, 3.0]) {                                          // reeds and cattails
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    v.cyl(0.015, 0.015, 0.6, x, 0.3, z, 0x4f8f30);
    v.cap(0.03, 0.08, x, 0.6, z, 0x7a4a1c);
  }
  if (L >= POND_LOOKS.lily) for (const [a, r] of [[0.6, 0.6], [2.0, 0.55], [3.8, 0.65], [5.2, 0.5]]) {   // lily pads
    v.add(prim('pad', () => new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16, 1, false, 0.5, Math.PI * 2 - 0.6)), 0x3fae49, Math.cos(a) * rx * r, 0.06, Math.sin(a) * rz * r, 0, a, 0, 0.6, 1, 0.6);
    v.ball(0.05, 0.04, 0.05, Math.cos(a) * rx * r + 0.05, 0.1, Math.sin(a) * rz * r, 0xff8fc8);
  }
  if (!ice) for (const a of TORCH_AT) torch(g, Math.cos(a) * (rx + 0.5), Math.sin(a) * (rz + 0.45));
  if (L >= POND_LOOKS.dock) {                                               // dock
    v.rbox(0.5, 0.06, 1.1, rx * 0.55, 0.12, rz * 0.75, 0xb88a5a, 0.02);
    for (const sx of [-1, 1]) v.cyl(0.04, 0.04, 0.3, rx * 0.55 + sx * 0.2, 0.0, rz * 0.35, 0x7a4f2c);
  }
  if (L >= POND_LOOKS.rim) for (let i = 0; i < 18; i++) {                   // stone rim
    const a = i / 18 * Math.PI * 2;
    v.ball(0.16, 0.1, 0.13, Math.cos(a) * (rx + 0.22), 0.04, Math.sin(a) * (rz + 0.22), i % 2 ? 0x9aa0a6 : 0xb4babf);
  }
  if (L >= POND_LOOKS.fountain) {                                           // fountain
    v.cyl(0.2, 0.26, 0.3, 0, 0.12, 0, 0xb4babf);
    v.cyl(0.08, 0.1, 0.35, 0, 0.42, 0, 0xc9cfd4);
  }
  if (L >= POND_LOOKS.frog) {                                               // a frog on a pad
    const fx = Math.cos(3.8) * rx * 0.65, fz = Math.sin(3.8) * rz * 0.65;
    v.ball(0.1, 0.07, 0.09, fx, 0.15, fz, 0x5cbf48);
    for (const z of [-1, 1]) { v.ball(0.035, 0.035, 0.035, fx + 0.05, 0.22, fz + z * 0.05, 0xffffff); v.ball(0.017, 0.017, 0.017, fx + 0.07, 0.225, fz + z * 0.05, 0x111111); }
  }
  if (L >= POND_LOOKS.lanterns) for (const a of [0.9, 2.4, 3.9, 5.4]) {      // lanterns
    const x = Math.cos(a) * (rx + 0.55), z = Math.sin(a) * (rz + 0.55);
    v.cyl(0.03, 0.03, 0.8, x, 0.4, z, 0x5a3a2a);
    const lamp = new THREE.Mesh(PGEO, FLY_MAT);
    lamp.scale.setScalar(0.12);
    lamp.position.set(x, 0.85, z);
    lamp.layers.set(GLOW_LAYER);
    g.add(lamp);
  }
  g.add(v.mesh());
  // fish: two to start with, koi once they've moved in, and one more for each of the last three levels
  const fishCols = [];
  if (L >= 1) fishCols.push([0xff8a2a], [0xff8a2a]);
  if (L >= 14) fishCols.push([0xffffff, 0xff6a2a], [0xff6a2a, 0xffffff], [0xffd23f]);
  for (let i = 27; i <= L; i++) fishCols.push(pick([[0xff8a2a], [0xffffff, 0xff6a2a], [0xffd23f], [0xff6fae]]));
  fishCols.forEach((c, i) => farm.fish.push({ mesh: fishMesh(c), ph: i * 1.9, r: rand(0.35, 0.8), speed: rand(0.5, 0.9) * (i % 2 ? 1 : -1), jump: rand(3, 9) }));
  if (L >= POND_LOOKS.ducks) [1, 0.6, 0.6].forEach((sz, i) => farm.ducks.push({ mesh: duckMesh(sz), ph: -i * 0.35 }));
}

const _fw = new THREE.Vector3();
function updateFarm(dt) {
  const t = game.time, [rx, rz] = farm.pondR;
  if (farm.goo) {   // the goo shimmers, and bubbles pop up through it
    GOO_MAT.color.setHSL(0.33 + 0.02 * Math.sin(t * 1.1), 1, 0.5 + 0.06 * Math.sin(t * 1.9)).multiplyScalar(1.8);   // neon
    if (Math.random() < dt * 5) {
      const a = Math.random() * Math.PI * 2, k = Math.sqrt(Math.random()) * 0.85;
      farm.goo.localToWorld(_fw.set(Math.cos(a) * k, 0.3, Math.sin(a) * k));
      burst(_fw.x, _fw.y, _fw.z, [0x9dff9a, 0x6bff7a, 0xe0ffd8], 3, 0.5, 1.5, 0.05, 0.6);
    }
  }
  farm.iceTick?.(t);
  for (const f of farm.fish) {                     // swim in loops, now and then a little leap
    const a = f.ph + t * f.speed;
    f.jump -= dt;
    let y = 0.07;
    if (f.jump < 0) {
      const k = -f.jump / 0.6;
      y += Math.sin(Math.PI * Math.min(1, k)) * 0.35;
      if (k >= 1) {
        f.jump = rand(4, 10);
        f.mesh.getWorldPosition(_fw);
        burst(_fw.x, 0.08, _fw.z, [0xffffff, 0xbfe9ff], 4, 0.5, 2, 0.06, 0.4);
      }
    }
    f.mesh.position.set(Math.cos(a) * rx * f.r, y, Math.sin(a) * rz * f.r);
    f.mesh.rotation.y = -a - Math.sign(f.speed) * Math.PI / 2;
  }
  farm.ducks.forEach((d, i) => {                    // mother duck and ducklings paddle in a ring
    const a = t * 0.25 + d.ph;
    d.mesh.position.set(Math.cos(a) * rx * 0.62, 0.05 + Math.sin(t * 3 + i) * 0.01, Math.sin(a) * rz * 0.62);
    d.mesh.rotation.y = -a - Math.PI / 2;
  });
  if (farm.level >= POND_LOOKS.fountain && (farm.spray -= dt) < 0) {  // fountain spray
    farm.spray = 0.05;
    farm.pond.getWorldPosition(_fw);
    burst(_fw.x, 0.65, _fw.z, [0xbfe9ff, 0xffffff], 1, 0.35, 3.2, 0.07, 0.6, true);
  }
  for (const p of Object.values(farm.pieces)) p.update?.(t);
  const chef = farm.sushi?.userData.chef;
  if (chef) updateChef(chef, dt, t);
  updateTorches(t);
  stageShows(dt);
  updateWalkers(dt, t);
  updateDance(dt, t);
  updateRink(dt);
  snowPieces(dt);
  loungeArrive();
}

// ---------- shows on the Jam Stage ----------
// Now and then a farm hopper (or two) wanders up onto the Jam Stage and puts on a
// show, bouncing to the beat with notes flying off, and a couple of others come and
// watch from the front. The host runs it; friends' screens see the climb up and down.
const stageY = () => 0.3 * stageK();
const show = { next: rand(20, 40), until: 0, cast: [] };
const stageAt = (lx, lz) => pieceToFarm(farm.pieces.stage, lx * stageK(), lz * stageK());
function stageOut() {   // which way a hopper faces to look out from the stage
  const [x0, z0] = stageAt(0, 0), [x1, z1] = stageAt(0, 1);
  return Math.atan2(-(x1 - x0), -(z1 - z0));
}
function stageShows(dt) {
  if (GUEST) return;
  const live = game.state === 'farm' && farm.stageBuilt && farm.pieces.stage && !decor.on && !jam.open && !farm.walkers.some(w => w.band);   // the band has the stage
  const players = new Set(playerMarks().map(([w]) => w));
  for (const c of show.cast) {   // anyone who's been picked to play, or gone, leaves the show
    if (!farm.walkers.includes(c) || players.has(c) || c.hidden || c.fishing) { leaveShow(c); show.cast = show.cast.filter(o => o !== c); }
  }
  if (show.cast.length) {
    if (!live || game.time > show.until) endShow();
    return;
  }
  if (!live || (show.next -= dt) > 0) return;
  show.next = rand(35, 75);
  const idle = farm.walkers.filter(w => !w.hidden && !players.has(w) && !w.fishing && !w.leap && !w.goal && !w.show && !w.sit && !w.swingGo && !w.skate && !w.skateGo).sort(() => rnd() - 0.5);
  if (idle.length < 2) return;
  const band = stageK() > 1 && idle.length >= 5 && rnd() < 0.5 ? 3 : idle.length >= 4 && rnd() < 0.4 ? 2 : 1;
  const perf = [[[-0.15, 0.1]], [[-0.45, 0.15], [0.2, 0.05]], [[-0.6, 0.15], [-0.05, 0.05], [0.55, 0.12]]][band - 1];
  const watch = [[-0.75, 2.05 + rand(0, 0.4)], [0.75, 2.05 + rand(0, 0.4)]].slice(0, ri(1, 2));
  // Someone free goes to their spot: waddling if the way is clear, else hopping round
  // whatever's in the way.
  const take = (role, [lx, lz], to) => {
    const [x, z] = stageAt(...to);
    if (x < YARD.x0 || x > YARD.x1 || z < YARD.z0 || z > YARD.z1 || blockedAt(x, z)) return;
    const w = idle.find(o => !o.show && pathClear(o.x, o.z, x, z)) || idle.find(o => !o.show);
    if (!w) return;
    w.show = { role, lx, lz, st: 'go', beat: -1, ph: ri(0, 2), x, z };
    if (pathClear(w.x, w.z, x, z)) {
      w.tx = x; w.tz = z;
      toGuests({ t: 'walk', k: w.key, x: w.x, z: w.z, tx: x, tz: z });
    } else hopToward(w.key, x, z);
    show.cast.push(w);
  };
  for (const p of perf) take('perform', p, [p[0] * 0.5, 1.7]);   // to the foot of the step first
  if (!show.cast.length) return;
  for (const p of watch) take('watch', p, p);
  show.until = game.time + rand(16, 26);
}
function leaveShow(w) {
  if (w.show?.role === 'perform' && (w.y || 0) > 0.05) {   // hop back down to the grass
    const [x, z] = stageAt(w.show.lx * 0.5, 1.7);
    landLeap(w, x, z, 0.35, 0);
    toGuests({ t: 'leap', k: w.key, x, z, up: 0.35, y: 0 });
  }
  w.show = null;
  w.wait = rand(0.8, 2.5);
}
function endShow() {
  for (const w of show.cast) leaveShow(w);
  show.cast = [];
}
// A hopper in the show, standing still: climbing up once at the step, then on each beat.
function showAct(w, t) {
  const s = w.show;
  if (s.st === 'go') {
    if (w.goal || w.leap) return;   // still hopping over
    if (Math.hypot(w.x - s.x, w.z - s.z) > 0.6) { leaveShow(w); show.cast = show.cast.filter(o => o !== w); return; }   // couldn't get there
    if (s.role === 'perform') {
      const [x, z] = stageAt(s.lx, s.lz);
      s.st = 'on';
      landLeap(w, x, z, 0.35, stageY());
      toGuests({ t: 'leap', k: w.key, x, z, up: 0.35, y: stageY() });
    } else s.st = 'on';
    return;
  }
  const beat = Math.floor((music ? music.heard().pos : t) / BEAT);
  if (beat === s.beat) return;
  s.beat = beat;
  const out = stageOut();
  if (s.role === 'perform') {   // bounce on every beat, turning to one side then the other; notes fly off now and then
    w.hop = 0.42;
    w.face = out + (beat % 2 ? 0.35 : -0.35);
    if (beat % 4 === 0) burst(farm.group.position.x + w.x, stageY() + 1, farm.group.position.z + w.z, RAINBOW, 4, 0.6, 2, 0.05, 0.6, true);
  } else {                      // the audience faces the stage and hops along every so often
    w.face = out + Math.PI;
    if ((beat + s.ph) % 3 === 0) w.hop = 0.35;
  }
}

// ---------- hoppers wandering the farm ----------
// Every unlocked hopper strolls around the yard between rounds:
// waddling from spot to spot, pausing to look around. The one you'll play as has a
// sunflower bobbing over its head, and gives a happy hop when picked or back home.
const YARD = { x0: FARM_BOUNDS.x0 + 0.3, x1: FARM_BOUNDS.x1 - 0.3, z0: FARM_BOUNDS.z0 + 0.3, z1: FARM_BOUNDS.z1 - 0.3 };
function blockedAt(x, z, skip) {   // inside any piece but skip (the pond as an oval), with a little room to spare
  if (inHole(x, z, 0.3)) return true;   // (or the field out back that isn't yours yet)
  for (const p of Object.values(farm.pieces)) {
    if (p === skip) continue;
    const def = PIECES[p.id], a = p.r * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;   // into the piece's own space
    if (def.pond) {
      const [rx, rz] = farm.pondR;
      if ((lx / (rx + 0.45)) ** 2 + (lz / (rz + 0.45)) ** 2 < 1) return true;
      continue;
    }
    const [x0, x1, z0, z1] = def.block || def.foot, m = 0.2;
    if (lx > x0 - m && lx < x1 + m && lz > z0 - m && lz < z1 + m) return true;
  }
  return false;
}
const freeSpot = w => { do { w.x = rand(YARD.x0, YARD.x1); w.z = rand(YARD.z0, YARD.z1); } while (blockedAt(w.x, w.z)); };
// After something moves: anyone now inside it steps out, anyone heading through it stops.
function settleWalkers() {
  for (const w of farm.walkers || []) {
    if (blockedAt(w.x, w.z)) { freeSpot(w); w.tx = w.x; w.tz = w.z; }
    else if (blockedAt(w.tx, w.tz) || !pathClear(w.x, w.z, w.tx, w.tz)) { w.tx = w.x; w.tz = w.z; }
  }
}
function pathClear(ax, az, bx, bz) {
  for (let i = 1; i <= 12; i++) if (blockedAt(lerp(ax, bx, i / 12), lerp(az, bz, i / 12))) return false;
  return true;
}
function nextSpot(w) {
  for (let tries = 0; tries < 40; tries++) {
    const x = rand(YARD.x0, YARD.x1), z = rand(YARD.z0, YARD.z1);
    const roomy = (farm.walkers || []).every(o => o === w || o.hidden || Math.hypot(x - o.tx, z - o.tz) > 1.4);   // don't crowd the others
    if (Math.hypot(x - w.x, z - w.z) > 1.2 && roomy && !blockedAt(x, z) && pathClear(w.x, w.z, x, z)) return [x, z];
  }
  return [w.x, w.z];
}
function markerGeo([a, b]) {                       // a little sunflower that floats over a hopper
  const v = new VB(0.6);
  for (let i = 0; i < 10; i++) {
    const ang = i * Math.PI / 5;
    v.ball(0.04, 0.09, 0.025, Math.cos(ang) * 0.12, Math.sin(ang) * 0.12, 0, i % 2 ? a : b, 0, 0, ang - Math.PI / 2);
  }
  v.cyl(0.085, 0.085, 0.06, 0, 0, 0.02, 0x7a4a1c, Math.PI / 2, 0, 0);
  return v.geometry();
}
// Playing alone, the classic golden one over your hopper; with friends, one per
// player in their colour (petals in two shades of it).
const MARKER_GEO = markerGeo([0xffcc1a, 0xffb000]);
const PLAYER_MARKERS = [[0xff4b4b, 0xe0383a], [0x46a6ff, 0x2f86e0], [0xffd93b, 0xf2b800], [0x6bd864, 0x3fb84a], [0xbd96ff, 0x9b6bff]].map(markerGeo);
// Unlit, so they stay bright in shade and at dusk; after dark they glow (see placeLamps).
const MARKER_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
// at = [x, z] to start somewhere particular (a new friend steps out of the Bunkhouse door).
// key: the hopper's id for the farm's own hoppers, 'p' + slot for a friend playing.
function addWalker(h, at, key = h.id) {
  const m = h.build();
  const w = { id: h.id, key, m, x: 0, z: 0, tx: 0, tz: 0, wait: rand(0.3, 2.5), ph: rand(0, 6), face: Math.PI + 0.36, hop: 0 };
  if (at) [w.x, w.z] = at;
  else freeSpot(w);
  w.tx = w.x; w.tz = w.z;
  m.group.position.set(w.x, 0, w.z);
  w.top = new THREE.Box3().setFromObject(m.group).max.y;   // where the marker floats
  farm.group.add(m.group);
  farm.walkers.push(w);
  return w;
}
function spawnWalkers() {
  for (const w of farm.walkers || []) { farm.group.remove(w.m.group); disposeHero(w.m); }
  farm.walkers = [];
  for (const h of ownedHeroes()) if (wornBy(selfOf(h.id)) === h.id) addWalker(h);
  farm.markers ||= [];
  syncPlayerWalkers();
}
function dressUp() {   // whoever's changed outfit: the new look steps in where the old one stood
  if (GUEST) return;
  for (const h of HEROES) {
    if (!h.outfitOf || !owned.has(h.id)) continue;
    const want = wornBy(h.outfitOf), other = want === h.id ? h.outfitOf : h.id, old = walkerOf(other);
    const at = old && [old.x, old.z];
    if (old) removeWalker(old);
    if (!walkerOf(want) && owned.has(want)) addWalker(HEROES.find(o => o.id === want), at);
  }
}
function removeWalker(w) {
  stopFish(w.key);
  const s = seen.get(w.key);
  if (s) { dropRig(s.rig); seen.delete(w.key); }
  farm.group.remove(w.m.group);
  disposeHero(w.m);
  farm.walkers.splice(farm.walkers.indexOf(w), 1);
}
function hideWalker(w, on) {
  w.hidden = on;
  w.m.group.visible = !on;
  if (on) { w.leap = w.goal = w.queued = w.skateGo = null; if (w.skate) offIce(w); }
}
// Every friend playing (a phone in the room or a guest far away) gets a hopper of
// their own on the farm, even the same one as someone else's: four Leaf Wishes is
// fine. The farm's own hopper of that kind steps out of sight meanwhile, unless
// it's the host's.
const isPlayerKey = k => /^p\d$/.test(k);
function syncPlayerWalkers() {
  if (!farm.walkers || GUEST) return;
  const want = new Map([...party.players].filter(([, p]) => p.hero).map(([slot, p]) => ['p' + slot, p.hero]));
  for (const w of [...farm.walkers]) if (isPlayerKey(w.key) && want.get(w.key) !== w.id) removeWalker(w);
  for (const [key, id] of want) if (!walkerOf(key)) addWalker(HEROES.find(h => h.id === id), null, key);
  const played = new Set(want.values());
  for (const w of farm.walkers) if (!isPlayerKey(w.key)) hideWalker(w, (played.has(w.id) && w.id !== heroId) || !!w.inside);
  toGuests({ t: 'crew', walkers: crewList() });
}
const crewList = () => farm.walkers.map(w => ({ k: w.key, hero: w.id, hidden: !!w.hidden, host: w.key === heroId, col: isPlayerKey(w.key) ? colorOf(+w.key.slice(1)) : 0, x: w.x, z: w.z, tx: w.tx, tz: w.tz }));
// Between rounds everyone can hop their own hopper around the yard, one hop at a
// time: friends with their phone's hop pad, the TV with the arrow keys, WASD, the
// controller, or a tap on the grass. Left alone for a while, a hopper goes back to wandering.
const FARM_STEP = 1, STEER_IDLE = 25;
const walkerOf = key => farm.walkers?.find(w => w.key === key);
const myKey = () => GUEST ? guestKey : heroId;   // the hopper this screen steers
// crowd false: never mind other hoppers (squeezing up to the swing past someone in the way)
const roomAt = (w, x, z, crowd = true) => x > YARD.x0 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1 && !blockedAt(x, z)
  && (!crowd || farm.walkers.every(o => o === w || o.hidden || Math.hypot(x - o.x, z - o.z) > 0.7));
function leapTo(w, x, z, crowd = true) {   // false (and a little bump in place) when a wall or a friend is in the way
  const ok = roomAt(w, x, z, crowd);
  if (x !== w.x || z !== w.z) w.face = Math.atan2(-(x - w.x), -(z - w.z));
  if (!ok) { x = w.x; z = w.z; }
  const up = ok ? 0.4 : 0.15;
  landLeap(w, x, z, up);
  // Everyone on this farm sees it: a guest tells the host, the host tells its guests.
  if (GUEST) { if (w.key === myKey()) guestNet.send({ t: 'leap', x, z, up }); }
  else toGuests({ t: 'leap', k: w.key, x, z, up });
  return ok;
}
function landLeap(w, x, z, up, y = null) {   // y: a height to land at (up onto the Jam Stage, or back down)
  if (w.skate) { offIce(w); y ??= 0; }
  if (x !== w.x || z !== w.z) w.face = Math.atan2(-(x - w.x), -(z - w.z));
  w.hop = 0;
  w.leap = { x0: w.x, z0: w.z, x1: x, z1: z, t: 0, up, y0: w.y || 0, y1: y };
  w.wait = STEER_IDLE;
  sfx.hop(w.id);
}
function farmHop(id, dx, dr) {
  const w = walkerOf(id);
  if (!w || fishers.has(id) || w.flip) return;
  if (w.sit) { if (w.key === myKey()) dismount(w); else standUp(w); return; }   // on the swing: a hop gets off
  if (w.groove) { endGroove(w); return; }                                          // dancing: so does this
  if (w.skate) { if (dr < 0) endSkate(w); else spinJump(w); return; }                // skating: a jump, or back for off
  w.swingGo = false;
  w.skateGo = null;
  if (!w.leap && onIce(w.x + dx * FARM_STEP, w.z - dr * FARM_STEP) && startSkate(w)) return;   // straight onto the ice
  if (w.leap) { w.queued = [dx, dr]; return; }   // pressed again mid-hop: go straight after this one
  w.goal = null;
  leapTo(w, w.x + dx * FARM_STEP, w.z - dr * FARM_STEP);
}
function hopToward(id, x, z) {   // a tap on the grass: hop over there, the long way round if need be
  const w = walkerOf(id);
  if (!w || w.skate) return;
  w.swingGo = false;
  w.skateGo = null;
  w.goal = { x, z };
  w.path = findPath(w.x, w.z, x, z);
  if (!w.leap) nextLeap(w);
}
// The way from here to there round the pond, the buildings and the decorations: A* over
// a half-unit grid of the yard, then pulled taut into as few straight stretches as can
// see each other. null when there's no way (the spot itself is inside something).
const PATH_STEP = 0.5;
function findPath(x0, z0, x1, z1) {
  const S = PATH_STEP, X0 = YARD.x0, Z0 = YARD.z0, nx = Math.floor((YARD.x1 - X0) / S) + 1, nz = Math.floor((YARD.z1 - Z0) / S) + 1;
  const cx = i => X0 + i * S, cz = j => Z0 + j * S;
  const ci = x => clamp(Math.round((x - X0) / S), 0, nx - 1), cj = z => clamp(Math.round((z - Z0) / S), 0, nz - 1);
  if (blockedAt(x1, z1) || pathClear(x0, z0, x1, z1)) return pathClear(x0, z0, x1, z1) ? [] : null;
  const wall = new Int8Array(nx * nz).fill(-1), isWall = (i, j) => { const k = j * nx + i; if (wall[k] < 0) wall[k] = blockedAt(cx(i), cz(j)) ? 1 : 0; return wall[k] === 1; };
  const start = cj(z0) * nx + ci(x0), goal = cj(z1) * nx + ci(x1);
  const g = new Float32Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), done = new Uint8Array(nx * nz);
  const h = k => Math.hypot(k % nx - goal % nx, Math.floor(k / nx) - Math.floor(goal / nx));
  const open = [start];
  g[start] = 0;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (g[open[i]] + h(open[i]) < g[open[bi]] + h(open[bi])) bi = i;
    const k = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    if (k === goal) break;
    if (done[k]) continue;
    done[k] = 1;
    const i = k % nx, j = Math.floor(k / nx);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz || isWall(a, b)) continue;
      if (di && dj && (isWall(i + di, j) || isWall(i, j + dj))) continue;   // no cutting corners
      const n = b * nx + a, cost = g[k] + (di && dj ? Math.SQRT2 : 1);
      if (cost < g[n]) { g[n] = cost; from[n] = k; open.push(n); }
    }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const cells = [];
  for (let k = goal; k !== start && k >= 0; k = from[k]) cells.unshift([cx(k % nx), cz(Math.floor(k / nx))]);
  cells.push([x1, z1]);
  const out = [];   // pulled taut: from each corner, straight on to the furthest point in sight
  let at = [x0, z0];
  for (let i = 0; i < cells.length;) {
    let j = cells.length - 1;
    while (j > i && !pathClear(at[0], at[1], cells[j][0], cells[j][1])) j--;
    out.push(cells[j]);
    at = cells[j];
    i = j + 1;
  }
  return out;
}
function nextLeap(w) {
  while (w.path?.length > 1 && Math.hypot(w.path[0][0] - w.x, w.path[0][1] - w.z) < 0.35) w.path.shift();   // reached a corner: on to the next
  const [gx, gz] = w.path?.length ? w.path[0] : [w.goal.x, w.goal.z], last = !(w.path?.length > 1);
  const dx = gx - w.x, dz = gz - w.z, d = Math.hypot(dx, dz);
  if (d < 0.35 && last) { w.goal = w.path = null; return; }
  const s = Math.min(FARM_STEP, d), a = Math.atan2(dz, dx), crowd = !(w.swingGo && last);   // the last hop up to the swing squeezes past anyone there
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {   // someone in the way: try stepping round them
    const x = w.x + Math.cos(a + turn) * s, z = w.z + Math.sin(a + turn) * s;
    if (roomAt(w, x, z, crowd) && (!turn || Math.hypot(gx - x, gz - z) < d)) { leapTo(w, x, z, crowd); return; }
  }
  w.goal = w.path = null;
  leapTo(w, w.x, w.z);
}
// The TV's own hopper, from the keyboard or a controller
// ---------- the swing ----------
// Now and then a farm hopper wanders over to the swing, hops on and sits for a good
// swing, then hops off again. Tap the swing and your own hopper goes and sits, with
// a camera in front of the swing; any tap or hop gets off. The sitter rides the seat:
// hips on the board, legs dangling below it, tipping as it swings.
// Sitting bends a hopper at the waist: while seated it wears a copy of its body with
// everything below the hips swung forward, so its legs stick out over the front of
// the seat. HIPS: where each one's legs meet its body (model units, before the 1.3 scale).
const HIPS = { santa: 0.24, rudolph: 0.23, bunnycap: 0.25, pumpking: 0.12, captain: 0.265, betty: 0.265, axolotl: 0.18, catstar: 0.235, leafwish: 0.2, tuko: 0.235, ollie: 0.25, spider: 0.235, lyla: 0.24, carla: 0.15, siracha: 0.17, ribbit: 0.235, moonbun: 0.235 };   // (Carla's at her skirt's hem: the dress sits on the seat, legs out from under it)
const TAIL_UP = -0.95;   // a low tail tips up and back over the back of the seat while sitting
const SIT_BEND = 1.35;   // how far forward the legs swing (radians)
const hipOf = w => (HIPS[w.id] ?? 0.22) * 1.3;
function bendBody(w, on) {
  const hip = HIPS[w.id] ?? 0.22;
  for (const m of [...w.m.inner.children]) {
    if (!m.isMesh) continue;
    if (w.m.tails.includes(m)) {   // tails don't bend with the legs; a low one lifts clear of the seat instead
      if (m.position.y < 0.45 && (m.userData.axis || 'z') !== 'x') m.rotation.x = on ? TAIL_UP : 0;
      continue;
    }
    if (!on) {   // back to standing
      if (m.userData.stand) { m.geometry.dispose(); m.geometry = m.userData.stand; m.userData.stand = null; }
      continue;
    }
    if (m.userData.stand) continue;
    const g = m.geometry.clone(), pos = g.attributes.position, nor = g.attributes.normal, oy = m.position.y, oz = m.position.z;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + oy;
      if (y >= hip) continue;
      const k = Math.min(1, (hip - y) / 0.05), a = SIT_BEND * k * k * (3 - 2 * k);   // eases in just under the hips, so nothing tears
      const c = Math.cos(a), sn = Math.sin(a), dy = y - hip, dz = pos.getZ(i) + oz;
      pos.setY(i, hip + dy * c - dz * sn - oy);
      pos.setZ(i, dy * sn + dz * c - oz);
      if (nor) { const ny = nor.getY(i), nz = nor.getZ(i); nor.setY(i, ny * c - nz * sn); nor.setZ(i, ny * sn + nz * c); }
    }
    pos.needsUpdate = true;
    if (nor) nor.needsUpdate = true;
    g.computeBoundingSphere();
    m.userData.stand = m.geometry;
    m.geometry = g;
  }
}
const _sv = new THREE.Vector3(), _sq = new THREE.Quaternion(), _turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const swingFront = () => pieceToFarm(farm.pieces.swing, 0, 1.25);
const onSwing = (x, z) => { const p = farm.pieces.swing, [a, b, c, d] = worldRect(PIECES.swing.foot, p.x, p.z, p.r); return x > a && x < b && z > c && z < d; };
const SEATS = () => farm.porch ? [-0.34, 0.34] : [0];   // across the seat
const aPlayer = o => o.key === myKey() || isPlayerKey(o.key) || o.isHost;
const onTheSwing = by => farm.walkers.filter(o => o !== by && (o.sit || o.swingGo));
const swingTaken = by => onTheSwing(by).length >= SEATS().length;   // a hopper on each seat at a time
function freeSeat(w) {
  const used = farm.walkers.filter(o => o !== w && o.sit && (!GUEST || aPlayer(o))).map(o => o.sit.seat);
  return SEATS().map((_, i) => i).find(i => !used.includes(i));
}
// Everyone sees who's on the swing: a guest tells the host, who tells the others.
function tellSit(w, on) {
  const m = { t: 'sit', k: w.key, on, seat: w.sit?.seat || 0 };
  if (!GUEST) toGuests(m);
  else if (w.key === myKey()) guestNet.send(m);
}
function seatRemote(w, m) {   // someone else's device says they sat down, or got up
  if (!w) return;
  if (m.on) {
    const o = farm.walkers.find(c => c !== w && c.sit?.seat === m.seat);
    if (o) { if (GUEST) seatRemote(o, { on: false }); else standUp(o); }   // a farm hopper makes room
    w.sit = { t: Infinity, k: 0, seat: m.seat | 0 };
    bendBody(w, true);
    w.leap = null; w.hop = 0;
  } else if (w.sit) {
    w.sit = null;
    bendBody(w, false);
    w.m.group.quaternion.identity();
    w.m.group.rotation.y = w.face;
  }
}
function goSwing(w, mine = false) {   // head for the front of the swing; false if it can't
  const sp = farm.pieces.swing;
  if (!w || !sp || decor.on || w.fishing || w.sit || w.show) return false;
  if (GUEST && (!farm.porch || onTheSwing(w).filter(aPlayer).length >= SEATS().length)) return false;   // a friend's swing takes a guest once it's a porch swing, with a seat free
  if (!GUEST && swingTaken(w)) {   // your turn: whoever's on it hops off, and anyone on the way changes their mind
    if (!mine) return false;
    const off = farm.porch ? onTheSwing(w).filter(o => !aPlayer(o)).slice(0, 1) : onTheSwing(w);   // (on the porch swing, only a farm hopper gives up their seat)
    if (!off.length) return false;
    for (const o of off) { if (o.sit) standUp(o); o.swingGo = false; }
  }
  const [x, z] = swingFront();
  if (blockedAt(x, z)) return false;
  farm.swingSitter = w;
  if (mine) {
    if (!GUEST) for (const o of farm.walkers) {   // anyone loitering in front of the swing wanders off
      if (o === w || o.sit || o.skate || o.fishing || o.show || playerMarks().some(([p]) => p === o) || Math.hypot(o.x - x, o.z - z) > 1.1) continue;
      [o.tx, o.tz] = nextSpot(o);
      toGuests({ t: 'walk', k: o.key, x: o.x, z: o.z, tx: o.tx, tz: o.tz });
    }
    hopToward(w.key, x, z);
    w.swingGo = true;
    return true;
  }
  if (!pathClear(w.x, w.z, x, z)) { farm.swingSitter = null; return false; }
  w.swingGo = true;
  w.tx = x; w.tz = z;
  toGuests({ t: 'walk', k: w.key, x: w.x, z: w.z, tx: x, tz: z });
  return true;
}
function sitDown(w) {
  w.swingGo = false;
  let seat = freeSeat(w);
  if (seat === undefined) {   // taken: a farm hopper wanders off; yours takes a turn
    const other = farm.walkers.find(o => o !== w && o.sit && !aPlayer(o)) || (!farm.porch && farm.walkers.find(o => o !== w && o.sit));
    if (w.key !== myKey() || !other) return;
    seat = other.sit.seat;
    standUp(other);
  }
  if (!farm.pieces.swing || Math.hypot(w.x - swingFront()[0], w.z - swingFront()[1]) > 0.6) { if (farm.swingSitter === w) farm.swingSitter = null; return; }   // didn't make it
  farm.swingSitter = w;
  w.sit = { t: w.key === myKey() ? Infinity : rand(12, 22), k: 0, seat };   // yours stays till you hop off
  tellSit(w, true);
  bendBody(w, true);
  w.leap = null; w.hop = 0;
  sfx.hop(w.id);
  if (w.key === myKey()) { document.body.classList.add('swinging'); $('swingOff').setAttribute('aria-label', t('swingOffAria')); }
}
// Your hopper's way off: the swing goes higher and higher, and at the top of a swing
// forward you let go, backflip through the air and land out in front.
function dismount(w) {
  if (!w?.sit || w.sit.leaving) return;
  w.sit.leaving = 0.001;
  w.sit.t = Infinity;
}
function flipOff(w) {
  const sp = farm.pieces.swing;
  let [x, z] = pieceToFarm(sp, 0, 2.6);
  if (blockedAt(x, z) || x < YARD.x0 || x > YARD.x1 || z < YARD.z0 || z > YARD.z1) [x, z] = swingFront();
  tellSit(w, false);
  w.sit = null;
  if (farm.swingSitter === w) farm.swingSitter = null;
  w.flip = { t: 0, dur: 1.05, x0: w.x, y0: w.y || 0, z0: w.z, x1: x, z1: z };
  w.face = sp.r * Math.PI / 2 + Math.PI;
  sfx.hop(w.id);
  toGuests({ t: 'leap', k: w.key, x, z, up: 0.5, y: 0 });
  if (GUEST) guestNet.send({ t: 'leap', x, z, up: 0.5 });
}
const _flipQ = new THREE.Quaternion(), _xAxis = new THREE.Vector3(1, 0, 0), _yAxis = new THREE.Vector3(0, 1, 0);
function flipPose(w, dt) {
  const F = w.flip, k = Math.min(1, (F.t += dt) / F.dur), spin = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);   // eases in and out of the turn
  w.x = w.tx = lerp(F.x0, F.x1, k);
  w.z = w.tz = lerp(F.z0, F.z1, k);
  w.y = lerp(F.y0, 0, k) + Math.sin(Math.PI * k) * 1.5;
  const g = w.m.group;
  g.position.set(w.x, w.y, w.z);
  g.quaternion.setFromAxisAngle(_yAxis, w.face).multiply(_flipQ.setFromAxisAngle(_xAxis, Math.PI * 2 * spin));   // head back first: a backflip
  if (k >= 1) {   // landed (legs tucked all the way round, straightened now)
    w.flip = null;
    bendBody(w, false);
    w.y = 0;
    g.quaternion.identity();
    g.rotation.y = w.face;
    w.hop = 0.3;
    w.wait = STEER_IDLE;
    sfx.hop(w.id);
    if (w.key === myKey()) document.body.classList.remove('swinging');
  }
}
function standUp(w) {
  if (!w?.sit) return;
  tellSit(w, false);
  w.sit = null;
  bendBody(w, false);
  if (farm.swingSitter === w) farm.swingSitter = null;
  if (w.key === myKey()) document.body.classList.remove('swinging');
  w.m.group.quaternion.identity();
  w.m.group.rotation.y = w.face;
  if (!farm.pieces.swing) { w.y = 0; return; }
  const [x, z] = w.key === myKey() ? swingFront() : pieceToFarm(farm.pieces.swing, rnd() < 0.5 ? -1.6 : 1.6, 0.2);   // others hop off to the side, out of the way and out of the swing camera's view
  landLeap(w, x, z, 0.35, 0);   // a hop down off the seat
  toGuests({ t: 'leap', k: w.key, x, z, up: 0.35, y: 0 });
  if (GUEST && w.key === myKey()) guestNet.send({ t: 'leap', x, z, up: 0.35 });
  w.wait = rand(1, 3);
}
// On the seat: placed on it as it swings, facing out the front.
function sitPose(w, dt) {
  const sp = farm.pieces.swing, seat = sp?.group.userData.seat;
  if (!seat || decor.on || game.state !== 'farm') { standUp(w); return; }
  seat.updateMatrixWorld();
  seat.localToWorld(_sv.set(SEATS()[w.sit.seat] || 0, SEAT_TOP - hipOf(w) + 0.02, -0.04));   // hips on the board, a touch back
  farm.group.worldToLocal(_sv);
  w.m.group.position.copy(_sv);
  seat.getWorldQuaternion(_sq);
  w.m.group.quaternion.copy(_sq).multiply(_turn);
  w.m.inner.position.y = 0;
  w.m.inner.rotation.z = 0;
  w.x = w.tx = _sv.x; w.z = w.tz = _sv.z; w.y = _sv.y;
  w.face = (sp.r * Math.PI / 2) + Math.PI;
  w.sit.k = Math.min(1, w.sit.k + dt * 2);
  if (w.sit.leaving) {   // getting off with a flourish: let go at the front of a big swing
    const S = w.sit, a = seat.rotation.x;
    S.leaving += dt;
    if ((S.last != null && a > S.last && S.last < -0.35 && S.leaving > 1.2) || S.leaving > 4) { flipOff(w); return; }   // just past the front (or it's taken long enough)
    S.last = a;
    return;
  }
  if ((w.sit.t -= dt) <= 0) standUp(w);
}
// Your hopper on the swing: a camera out in front, a little low, looking up at you
// swinging, with the sky and clouds behind.
// Look around just like the fishing camera: drag (or A / D, W / S, the right stick,
// LB / RB) to turn and tilt, pinch, the wheel, Q / E or the triggers to zoom.
const SWING_PITCH = [0.02, 1.0], SWING_ZOOM = [0.55, 1.8];
const swingCam = { on: false, swoop: 1, look: new THREE.Vector3(), yaw: 0, shown: 0, pitch: 0.12, zoom: 1, spin: 0, tilt: 0, zoomSpin: 0 };
function setSwingView(pitch, zoom) {
  swingCam.pitch = clamp(pitch, ...SWING_PITCH);
  swingCam.zoom = clamp(zoom, ...SWING_ZOOM);
}
// The same camera (and the same ways to look around) for the Dance Square: out front of your
// hopper dancing on the floor, or of the DJ Booth when you're at the decks.
function closeShot(me) {
  const sp = farm.pieces.swing, dq = farm.pieces.dancesquare;
  if ((me?.sit || me?.flip) && sp) return { kind: 'swing', p: sp, x: sp.x, z: sp.z, y: 1.15, base: 0.75, d: 3.6, pitch: 0.12 };
  if (me?.skate && farm.pieces.rink) { const p = farm.pieces.rink; return { kind: 'rink', p, x: lerp(p.x, me.x, 0.45), z: lerp(p.z, me.z, 0.45), y: 0.7, base: 0.6, d: 5.6, pitch: 0.34 }; }
  if (!me?.groove || !dq) return null;
  if (me.groove.at === 'booth') { const [x, z] = pieceToFarm(dq, 0, -2.35); return { kind: 'booth', p: dq, x, z, y: 0.95, base: 0.7, d: 3.3, pitch: 0.16 }; }
  return { kind: 'floor', p: dq, x: me.x, z: me.z, y: 0.7, base: 0.55, d: 4.4, pitch: 0.3 };
}
function swingCamHook(dt) {
  const me = walkerOf(myKey()), shot = closeShot(me);
  if (!shot) { swingCam.on = false; return false; }
  useCamera(perspCam);
  const base = farm.group.position, front = shot.p.r * Math.PI / 2;   // the front of the swing (or the square), as an angle round the y axis
  const lookX = base.x + shot.x, lookY = shot.y, lookZ = base.z + shot.z;
  if (!swingCam.on || swingCam.kind !== shot.kind) Object.assign(swingCam, { on: true, kind: shot.kind, swoop: 1, yaw: 0, shown: 0, pitch: shot.pitch, zoom: 1 });
  swingCam.swoop *= Math.exp(-dt * 2.5);
  swingCam.yaw += swingCam.spin * dt * 1.8;
  if (swingCam.tilt || swingCam.zoomSpin) setSwingView(swingCam.pitch + swingCam.tilt * dt * 0.9, swingCam.zoom * Math.exp(swingCam.zoomSpin * dt * 1.2));
  swingCam.shown += (swingCam.yaw - swingCam.shown) * Math.min(1, dt * 8);
  const a = front + swingCam.shown, p = swingCam.pitch + swingCam.swoop * 0.3, d = shot.d * swingCam.zoom + swingCam.swoop * 2;
  camera.position.set(lookX + Math.sin(a) * Math.cos(p) * d, shot.base + Math.sin(p) * d, lookZ + Math.cos(a) * Math.cos(p) * d);
  camera.lookAt(swingCam.look.set(lookX, lookY, lookZ));
  skyClouds(dt, lookX, lookZ);
  sun.position.copy(swingCam.look).add(SUN_OFF);
  sun.target.position.copy(swingCam.look);
  setShadowSpan(FISH_SHADOW);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  camera.updateMatrixWorld();
  return true;
}
// The Jam Stage is the real stage, seen from out front through a long lens, framed in the
// space the controls leave with its foot at the bottom edge and sky above. Whatever stands
// between the camera and the stage (trees, a barn) is nearer than the lens's near plane,
// which sits just at that bottom edge, so it never blocks the show.
const JAM_LENS = 30, JAM_TILT = 0.17, JAM_PITCH = [0.03, 1.0], JAM_ZOOM = [0.45, 1.6];
function setJamView(pitch, zoom) {
  jam.view.pitch = clamp(pitch, ...JAM_PITCH);
  jam.view.zoom = clamp(zoom, ...JAM_ZOOM);
}
function recenterJam() {   // back to the view from out front, the short way round
  const v = jam.view;
  v.shown = Math.atan2(Math.sin(v.shown), Math.cos(v.shown));
  Object.assign(v, { yaw: 0, pitch: JAM_TILT, zoom: 1 });
}
function jamCamHook(dt) {
  if (!jam.open) return false;
  useCamera(perspCam);
  const k = stageK(), [x0, z0] = stageAt(0, 0), [x1, z1] = stageAt(0, 1), dx = (x1 - x0) / k, dz = (z1 - z0) / k;
  const W = window.innerWidth, H = window.innerHeight, box = $('jam').querySelector('.jamStage');
  const Ws = box.offsetWidth, Hs = box.offsetHeight, lens = Math.tan(THREE.MathUtils.degToRad(JAM_LENS / 2));
  jam.swoop *= Math.exp(-dt * 3);
  const v = jam.view;
  v.shown += (v.yaw - v.shown) * Math.min(1, dt * 8);
  const d = Math.max(2.9 * k * H / (2 * lens * Hs), 3 * k * H / (2 * lens * Ws)) * v.zoom * (1 + jam.swoop * 0.5);
  const p = v.pitch + jam.swoop * 0.2, a = Math.atan2(dx, dz) + v.shown, sa = Math.sin(a), ca = Math.cos(a);
  const cx = farm.group.position.x + x0 + dx * 0.2 * k, cz = farm.group.position.z + z0 + dz * 0.2 * k, ly = 1.12 * k;
  camera.position.set(cx + sa * Math.cos(p) * d, ly + Math.sin(p) * d, cz + ca * Math.cos(p) * d);
  camera.lookAt(swingCam.look.set(cx, ly, cz));
  camera.updateMatrixWorld();
  const reach = (1.25 * Math.abs(Math.sin(v.shown)) + Math.abs(Math.cos(v.shown)) + 0.1) * k;   // how far the stage comes towards the camera, whichever way it's turned
  _t.set(cx + sa * reach, 0, cz + ca * reach).applyMatrix4(camera.matrixWorldInverse);   // the grass at the stage's foot, as the camera sees it
  const depth = -_t.z, footY = H / 2 * (1 - _t.y / (depth * lens));
  perspCam.fov = JAM_LENS;
  const wide = Math.max(0, v.zoom - 1) / 0.6, close = Math.max(0, 1 - v.zoom) / 0.55;   // zoomed right out, the stage rises from the bottom edge to the middle, with grass below it
  perspCam.near = Math.max(0.3, (depth - 0.02 - 2.7 * k * Math.max(0, Math.sin(p) - 0.18)) * (1 - Math.max(wide, close) * 0.5));   // looking down, the tops of the posts are nearer still
  // The picture is framed by the stage's foot at the full view, but it zooms about the band: closer in, the band stays put, easing to the middle.
  const atFull = d / Math.min(1, v.zoom), fullY = H / 2 * (1 + (reach * Math.sin(p) + ly * Math.cos(p)) / ((atFull - reach * Math.cos(p) + ly * Math.sin(p)) * lens));
  const onFoot = fullY - (box.offsetTop + Hs) + wide * Hs * 0.3, onBand = H / 2 - (box.offsetTop + Hs / 2);
  perspCam.setViewOffset(W, H, W / 2 - (box.offsetLeft + Ws / 2), Math.min(onFoot + (onBand - onFoot) * close, onBand), W, H);
  postMat.uniforms.cnear.value = perspCam.near;
  skyClouds(dt, swingCam.look.x, swingCam.look.z);
  sun.position.copy(swingCam.look).add(SUN_OFF);
  sun.target.position.copy(swingCam.look);
  setShadowSpan(FISH_SHADOW);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  return true;
}
function jamLensOff() {
  perspCam.clearViewOffset();
  perspCam.near = 0.3;
  perspCam.fov = perspCam.aspect < 1 ? 78 : 52;
  perspCam.updateProjectionMatrix();
  postMat.uniforms.cnear.value = 0.3;
}
// Exploring with a controller, X uses whatever your hopper's standing next to: the swing,
// the pond, the Jam Stage, the Bunkhouse and so on. The closest wins.
const USE_REACH = 1.3;
function nearUse(w, friend = false) {   // friend: another controller on this screen, who can swing and fish
  if (!w) return null;
  let best = null;
  const near = (rect, name, use) => {
    if (!rect) return;
    const [a, b, c, d] = rect, gap = Math.hypot(Math.max(a - w.x, 0, w.x - b), Math.max(c - w.z, 0, w.z - d));
    if (gap <= USE_REACH && (!best || gap < best.gap)) best = { gap, name, use };
  };
  const foot = id => { const p = farm.pieces[id]; return p && worldRect(PIECES[id].foot, p.x, p.z, p.r); };
  near(foot('pond'), 'fishPond', () => (GUEST || friend ? goFish(w.key, 'pad') : openPond()));
  near(foot('barn'), 'lounge', openLounge);
  if (!GUEST || farm.porch) near(foot('swing'), 'decor.swing', () => goSwing(w, !friend));
  near(foot('rink'), 'decor.rink', () => goSkate(w));
  if (friend) return best;
  if (farm.stageBuilt || !GUEST) near(foot('stage'), 'jamStage', stageAct);
  if (GUEST) return best;
  near(foot('bunk'), 'bunkhouse', openBunk);
  near(foot('sushi'), 'sushiBar', openSushi);
  if (posterNow().tap) near(foot('noticeboard'), SEASON.str + '.title', () => { sfx.ensure(); posterNow().tap(); });
  const P = forSale()?.plot;
  if (P) near([P.x0, P.x1, P.z0, P.z1], 'moreLand', openLand);
  return best;
}
function useNearby() {
  const u = nearUse(walkerOf(myKey()));
  if (u) u.use(); else sfx.bump();
}
// A little prompt floats over your hopper when there's something to use, while you're on a controller.
let useShown = null;
function updateUsePrompt() {
  const el = $('usePrompt'), w = walkerOf(myKey());
  const on = document.body.classList.contains('pad') && game.where === 'farm' && game.state === 'farm' && !game.picking && !decor.on && !jam.open && !swingCam.on && !fishers.has(myKey());
  const u = on && w && !w.hidden ? nearUse(w) : null;
  el.hidden = !u;
  if (!u) { useShown = null; return; }
  if (useShown !== u.name) { useShown = u.name; el.lastElementChild.textContent = t(u.name); }
  const p = _t.set(farm.group.position.x + w.x, (w.y || 0) + w.top + 0.8, farm.group.position.z + w.z).project(camera);
  el.style.left = (p.x + 1) / 2 * window.innerWidth + 'px';
  el.style.top = (1 - p.y) / 2 * window.innerHeight + 'px';
}
function hostFarmHop(dx, dr) {
  if (game.state !== 'farm' || game.picking || decor.on || jam.open || fishers.has(myKey())) return false;
  farmHop(myKey(), dx, dr);
  return true;
}
function updateWalkers(dt, t) {
  for (const w of farm.walkers) {
    if (w.hidden) continue;
    if (w.sit) { sitPose(w, dt); continue; }
    if (w.flip) { flipPose(w, dt); continue; }
    if (w.skate) { skatePose(w, dt, t); continue; }
    const { inner, group, tails } = w.m;
    const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
    let sway = Math.sin(t * 2.2 + w.ph) * 0.1;
    if (w.leap) {                                    // steered from a phone
      const L = w.leap;
      L.t = Math.min(1, L.t + dt / 0.2);
      w.x = w.tx = lerp(L.x0, L.x1, L.t);
      w.z = w.tz = lerp(L.z0, L.z1, L.t);
      inner.position.y = Math.sin(Math.PI * L.t) * L.up;
      inner.rotation.z = 0;
      if (L.y1 != null) w.y = lerp(L.y0, L.y1, L.t);
      if (L.t >= 1) {
        w.leap = null;
        if (w.queued) { const [qx, qr] = w.queued; w.queued = null; farmHop(w.key, qx, qr); }
        else if (w.goal) nextLeap(w);
      }
    } else if (w.hop > 0) {                                 // happy hop
      w.hop = Math.max(0, w.hop - dt);
      inner.position.y = Math.sin(Math.PI * (1 - w.hop / 0.5)) * 0.4;
    } else if (d > 0.05) {                           // waddle toward the next spot
      const s = Math.min(d, dt * 0.9);
      w.x += dx / d * s;
      w.z += dz / d * s;
      w.face = Math.atan2(-dx, -dz);
      w.ph += dt * 9;
      inner.position.y = Math.abs(Math.sin(w.ph)) * 0.07;
      inner.rotation.z = Math.sin(w.ph) * 0.1;
      sway = Math.sin(w.ph) * 0.18;
      if (d - s <= 0.05) { w.wait = w.dance ? rand(12, 24) : rand(1, 3.5); w.dance = false; w.face = Math.PI + rand(-0.4, 0.9); }   // arrive, look around
    } else {                                         // stand and look around for a bit
      inner.position.y = lerp(inner.position.y, 0, Math.min(1, dt * 10));
      inner.rotation.z = lerp(inner.rotation.z, 0, Math.min(1, dt * 10));
      if (w.show) showAct(w, t);
      else if (w.swingGo && !w.goal) sitDown(w);
      else if (w.groove || w.skateGo) {}   // dancing till you hop off (or about to skate)
      else if ((w.wait -= dt) <= 0) {
        if (w.fishing) w.wait = 1;
        else if (GUEST) w.wait = 1;   // on a friend's farm, the host decides where everyone wanders
        else if (rnd() < 0.22 && !playerMarks().some(([o]) => o === w) && goSwing(w)) {}   // off for a swing
        else { [w.tx, w.tz] = nextSpot(w); toGuests({ t: 'walk', k: w.key, x: w.x, z: w.z, tx: w.tx, tz: w.tz }); }
      }
    }
    let da = w.face - group.rotation.y;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    group.rotation.y += da * Math.min(1, dt * 8);
    group.position.set(w.x, w.y || 0, w.z);
    for (const tl of tails) tl.rotation[tl.userData.axis || 'z'] = tl.userData.side * sway;
  }
  const marks = playerMarks();
  while (farm.markers.length < marks.length) {
    const m = new THREE.Mesh(MARKER_GEO, MARKER_MAT);
    m.castShadow = true;
    farm.group.add(m);
    farm.markers.push(m);
  }
  farm.markers.forEach((m, i) => {
    const [w, n] = marks[i] || [];
    m.visible = !!w && !(jam.open && w.band);   // on our Jam Stage screen, the band stands in for them
    if (!w) return;
    m.geometry = n < 0 ? MARKER_GEO : PLAYER_MARKERS[n];
    m.position.set(w.x, (w.y || 0) + w.top + 0.32 + Math.sin(t * 3 + i) * 0.06 + w.m.inner.position.y, w.z);
    m.rotation.y = Math.sin(t * 1.5 + i) * 0.5;
  });
}
// [walker, player index] for each sunflower: -1 is the golden one, for playing alone.
// The host is player 0 (red); a phone or guest in slot n is player n.
function playerMarks() {
  if (!GUEST && ![...party.players.values()].some(p => p.hero)) return [[walkerOf(heroId), -1]];
  return farm.walkers.filter(w => !w.hidden && (GUEST ? w.isHost : w.key === heroId) || isPlayerKey(w.key))
    .map(w => [w, !isPlayerKey(w.key) ? 0 : GUEST ? w.col : colorOf(+w.key.slice(1))]);
}
// Called when arriving at the farm or picking a hopper: your hopper hops and turns to you.
function placeFarmHero() {
  if (!farm.walkers) spawnWalkers();
  dressUp();
  syncPlayerWalkers();   // the host's own hopper is back in sight if a friend had it
  const me = walkerOf(myKey());
  if (me) { me.hop = 0.5; me.face = Math.PI + 0.36; }
}

function upgradePond() {
  const cost = pondCost(farm.level);
  if (farm.level >= POND_MAX || game.coins < cost) return false;
  game.coins -= cost;
  store.set('bl-coins', game.coins);
  farm.level++;
  store.set('bl-pond', farm.level);
  buildPond();
  sfx.upgrade();
  farm.pond.getWorldPosition(_fw);
  burst(_fw.x, 0.3, _fw.z, [0xffd23f, 0xffffff, 0xff8fc8, 0x5bb4ff], 26, 2.2, 5, 0.09, 0.9);
  burst(_fw.x, 0.1, _fw.z, [0xffffff, 0xbfe9ff], 14, 1.2, 4, 0.12, 0.7, true);
  settleWalkers();   // a bigger pond might now cover someone
  hud();
  return true;
}
// ---------- flow ----------
const $ = id => document.getElementById(id);
let sunDot = null, skyBar = null;
function hudDay() {   // the daylight clock: its sunny wedge shrinks and warms toward night
  sunDot ||= $('sunDot'); skyBar ||= $('sky');
  const d = clamp(game.day, 0, 1);
  skyBar.style.setProperty('--day', d.toFixed(3));
  skyBar.style.setProperty('--wedge', d > 0.5 ? '#ffd24a' : d > 0.2 ? '#ff9a3c' : '#bd96ff');
  sunDot.classList.toggle('moon', d < 0.15);
  skyBar.classList.toggle('low', game.day < 0.25 && game.state === 'play');
}
function hud() {
  $('score').textContent = game.score;
  $('top').textContent = t('best', { n: game.top });
  $('coinN').textContent = game.coins;
}

function newWorld() {
  for (const lane of [...lanes.values()]) removeLane(lane);
  for (const p of parts) scene.remove(p.m);
  parts.length = 0;
  for (const f of flies) scene.remove(f.m);
  flies.length = 0;
  game.day = 1;
  game.shake = 0;
  queue = [];
  genRow = -BEHIND - 3;
  game.score = 0;
  P.far = 0;
  game.today = game.todayPk = 0;
  roadBank = null;
  game.record = false;
  game.camX = 0;
  game.crew = [P];
  P.cam = null;
  P.key = GUEST ? guestKey : 'h';
  game.roadT = 0;
  spooky.flower = null;
  spooky.wave = null;
  spooky.on = false;   // a new round is a normal day, whatever haunted the last one
  spooky.k = 0;
  spooky.next = 10 + Math.floor(Math.random() * 14);
  if (!GUEST) game.seed = (Math.random() * 2 ** 32) >>> 0;   // a guest gets the host's (see goRoadGuest)
  setupCrew();
  game.camZ = -roadView().lead;
  resetPlayer();
  ensureLanes();
  placeCrew();
  hud();
}

// The flow: farm -> (sunrise) -> road, waiting for the first hop ('title') -> play
// -> dead -> over (the sign) -> (fade home) -> farm.
function setHint() {
  const pad = document.body.classList.contains('pad');
  const key = (decor.on ? 'hintDecor' : game.where === 'farm' ? (GUEST ? 'hintGuest' : 'hintFarm') : 'hintRoad') + (pad ? 'Pad' : '');
  const hint = $('hint');
  hint.textContent = t(key);
  const small = document.createElement('small');
  small.textContent = t(key + 'Sub');
  hint.append(small);
}
// ---------- Betty Lou's tips ----------
// On the farm Betty Lou pipes up with a tip in a speech bubble: the first a few
// seconds in, then one a minute, taking turns. Tips for things already done are skipped.
const TIP_EVERY = 60, TIP_SHOW = 6;
const tip = { wait: 3, show: 0, n: 0, w: null };
function tipList() {
  if (GUEST) return ['guest', 'hop', farm.level >= 1 && 'fishGuest', 'hopper'].filter(Boolean);
  return ['hop', 'start', 'pond', farm.level >= 1 && 'fish', !farm.bunkBuilt && 'bunk', !farm.stageBuilt && 'stage', 'decor', 'hopper', 'friends'].filter(Boolean);
}
function tipText(key) {
  const pad = document.body.classList.contains('pad');
  const k = pad && t('tips.' + key + 'Pad') !== 'tips.' + key + 'Pad' ? key + 'Pad' : key;
  return t('tips.' + k, { n: BUNK_COST });
}
// Over Betty Lou if she's about the farm, otherwise over your own hopper.
const tipWalker = () => farm.walkers?.find(w => w.id === 'betty' && !w.hidden) || walkerOf(myKey());
function updateTip(dt) {
  const el = $('tip');
  const quiet = game.state !== 'farm' || decor.on || game.picking || fishers.has(myKey()) || /show-logo|swinging|dancing/.test(document.body.className);   // (and not over the swing's view)
  if (quiet) {
    if (tip.show > 0) { tip.show = 0; el.classList.remove('show'); }
    tip.wait = Math.max(tip.wait, 3);   // a moment's breath before she speaks again
    return;
  }
  if (tip.show > 0) {
    tip.show -= dt;
    if (tip.show <= 0) { el.classList.remove('show'); tip.wait = TIP_EVERY - TIP_SHOW; }
  } else if ((tip.wait -= dt) <= 0) {
    const list = tipList();
    el.textContent = tipText(list[tip.n++ % list.length]);
    tip.w = tipWalker();
    tip.show = TIP_SHOW;
    el.classList.add('show');
  }
  if (tip.show <= 0 || !tip.w) return;
  // follow her around: just above her head (and her sunflower, if she has one)
  tip.w.m.group.getWorldPosition(_tipAt);
  _tipAt.y += tip.w.top + 0.75;
  _tipAt.project(camera);
  const x = (_tipAt.x + 1) / 2 * innerWidth, y = (1 - _tipAt.y) / 2 * innerHeight;
  const half = el.offsetWidth / 2, left = Math.min(Math.max(x, half + 8), innerWidth - half - 8);
  el.style.transform = `translate(${left - half}px, ${y - el.offsetHeight - 12}px)`;
  el.style.setProperty('--tail', `${Math.min(Math.max(x - left + half, 22), el.offsetWidth - 22)}px`);
}
const _tipAt = new THREE.Vector3();
function bettySays(text) {   // a word from Betty Lou right now
  const el = $('tip');
  el.textContent = text;
  tip.w = tipWalker();
  tip.show = 4;
  el.classList.add('show');
}
// Full-screen wipe; `swap` runs while the screen is covered.
function transition(kind, swapAt, swap) {
  const el = $('wipe');
  el.className = '';
  void el.offsetWidth;   // restart the animation
  el.className = kind;
  setTimeout(swap, swapAt);
  setTimeout(() => { el.className = ''; }, kind === 'sunrise' ? 2100 : 1000);
}
// With a guest on the farm the day doesn't start out of the blue: 3, 2, 1 on every screen,
// in the middle where the rooster's about to appear.
let counting = false;
function showCount(n) {
  const el = $('dayCount');
  el.textContent = n;
  el.classList.remove('go');
  void el.offsetWidth;   // restart the pop
  el.classList.add('go');
  sfx.dayDing(n);
}
function startDay() {
  if (game.state !== 'farm' || GUEST || counting) return;
  if (!guests().length) { goRoad(); return; }
  counting = true;
  let n = 3;
  const next = () => {
    if (!n) { counting = false; goRoad(); return; }
    showCount(n);
    toGuests({ t: 'count', n });
    n--;
    setTimeout(next, 1000);
  };
  next();
}
function goRoad() {   // sunrise, then onto the road at first light
  if (game.state !== 'farm' || GUEST) return;
  closeJam();
  for (const [, p] of party.players) p.stage = false;
  tellBand();
  syncStage();
  exitDecor();
  stopAllFishing();
  game.state = 'sunrise';
  closeHeroes();
  closePond();
  closeBunk();
  closeSettings();
  sfx.rooster();
  Object.assign(farmCam, { x: 0, z: 0, zoom: FARM_ZOOM0 });   // home looks like home again after the round
  transition('sunrise', 950, () => {
    newWorld();
    game.where = 'road';
    game.state = 'title';
    game.dawn = 0.12;
    startSushi();
    for (const [slot, p] of party.players) {   // what friends were fed: the team's share here; a guest's own part runs on their device
      sushi.life ||= p.eat === 'spare';
      sushi.stops ||= p.eat === 'midnight';
      sushi.sunny ||= p.eat === 'sunny';
      if (p.guest) continue;
      Object.assign(p, { meal: p.eat, eat: null, charges: DASH_MAX, cd: 0, cdShown: 0 });
      if (p.meal === 'zoom') tellDash(slot, p);
    }
    if (sushi.sunny) for (const lane of lanes.values()) sunnyLane(lane);   // the road's shared, so anyone's Sunny Roll doubles it for the team
    document.body.classList.remove('farm', 'show-logo');
    document.body.classList.add('ready');
    setHint();
    // Friends on their own devices build the same road from the seed and line up beside us.
    for (const [slot, p] of guests()) { partySend(slot, { ...roadNews(), sushi: p.eat || null }); p.eat = null; }
    tellView();
  });
}
// A guest's side of the sunrise: the host's road, the host's line-up.
function goRoadGuest(m) {
  closeJam();
  stopAllFishing();
  closeHeroes();
  closeSettings();
  sfx.rooster();
  Object.assign(farmCam, { x: 0, z: 0, zoom: FARM_ZOOM0 });
  game.state = 'sunrise';
  const late = m.state === 'play';   // the team is already on its way
  transition('sunrise', 950, () => {
    game.seed = m.seed >>> 0;
    roadClock = { T: m.T, at: performance.now() };
    newWorld();
    for (const c of m.crew) {
      if (c.k === guestKey) {
        if (!late) { freshHopper(P, P.hero, c.x, c.r); P.active = false; }
        continue;
      }
      const h = { key: c.k, slot: c.slot || 0, col: c.col ?? 0, hero: c.hero, remote: true };
      freshHopper(h, c.hero, c.x, c.r);
      h.active = false;
      if (!c.alive || c.parked) { h.alive = false; h.parked = !!c.parked; h.model.group.visible = false; }
      game.crew.push(h);
    }
    game.where = 'road';
    game.dawn = 0.12;
    startSushi(m.sushi || null);
    sushi.sunny = !!m.sunny;
    if (sushi.sunny) for (const lane of lanes.values()) sunnyLane(lane);
    document.body.classList.remove('farm', 'show-logo');
    if (late) {
      // Catch the road up to now, build it out to the team, and drop in beside them in a moment.
      game.state = 'play';
      game.score = m.score | 0;
      game.day = m.day;
      for (const lane of lanes.values()) catchUp(lane, m.T);
      game.roadT = m.T;
      const team = game.crew.filter(h => h.remote && h.alive && !h.parked);
      const at = team.length ? team.reduce((a, b) => (b.r < a.r ? b : a)) : { x: 0, r: game.score };
      game.camZ = -at.r - roadView().lead;
      game.camX = at.x;
      ensureLanes();
      P.alive = false;
      P.back = 0.3;
      P.model.group.visible = false;
    } else {
      game.state = 'title';
      document.body.classList.add('ready');
    }
    setHint();
    hud();
  });
}
function goFarm() {   // after a round: a quick fade home
  if (game.state !== 'over' || GUEST) return;
  game.state = 'dusk';
  transition('dusk', 450, enterFarm);
}
function enterFarm() {
  music?.setLevel(1);
  for (const h of game.crew) if (h !== P && h.model) { scene.remove(h.model.group); disposeHero(h.model); h.model = null; }
  game.crew = [P];
  setTimeout(tellView);
  $('over').classList.remove('show');
  document.body.classList.remove('over', 'ready');
  document.body.classList.add('farm');
  game.where = 'farm';
  game.state = 'farm';
  placeFarmHero();
  setHint();
  hud();
}

function startGame() {
  game.state = 'play';
  document.body.classList.remove('ready');
}

function gameOver() {
  endSushi();
  music?.setLevel(0.45);   // duck the tune under the sign
  game.state = 'over';
  document.body.classList.add('over');
  const last = game.lastDeath || P;
  const say = last.deathSay in STRINGS.en.death ? last.deathSay : last.death;
  $('overMsg').textContent = t('death.' + (say in STRINGS.en.death ? say : 'other'), { name: heroName(last.hero) });
  tellView();
  $('overGain').textContent = game.today === 0 ? t('gainNone') : game.today === 1 ? t('gain1') : t('gainN', { n: game.today });
  const over = $('over');
  over.classList.toggle('record', !!game.record);
  over.classList.add('show');
  hud();
}

// ---------- input: tap = hop forward, swipe = direction ----------
let press = null;
window.addEventListener('pointerdown', e => {
  if (game.picking || e.target.closest('button')) return;
  sfx.ensure();
  press = { x: e.clientX, y: e.clientY, id: e.pointerId };
  if (game.state === 'title' || game.state === 'play') P.held = true;
});
window.addEventListener('pointerup', e => {
  if (!press || e.pointerId !== press.id || game.picking) { press = null; P.held = false; return; }
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  press = null;
  P.held = false;
  if (game.state !== 'title' && game.state !== 'play') return;
  if (Math.hypot(dx, dy) < 24) move(0, 1);
  else if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1, 0);
  else move(0, dy < 0 ? 1 : -1);
});
window.addEventListener('pointercancel', () => { press = null; P.held = false; });

// ---------- exploring the farm: drag to look around, pinch or scroll to zoom, tap things ----------
const FARM_ZOOM0 = 0.85;   // the farm starts a little zoomed out: there's a lot of it
const farmCam = { x: 0, z: 0, zoom: FARM_ZOOM0, fit: 1, chase: 0 };   // fit: how far it's zoomed out to keep everyone in; chase: how much longer it follows
const farmPanZ0 = () => farm.wide ? -12 - NORTH : -12;   // (out to the fields behind, once they're for sale)
const FARM_PAN = { x0: -12, x1: WIDE_X1 + 4.8, z0: farmPanZ0(), z1: 10 }, FARM_ZOOM = [0.35, 1.7];   // room to look out over the countryside
const touches = new Map();   // pointerId -> {x, y}
let farmTap = null, pinch = 0;
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
// Hopping towards the edge of the screen, the view comes along: everyone playing on this device
// stays inside these bounds, which are clear of the buttons (-1 to 1 across the screen). If
// they split up it zooms out to fit them, and back in as they come together. It only follows
// while someone's on the move, so a parked farm can still be dragged around and looked at.
const TRACK = { x: 0.78, up: 0.66, down: -0.6 };
const _tp = new THREE.Vector3(), _tq = new THREE.Vector3(), _tr = new THREE.Vector3();
const farmPlayers = () => (farm.walkers || []).filter(w => !w.hidden && (w.key === myKey() || (!GUEST && isPlayerKey(w.key) && !party.players.get(+w.key.slice(1))?.guest)));
function trackPlayers(dt) {
  if (!dt || decor.on || game.state !== 'farm') return;
  if (touches.size) { farmCam.chase = 0; return; }   // the player's own finger has the view
  const who = farmPlayers();
  if (who.some(w => w.leap || w.goal)) farmCam.chase = 0.8;
  else if ((farmCam.chase -= dt) <= 0) return;
  if (!who.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const w of who) {
    w.m.group.getWorldPosition(_tp).project(camera);
    x0 = Math.min(x0, _tp.x); x1 = Math.max(x1, _tp.x);
    y0 = Math.min(y0, _tp.y); y1 = Math.max(y1, _tp.y);
  }
  const over = Math.max((x1 - x0) / (2 * TRACK.x), (y1 - y0) / (TRACK.up - TRACK.down));
  const fit = who.length < 2 ? 1 : clamp(farmCam.fit * 0.92 / Math.max(over, 0.01), FARM_ZOOM[0] / farmCam.zoom, 1);
  farmCam.fit += (fit - farmCam.fit) * Math.min(1, dt * 2);
  const off = (lo, hi, a, b) => hi - lo > b - a ? (lo + hi) / 2 - (a + b) / 2 : hi > b ? hi - b : lo < a ? lo - a : 0;
  const dx = off(x0, x1, -TRACK.x, TRACK.x), dy = off(y0, y1, TRACK.down, TRACK.up);
  if (!dx && !dy) return;
  _ray.setFromCamera(_ndc.set(dx, dy), camera);
  const a = _ray.ray.intersectPlane(GROUND, _tq);
  _ray.setFromCamera(_ndc.set(0, 0), camera);
  const b = _ray.ray.intersectPlane(GROUND, _tr);
  if (!a || !b) return;
  const k = Math.min(1, dt * 6);
  farmCam.x = clamp(farmCam.x + (a.x - b.x) * k, FARM_PAN.x0, FARM_PAN.x1);
  farmCam.z = clamp(farmCam.z + (a.z - b.z) * k, FARM_PAN.z0, FARM_PAN.z1);
}
function groundAt(x, y, out) {
  _ndc.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  return _ray.ray.intersectPlane(GROUND, out);
}
const exploring = e => game.state === 'farm' && !game.picking && !e.target.closest('button');
function zoomFarm(k) {
  farmCam.zoom = clamp(farmCam.zoom * k, ...FARM_ZOOM);
  updateCamera(0);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
window.addEventListener('pointerdown', e => {
  if (!exploring(e)) return;
  if (swingCam.on) {   // on the swing: drag to look around, pinch to zoom (the button hops off)
    fishTouch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fishTouch.size === 2) { fishDrag = null; fishPinch = 0; }
    else { fishPtr = e.pointerId; fishDrag = { x: e.clientX, y: e.clientY, yaw: swingCam.yaw, pitch: swingCam.pitch, moved: false }; }
    return;
  }
  const meF = fishers.get(myKey());
  if (meF) {   // fishing: the whole screen is the reel
    fishTouch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (meF.st === 'bite' || meF.st === 'reel') {   // timing counts: straight away, from any finger (two thumbs drum faster)
      fishPtr = e.pointerId;
      fishDrag = null;
      fishPress(meF, false);
      fishPress(meF, true, 'tap', e.timeStamp / 1000);
    } else if (fishTouch.size === 2) { fishDrag = null; fishPinch = 0; }                          // two fingers: zoom
    else { fishPtr = e.pointerId; fishDrag = { x: e.clientX, y: e.clientY, yaw: fishCam.yaw, pitch: fishView.pitch, moved: false }; }   // a tap, or a drag to look around
    return;
  }
  if (decor.on && !touches.size && decorGrab(e)) return;   // picked up a piece: drag it instead of the view
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  farmTap = touches.size === 1 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  pinch = 0;
});
window.addEventListener('pointermove', e => {
  const ft = fishTouch.get(e.pointerId);
  if (ft) {
    ft.x = e.clientX; ft.y = e.clientY;
    if (fishTouch.size === 2) {   // pinch to zoom
      const [m, n] = [...fishTouch.values()], d = Math.hypot(m.x - n.x, m.y - n.y);
      if (fishPinch) { if (swingCam.on) setSwingView(swingCam.pitch, swingCam.zoom * fishPinch / d); else setFishView(fishView.pitch, fishView.zoom * fishPinch / d); }
      fishPinch = d;
      return;
    }
  }
  if (fishDrag && e.pointerId === fishPtr) {
    const dx = e.clientX - fishDrag.x, dy = e.clientY - fishDrag.y;
    if (Math.hypot(dx, dy) > 8) fishDrag.moved = true;
    if (fishDrag.moved && swingCam.on) {
      swingCam.yaw = fishDrag.yaw - dx * 0.012;
      setSwingView(fishDrag.pitch + dy * 0.006, swingCam.zoom);
    } else if (fishDrag.moved) {
      fishCam.yaw = fishDrag.yaw - dx * 0.012;
      setFishView(fishDrag.pitch + dy * 0.006, fishView.zoom);   // drag down to look down from higher up
    }
    return;
  }
  if (decor.drag && decor.drag.id === e.pointerId) { decorDrag(e); return; }
  const p = touches.get(e.pointerId);
  if (!p || game.state !== 'farm') return;
  if (farmTap && Math.hypot(e.clientX - farmTap.x, e.clientY - farmTap.y) > 10) farmTap = null;   // it's a drag, not a tap
  if (touches.size === 1 && !farmTap) {            // drag: the ground under your finger follows it
    if (groundAt(p.x, p.y, _a) && groundAt(e.clientX, e.clientY, _b)) {
      farmCam.x = clamp(farmCam.x + _a.x - _b.x, FARM_PAN.x0, FARM_PAN.x1);
      farmCam.z = clamp(farmCam.z + _a.z - _b.z, FARM_PAN.z0, FARM_PAN.z1);
      updateCamera(0);
    }
  }
  p.x = e.clientX; p.y = e.clientY;
  if (touches.size === 2) {                        // pinch
    const [m, n] = [...touches.values()], d = Math.hypot(m.x - n.x, m.y - n.y);
    if (pinch) zoomFarm(d / pinch);
    pinch = d;
  }
});
function farmPointerUp(e) {
  if (fishTouch.delete(e.pointerId)) {
    fishPinch = 0;
    if (fishPtr !== e.pointerId) return;   // the other finger of a pinch, or a second thumb
  }
  if (fishPtr != null && fishPtr === e.pointerId) {
    fishPtr = null;
    const f = fishers.get(myKey());
    if (f && fishDrag && !fishDrag.moved && e.type === 'pointerup') fishPress(f, true, 'tap');   // it was a tap: cast
    if (!f && fishDrag && !fishDrag.moved && e.type === 'pointerup') spinJump(walkerOf(myKey()));   // (or, on the ice, a spinning jump)
    if (f) fishPress(f, false);
    fishDrag = null;
    return;
  }
  if (decor.drag && decor.drag.id === e.pointerId) { decorDrop(); return; }
  if (!touches.delete(e.pointerId)) return;
  pinch = 0;
  if (!farmTap || farmTap.id !== e.pointerId || e.type !== 'pointerup') return;
  farmTap = null;
  tapFarm(e.clientX, e.clientY);
}
window.addEventListener('pointerup', farmPointerUp);
window.addEventListener('pointercancel', farmPointerUp);
window.addEventListener('wheel', e => {
  if (jam.open) {
    if (e.target.closest?.('.jamStage')) { e.preventDefault(); setJamView(jam.view.pitch, jam.view.zoom * Math.exp(e.deltaY * 0.0015)); }
    return;
  }
  if (game.state !== 'farm' || game.picking) return;
  e.preventDefault();
  if (fishCam.on) { setFishView(fishView.pitch, fishView.zoom * Math.exp(e.deltaY * 0.0015)); return; }   // the fishing camera
  if (swingCam.on) { setSwingView(swingCam.pitch, swingCam.zoom * Math.exp(e.deltaY * 0.0015)); return; }   // the swing's
  zoomFarm(Math.exp(-e.deltaY * 0.0015));
}, { passive: false });
// A tap on the pond or the Bunkhouse opens it; a tap on a hopper gets a happy hop.
function tapFarm(x, y) {
  if (decor.on) return;
  _ndc.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const hit = (obj) => _ray.intersectObject(obj, true).length > 0;
  const me = walkerOf(myKey());
  const w = farm.walkers.find(w => !w.hidden && hit(w.m.group));
  if (w) { w.hop = 0.5; sfx.hop(w.id); return; }
  if ((!GUEST || farm.porch) && farm.pieces.swing && (hit(farm.pieces.swing.group) || (groundAt(x, y, _a) && onSwing(_a.x - farm.group.position.x, _a.z - farm.group.position.z)))) { goSwing(me, true); return; }   // the frame, or anywhere on its patch of grass
  const dq = farm.pieces.dancesquare, danceHit = dq && _ray.intersectObject(dq.group, true)[0];
  if (danceHit) {   // the Dance Square: the DJ Booth's end of it, or anywhere on the floor
    const fx = danceHit.point.x - farm.group.position.x, fz = danceHit.point.z - farm.group.position.z, a = dq.r * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const lx = (fx - dq.x) * ca - (fz - dq.z) * sa, lz = (fx - dq.x) * sa + (fz - dq.z) * ca;   // into the square's own space
    if (danceHas('booth') && lz < -1.95 && Math.abs(lx) < 1.9) goDance(me, 'booth');
    else { const [x, z] = pieceToFarm(dq, clamp(lx, -2, 2), clamp(lz, -1.5, 1.6)); goDance(me, 'floor', x, z); }
    return;
  }
  if (farm.pieces.rink && hit(farm.pieces.rink.group)) { goSkate(me); return; }
  const pondHit = _ray.intersectObject(farm.pieces.pond.group, true)[0];
  if (pondHit && (GUEST || onDock(pondHit.point))) { goFish(myKey(), 'tap'); return; }
  if (GUEST && farm.stageBuilt && hit(farm.pieces.stage.group)) { openJam(); return; }   // a guest can jump on stage whenever they like
  if (hit(farm.pieces.barn.group)) { openLounge(); return; }
  if (!GUEST) {   // a guest's taps on other buildings just hop there
    if (hit(farm.pieces.bunk.group)) { openBunk(); return; }
    if (hit(farm.pieces.stage.group)) { stageAct(); return; }
    if (hit(farm.pieces.sushi.group)) { openSushi(); return; }
    if (farm.pieces.noticeboard && hit(farm.pieces.noticeboard.group)) { const p = posterNow(); if (p.tap) { sfx.ensure(); p.tap(); } return; }
    if (hit(farm.pieces.pond.group)) { openPond(); return; }
    if (groundAt(x, y, _a) && inPlot(_a.x - farm.group.position.x, _a.z - farm.group.position.z)) { openLand(); return; }
  }
  if (groundAt(x, y, _a)) hopToward(myKey(), _a.x - farm.group.position.x, _a.z - farm.group.position.z);
}
// Stop the page itself from scrolling or bouncing, but let panels (pickers, settings) scroll.
document.addEventListener('touchmove', e => { if (!e.target.closest('.sheet, .partyPanel, input[type=range]')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
// Browsers only let sound start from a tap, click or key press. Any of them, anywhere
// (panels and drags included), starts or wakes the music; iOS counts the touch ending,
// not starting, so listen for both. Capture phase so nothing can swallow it first.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(type, () => sfx.ensure(), { capture: true, passive: true });
}
// The logo greets you on the farm; the first touch, click, key or controller press
// tucks it away to free up the screen, and the tip appears at the top instead.
const dismissLogo = () => document.body.classList.remove('show-logo');
function fitLogo() {   // a quarter of the screen's height, never wider than most of its width
  const el = document.querySelector('.logo'), w = el.offsetWidth, h = el.offsetHeight;
  if (w && h) el.style.setProperty('--logo-s', Math.min(innerHeight * 0.25 / h, innerWidth * 0.8 / w).toFixed(3));
}
fitLogo();
document.fonts?.ready.then(fitLogo);
window.addEventListener('resize', fitLogo);
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, dismissLogo, { capture: true, passive: true });
document.addEventListener('contextmenu', e => e.preventDefault());

const KEYS = {
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
window.addEventListener('keyup', e => {
  if (jam.open) letGo('k' + e.code);
  const meF = fishers.get(myKey()), kf = keysPlayer() && fishers.get('p' + keysPlayer());
  if (meF && (e.code === 'Space' || e.code === 'Enter')) fishPress(meF, false);
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) fishCam.spin = swingCam.spin = 0;
  if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) fishCam.tilt = swingCam.tilt = 0;
  if (['KeyQ', 'KeyE'].includes(e.code)) fishCam.zoomSpin = swingCam.zoomSpin = 0;
  if (kf && e.code.startsWith('Arrow')) fishPress(kf, false);
});
window.addEventListener('keydown', e => {
  sfx.ensure();
  if (e.target.closest?.('input')) { if (e.code === 'Escape') { closeParty(); closeSupport(); } return; }   // typing a room code, or a supporter code
  if (partyOpen()) { if (e.code === 'Escape' || e.code === 'Enter') closeParty(); e.preventDefault(); return; }
  if (game.picking && supportOpen()) { if (e.code === 'Escape') closeSupport(); return; }
  if (game.picking && pickOpen()) { if (e.code === 'Escape') closePick(); return; }
  if (game.picking && nudgeOpen()) {   // Feeling off beat? Enter starts the helper, Escape is "Later"
    if (e.code === 'Enter' || e.code === 'Space') startNudge();
    else if (e.code === 'Escape') closeNudge(true);
    e.preventDefault();
    return;
  }
  if (game.picking && tapOpen()) {   // Latency Helper: Space or Enter taps, Escape closes
    if (e.code === 'Escape') closeTap();
    else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { if ($('tapGo').hidden) tapHit(e.timeStamp / 1000); else tapStart(); }   // tapping along, or starting
    e.preventDefault();
    return;
  }
  if (game.picking && settingsOpen()) {   // Settings: arrows change things, Tab / Q / E switch tabs, Escape or Enter closes
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (/^(Tab|KeyQ|KeyE)$/.test(e.code)) setSettingsTab(setTab === 'set' ? 'upd' : 'set');
    else if (setTab === 'upd' && nav) { if (nav === 'up' || nav === 'down') document.querySelector('.setPanel .panelBody').scrollBy({ top: nav === 'down' ? 80 : -80 }); }
    else if (nav) { document.body.classList.add('keys'); settingsNav(nav); }
    else if (e.code === 'Escape' || e.code === 'Enter') closeSettings();
    e.preventDefault();
    return;
  }
  if (game.picking && masteryOpen()) { if (e.code === 'Escape') { closeMastery(); openBook(); } e.preventDefault(); return; }
  if (game.picking && bookOpen()) { if (e.code === 'KeyM') openMastery(); else if (e.code === 'Escape' || e.code === 'Enter') closeBook(); e.preventDefault(); return; }
  if (game.picking && photoOpen()) { if (e.code === 'Escape') closePhoto(); return; }
  if (game.picking && buddyAskOpen()) { if (e.code === 'Escape') closeBuddyAsk(); else if (e.code === 'Enter') $('buddyAskGo').click(); e.preventDefault(); return; }
  if (game.picking && rewardsOpen()) { if (e.code === 'Escape') closeRewards(); e.preventDefault(); return; }
  if (game.picking && questsOpen()) { if (e.code === 'Escape') closeQuests(); e.preventDefault(); return; }
  if (game.picking && eventOpen()) { if (e.code === 'Escape') { if (eventAsk()) { closeAsk(); refreshEvent(); } else closeEvent(); } else if ((e.code === 'Enter' || e.code === 'Space') && eventAsk()) sayYes(); e.preventDefault(); return; }
  if (game.picking && bagOpen()) { bagKey(e.code); e.preventDefault(); return; }
  if (game.picking && loungeOpen()) { if (e.code === 'Escape') closeLounge(); return; }   // (keys only reach here when the game in the frame doesn't have them)
  if (lounge.on) { if (e.code === 'Escape') leaveLounge(); else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); playLounge(); } return; }   // at the games table
  if (game.picking && landOpen()) {   // More Land: Enter buys, Escape closes
    if (e.code === 'Enter' || e.code === 'Space') buyLand();
    else if (e.code === 'Escape') closeLand();
    e.preventDefault();
    return;
  }
  if (game.picking && pondOpen()) {   // Fish Pond panel: Enter buys, F goes fishing, B opens the backpack, Escape closes
    if (e.code === 'Enter' || e.code === 'Space') buyPond();
    else if (e.code === 'KeyF') goFish(myKey(), 'keys');
    else if (e.code === 'KeyB') openBag();
    else if (e.code === 'Escape') closePond();
    e.preventDefault();
    return;
  }
  if (jam.open) {   // Jam Stage: Q-I / A-K / Z-, play (as many as the scale has), +/- octave, Escape leaves
    if (e.repeat) { e.preventDefault(); return; }
    if (partyOpen()) { if (e.code === 'Escape' || e.code === 'Enter') closeParty(); e.preventDefault(); return; }
    setJamInput('keys');
    const row = JAM_KEYS.findIndex(r => r.includes(e.code));
    const drum = jam.drums ? +Object.keys(DRUM_KEYS).find(d => DRUM_KEYS[d] === e.code) : NaN;
    if (e.code === 'Tab') setInst(nextInst());
    else if (jam.drums) { if (!isNaN(drum)) playDrum(drum); else if (e.code === 'Escape') closeJam(); }
    else if (row >= 0) { const col = JAM_KEYS[row].indexOf(e.code); if (col < padCols()) playPad(row, col, 'k' + e.code); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'BracketRight' || e.code === 'ArrowRight') setOctave(1);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'BracketLeft' || e.code === 'ArrowLeft') setOctave(-1);
    else if (e.code === 'Escape') closeJam();
    e.preventDefault();
    return;
  }
  if (game.picking && sushiOpen()) { if (e.code === 'Escape') closeSushi(); return; }
  if (game.picking && stageOpen()) {   // Jam Stage plot: Enter builds, Escape closes
    if (e.code === 'Enter' || e.code === 'Space') buildJamStage();
    else if (e.code === 'Escape') closeStage();
    e.preventDefault();
    return;
  }
  if (game.picking && shopOpen()) {   // shop: arrows pick, Enter buys, Tab / Q / E switch tabs, [ / ] scales, Escape closes
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (nav) { document.body.classList.add('keys'); shopFocus = gridStep(shopCards(), shopFocus, nav); refreshShop(); }
    else if (/^(Tab|KeyQ|KeyE)$/.test(e.code)) setShopTab(shopTab === 'decor' ? 'music' : 'decor');
    else if (shopTab === 'music' && /^Bracket(Left|Right)$/.test(e.code)) nextScale(e.code === 'BracketLeft' ? -1 : 1);
    else if (e.code === 'Enter' || e.code === 'Space') shopBuy();
    else if (e.code === 'Escape') closeShop();
    e.preventDefault();
    return;
  }
  if (decor.on && !game.picking) {   // Decorate: arrows move, Tab/X next, R turns, S shop, Enter/Escape done
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (nav) nudgePiece(nav);
    else if (e.code === 'Tab' || e.code === 'KeyX') nextPiece();
    else if (e.code === 'KeyR') rotatePiece();
    else if (e.code === 'KeyS') openShop();
    else if (e.code === 'Enter' || e.code === 'Escape') exitDecor();
    e.preventDefault();
    return;
  }
  if (game.picking && buildsOpen()) {   // Farm Buildings: arrows pick, Enter opens, Escape closes
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (nav) { document.body.classList.add('keys'); buildsNav(nav); }
    else if (e.code === 'Enter' || e.code === 'Space') buildAct();
    else if (e.code === 'Escape') closeBuilds();
    e.preventDefault();
    return;
  }
  if (game.picking && bunkOpen()) {   // Bunkhouse: arrows pick a hopper, Enter builds or invites
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (nav) { document.body.classList.add('keys'); bunkNav(nav); }
    else if (e.code === 'Enter' || e.code === 'Space') bunkAct();
    else if (e.code === 'Escape') closeBunk();
    e.preventDefault();
    return;
  }
  if (game.picking) {   // arrow keys + Enter work in the picker too
    const nav = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
    if (nav) { document.body.classList.add('keys'); heroNav(nav); }
    else if (e.code === 'Enter' || e.code === 'Space') pickHero(shownCards()[heroFocus].dataset.id);
    else if (e.code === 'Escape') closeHeroes();
    e.preventDefault();
    return;
  }
  if (game.state === 'farm' && !game.picking && swingCam.on) {   // on the swing: look around like fishing; Space, Enter or Escape hops off
    const turn = { KeyA: 1, KeyD: -1, ArrowLeft: 1, ArrowRight: -1 }[e.code], tilt = { KeyW: -1, KeyS: 1, ArrowUp: -1, ArrowDown: 1 }[e.code], zoom = { KeyQ: -1, KeyE: 1 }[e.code];
    if (turn) swingCam.spin = turn;
    else if (tilt) swingCam.tilt = tilt;
    else if (zoom) swingCam.zoomSpin = zoom;
    else if (['Space', 'Enter', 'Escape'].includes(e.code)) leaveCloseUp();
    e.preventDefault();
    return;
  }
  if (game.state === 'farm' && !game.picking) {   // fishing: Space or Enter casts and reels, F or Escape stops
    const meF = fishers.get(myKey()), kp = keysPlayer(), kf = kp && fishers.get('p' + kp);
    const turn = { KeyA: 1, KeyD: -1, ...(kp ? {} : { ArrowLeft: 1, ArrowRight: -1 }) }[e.code];
    if (meF && turn) { fishCam.spin = turn; e.preventDefault(); return; }
    const tilt = { KeyW: -1, KeyS: 1, ...(kp ? {} : { ArrowUp: -1, ArrowDown: 1 }) }[e.code], zoom = { KeyQ: -1, KeyE: 1 }[e.code];
    if (meF && tilt) { fishCam.tilt = tilt; e.preventDefault(); return; }
    if (meF && zoom) { fishCam.zoomSpin = zoom; e.preventDefault(); return; }
    if (meF && ['Space', 'Enter', 'Escape', 'KeyF'].includes(e.code)) {
      if (e.code === 'Escape' || e.code === 'KeyF') stopFish(myKey());
      else if (!e.repeat) fishPress(meF, true, 'keys', e.timeStamp / 1000);
      e.preventDefault();
      return;
    }
    if (kp && e.code === 'ShiftRight') { toggleFish('p' + kp, 'arrows'); e.preventDefault(); return; }   // the keyboard friend
    if (kf && e.code.startsWith('Arrow')) { if (!e.repeat) fishPress(kf, true, undefined, e.timeStamp / 1000); e.preventDefault(); return; }
    if (e.code === 'KeyF') { goFish(myKey(), 'keys'); return; }
  }
  if (game.state === 'farm') {          // Enter starts the day, P opens the pond, B the buildings, C picks a hopper
    if (e.code === 'Enter' || e.code === 'Space') { startDay(); e.preventDefault(); }
    else if (e.code === 'KeyP') openPond();
    else if (e.code === 'KeyB') openBuilds();
    else if (e.code === 'KeyE') enterDecor();
    else if (e.code === 'KeyJ') stageAct();
    else if (e.code === 'KeyM') openShop();
    else if (e.code === 'KeyC') openHeroes();
    else if (e.code === 'KeyO') openSettings();
    else if (KEYS[e.code] && keysPlayer() && e.code.startsWith('Arrow')) { if (!e.repeat && !game.picking) onPlayer(keysPlayer(), { t: 'hop', dx: KEYS[e.code][0], dr: KEYS[e.code][1] }); e.preventDefault(); }
    else if (KEYS[e.code] && hostFarmHop(...KEYS[e.code])) e.preventDefault();
    return;
  }
  if (game.state === 'over' && (e.code === 'Space' || e.code === 'Enter')) { goFarm(); return; }
  if (game.where === 'road' && (e.code === 'KeyX' || e.code === 'ShiftLeft' || e.code === 'ShiftRight')) { dash(); return; }
  if (game.state !== 'title' && game.state !== 'play') return;
  if (e.code === 'Space' && !e.repeat) { move(0, 1); e.preventDefault(); return; }
  const k = KEYS[e.code];
  if (k && !e.repeat && keysPlayer() && e.code.startsWith('Arrow')) { onPlayer(keysPlayer(), { t: 'hop', dx: k[0], dr: k[1] }); e.preventDefault(); return; }   // the keyboard player
  if (k && !e.repeat) { move(...k); e.preventDefault(); }
});

$('play').addEventListener('click', () => { sfx.ensure(); goFarm(); });
// Look: ?look=bold in the URL wins, otherwise the last one picked on this device.
applyLook();
const soundBtn = $('sound');
soundBtn.classList.toggle('muted', sfx.muted);
soundBtn.addEventListener('click', () => { sfx.ensure(); soundBtn.classList.toggle('muted', sfx.toggle()); });

// ---------- main loop ----------
let last = performance.now();
function step(dt) {
  if (GUEST && game.where === 'road') dt = guestRoadDt(dt);   // keep in time with the host's road
  game.time += dt;
  if (game.where === 'road') {
    const still = game.stopT > 0;   // the Midnight Roll: everything holds still
    if (!still) game.roadT += dt;
    if (!GUEST) tellRoad();
    updateSushi(dt);
    for (const lane of lanes.values()) {
      if (still) continue;
      updateLane(lane, dt, game.time);
      for (const c of lane.coins) {
        c.m.rotation.y = Math.sin(game.time * 1.6 + c.c) * 0.7;
        c.m.position.y = LANE_Y[lane.type] + Math.abs(Math.sin(game.time * 3 + c.c)) * 0.06;
      }
    }
    updatePlayer(dt);
  } else updateFarm(dt);
  updateCamera(dt);
  updateUsePrompt();
  updateTip(dt);
  updateFishing(dt);
  if (game.where === 'road') ensureLanes();
  updateParts(dt);
  if (game.state === 'play' && game.crew.some(h => h.alive && !h.parked)) {   // the day wears on
    game.day -= dayDrain(game.score) * dt;
    if (game.day <= 0) { game.day = 0; for (const h of game.crew) if (h.alive && !h.parked) die('night', null, null, h); }
  }
  game.dawn = Math.min(1, game.dawn + dt * 0.4);   // after the sunrise, the road brightens to full day
  game.light = game.where === 'farm' ? farmLight() : Math.min(game.day, game.dawn);
  updateSpooky(dt);
  updateDay();
  if (music && Math.abs(spooky.k - (music.spooky ?? -1)) > 0.02) { music.spooky = spooky.k; music.setSpooky(spooky.k); }
  if (music && Math.abs(game.light - (music.day ?? -1)) > 0.02) { music.day = game.light; music.setDay(game.light); }
  updateFlies(dt);
  hudDay();
  if (jam.open) jamFrame(dt);
  if (!loungeOpen()) renderCel();   // (the Game Lounge covers the screen)
}
function frame(now) {
  pollPad();
  const dt = (now - last) / 1000;
  if (!game.frozen) { if (!loungeOpen()) watchFrames(dt); step(Math.min(0.05, dt)); }   // frozen: tests drive the frames themselves
  last = now;
  requestAnimationFrame(frame);
}

// ---------- character select ----------
// Portraits are rendered once in a throwaway WebGL context: a head-only cut-out
// of Betty Lou for the select button, and a full-body shot of each hopper.
function renderPortraits() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xfff4ec, 0x7d6fa8, 1.5));
  const key = new THREE.DirectionalLight(0xfff3dc, 2.4);
  key.position.set(-2, 5, 6);
  sc.add(key);
  const shot = (h, size, cy, half, clipBelow, turn = Math.PI - 0.45) => {
    r.setSize(size, size, false);
    r.clippingPlanes = clipBelow == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 1, 0), -clipBelow)];
    const m = h.build();
    m.group.rotation.y = turn;   // three-quarter view, facing the camera
    sc.add(m.group);
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50);
    cam.position.set(0, cy + 1.2, 10);
    cam.lookAt(0, cy, 0);
    r.render(sc, cam);
    sc.remove(m.group);
    return r.domElement.toDataURL('image/png');
  };
  // Head and shoulders of every hopper, for the button that picks your hopper: framed
  // like Betty Lou's, moved up or down by how much taller or shorter each one is.
  const built = HEROES.map(h => h.build()), tops = built.map(m => new THREE.Box3().setFromObject(m.group).max.y);
  const LIFT = { catstar: -0.42, moonbun: -0.15, bunnycap: -0.3, rudolph: -0.2, santa: -0.06 };   // springs and ears stand tall above the face
  const heads = built.map((m, i) => { const d = tops[i] - tops[0] + (LIFT[HEROES[i].id] || 0); return shot({ build: () => m }, 160, 1.08 + d, 0.72, 0.74 + d); });
  const cards = HEROES.map(h => shot(h, 256, 0.8, 0.98));
  const decor = DECOR.map(id => shot({ build: () => { const group = new THREE.Group(); PIECES[id].build(group); group.scale.setScalar(PIECES[id].icon || 1); return { group }; } }, 256, 0.9, 1.1, null, -0.45));
  const builds = BUILDINGS.map(b => shot({ build: () => {   // each building as it looks once built, whether it is yet or not
    const group = new THREE.Group(), was = [farm[b.id], farm[b.flag]];
    farm[b.id] = group; farm[b.flag] = true;
    b.draw();
    [farm[b.id], farm[b.flag]] = was;
    return { group };
  } }, 256, 1.0, 1.75, null, -0.45));
  const season = Object.fromEntries((WINTER ? ['xmastree', 'cabin', 'rink'] : []).map(id => [id, shot({ build: () => { const group = new THREE.Group(); PIECES[id].build(group); group.scale.setScalar(PIECES[id].icon); return { group }; } }, 256, id === 'rink' ? 0.45 : 0.9, 1.15, null, -0.45)]));
  const fish = FISH.map(sp => shot({ build: () => fishModel(sp) }, 192, 0.5, 0.7, null, 0.35));
  const porch = shot({ build: () => { const group = new THREE.Group(); buildPorchSwing(group); group.scale.setScalar(PIECES.swing.icon); return { group }; } }, 256, 1.05, 1.25, null, -0.45);   // (taller, with its roof)
  r.dispose();
  r.forceContextLoss();
  return { heads, cards, decor, builds, fish, porch, season };
}

const shots = renderPortraits();
// Your hopper's face on the button, on the same colour as their card in the hopper picker.
const darken = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
function showHeroBtn() {
  const i = Math.max(0, HEROES.findIndex(h => h.id === heroId)), bg = HEROES[i].bg;
  document.querySelectorAll('.heroBtn').forEach(b => {
    b.querySelector('img').src = shots.heads[i];
    b.style.setProperty('--c1', bg);
    b.style.setProperty('--c2', darken(bg, 0.86));
  });
}
showHeroBtn();
const heroGrid = $('heroGrid');
HEROES.forEach((h, i) => {
  const card = document.createElement('button');
  card.className = 'heroCard';
  card.dataset.id = h.id;
  card.style.background = h.bg;
  card.innerHTML = `<img class="cutout" alt="" src="${shots.cards[i]}"><span class="heroName">${heroName(h.id)}</span>`;
  card.hidden = !owned.has(h.id);   // hoppers still waiting in the Bunkhouse stay hidden
  card.addEventListener('click', () => pickHero(h.id));
  heroGrid.append(card);
});
const shownCards = () => [...heroGrid.children].filter(c => !c.hidden && c.dataset.id);   // not the Host Hoppers heading
// Arrow keys / d-pad through a grid of cards, however many columns fit the screen.
function gridStep(cards, i, dir) {
  const cols = Math.max(1, cards.filter(c => c.offsetTop === cards[0].offsetTop).length);
  const n = i + { left: -1, right: 1, up: -cols, down: cols }[dir];
  if (n < 0 || n >= cards.length) return i;
  if ((dir === 'left' || dir === 'right') && Math.floor(n / cols) !== Math.floor(i / cols)) return i;
  return n;
}
const anyPanel = () => !!document.querySelector('.sheet.show');
let heroFocus = 0;   // highlighted card (among the shown ones) when choosing with a controller or arrow keys
function markHero() {
  showHeroBtn();
  for (const c of heroGrid.children) c.classList.toggle('on', c.dataset.id === heroId);
  shownCards().forEach((c, i) => c.classList.toggle('focus', i === heroFocus));
}
function heroNav(dir) {
  heroFocus = gridStep(shownCards(), heroFocus, dir);
  markHero();
}
function openHeroes() {
  stopFish(myKey());   // a new hopper would leave the rod behind
  heroFocus = Math.max(0, shownCards().findIndex(c => c.dataset.id === heroId));
  markHero();
  $('heroes').classList.add('show');
  game.picking = true;
}
function closeHeroes() {
  $('heroes').classList.remove('show');
  game.picking = anyPanel();
}
function pickHero(id) {
  if (GUEST) guestNet.send({ t: 'pick', hero: id });   // the host has the last word (another friend may have it)
  heroId = id;
  store.set('bl-hero', id);
  if (!GUEST && HEROES.some(h => h.outfitOf === selfOf(id))) store.set('bl-wear', { ...store.get('bl-wear', {}), [selfOf(id)]: id });   // and that's what they'll wear from now on
  markHero();
  if (game.where === 'farm') placeFarmHero();   // show the new hopper in the yard straight away
  setTimeout(closeHeroes, 200);
}
document.querySelectorAll('.heroBtn').forEach(b => b.addEventListener('click', () => { sfx.ensure(); openHeroes(); }));
$('heroClose').addEventListener('click', closeHeroes);
$('heroes').addEventListener('click', e => { if (e.target.id === 'heroes') closeHeroes(); });
$('start').addEventListener('click', () => { sfx.ensure(); startDay(); });
$('pondBtn').addEventListener('click', () => { sfx.ensure(); openPond(); });

// ---------- Fish Pond panel ----------
const pondOpen = () => $('pond').classList.contains('show');
const needText = short => short <= 0 ? '' : short === 1 ? t('pondNeed1') : t('pondNeedN', { n: short });
// Switching the pond's style: the menu is named for the pond, and once there's more than
// one style, Change Style steps on to the next.
function setPondSkin(s) {
  if (s === pondSkin() || !pondSkins().includes(s)) return;
  store.set('bl-pond-skin', s);
  buildPond();
  sfx.place();
  farm.pond.getWorldPosition(_fw);
  burst(_fw.x, 0.4, _fw.z, s === 'goo' ? [0x9dff9a, 0x6bff7a, 0xffffff] : s === 'ice' ? [0xffffff, 0xc9a8ff, 0x8fe4ff] : [0xbfe9ff, 0xffffff, 0x5ccaf0], 18, 1.6, 4, 0.08, 0.7);
  refreshPond();
}
function refreshPond() {
  $('pondTitle').textContent = t('pondName.' + pondSkin());
  $('pondStyleBtn').hidden = pondSkins().length < 2;
  const cost = pondCost(farm.level), short = cost - game.coins;
  $('pondLevel').textContent = farm.level === 0 ? t('pondMuddy') : t('pondLevel', { n: farm.level });
  $('pondNext').textContent = pondNext(farm.level);
  $('pondCost').textContent = cost;
  $('pondBuy').disabled = short > 0;
  $('pondBuy').hidden = farm.level >= POND_MAX;
  document.querySelector('.pondNextRow .label').hidden = farm.level >= POND_MAX;
  $('bagN').textContent = bagCount() || '';
}
function openPond() {
  if (GUEST) { goFish(myKey(), document.body.classList.contains('pad') ? 'pad' : 'tap'); return; }   // a guest can't buy, but can fish
  if (game.state !== 'farm') return;
  refreshPond();
  $('pond').classList.add('show');
  game.picking = true;
}
function closePond() {
  $('pond').classList.remove('show');
  game.picking = anyPanel();
}
function buyPond() {
  if (!upgradePond()) { sfx.bump(); return; }
  refreshPond();
  const b = $('pondBuy');
  b.classList.remove('yay'); void b.offsetWidth; b.classList.add('yay');
}
$('pondBuy').addEventListener('click', buyPond);
$('pondStyleBtn').addEventListener('click', () => {
  const skins = pondSkins();
  setPondSkin(skins[(skins.indexOf(pondSkin()) + 1) % skins.length]);
});
$('pondClose').addEventListener('click', closePond);
$('pond').addEventListener('click', e => { if (e.target.id === 'pond') closePond(); });

// ---------- Fishing ----------
// Go fishing from the Fish Pond panel, by tapping the dock, or (friends) by tapping
// the pond. Your hopper hops to the dock, or to a free spot on the bank, and gets
// a rod out. Cast, wait for the bobber to dip, then hook it in time, and reel it
// in by tapping along with the music (see startReel). Everything caught goes in
// the Fish Book, and every fish (not the boots) into your Fish Backpack.
// Everyone can fish at once: you, friends on this screen (X to fish, A to reel,
// B to stop; the keyboard friend Right Shift and the up arrow), and guests on
// their own devices, who each see everyone else's rod and bobber and catches.
// The fish were replaced with this game's own: catches saved under the old names carry over.
const FISH_RENAMED = { pumpkinseed: 'buttonfish', crappie: 'picklefish', perch: 'candystripe', glowfin: 'fireflyfry', carp: 'mudmuffin', bass: 'haybelly', catfish: 'whiskers', eel: 'snoozefin', trout: 'banjofin', pike: 'tractortail', goldkoi: 'shiner', moonfish: 'cloudfin', sturgeon: 'thunderbelly', rainbowkoi: 'ribbon', ghostfish: 'wispfin' };
const newFishIds = o => Object.fromEntries(Object.entries(o).map(([id, v]) => [FISH_RENAMED[id] || id, v]));
const FISH_KEY = 'bl-fish';
const oldCatches = o => Object.fromEntries(Object.entries(o).map(([id, v]) => [id, v.songs ? v : { ...v, songs: ['classic'] }]));   // caught before songs were noted: they count as Classic
let fishBook = oldCatches(newFishIds(store.get(FISH_KEY, {})));   // id -> { n: how many, best: biggest in cm, songs: which farm songs it's been caught on }
const fishers = new Map();                         // walker key -> someone fishing on this screen
const seen = new Map();                            // walker key -> someone fishing on another screen (just their rod)
const catches = [];                                // catch cards floating over hoppers
const DOCK_Y = 0.15;
let fishPtr = null;                                // the finger or mouse button reeling for you
const fishTouch = new Map();                       // every finger down while fishing
let fishPinch = 0;
const pondPiece = () => farm.pieces.pond;
const farmToPond = (x, z) => {                     // a farm point in the pond's own space
  const p = pondPiece(), a = p.r * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - p.x, dz = z - p.z;
  return [dx * c - dz * s, dx * s + dz * c];
};
const fishName = id => t('fish.names.' + id);
// Where to stand: the end of the dock if there is one and it's free, else the
// nearest free spot on the bank that isn't up against something else.
function fishSpot(w) {
  const [rx, rz] = farm.pondR, p = pondPiece();
  const taken = [...fishers.values(), ...seen.values()].filter(f => f.w !== w).map(f => f.spot);
  if (farm.level >= POND_LOOKS.dock && !taken.some(s => s.dock)) {
    return { dock: true, at: pieceToFarm(p, rx * 0.55, rz * 0.75 - 0.4), land: pieceToFarm(p, rx * 0.55, rz + 0.8), aim: [rx * 0.55, -rz * 0.25] };
  }
  let best = null, bd = Infinity;
  for (let i = 0; i < 24; i++) {
    const th = i / 24 * Math.PI * 2, lx = Math.cos(th) * (rx + 0.6), lz = Math.sin(th) * (rz + 0.6);
    if (farm.level >= POND_LOOKS.dock && Math.abs(lx - rx * 0.55) < 0.7 && lz > 0) continue;   // not across the dock
    if (TORCH_AT.some(a => Math.abs(Math.atan2(Math.sin(th - a), Math.cos(th - a))) < 0.5)) continue;   // nor right by a torch
    const [x, z] = pieceToFarm(p, lx, lz);
    if (x < YARD.x0 || x > YARD.x1 || z < YARD.z0 || z > YARD.z1 || blockedAt(x, z)) continue;
    if (taken.some(s => Math.hypot(s.at[0] - x, s.at[1] - z) < 1)) continue;
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < bd) { bd = d; best = { at: [x, z], land: [x, z], aim: [Math.cos(th) * rx * 0.4, Math.sin(th) * rz * 0.4] }; }
  }
  return best;
}
// via: how they're playing, for the prompts: 'tap', 'pad', 'keys' (Space) or 'arrows'.
function goFish(key, via) {
  if (game.state !== 'farm' || decor.on || jam.open || fishers.has(key)) return;
  const w = walkerOf(key);
  if (!w || w.hidden) return;
  if (w.sit) standUp(w);   // off the swing first
  closePond();
  if (farm.level < 1) { if (key === myKey()) bettySays(t('fish.noFish')); sfx.bump(); return; }
  const spot = fishSpot(w);
  if (!spot) { sfx.bump(); return; }
  const f = { key, w, via, spot, st: 'walk', t: 0, tell: 0, hold: false, tapped: false, msg: '', msgT: 0, say: null, ui: fishUi(), rig: addRig(w) };
  fishers.set(key, f);
  w.fishing = true;
  w.goal = w.queued = null;
  hopToward(key, ...spot.land);
  if (key === myKey()) {
    document.body.classList.add('fishing');
    farmCam.x = clamp(spot.at[0], FARM_PAN.x0, FARM_PAN.x1);
    farmCam.z = clamp(spot.at[1] + 1.4, FARM_PAN.z0, FARM_PAN.z1);
  }
  sfx.pick();
}
function stopFish(key) {
  const f = fishers.get(key);
  if (!f) return;
  fishers.delete(key);
  f.ui.remove();
  dropRig(f.rig);
  const w = f.w;
  w.fishing = false;
  w.wait = STEER_IDLE;
  if (w.y) { w.y = 0; landLeap(w, ...f.spot.land, 0.4); }   // hop back off the dock
  if (f.st !== 'walk' && f.st !== 'settle') tellFish(f, false);
  if (key === myKey()) { document.body.classList.remove('fishing', 'reeling'); fishPtr = null; fishTouch.clear(); }
}
function stopAllFishing() {
  for (const key of [...fishers.keys()]) stopFish(key);
  for (const [key, s] of seen) { dropRig(s.rig); s.w.fishing = false; s.w.y = 0; seen.delete(key); }
}
const toggleFish = (key, via) => fishers.has(key) ? stopFish(key) : goFish(key, via);
// at: when it happened (an input event's timeStamp, in seconds): the reel judges the
// moment of the tap, not the frame that gets round to it.
function fishPress(f, down, via, at = performance.now() / 1000) {
  if (via) f.via = via;
  if (down && !f.hold) { f.tapped = true; f.tapAt = at; }
  f.hold = down;
}

// The rod in the hopper's hands, the bobber and the line between them.
const ROD_GEO = (() => {
  const v = new VB(0.6);
  v.cyl(0.012, 0.024, 0.95, 0, 0.475, 0, 0x8a5a33);
  v.cyl(0.032, 0.032, 0.16, 0, 0.1, 0, 0x3a2442);                        // the handle
  v.cyl(0.05, 0.05, 0.04, 0.045, 0.24, 0, 0xc9cfd4, 0, 0, Math.PI / 2);    // the reel
  return v.geometry();
})();
const BOB_GEO = (() => {
  const v = new VB(0.6);
  v.ball(0.06, 0.06, 0.06, 0, 0.03, 0, (x, y) => y > 0.03 ? 0xff4b4b : 0xffffff);
  v.cyl(0.008, 0.008, 0.06, 0, 0.11, 0, 0x3a2442);
  return v.geometry();
})();
const LINE_MAT = new THREE.LineBasicMaterial({ color: 0x3a2442 });
const _tip = new THREE.Vector3();
// Where each hopper holds the rod: in its right hand, or LeafWish's left (her wand's in the right).
const GRIP = { leafwish: [-0.33, 0.5, -0.02] };
function addRig(w) {
  const rod = new THREE.Mesh(ROD_GEO, VMAT), [gx, gy, gz] = GRIP[w.id] || [0.21, 0.31, -0.03];
  rod.position.set(gx, gy - 0.035, gz + 0.05);       // the handle runs through the hand
  rod.rotation.set(-0.95, 0, gx > 0 ? 0.15 : -0.15); // tipped out in front, toward the middle
  w.m.inner.add(rod);                                // so it hops and sways with them
  const bob = new THREE.Mesh(BOB_GEO, VMAT);
  bob.visible = false;
  farm.group.add(bob);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), LINE_MAT);
  line.frustumCulled = false;
  line.visible = false;
  line.layers.set(GLOW_LAYER);                       // a hairline, no ink outline
  farm.group.add(line);
  return { w, rod, bob, line, bx: 0, bz: 0, k: 1 };
}
function dropRig(rig) {
  rig.rod.removeFromParent();
  farm.group.remove(rig.bob, rig.line);
  rig.line.geometry.dispose();
}
function drawRig(rig, st, t) {
  const out = st === 'fly' || st === 'wait' || st === 'bite' || st === 'reel';
  rig.bob.visible = rig.line.visible = out;
  rig.rod.rotation.x = st === 'reel' ? -0.55 + Math.sin(t * 22) * 0.06 : st === 'bite' ? -0.8 : -0.95;
  if (!out) return;
  rig.rod.updateWorldMatrix(true, false);
  farm.group.worldToLocal(rig.rod.localToWorld(_tip.set(0, 0.95, 0)));
  let x = rig.bx, z = rig.bz, y = 0.07 + Math.sin(t * 3 + rig.bx * 5) * 0.012;
  if (st === 'bite') y -= 0.05 + Math.abs(Math.sin(t * 25)) * 0.03;
  if (st === 'reel') y -= 0.03 + Math.sin(t * 13) * 0.02;
  if (st === 'fly') {                                // flying out on an arc
    const k = rig.k;
    x = lerp(_tip.x, x, k); z = lerp(_tip.z, z, k);
    y = lerp(_tip.y, y, k) + Math.sin(Math.PI * k) * 0.6;
  }
  rig.bob.position.set(x, y, z);
  const pos = rig.line.geometry.attributes.position;
  pos.setXYZ(0, _tip.x, _tip.y, _tip.z);
  pos.setXYZ(1, x, y + 0.13, z);
  pos.needsUpdate = true;
}

// What's biting: any kind whose level the pond has reached (a level 3 pond has
// level 1, 2 and 3 fish), the common ones more often; the night fish only after dark.
function rollFish() {
  const dark = nightK() > 0.25;
  const can = FISH.filter(sp => sp.lvl <= farm.level && (!sp.night || dark));
  let r = Math.random() * can.reduce((n, sp) => n + sp.w, 0);
  for (const sp of can) if ((r -= sp.w) <= 0) return sp;
  return can[0];
}
function setSt(f, st, time = 0) {
  f.st = st;
  f.t = time;
  f.ui.classList.toggle('reeling', st === 'reel');
  if (f.key === myKey()) document.body.classList.toggle('reeling', st === 'reel');   // the Fish Book and Done buttons step aside
  tellFish(f);
}
function say(f, key) { f.msg = t('fish.' + key); f.msgT = 1.4; }
function cast(f) {
  const [ax, az] = f.spot.aim, j = () => (Math.random() - 0.5) * 0.4;
  [f.rig.bx, f.rig.bz] = pieceToFarm(pondPiece(), ax + j(), az + j());
  f.rig.k = 0;
  sfx.cast();
  setSt(f, 'fly', 0.5);
}
function stepFisher(f, dt) {
  const w = f.w, tap = f.tapped;
  f.tapped = false;
  f.t -= dt;
  f.msgT -= dt;
  switch (f.st) {
    case 'walk':                                     // hopping over; arrived (or stuck): one last hop onto the spot
      if (w.leap || w.goal) break;
      landLeap(w, ...f.spot.at, 0.45);
      if (f.spot.dock) w.y = DOCK_Y;
      f.st = 'settle';
      break;
    case 'settle':
      if (w.leap) break;
      { const [ax, az] = pieceToFarm(pondPiece(), ...f.spot.aim); w.face = Math.atan2(-(ax - w.x), -(az - w.z)); }
      setSt(f, 'ready');
      break;
    case 'ready': if (tap) cast(f); break;
    case 'fly':
      f.rig.k = clamp(1 - f.t / 0.5, 0, 1);
      if (f.t <= 0) {
        sfx.plop();
        burst(f.rig.bx, 0.08, FARM_Z + f.rig.bz, [0xffffff, 0xbfe9ff], 5, 0.5, 2, 0.05, 0.4);
        setSt(f, 'wait', 1.5 + Math.random() * 4.5);
      }
      break;
    case 'wait':
      if (tap) { say(f, 'soon'); sfx.bump(); setSt(f, 'ready'); }
      else if (f.t <= 0) {
        f.sp = rollFish();
        sfx.bite();
        burst(f.rig.bx, 0.08, FARM_Z + f.rig.bz, [0xffffff, 0xbfe9ff], 8, 0.8, 2.5, 0.06, 0.5);
        setSt(f, 'bite', 1.1);
      }
      break;
    case 'bite':
      if (tap) startReel(f);
      else if (f.t <= 0) { say(f, 'away'); sfx.lost(); setSt(f, 'ready'); }
      break;
    case 'reel': reelGame(f, tap); break;
    case 'show': if (f.t <= 0 || (tap && f.t < 2)) setSt(f, 'ready'); break;
  }
}
// Reeling in, to the music: notes slide along a lane toward the ring, and a tap as one
// reaches the ring catches it, sung in the hopper's voice up the scale. The notes are the
// song itself (songHit, in music.js): the easiest fish follow its plainest beat, and harder
// fish add the busier parts the band is playing. Harder fish also have a tighter window
// and allow fewer misses. A stray tap costs the next note, unless it was just late for one.
let BEAT = 60 / 84, BAR = 4 * BEAT, LOOP_S = 512 * BEAT / 4;   // the song's beat, four to the bar, and its 32-bar loop (they follow the song's tempo)
const CALM_BEAT = 60 / 84;   // the farm tune's own beat
function keepTempo() {
  if (!music || music.beat === BEAT) return;
  BEAT = music.beat;
  BAR = 4 * BEAT;
  LOOP_S = music.loop;
}
const reelBeats = lvl => lvl < 2 ? 4 : lvl < 6 ? 8 : lvl < 8 ? 12 : 16;   // whole bars, so a reel lines up with the song's own measures: one for the easiest fish, four for the hardest
const songNow = () => performance.now() / 1000;
// [sixteenths from the start, ...]: what the band plays over the reel, as busy as the fish is
// tricky. A quiet stretch (Psy Farm's bridge, say) reaches for the next layer up, so there's
// always enough to follow. No more than four sixteenths come in a row (three at the fast tempos).
function songRhythm(style, lvl, from) {
  const beats = reelBeats(lvl), maxRun = BEAT < 0.5 ? 3 : 4;
  let out = [];
  for (let top = lvl; top <= 9 && out.length < beats / 2; top++) {
    out = [];
    let run = 0;
    for (let s = 0; s < beats * 4; s++) {
      const d = songHit(style, from + s);
      if (!d || d > top) continue;
      run = out.at(-1) === s - 1 ? run + 1 : 1;
      if (run > maxRun) { run = 0; continue; }   // a breath
      out.push(s);
    }
  }
  return out;
}
function startReel(f) {
  const lvl = Math.min(f.sp.rhy || f.sp.lvl, 9);   // how tricky its rhythm is, not the pond level it came with
  const h = music ? music.heard() : { pos: 0, at: songNow(), swing: 0 };   // the beat as it comes out of the speakers
  const toBar = BAR - h.pos % BAR, start = h.at + (toBar < 2 * BEAT ? toBar + BAR : toBar);   // on the next downbeat at least a couple of beats away: the first note is always the "1"
  const dnb = music?.style === 'dnb', style = music?.style || 'classic', from = music ? music.stepAt(h.pos + start - h.at) : 0;
  const steps = songRhythm(style, lvl, from), notes = [];
  const SIXTEENTH = BEAT / 4;   // the song's own tempo: Farm House is the medium ride, Psy Farm the hard one
  const lane = f.ui.querySelector('.lane');
  lane.classList.toggle('dnb', dnb);
  lane.classList.toggle('zoomed', BEAT < CALM_BEAT);
  lane.querySelectorAll('.note').forEach(e => e.remove());
  for (const s of steps) {
    const el = document.createElement('i');
    el.className = 'note ' + (s % 4 === 0 ? 'quarter' : s % 2 ? 'sixteenth' : 'eighth');   // on the beat, on the .5, or on the .25 and .75: each its own look
    lane.append(el);
    const at = start + s * SIXTEENTH + (s % 2 ? h.swing * SIXTEENTH : 0);   // the tune swings its off-sixteenths
    notes.push({ at, pos: h.pos + at - h.at, el, done: 0, arp: chordArp(from + s, style), chord: chordAt(from + s) });   // pos: its place in the song; arp: the chord's arpeggio there; done: 1 caught, -1 missed
  }
  const fast = steps.some(s => s % 2) ? 2 : steps.some(s => s % 4) ? 3 : 4;   // closer notes: the lane shows fewer beats, so they spread out
  const k = (lvl - 1) / 8;
  f.g = {
    notes, ahead: fast * Math.max(BEAT, CALM_BEAT), tempo: BEAT,   // the fast songs zoom the lane out: more of the song in view, and the notes cross it no quicker than Classic's
    win: Math.max(0.065, Math.min(0.2 - k * 0.11, SIXTEENTH * 0.48)),   // 0.2 s either side down to under half a sixteenth, but never so tight it's down to luck
    need: Math.ceil(notes.length * (0.5 + k * 0.35)),           // half the notes, up to 85%
    hits: 0, miss: 0, sung: 0, offs: [], off: 0,
  };
  setSt(f, 'reel');
}
// The notes follow the song, not the clock: if the tune shifts mid-reel (a guest's music
// lining up with the host's, say), they shift with it.
function lockReel(g) {
  const h = music?.heard(), first = g.notes.find(n => !n.done);
  if (!h || !first || g.tempo !== BEAT) return;   // (the song changed under this reel: the notes just carry on)
  let gap = (first.pos - h.pos) % LOOP_S;
  if (gap > LOOP_S / 2) gap -= LOOP_S;
  if (gap < -LOOP_S / 2) gap += LOOP_S;
  const drift = h.at + gap - first.at;
  if (Math.abs(drift) < 0.012) return;   // the speakers' clock jitters a little: leave that be
  for (const n of g.notes) n.at += drift;
}
function judge(f, nt, ok, perfect) {
  const g = f.g;
  nt.done = ok ? 1 : -1;
  nt.el.classList.add(ok ? 'hit' : 'missed');
  if (g.chord !== nt.chord) { g.chord = nt.chord; g.walk = 0; }   // a new chord: back to its root
  const m = nt.arp[ARP_WALK[g.walk++ % ARP_WALK.length]];   // a miss skips its step, so the pattern carries on
  if (ok) { g.hits++; sfx.note(f.w.id, noteHz(m) * 2 ** jam.oct); }   // the next note of the chord's arpeggio
  else g.miss++;
  say(f, ok ? (perfect ? 'perfect' : 'good') : 'miss');
  f.msgT = 0.5;
}
// Whatever lag is left (a slow screen, Bluetooth headphones, how someone hears the
// beat) the game learns: each reel, it looks at how early or late the taps landed and
// moves this device's offset half way there. It stays on the device.
// The player can set it themselves (Settings > Rhythm latency, or the Latency Helper's
// tap-along), and switch the learning off: it gets confused by players still finding
// the beat. It's applied wherever taps are judged against the music.
let beatLag = clamp(store.get('bl-beat-lag', 0.02), -0.1, 0.35);
let beatAuto = store.get('bl-beat-auto', false);
function setBeatLag(sec) {
  beatLag = clamp(Math.round(sec * 1000) / 1000, -0.1, 0.35);
  store.set('bl-beat-lag', beatLag);
}
function learnLag(g) {
  if (!beatAuto || g.offs.length < 4) return;
  const o = g.offs.sort((a, b) => a - b), mid = o[o.length >> 1];
  beatLag = clamp(beatLag + (mid - beatLag) * 0.5, -0.1, 0.35);
  store.set('bl-beat-lag', Math.round(beatLag * 1000) / 1000);
}
function reelGame(f, tap) {
  const g = f.g, now = songNow() - beatLag;
  if (tap) {
    const at = (f.tapAt ?? songNow()) - beatLag;
    const near = g.notes.filter(n => !n.done).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
    if (near && Math.abs(near.at - at) < 0.25) g.offs.push(beatLag - (near.at - at));   // how late the tap really was (before the offset)
    if (near && Math.abs(near.at - at) > g.win && Math.abs(near.at - at) < 0.5) g.off++;   // there, but off the beat
    const nt = near && Math.abs(near.at - at) <= g.win ? near : null;   // the nearest note, where they come close together
    if (nt) judge(f, nt, true, Math.abs(nt.at - at) <= g.win * 0.45);
    else if (g.notes.some(n => n.done && Math.abs(n.at - at) < g.win + 0.12)) sfx.bump();   // just late (or early) for one that's already counted: that's all it costs
    else { const next = g.notes.find(n => !n.done && n.at - at < 0.5); if (next) judge(f, next, false); else sfx.bump(); }
  }
  for (const nt of g.notes) if (!nt.done && now - nt.at > g.win) judge(f, nt, false);
  if (g.notes.length - g.miss < g.need) { learnLag(g); offBeat(f); say(f, 'away'); sfx.lost(); setSt(f, 'ready'); }   // can't be caught now
  else if (g.notes.every(n => n.done)) { learnLag(g); offBeat(f); landFish(f); }
}
function logFish(id, cm) {   // into this device's Fish Book: is it a new kind, or the biggest yet?
  const was = fishBook[id];
  const song = catchSong(), before = song && mastered(song);
  fishBook[id] = { n: (was?.n || 0) + 1, best: Math.max(was?.best || 0, cm), songs: [...new Set([...(was?.songs || []), ...(song ? [song] : [])])] };
  store.set(FISH_KEY, fishBook);
  if (song && !before && mastered(song)) masteryToast(song);
  return { isNew: !was, isBest: !!was && cm > was.best };
}
function landFish(f) {
  const sp = f.sp, cm = Math.round(sp.cm[0] + (sp.cm[1] - sp.cm[0]) * Math.random() ** 1.6);
  const rec = logFish(sp.id, cm);
  if (buddyHere() && (f.key === myKey() || (isPlayerKey(f.key) && !party.players.get(+f.key.slice(1))?.guest))) questAdd('fish');
  if (sp.price) addToBag(sp.id);   // to sell from the Fish Pond, or craft with
  showCatch(f.w, sp, cm, rec);
  burst(f.rig.bx, 0.1, FARM_Z + f.rig.bz, [0xffffff, 0xbfe9ff, 0xffd23f], 14, 1.2, 3.5, 0.07, 0.6);
  sfx.splash();
  if (rec.isNew || rec.isBest) sfx.upgrade(); else if (sp.price) sfx.coin();
  const msg = { t: 'fc', k: f.key, sp: sp.id, cm };
  if (GUEST) guestNet.send(msg); else toGuests(msg);
  setSt(f, 'show', 3);
}
// A card over the hopper's head: the fish, its size, into the backpack, and New! or Best!
function showCatch(w, sp, cm, rec) {
  const el = document.createElement('div'), mine = w === walkerOf(myKey());   // yours shows where the beat lane was; a friend's floats over their hopper
  el.className = 'fishCatch' + (mine ? ' mine' : '');
  const badge = rec?.isNew ? t('fish.new') : rec?.isBest ? t('fish.best') : '';
  el.innerHTML = `<div class="card"><img alt="" src="${shots.fish[FISH.indexOf(sp)]}"><b></b><span class="cm"></span>${sp.price ? `<span class="gain">+1 ${BAG_SVG}</span>` : ''}${badge ? '<i class="badge"></i>' : ''}</div>`;
  el.querySelector('b').textContent = fishName(sp.id);
  el.querySelector('.cm').textContent = t('fish.cm', { n: cm });
  if (badge) el.querySelector('.badge').textContent = badge;
  document.body.append(el);
  for (const c of catches.filter(c => c.w === w)) c.t = Math.min(c.t, 0);   // one card per hopper
  catches.push({ el, w, t: 3, mine });
}
// Tell everyone else on the farm what we're up to, so they see our rod and bobber.
function tellFish(f, on = true) {
  f.tell = 2;
  const w = f.w, st = f.st === 'show' || f.st === 'walk' || f.st === 'settle' ? 'ready' : f.st;
  const [x, z] = on ? [w.x, w.z] : f.spot.land;   // stopping: where they hop back to
  const msg = { t: 'fv', k: f.key, on, x, z, dock: !!f.spot.dock, face: w.face, st, bx: f.rig.bx, bz: f.rig.bz };
  if (GUEST) { if (f.key === myKey()) guestNet.send(msg); }
  else toGuests(msg);
}
function applyFishView(m) {
  const w = walkerOf(m.k);
  if (!w) return;
  let s = seen.get(m.k);
  const x = clamp(+m.x, FARM_BOUNDS.x0, FARM_BOUNDS.x1), z = clamp(+m.z, FARM_BOUNDS.z0, FARM_BOUNDS.z1);
  if (!isFinite(x) || !isFinite(z)) return;
  if (!m.on) {
    if (s) { dropRig(s.rig); seen.delete(m.k); }
    w.fishing = false;
    w.y = 0;
    w.wait = STEER_IDLE;
    if (Math.hypot(w.x - x, w.z - z) > 0.1) landLeap(w, x, z, 0.4);   // back off the dock
    return;
  }
  if (!s) { s = { w, rig: addRig(w), spot: null, st: 'ready' }; seen.set(m.k, s); }
  w.fishing = true;
  w.goal = w.leap = null;
  w.x = w.tx = x; w.z = w.tz = z;
  w.y = m.dock ? DOCK_Y : 0;
  if (isFinite(+m.face)) w.face = +m.face;
  s.spot = { at: [x, z], dock: !!m.dock };
  s.st = ['ready', 'fly', 'wait', 'bite', 'reel'].includes(m.st) ? m.st : 'ready';
  if (s.st === 'fly') s.st = 'wait';
  s.rig.bx = clamp(+m.bx || 0, FARM_BOUNDS.x0, FARM_BOUNDS.x1);
  s.rig.bz = clamp(+m.bz || 0, FARM_BOUNDS.z0, FARM_BOUNDS.z1);
}
function remoteCatch(m) {
  const sp = FISH.find(s => s.id === m.sp), w = walkerOf(m.k);
  if (sp && w) showCatch(w, sp, clamp(m.cm | 0, 1, 999), null);
}
// The host hears from a guest: their rod or a catch.
function guestFish(slot, m) {
  if (m.t === 'fsell') return;   // from before the backpack: a guest's fish now go home with them
  const msg = { ...m, k: 'p' + slot };
  if (m.t === 'fv') applyFishView(msg); else remoteCatch(msg);
  toGuests(msg, slot);
}

// On screen: a speech bubble with what to do, and the reel meter beside the hopper.
function fishUi() {
  const el = document.createElement('div');
  el.className = 'fishUi';
  el.innerHTML = '<div class="fishSay"></div><div class="reel"><div class="lane"><i class="ring"></i></div><b class="count"></b></div>';
  document.body.append(el);
  return el;
}
const _scr = new THREE.Vector3();
function screenAt(w, up) {   // a point over a hopper's head, in screen pixels
  w.m.group.getWorldPosition(_scr);
  _scr.y += w.top + up;
  _scr.project(camera);
  return [(_scr.x + 1) / 2 * innerWidth, (1 - _scr.y) / 2 * innerHeight];
}
function promptFor(f) {
  if (f.msgT > 0) return f.msg;
  const how = { tap: '', pad: 'Pad', keys: 'Keys', arrows: 'Arrows' }[f.via] ?? '';
  if (f.st === 'ready') return f.t <= -30 ? t('fish.cast' + how) : '';   // a nudge, only once they've stood there a while without casting
  if (f.st === 'wait') return '…';
  if (f.st === 'bite') return '!';
  if (f.st === 'reel' && !f.g.hits && !f.g.miss) return t('fish.reel' + how);
  return '';
}
function placeFishUi(f, hide) {
  const el = f.ui;
  el.classList.toggle('away', hide);
  if (hide) return;
  const [x, y] = screenAt(f.w, 0.25);
  el.style.transform = `translate(${x}px, ${y}px)`;
  const big = fishCam.on && f.key === myKey(), reel = el.querySelector('.reel');
  el.classList.toggle('big', big);
  if (big) Object.assign(reel.style, { left: `${innerWidth / 2 - x}px`, top: `${innerHeight - clamp(innerHeight * 0.3, 110, 196) - y}px`, bottom: 'auto' });
  else reel.removeAttribute('style');
  const text = promptFor(f);
  if (text !== f.say) {
    f.say = text;
    const s = el.querySelector('.fishSay');
    s.textContent = text;
    s.classList.toggle('bite', text === '!');
  }
  if (f.st === 'reel') {   // the notes, sliding in toward the ring
    const now = songNow();
    for (const nt of f.g.notes) {
      const k = (nt.at - now) / f.g.ahead;
      nt.el.style.left = `calc(22px + ${k} * (100% - 36px))`;
      nt.el.hidden = k > 1.05 || k < -0.12;
    }
    el.querySelector('.count').textContent = `${f.g.hits}/${f.g.need}`;
  }
}
function updateFishing(dt) {
  if (game.where !== 'farm') return;
  const t = game.time, paused = game.picking;
  for (const f of fishers.values()) {
    if (f.st === 'reel') lockReel(f.g);
    if (!paused) stepFisher(f, dt);
    else if (f.st === 'reel') reelGame(f, false);   // no pausing a reel: the song plays on, so a menu left open loses the fish
    drawRig(f.rig, f.st, t);
    placeFishUi(f, paused);
    if ((f.tell -= dt) < 0 && f.st !== 'walk' && f.st !== 'settle') tellFish(f);   // now and then, for anyone who just arrived
  }
  for (const s of seen.values()) drawRig(s.rig, s.st, t);
  for (let i = catches.length - 1; i >= 0; i--) {
    const c = catches[i];
    if ((c.t -= dt) <= 0 || !farm.walkers.includes(c.w)) { c.el.remove(); catches.splice(i, 1); continue; }
    if (!c.mine) {
      const [x, y] = screenAt(c.w, 0.35);
      c.el.style.transform = `translate(${x}px, ${y}px)`;
    }
    c.el.classList.toggle('away', paused);
  }
}
// ---------- the fishing camera ----------
// Once your hopper is at the water, the camera drops down beside them: side on and
// close, the line, the bobber and the pond in view, with the beat lane underneath.
// It turns around them with a drag (while there's nothing on the line), A and D,
// or a controller's right stick or shoulder buttons.
// Drag up and down (or W / S, the right stick) to tilt it; zoom with the mouse wheel,
// a pinch, Q / E or the triggers. Tilt and zoom are remembered on this device.
const FISH_PITCH = [0.18, 1.25], FISH_ZOOM = [0.55, 1.8], FISH_SHADOW = 5;
const fishView = { pitch: 0.62, zoom: 1, ...store.get('bl-fishcam', {}) };
const fishCam = { on: false, yaw: 0, shown: 0, spin: 0, tilt: 0, zoomSpin: 0, swoop: 1, pitch: fishView.pitch, look: new THREE.Vector3() };
let fishViewTimer = null;
function setFishView(pitch, zoom) {
  fishView.pitch = clamp(pitch, ...FISH_PITCH);
  fishView.zoom = clamp(zoom, ...FISH_ZOOM);
  clearTimeout(fishViewTimer);
  fishViewTimer = setTimeout(() => store.set('bl-fishcam', { pitch: +fishView.pitch.toFixed(3), zoom: +fishView.zoom.toFixed(3) }), 600);
}
let fishDrag = null;                                 // a drag that turns the camera, or a tap that casts
const _fcLook = new THREE.Vector3();
const camFisher = () => { const f = fishers.get(myKey()); return f && f.st !== 'walk' && f.st !== 'settle' && !decor.on ? f : null; };
// Clouds for the views that look up at the sky (fishing, and the hopping game): puffy
// heaps in a ring out past the fog (which they ignore), white on top and a little blue
// beneath. The ring follows the camera like a faraway sky, drifts slowly round, and
// takes on the sky's colour as it gets dark.
const clouds = (() => {
  const vb = new VB(0.6), was = rnd;
  rnd = seeded(20261029);   // the same sky every time
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + rand(-0.15, 0.15), r = rand(44, 60), y = rand(5.5, 11), s = rand(1.4, 2.6);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = -Math.sin(a), tz = Math.cos(a);   // puffs strung out across the view
    const tone = (_x, py) => py < y + s * 0.15 ? 0xdbe8f6 : 0xffffff;
    for (let k = 0, n = ri(3, 5); k < n; k++) {
      const u = (k - (n - 1) / 2) * s * 0.9 + rand(-0.3, 0.3), big = s * (k === n >> 1 ? 1.25 : rand(0.75, 1));
      vb.ball(big * 1.2, big * 0.85, big, cx + tx * u, y + big * 0.3, cz + tz * u, tone);
    }
    vb.ball(s * 2.2, s * 0.45, s * 1.1, cx, y, cz, tone, 0, -a + Math.PI / 2, 0);   // a flat underside to sit on
  }
  rnd = was;
  const m = vb.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  m.castShadow = m.receiveShadow = false;
  m.visible = false;
  scene.add(m);
  return m;
})();
const _white = new THREE.Color(0xffffff);
function skyClouds(dt, x, z) {
  clouds.visible = true;
  clouds.position.set(x, 0, z);
  clouds.rotation.y += dt * 0.006;
  const lum = 0.2126 * skyCol.r + 0.7152 * skyCol.g + 0.0722 * skyCol.b;
  clouds.material.color.copy(skyCol).lerp(_white, clamp(lum * 1.3, 0, 1));
}
fishCamHook = dt => {
  const f = camFisher();
  if (!f) { Object.assign(fishCam, { on: false, yaw: 0, shown: 0, spin: 0, tilt: 0, zoomSpin: 0, swoop: 1, pitch: fishView.pitch }); return false; }
  useCamera(perspCam);
  skyClouds(dt, fishCam.look.x, fishCam.look.z);
  const w = f.w, base = farm.group.position, [ax, az] = pieceToFarm(pondPiece(), ...f.spot.aim);
  const dx = ax - w.x, dz = az - w.z, len = Math.hypot(dx, dz) || 1;
  let sx = -dz / len, sz = dx / len;                 // square on to the line
  if (sz < 0) { sx = -sx; sz = -sz; }                // from the front of the farm, to begin with
  fishCam.yaw += fishCam.spin * dt * 1.8;
  fishCam.shown += (fishCam.yaw - fishCam.shown) * Math.min(1, dt * 8);
  if (fishCam.tilt || fishCam.zoomSpin) setFishView(fishView.pitch + fishCam.tilt * dt * 0.9, fishView.zoom * Math.exp(fishCam.zoomSpin * dt * 1.2));
  fishCam.pitch += (fishView.pitch - fishCam.pitch) * Math.min(1, dt * 8);
  const c = Math.cos(fishCam.shown), s = Math.sin(fishCam.shown);
  [sx, sz] = [sx * c - sz * s, sx * s + sz * c];
  const halfW = Math.atan(Math.tan(perspCam.fov * Math.PI / 360) * perspCam.aspect);
  const dist = Math.max(4.4, (len + 1.2) / Math.tan(halfW));   // with the hopper in the middle, the bobber still fits, with room around
  const ty = (w.y || 0) + 0.92;   // the hopper's face (head height, at the hoppers' 1.3 scale) in the middle of the picture
  _fcLook.set(base.x + w.x, ty, base.z + w.z);
  if (!fishCam.on) { fishCam.on = true; fishCam.swoop = 1; fishCam.look.copy(_fcLook); }
  fishCam.swoop *= Math.exp(-dt * 3);                // swoop in from further out and higher up
  fishCam.look.lerp(_fcLook, Math.min(1, dt * 3));
  const d = dist * fishView.zoom * (1 + fishCam.swoop * 0.6), p = fishCam.pitch + fishCam.swoop * 0.25;
  camera.position.set(fishCam.look.x + sx * d * Math.cos(p), ty + d * Math.sin(p), fishCam.look.z + sz * d * Math.cos(p));
  camera.lookAt(fishCam.look);
  sun.position.copy(fishCam.look).add(SUN_OFF);
  sun.target.position.copy(fishCam.look);
  setShadowSpan(FISH_SHADOW);   // close up, shadows only need to cover the pond side: far finer detail on the hoppers
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  camera.updateMatrixWorld();
  return true;
};
// Did a tap on the pond land on the dock?
function onDock(pt) {
  if (farm.level < POND_LOOKS.dock) return false;
  const [rx, rz] = farm.pondR, [lx, lz] = farmToPond(pt.x - farm.group.position.x, pt.z - farm.group.position.z);
  return Math.abs(lx - rx * 0.55) < 0.4 && Math.abs(lz - rz * 0.75) < 0.65;
}

// ---------- Fish Book ----------
// Every kind of fish: the ones you've caught with your biggest and how many, the
// rest a grey shape and "???" (with the pond level they need, if it's not there yet).
const bookOpen = () => $('book').classList.contains('show');
const bookGrid = $('bookGrid');
const SONG_BADGES = {   // each its own colour and its own shape
  classic: ['#ffd23f', 'M9.5 17.5V6.2L17 4.5v11M9.5 17.5a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM17 15.5a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z'],
  dnb: ['#3fe0b0', 'M13.5 2.5 6 13h5l-1.5 8.5L18 10h-5.2z'],
  house: ['#ff7fb8', 'M12 3.5 3 11h2.6v9h12.8v-9H21zM10 14h4v6h-4z'],
  psy: ['#a86bff', 'M12 12.5c1-1.6-1.8-2.6-2.8-.8-1.3 2.3 2 5.2 5 3.4 3.6-2.2 2.6-8-1.6-9.1-5.2-1.4-9.6 4-7.6 9 1.7 4.4 7.4 6 11 3.3'],
};
const badgeHtml = id => `<i class="songBadge" data-song="${id}" style="--c:${SONG_BADGES[id][0]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SONG_BADGES[id][1]}"/></svg></i>`;
const catchSong = () => { if (music?.haunted) return null; const s = music ? music.style : songStyle(); return SONGS.includes(s) ? s : SEASONAL.includes(s) ? 'classic' : null; };   // (a seasonal song counts as Classic, so nobody's Mastery waits for it; the spooky organ doesn't count)
const caughtOn = song => FISH.filter(sp => fishBook[sp.id]?.songs?.includes(song)).length;
const mastered = song => caughtOn(song) === FISH.length;
FISH.forEach((sp, i) => {
  const card = document.createElement('div');
  card.className = 'heroCard';
  card.innerHTML = `<img class="cutout" alt="" src="${shots.fish[i]}"><span class="heroName"></span><span class="lvl"></span><div class="songBadges">${SONGS.map(badgeHtml).join('')}</div><i class="tag"></i>`;
  bookGrid.append(card);
});
function refreshBook() {
  [...bookGrid.children].forEach((c, i) => {
    const sp = FISH[i], rec = fishBook[sp.id];
    c.classList.toggle('unbuilt', !rec);
    c.querySelector('.heroName').textContent = rec ? fishName(sp.id) : t('notBuilt');
    c.querySelector('.lvl').textContent = rec ? t('fish.bestCm', { n: rec.best }) : sp.lvl > farm.level ? t(sp.night ? 'fish.lockedNight' : 'fish.locked', { n: sp.lvl }) : sp.night ? t('fish.night') : '';
    c.querySelector('.tag').textContent = rec ? t('fish.count', { n: rec.n }) : '';
    c.querySelectorAll('.songBadge').forEach(b => {
      const on = !!rec?.songs?.includes(b.dataset.song);
      b.classList.toggle('on', on);
      b.title = t('sup.songs')[SONGS.indexOf(b.dataset.song)];
    });
    c.querySelector('.songBadges').setAttribute('aria-label', t('mastery.badges', { n: (rec?.songs || []).length, all: SONGS.length }));
  });
  $('bookCount').textContent = t('fish.caught', { n: FISH.filter(sp => fishBook[sp.id]).length, all: FISH.length });
}
function openBook() {
  if (game.state !== 'farm') return;
  closePond();
  refreshBook();
  $('book').classList.add('show');
  game.picking = true;
}
function closeBook() {
  $('book').classList.remove('show');
  game.picking = anyPanel();
}
// ---------- Fishing Mastery ----------
// Catch every kind of fish on a farm song and you've mastered it. Each song earns a piece of
// the Dance Square: the catches are the player's own, so they count on friends' farms too, but
// what's built here (bl-decor, bl-dance) belongs to the farm.
const MASTERY = { classic: 'square', dnb: 'booth', house: 'led', psy: 'roof' };
const masteryOpen = () => $('mastery').classList.contains('show');
function masteryToast(song) {
  const el = document.createElement('div');
  el.className = 'questToast pill';
  el.innerHTML = badgeHtml(song).replace('songBadge"', 'songBadge on"') + '<span></span>';
  el.querySelector('span').textContent = t('mastery.done', { song: t('sup.songs')[SONGS.indexOf(song)], name: t('mastery.reward.' + MASTERY[song]) });
  document.body.append(el);
  setTimeout(() => el.remove(), 4500);
  sfx.upgrade();
}
function setDance(id, on) {
  store.set('bl-dance', { ...store.get('bl-dance', {}), [id]: on });
  const p = farm.pieces.dancesquare;
  if (p) { clearPiece(p.group); p.update = PIECES.dancesquare.build(p.group); }
  sfx.place();
  refreshMastery();
}
function placeSquare() {
  if (GUEST || ownedDecor.has('dancesquare') || !mastered('classic')) return;
  const near = [snap(farmCam.x), snap(farmCam.z - 1.4), 0];
  if (!placeOk('dancesquare', ...near) && !findSpot('dancesquare', near[0], near[1], 0)) { sfx.bump(); $('masteryNote').textContent = t('mastery.noRoom'); return; }   // it never sits on top of anything
  ownedDecor.add('dancesquare');
  store.set('bl-decor', [...ownedDecor]);
  const p = addPiece('dancesquare', near);
  saveLayout();
  settleWalkers();
  sfx.upgrade();
  cheer(p.x, p.z);
  $('mastery').classList.remove('show');
  game.picking = anyPanel();
  enterDecor();
  selectPiece('dancesquare');
  focusPiece(p);
}
function refreshMastery() {
  const square = ownedDecor.has('dancesquare');
  $('masteryList').replaceChildren(...SONGS.map((song, i) => {
    const n = caughtOn(song), all = FISH.length, done = n === all, id = MASTERY[song], li = document.createElement('li');
    li.className = 'masteryRow' + (done ? ' done' : '');
    li.innerHTML = `<div class="masteryHead">${badgeHtml(song).replace('songBadge"', `songBadge${done || n ? ' on' : ''}"`)}<b></b><span class="masteryN"></span></div><i class="questBar"><b></b></i><div class="masteryReward"><div><b class="rewardName"></b><p></p></div></div>`;
    li.querySelector('.masteryHead b').textContent = t('sup.songs')[i];
    li.querySelector('.masteryN').textContent = n + '/' + all;
    li.querySelector('.questBar b').style.width = n / all * 100 + '%';
    li.querySelector('.rewardName').textContent = t('mastery.reward.' + id);
    const say = li.querySelector('p'), row = li.querySelector('.masteryReward');
    const button = (label, on, click) => {
      const b = document.createElement('button');
      b.className = 'chipBtn' + (on ? ' go' : '');
      b.textContent = label;
      b.addEventListener('click', () => { sfx.ensure(); click(); });
      row.append(b);
    };
    say.textContent = t('mastery.about.' + id);
    if (!done) {
      if (song !== 'classic' && !supporter && !GUEST) say.textContent = t('mastery.supSong');
    } else if (GUEST) say.textContent = t('mastery.atHome');
    else if (id === 'square') {
      if (square) button(t('mastery.move'), false, () => { closeMastery(); enterDecor(); selectPiece('dancesquare'); focusPiece(farm.pieces.dancesquare); });
      else button(t('mastery.place'), true, placeSquare);
    } else if (!square) say.textContent = t('mastery.needSquare');
    else button(t(danceHas(id) ? 'mastery.on' : 'mastery.off'), danceHas(id), () => setDance(id, !danceHas(id)));
    return li;
  }));
}
function openMastery() {
  if (game.state !== 'farm') return;
  closeBook();
  refreshMastery();
  $('mastery').classList.add('show');
  game.picking = true;
}
function closeMastery() {
  $('mastery').classList.remove('show');
  game.picking = anyPanel();
}
$('masteryBtn').addEventListener('click', () => { sfx.ensure(); openMastery(); });
$('masteryClose').addEventListener('click', () => { closeMastery(); openBook(); });
$('mastery').addEventListener('click', e => { if (e.target.id === 'mastery') closeMastery(); });
$('fishGo').addEventListener('click', () => { sfx.ensure(); goFish(myKey(), 'tap'); });
$('fishBookBtn').addEventListener('click', () => { sfx.ensure(); openBook(); });
$('bookBtn').addEventListener('click', () => { sfx.ensure(); openBook(); });
$('fishStop').addEventListener('click', () => stopFish(myKey()));
// Cast (and hook a bite) the moment it's pressed, like a tap on the water.
$('fishCast').addEventListener('pointerdown', e => {
  const f = fishers.get(myKey());
  if (!f) return;
  sfx.ensure();
  fishPress(f, false);
  fishPress(f, true, 'tap', e.timeStamp / 1000);
  fishPress(f, false);
});
$('bookClose').addEventListener('click', closeBook);
$('book').addEventListener('click', e => { if (e.target.id === 'book') closeBook(); });

// ---------- Fish Backpack ----------
// Every fish you catch (not the boots) waits in here, to sell for sunflowers or,
// later on, to craft with. It's yours rather than the farm's, so a guest's catch
// goes home with them. Tap fish (or + and −) to choose how many to sell, then
// Sell asks once more before they go.
const BAG_KEY = 'bl-bag';
let fishBag = newFishIds(store.get(BAG_KEY, {}));              // id -> how many
const bagPick = {};                                // id -> how many chosen to sell
const bagOpen = () => $('bag').classList.contains('show');
const bagGrid = $('bagGrid');
const BAG_SVG = $('bagBtn').querySelector('svg').outerHTML;
const bagKinds = () => FISH.filter(sp => fishBag[sp.id] > 0);
const bagCount = () => FISH.reduce((n, sp) => n + (fishBag[sp.id] || 0), 0);
const pickCount = () => FISH.reduce((n, sp) => n + (bagPick[sp.id] || 0), 0);
const pickTotal = () => FISH.reduce((n, sp) => n + (bagPick[sp.id] || 0) * sp.price, 0);
const bagCards = () => [...bagGrid.children];
const asking = () => !$('bagSure').hidden;
let bagFocus = 0;
function addToBag(id) {
  fishBag[id] = (fishBag[id] || 0) + 1;
  store.set(BAG_KEY, fishBag);
}
function refreshBag() {
  const kinds = bagKinds();
  for (const id in bagPick) bagPick[id] = clamp(bagPick[id], 0, fishBag[id] || 0);
  bagGrid.replaceChildren(...kinds.map(sp => {
    const k = bagPick[sp.id] || 0, card = document.createElement('div');
    card.className = 'heroCard' + (k ? ' on' : '');
    card.dataset.id = sp.id;
    card.innerHTML = `<img class="cutout" alt="" src="${shots.fish[FISH.indexOf(sp)]}"><span class="heroName"></span><span class="lvl">${FLOWER_SVG}${sp.price}</span><i class="tag"></i>`
      + '<div class="pick"><button class="less bubble">−</button><b></b><button class="more bubble">+</button></div>';
    card.querySelector('.heroName').textContent = fishName(sp.id);
    card.querySelector('.tag').textContent = t('fish.count', { n: fishBag[sp.id] });
    card.querySelector('.pick b').textContent = k;
    card.querySelector('.less').setAttribute('aria-label', t('bag.less'));
    card.querySelector('.more').setAttribute('aria-label', t('bag.more'));
    card.querySelector('.less').disabled = !k;
    card.querySelector('.more').disabled = k >= fishBag[sp.id];
    return card;
  }));
  bagFocus = clamp(bagFocus, 0, Math.max(0, kinds.length - 1));
  bagCards().forEach((c, i) => c.classList.toggle('focus', i === bagFocus));
  $('bagWho').textContent = kinds.length ? t('bag.who') : t('bag.empty');
  $('bagBar').hidden = !kinds.length;
  $('bagAll').querySelector('span').textContent = kinds.length && kinds.every(sp => bagPick[sp.id] === fishBag[sp.id]) ? t('bag.none') : t('bag.all');
  $('bagTotal').textContent = pickTotal();
  $('bagSell').disabled = !pickCount();
}
function pickFish(id, d) {
  const was = bagPick[id] || 0, k = clamp(was + d, 0, fishBag[id] || 0);
  if (k === was) { sfx.bump(); return; }
  bagPick[id] = k;
  sfx.pick();
  refreshBag();
}
function pickAll() {   // everything, or (with everything chosen already) nothing
  const kinds = bagKinds();
  if (!kinds.length) return;
  const all = kinds.every(sp => bagPick[sp.id] === fishBag[sp.id]);
  for (const sp of kinds) bagPick[sp.id] = all ? 0 : fishBag[sp.id];
  sfx.pick();
  refreshBag();
}
function bagNav(dir) {
  bagFocus = gridStep(bagCards(), bagFocus, dir);
  bagCards().forEach((c, i) => c.classList.toggle('focus', i === bagFocus));
  bagCards()[bagFocus]?.scrollIntoView({ block: 'nearest' });
}
function showSure(on) {
  $('bagSure').hidden = !on;
  $('bagSureActs').hidden = !on;
  $('bagGrid').hidden = $('bagWho').hidden = on;
  if (on) $('bagBar').hidden = true;
  else refreshBag();
}
function askSell() {   // what's going, and for how much, before anything is sold
  const n = pickCount();
  if (!n) { sfx.bump(); return; }
  $('bagSureText').textContent = n === 1 ? t('bag.sure1') : t('bag.sureN', { n });
  $('bagSureList').replaceChildren(...bagKinds().filter(sp => bagPick[sp.id]).map(sp => {
    const li = document.createElement('li');
    li.innerHTML = `<img alt="" src="${shots.fish[FISH.indexOf(sp)]}"><span></span><b>${FLOWER_SVG}${sp.price * bagPick[sp.id]}</b>`;
    li.querySelector('span').textContent = fishName(sp.id) + ' ' + t('fish.count', { n: bagPick[sp.id] });
    return li;
  }));
  $('bagSureTotal').textContent = pickTotal();
  showSure(true);
}
function sellFish() {
  const total = pickTotal();
  if (GUEST || !total) { showSure(false); return; }
  for (const sp of FISH) {
    const k = bagPick[sp.id] || 0;
    if (!k) continue;
    fishBag[sp.id] -= k;
    if (fishBag[sp.id] <= 0) delete fishBag[sp.id];
    delete bagPick[sp.id];
  }
  store.set(BAG_KEY, fishBag);
  game.coins += total;
  store.set('bl-coins', game.coins);
  hud();
  sfx.coin();
  showSure(false);
}
function openBag() {
  if (GUEST || game.state !== 'farm') return;
  closePond();
  for (const id in bagPick) delete bagPick[id];
  bagFocus = 0;
  showSure(false);
  $('bag').classList.add('show');
  game.picking = true;
}
function closeBag() {
  $('bag').classList.remove('show');
  game.picking = anyPanel();
}
// Keys: arrows choose a fish, Enter or + one more, Backspace or − one fewer, A all,
// S sells. Asked to be sure: Enter sells, Escape keeps them.
function bagKey(code) {
  if (asking()) {
    if (code === 'Enter' || code === 'Space') sellFish();
    else if (code === 'Escape' || code === 'Backspace') showSure(false);
    return;
  }
  const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[code];
  const id = bagCards()[bagFocus]?.dataset.id;
  if (dir) bagNav(dir);
  else if (/^(Enter|Space|Equal|NumpadAdd)$/.test(code)) { if (id) pickFish(id, 1); }
  else if (/^(Backspace|Minus|NumpadSubtract)$/.test(code)) { if (id) pickFish(id, -1); }
  else if (code === 'KeyA') pickAll();
  else if (code === 'KeyS') askSell();
  else if (code === 'Escape') closeBag();
}
bagGrid.addEventListener('click', e => {
  const card = e.target.closest('.heroCard');
  if (!card) return;
  bagFocus = bagCards().indexOf(card);
  pickFish(card.dataset.id, e.target.closest('.less') ? -1 : 1);
});
$('bagBtn').addEventListener('click', () => { sfx.ensure(); openBag(); });
$('bagAll').addEventListener('click', pickAll);
$('bagSell').addEventListener('click', askSell);
$('bagYes').addEventListener('click', sellFish);
$('bagNo').addEventListener('click', () => showSure(false));
$('bagClose').addEventListener('click', closeBag);
$('bag').addEventListener('click', e => { if (e.target.id === 'bag') closeBag(); });


// ---------- Bunkhouse panel ----------
// Before it's built: what it costs. After: every hopper, a green check on the ones
// living on the farm and a price on the ones still to invite.
const bunkOpen = () => $('bunk').classList.contains('show');
const bunkGrid = $('bunkGrid');
const FLOWER_SVG = document.querySelector('#coins .flower').outerHTML;
const HEART_SVG = '<svg class="heart" viewBox="0 0 32 32" aria-hidden="true"><g stroke="#3a2442" stroke-width="1.6" stroke-linejoin="round"><ellipse cx="11.2" cy="6.4" rx="2.7" ry="5.2" fill="#ff7fb8" transform="rotate(-14 11.2 6.4)"/><ellipse cx="20.8" cy="6.4" rx="2.7" ry="5.2" fill="#ff7fb8" transform="rotate(14 20.8 6.4)"/><path d="M16 29.2S4 22.2 4 14.1C4 9.9 7 7.2 10.6 7.2c2.3 0 4.3 1.2 5.4 3.1 1.1-1.9 3.1-3.1 5.4-3.1 3.6 0 6.6 2.7 6.6 6.9 0 8.1-12 15.1-12 15.1z" fill="#ff5f9e"/></g><ellipse cx="11.2" cy="5.9" rx="1.1" ry="3.2" fill="#ffd1e6" transform="rotate(-14 11.2 5.9)"/><ellipse cx="20.8" cy="5.9" rx="1.1" ry="3.2" fill="#ffd1e6" transform="rotate(14 20.8 5.9)"/><ellipse cx="9.6" cy="12.6" rx="2.1" ry="1.3" fill="#fff" opacity=".75" transform="rotate(-35 9.6 12.6)"/><circle cx="12.7" cy="16.6" r="1.25" fill="#3a2442"/><circle cx="19.3" cy="16.6" r="1.25" fill="#3a2442"/><circle cx="13.1" cy="16.2" r=".4" fill="#fff"/><circle cx="19.7" cy="16.2" r=".4" fill="#fff"/><ellipse cx="10.4" cy="19.3" rx="1.5" ry=".9" fill="#ffc2dc"/><ellipse cx="21.6" cy="19.3" rx="1.5" ry=".9" fill="#ffc2dc"/><path d="M14.4 19.2q1.6 1.7 3.2 0" fill="none" stroke="#3a2442" stroke-width="1.1" stroke-linecap="round"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#3a2442" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let bunkFocus = 0;
HEROES.forEach((h, i) => {
  const card = document.createElement('button');
  card.className = 'heroCard';
  card.dataset.id = h.id;
  card.style.background = h.bg;
  card.innerHTML = `<img class="cutout" alt="" src="${shots.cards[i]}"><span class="heroName">${heroName(h.id)}</span><i class="tag"></i>`;
  card.addEventListener('click', () => { bunkFocus = i; unlockHero(h.id); });
  bunkGrid.append(card);
});
function refreshBunk(msg) {
  $('bunkPlan').hidden = farm.bunkBuilt;
  $('bunkHome').hidden = !farm.bunkBuilt;
  $('bunkCost').textContent = BUNK_COST;
  $('bunkBuy').disabled = game.coins < BUNK_COST;
  const nav = document.body.classList.contains('pad') || document.body.classList.contains('keys');
  [...bunkGrid.children].forEach((c, i) => {
    const h = HEROES[i], have = owned.has(h.id);
    c.classList.toggle('locked', !have);
    c.classList.toggle('short', !have && !h.supporter && game.coins < h.price);
    c.classList.toggle('focus', nav && i === bunkFocus);
    c.hidden = (h.supporter && !SUPPORT_URL && !have) || (h.event && !have);
    const tag = c.querySelector('.tag');
    tag.className = 'tag ' + (have ? 'check' : h.supporter ? 'cost sup' : 'cost');
    tag.innerHTML = have ? CHECK_SVG : h.supporter ? HEART_SVG + `<span>${t('sup.tag')}</span>` : FLOWER_SVG + `<span>${h.price}</span>`;
    c.setAttribute('aria-label', have ? t('aria.lives', { name: heroName(h.id) }) : h.supporter ? t('aria.supHero', { name: heroName(h.id) }) : t('aria.unlock', { name: heroName(h.id), n: h.price }));
  });
  $('bunkNeed').textContent = msg ?? (farm.bunkBuilt ? '' : needText(BUNK_COST - game.coins));
}
function openBunk() {
  if (GUEST) return;
  if (game.state !== 'farm') return;
  closeHeroes();
  closePond();
  bunkFocus = Math.max(0, HEROES.findIndex(h => !owned.has(h.id) && !h.event));
  refreshBunk();
  $('bunk').classList.add('show');
  game.picking = true;
}
function closeBunk() {
  $('bunk').classList.remove('show');
  game.picking = anyPanel();
}
const cheer = (x, z) => {
  burst(x, 0.4, FARM_Z + z, [0xffd23f, 0xffffff, 0xff8fc8, 0x6bd864, 0xff8a2a], 26, 2.2, 5, 0.09, 0.9);
  burst(x, 0.1, FARM_Z + z, [0xe8d2a8, 0xffffff], 14, 1.4, 3, 0.14, 0.7, true);
};
function buildBunkhouse() {
  if (farm.bunkBuilt) return;
  if (game.coins < BUNK_COST) { sfx.bump(); return; }
  game.coins -= BUNK_COST;
  store.set('bl-coins', game.coins);
  farm.bunkBuilt = true;
  store.set('bl-bunk', true);
  buildBunk();
  settleWalkers();   // anyone standing on the plot steps aside
  sfx.upgrade();
  cheer(farm.pieces.bunk.x, farm.pieces.bunk.z);
  hud();
  bunkFocus = Math.max(0, HEROES.findIndex(h => !owned.has(h.id) && !h.event));
  refreshBunk();
}
function unlockHero(id) {
  const h = HEROES.find(x => x.id === id);
  if (h.supporter) { if (!owned.has(id)) { closeBunk(); openSupport(); } return; }
  if (h.event) { if (!owned.has(id)) { closeBunk(); openEvent(); } return; }
  if (!farm.bunkBuilt || owned.has(id)) return;
  if (game.coins < h.price) { sfx.bump(); refreshBunk(needText(h.price - game.coins)); return; }
  game.coins -= h.price;
  store.set('bl-coins', game.coins);
  owned.add(id);
  store.set('bl-owned', [...owned].filter(x => !STARTERS.includes(x) && !SUP_HEROES.includes(x)));
  heroGrid.querySelector(`[data-id="${id}"]`).hidden = false;
  const bp = farm.pieces.bunk;
  const w = addWalker(h, pieceToFarm(bp, -0.3, 1.55));   // out the Bunkhouse door, with a happy hop
  w.hop = 0.5;
  w.face = bp.r * Math.PI / 2;
  w.wait = 1.2;
  sfx.upgrade();
  sfx.hop(id);
  cheer(w.x, w.z);
  hud();
  refreshBunk(t('movedIn', { name: heroName(id) }));
  const c = bunkGrid.children[HEROES.indexOf(h)];
  c.classList.remove('yay'); void c.offsetWidth; c.classList.add('yay');
}
function bunkNav(dir) {
  bunkFocus = gridStep([...bunkGrid.children], bunkFocus, dir);
  refreshBunk();
}
const bunkAct = () => farm.bunkBuilt ? unlockHero(HEROES[bunkFocus].id) : buildBunkhouse();
$('bunkBuy').addEventListener('click', buildBunkhouse);
$('bunkClose').addEventListener('click', closeBunk);
$('bunk').addEventListener('click', e => { if (e.target.id === 'bunk') closeBunk(); });

// ---------- Farm Buildings menu ----------
// A card for each building: its picture and level once it's built, a grey shape,
// "???" and the price until then. A tap opens the building (or its plans). Under
// them: arranging the farm. (The Market has its own button.)
const buildsOpen = () => $('builds').classList.contains('show');
const buildGrid = $('buildGrid');
const BUILD_ACTS = [$('arrangeBtn')];
let buildFocus = 0;
BUILDINGS.forEach((b, i) => {
  const card = document.createElement('button');
  card.className = 'heroCard';
  card.innerHTML = `<img class="cutout" alt="" src="${shots.builds[i]}"><span class="heroName"></span><span class="lvl"></span><i class="tag"></i>`;
  card.addEventListener('click', () => { buildFocus = i; buildAct(); });
  buildGrid.append(card);
});
const buildItems = () => [...buildGrid.children, ...BUILD_ACTS];
function refreshBuilds() {
  const nav = document.body.classList.contains('pad') || document.body.classList.contains('keys');
  [...buildGrid.children].forEach((c, i) => {
    const b = BUILDINGS[i], lvl = buildLevel(b), name = t(b.name);
    c.classList.toggle('unbuilt', !lvl);
    c.querySelector('.heroName').textContent = lvl ? name : t('notBuilt');
    c.querySelector('.lvl').textContent = lvl ? t('buildLevel', { n: lvl }) : '';
    c.querySelector('.tag').innerHTML = lvl ? '' : FLOWER_SVG + `<span>${b.cost}</span>`;
    c.setAttribute('aria-label', lvl ? t('aria.building', { name, n: lvl }) : t('aria.unbuilt', { n: b.cost }));
  });
  buildItems().forEach((c, i) => c.classList.toggle('focus', nav && i === buildFocus));
}
function openBuilds() {
  if (GUEST || game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeStage();
  buildFocus = 0;
  refreshBuilds();
  $('builds').classList.add('show');
  game.picking = true;
}
function closeBuilds() {
  $('builds').classList.remove('show');
  game.picking = anyPanel();
}
function buildAct() {
  const n = BUILDINGS.length;
  closeBuilds();
  if (buildFocus < n) BUILDINGS[buildFocus].open();
  else enterDecor();
}
function buildsNav(dir) {
  const n = BUILDINGS.length, cards = [...buildGrid.children];
  if (buildFocus < n) {
    const next = gridStep(cards, buildFocus, dir);
    buildFocus = next === buildFocus && dir === 'down' ? n : next;   // off the bottom: onto the buttons
  } else if (dir === 'up') buildFocus = 0;
  else if (dir === 'left' || dir === 'right') buildFocus = n;
  refreshBuilds();
}
$('buildBtn').addEventListener('click', () => { sfx.ensure(); openBuilds(); });
BUILD_ACTS.forEach((btn, i) => btn.addEventListener('click', () => { sfx.ensure(); buildFocus = BUILDINGS.length + i; buildAct(); }));
$('buildsClose').addEventListener('click', closeBuilds);
$('builds').addEventListener('click', e => { if (e.target.id === 'builds') closeBuilds(); });

// ---------- Decorate mode ----------
// Drag things around the farm and turn them; buy decorations in the shop. Everything
// snaps to a half-tile grid. A green footprint means it fits; red means it won't, and
// letting go sends it back to its last good spot. Controller: d-pad moves, X picks the
// next thing, Y turns it, Select opens the shop, A or B is done.
const decor = { on: false, sel: null, drag: null };
const footMat = new THREE.MeshBasicMaterial({ color: 0x6bd864, transparent: true, opacity: 0.45, depthWrite: false });
const footMark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), footMat);
footMark.layers.set(GLOW_LAYER);   // no ink outline
footMark.visible = false;
farm.group.add(footMark);
function showFoot() {
  const p = farm.pieces[decor.sel];
  footMark.visible = decor.on && !!p;
  if (!footMark.visible) return;
  const [a, b, c, d] = worldRect(PIECES[p.id].foot, p.x, p.z, p.r);
  footMark.position.set((a + b) / 2, 0.05, (c + d) / 2);
  footMark.scale.set(b - a, 1, d - c);
  footMat.color.setHex(placeOk(p.id, p.x, p.z, p.r) ? 0x6bd864 : 0xff5a6a);
}
function selectPiece(id) {
  const old = farm.pieces[decor.sel];
  if (old) old.group.position.y = 0;
  decor.sel = id;
  const p = farm.pieces[id];
  if (p) { p.group.position.y = 0.12; p.good = [p.x, p.z, p.r]; }   // lifted a little while it's picked up
  showFoot();
}
function focusPiece(p) {   // bring it into view (controller users can't drag the camera)
  farmCam.x = clamp(p.x, FARM_PAN.x0, FARM_PAN.x1);
  farmCam.z = clamp(p.z + 1.4, FARM_PAN.z0, FARM_PAN.z1);
}
function enterDecor() {
  if (GUEST) return;
  if (game.state !== 'farm' || decor.on) return;
  if (farm.swingSitter?.sit) standUp(farm.swingSitter);   // everyone off the swing while things move
  for (const w of farm.walkers) if (w.skate) endSkate(w);   // ...and off the ice
  endGroove(walkerOf(myKey()));
  closeHeroes(); closePond(); closeBunk(); closeBuilds(); closeSettings();
  stopAllFishing();
  decor.on = true;
  document.body.classList.add('decor');
  selectPiece(null);
  setHint();
}
function exitDecor() {
  if (!decor.on) return;
  const p = farm.pieces[decor.sel];
  if (p && !placeOk(p.id, p.x, p.z, p.r)) setPiece(p, ...p.good);
  selectPiece(null);
  decor.on = false;
  decor.drag = null;
  closeShop();
  document.body.classList.remove('decor');
  saveLayout();
  settleWalkers();
  setHint();
}
function pieceAt(x, y) {   // the nearest piece under the finger
  _ndc.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  let best = null, dist = Infinity;
  for (const p of Object.values(farm.pieces)) {
    const h = _ray.intersectObject(p.group, true)[0];
    if (h && h.distance < dist) { dist = h.distance; best = p; }
  }
  return best;
}
function decorGrab(e) {
  const p = pieceAt(e.clientX, e.clientY);
  if (!p || !groundAt(e.clientX, e.clientY, _a)) return false;
  if (decor.sel !== p.id) { selectPiece(p.id); sfx.pick(); }
  decor.drag = { id: e.pointerId, ox: p.x - _a.x, oz: p.z - (_a.z - FARM_Z) };   // keep the grab point under the finger
  return true;
}
function decorDrag(e) {
  const p = farm.pieces[decor.sel];
  if (!p || !groundAt(e.clientX, e.clientY, _a)) return;
  const B = FARM_BOUNDS;
  const x = snap(clamp(_a.x + decor.drag.ox, B.x0, B.x1)), z = snap(clamp(_a.z - FARM_Z + decor.drag.oz, B.z0, B.z1));
  if (x !== p.x || z !== p.z) { setPiece(p, x, z, p.r); showFoot(); }
}
function decorDrop() {
  decor.drag = null;
  const p = farm.pieces[decor.sel];
  if (!p) return;
  if (placeOk(p.id, p.x, p.z, p.r)) { p.good = [p.x, p.z, p.r]; sfx.place(); }
  else { setPiece(p, ...p.good); sfx.bump(); }
  showFoot();
  settleWalkers();
}
function placed(p) {
  p.good = [p.x, p.z, p.r];
  sfx.place();
  showFoot();
  settleWalkers();
}
function rotatePiece() {   // a quarter turn; if it no longer fits there, the nearest spot where it does
  const p = farm.pieces[decor.sel];
  if (!p) { sfx.bump(); return; }
  const r = (p.r + 1) & 3, spot = placeOk(p.id, p.x, p.z, r) ? [p.x, p.z] : findSpot(p.id, p.x, p.z, r);
  if (!spot) { sfx.bump(); return; }
  setPiece(p, spot[0], spot[1], r);
  placed(p);
}
function nudgePiece(dir) {   // controller / arrow keys: one grid step, hopping over anything in the way
  const p = farm.pieces[decor.sel];
  if (!p) { nextPiece(); return; }
  const [dx, dz] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  for (let k = 1; k <= 16; k++) {
    const x = p.x + dx * GRID * k, z = p.z + dz * GRID * k;
    if (placeOk(p.id, x, z, p.r)) { setPiece(p, x, z, p.r); placed(p); focusPiece(p); return; }
  }
  sfx.bump();
}
function nextPiece() {
  const ids = Object.keys(farm.pieces), id = ids[(ids.indexOf(decor.sel) + 1) % ids.length];
  selectPiece(id);
  focusPiece(farm.pieces[id]);
  sfx.pick();
}
$('doneBtn').addEventListener('click', exitDecor);
$('rotateBtn').addEventListener('click', rotatePiece);
$('shopBtn').addEventListener('click', () => { sfx.ensure(); openShop(); });
$('marketBtn').addEventListener('click', () => { sfx.ensure(); openShop(); });

// ---------- Decorations shop ----------
const shopOpen = () => $('shop').classList.contains('show');
const shopGrid = $('shopGrid');
let shopFocus = 0;
DECOR.forEach((id, i) => {
  const card = document.createElement('button');
  card.className = 'heroCard';
  card.dataset.id = id;
  card.style.background = PIECES[id].bg;
  card.innerHTML = `<img class="cutout" alt="" src="${shots.decor[i]}"><span class="heroName"></span><i class="tag"></i>`;
  card.addEventListener('click', () => { shopFocus = i; buyDecor(id); });
  shopGrid.append(card);
});
const porchCard = rewardCard(() => { shopFocus = DECOR.length; shopPorch(); });   // a Buddy Reward, here too so it's found
shopGrid.append(porchCard);
// The Music tab: the song's key. Pick a scale (Major, Minor, ...) at the top, then a
// key: D major is the tune's own; every other key is KEY_PRICE. Tap one you have to
// switch to it: the soundtrack and every hopper sound change key together on the next
// bar line. Tab, Q / E or LB / RB switch tabs; [ / ] or LT / RT switch scales.
const keyGrid = $('keyGrid'), scaleChips = $('scaleChips');
let shopTab = 'decor', keyScale = songScale();
const SHOP_SCALES = Object.keys(SCALES).filter(sc => !SCALES[sc].hidden);   // (the spooky farm's scale isn't for sale)
for (const sc of SHOP_SCALES) {
  const chip = document.createElement('button');
  chip.className = 'setTab';
  chip.dataset.scale = sc;
  chip.setAttribute('role', 'tab');
  chip.addEventListener('click', () => setKeyScale(sc));
  scaleChips.append(chip);
}
SONG_KEYS.forEach((_, i) => {
  const card = document.createElement('button');
  card.className = 'heroCard keyCard';
  card.innerHTML = '<b class="keyGlyph"></b><span class="heroName"></span><i class="tag"></i>';
  card.addEventListener('click', () => { shopFocus = i; buyKey(i); });
  keyGrid.append(card);
});
// Bought keys, by id: 'C' for C major, 'C:minor' for C minor.
const keyId = (i, sc) => SONG_KEYS[i][0] + (sc === 'major' ? '' : ':' + sc);
const ownedKeys = () => new Set(['D', ...store.get('bl-keys', [])]);
const shopCards = () => [...(shopTab === 'music' ? keyGrid : shopGrid).children];
const shopBuy = () => (shopTab === 'music' ? buyKey(shopFocus) : shopFocus === DECOR.length ? shopPorch() : buyDecor(DECOR[shopFocus]));
function setShopTab(tab) {
  shopTab = tab;
  for (const [id, on] of [['tabDecor', tab === 'decor'], ['tabMusic', tab === 'music']]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-selected', String(on));
  }
  shopGrid.hidden = tab === 'music';
  keyGrid.hidden = scaleChips.hidden = tab !== 'music';
  if (tab === 'music') keyScale = songScale();
  shopFocus = tab === 'music' ? keyFocus() : Math.max(0, DECOR.findIndex(nextCopy));
  refreshShop();
  document.querySelector('#shop .panelBody').scrollTop = 0;
}
const keyFocus = () => (keyScale === songScale() ? Math.max(0, SONG_KEYS.findIndex(k => k[1] === songKey())) : 0);
function setKeyScale(sc) {
  keyScale = sc;
  shopFocus = keyFocus();
  refreshShop();
}
const nextScale = d => { const all = SHOP_SCALES; setKeyScale(all[(all.indexOf(keyScale) + d + all.length) % all.length]); };
$('tabDecor').addEventListener('click', () => setShopTab('decor'));
$('tabMusic').addEventListener('click', () => setShopTab('music'));
function buyKey(i) {
  const id = keyId(i, keyScale), n = SONG_KEYS[i][1], sc = keyScale, owned = ownedKeys();
  if (!owned.has(id)) {
    if (game.coins < KEY_PRICE) { sfx.bump(); refreshShop(needText(KEY_PRICE - game.coins)); return; }
    game.coins -= KEY_PRICE;
    store.set('bl-coins', game.coins);
    store.set('bl-keys', [...owned].filter(k => k !== 'D').concat(id));
    hud();
  }
  if (!useKey(n, sc)) { refreshShop(); return; }
  refreshShop(t('keyHere', { k: keyLabel(i, sc) }));
}
// Switch the song to a key (n semitones from D) and scale; false if it's already playing.
function useKey(n, sc) {
  if (n === songKey() && sc === songScale()) return false;
  store.set('bl-key', n);   // farm settings: the guests on this farm hear it too
  store.set('bl-scale', sc);
  sfx.ensure();
  const tuneSc = tuneScale();   // on the spooky farm the new key is spooky too
  const tuneN = n;
  const wait = music?.setKey(tuneN, tuneSc) ?? 0;
  // Right as the tune changes key, your hopper sings up its chord: the root, third, fifth and octave.
  const deg = SCALES[tuneSc].deg;
  [0, 4 + deg[2], 7 + deg[4], 12].forEach((st, j) => sfx.note(heroId, 293.66 * 2 ** ((tuneN + st) / 12), wait + j * BEAT / 2));
  showKeyBtn();
  return true;
}
// Key names: a scale can spell some differently (C# minor, not Db minor).
const keyGlyph = (i, sc) => STRINGS.en.keyNamesBy?.[sc] ? t('keyNamesBy.' + sc + '.' + i) : t('keyNames.' + i);
const keyLabel = (i, sc) => t('scaleKey.' + sc, { k: keyGlyph(i, sc) });
// The key button by the settings: the song's key now; a tap drops down a one-octave piano with
// a Major / Minor switch. The keys you have light up; the rest are greyed out and lead to the
// Market, as does the link under the piano.
const keyMenu = $('keyMenu');
const BLACK_KEYS = [1, 3, 6, 8, 10];   // the black keys (semitones above C): D♭ E♭ F♯ A♭ B♭
let keyMenuScale = 'major';
function showKeyBtn() {
  const sc = tuneScale() === 'major' ? 'major' : songScale(), i = SONG_KEYS.findIndex(k => k[1] === songKey());
  $('keyBtnName').textContent = keyGlyph(i, sc) + (sc === 'minor' ? 'm' : '');   // chord-chart style: D, Am
  $('keyBtn').setAttribute('aria-label', t('aria.keyBtn', { k: keyLabel(i, sc) }));
}
function keyMenuShop() { closeKeyMenu(); openShop(); setShopTab('music'); setKeyScale(keyMenuScale); }
function paintKeyMenu() {
  const owned = ownedKeys(), now = songKey(), nowSc = songScale(), sc = keyMenuScale;
  const tabs = document.createElement('div');
  tabs.className = 'keyScales';
  tabs.setAttribute('role', 'radiogroup');
  for (const name of SHOP_SCALES) {
    const b = document.createElement('button');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(name === sc));
    b.classList.toggle('on', name === sc);
    b.textContent = t('scales.' + name);
    b.addEventListener('click', () => { keyMenuScale = name; paintKeyMenu(); keyMenu.querySelector('.keyScales .on').focus({ preventScroll: true }); });
    tabs.append(b);
  }
  const piano = document.createElement('div');
  piano.className = 'piano';
  let white = 0;
  SONG_KEYS.forEach((k, i) => {
    const b = document.createElement('button'), black = BLACK_KEYS.includes(i), have = owned.has(keyId(i, sc));
    const on = k[1] === now && sc === nowSc;
    b.className = black ? 'pk black' : 'pk white';
    if (black) b.style.left = `calc(${white} * 100% / 7 - var(--bw) / 2)`;   // straddling the line between two white keys
    else white++;
    b.classList.toggle('have', have);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', keyLabel(i, sc) + (have ? '' : ' (' + t('keyMenuMore') + ')'));
    b.innerHTML = '<span></span>';
    b.firstChild.textContent = keyGlyph(i, sc);
    b.addEventListener('click', () => { if (!have) { keyMenuShop(); return; } closeKeyMenu(); useKey(k[1], sc); });
    piano.append(b);
  });
  const more = document.createElement('button');
  more.className = 'more';
  more.textContent = t('keyMenuMore');
  more.addEventListener('click', keyMenuShop);
  keyMenu.replaceChildren(tabs, piano, more);
}
function openKeyMenu() {
  keyMenuScale = SHOP_SCALES.includes(songScale()) ? songScale() : 'major';
  paintKeyMenu();
  keyMenu.hidden = false;
  const r = $('keyBtn').getBoundingClientRect(), w = keyMenu.offsetWidth;
  keyMenu.style.top = r.bottom + 10 + 'px';
  keyMenu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';   // under the button, on screen
  $('keyBtn').setAttribute('aria-expanded', 'true');
  (keyMenu.querySelector('.pk.on') || keyMenu.querySelector('.keyScales .on')).focus({ preventScroll: true });
}
function closeKeyMenu() {
  keyMenu.hidden = true;
  $('keyBtn').setAttribute('aria-expanded', 'false');
}
$('keyBtn').addEventListener('click', () => { sfx.ensure(); if (keyMenu.hidden) openKeyMenu(); else closeKeyMenu(); });
document.addEventListener('pointerdown', e => { if (!keyMenu.hidden && !e.target.closest('#keyMenu, #keyBtn')) closeKeyMenu(); }, true);
keyMenu.addEventListener('keydown', e => {
  const items = [...keyMenu.querySelectorAll('button')], at = items.indexOf(document.activeElement);
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];   // the switch, the keys up the octave, then the link
  if (e.code === 'Escape') { closeKeyMenu(); $('keyBtn').focus(); }
  else if (step) items[(at + step + items.length) % items.length].focus();
  else return;
  e.preventDefault();
  e.stopPropagation();
});
showKeyBtn();
function refreshShop(msg) {
  const nav = document.body.classList.contains('pad') || document.body.classList.contains('keys');
  $('shopWho').textContent = t(shopTab === 'music' ? 'shopKeyWho' : 'shopWho');
  for (const chip of scaleChips.children) {
    const on = chip.dataset.scale === keyScale;
    chip.textContent = t('scales.' + chip.dataset.scale);
    chip.classList.toggle('on', on);
    chip.setAttribute('aria-selected', String(on));
  }
  const owned = ownedKeys(), now = songKey(), nowScale = songScale(), minor = SCALES[keyScale].deg[2] < 0;
  [...keyGrid.children].forEach((c, i) => {
    const n = SONG_KEYS[i][1], have = owned.has(keyId(i, keyScale)), on = n === now && keyScale === nowScale, name = keyLabel(i, keyScale);
    c.style.background = minor ? `hsl(${i * 30} 45% 80%)` : `hsl(${i * 30} 85% 88%)`;   // minor keys a little dusky
    c.classList.toggle('short', !have && game.coins < KEY_PRICE);
    c.classList.toggle('on', on);
    c.classList.toggle('focus', nav && shopTab === 'music' && i === shopFocus);
    c.querySelector('.keyGlyph').textContent = keyGlyph(i, keyScale);
    c.querySelector('.heroName').textContent = t('scaleShort.' + keyScale);
    const tag = c.querySelector('.tag');
    tag.style.display = on ? 'none' : '';   // the chosen key wears the spinning sunflower instead
    tag.className = 'tag ' + (have ? 'check' : 'cost');
    tag.innerHTML = have ? CHECK_SVG : FLOWER_SVG + `<span>${KEY_PRICE}</span>`;
    c.setAttribute('aria-label', t(on ? 'aria.keyOn' : have ? 'aria.keyHave' : 'aria.keyBuy', { name, n: KEY_PRICE }));
  });
  [...shopGrid.children].forEach((c, i) => {
    if (c === porchCard) { paintPorch(c); c.classList.toggle('focus', nav && shopTab === 'decor' && i === shopFocus); return; }
    const id = DECOR[i], have = !nextCopy(id), price = PIECES[id].price, name = t('decor.' + id), max = PIECES[id].max, got = decorCopies(id).filter(c => ownedDecor.has(c)).length;
    c.classList.toggle('short', !have && (game.coins < price || (PIECES[id].needsStage && !farm.stageBuilt)));
    c.classList.toggle('focus', nav && shopTab === 'decor' && i === shopFocus);
    c.querySelector('.heroName').textContent = max && got ? `${name} ${got}/${max}` : name;
    const tag = c.querySelector('.tag');
    tag.className = 'tag ' + (have ? 'check' : 'cost');
    tag.innerHTML = have ? CHECK_SVG : FLOWER_SVG + `<span>${price}</span>`;
    c.setAttribute('aria-label', t(have ? 'aria.ownItem' : 'aria.buyItem', { name, n: price }));
  });
  $('shopNeed').textContent = msg ?? '';
}
function openShop() {   // the Market: from its own button on the farm, or while arranging
  if (GUEST || game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeBuilds(); closeStage();
  setShopTab(shopTab);
  $('shop').classList.add('show');
  game.picking = true;
}
function closeShop() {
  $('shop').classList.remove('show');
  game.picking = anyPanel();
}
function buyDecor(id) {
  const copy = nextCopy(id);
  if (!copy && PIECES[id].onStage) { closeShop(); return; }
  if (!copy) {   // already on the farm: go and pick it up
    closeShop();
    enterDecor();   // (if not arranging already)
    selectPiece(id);
    focusPiece(farm.pieces[id]);
    return;
  }
  const price = PIECES[id].price;
  if (PIECES[id].needsStage && !farm.stageBuilt) { sfx.bump(); refreshShop(t('bigNeedsStage')); return; }
  if (game.coins < price) { sfx.bump(); refreshShop(needText(price - game.coins)); return; }
  game.coins -= price;
  store.set('bl-coins', game.coins);
  ownedDecor.add(copy);
  store.set('bl-decor', [...ownedDecor]);
  if (PIECES[id].onStage) {   // the drum kit goes straight onto the Jam Stage
    if (id === 'bigstage') {   // the stage grows where it stands, or moves to the nearest place with room
      endShow();
      const sp = farm.pieces.stage;
      if (!placeOk('stage', sp.x, sp.z, sp.r)) { const at = findSpot('stage', sp.x, sp.z, sp.r); if (at) setPiece(sp, at[0], at[1], sp.r); }
      saveLayout();
    }
    buildStage();
    settleWalkers();
    hud();
    sfx.upgrade();
    const sp = farm.pieces.stage;
    cheer(sp.x, sp.z);
    refreshShop(t({ disco: 'discoHere', bigstage: 'bigHere' }[id] || 'drumsHere'));
    return;
  }
  const p = addPiece(copy, [snap(farmCam.x), snap(farmCam.z - 1.4), 0]);   // the nearest free spot to the middle of the view
  saveLayout();
  settleWalkers();
  hud();
  sfx.upgrade();
  cheer(p.x, p.z);
  closeShop();
  enterDecor();
  selectPiece(copy);
}
$('shopClose').addEventListener('click', closeShop);
$('shop').addEventListener('click', e => { if (e.target.id === 'shop') closeShop(); });

// ---------- Photos ----------
// In the Close Up views (fishing, the swing) and on the Jam Stage, the camera button takes a photo of just the
// game: no buttons, the logo in the top-right corner and farmhop.fun along the bottom.
// Then it can be saved, or shared through the device's share sheet (where it has one).
const SITE = 'https://farmhop.fun';
const photoOpen = () => $('photo').classList.contains('show');
const closeUp = () => game.state === 'farm' && /\b(fishing|swinging|dancing)\b/.test(document.body.className) && !document.body.classList.contains('reeling');
let photoBlob = null, photoUrl = '';
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const LOGO_FONT = "Fredoka, 'Noto Sans SC', sans-serif";
function photoPill(c, x, y, text, size, rot, align = 'center') {   // a cream pill like the logo's "Betty Lou's" and "Alpha"
  c.save();
  c.font = `700 ${size}px ${LOGO_FONT}`;
  const w = c.measureText(text).width + size * 1.3, h = size * 1.45;
  c.translate(align === 'right' ? x - w / 2 : x, y);
  c.rotate(rot);
  c.fillStyle = cssVar('--ink-soft');
  c.beginPath(); c.roundRect(-w / 2, -h / 2 + size * 0.17, w, h, h / 2); c.fill();
  c.fillStyle = cssVar('--cream');
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
  c.lineWidth = size * 0.13; c.strokeStyle = cssVar('--ink'); c.stroke();
  c.fillStyle = cssVar('--berry-d'); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 0, size * 0.05);
  c.restore();
}
function photoWord(c, x, y, word, size, colors) {   // the logo's puffy letters: an ink rim, an ink "thickness" below, each letter tipped
  c.save();
  c.font = `700 ${size}px ${LOGO_FONT}`;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  const o = size / 21, ws = [...word].map(ch => c.measureText(ch).width - o * 0.7), total = ws.reduce((a, b) => a + b, 0);
  let at = x - total / 2;
  [...word].forEach((ch, i) => {
    c.save();
    c.translate(at + ws[i] / 2, y);
    c.rotate((i % 2 ? 4 : -4) * Math.PI / 180);
    c.fillStyle = 'rgba(58, 36, 66, .3)'; c.fillText(ch, 0, o * 5);
    c.fillStyle = c.strokeStyle = cssVar('--ink'); c.lineWidth = o * 2;
    for (const dy of [o * 2.7, o * 1.4, 0]) { c.strokeText(ch, 0, dy); c.fillText(ch, 0, dy); }
    c.fillStyle = colors[i % colors.length]; c.fillText(ch, 0, 0);
    c.restore();
    at += ws[i];
  });
  c.restore();
}
function drawLogo(c, x, y, s) {   // the title logo, top centre at x, y, s times its 200-wide design size
  c.save();
  c.translate(x, y); c.scale(s, s); c.rotate(-5 * Math.PI / 180);
  photoPill(c, 0, 18, "Betty Lou's", 24, 3 * Math.PI / 180);
  photoWord(c, 0, 96, 'FARM', 64, ['#ff6b6b', '#ffa24a', '#ffd84a', '#6bd864']);
  photoWord(c, 0, 168, 'HOP!', 80, ['#ff7fb8', '#ffd84a', '#5bb4ff', '#6bd864']);
  photoPill(c, 0, 200, 'Alpha', 16, -2 * Math.PI / 180);
  c.restore();
}
function farmShot() {
  renderCel();   // a fresh frame, copied before the browser clears it
  const shot = document.createElement('canvas');
  shot.width = canvas.width; shot.height = canvas.height;
  shot.getContext('2d').drawImage(canvas, 0, 0);
  return shot;
}
function jamShot() {   // just the stage, without the controls
  renderCel();   // a fresh frame, copied before the browser clears it
  const box = $('jam').querySelector('.jamStage'), k = canvas.width / window.innerWidth;
  const shot = document.createElement('canvas');
  shot.width = Math.round(box.offsetWidth * k); shot.height = Math.round(box.offsetHeight * k);
  shot.getContext('2d').drawImage(canvas, box.offsetLeft * k, box.offsetTop * k, shot.width, shot.height, 0, 0, shot.width, shot.height);
  return shot;
}
async function takePhoto() {
  if ((!closeUp() && !jam.open) || photoOpen()) return;
  sfx.ensure();
  await document.fonts.load(`700 64px Fredoka`).catch(() => {});
  const shot = jam.open ? jamShot() : farmShot();
  const c = shot.getContext('2d'), w = shot.width, h = shot.height, short = Math.min(w, h), m = short * 0.035;
  const s = Math.min(short * 0.36, w * 0.42) / 230;
  drawLogo(c, w - m - 118 * s, m + 4 * s, s);
  photoPill(c, w - m, h - m - short * 0.03, 'farmhop.fun', Math.max(14, short * 0.032), 0, 'right');
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  shot.toBlob(b => {
    if (!b) return;
    photoBlob = b;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(b);
    $('photoImg').src = photoUrl;
    $('photoImg').alt = t('photo.alt');
    $('photoShare').hidden = !navigator.canShare?.({ files: [photoFile()] });
    $('photo').classList.add('show');
    game.picking = true;
  }, 'image/png');
}
function photoFile() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return new File([photoBlob], `farm-hop-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`, { type: 'image/png' });
}
// The Pumpkin Harvest panel: how it works, your pumpkins, and the Pumpking to trade them for.
const eventOpen = () => $('event').classList.contains('show');
function markEvent() {
  document.body.classList.toggle('event', eventOn() && !GUEST);
  $('eventCount').textContent = pumpkins || '';
  if (eventOpen()) refreshEvent();
}
// What there is to trade for: tap one (its price is on its tag) and say yes to the question.
// have: it's yours. buy: makes it so, and returns what to say about it. why: a reason you can't yet.
const heroImg = id => shots.cards[HEROES.findIndex(h => h.id === id)];
const pieceOffer = (id, price, bg) => ({
  price: () => price, bg, img: () => shots.season[id], name: () => t('decor.' + id), have: () => ownedDecor.has(id),
  why: () => findSpot(id, snap(farmCam.x), snap(farmCam.z - 1.4), 0) ? null : t(id === 'rink' ? 'winter.noRoomRink' : 'winter.noRoom'),
  buy: () => tradePiece(id),
});
const heroOffer = (id, price, why) => ({ price: () => price, bg: HEROES.find(h => h.id === id).bg, cutout: true, img: () => heroImg(id), name: () => heroName(id), have: () => owned.has(id), why, buy: () => tradeHero(id) });
const SEASON_OFFERS = {
  spooky: {
    king: { ...heroOffer('pumpking', PUMPKING_PRICE), said: 'event.have' },
    organ: { price: () => ORGAN_PRICE, bg: '#e6dcff', img: () => ORGAN_ICON, name: () => t('event.organ'), have: () => organOwned(), said: 'event.organHave', buy: () => buyOrgan() },
    goo: { price: () => GOO_PRICE, bg: '#d9f5d0', img: () => GOO_ICON, name: () => t('pondSkin.goo'), have: () => pondSkins().includes('goo'), said: 'event.gooHave', buy: () => buySkin('goo', 'event.gooDone') },
  },
  winter: {
    bunny: { ...heroOffer('bunnycap', 1, () => owned.has('captain') ? null : t('winter.needCaptain')), said: 'winter.bunnyHave' },
    guitar: { price: () => 20, bg: '#ffe3e6', img: () => CANE_ICON, name: () => t('winter.guitar'), have: () => caneOwned(), said: 'winter.guitarHave', buy: () => buyCaneGuitar() },
    rudolph: heroOffer('rudolph', 50),
    xmastree: pieceOffer('xmastree', 100, '#d9f2de'),
    ice: { price: () => 200, bg: '#d6f3ff', img: () => ICE_ICON, name: () => t('pondSkin.ice'), have: () => pondSkins().includes('ice'), said: 'winter.iceHave', buy: () => buySkin('ice', 'winter.iceDone') },
    cabin: pieceOffer('cabin', 300, '#ffe6d6'),
    rink: pieceOffer('rink', 500, '#dcecff'),
    santa: { ...heroOffer('santa', 0), prize: true },   // not for sale: he moves in once everything else is yours
  },
};
const ICE_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#3a2442" stroke-width="2" stroke-linejoin="round"><ellipse cx="32" cy="43" rx="28" ry="14" fill="#f4f8ff"/><ellipse cx="32" cy="42" rx="23" ry="10.5" fill="#9fe0f7"/><path d="M10 40l4-16 5 15z" fill="#c9a8ff"/><path d="M16 41l5-23 6 22z" fill="#8fe4ff"/><path d="M45 40l4-19 6 18z" fill="#ff9fe0"/><path d="M40 41l3-13 5 12z" fill="#8fffd8"/></g><ellipse cx="29" cy="40" rx="9" ry="3" fill="#e4f8ff"/><path d="M21 17Q33 27 49 20" fill="none" stroke="#3a2442" stroke-width="1.4"/><g stroke="#3a2442" stroke-width="1"><circle cx="28" cy="22" r="2.4" fill="#ffd23f"/><circle cx="35" cy="23.6" r="2.4" fill="#ff4b5c"/><circle cx="42" cy="22.6" r="2.4" fill="#5fe07a"/></g></svg>');
const OFFERS = SEASON_OFFERS[SEASON.id];
if (WINTER) {   // the event's button and counter wear a Candy Cane
  const CANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M15 21.2V8.6a4.6 4.6 0 0 0-9.2 0v1.2" stroke="#3a2442" stroke-width="6.4"/><path d="M15 21.2V8.6a4.6 4.6 0 0 0-9.2 0v1.2" stroke="#fff" stroke-width="3.8"/><path d="M15 21.2V8.6a4.6 4.6 0 0 0-9.2 0v1.2" stroke="#e0323f" stroke-width="3.8" stroke-linecap="butt" stroke-dasharray="3.1 3.1"/></g></svg>';
  $('eventBtn').querySelector('svg').outerHTML = CANE;
  document.querySelector('#event .eventCount svg').outerHTML = CANE;
}
$('event').classList.add(SEASON.id);
$('eventBtn').classList.add(SEASON.id);
for (const el of document.querySelectorAll('[data-i18n="event.title"]')) el.dataset.i18n = SEASON.str + '.title';
$('eventBtn').dataset.i18nAria = SEASON.str + '.title';
$('eventOffers').replaceChildren(...Object.entries(OFFERS).map(([id, o]) => {
  const c = document.createElement('button');
  c.className = 'heroCard eventKing' + (o.cutout ? '' : ' eventOrganCard');
  c.dataset.offer = id;
  c.style.background = o.bg;
  c.innerHTML = '<img alt=""><span class="heroName"></span><i class="tag"></i>';
  if (o.cutout) c.firstElementChild.className = 'cutout';
  return c;
}));
const PUMPKIN_TAG_SVG = $('eventBtn').querySelector('svg').outerHTML.replace('<svg ', '<svg class="flower" ');
let eventAsking = null;   // the offer being asked about
// The event's last reward, for trading for everything: the Spooky Farm Song to jam to, or Santa Claus.
const toTrade = (id = SEASON.id) => Object.values(SEASON_OFFERS[id]).filter(o => !o.prize);
const seasonDone = (id = SEASON.id) => toTrade(id).every(o => o.have());
function givePrize() {   // everything's been traded for: the prize (Santa Claus) is on his way
  const prize = Object.keys(OFFERS).find(id => OFFERS[id].prize);
  if (GUEST || !prize || !eventOn() || !seasonDone() || OFFERS[prize].have()) return false;
  tradeHero(prize);
  markEvent();
  return true;
}
const eventAsk = () => !$('eventAsk').hidden;
function refreshEvent(msg) {
  $('eventSay').textContent = ev('say', { n: PUMPKING_PRICE, m: ORGAN_PRICE, g: GOO_PRICE });
  $('eventN').textContent = pumpkins;
  document.querySelectorAll('.eventOffers [data-offer]').forEach(c => {
    const o = OFFERS[c.dataset.offer], have = o.have(), tag = c.querySelector('.tag');
    c.firstElementChild.src = o.img();
    c.querySelector('.heroName').textContent = o.name();
    tag.className = 'tag ' + (have ? 'check' : 'cost');
    tag.innerHTML = have ? CHECK_SVG : o.prize ? `<span>${toTrade().filter(x => x.have()).length}/${toTrade().length}</span>` : PUMPKIN_TAG_SVG + `<span>${o.price()}</span>`;
    c.classList.toggle('prize', !!o.prize);
    c.classList.toggle('short', !have && !o.prize && pumpkins < o.price());
    c.classList.toggle('asking', c.dataset.offer === eventAsking);
  });
  $('eventEnds').textContent = ev('ends', { date: new Date(SEASON.until - 60000).toLocaleString((LANGS.find(l => l.id === lang) || LANGS[0]).html, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles', timeZoneName: 'short' }) });
  $('eventNeed').textContent = msg ?? '';
  const done = seasonDone(), r = $('eventReward');
  r.textContent = done ? ev('rewardHave') : ev('reward', { all: toTrade().length, n: toTrade().filter(o => o.have()).length });
  r.classList.toggle('done', done);
}
function askOffer(id) {
  const o = OFFERS[id];
  sfx.ensure();
  if (o.have()) { closeAsk(); refreshEvent(o.said ? t(o.said) : t('winter.have', { name: o.name() })); return; }
  if (o.prize) { sfx.bump(); closeAsk(); refreshEvent(ev('prizeAsk', { n: toTrade().filter(x => !x.have()).length })); return; }
  if (pumpkins < o.price()) { sfx.bump(); closeAsk(); const n = o.price() - pumpkins; refreshEvent(ev(n === 1 && WINTER ? 'short1' : 'short', { n, name: ev('offer.' + id) })); return; }
  const why = o.why?.();
  if (why) { sfx.bump(); closeAsk(); refreshEvent(why); return; }
  eventAsking = id;
  const [a, b] = ev('ask', { name: ev('offer.' + id), n: '' }).split('');   // "Trade [pumpkin] 300 for the Pumpking?"
  $('eventAskText').replaceChildren(a, Object.assign(document.createElement('span'), { className: 'eventAskPrice', innerHTML: PUMPKIN_TAG_SVG + `<b>${o.price()}</b>` }), b ?? '');
  $('eventAsk').hidden = false;
  sfx.pick();
  refreshEvent();
}
function closeAsk() {
  eventAsking = null;
  $('eventAsk').hidden = true;
}
function sayYes() {
  const id = eventAsking, o = OFFERS[id], before = seasonDone();
  closeAsk();
  if (!id || o.prize || o.have() || pumpkins < o.price() || o.why?.()) return;
  pumpkins -= o.price();
  store.set(SEASON.purse, pumpkins);
  const said = o.buy();
  markEvent();
  refreshEvent(said);
  if (!before && seasonDone()) {   // the last one: the reward, with a flourish
    givePrize();
    refreshEvent(ev('songDone'));
    sfx.spookyWave();
  }
}
document.querySelectorAll('.eventOffers [data-offer]').forEach(c => c.addEventListener('click', () => askOffer(c.dataset.offer)));
$('eventYes').addEventListener('click', sayYes);
$('eventNo').addEventListener('click', () => { closeAsk(); refreshEvent(); });
function openEvent() {
  if (GUEST || game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeBuilds(); closeStage();
  closeAsk();
  refreshEvent(givePrize() ? ev('songDone') : undefined);   // (or if they'd traded for it all already)
  $('event').classList.add('show');
  game.picking = true;
}
function closeEvent() {
  closeAsk();
  $('event').classList.remove('show');
  game.picking = anyPanel();
}
function tradeHero(id) {   // a new hopper (or outfit): they hop in, front and centre
  const h = HEROES.find(x => x.id === id);
  owned.add(id);
  store.set('bl-owned', [...owned].filter(x => !STARTERS.includes(x) && !SUP_HEROES.includes(x)));
  heroGrid.querySelector(`[data-id="${id}"]`).hidden = false;
  if (h.outfitOf) {   // straight into it
    if (selfOf(heroId) === h.outfitOf) { heroId = id; store.set('bl-hero', id); markHero(); }
    store.set('bl-wear', { ...store.get('bl-wear', {}), [h.outfitOf]: id });
    dressUp();
    syncPlayerWalkers();
  }
  const w = walkerOf(id) || addWalker(h, [0, 1.5]);
  if (w.skate) endSkate(w);
  if (w.key !== heroId && blockedAt(w.x, w.z)) freeSpot(w);
  w.tx = w.x; w.tz = w.z;
  w.hop = 0.5;
  w.wait = 1.2;
  lobbyAll();
  sfx.upgrade();
  sfx.hop(id);
  cheer(w.x, w.z);
  return id === 'pumpking' ? t('event.done') : h.outfitOf ? t('winter.bunnyDone') : t('movedIn', { name: heroName(id) });
}
function tradePiece(id) {   // onto the farm, and picked up ready to be put where you'd like it
  ownedDecor.add(id);
  store.set('bl-decor', [...ownedDecor]);
  const p = addPiece(id, [snap(farmCam.x), snap(farmCam.z - 1.4), 0]);
  saveLayout();
  settleWalkers();
  sfx.upgrade();
  cheer(p.x, p.z);
  if (seasonDone()) return t('winter.placed', { name: t('decor.' + id) });   // (the last trade stays to say what it's unlocked)
  closeEvent();
  enterDecor();
  selectPiece(id);
  focusPiece(p);
  return t('winter.placed', { name: t('decor.' + id) });
}
function buySkin(id, say) {
  sfx.ensure();
  store.set('bl-pond-skins', [...new Set([...store.get('bl-pond-skins', []), id])]);
  sfx.upgrade();
  setPondSkin(id);   // straight in
  return t(say);
}
function buyCaneGuitar() {
  sfx.ensure();
  store.set('bl-cane-guitar', true);
  sfx.upgrade();
  [0, 2, 4, 7, 4, 7].forEach((n, i) => sfx.voice('cane', scaleHz(n), true, 0.25 + i * 0.13));   // a cheerful little run on it
  return t(farm.stageBuilt ? 'winter.guitarDone' : 'winter.guitarStage');
}
function buyOrgan() {
  sfx.ensure();
  store.set('bl-organ', true);
  buildStage();
  sfx.upgrade();
  [0, 3, 7, 12].forEach((st, j) => sfx.hold('organ', scaleHz(0) * 2 ** (st / 12) / 2, 1, j * 0.12, 1.6 - j * 0.12));   // a big minor chord, Phantom-style
  return t('event.organDone');
}
// When an event is over, whatever's left in its purse becomes sunflowers (even if it ended a while ago).
function settleEvent() {
  if (GUEST) return markEvent();
  for (const E of Object.values(EVENTS)) {
    const n = Date.now() < E.until ? 0 : store.get(E.purse, 0);
    if (!n) continue;
    store.set(E.purse, 0);
    if (E === SEASON) pumpkins = 0;
    game.coins += n;
    store.set('bl-coins', game.coins);
    hud();
    const note = $('homeNote');
    note.querySelector('span').textContent = t(E.str + '.cashed', { n });
    note.hidden = false;
  }
  if (music && music.style !== songStyle()) applySong();   // their own song back
  markEvent();
}
$('eventBtn').addEventListener('click', () => { sfx.ensure(); openEvent(); });
$('eventClose').addEventListener('click', closeEvent);
$('event').addEventListener('click', e => { if (e.target.id === 'event') closeEvent(); });
$('homeNoteX').addEventListener('click', () => { $('homeNote').hidden = true; });
setTimeout(settleEvent);
setInterval(settleEvent, 60000);
function closePhoto() {
  $('photo').classList.remove('show');
  game.picking = anyPanel() || jam.open;
}
function savePhoto() {
  if (!photoBlob) return;
  const a = document.createElement('a');
  a.href = photoUrl; a.download = photoFile().name;
  document.body.append(a); a.click(); a.remove();
}
async function sharePhoto() {
  if (!photoBlob) return;
  try { await navigator.share({ files: [photoFile()], title: "Betty Lou's Farm Hop", text: t('photo.text') + ' ' + SITE }); } catch {}   // (cancelled: nothing to do)
}
$('camBtn').addEventListener('click', takePhoto);
$('jamCam').addEventListener('click', takePhoto);
$('photoSave').addEventListener('click', savePhoto);
$('photoShare').addEventListener('click', sharePhoto);
$('photoClose').addEventListener('click', closePhoto);
$('photo').addEventListener('click', e => { if (e.target.id === 'photo') closePhoto(); });

// ---------- Jam Stage ----------
// Build it once (one sunflower); after that a tap opens the jam: your hopper on a
// little stage with a banjo, playing along with the soundtrack. The pad is that
// hopper's instrument: three rows (high, middle, low octave) of the game's scale
// (D pentatonic), so any pads sound good together; + and - shift the whole range.
// Only your hopper is on stage, leaving room for friends to jam together one day.
// Each pad shows how to play it with what you last used: keys Q-Y / A-H / Z-N, or a
// controller's LB X A Y B RB on the row the d-pad picked; nothing for touch.
const stageOpen = () => $('stage').classList.contains('show');
function stageAct() {
  if (GUEST) { openJam(); return; }   // a guest can step back on stage while the host is jamming
  if (farm.stageBuilt) openJam(); else openStage();
}
function refreshStage() {
  $('stageCost').textContent = STAGE_COST;
  $('stageBuy').disabled = game.coins < STAGE_COST;
  $('stageNeed').textContent = needText(STAGE_COST - game.coins);
}
function openStage() {
  if (game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk();
  refreshStage();
  $('stage').classList.add('show');
  game.picking = true;
}
function closeStage() {
  $('stage').classList.remove('show');
  game.picking = anyPanel();
}
function buildJamStage() {
  if (farm.stageBuilt) return;
  if (game.coins < STAGE_COST) { sfx.bump(); return; }
  game.coins -= STAGE_COST;
  store.set('bl-coins', game.coins);
  farm.stageBuilt = true;
  store.set('bl-stage', true);
  buildStage();
  settleWalkers();
  sfx.upgrade();
  cheer(farm.pieces.stage.x, farm.pieces.stage.z);
  hud();
  closeStage();
  setTimeout(openJam, 700);   // straight up on stage
}
$('stageBuy').addEventListener('click', buildJamStage);
$('stageClose').addEventListener('click', closeStage);
$('stage').addEventListener('click', e => { if (e.target.id === 'stage') closeStage(); });
$('swingOff').addEventListener('click', () => { sfx.ensure(); leaveCloseUp(); });
$('landBuy').addEventListener('click', buyLand);
$('landClose').addEventListener('click', closeLand);
$('loungeClose').addEventListener('click', closeLounge);
$('loungePlay').addEventListener('click', () => playLounge());
$('loungeOther').addEventListener('click', () => playLounge(true));
$('loungeLeave').addEventListener('click', () => leaveLounge());
$('loungeFrame').addEventListener('load', e => { if (loungeOpen()) e.target.classList.remove('loading'); });
$('land').addEventListener('click', e => { if (e.target.id === 'land') closeLand(); });

const padCols = () => padSteps().length + 1;   // pad columns: the scale up to its octave (8 for major and minor: D E F# G A B C# D in D major)
const JAM_ROWS = 3;   // top row an octave up, bottom row an octave down
const JAM_KEYS = ['KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI', 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK', 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma'].map(r => r.split(' '));
const padKeyLabel = code => (code.startsWith('Key') ? code.slice(3) : ',');
// Controller button for each column: six for a five-note scale; eight take LT and RT too (sustain is then the slider's).
const padBtns = () => (padCols() > 6 ? [6, 4, 2, 0, 3, 1, 5, 7] : [4, 2, 0, 3, 1, 5]);
const PAD_LABELS = { 6: 'LT', 4: 'LB', 2: 'X', 0: 'A', 3: 'Y', 1: 'B', 5: 'RB', 7: 'RT' };
// Everyone comes and goes from the stage as they please. A guest's own screen says when
// they're up there (pl.stage); phones in the room play along with the host.
const onStage = p => p.hero && (p.guest ? !!p.stage : jam.open);
const jam = { open: false, drums: false, oct: 0, row: 1, input: null, t: 0, kick: 0, scene: null, swoop: 0, view: { yaw: 0, shown: 0, pitch: JAM_TILT, zoom: 1 }, model: null,
  sustain: store.get('bl-sustain', 0.35), held: new Map(),
  song: store.get('bl-jam-song', 1),   // the farm tune's volume on the stage, on this device: 0 leaves just the instruments   // held: finger / key / button -> release()
  band: new Map(), byRC: new Map() };   // band: a guest's bandmates, by key; byRC: a guest's held pads
// Everyone else on stage. On the host: the phones and guests (party.players, by slot);
// on a guest's device: the rest of the band as the host lists it (n = their slot, the host 0).
const bandOf = () => GUEST ? [...jam.band.entries()] : [...party.players.entries()].filter(([, p]) => onStage(p));
const bandN = ([k, pl]) => pl.n ?? k;
const jamPads = $('jamPads');
jam.heldPads = new Map();   // finger / key / button -> the pad it's holding down (lit till it lets go)
function buildPads() {   // three rows of the scale, built afresh if the scale has changed
  const cols = padCols();
  if (jamPads.children.length === cols * JAM_ROWS) return;
  letGoAll();   // a held pad is about to go, and its release with it
  jamPads.replaceChildren();
  jamPads.style.setProperty('--cols', cols);
  for (let row = 0; row < JAM_ROWS; row++) for (let col = 0; col < cols; col++) makePad(row, col, cols);
}
function makePad(row, col, cols) {
  const pad = document.createElement('button');
  pad.className = 'pad' + (col === 0 || col === cols - 1 ? ' root' : '');
  pad.dataset.row = row;
  pad.dataset.col = col;
  pad.innerHTML = '<span class="k"></span>';
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (e.pointerType === 'mouse' && e.button !== 0) return;   // the right button opens a menu, and its release never comes
    if (e.pointerType === 'touch') setJamInput('touch');
    else if (jam.input === 'pad') setJamInput('keys');   // a mouse: back to the keyboard hints
    if (pad.hasPointerCapture(e.pointerId)) pad.releasePointerCapture(e.pointerId);   // touch captures; release so sliding off the pad lets the note go
    playPad(row, col, 'p' + e.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pad.addEventListener(type, e => letGo('p' + e.pointerId));
  pad.addEventListener('click', e => { if (e.detail === 0) playPad(row, col); });   // Enter / Space on a focused pad
  jamPads.append(pad);
}
buildPads();
// The drum pads: two rows of four. Bottom row kick, snare, closed and open hi-hat;
// top row clap, low tom, high tom, cowbell. Index = the sfx.drum() sound.
const DRUM_GRID = [4, 5, 6, 7, 0, 1, 2, 3];   // pad order, top-left first
const DRUM_KEYS = { 4: 'KeyQ', 5: 'KeyW', 6: 'KeyE', 7: 'KeyR', 0: 'KeyA', 1: 'KeyS', 2: 'KeyD', 3: 'KeyF' };
const DRUM_BTNS = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 7, 7: 5 };   // drum -> controller button: A B X Y, LB LT RT RB
const BTN_LABELS = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT' };
const DRUM_COLORS = ['#ff6b6b', '#fff1d8', '#ffd24a', '#ffe68a', '#ff7fb8', '#7fd0ff', '#a6e3ff', '#bd96ff'];
const drumPads = $('drumPads');
DRUM_GRID.forEach(d => {
  const pad = document.createElement('button');
  pad.className = 'pad drumPad';
  pad.dataset.drum = d;
  pad.style.setProperty('--c', DRUM_COLORS[d]);
  pad.innerHTML = '<span class="dn"></span><span class="k"></span>';
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (e.pointerType === 'touch') setJamInput('touch');
    else if (jam.input === 'pad') setJamInput('keys');
    playDrum(d);
  });
  pad.addEventListener('click', e => { if (e.detail === 0) playDrum(d); });
  drumPads.append(pad);
});
function playDrum(d) {
  sfx.ensure();
  sfx.drum(d);
  if (buddyOnStage()) questAdd('jam');
  if (GUEST) guestNet.send({ t: 'drum', d });
  else toGuests({ t: 'jd', k: 'h', d });
  const pad = drumPads.querySelector(`[data-drum="${d}"]`);
  pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
  jam.kick = 1;
  jam.boom = 1;   // the kit on stage jumps too
  const note = document.createElement('span');
  note.className = 'jamNote';
  note.textContent = pick(['♪', '♫', '✦']);
  note.style.color = DRUM_COLORS[d];
  note.style.left = (12 + Math.random() * 76) + '%';
  $('jamNotes').append(note);
  setTimeout(() => note.remove(), 1400);
}
// Flip between the hopper's own sounds and the drum kit (once the kit is bought).
// What the pads play: your hopper's sounds, the Spooky Organ (once it's yours) or the drum kit.
// The instrument button shows the next one round.
const ORGAN_PAD = '#9b6be0', CANE_PAD = '#ff6b78';
const caneOwned = () => store.get('bl-cane-guitar', false);   // Winter Wonderland's Candy Cane Guitar: anyone on stage can play it
const CANE_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="rotate(38 32 32)"><g fill="none" stroke-linecap="round"><path d="M32 36V9a5 5 0 0 1 10 0v1" stroke="#3a2442" stroke-width="9"/><path d="M32 36V9a5 5 0 0 1 10 0v1" stroke="#fff" stroke-width="5.4"/><path d="M32 36V9a5 5 0 0 1 10 0v1" stroke="#e0323f" stroke-width="5.4" stroke-linecap="butt" stroke-dasharray="4 4"/></g><g stroke="#3a2442" stroke-width="2"><circle cx="32" cy="35" r="9.5" fill="#fff"/><circle cx="32" cy="49" r="13" fill="#fff"/></g><g fill="#e0323f"><path d="M32 49q-3-8 2-12 5 1 6 4-6 1-8 8zM32 49q6-6 11.600-4 2 5-.6 8-4-5-11-4zM32 49q8 2 9 8-4 4-8 4 2-6-1-12zM32 49q2 8-3 12-5-1-7.500-4 7-2 10.500-8zM32 49q-7 5-12 3-1-5 1-8 4 5 11 5zM32 49q-7-3-8-8 3-4 7-4-2 6 1 12z"/></g><path d="M32 43.500l1.900 3.700 4.100.6-3 2.900.7 4.100-3.700-1.900-3.700 1.900.7-4.100-3-2.900 4.100-.6z" fill="#ffd23f" stroke="#3a2442" stroke-width="1.300"/><path d="M32 30q-7-5-8 0t8 1q7-6 8-1t-8 0z" fill="#2f9a4a" stroke="#3a2442" stroke-width="1.300"/></g></svg>');
const ORGAN_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#3a2442" stroke-width="2" stroke-linejoin="round"><path d="M10 30V14a3 3 0 0 1 6 0v16zM18 30V8a3 3 0 0 1 6 0v22zM26 30V4a3 3 0 0 1 6 0v26zM34 30V4a3 3 0 0 1 6 0v26zM42 30V8a3 3 0 0 1 6 0v22zM50 30V14a3 3 0 0 1 6 0v16z" fill="#e8c45c"/><path d="M11 22h4M19 18h4M27 15h4M35 15h4M43 18h4M51 22h4" stroke-width="1.6"/><rect x="6" y="30" width="52" height="26" rx="4" fill="#4a2a5a"/><rect x="10" y="38" width="44" height="10" rx="2" fill="#fff8ec"/><path d="M17 38v6M24 38v6M31 38v6M38 38v6M45 38v6" stroke-width="2.8"/><circle cx="14" cy="34" r="1.6" fill="#ff6b6b"/><circle cx="50" cy="34" r="1.6" fill="#6bd864"/></g></svg>');
const jamModes = () => ['hopper', ...(caneOwned() ? ['cane'] : []), ...(organOwned() ? ['organ'] : []), ...(ownedDecor.has('drums') ? ['drums'] : [])];
const jamMode = () => (jam.drums ? 'drums' : jam.organ ? 'organ' : jam.cane ? 'cane' : 'hopper');
const jamPad = () => (jam.organ ? ORGAN_PAD : jam.cane ? CANE_PAD : hero().pad);   // the pads (and the notes off them) take the colour of what's being played
const nextInst = () => { const m = jamModes(); return m[(m.indexOf(jamMode()) + 1) % m.length]; };
function setInst(mode) {
  jam.organ = mode === 'organ' && organOwned();
  jam.cane = mode === 'cane' && caneOwned();
  setDrums(mode === 'drums');
}
function setDrums(on) {
  jam.drums = !!on && ownedDecor.has('drums');   // a strict true/false: toggle() with undefined would flip the class instead
  if (jam.drums) jam.organ = jam.cane = false;
  letGoAll();
  $('jam').classList.toggle('drums', jam.drums);
  showInstrument(jam.banjo, !jam.drums && !jam.organ, jam.cane);   // the banjo goes down while you drum, or play the organ
  jamPads.style.setProperty('--c', jamPad());
  const nx = nextInst();
  $('instBtn').setAttribute('aria-label', nx === 'drums' ? t('aria.instDrums') : nx === 'organ' ? t('aria.instOrgan') : nx === 'cane' ? t('aria.instCane') : t('aria.instHopper', { name: heroName(heroId) }));
  $('instFace').src = nx === 'drums' ? shots.decor[DECOR.indexOf('drums')] : nx === 'organ' ? ORGAN_ICON : nx === 'cane' ? CANE_ICON : shots.cards[HEROES.indexOf(hero())];
  if (GUEST) guestNet.send({ t: 'mode', drums: jam.drums, cane: !!jam.cane });
  else tellBand();
}
$('instBtn').addEventListener('click', () => { sfx.ensure(); setInst(nextInst()); });
const padAt = (row, col) => jamPads.querySelector(`.pad[data-row="${row}"][data-col="${col}"]`);
const noteFreq = (oct, row, col) => scaleHz(col) * 2 ** (oct + 1 - row);
const padFreq = (row, col) => noteFreq(jam.oct, row, col);
function playPad(row, col, by) {
  sfx.ensure();
  const h = hero(), id = jam.organ ? 'organ' : jam.cane ? 'cane' : h.id;   // your hopper's own sound, the Candy Cane Guitar or the Spooky Organ
  if (!(jam.organ && by)) sfx.voice(id, padFreq(row, col), true);
  if (by) {   // held: the sustain tone rings until it's let go
    letGo(by);
    const release = sfx.hold(id, padFreq(row, col), jam.sustain);
    if (release) jam.held.set(by, release);
  }
  // The band hears it too: a guest tells the host (who plays it in the guest's own octave);
  // the host tells its guests.
  if (GUEST) { guestNet.send({ t: 'note', r: row, c: col, on: true, id }); if (by) jam.byRC.set(by, [row, col]); }
  else toGuests({ t: 'jn', k: 'h', by: by || 'x', hero: id, f: padFreq(row, col), sus: jam.sustain, on: true, hold: !!by });
  if (buddyOnStage()) questAdd('jam');
  const pad = padAt(row, col);
  pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
  if (by) { jam.heldPads.get(by)?.classList.remove('held'); pad.classList.add('held'); jam.heldPads.set(by, pad); }   // stays lit while it's held
  jam.kick = 1;   // the hopper bounces to every note
  const note = document.createElement('span');   // and a note floats up off the stage
  note.className = 'jamNote';
  note.textContent = pick(['♪', '♫', '♩', '♬']);
  note.style.color = jamPad();
  note.style.left = (12 + Math.random() * 76) + '%';
  $('jamNotes').append(note);
  setTimeout(() => note.remove(), 1400);
}
function letGo(by) {
  jam.held.get(by)?.();
  jam.held.delete(by);
  const p = jam.heldPads.get(by);
  if (p) { jam.heldPads.delete(by); if (![...jam.heldPads.values()].includes(p)) p.classList.remove('held'); }   // (unless another finger's still on it)
  if (!/^[pkb]/.test(by)) return;   // only this screen's own fingers, keys and buttons
  const rc = jam.byRC.get(by);
  if (GUEST) { if (rc) { jam.byRC.delete(by); guestNet.send({ t: 'note', r: rc[0], c: rc[1], on: false }); } }
  else toGuests({ t: 'jn', k: 'h', by, on: false });
}
function letGoAll() { for (const by of new Set([...jam.held.keys(), ...jam.heldPads.keys()])) letGo(by); }
// A pad only knows it's been let go if the release reaches it, and plenty can get in the way:
// the finger or mouse lifting off somewhere else, a menu, switching apps or windows, a controller
// unplugged. So this screen's own held notes are also let go from out here.
function letGoMine() { for (const by of new Set([...jam.held.keys(), ...jam.heldPads.keys()])) if (/^[pkb]/.test(by)) letGo(by); }
const letGoPointer = e => { if (jam.heldPads.has('p' + e.pointerId)) letGo('p' + e.pointerId); };
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, letGoPointer, true);
window.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && !e.buttons) letGoPointer(e); }, true);   // a mouse with nothing pressed isn't holding a pad
for (const type of ['touchend', 'touchcancel']) window.addEventListener(type, e => { if (!e.touches.length) for (const by of [...jam.heldPads.keys()]) if (by[0] === 'p') letGo(by); }, { capture: true, passive: true });
for (const type of ['blur', 'pagehide', 'gamepaddisconnected']) window.addEventListener(type, letGoMine);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGoMine(); });
jamPads.addEventListener('contextmenu', e => e.preventDefault());   // a long press on a phone
function setSustain(v) {
  jam.sustain = clamp(Math.round(v * 20) / 20, 0, 1);
  sfx.sustain = jam.sustain;   // hops ring the same way
  store.set('bl-sustain', jam.sustain);
  if (GUEST) guestNet.send({ t: 'sus', v: jam.sustain });
  setVolSlider('sustain', jam.sustain);
}
$('sustain').addEventListener('input', e => setSustain(e.target.value / 100));
function setJamSong(v) {
  jam.song = clamp(Math.round(v * 20) / 20, 0, 1);
  store.set('bl-jam-song', jam.song);
  if (jam.open) music?.setLevel(jam.song);
  setVolSlider('jamSong', jam.song);
}
$('jamSong').addEventListener('input', e => { sfx.ensure(); setJamSong(e.target.value / 100); });
function setOctave(d) {
  jam.oct = clamp(jam.oct + d, -1, 1);
  if (GUEST) guestNet.send({ t: 'oct', v: jam.oct });
  $('octN').textContent = (jam.oct > 0 ? '+' : '') + jam.oct;
  $('octUp').disabled = jam.oct >= 1;
  $('octDown').disabled = jam.oct <= -1;
  if (d) sfx.voice(heroId, padFreq(1, 0));   // hear where you are
}
// Pad labels follow whatever was used last: 'keys', 'pad' (a controller) or 'touch' (none).
function setJamInput(mode) {
  if (jam.input === mode) return;
  jam.input = mode;
  markJamHints();
}
function markJamHints() {
  const m = jam.input;
  $('jam').dataset.input = m;
  jamPads.querySelectorAll('.pad').forEach(p => {
    const row = +p.dataset.row, col = +p.dataset.col;
    p.querySelector('.k').textContent = m === 'keys' ? padKeyLabel(JAM_KEYS[row][col]) : m === 'pad' && row === jam.row ? PAD_LABELS[padBtns()[col]] : '';
    p.classList.toggle('live', m === 'pad' && row === jam.row);
  });
  const hints = { keys: ['=', '−', 'Esc', '', 'Tab'], pad: ['▶', '◀', 'Start', padCols() > 6 ? '' : 'LT · RT', 'Select'], touch: ['', '', '', '', ''] }[m];
  ['octUp', 'octDown', 'jamClose', 'sustainRow', 'instBtn'].forEach((id, i) => { $(id).dataset.hint = hints[i]; });
  const names = t('drumNames');
  drumPads.querySelectorAll('.pad').forEach(p => {
    const d = +p.dataset.drum;
    p.querySelector('.dn').textContent = names[d];
    p.querySelector('.k').textContent = m === 'keys' ? DRUM_KEYS[d].slice(3) : m === 'pad' ? BTN_LABELS[DRUM_BTNS[d]] : '';
  });
}
// A banjo: round drum with a cream head, a long neck, four strings.
function banjoMesh() {
  const v = new VB(0.8), WOOD = 0x9c6b3c;
  v.cyl(0.14, 0.14, 0.05, 0, 0, 0, 0xfff4e0, Math.PI / 2, 0, 0);
  v.torus(0.14, 0.028, Math.PI * 2, 0, 0, 0, WOOD);
  v.rbox(0.06, 0.52, 0.035, 0, 0.38, -0.005, 0x7a4a1c, 0.012);
  v.rbox(0.09, 0.12, 0.04, 0, 0.68, -0.005, 0x5a3420, 0.02);
  for (const s of [-1, 1]) for (const y of [0.64, 0.71]) v.ball(0.016, 0.016, 0.016, s * 0.06, y, -0.005, 0xfff1d8);
  for (const x of [-0.018, -0.006, 0.006, 0.018]) v.cyl(0.003, 0.003, 0.72, x, 0.27, -0.03, 0xe8e8f0);
  v.rbox(0.07, 0.02, 0.02, 0, -0.04, -0.035, WOOD, 0.005);
  const m = v.mesh();
  m.position.set(0.02, 0.4, -0.24);   // across the chest
  m.rotation.z = -0.85;
  return m;
}
// What a hopper plays on stage: the banjo, or a guitar they carry (Captain Awesome's), swung round from their back.
function holdInstrument(m) {
  const back = m.inner.getObjectByName('backGuitar');
  let inst;
  if (back) {
    inst = guitarMesh();
    inst.position.set(-0.04, 0.34, -0.27);   // across the chest, the sound hole out front
    inst.rotation.set(0, Math.PI, 0.85);
    inst.userData.back = back;
    back.visible = false;
  } else inst = banjoMesh();
  m.inner.add(inst);
  return inst;
}
// In hand, or put down (a guitar goes back over the shoulder) while they drum. cane: it's the
// Candy Cane Guitar they've picked up instead (made the first time they do).
function showInstrument(inst, on, cane = false) {
  if (!inst) return;
  const U = inst.userData;
  inst.visible = on && !cane;
  if (U.back) U.back.visible = !inst.visible;
  if (cane && !U.cane && inst.parent) {
    U.cane = winter.buildCaneGuitar();
    U.cane.position.set(-0.04, 0.35, -0.275);
    U.cane.rotation.set(0, Math.PI, 0.85);
    inst.parent.add(U.cane);
  }
  if (U.cane) U.cane.visible = on && cane;
}
function openJam() {
  if (game.state !== 'farm' || !farm.stageBuilt) return;
  closeHeroes(); closePond(); closeBunk(); closeStage();
  stopAllFishing();
  jam.scene ||= new THREE.Group();   // the band, standing on the stage in the stage's own space
  if (jam.model) { jam.scene.remove(jam.model.group); disposeHero(jam.model); }
  buildPads();
  if (jam.input) markJamHints();
  jam.model = hero().build();
  jam.banjo = holdInstrument(jam.model);
  jam.scene.add(jam.model.group);
  $('instBtn').hidden = jamModes().length < 2;
  refreshJamTracks();
  setTimeout(() => { const ms = sfx.delayMs; $('jamLag').hidden = ms < 70; $('jamLag').textContent = t('jamLag', { ms }); }, 400);   // a big sound delay (Bluetooth, say): say so
  setDrums(jam.drums);
  $('partyBtn').hidden = !RELAY;
  layoutStage();
  jam.open = true;
  jam.swoop = 1;
  Object.assign(jam.view, { yaw: 0, shown: 0, pitch: JAM_TILT, zoom: 1 });
  jam.scene.visible = true;
  document.body.classList.add('jamming');
  jam.row = 1;
  jamPads.style.setProperty('--c', jamPad());   // the pads take your hopper's colour (or the organ's)
  $('jam').classList.add('show');
  game.picking = true;
  setOctave(0);
  setSustain(jam.sustain);
  setJamSong(jam.song);   // after jam.open, so the tune turns down (or up) to this player's level
  tellView();
  jam.input = null;   // start with hints for the last thing used, or what this device has
  setJamInput(document.body.classList.contains('pad') ? 'pad' : document.body.classList.contains('keys') || matchMedia('(hover: hover) and (pointer: fine)').matches ? 'keys' : 'touch');
  if (GUEST) guestNet.send({ t: 'stage', on: true });
  else tellBand();
  syncStage();
}
// Jam tracks: what the band plays along to. The farm song, and (once everything
// from its event is yours) the Spooky Farm Song, the farm tune on the spooky organ in your key's
// spooky scale, and the Winter Wonderland song, all sleigh bells and chimes, which is everyone's.
const JAM_TRACKS = [{ id: 'farm' }, { id: 'spooky', have: () => seasonDone('spooky') }, { id: 'winter', have: () => songStyle() !== 'winter' }];   // (when it's the farm song already, it isn't listed twice)
const jamTrack = () => { const id = store.get('bl-jam-track', 'farm'); return JAM_TRACKS.find(k => k.id === id && (!k.have || k.have())) ? id : 'farm'; };
function refreshJamTracks() {
  const list = JAM_TRACKS.filter(k => !k.have || k.have()), now = jamTrack();
  $('jamTracks').hidden = list.length < 2;
  $('jamTrackChips').replaceChildren(...list.map(k => {
    const b = document.createElement('button');
    b.className = 'setTab';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k.id === now));
    b.classList.toggle('on', k.id === now);
    b.textContent = t('track.' + k.id);
    b.addEventListener('click', () => { sfx.ensure(); store.set('bl-jam-track', k.id); refreshJamTracks(); });
    return b;
  }));
}
function closeJam() {
  if (!jam.open) return;
  jam.open = false;
  jam.scene.visible = false;
  document.body.classList.remove('jamming');
  jamLensOff();
  if (farm.stageKit) farm.stageKit.scale.setScalar(STAGE_KIT);
  if (farm.stageMic) farm.stageMic.visible = true;
  for (const w of farm.walkers) w.m.group.visible = !w.hidden;   // back out on the farm, where they left off
  music?.setLevel(1);   // the farm tune back to full
  $('jam').classList.remove('show');
  game.picking = anyPanel();
  letGoAll();
  if (GUEST) guestNet.send({ t: 'stage', on: false });
  else tellBand();
  tellView();
  syncStage();
}
// The band stands on the stage, and their hoppers on the farm step out of sight meanwhile.
function placeBand() {
  const k = stageK(), [x0, z0] = stageAt(0, 0), [x1, z1] = stageAt(0, 1);
  if (jam.scene.parent !== farm.group) farm.group.add(jam.scene);
  jam.scene.position.set(x0, 0.305 * k, z0);
  jam.scene.rotation.y = Math.atan2(x1 - x0, z1 - z0);
  jam.scene.scale.setScalar(k);
  for (const w of farm.walkers) if (w.band) w.m.group.visible = false;
  if (farm.stageMic) farm.stageMic.visible = bandOf().length < 1;   // the mic stand's in the way of a crowd
}
// Where the tune is in the ears of whoever's at this device, in beats: what the speakers
// are playing, less any lag the rhythm offset has found on top of that.
function heardBeat() {
  if (!music) return jam.t / BEAT;
  const h = music.heard();
  return (h.pos + songNow() - h.at - Math.max(0, beatLag)) / BEAT;
}
function jamFrame(dt) {
  const m = jam.model;
  if (!m) return;
  placeBand();
  jam.t += dt;
  jam.kick = Math.max(0, jam.kick - dt * 4);
  jam.boom = Math.max(0, (jam.boom || 0) - dt * 6);
  if (farm.stageKit) farm.stageKit.scale.set(STAGE_KIT + jam.boom * 0.05, STAGE_KIT - jam.boom * 0.04, STAGE_KIT + jam.boom * 0.05);
  const t = jam.t, k = jam.kick, bob = Math.abs(Math.sin(heardBeat() * Math.PI)) * 0.05;   // everyone's feet land on the beat as it's heard
  m.inner.position.y = bob + Math.sin(k * Math.PI) * 0.12;   // bob along, bounce on a note
  m.inner.scale.set(1 + k * 0.06, 1 - k * 0.08, 1 + k * 0.06);
  m.inner.rotation.z = Math.sin(t * 2.2) * 0.06;
  m.group.rotation.y = Math.PI - 0.3 + Math.sin(t * 1.1) * 0.18;
  const sway = Math.sin(t * 4.4) * 0.2 + k * 0.3;
  for (const tl of m.tails) tl.rotation[tl.userData.axis || 'z'] = tl.userData.side * sway;
  for (const e of bandOf()) {   // friends bob along, each swaying a little out of step
    const pl = e[1];
    if (!pl.m) continue;
    pl.kick = Math.max(0, pl.kick - dt * 4);
    const q = t + bandN(e) * 0.37, pk = pl.kick;
    pl.m.inner.position.y = bob + Math.sin(pk * Math.PI) * 0.12;
    pl.m.inner.scale.set(1 + pk * 0.06, 1 - pk * 0.08, 1 + pk * 0.06);
    pl.m.inner.rotation.z = Math.sin(q * 2.2) * 0.06;
    pl.m.group.rotation.y = Math.PI - (pl.m.group.position.x < 0 ? -0.35 : 0.35) + Math.sin(q * 1.1) * 0.15;
    const sw = Math.sin(q * 4.4) * 0.2 + pk * 0.3;
    for (const tl of pl.m.tails) tl.rotation[tl.userData.axis || 'z'] = tl.userData.side * sw;
  }
}
$('octUp').addEventListener('click', () => setOctave(1));
$('octDown').addEventListener('click', () => setOctave(-1));
$('jamClose').addEventListener('click', closeJam);
$('sushiBuy').addEventListener('click', () => { sfx.ensure(); buySushi(); });
$('sushiClose').addEventListener('click', closeSushi);
$('sushi').addEventListener('click', e => { if (e.target.id === 'sushi') closeSushi(); });
$('dashBtn').addEventListener('click', () => { sfx.ensure(); dash(); });
$('jamRecenter').addEventListener('click', () => { sfx.ensure(); recenterJam(); });
// The stage is a close-up like the swing and the pond: drag to look around, pinch or scroll to zoom.
const jamBox = $('jam').querySelector('.jamStage'), jamTouch = new Map();
let jamDrag = null, jamPinch = 0;
jamBox.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  jamBox.setPointerCapture(e.pointerId);
  jamTouch.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (jamTouch.size === 2) { jamDrag = null; jamPinch = 0; }
  else if (jamTouch.size === 1) jamDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: jam.view.yaw, pitch: jam.view.pitch, moved: false };
});
jamBox.addEventListener('pointermove', e => {
  const p = jamTouch.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (jamTouch.size === 2) {
    const [m, n] = [...jamTouch.values()], d = Math.hypot(m.x - n.x, m.y - n.y);
    if (jamPinch) setJamView(jam.view.pitch, jam.view.zoom * jamPinch / d);
    jamPinch = d;
    return;
  }
  if (jamDrag?.id !== e.pointerId) return;
  const dx = e.clientX - jamDrag.x, dy = e.clientY - jamDrag.y;
  if (Math.hypot(dx, dy) > 8) jamDrag.moved = true;
  if (!jamDrag.moved) return;
  jam.view.yaw = jamDrag.yaw - dx * 0.012;
  setJamView(jamDrag.pitch + dy * 0.006, jam.view.zoom);
});
for (const type of ['pointerup', 'pointercancel']) jamBox.addEventListener(type, e => {
  jamTouch.delete(e.pointerId);
  if (jamDrag?.id === e.pointerId) jamDrag = null;
  jamPinch = 0;
});

// ---------- jam with phones ----------
// "Jam with phones" shows a QR code. Each phone that scans it (up to four) opens
// remote/, picks a hopper from this farm and plays it from its own pads; its
// hopper joins yours on stage and every note plays here, with the soundtrack.
// The two meet through a small relay (relay/, address in relay-config.js).
const DEBUG = new URLSearchParams(location.search).has('debug');
const RELAY = (DEBUG && new URLSearchParams(location.search).get('relay')) || window.FARMHOP_RELAY_URL || '';
const party = { on: false, ws: null, room: null, retry: 0, ping: null, timer: null, players: new Map() };   // slot -> player
const partyOpen = () => !$('party').hidden;
// A room is named after a six-letter code, so a friend can also type it in: on an
// iPhone, invite links open in Safari, not in Farm Hop saved to the Home Screen.
// No I, L, O, 0 or 1, which are easy to mix up.
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const codeRoom = code => 'farmhop-code-' + code + '-room';
const roomCode = room => /^farmhop-code-([A-Z2-9]{6})-room$/.exec(room || '')?.[1] || null;
const showCode = code => code.slice(0, 3) + '-' + code.slice(3);
function partyRoom() {   // kept for the browser session, so a reload keeps the same QR and phones reconnect
  let r = null;
  try { r = sessionStorage.getItem('bl-party-room'); } catch {}
  if (!roomCode(r)) {   // (rooms from before the codes get a code too)
    const b = new Uint8Array(6);
    crypto.getRandomValues(b);
    r = codeRoom([...b].map(n => CODE_ABC[n % CODE_ABC.length]).join(''));
    try { sessionStorage.setItem('bl-party-room', r); } catch {}
  }
  return r;
}
// What a friend typed, as a code, or null if it can't be one.
function readCode(text) {
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === 6 && [...code].every(c => CODE_ABC.includes(c)) ? code : null;
}
const partyLink = () => new URL('remote/', location.href).href.split('#')[0].replace(/\?.*$/, '') + '#r=' + party.room + (DEBUG && RELAY !== window.FARMHOP_RELAY_URL ? '&relay=' + encodeURIComponent(RELAY) : '');
function relaySend(to, msg) { if (party.ws && party.ws.readyState === 1) party.ws.send(to + '|' + msg); }
// To one phone (or '*' for all): straight down its direct link when it has one, else through the relay.
function partySend(to, obj) {
  const msg = JSON.stringify(obj), open = slot => peers.get(+slot)?.dc?.readyState === 'open';
  if (to !== '*') { if (open(to)) peers.get(+to).dc.send(msg); else relaySend(to, msg); return; }
  if (![...peers.keys()].some(open)) { relaySend('*', msg); return; }
  for (const slot of party.players.keys()) { if (open(slot)) peers.get(slot).dc.send(msg); else relaySend(slot, msg); }
}

// ---------- direct links (WebRTC) ----------
// Every phone starts on the relay, then offers this screen a direct WebRTC data
// channel, set up through the relay. On the same Wi-Fi the browsers connect over
// the home network (a few milliseconds instead of a trip to Cloudflare), or else
// straight across the internet; notes and hops then travel on it. If it can't
// connect, or drops, everything carries on through the relay as before.
// path: 'local' (same network), 'direct' (peer to peer across the internet), '' (relay).
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const peers = new Map();   // slot -> { pc, dc, path }
function rtcSignal(slot, m) {
  if (m.sdp?.type === 'offer') {   // a phone (re)starting its direct link
    closePeer(slot);
    if (!window.RTCPeerConnection) return;
    const p = { pc: new RTCPeerConnection({ iceServers: ICE }), dc: null, path: '' };
    peers.set(slot, p);
    p.pc.onicecandidate = e => { if (e.candidate) relaySend(slot, JSON.stringify({ t: 'rtc', c: e.candidate.toJSON() })); };
    p.pc.ondatachannel = e => {
      const dc = p.dc = e.channel;
      dc.onopen = () => notePath(slot, p);
      dc.onmessage = ev => { let mm; try { mm = JSON.parse(ev.data); } catch { return; } onPlayer(slot, mm, true); };
      dc.onclose = () => { if (peers.get(slot) === p) closePeer(slot); };
    };
    p.pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(p.pc.connectionState) && peers.get(slot) === p) closePeer(slot); };
    p.pc.setRemoteDescription(m.sdp)
      .then(() => p.pc.createAnswer()).then(a => p.pc.setLocalDescription(a))
      .then(() => relaySend(slot, JSON.stringify({ t: 'rtc', sdp: p.pc.localDescription })))
      .catch(() => closePeer(slot));
  } else if (m.c) peers.get(slot)?.pc.addIceCandidate(m.c).catch(() => {});
}
async function notePath(slot, p) {   // which way did the browsers connect?
  p.path = 'direct';
  try {
    const stats = await p.pc.getStats();
    let pair = null;
    stats.forEach(s => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId); });
    if (!pair) stats.forEach(s => { if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s; });
    if (pair && stats.get(pair.localCandidateId)?.candidateType === 'host') p.path = 'local';   // no router in the way: same network
  } catch {}
  renderParty();
  partySend(slot, { t: 'path', path: p.path });
}
function closePeer(slot) {
  const p = peers.get(slot);
  if (!p) return;
  peers.delete(slot);
  try { p.dc?.close(); p.pc.close(); } catch {}
  partySend(slot, { t: 'path', path: '' });
  renderParty();
}
function partyStart() {
  if (!RELAY || party.on) return;
  party.on = true;
  party.room = partyRoom();
  party.retry = 0;
  partyConnect();
}
function partyConnect() {
  if (!party.on) return;
  let ws;
  try { ws = new WebSocket(RELAY.replace(/\/$/, '') + '/room/' + party.room + '?role=host'); } catch { return; }
  party.ws = ws;
  ws.onopen = () => {
    party.retry = 0;
    clearInterval(party.ping);
    party.ping = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
    renderParty();
  };
  ws.onmessage = e => {
    if (typeof e.data !== 'string' || e.data === 'pong') return;
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (msg.t === 'sys') {
      if (msg.ev === 'welcome') partySend('*', { t: 'who' });   // phones already in the room say hello again
      else if (msg.ev === 'peer-left' && msg.role === 'player') dropPlayer(msg.p);
    } else if (msg.t === 'from') {
      let m;
      try { m = JSON.parse(msg.m); } catch { return; }
      onPlayer(msg.p, m);
    }
  };
  ws.onclose = () => {
    clearInterval(party.ping);
    if (party.ws === ws) party.ws = null;
    renderParty();
    if (!party.on) return;
    clearTimeout(party.timer);
    party.timer = setTimeout(partyConnect, Math.min(15000, 1000 * 2 ** party.retry++));
  };
  ws.onerror = () => {};
}
function partyStop() {
  partySend('*', { t: 'bye' });
  relaySend('*', JSON.stringify({ t: 'bye' }));
  for (const slot of [...peers.keys()]) closePeer(slot);
  party.on = false;
  clearTimeout(party.timer);
  clearInterval(party.ping);
  try { party.ws?.close(); } catch {}
  party.ws = null;
  for (const [slot, p] of [...party.players]) if (!p.local) dropPlayer(slot);   // players on this screen stay
  try { sessionStorage.removeItem('bl-party-room'); } catch {}
  party.room = null;
  renderParty();
}
// ---------- Co-Op Hop ----------
// Starting the day with phones joined takes their hoppers onto the road too, in a
// row along the start line. A phone that joins mid-round drops in beside the team
// on its first hop. Each phone is told which screen to show: the jam pads, the hop
// pad, or a "waiting on the farm" note.
function setupCrew() {
  for (const [slot, pl] of [...party.players.entries()].sort((a, b) => a[0] - b[0])) {
    if (!pl.hero) continue;
    // A guest's hopper is moved on their own device ("remote"); a phone's, here.
    pl.road = { slot, key: 'p' + slot, hero: pl.hero, col: pl.col, parked: true, alive: false, active: false, remote: !!pl.guest };
    game.crew.push(pl.road);
  }
}
function placeCrew() {
  const lane = laneAt(0), spots = [-2, 2, -1, 1, -3, 3, -4, 4];
  let i = 0;
  for (const h of game.crew) {
    if (h === P) continue;
    let x = spots[i++ % spots.length];
    if (lane?.blocked?.has(x)) x = spots.find(c => !lane.blocked.has(c)) ?? 0;
    freshHopper(h, h.hero, x, 0);
    h.active = false;
  }
}
function addToRoad(slot, pl) {   // joined while a round is on
  const h = pl.road = { slot, key: 'p' + slot, hero: pl.hero, col: pl.col, parked: true, alive: false, active: false, remote: !!pl.guest };
  game.crew.push(h);
  if (game.state === 'title') { freshHopper(h, h.hero, [-2, 2, -1, 1][game.crew.length % 4], 0); }
  // A guest's device builds the road up to the team and drops them in beside it.
  if (pl.guest) partySend(slot, roadNews());
  tellView();
}
// The road as it stands, for guests' devices: the seed, the clock and everyone on it.
function roadNews() {
  return {
    t: 'road', seed: game.seed, T: game.roadT, state: game.state, score: game.score, day: game.day, sunny: sushi.sunny,
    crew: game.crew.map(h => ({ k: h.key, hero: h.hero, slot: h.slot, col: h.col ?? 0, x: h.x, r: h.r, alive: !!h.alive, parked: !!h.parked })),
  };
}
function dropFromRoad(pl) {
  const h = pl.road;
  if (!h) return;
  game.crew = game.crew.filter(o => o !== h);
  if (h.model) { scene.remove(h.model.group); disposeHero(h.model); }
  pl.road = null;
}
function currentView() {
  if (jam.open) return 'jam';
  if (game.where === 'road') return game.state === 'over' || game.state === 'dead' || game.state === 'dusk' ? 'over' : 'road';
  return 'farm';
}
function tellView() { partySend('*', { t: 'view', v: currentView(), score: game.score }); }
function tellHopper(h) { if (h.slot && !h.remote && !GUEST) partySend(h.slot, { t: 'me', alive: h.alive, back: Math.ceil(h.back) }); }

const taken = () => [heroId, ...[...party.players.values()].map(p => p.hero)];
function sendLobby(slot) {
  partySend(slot, { t: 'lobby', heroes: ownedHeroes().map(h => ({ id: h.id, pad: h.pad })), taken: taken() });
}
function lobbyAll() { for (const [slot, p] of party.players) if (!p.hero) sendLobby(slot); }
function onPlayer(slot, m, direct = false) {
  if (m.t === 'rtc') { if (!direct) rtcSignal(slot, m); return; }
  // Once a phone's direct link is open its notes and hops come that way; one still
  // on its way through the relay is older than what's already arrived, so skip it.
  if (!direct && peers.get(slot)?.dc?.readyState === 'open' && /^(note|drum|hop|leap|r[hdbpc]|fv|fc|fsell)$/.test(m.t)) return;
  const pl = party.players.get(slot);
  if (m.t === 'hello' && m.guest) {   // a friend playing on their own device: send them the farm
    const was = party.players.get(slot);
    if (was?.road) dropFromRoad(was);   // reconnecting mid-round: their old hopper makes way
    party.players.set(slot, { hero: null, kick: 0, guest: true, sup: !!m.sup });
    assign(slot, anyHero(m.hero) ? m.hero : 'betty');
    partySend(slot, { t: 'farm', farm: farmSnap(slot) });
    return;
  }
  // A guest may play any hopper: one from their own farm, or one of ours.
  if (m.t === 'syn') { if (pl?.guest && music) partySend(slot, { t: 'syr', a: +m.a || 0, pos: music.position(), lag: earLag() }); return; }
  if (m.t === 'pick' && pl?.guest) { if (anyHero(m.hero)) assign(slot, m.hero); return; }
  if (m.t === 'sup' && pl?.guest) { pl.sup = true; renderParty(); return; }   // a friend just became a supporter
  if (/^r[hdbpcf]$/.test(m.t)) {   // a guest's hopper on the road
    if (!pl?.guest || game.where !== 'road') return;
    const k = 'p' + slot;
    if (m.t === 'rc') takeSunflower(m.r | 0, m.c | 0, true, !!m.p);
    else if (m.t === 'rf') { if (!spooky.on) { dropFlower(); startSpooky(game.crew.find(h => h.key === k) || { r: m.r | 0, x: 0, z: -(m.r | 0) }); } return; }   // the spooky sunflower: the whole team's farm turns
    else onRoadNews(game.crew.find(h => h.key === k), m);
    toGuests({ ...m, k }, slot);
    return;
  }
  if (/^f(v|c|sell)$/.test(m.t)) { if (pl?.guest && game.where === 'farm') guestFish(slot, m); return; }
  if (m.t === 'sit') {
    const w = pl?.guest && game.where === 'farm' && farm.porch && walkerOf('p' + slot);
    if (w) { seatRemote(w, m); toGuests({ t: 'sit', k: w.key, on: !!m.on, seat: m.seat | 0 }, slot); }
    return;
  }
  if (m.t === 'skate' || m.t === 'spin') {
    const w = pl?.guest && game.where === 'farm' && farm.pieces.rink && walkerOf('p' + slot);
    if (!w) return;
    if (m.t === 'spin') { spinJump(w, true); toGuests({ t: 'spin', k: w.key }, slot); return; }
    const at = skateRemote(w, m);
    toGuests({ t: 'skate', k: w.key, on: !!m.on && at !== false, slot: at || 0 });   // to them as well: it may be another place, or the ice may be full
    return;
  }
  if (m.t === 'leap') {
    const w = pl?.guest && game.where === 'farm' && walkerOf('p' + slot);
    const x = clamp(+m.x, YARD.x0, YARD.x1), z = clamp(+m.z, YARD.z0, YARD.z1), up = clamp(+m.up || 0, 0, 0.5);
    if (w && isFinite(x) && isFinite(z)) { landLeap(w, x, z, up); toGuests({ t: 'leap', k: w.key, x, z, up }, slot); }
    return;
  }
  if (m.t === 'hello' || m.t === 'pick') {
    const want = m.t === 'pick' ? m.hero : m.hero;
    if (want && owned.has(want)) assign(slot, want);
    else { party.players.set(slot, { hero: null, kick: 0 }); sendLobby(slot); renderParty(); }
    return;
  }
  if (m.t === 'leave') { dropPlayer(slot); party.players.set(slot, { hero: null, kick: 0 }); renderParty(); return; }
  if (!pl || !pl.hero) return;
  if (m.t === 'hop') {
    const dx = clamp(m.dx | 0, -1, 1), dr = dx ? 0 : clamp(m.dr | 0, -1, 1);
    if (!dx && !dr) return;
    if (game.where === 'farm') { if (game.state === 'farm' && !jam.open && !decor.on) farmHop('p' + slot, dx, dr); return; }
    if (!pl.road) addToRoad(slot, pl);
    move(dx, dr, pl.road);
    return;
  }
  if (m.t === 'dash') { if (!pl.guest && game.where === 'road' && pl.road) dash(pl.road); return; }
  // A guest has already heard their own note: everyone else gets it from here.
  const others = pl.guest ? slot : undefined, k = 'p' + slot;
  if (m.t === 'oct') pl.oct = clamp(+m.v || 0, -1, 1);
  else if (m.t === 'sus') pl.sus = clamp(+m.v || 0, 0, 1);
  else if (m.t === 'mode') {
    pl.drums = !!m.drums && ownedDecor.has('drums');
    pl.cane = !pl.drums && !!m.cane && caneOwned();
    showInstrument(pl.banjo, !pl.drums, pl.cane);
    tellBand();
    syncStage();
  }
  else if (m.t === 'stage') {
    if (pl.guest) pl.stage = !!m.on;
    if (!pl.stage) for (const key of [...jam.held.keys()]) if (key.startsWith('r' + slot + '-')) letGo(key);
    layoutStage();
    tellBand();
    syncStage();
  }
  else if (!onStage(pl)) return;   // notes only sound from players on the stage
  else if (m.t === 'note') {
    const r = clamp(m.r | 0, 0, JAM_ROWS - 1), c = clamp(m.c | 0, 0, padCols() - 1), key = 'r' + slot + '-' + r + '-' + c;
    if (!m.on) { letGo(key); toGuests({ t: 'jn', k, by: key, on: false }, others); return; }
    if (!pl.guest) questAdd('jam');
    sfx.ensure();
    const f = noteFreq(pl.oct, r, c), id = m.id === 'organ' || m.id === 'cane' || anyHero(m.id) ? m.id : pl.cane ? 'cane' : pl.hero;   // the voice they're playing: their hopper's, or an instrument's
    if (id !== 'organ') sfx.voice(id, f, true);
    letGo(key);
    const release = sfx.hold(id, f, pl.sus);
    if (release) jam.held.set(key, release);
    pl.kick = 1;
    stageKick(k);
    floatNote(id === 'cane' ? CANE_PAD : HEROES.find(h => h.id === pl.hero).pad, pl.m?.group.position.x);
    toGuests({ t: 'jn', k, by: key, hero: id, f, sus: pl.sus, on: true, hold: true }, others);
  } else if (m.t === 'drum') {
    const d = clamp(m.d | 0, 0, 7);
    if (!pl.guest) questAdd('jam');
    sfx.ensure();
    sfx.drum(d);
    pl.kick = 1;
    jam.boom = 1;
    stageKick(k);
    floatNote(DRUM_COLORS[d], pl.m?.group.position.x);
    toGuests({ t: 'jd', k, d }, others);
  }
}
// ---------- Co-Op Hop with friends on their own devices ----------
// Each device sends what its own hoppers do: rh (a hop, or a bump), rd (knocked
// out), rb (dropped back in), rp (sat out), rc (picked a sunflower). The host passes
// a guest's news on to the other guests, and every 0.2 s tells them the road's
// clock, the score, the daylight and how the round is going (rs).
function roadSend(m) {
  if (game.where !== 'road') return;
  if (GUEST) guestNet.send(m);
  else toGuests(m);
}
function onRoadNews(h, m) {   // a friend's hopper, as their device reports it
  if (!h) return;
  if (m.t === 'rh') {
    if (game.state === 'title' && !GUEST) startGame();
    if (!h.alive) return;
    h.parked = false;
    h.active = true;
    h.model.group.visible = true;
    const tl = laneAt(m.tr);
    h.x = +m.fx; h.r = m.fr | 0; h.z = -h.r; h.log = null;
    h.faceTarget = +m.face || 0;
    h.hop = { fx: h.x, fz: h.z, fy: h.y, tx: +m.tx, tz: -(m.tr | 0), ty: tl ? LANE_Y[tl.type] : 0, t: 0, fromR: h.r, toR: m.tr | 0, h: m.bump ? 0.15 : 0.5, bump: !!m.bump };
    if (!m.bump) { h.tailVel += 9; sfx.hop(h.hero); }
  } else if (m.t === 'rd') {
    h.x = +m.x; h.r = m.r | 0; h.z = -h.r; h.hop = null;
    die(m.kind, null, laneAt(h.r) || { dir: m.dir, type: m.type }, h);
  } else if (m.t === 'rb') {
    sushi.rise = false;   // the Second-Chance Roll's done its job
    if (game.state !== 'play' && game.state !== 'title') return;
    const r = m.r | 0, lane = laneAt(r);
    freshHopper(h, h.hero, +m.x, r);
    h.active = true;
    h.hop = { fx: h.x, fz: -r, fy: 2.4, tx: h.x, tz: -r, ty: lane ? LANE_Y[lane.type] : 0, t: 0, fromR: r, toR: r, h: 0 };
    burst(h.x, 1.2, -r, [0xffd23f, 0xffffff, MARK_COLORS[h.col ?? h.slot] || 0xff8fc8], 14, 1.5, 3, 0.09, 0.7);
  } else if (m.t === 'rp') {
    h.parked = true;
    h.model.group.visible = false;
  }
}
function takeSunflower(r, c, count, pumpkin = false) {   // someone picked one: gone from every screen, counted once, by the host
  const lane = laneAt(r), coin = lane?.coins.find(o => o.c === c);
  if (coin) {
    lane.group.remove(coin.m);
    lane.coins.splice(lane.coins.indexOf(coin), 1);
    burst(c, 0.6, -r, pumpkin ? TINT.coin : [0xffd23f, 0xffe680, 0xffffff], 10, 1.5, 4, 0.08, 0.5);
    if (pumpkin) sfx.pumpkin(); else sfx.coin();
    if (!pumpkin) questAdd('flowers');   // a Buddy's pick counts toward the quest too, host or guest
  }
  if (!count) return;
  if (pumpkin) {
    pumpkins++;
    game.todayPk++;
    store.set(SEASON.purse, pumpkins);
    markEvent();
    return;
  }
  game.coins++;
  game.today++;
  store.set('bl-coins', game.coins);
  hud();
}
// Guest: what the team picks up is ours too, so it goes in this player's own farm's purse,
// counted from when they joined the road.
let roadBank = null;
function bankTeam() {
  const now = { c: game.today, p: game.todayPk }, was = roadBank || now;
  roadBank = now;
  for (const [k, n] of [['bl-coins', now.c - was.c], [SEASON.purse, now.p - was.p]]) {
    if (n <= 0) continue;
    try { localStorage.setItem(k, JSON.stringify((JSON.parse(localStorage.getItem(k)) || 0) + n)); } catch { /* private mode */ }
    onLocalSave?.();
  }
}
// Guest: the counters show this player's own sunflowers and pumpkins, not the host's.
const ownPurse = k => { try { return JSON.parse(localStorage.getItem(k)) || 0; } catch { return 0; } };
function showOwnPurse(coins = 0, pumpks = 0) {
  game.coins = ownPurse('bl-coins') + coins;
  pumpkins = ownPurse(SEASON.purse) + pumpks;
}
// Guest: the host keeps the team's spooky farm: when it turns and ends, and where the flower is.
function followSpooky(m) {
  if (m.sp > 0) {
    if (!spooky.on) { dropFlower(); startSpooky({ r: m.spr | 0, x: 0, z: -(m.spr | 0) }, true); }
    spooky.t = +m.sp;
    return;
  }
  if (spooky.on) { if (game.time > (spooky.sure || 0)) endSpooky(); return; }
  if (!m.fl) { if (spooky.at) dropFlower(); return; }
  if (spooky.at?.[0] === m.fl[0] && spooky.at[1] === m.fl[1]) return;
  const lane = laneAt(m.fl[0] | 0);
  if (lane) { dropFlower(); plantSpooky(lane, m.fl[1] | 0); }
}
let roadTold = 0;
function tellRoad() {   // host: the shared clock and the round, a few times a second
  if (!guests().length || game.time - roadTold < 0.2) return;
  roadTold = game.time;
  toGuests({ t: 'rs', fz: game.stopT, fi: sushi.stopIn, lf: sushi.life, ri: sushi.rise, sp: spooky.on ? Math.max(0.1, spooky.t) : 0, spr: spooky.row, fl: spooky.at, pk: pumpkins, tp: game.todayPk, T: game.roadT, day: game.day, score: game.score, state: game.state, coins: game.coins, today: game.today, death: game.lastDeath?.death, hero: game.lastDeath?.hero });
}
// Guest: follow the host's road clock, easing in small differences and jumping big ones.
let roadClock = { T: 0, at: 0 };
function guestRoadDt(dt) {
  // at most half a second past the host's last word: if their screen pauses (hidden, asleep), so does ours
  const target = roadClock.T + Math.min(0.5, (performance.now() - roadClock.at) / 1000);
  const ahead = target - (game.roadT + dt);
  if (ahead > 0.6) {   // fell well behind (a hidden tab): catch every lane up at once
    for (const lane of lanes.values()) catchUp(lane, ahead);
    game.roadT += ahead;
    return dt;
  }
  return Math.max(0, dt + clamp(ahead * 0.3, -dt * 0.5, dt * 0.5));
}

// ---------- the Jam Stage with friends on their own devices ----------
// The host lists the band for its guests (tellBand), and every few seconds says
// where the tune is (followTune) so their soundtrack plays the same bar. Notes and
// drum hits go to everyone: jn (a note, with its pitch, held until a matching
// note-off) and jd (a drum).
function tellBand() {
  if (GUEST) return;
  const list = [...(jam.open ? [{ k: 'h', n: 0, hero: heroId, drums: jam.drums, cane: !!jam.cane }] : []),
    ...bandOf().map(([slot, p]) => ({ k: 'p' + slot, n: slot, hero: p.hero, drums: !!p.drums, cane: !!p.cane }))];
  for (const [slot] of guests()) partySend(slot, { t: 'band', list: list.filter(b => b.k !== 'p' + slot) });
}
// How long a sound takes to reach this player's ears: the delay the browser reports, plus
// whatever more the rhythm offset has found (Bluetooth the browser doesn't know about).
const earLag = () => music ? clamp(music.lag(), 0, 0.5) + clamp(beatLag, 0, 0.35) : 0;
function applyBand(list) {   // guest: the rest of the band, as the host lists it
  const keys = new Set(list.map(b => b.k));
  for (const [k, pl] of [...jam.band]) {
    const b = list.find(o => o.k === k);
    if (keys.has(k) && b.hero === pl.hero) continue;
    if (pl.m) { jam.scene?.remove(pl.m.group); disposeHero(pl.m); }
    jam.band.delete(k);
  }
  for (const b of list) {
    const pl = jam.band.get(b.k) || { hero: b.hero, n: b.n, kick: 0, m: null, banjo: null };
    pl.drums = !!b.drums;
    pl.cane = !!b.cane;
    showInstrument(pl.banjo, !pl.drums, pl.cane);
    jam.band.set(b.k, pl);
  }
  layoutStage();
  syncStage();
  if (jam.band.size && !jam.open && !jam.hinted) { jam.hinted = true; bettySays(t('guest.jamHint')); }   // once: you can join them
}
function bandNote(m) {   // guest: someone else's note
  const id = 'n' + m.k + ':' + m.by;
  letGo(id);
  if (!m.on) return;
  sfx.ensure();
  stageKick(m.k);
  const f = +m.f;
  if (m.hero !== 'organ' || !m.hold) sfx.voice(m.hero, f, true);   // a held organ note is all in the hold
  if (m.hold) { const release = sfx.hold(m.hero, f, clamp(+m.sus || 0, 0, 1)); if (release) jam.held.set(id, release); }
  const pl = jam.band.get(m.k);
  if (pl) pl.kick = 1;
  floatNote(m.hero === 'cane' ? CANE_PAD : HEROES.find(h => h.id === m.hero)?.pad || '#fff', pl?.m?.group.position.x);
}
function bandDrum(m) {
  const d = clamp(m.d | 0, 0, 7), pl = jam.band.get(m.k);
  sfx.ensure();
  stageKick(m.k);
  sfx.drum(d);
  jam.boom = 1;
  if (pl) pl.kick = 1;
  floatNote(DRUM_COLORS[d], pl?.m?.group.position.x);
}
// Guest: keep our tune with the host's, wherever we each are in the game. Every couple of
// seconds we ask where theirs is and time the round trip: a quick trip means an accurate
// answer, and half of it is how old that answer was. Each side's own speaker delay is
// allowed for, so the two tunes meet in the air, which matters when you're sitting side by side.
const tuneSync = { trips: [], off: 0, drift: 0 };
function syncTune() { if (music) guestNet.send({ t: 'syn', a: performance.now() }); }
function followTune(m) {
  if (!music) return;
  const trip = Math.max(0, (performance.now() - m.a) / 1000), trips = tuneSync.trips;
  trips.push(trip);
  if (trips.length > 8) trips.shift();
  if (trip > Math.min(...trips) + 0.015) return;   // a slow trip: can't tell how old this one is
  const want = (((+m.pos + trip / 2 + earLag() - (+m.lag || 0)) % LOOP_S) + LOOP_S) % LOOP_S;
  let off = want - music.position();
  if (off > LOOP_S / 2) off -= LOOP_S;
  if (off < -LOOP_S / 2) off += LOOP_S;
  tuneSync.off = off;
  tuneSync.drift = Math.abs(off) > 0.025 ? tuneSync.drift + 1 : 0;
  if (Math.abs(off) > 0.2 || tuneSync.drift >= 2) { music.seek(want); tuneSync.drift = 0; }   // twice in a row, so one odd reading doesn't make it skip
}
// ---------- player colours ----------
// The host is player 1 (red); everyone else takes the first colour free when they
// join: blue, yellow, green, then purple.
function colorOf(slot) { return slot ? party.players.get(slot)?.col ?? Math.min(slot, 4) : 0; }
function freeColor(slot) {
  const used = new Set([...party.players].filter(([s, p]) => s !== slot && p.hero).map(([, p]) => p.col));
  for (let c = 1; c < MARK_COLORS.length; c++) if (!used.has(c)) return c;
  return MARK_COLORS.length - 1;
}

// ---------- local co-op: more players on this screen ----------
// Extra controllers (press Start or A on one to join) and a keyboard player (the
// arrow keys, while the host keeps WASD) play right here as players of their own:
// a hopper on the farm, on the road (split screen with two) and on the Jam Stage.
// They sit in slots after the phones' (5-8) and play through the very messages a
// phone sends, so everything a phone can do, they can.
const LOCAL_SLOTS = [5, 6, 7, 8];
const localPlayers = () => [...party.players].filter(([, p]) => p.local);
const keysPlayer = () => localPlayers().find(([, p]) => p.local.keys)?.[0];
function addLocal(local) {
  if (GUEST) return null;
  const slot = LOCAL_SLOTS.find(s => !party.players.has(s));
  if (!slot) return null;
  const busy = new Set([heroId, ...[...party.players.values()].map(p => p.hero)]);   // a hopper nobody's playing, if there is one
  const hero = ownedHeroes().map(h => h.id).find(id => !busy.has(id)) || heroId;
  party.players.set(slot, { hero: null, kick: 0, local });
  assign(slot, hero);
  sfx.ensure();
  sfx.place();
  return slot;
}
function nextLocalHero(slot) {
  const pl = party.players.get(slot), ids = ownedHeroes().map(h => h.id);
  if (pl) assign(slot, ids[(ids.indexOf(pl.hero) + 1) % ids.length]);
}
const localPads = new Map();   // gamepad index -> { prev, stick, slot }
function pollLocalPads(list) {
  for (const gp of list) {
    const st = localPads.get(gp.index) || { prev: [], stick: null, slot: null };
    localPads.set(gp.index, st);
    const down = gp.buttons.map(b => b.pressed), prev = st.prev;
    st.prev = down;
    const pressed = i => down[i] && !prev[i], released = i => !down[i] && prev[i];
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, mag = Math.hypot(ax, ay);
    const stick = mag > 0.55 ? (Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up')) : mag > 0.3 ? st.stick : null;
    const flick = stick && stick !== st.stick ? stick : null;
    st.stick = stick;
    const dir = pressed(12) ? 'up' : pressed(13) ? 'down' : pressed(14) ? 'left' : pressed(15) ? 'right' : flick;
    if (st.slot && !party.players.get(st.slot)?.local) st.slot = null;   // removed from the menu
    if (!st.slot) {   // Start or A: join in
      if ((pressed(9) || pressed(0)) && !jam.open && ['farm', 'title', 'play'].includes(game.state)) { st.slot = addLocal({ pad: gp.index }); renderParty(); }
      continue;
    }
    const slot = st.slot, pl = party.players.get(slot), send = m => onPlayer(slot, m);
    if (jam.open) {   // the six buttons play the row the d-pad picked; left/right shift the octave
      if (dir === 'up' || dir === 'down') pl.row = clamp((pl.row ?? 1) + (dir === 'down' ? 1 : -1), 0, JAM_ROWS - 1);
      if (dir === 'left' || dir === 'right') send({ t: 'oct', v: clamp(pl.oct + (dir === 'right' ? 1 : -1), -1, 1) });
      if (pressed(8) && caneOwned()) send({ t: 'mode', cane: !pl.cane });   // Select: the Candy Cane Guitar, or back to their own
      padBtns().forEach((b, col) => {
        if (pressed(b)) { st[b] = pl.row ?? 1; send({ t: 'note', r: st[b], c: col, on: true }); }
        if (released(b)) send({ t: 'note', r: st[b] ?? 1, c: col, on: false });
      });
      continue;
    }
    if (game.picking) continue;
    const fk = 'p' + slot, lf = fishers.get(fk);
    if (lf) {   // fishing: A casts and reels, B or X stops
      if (pressed(0)) fishPress(lf, true);
      if (released(0)) fishPress(lf, false);
      if (pressed(1) || pressed(2)) stopFish(fk);
      continue;
    }
    if (game.state === 'farm' && pressed(2)) { nearUse(walkerOf(fk), true)?.use(); continue; }   // X: use what's nearby
    if (game.where === 'road' && pressed(2) && pl.road) { dash(pl.road); continue; }           // X: the Zoom Roll's dash
    if (dir) send({ t: 'hop', dx: DIRS[dir][0], dr: DIRS[dir][1] });
    if (released(0)) send({ t: 'hop', dx: 0, dr: 1 });   // A, like a tap: hop forward
    if (game.state === 'farm') {
      if (pressed(3)) nextLocalHero(slot);                   // Y: the next hopper
      if (pressed(8)) { dropPlayer(slot); renderParty(); }    // Back / Select: leave
    }
  }
}

// ---------- guests: friends playing the game on their own device ----------
const guests = () => [...party.players.entries()].filter(([, p]) => p.guest);
function toGuests(obj, except) { for (const [slot] of guests()) if (slot !== except) partySend(slot, obj); }
function farmSnap(slot) {   // the farm's settings, which hopper they're playing, and where everyone is
  const keys = {};
  for (const k of FARM_KEYS) { const v = store.get(k, null); if (v !== null) keys[k] = v; }
  keys['bl-hero'] = party.players.get(slot)?.hero || 'betty';
  if (supporter) keys['bl-owned'] = [...new Set([...(keys['bl-owned'] || []), ...SUP_HEROES])];   // a supporter's own hoppers live here too
  keys['bl-song'] = keys['bl-song-winter'] = songStyle();
  return { keys, me: 'p' + slot, walkers: farm.walkers ? crewList() : [] };
}
const anyHero = id => HEROES.some(h => h.id === id);
let farmTimer = null;
if (!GUEST) onFarmSave = () => {   // bought, built or moved something: guests get the new farm
  clearTimeout(farmTimer);
  farmTimer = setTimeout(() => { for (const [slot] of guests()) partySend(slot, { t: 'farm', farm: farmSnap(slot) }); }, 400);
};
function assign(slot, hero) {
  const old = party.players.get(slot);
  if (old?.m) { jam.scene?.remove(old.m.group); disposeHero(old.m); }
  const pl = { hero, oct: 0, sus: 0.35, drums: false, kick: 0, m: null, banjo: null, stage: !!old?.stage, eat: old?.eat || null, guest: !!old?.guest, local: old?.local || null, col: old?.col ?? freeColor(slot), sup: !!old?.sup };
  party.players.set(slot, pl);
  if (!pl.guest) questAdd('visit');   // they came over in person: same screen, or a phone
  if (old?.road) dropFromRoad(old);
  partySend(slot, { t: 'joined', hero, pad: HEROES.find(h => h.id === hero).pad, drums: ownedDecor.has('drums'), cane: caneOwned(), mark: MARK_CSS[pl.col] });
  partySend(slot, { t: 'view', v: currentView(), score: game.score });
  if (game.where === 'road' && (game.state === 'title' || game.state === 'play')) addToRoad(slot, pl);
  lobbyAll();
  layoutStage();
  renderParty();
  syncPlayerWalkers();
  tellBand();
  syncStage();
}
function addPlayerModel(pl) {
  pl.m = HEROES.find(h => h.id === pl.hero).build();
  pl.banjo = holdInstrument(pl.m);
  showInstrument(pl.banjo, !pl.drums, pl.cane);
  jam.scene.add(pl.m.group);
}
function dropPlayer(slot) {
  stopFish('p' + slot);
  closePeer(slot);
  const pl = party.players.get(slot);
  if (!pl) return;
  if (pl.eat) { sushiStock[pl.eat] = (sushiStock[pl.eat] || 0) + 1; store.set(SUSHI_KEY, sushiStock); }   // back on the plate
  for (const key of [...jam.held.keys()]) if (key.startsWith('r' + slot + '-')) letGo(key);
  if (pl.m) { jam.scene?.remove(pl.m.group); disposeHero(pl.m); }
  dropFromRoad(pl);
  party.players.delete(slot);
  lobbyAll();
  layoutStage();
  renderParty();
  syncPlayerWalkers();
  tellBand();
  syncStage();
}
// Everyone squeezes onto the stage: the first in the middle of the front row, others either
// side, a second row behind once there are too many, and all a little smaller the more there are.
function stageSeats(n) {
  const front = n < 4 ? n : Math.ceil((n + 1) / 2), size = n < 2 ? 1 : n < 4 ? 0.82 : n < 7 ? 0.68 : 0.56;
  const gap = Math.min(0.72, 1.8 / Math.max(1, front - 1));
  const row = (count, spots, z) => {   // spots across the stage, filled from the middle outwards
    const mid = (spots - 1) / 2, seats = Array.from({ length: spots }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    return seats.slice(0, count).map(s => [(s - mid) * gap, z]);
  };
  return { size, at: [...row(front, front, 0.42), ...row(n - front, front - 1, 0.02)] };   // the back row looks out through the gaps in the front row
}
// Who's up on the stage, in the same order on every screen.
function stageCrew() {
  if (GUEST) {
    const list = [...jam.band].map(([k, pl]) => [pl.n, k === 'h' ? farm.walkers.find(w => w.isHost) : walkerOf(k)]);
    if (jam.open && guestKey) list.push([+guestKey.slice(1), walkerOf(guestKey)]);
    return list.sort((a, b) => a[0] - b[0]).map(e => e[1]).filter(Boolean);
  }
  const friends = bandOf().sort((a, b) => bandN(a) - bandN(b)).map(([slot]) => walkerOf('p' + slot));
  return [jam.open && walkerOf(heroId), ...friends].filter(Boolean);
}
// On the farm, each player's hopper jumps up onto the stage and plays while they're jamming,
// and jumps back down to the grass when they leave.
function syncStage() {
  if (!farm.walkers || !farm.pieces?.stage) return;
  const crew = stageCrew(), { size, at } = stageSeats(crew.length);
  for (const w of farm.walkers) if (w.band && !crew.includes(w)) {
    const [x, z] = stageAt(w.band.lx * 0.5, 1.7);
    showInstrument(w.banjo, false);
    w.banjo.userData.cane?.removeFromParent();
    w.m.inner.remove(w.banjo);
    w.m.group.scale.setScalar(1);
    w.band = w.show = w.banjo = null;
    w.wait = rand(0.8, 2.5);
    landLeap(w, x, z, 0.35, 0);
  }
  crew.forEach((w, i) => {
    const [lx, lz] = at[i], [x, z] = stageAt(lx, lz), was = w.band;
    if (w.banjo) showInstrument(w.banjo, true, withCane(w));
    if (was?.lx === lx && was?.lz === lz) { w.m.group.scale.setScalar(size); return; }
    if (!was) {
      if (w.sit) standUp(w);
      w.goal = w.queued = null;
      w.banjo = holdInstrument(w.m);
      showInstrument(w.banjo, true, withCane(w));
      w.show = { role: 'perform', lx, lz, st: 'on', beat: -1, ph: 0, x, z };
    }
    w.band = { lx, lz };
    w.show.lx = lx; w.show.lz = lz;
    w.m.group.scale.setScalar(size);
    landLeap(w, x, z, 0.35, stageY());
  });
}
function withCane(w) {   // is this one up on the stage playing the Candy Cane Guitar?
  if (w.key === myKey()) return !!jam.cane;
  if (!GUEST) return !!party.players.get(+w.key.slice(1))?.cane;
  return !!jam.band.get(w.isHost ? 'h' : w.key)?.cane;
}
function stageKick(key) {   // a note from someone up on the stage: on the farm, their hopper gives a little jump
  if (jam.open) return;
  const w = key === 'h' ? (GUEST ? farm.walkers.find(o => o.isHost) : walkerOf(heroId)) : walkerOf(key);
  if (w?.band) w.hop = 0.3;
}
function layoutStage() {
  if (!jam.scene || !jam.model) return;
  for (const [, pl] of party.players) if (pl.m && !onStage(pl)) { jam.scene.remove(pl.m.group); disposeHero(pl.m); pl.m = pl.banjo = null; }   // left the stage
  for (const [, pl] of bandOf()) if (pl.hero && !pl.m) addPlayerModel(pl);
  const cast = [jam.model, ...bandOf().sort((a, b) => bandN(a) - bandN(b)).map(e => e[1].m).filter(Boolean)];
  const { size, at } = stageSeats(cast.length);
  cast.forEach((m, i) => {
    m.group.position.set(at[i][0], 0, at[i][1]);
    m.group.scale.setScalar(size);
  });
}
function floatNote(color, x = 0) {
  if (!jam.open) return;
  const note = document.createElement('span');
  note.className = 'jamNote';
  note.textContent = pick(['♪', '♫', '♩', '♬']);
  note.style.color = color;
  const box = $('jam').querySelector('.jamStage'), at = jam.scene.localToWorld(new THREE.Vector3(x, 0.6, 0.3)).project(camera);   // from over whoever played it
  note.style.left = clamp(((at.x + 1) / 2 * window.innerWidth - box.offsetLeft) / box.offsetWidth * 100 + (Math.random() - 0.5) * 8, 4, 92) + '%';
  $('jamNotes').append(note);
  setTimeout(() => note.remove(), 1400);
}
// The QR panel and the row of friends on stage.
let qrLib = null;
function loadQr() {
  return qrLib ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/qrcode.js';
    s.onload = () => resolve(window.qrcode);
    s.onerror = () => { qrLib = null; reject(); };
    document.head.append(s);
  });
}
let qrFor = '';
function renderParty() {
  const list = [...party.players.entries()].filter(([, p]) => p.hero).sort((a, b) => a[1].col - b[1].col);
  const chip = ([slot, p]) => {
    const path = p.local ? 'screen' : peers.get(slot)?.path || 'relay';
    const how = p.local?.keys ? ' ⌨' : p.local ? ' 🎮' : '';
    return `<span class="partyChip" style="--c:${HEROES.find(h => h.id === p.hero).pad}"><b style="background:${MARK_CSS[p.col]}">${p.col + 1}</b>${heroName(p.hero)}${p.sup ? HEART_SVG : ''}${how}<i class="path ${path}">${t('party.' + path)}</i></span>`;
  };
  $('partyChips').innerHTML = list.map(chip).join('');
  const far = list.filter(([, p]) => !p.local), here = list.filter(([, p]) => p.local);
  $('partyList').innerHTML = far.length ? far.map(chip).join('') : '<span class="partyNone"></span>';
  // Players on this screen: tap to change hopper, ✕ to leave.
  $('partyLocal').innerHTML = here.map(([slot, p]) => `<button class="localChip" data-slot="${slot}">${chip([slot, p])}<span class="x" data-x="${slot}" aria-label="${t('party.leave')}">✕</span></button>`).join('');
  $('partyKeys').hidden = !!keysPlayer() || here.length >= LOCAL_SLOTS.length;
  const none = $('partyList').querySelector('.partyNone');
  if (none) none.textContent = t('party.none');
  $('partyBtn').classList.toggle('live', party.on);
  $('partyCount').textContent = list.length ? list.length : '';
  $('phonesBtn').classList.toggle('live', list.length > 0);
  $('phonesCount').textContent = list.length ? list.length : '';
  if (!party.on || !partyOpen()) return;
  const link = partyLink();
  if (qrFor !== link) {
    qrFor = link;
    $('partyQr').innerHTML = '';
    loadQr().then(qrcode => {
      if (qrFor !== link) return;
      const qr = qrcode(0, 'M');
      qr.addData(link);
      qr.make();
      $('partyQr').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
    }).catch(() => { $('partyQr').textContent = link; });
  }
  $('partyStatus').textContent = party.ws?.readyState === 1 ? '' : t('remote.connecting');
  $('partyCode').textContent = roomCode(party.room) ? showCode(roomCode(party.room)) : '';
}
function openParty() {
  if (GUEST) return;
  partyStart();
  $('party').hidden = false;
  game.picking = true;
  renderParty();
}
function closeParty() {
  $('party').hidden = true;
  game.picking = jam.open || anyPanel();
}
$('phonesBtn').addEventListener('click', () => { sfx.ensure(); if (game.state === 'farm') openParty(); });
$('partyBtn').addEventListener('click', () => { sfx.ensure(); openParty(); });
$('partyDone').addEventListener('click', closeParty);
$('party').addEventListener('click', e => { if (e.target.id === 'party') closeParty(); });   // a tap off the menu closes it
$('partyKeys').addEventListener('click', () => { addLocal({ keys: true }); renderParty(); });
$('partyLocal').addEventListener('click', e => {
  const x = e.target.closest('[data-x]'), b = e.target.closest('[data-slot]');
  if (x) { dropPlayer(+x.dataset.x); renderParty(); }
  else if (b) nextLocalHero(+b.dataset.slot);
});
$('partyStop').addEventListener('click', () => { partyStop(); closeParty(); });
// Join a friend's farm by its code: this game reopens as their guest.
$('joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = readCode($('joinCode').value);
  if (!code) { $('joinNote').textContent = t('party.badCode'); sfx.bump(); return; }
  if (codeRoom(code) === party.room) { $('joinNote').textContent = t('party.badCode'); sfx.bump(); return; }   // that's this farm
  partyStop();
  location.hash = 'join=' + codeRoom(code);
  location.reload();
});
$('joinCode').addEventListener('input', () => { $('joinNote').textContent = ''; });
$('homeBtn').addEventListener('click', goHome);
if (GUEST && signedIn()) document.body.classList.add('canGoHome');
// A friend who opened the invite in Safari on an iPhone or iPad, where links don't
// open the Home Screen app: tell them the code, in case they'd rather play there.
if (GUEST && roomCode(GUEST) && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone) {
  const note = $('homeNote'), code = showCode(roomCode(GUEST));
  const [before, after] = t('party.homeNote').split('{code}');
  note.querySelector('span').replaceChildren(before, Object.assign(document.createElement('b'), { textContent: code }), after ?? '');
  note.hidden = false;
  $('homeNoteX').addEventListener('click', () => { note.hidden = true; });
}
$('partyCodeCopy').addEventListener('click', () => {   // just the code, for a friend who knows where to type it
  const b = $('partyCodeCopy');
  navigator.clipboard?.writeText($('partyCode').textContent).then(() => { b.textContent = t('party.copied'); setTimeout(() => { b.textContent = t('party.copyCode'); }, 1500); }).catch(() => {});
});
$('partyCopy').addEventListener('click', () => {
  navigator.clipboard?.writeText(inviteLink()).then(() => { $('partyCopy').textContent = t('party.copied'); setTimeout(() => { $('partyCopy').textContent = t('party.copy'); }, 1500); }).catch(() => {});
});
// "Send invite": a link that opens the whole game on the friend's own device, on
// this farm (see guest.js), through the share sheet (Messages, WhatsApp...) or copied.
const inviteLink = () => new URL('./', location.href).href.split('#')[0].replace(/\?.*$/, '') + '#join=' + party.room + (DEBUG && RELAY !== window.FARMHOP_RELAY_URL ? '&relay=' + encodeURIComponent(RELAY) : '');
$('partyInvite').addEventListener('click', async () => {
  sfx.ensure();
  const url = inviteLink();
  if (navigator.share) {
    const code = roomCode(party.room), text = t('party.inviteText') + (code ? ' ' + t('party.codeLine', { code: showCode(code) }) : '');
    try { await navigator.share({ title: "Betty Lou's Farm Hop", text, url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  navigator.clipboard?.writeText(url).then(() => {
    $('partyInvite').textContent = t('party.inviteCopied');
    setTimeout(() => { $('partyInvite').textContent = t('party.invite'); }, 1800);
  }).catch(() => {});
});
if (RELAY && !GUEST) try { if (sessionStorage.getItem('bl-party-room')) partyStart(); } catch {}   // a reload mid-jam picks the phones back up

// ---------- Google account: cloud saves ----------
// Signed in, everything this device saves (the farm, sunflowers, hoppers, the Fish
// Book, Hop Supporter, settings) is copied to the player's Google account, and comes
// down again on another device. See account/tuko-account.js; the farm saves on the
// device first, as always.
const DEVICE_ONLY = ['bl-gfx-auto', 'bl-beat-lag', 'bl-beat-auto', 'bl-fishcam', 'bl-lat-nudge'];   // measured on this device: not worth carrying over
const savedKeys = () => Object.keys(localStorage).filter(k => k.startsWith('bl-') && !DEVICE_ONLY.includes(k));
const account = window.TUKO_FIREBASE && !GUEST ? createAccount({
  app: 'farmhop',
  config: window.TUKO_FIREBASE,
  read: () => Object.fromEntries(savedKeys().map(k => [k, localStorage.getItem(k)])),
  write: data => {   // the account's farm replaces this device's: start again on it
    for (const k of savedKeys()) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(data)) if (k.startsWith('bl-') && typeof v === 'string') localStorage.setItem(k, v);
    location.reload();
  },
  fresh: data => !['bl-coins', 'bl-top', 'bl-owned', 'bl-pond', 'bl-fish', 'bl-bag', 'bl-supporter', 'bl-bunk', 'bl-stage'].some(k => k in data),
}) : null;
if (account) onLocalSave = () => account.changed();
if (account) account.on(() => { if (lounge.on) lookUpTable(); });   // the Game Lounge's card: signed in (or out) while at the table
function farmSummary(data) {   // "12 sunflowers · 3 hoppers · pond level 4 · best 57"
  const v = (k, d) => { try { return JSON.parse(data[k]) ?? d; } catch { return d; } };
  return t('acct.sum', { coins: v('bl-coins', 0), hoppers: 1 + v('bl-owned', []).length, pond: v('bl-pond', 0), top: v('bl-top', 0), fish: Object.keys(v('bl-fish', {})).length });
}
const pickOpen = () => $('acctPick').classList.contains('show');
let pickShown = false;   // asked once per conflict; after that, from Settings
function renderAccount() {
  if (!account) { $('acctRow').hidden = true; return; }
  const s = account.state, u = s.user;
  $('acctRow').hidden = false;
  $('acctOut').hidden = !!u || !s.ready;
  if (!u) account.prepare();   // the sign-in button is showing: get Firebase ready for the tap
  $('acctIn').hidden = !u;
  if (!u) return;
  $('acctPic').src = u.photo || 'icon-192.png';
  $('acctName').textContent = u.name;
  $('acctEmail').textContent = u.email;
  $('acctStatus').textContent = s.status === 'saved' ? t('acct.saved', { time: new Date(s.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })
    : t('acct.' + ({ syncing: 'saving', error: 'error', conflict: 'conflict' }[s.status] || 'saving'));
  $('acctPickBtn').hidden = s.status !== 'conflict';
}
function openPick() {
  const c = account.state.conflict;
  if (!c) return;
  $('pickDeviceSum').textContent = farmSummary(c.device);
  $('pickAccountSum').textContent = farmSummary(c.account);
  closeSettings();
  $('acctPick').classList.add('show');
  game.picking = true;
}
function closePick() {
  $('acctPick').classList.remove('show');
  game.picking = anyPanel();
}
function accountError(e) {
  console.warn(e);
  const s = $('acctStatus');
  if (s) s.textContent = t('acct.error');
}
if (account) {
  account.on(s => {
    if ($('settings').classList.contains('show')) renderAccount();   // (Settings is set up further down)
    if ($('support').classList.contains('show')) refreshSupport();   // signed in from the supporter panel: on to paying
    if (s.status !== 'conflict') pickShown = false;
    else if (!pickShown && game.where === 'farm' && !anyPanel()) { pickShown = true; openPick(); }   // ask straight away, once
  });
  $('acctSignIn').addEventListener('click', () => { sfx.ensure(); account.signIn().catch(accountError); });
  $('supSignIn').addEventListener('click', () => { sfx.ensure(); account.signIn().catch(e => { console.warn(e); $('supGateNote').textContent = t('acct.error'); }); });
  $('acctOutBtn').addEventListener('click', () => account.signOut().then(renderAccount));
  $('acctPickBtn').addEventListener('click', openPick);
  $('acctDel').addEventListener('click', async () => {
    if (!confirm(t('acct.deleteSure'))) return;
    try { await account.deleteSave(); renderAccount(); } catch (e) { accountError(e); }
  });
  $('pickDevice').addEventListener('click', () => { closePick(); account.keep('device'); });
  $('pickAccount').addEventListener('click', () => { closePick(); account.keep('account'); });
  $('pickClose').addEventListener('click', closePick);
  $('acctPick').addEventListener('click', e => { if (e.target.id === 'acctPick') closePick(); });
}

// ---------- settings (from the farm only) ----------
// Language, music and effects volume, the road's view angle, and the art style.
// With a controller or arrow keys: up/down picks a row, left/right changes it.
const settingsOpen = () => $('settings').classList.contains('show');
const SET_ROWS = [...(account ? ['acct'] : []), ...(SUPPORT_URL ? ['sup'] : []), 'lang', 'music', 'fx', 'timing', 'coop', 'hand', 'gfx'];   // in the order they're shown
const GFX_CHOICES = ['auto', ...Q_LEVELS];
let setFocus = 0;
function segment(el, labels, current, pick, icons) {
  el.innerHTML = '';
  labels.forEach((label, i) => {
    const b = document.createElement('button');
    b.className = 'segBtn';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(i === current));
    b.innerHTML = (icons ? icons[i] : '') + '<span></span>';
    b.querySelector('span').textContent = label;
    b.addEventListener('click', () => { sfx.ensure(); pick(i); });
    el.append(b);
  });
}
function setVolSlider(id, v) {
  const el = $(id);
  el.value = Math.round(v * 100);
  el.style.setProperty('--fill', el.value + '%');
}
function renderSettings() {
  segment($('segLang'), LANGS.map(l => l.label), LANGS.findIndex(l => l.id === lang), i => setLang(LANGS[i].id));
  segment($('segCoop'), t('coopScreens'), splitPref ? 1 : 0, i => setSplit(!!i));
  segment($('segHand'), t('lat.offOn'), lefty ? 1 : 0, i => setLefty(!!i));
  $('coopNote').textContent = t('coopNote');
  const gi = GFX_CHOICES.indexOf(gfx);
  segment($('segGfx'), t('gfxs'), gi, i => setGfx(GFX_CHOICES[i]));
  $('gfxNote').textContent = t('gfxNotes.' + gi, { level: t('gfxs')[GFX_CHOICES.indexOf(autoQ.level)] });
  const v = sfx.volumes;
  setVolSlider('volMusic', v.music);
  setVolSlider('volFx', v.fx);
  renderLatency();
  renderAccount();
  $('supRow').hidden = !SUPPORT_URL;
  $('supBtn').hidden = supporter;
  $('supHave').hidden = !supporter;
  $('songRow').hidden = !!GUEST;   // on a friend's farm, the farm's song is theirs to pick
  if (!GUEST) segment($('segSong'), songList().map(songName), songList().indexOf(songStyle()), i => setSong(songList()[i]));
  const nav = document.body.classList.contains('pad') || document.body.classList.contains('keys');
  document.querySelectorAll('.setRow').forEach(r => r.classList.toggle('focus', nav && r.dataset.row === SET_ROWS[setFocus]));
}
function setLang(id) {
  lang = id;
  store.set('bl-lang', id);
  applyLang();
}
function setGfx(name) {
  gfx = name;
  store.set('bl-gfx', name);
  Object.assign(autoQ, { dts: [], calm: 0, tried: false, noUp: false });
  applyQuality();
  renderSettings();
}
// Left-handed mode: the farm, decorate and fishing buttons on the left instead of the right.
let lefty = store.get('bl-lefty', false);
document.body.classList.toggle('lefty', lefty);
function setLefty(on) {
  lefty = on;
  store.set('bl-lefty', on);
  document.body.classList.toggle('lefty', on);
  renderSettings();
}
function setSplit(on) {
  splitPref = on;
  store.set('bl-split', on);
  renderSettings();
}
// Put every visible word into the chosen language.
function applyLang() {
  document.documentElement.lang = (LANGS.find(l => l.id === lang) || LANGS[0]).html;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.querySelectorAll('#heroGrid .heroCard, #bunkGrid .heroCard').forEach(c => { c.querySelector('.heroName').textContent = heroName(c.dataset.id); });
  showKeyBtn();
  drawNotice();
  if (eventOpen()) refreshEvent();
  if (questsOpen()) refreshQuests();
  if (rewardsOpen()) refreshRewards();
  hud();
  setHint();
  if (pondOpen()) refreshPond();
  if (bunkOpen()) refreshBunk();
  if (buildsOpen()) refreshBuilds();
  if (bookOpen()) refreshBook();
  if (masteryOpen()) refreshMastery();
  if (bagOpen() && !asking()) refreshBag();
  if (landOpen()) refreshLand();
  if (shopOpen()) refreshShop();
  if (stageOpen()) refreshStage();
  if (settingsOpen()) { renderSettings(); if (setTab === 'upd') renderUpdates(); }
}
// Settings has two tabs: the settings, and Updates (the developer log in updates.js),
// in the player's language. Tab, Q / E or LB / RB switch tabs; on Updates the arrows scroll.
let setTab = 'set';
function setSettingsTab(tab) {
  setTab = tab;
  document.querySelector('.setPanel').classList.toggle('upd', tab === 'upd');
  for (const [id, on] of [['tabSet', tab === 'set'], ['tabUpd', tab === 'upd']]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-selected', String(on));
  }
  if (tab === 'upd') renderUpdates();
  document.querySelector('.setPanel .panelBody').scrollTop = 0;
}
function renderUpdates() {
  const html = (LANGS.find(l => l.id === lang) || LANGS[0]).html;
  $('updList').replaceChildren(...UPDATES.map(u => {
    const tr = u[lang] || u, day = document.createElement('article'), when = document.createElement('time');
    day.className = 'updDay';
    when.dateTime = u.date;
    when.textContent = new Date(u.date + 'T12:00:00').toLocaleDateString(html, { year: 'numeric', month: 'long', day: 'numeric' });
    const h = document.createElement('h3'), ul = document.createElement('ul');
    h.textContent = tr.title || u.title;
    for (const n of tr.notes || u.notes) { const li = document.createElement('li'); li.textContent = n; ul.append(li); }
    day.append(when, h, ul);
    return day;
  }));
}
$('tabSet').addEventListener('click', () => setSettingsTab('set'));
$('tabUpd').addEventListener('click', () => setSettingsTab('upd'));
function openSettings() {
  if (game.state !== 'farm') return;
  closeHeroes();
  closePond();
  closeBunk();
  setFocus = 0;
  setSettingsTab('set');
  renderSettings();
  $('settings').classList.add('show');
  game.picking = true;
}
function closeSettings() {
  $('settings').classList.remove('show');
  game.picking = anyPanel();
}
function settingsNav(dir) {
  if (dir === 'up' || dir === 'down') {
    setFocus = (setFocus + (dir === 'down' ? 1 : -1) + SET_ROWS.length) % SET_ROWS.length;
    renderSettings();
    return;
  }
  const d = dir === 'right' ? 1 : -1, row = SET_ROWS[setFocus];
  if (row === 'lang') setLang(LANGS[(LANGS.findIndex(l => l.id === lang) + d + LANGS.length) % LANGS.length].id);
  else if (row === 'music' || row === 'fx') {
    sfx.setVolume(row, clamp(Math.round((sfx.volumes[row] + d * 0.1) * 10) / 10, 0, 1));
    if (row === 'fx') sfx.hop(heroId);
    renderSettings();
  } else if (row === 'timing') { setBeatLag(beatLag + d * 0.005); renderLatency(); }
  else if (row === 'coop') setSplit(!splitPref);
  else if (row === 'hand') setLefty(!lefty);
  else if (row === 'gfx') setGfx(GFX_CHOICES[(GFX_CHOICES.indexOf(gfx) + d + GFX_CHOICES.length) % GFX_CHOICES.length]);
  else if (row === 'acct') { if (!account.state.user) account.signIn().catch(accountError); }
  else if (row === 'sup') { if (!GUEST && (supporter || d < 0)) { const l = songList(); setSong(l[(l.indexOf(songStyle()) + d + l.length) % l.length]); } else if (!supporter) openSupport(); }   // (not a supporter yet: left changes the song, right is the way to become one)
}
for (const [id, which] of [['volMusic', 'music'], ['volFx', 'fx']]) {
  $(id).addEventListener('input', e => {
    sfx.ensure();
    sfx.setVolume(which, e.target.value / 100);
    e.target.style.setProperty('--fill', e.target.value + '%');
  });
}
$('volFx').addEventListener('change', () => sfx.hop(heroId));   // hear the new level

// ---------- rhythm latency ----------
// How far after the beat this player's taps land: a slider in milliseconds, the
// auto adjust switch, and the Latency Helper, a little tap-along that measures it.
const latMs = s => (s >= 0 ? '+' : '') + Math.round(s * 1000) + ' ms';
function renderLatency() {
  const el = $('latency');
  el.value = Math.round(beatLag * 1000);
  el.style.setProperty('--fill', ((beatLag + 0.1) / 0.45 * 100).toFixed(1) + '%');
  $('latVal').textContent = latMs(beatLag);
  segment($('segLatAuto'), t('lat.offOn'), beatAuto ? 1 : 0, i => { beatAuto = !!i; store.set('bl-beat-auto', beatAuto); renderLatency(); });
}
$('latency').addEventListener('input', e => { setBeatLag(e.target.value / 1000); renderLatency(); });
$('latHelp').addEventListener('click', () => { sfx.ensure(); openTap(); });

// The Latency Helper: your hopper hops on the beat, singing its own note, and you tap
// the big button each time it lands. Four beats to count in, then twelve to measure.
// The hops fall on the farm tune's own beats (the tune carries on softly underneath,
// and two beats a little apart pull the ear off), each sound set on the audio clock to
// reach the ears right on its beat. Each tap is compared with that moment; the middle
// of those differences (leaving out any wild ones) is your latency.
const TAP_COUNT = 4, TAP_BEATS = 12;
const tapOpen = () => $('tapHelp').classList.contains('show');
const tap = { run: 0, beats: [], taps: [], timers: [], result: null };
const tapNow = () => performance.now() / 1000;
function outLag() {   // how long a sound takes to come out of the speakers
  return music ? clamp(music.lag(), 0, 0.5) : 0;
}
function tapReset() {
  for (const id of tap.timers) clearTimeout(id);
  Object.assign(tap, { run: tap.run + 1, beats: [], taps: [], timers: [], result: null });
  $('tapDots').innerHTML = Array.from({ length: TAP_BEATS }, () => '<i></i>').join('');
  $('tapCount').textContent = '';
  $('tapResult').textContent = '';
  $('tapUse').hidden = true;
  $('tapGo').hidden = false;
  $('tapSay').textContent = t('lat.say', { name: heroName(heroId) });
}
function openTap() {
  closeSettings();
  const i = HEROES.findIndex(h => h.id === heroId);
  $('tapHopper').src = shots.cards[Math.max(0, i)];
  tapReset();
  $('tapHelp').classList.add('show');
  game.picking = true;
  music?.setLevel(0.15);   // the farm tune steps back so the beat is easy to hear
}
function closeTap() {
  tapReset();
  $('tapHelp').classList.remove('show');
  music?.setLevel(1);
  game.picking = anyPanel();
}
function tapStart() {
  sfx.ensure();
  tapReset();
  const run = tap.run;
  $('tapGo').hidden = true;
  $('tapSay').textContent = t('lat.listen');
  const later = (at, fn) => tap.timers.push(setTimeout(() => { if (tap.run === run) fn(); }, Math.max(0, (at - tapNow()) * 1000)));
  // The first count-in beat: the tune's next beat that's at least 0.8 s away (when
  // it'll be heard, on the performance clock). Without the tune, just 0.8 s from now.
  const h = music?.heard();
  let first = h ? h.at + (BEAT - h.pos % BEAT) : tapNow() + 0.8;
  while (first - tapNow() < 0.8) first += BEAT;
  for (let k = 0; k < TAP_COUNT + TAP_BEATS; k++) {
    const heard = first + k * BEAT;
    tap.beats[k] = heard;
    // The hop takes off before the beat and lands on it (92% of the way through tapHop).
    later(heard - 0.32 * 0.92, () => {
      const img = $('tapHopper');
      img.classList.remove('hop'); void img.offsetWidth; img.classList.add('hop');
    });
    // A little ahead, set the sound going on the audio clock so it's heard right on the beat.
    later(heard - 0.6, () => sfx.hop(heroId, heard - tapNow() - outLag()));   // room for even Bluetooth's delay (up to half a second)
    later(heard, () => {
      if (k < TAP_COUNT) $('tapCount').textContent = t('lat.count')[k];
      else {
        $('tapCount').textContent = '';
        $('tapDots').children[k - TAP_COUNT].classList.add('on');
      }
    });
  }
  later(first + (TAP_COUNT + TAP_BEATS) * BEAT + 0.5, tapFinish);
}
function tapHit(at) {   // at: when the tap happened (seconds, performance clock)
  const pad = $('tapPad');
  pad.classList.remove('pop'); void pad.offsetWidth; pad.classList.add('pop');
  if (!tap.beats.length || tap.result) return;
  tap.taps.push(at);
  const near = tap.beats.filter(Boolean).reduce((b, x) => Math.abs(x - at) < Math.abs(b - at) ? x : b, Infinity);
  const d = at - near - beatLag;                         // against what's set now
  if (Math.abs(d) > 0.3) return;
  const word = document.createElement('b');
  word.className = 'tapWord ' + (Math.abs(d) < 0.04 ? 'good' : d < 0 ? 'early' : 'late');
  word.textContent = t(Math.abs(d) < 0.04 ? 'lat.good' : d < 0 ? 'lat.early' : 'lat.late');
  $('tapHelp').querySelector('.tapStage').append(word);
  setTimeout(() => word.remove(), 700);
}
function tapFinish() {
  const beats = tap.beats.slice(TAP_COUNT).filter(Boolean), offs = [];
  for (const at of tap.taps) {
    const near = beats.reduce((b, x) => Math.abs(x - at) < Math.abs(b - at) ? x : b, Infinity);
    if (Math.abs(at - near) < BEAT * 0.45) offs.push(at - near);
  }
  offs.sort((a, b) => a - b);
  const mid = offs[offs.length >> 1], keep = offs.filter(o => Math.abs(o - mid) < 0.09);
  $('tapCount').textContent = '';
  if (keep.length < 6) {   // too few taps on the beat to be sure
    $('tapSay').textContent = t('lat.retry');
    $('tapGo').hidden = false;
    $('tapGo').textContent = t('lat.again');
    return;
  }
  tap.result = clamp(keep.reduce((a, b) => a + b, 0) / keep.length, -0.1, 0.35);
  $('tapSay').textContent = t('lat.done');
  $('tapResult').textContent = t('lat.result', { ms: latMs(tap.result) });
  $('tapUse').hidden = false;
  $('tapGo').hidden = false;
  $('tapGo').textContent = t('lat.again');
  sfx.upgrade();
}
// Feeling off beat? When your taps keep landing near the notes but outside them (a
// reel's worth of them, twice), a little pop-up suggests the Latency Helper, your
// hopper hopping along in it. Once per visit; never again once you've tried the helper.
const NUDGE_KEY = 'bl-lat-nudge';
const nudge = { reels: 0, shown: false };
const nudgeOpen = () => $('latNudge').classList.contains('show');
function offBeat(f) {
  const g = f.g;
  if (f.key !== myKey() || nudge.shown || store.get(NUDGE_KEY, false)) return;
  if (g.off < Math.max(3, g.notes.length * 0.3)) return;
  if (++nudge.reels < 2) return;
  nudge.shown = true;
  setTimeout(openNudge, 1200);   // once the fish has got away (or come in)
}
function openNudge() {
  if (game.state !== 'farm' || anyPanel()) { nudge.shown = false; nudge.reels = 1; return; }   // busy: ask after the next off-beat reel
  const i = HEROES.findIndex(h => h.id === heroId);
  $('nudgeHopper').src = shots.cards[Math.max(0, i)];
  $('latNudge').classList.add('show');
  game.picking = true;
}
function closeNudge(later) {
  $('latNudge').classList.remove('show');
  game.picking = anyPanel();
  if (!later) return;
  const f = fishers.get(myKey());
  if (f) { f.msg = t('lat.laterSay'); f.msgT = 3.5; }
  else { bettySays(t('lat.laterSay')); tip.w = walkerOf(myKey()) || tip.w; }   // said by your own hopper, not Betty Lou
}
function startNudge() {
  store.set(NUDGE_KEY, true);
  closeNudge(false);
  openTap();
}
$('nudgeLater').addEventListener('click', () => closeNudge(true));
$('nudgeClose').addEventListener('click', () => closeNudge(true));
$('latNudge').addEventListener('click', e => { if (e.target.id === 'latNudge') closeNudge(true); });
$('nudgeGo').addEventListener('click', () => { sfx.ensure(); startNudge(); });
$('tapGo').addEventListener('click', tapStart);
$('tapUse').addEventListener('click', () => {
  if (tap.result == null) return;
  store.set(NUDGE_KEY, true);   // they know the helper now
  setBeatLag(tap.result);
  closeTap();
  openSettings();
});
$('tapPad').addEventListener('pointerdown', e => { e.preventDefault(); sfx.ensure(); tapHit(e.timeStamp / 1000); });
$('tapClose').addEventListener('click', closeTap);
$('tapHelp').addEventListener('click', e => { if (e.target.id === 'tapHelp') closeTap(); });
$('gear').addEventListener('click', () => { sfx.ensure(); openSettings(); });
// Full screen, where the browser allows it (iPhones only do it for videos, so no button there).
const page = document.documentElement;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
document.body.classList.toggle('noFull', !(page.requestFullscreen || page.webkitRequestFullscreen));
$('fullBtn').addEventListener('click', () => {
  sfx.ensure();
  const go = isFull() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (page.requestFullscreen || page.webkitRequestFullscreen).call(page);
  go?.catch?.(() => {});
});
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => $('fullBtn').classList.toggle('on', isFull()));
$('setClose').addEventListener('click', closeSettings);
$('settings').addEventListener('click', e => { if (e.target.id === 'settings') closeSettings(); });

// ---------- Buddy Quests and Buddy Tokens ----------
// Three new quests every day, all done with a Buddy: anyone playing alongside you, on the same
// screen, on a phone, or on their own device on your farm or you on theirs. Two come from the list, the same for everyone that day, as
// far as their farm has what they need, and the third is always a visit: going to a Buddy's farm, or one coming over to play in person. Each
// pays one Buddy Token, and quests are the only way to earn them. Quests and tokens are the
// player's own, so they count on a friend's farm too, and neither is one of the FARM_KEYS.
const QUESTS = { hop: 60, flowers: 30, fish: 3, sushi: 1, jam: 40, visit: 1 };   // how many it takes
const QUEST_PAY = {};   // Buddy Tokens a quest pays, where it's more than one
const questPay = id => QUEST_PAY[id] ?? 1;
const buddyHere = () => !!GUEST || [...party.players.values()].some(p => p.hero);
const buddyOnStage = () => GUEST ? jam.band.size > 0 : bandOf().length > 0;
const questsOpen = () => $('quests').classList.contains('show');
function questsToday() {
  const day = new Date().toLocaleDateString('en-CA');   // this player's own date: YYYY-MM-DD
  let q = store.get('bl-quests', null);
  if (q?.day === day && q.list.every(o => QUESTS[o.id])) return q;   // (a quest that's since been retired: today's are dealt again)
  const can = ['hop', 'flowers', farm.level >= 1 && 'fish', farm.sushiBuilt && 'sushi', farm.stageBuilt && 'jam'].filter(Boolean);
  const dice = seeded(+day.replace(/-/g, '')), two = [];
  while (two.length < 2) two.push(can.splice(Math.floor(dice() * can.length), 1)[0]);
  q = { day, list: [...two, 'visit'].map(id => ({ id, n: 0 })) };
  store.set('bl-quests', q);
  return q;
}
function questAdd(id) {
  const q = questsToday(), o = q.list.find(c => c.id === id);
  if (!o || o.n >= QUESTS[id]) return;
  o.n++;
  store.set('bl-quests', q);
  if (o.n === QUESTS[id]) {
    store.set('bl-buddy', store.get('bl-buddy', 0) + questPay(id));
    questToast(id);
  }
  markQuests();
}
// 'done'; 'need' (no swing yet) or 'short' (not enough tokens); nothing on a friend's farm or once it's done.
function buyPorch() {
  const n = store.get('bl-buddy', 0);
  if (GUEST || farm.porch) return;
  if (!ownedDecor.has('swing')) { sfx.bump(); return 'need'; }
  if (n < PORCH_COST) { sfx.bump(); return 'short'; }
  store.set('bl-buddy', n - PORCH_COST);
  store.set('bl-porch', true);
  farm.porch = true;
  for (const w of farm.walkers) if (w.sit) standUp(w);
  const sp = farm.pieces.swing;
  clearPiece(sp.group);
  sp.update = PIECES.swing.build(sp.group);
  sfx.upgrade();
  cheer(sp.x, sp.z);
  markQuests();
  return 'done';
}
// What to say about the porch swing: after trying to buy it (buyPorch's answer), or as it stands.
function porchSays(r) {
  if (r === 'short') return t('quests.porchShort', { n: PORCH_COST - store.get('bl-buddy', 0) });
  if (r) return t(r === 'need' ? 'quests.porchNeed' : 'quests.porchDone');
  return t(farm.porch ? 'quests.porchHave' : ownedDecor.has('swing') ? 'quests.porchSay' : 'quests.porchNeed');
}
// The porch swing's card, in Buddy Rewards and the Market: its price in Buddy Tokens, or a check.
function rewardCard(onTap) {
  const c = document.createElement('button');
  c.className = 'heroCard';
  c.dataset.id = 'porch';
  c.style.background = PIECES.swing.bg;
  c.innerHTML = `<img class="cutout" alt="" src="${shots.porch}"><span class="heroName"></span><i class="tag"></i>`;
  c.addEventListener('click', () => { sfx.ensure(); onTap(); });
  return c;
}
function paintPorch(c) {
  const name = t('quests.porch');
  c.classList.toggle('short', !farm.porch && (store.get('bl-buddy', 0) < PORCH_COST || !ownedDecor.has('swing')));
  c.querySelector('.heroName').textContent = name;
  const tag = c.querySelector('.tag');
  tag.className = 'tag ' + (farm.porch ? 'check' : 'cost');
  tag.innerHTML = farm.porch ? CHECK_SVG : BUDDY_SVG + `<span>${PORCH_COST}</span>`;
  c.setAttribute('aria-label', farm.porch ? t('aria.ownItem', { name }) : t('quests.porchBuy', { n: PORCH_COST }));
}
// From the Market: not enough tokens asks if they'd like to go and earn some.
function shopPorch() {
  if (farm.porch) { refreshShop(porchSays()); return; }
  const r = buyPorch();
  refreshShop(r === 'short' ? '' : porchSays(r));
  if (r === 'short') openBuddyAsk();
}
const buddyAskOpen = () => $('buddyAsk').classList.contains('show');
function openBuddyAsk() {
  const n = store.get('bl-buddy', 0);
  $('buddyAskN').textContent = n;
  $('buddyAskText').textContent = t('quests.askShort', { cost: PORCH_COST, n: PORCH_COST - n });
  $('buddyAsk').classList.add('show');
  game.picking = true;
}
function closeBuddyAsk() {
  $('buddyAsk').classList.remove('show');
  game.picking = anyPanel();
}
$('buddyAskNo').addEventListener('click', closeBuddyAsk);
$('buddyAskGo').addEventListener('click', () => { closeBuddyAsk(); closeShop(); openQuests(); });
$('buddyAsk').addEventListener('click', e => { if (e.target.id === 'buddyAsk') closeBuddyAsk(); });
// Buddy Rewards: all there is to trade Buddy Tokens for, opened from Buddy Quests (and back to it after).
const rewardGrid = $('rewardGrid'), rewardsOpen = () => $('rewards').classList.contains('show');
rewardGrid.append(rewardCard(() => refreshRewards(farm.porch ? porchSays() : porchSays(buyPorch()))));
function refreshRewards(msg) {
  $('rewardsN').textContent = store.get('bl-buddy', 0);
  for (const c of rewardGrid.children) paintPorch(c);
  $('rewardNote').textContent = msg ?? porchSays();
}
function openRewards() {
  if (GUEST) return;
  $('quests').classList.remove('show');
  refreshRewards();
  $('rewards').classList.add('show');
  game.picking = true;
}
function closeRewards() {
  $('rewards').classList.remove('show');
  game.picking = anyPanel();
  openQuests();
}
$('rewardsBtn').addEventListener('click', () => { sfx.ensure(); openRewards(); });
$('rewardsClose').addEventListener('click', closeRewards);
$('rewards').addEventListener('click', e => { if (e.target.id === 'rewards') closeRewards(); });
$('questInvite').addEventListener('click', () => { sfx.ensure(); closeQuests(); openParty(); });
function questToast(id) {
  const el = document.createElement('div');
  el.className = 'questToast pill';
  el.innerHTML = BUDDY_SVG + '<span></span>';
  el.querySelector('span').textContent = questPay(id) > 1 ? t('quests.earnedN', { n: questPay(id) }) : t('quests.earned');
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
  sfx.upgrade();
}
const BUDDY_SVG = $('questBtn').querySelector('svg').outerHTML;
function markQuests() {
  const left = questsToday().list.filter(o => o.n < QUESTS[o.id]).length;
  $('questCount').textContent = left || '';
  if (questsOpen()) refreshQuests();
  if (rewardsOpen()) refreshRewards();
}
function refreshQuests() {
  $('buddyN').textContent = store.get('bl-buddy', 0);
  $('questInvite').hidden = $('rewardsBtn').hidden = !!GUEST;   // (on a friend's farm: it's theirs to invite to, and to upgrade)
  $('questList').replaceChildren(...questsToday().list.map(({ id, n }) => {
    const goal = QUESTS[id], li = document.createElement('li');
    li.classList.toggle('done', n >= goal);
    li.innerHTML = `<span class="questName"></span><span class="questGain">${BUDDY_SVG}<b>${questPay(id)}</b></span><i class="questBar"><b></b><span class="questN"></span></i>`;
    li.querySelector('.questName').textContent = t('quests.' + id, { n: goal });
    li.querySelector('.questGain').setAttribute('aria-label', t('quests.gain', { n: questPay(id) }));
    if (n >= goal) li.querySelector('.questN').innerHTML = CHECK_SVG; else li.querySelector('.questN').textContent = n + '/' + goal;
    li.querySelector('.questBar b').style.width = n / goal * 100 + '%';
    return li;
  }));
}
function openQuests() {
  if (game.state !== 'farm') return;
  closeHeroes(); closePond(); closeBunk(); closeBuilds(); closeStage(); closeEvent();
  refreshQuests();
  $('quests').classList.add('show');
  game.picking = true;
}
function closeQuests() {
  $('quests').classList.remove('show');
  game.picking = anyPanel();
}
for (const el of document.querySelectorAll('.buddyIcon')) el.innerHTML = BUDDY_SVG;
$('questBtn').addEventListener('click', () => { sfx.ensure(); openQuests(); });
$('questsClose').addEventListener('click', closeQuests);
$('quests').addEventListener('click', e => { if (e.target.id === 'quests') closeQuests(); });
markQuests();
if (guestNet) questAdd('visit');   // here, on a Buddy's farm

// ---------- Become a Hop Supporter ----------
// The player gets a code (HOP-XXXXXX), supports on Ko-fi with it in their message,
// and this panel asks the support worker every few seconds until it's paid. Lost
// it? Their code, or the email they used on Ko-fi, brings it back.
const supportOpen = () => $('support').classList.contains('show');
let supTimer = null;
// While Winter Wonderland's on, the song is chosen afresh (bl-song-winter), starting with its own:
// everyone opens the game to it, can still change it, and has their old song back when it's over.
function songSlot() { return WINTER && eventOn() ? 'bl-song-winter' : 'bl-song'; }   // (asked for while the game's still loading, so not a const)
const songList = () => [...SEASONAL, ...(supporter ? SONGS : ['classic'])];   // what this player can choose from
const songName = song => (SEASONAL.includes(song) ? t('track.' + song) : t('sup.songs')[SONGS.indexOf(song)]);
function songStyle() {
  const song = songSlot() === 'bl-song-winter' ? store.get('bl-song-winter', 'winter') : store.get('bl-song', store.get('bl-dnb', false) ? 'dnb' : 'classic');   // (bl-dnb: from when there were only the two)
  return SEASONAL.includes(song) || ((GUEST || supporter) && SONGS.includes(song)) ? song : 'classic';
}
function applySong() { music?.setStyle(songStyle()); music?.setKey(songKey(), tuneScale()); showKeyBtn(); }   // (the winter song's always in a major key)
function setSong(song) {
  store.set(songSlot(), song);   // a farm setting: the guests on this farm hear it too
  applySong();
  renderSettings();
}
function pendingCode() {
  let c = store.get('bl-sup-pending', null);
  if (!SUP_CODE.test(c)) {
    const r = crypto.getRandomValues(new Uint8Array(6));
    c = 'HOP-' + [...r].map(b => CODE_ABC[b % CODE_ABC.length]).join('');
    store.set('bl-sup-pending', c);
  }
  return c;
}
async function supFetch(path, body) {
  const r = await fetch(SUPPORT_URL + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}
async function checkPaid(code) {
  try { return (await supFetch('/check?code=' + encodeURIComponent(code))).data.paid === true; } catch { return false; }
}
// Not signed in with Google? The farm (and so the purchase) lives only in this browser,
// so first a word about signing in, with "continue without" still there.
let supSkipped = false;
function refreshSupport(note) {
  const u = account?.state.user, gate = !!account && !u && !supporter && !supSkipped;
  $('supGate').hidden = !gate;
  $('supPay').hidden = gate;
  $('supSafe').hidden = !u;
  if (u) $('supSafe').textContent = t('sup.safe', { name: u.name });
  if (gate) account.prepare();   // ready for the tap, so the sign-in popup isn't blocked
  $('supAsk').hidden = supporter;
  $('supThanks').hidden = !supporter;
  $('supTitle').textContent = t(supporter ? 'sup.thanksTitle' : 'sup.title');
  $('supCodeText').textContent = supporter ? supCode() : pendingCode();
  $('supMine').textContent = supCode() || '';
  $('supKofi').href = KOFI_URL;
  $('supCard').hidden = $('supCardNote').hidden = !STRIPE_LINK;
  if (STRIPE_LINK) $('supCard').href = STRIPE_LINK + (STRIPE_LINK.includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(pendingCode());
  else $('supKofiWay').open = true;   // Ko-fi is the only way: show it
  if (note !== undefined) $('supStatus').textContent = note;
}
function openSupport() {
  if (!SUPPORT_URL) return;
  closeSettings();
  supSkipped = false;
  refreshSupport(t('sup.waiting'));
  $('supRestoreNote').textContent = '';
  $('support').classList.add('show');
  game.picking = true;
  clearInterval(supTimer);
  supTimer = setInterval(async () => {   // paid yet?
    if (!supportOpen() || supporter || document.hidden) return;
    if (await checkPaid(pendingCode())) welcomeSupporter(pendingCode());
  }, 4000);
}
function closeSupport() {
  clearInterval(supTimer);
  $('support').classList.remove('show');
  game.picking = anyPanel();
}
// Paid: the hoppers move in, the badge and the song switch appear.
function welcomeSupporter(code) {
  if (supporter) return;
  store.set('bl-supporter', code);
  supporter = true;
  sfx.upgrade();
  for (const id of SUP_HEROES) {
    if (owned.has(id)) continue;
    owned.add(id);
    const c = heroGrid.querySelector(`[data-id="${id}"]`);
    if (c) c.hidden = false;
    if (!GUEST && farm.walkers && game.where === 'farm') {
      const me = walkerOf(myKey());
      const w = addWalker(HEROES.find(h => h.id === id), me ? [me.x + (id === 'ribbit' ? 0.8 : -0.8), me.z + 0.6] : null);
      w.hop = 0.5;
      cheer(w.x, w.z);
    }
  }
  if (GUEST) guestNet.send({ t: 'sup' });
  else onFarmSave?.();   // guests see the new hoppers
  refreshSupport(t('sup.thanks'));
  if (settingsOpen()) renderSettings();
  if (bunkOpen()) refreshBunk();
}
$('supBtn').addEventListener('click', () => { sfx.ensure(); openSupport(); });
$('supClose').addEventListener('click', closeSupport);
$('supSkip').addEventListener('click', () => { supSkipped = true; refreshSupport(); });
$('support').addEventListener('click', e => { if (e.target.id === 'support') closeSupport(); });
$('supCopy').addEventListener('click', async () => {
  const code = $('supCodeText').textContent;
  try { await navigator.clipboard.writeText(code); $('supCopy').classList.add('copied'); setTimeout(() => $('supCopy').classList.remove('copied'), 1400); }
  catch { getSelection().selectAllChildren($('supCodeText')); }   // no clipboard: select it so it can be copied by hand
});
$('supForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('supInput').value.trim(), note = $('supRestoreNote');
  const m = v.toUpperCase().replace(/\s+/g, '').match(/^HOP-?([A-HJKMNP-Z2-9]{6})$/);
  note.textContent = t('sup.checking');
  try {
    if (m) {
      const code = 'HOP-' + m[1];
      if (await checkPaid(code)) welcomeSupporter(code); else note.textContent = t('sup.notPaid');
    } else if (v.includes('@')) {
      const r = await supFetch('/restore', { email: v });
      if (r.ok && SUP_CODE.test(r.data.code)) welcomeSupporter(r.data.code); else note.textContent = t('sup.noEmail');
    } else note.textContent = t('sup.what');
  } catch { note.textContent = t('sup.offline'); }
});
// Came back from Ko-fi with the panel shut, or reopened the game: one look.
async function lookForPayment() {
  if (supporter || !SUPPORT_URL) return;
  const c = store.get('bl-sup-pending', null);
  if (SUP_CODE.test(c) && await checkPaid(c)) welcomeSupporter(c);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) lookForPayment(); });
setTimeout(lookForPayment, 3000);

// ---------- gamepad (for the big TV) ----------
// Rumble the controller for stampedes; Android phones get a short buzz instead.
function rumblePad(strength, ms) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected);
  if (gp && gp.vibrationActuator && gp.vibrationActuator.playEffect) {
    gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.5 }).catch(() => {});
  } else if (strength > 0.6 && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(40);
}
// Standard mapping: A 0, B 1, X 2, Y 3, Start 9, d-pad 12-15, left stick axes 0/1.
// Polled every frame; buttons act on the press edge so holding never repeats.
const DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
const pad = { prev: [], stick: null };
function showPadHints() {
  if (document.body.classList.contains('pad')) return;
  document.body.classList.add('pad');
  setHint();
}
window.addEventListener('gamepadconnected', showPadHints);
// In a menu the d-pad and stick move a highlight through its buttons, and A presses the one
// highlighted. Until something's highlighted, A does the menu's main thing as before.
let navWas = null, navNow = null;
const navItems = root => [...root.querySelectorAll('button, a[href]')].filter(e => !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
function menuMove(root, dir) {
  const items = navItems(root), cur = items.find(e => e.classList.contains('navFocus'));
  let next = null;
  if (!cur) next = items.find(e => e.matches('.buyBtn, .heroCard')) || items[0];
  else {
    const [ux, uy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir], a = cur.getBoundingClientRect();
    let best = Infinity;
    for (const e of items) {
      const b = e.getBoundingClientRect(), dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2;
      const along = dx * ux + dy * uy, score = along + (Math.abs(dx * uy) + Math.abs(dy * ux)) * 2;
      if (e !== cur && along > 8 && score < best) { best = score; next = e; }
    }
  }
  if (!next) return;
  clearNav();
  next.classList.add('navFocus');
  next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function clearNav() { for (const e of document.querySelectorAll('.navFocus')) e.classList.remove('navFocus'); }
function pollPad() {
  navWas = navNow;
  navNow = null;
  const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected);
  if (!GUEST) pollLocalPads(pads.slice(1));   // more controllers: more players on this screen
  const gp = pads[0];
  if (!gp) return;
  const down = gp.buttons.map(b => b.pressed), prev = pad.prev;
  pad.prev = down;
  const pressed = i => down[i] && !prev[i];
  const released = i => !down[i] && prev[i];

  // left stick as a d-pad: a direction fires once when pushed past 0.55, re-arms below 0.3
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, mag = Math.hypot(ax, ay);
  let stick = mag > 0.55 ? (Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up'))
    : mag > 0.3 ? pad.stick : null;
  const flick = stick && stick !== pad.stick ? stick : null;
  pad.stick = stick;
  const dir = pressed(12) ? 'up' : pressed(13) ? 'down' : pressed(14) ? 'left' : pressed(15) ? 'right' : flick;

  if (dir || down.some(Boolean)) { showPadHints(); sfx.ensure(); dismissLogo(); }
  const pick = pressed(2) || pressed(3);
  const menu = root => {   // true: A pressed the highlighted button, so that's this press dealt with
    navNow = root;
    if (navWas !== root) clearNav();   // each menu starts afresh
    if (dir) menuMove(root, dir);
    const cur = pressed(0) && navItems(root).find(e => e.classList.contains('navFocus'));
    if (cur) cur.click();
    return !!cur;
  };

  if (partyOpen()) { if (menu($('party'))) return; if (pressed(0) || pressed(1) || pressed(9)) closeParty(); return; }
  if (game.picking && supportOpen()) { if (menu($('support'))) return; if (pressed(1) || pressed(9)) closeSupport(); return; }
  if (game.picking && pickOpen()) { menu($('acctPick')); if (pressed(1)) closePick(); return; }
  if (game.picking && nudgeOpen()) { if (menu($('latNudge'))) return; if (pressed(0)) startNudge(); else if (pressed(1)) closeNudge(true); return; }
  if (game.picking && tapOpen()) { if (menu($('tapHelp'))) return; if (pressed(0)) { if ($('tapGo').hidden) tapHit(performance.now() / 1000); else tapStart(); } if (pressed(1)) closeTap(); return; }
  if (game.picking && settingsOpen()) {
    if (pressed(4) || pressed(5)) setSettingsTab(setTab === 'set' ? 'upd' : 'set');   // LB / RB: the other tab
    if (setTab === 'upd') { if (dir === 'up' || dir === 'down') document.querySelector('.setPanel .panelBody').scrollBy({ top: dir === 'down' ? 80 : -80 }); }
    else if (dir) settingsNav(dir);
    if (pressed(1) || pressed(8) || pressed(9)) closeSettings();
    return;
  }
  if (game.picking && bookOpen()) {
    if (dir === 'up' || dir === 'down') document.querySelector('#book .panelBody')?.scrollBy({ top: dir === 'down' ? 120 : -120 });
    if (pressed(2)) openMastery();
    else if (pressed(0) || pressed(1) || pressed(9)) closeBook();
    return;
  }
  if (game.picking && masteryOpen()) {
    if (menu($('mastery'))) return;
    if (pressed(1)) { closeMastery(); openBook(); }
    return;
  }
  if (game.picking && photoOpen()) { if (menu($('photo'))) return; if (pressed(0)) savePhoto(); else if (pressed(1)) closePhoto(); return; }
  if (game.picking && buddyAskOpen()) { if (menu($('buddyAsk'))) return; if (pressed(1)) closeBuddyAsk(); return; }
  if (game.picking && rewardsOpen()) { if (menu($('rewards'))) return; if (pressed(1)) closeRewards(); return; }
  if (game.picking && questsOpen()) { if (menu($('quests'))) return; if (pressed(1)) closeQuests(); return; }
  if (game.picking && eventOpen()) { if (menu(eventAsk() ? $('eventAsk') : $('event'))) return; if ((pressed(0) || pressed(9)) && eventAsk()) sayYes(); else if (pressed(1)) { if (eventAsk()) { closeAsk(); refreshEvent(); } else closeEvent(); } return; }
  if (game.picking && loungeOpen()) { if (pressed(1)) closeLounge(); return; }
  if (lounge.on) { if (pressed(0) || pressed(9)) playLounge(); else if (pressed(1)) leaveLounge(); return; }
  if (game.picking && landOpen()) { if (menu($('land'))) return; if (pressed(0) || pressed(9)) buyLand(); else if (pressed(1)) closeLand(); return; }
  if (game.picking && bagOpen()) {   // d-pad chooses a fish, A one more, X one fewer, Y all, Start sells, B closes; asked to be sure: A sells, B keeps them
    if (asking()) { if (pressed(0) || pressed(9)) sellFish(); else if (pressed(1)) showSure(false); return; }
    const id = bagCards()[bagFocus]?.dataset.id;
    if (dir) bagNav(dir);
    if (pressed(0) && id) pickFish(id, 1);
    if (pressed(2) && id) pickFish(id, -1);
    if (pressed(3)) pickAll();
    if (pressed(9)) askSell();
    if (pressed(1)) closeBag();
    return;
  }
  if (game.picking && pondOpen()) {   // A buys, Y goes fishing, X opens the backpack, B closes
    if (menu($('pond'))) return;
    if (pressed(0) || pressed(9)) buyPond();
    if (pressed(3)) { goFish(myKey(), 'pad'); return; }
    if (pressed(2)) { openBag(); return; }
    if (pressed(1)) closePond();
    return;
  }
  if (game.state === 'farm' && !game.picking && swingCam.on) {   // on the swing: the right stick, LB / RB and the triggers look around; A or B hops off
    const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
    swingCam.spin = Math.abs(rx) > 0.3 ? -rx : down[4] ? 1 : down[5] ? -1 : 0;
    swingCam.tilt = Math.abs(ry) > 0.3 ? ry : 0;
    swingCam.zoomSpin = (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0);
    if (pressed(0) || pressed(1)) leaveCloseUp();
    return;
  }
  const meF = game.state === 'farm' && !game.picking && fishers.get(myKey());
  if (meF) {   // fishing: A casts and reels, B stops; the right stick turns and tilts the camera, LB / RB turn it, the triggers zoom
    const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
    fishCam.spin = Math.abs(rx) > 0.3 ? -rx : down[4] ? 1 : down[5] ? -1 : 0;
    fishCam.tilt = Math.abs(ry) > 0.3 ? ry : 0;
    fishCam.zoomSpin = (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0);
    if (pressed(0)) fishPress(meF, true, 'pad');
    if (released(0)) fishPress(meF, false);
    if (pressed(1)) stopFish(myKey());
    return;
  }
  if (jam.open) {   // the six buttons play the row the d-pad picked; left/right shift the octave
    const lookX = gp.axes[2] || 0, lookY = gp.axes[3] || 0;   // the right stick looks around
    if (Math.abs(lookX) > 0.3) jam.view.yaw -= lookX * 0.03;
    if (Math.abs(lookY) > 0.3) setJamView(jam.view.pitch + lookY * 0.015, jam.view.zoom);
    if (dir || down.some(Boolean)) setJamInput('pad');
    if (dir === 'up' || dir === 'down') { jam.row = clamp(jam.row + (dir === 'down' ? 1 : -1), 0, JAM_ROWS - 1); markJamHints(); }
    if (dir === 'left' || dir === 'right') setOctave(dir === 'right' ? 1 : -1);
    if (pressed(8) && jamModes().length > 1) { setInst(nextInst()); return; }   // Select: the next instrument
    if (jam.drums) {
      for (const d in DRUM_BTNS) if (pressed(DRUM_BTNS[d])) playDrum(+d);
      if (pressed(9)) closeJam();
      return;
    }
    const btns = padBtns();
    btns.forEach((b, col) => {
      if (pressed(b)) playPad(jam.row, col, 'b' + b);
      if (released(b)) letGo('b' + b);
    });
    if (btns.length === 6 && pressed(6)) setSustain(jam.sustain - 0.1);   // LT / RT: less or more sustain (when they aren't notes)
    if (btns.length === 6 && pressed(7)) setSustain(jam.sustain + 0.1);
    if (pressed(8) || pressed(9)) closeJam();
    return;
  }
  if (game.picking && sushiOpen()) { menu($('sushi')); if (pressed(1)) closeSushi(); return; }
  if (game.picking && stageOpen()) {
    if (menu($('stage'))) return;
    if (pressed(0) || pressed(9)) buildJamStage();
    if (pressed(1)) closeStage();
    return;
  }
  if (game.picking && shopOpen()) {
    if (dir) { shopFocus = gridStep(shopCards(), shopFocus, dir); refreshShop(); }
    if (pressed(4) || pressed(5)) setShopTab(shopTab === 'decor' ? 'music' : 'decor');   // LB / RB: the other tab
    if (shopTab === 'music' && (pressed(6) || pressed(7))) nextScale(pressed(6) ? -1 : 1);   // LT / RT: the other scales
    if (pressed(0) || pressed(9)) shopBuy();
    if (pressed(1) || pressed(8)) closeShop();
    return;
  }
  if (decor.on && !game.picking) {
    if (dir) nudgePiece(dir);
    if (pressed(2)) nextPiece();
    if (pressed(3)) rotatePiece();
    if (pressed(8)) openShop();
    if (pressed(0) || pressed(1) || pressed(9)) exitDecor();
    return;
  }
  if (game.picking && buildsOpen()) {
    if (dir) buildsNav(dir);
    if (pressed(0) || pressed(9)) buildAct();
    if (pressed(1) || pick) closeBuilds();
    return;
  }
  if (game.picking && bunkOpen()) {
    if (dir) bunkNav(dir);
    if (pressed(0) || pressed(9)) bunkAct();
    if (pressed(1) || pick) closeBunk();
    return;
  }
  if (game.picking) {
    if (dir) heroNav(dir);
    if (pressed(0) || pressed(9)) pickHero(shownCards()[heroFocus].dataset.id);
    if (pressed(1) || pick) closeHeroes();
    return;
  }
  if (game.state === 'farm') {          // A or Start: start the day; Y: hoppers; X: use what's nearby; B: farm buildings
    if (pressed(0) || pressed(9)) startDay();
    else if (pressed(1)) openBuilds();
    else if (pressed(5)) enterDecor();     // RB
    else if (pressed(7)) openShop();       // RT: the Market
    else if (pressed(3)) openHeroes();
    else if (pressed(2)) useNearby();
    else if (pressed(8)) openSettings();   // Select / View button
    else if (dir) hostFarmHop(...DIRS[dir]);
    return;
  }
  if (game.state === 'over') {
    if (pressed(0) || pressed(9)) goFarm();
    return;
  }
  if (game.state === 'title' || game.state === 'play') {
    if (pressed(9)) move(0, 1);
    if (pressed(2)) dash();   // X: the Zoom Roll's dash
    if (dir) move(...DIRS[dir]);
    // A behaves like a tap: squash while held, hop forward on release
    if (pressed(0)) P.held = true;
    if (released(0)) { P.held = false; move(0, 1); }
  }
}

applyQuality();   // sizes the canvas too
newWorld();
buildFarm();
placeFarmHero();
document.body.classList.add('farm', 'show-logo');
setHint();
hud();
applyLang();
requestAnimationFrame(frame);
if (guestNet) {
  document.body.classList.add('guest');
  // The picker: hoppers from this player's own farm first, then the host's under "Host Hoppers".
  const mine = (() => {
    try {
      const own = JSON.parse(localStorage.getItem('bl-owned')) || [];
      const before = !JSON.parse(localStorage.getItem('bl-owned-v2')) && ['bl-top', 'bl-coins', 'bl-hero', 'bl-pond'].some(k => localStorage.getItem(k) !== null);
      return new Set([...STARTERS, ...own, ...(before ? ['axolotl', 'catstar', 'leafwish'] : []), ...(supporter ? SUP_HEROES : [])]);   // as the old farms were
    } catch { return new Set(STARTERS); }
  })();
  const head = document.createElement('h3');
  head.className = 'gridHead';
  head.dataset.i18n = 'hostHoppers';
  head.textContent = t('hostHoppers');
  const cards = [...heroGrid.children];
  for (const c of cards) c.hidden = !mine.has(c.dataset.id) && !owned.has(c.dataset.id);
  heroGrid.append(...cards.filter(c => mine.has(c.dataset.id)), head, ...cards.filter(c => !mine.has(c.dataset.id)));
  head.hidden = !cards.some(c => !mine.has(c.dataset.id) && owned.has(c.dataset.id));
  markHero();
  // Everyone on the host's farm: its own hoppers and each friend's, ours included.
  const applyCrew = list => {
    const keys = new Set(list.map(c => c.k));
    for (const w of [...farm.walkers]) if (!keys.has(w.key)) removeWalker(w);
    for (const c of list) {
      let w = walkerOf(c.k);
      if (w && w.id !== c.hero) { removeWalker(w); w = null; }
      if (!w) w = Object.assign(addWalker(HEROES.find(h => h.id === c.hero) || HEROES[0], [c.x, c.z], c.k), { tx: c.tx, tz: c.tz });
      else if (c.k !== myKey() && !w.leap && Math.hypot(w.x - c.x, w.z - c.z) > 0.6) Object.assign(w, { x: c.x, z: c.z, tx: c.tx, tz: c.tz });
      hideWalker(w, c.hidden || !!w.inside);
      w.isHost = !!c.host;
      w.col = c.col ?? 0;
    }
    syncStage();
  };
  const keepHero = () => { try { sessionStorage.setItem('bl-guest-hero', heroId); } catch {} };   // the same hopper after a reload
  keepHero();
  const LOOKS = ['bl-owned', 'bl-decor', 'bl-layout', 'bl-pond', 'bl-bunk', 'bl-stage', 'bl-sushibar', 'bl-porch', 'bl-dance', 'bl-wide', 'bl-ne', 'bl-nw'];
  setInterval(syncTune, 2000);
  guestNet.on(m => {
    if (m.t === 'leap') { const w = walkerOf(m.k); if (w && m.k !== myKey()) landLeap(w, +m.x, +m.z, +m.up, isFinite(m.y) ? clamp(+m.y, 0, 0.5) : null); }
    else if (m.t === 'crew') applyCrew(m.walkers || []);
    else if (m.t === 'fv') { if (m.k !== myKey()) applyFishView(m); }
    else if (m.t === 'fc') { if (m.k !== myKey()) remoteCatch(m); }
    else if (m.t === 'band') applyBand(m.list || []);
    else if (m.t === 'jn') bandNote(m);
    else if (m.t === 'jd') bandDrum(m);
    else if (m.t === 'syr') followTune(m);
    else if (m.t === 'road') { if (game.where === 'farm') { guestNet.note.hide(); goRoadGuest(m); } }
    else if (/^r[hdbp]$/.test(m.t)) { if (game.where === 'road' && m.k !== guestKey) onRoadNews(game.crew.find(h => h.key === m.k), m); }
    else if (m.t === 'rc') { if (game.where === 'road') takeSunflower(m.r | 0, m.c | 0, false, !!m.p); }
    else if (m.t === 'rs') {
      if (game.where !== 'road') return;
      roadClock = { T: m.T, at: performance.now() };
      game.day = m.day;
      game.score = Math.max(game.score, m.score | 0);
      const waiting = [game.today - (m.today | 0), game.todayPk - (m.tp | 0)].map(n => Math.max(0, n));   // picked up here, not yet counted by the host
      game.today = m.today | 0;
      game.todayPk = m.tp | 0;
      game.stopT = +m.fz || 0;
      sushi.stopIn = +m.fi || 0;
      sushi.life = !!m.lf;
      sushi.rise = !!m.ri;
      bankTeam();
      showOwnPurse(...waiting);
      followSpooky(m);
      hud();
      if (m.state === 'play' && game.state === 'title') startGame();
      if (m.state === 'dead' && game.state === 'play') game.state = 'dead';
      if (m.state === 'over' && game.state !== 'over') {
        game.lastDeath = { death: m.death || 'other', hero: m.hero || heroId };
        gameOver();
      }
    }
    else if (m.t === 'sit') {
      if (m.k !== myKey()) seatRemote(walkerOf(m.k), m);
      else if (!m.on) standUp(walkerOf(m.k));   // (the host moved the swing)
    } else if (m.t === 'skate') {
      const w = walkerOf(m.k);
      if (m.k !== myKey()) skateRemote(w, m);
      else if (w?.skate) { if (m.on) w.skate.slot = m.slot | 0; else { offIce(w); [w.x, w.z] = rinkDoor(); w.tx = w.x; w.tz = w.z; w.y = 0; } }
    } else if (m.t === 'spin') {
      if (m.k !== myKey()) spinJump(walkerOf(m.k), true);
    } else if (m.t === 'walk') {
      const w = walkerOf(m.k);
      if (w && !w.leap && !w.skate) { if (Math.hypot(w.x - m.x, w.z - m.z) > 0.6) { w.x = m.x; w.z = m.z; } w.tx = m.tx; w.tz = m.tz; }
    } else if (m.t === 'farm') {
      // Something new was bought, built or moved: start again on the new farm. Sunflowers just update.
      if (LOOKS.some(k => JSON.stringify(m.farm.keys[k] ?? null) !== JSON.stringify(guestKeys[k] ?? null))) { location.reload(); return; }
      Object.assign(guestKeys, m.farm.keys);
      applySong();
      showOwnPurse();
      game.top = guestKeys['bl-top'] ?? 0;
      hud();
    } else if (m.t === 'joined') {
      if (m.hero !== heroId) { heroId = guestKeys['bl-hero'] = m.hero; markHero(); }
      keepHero();
      if (jam.open) guestNet.send({ t: 'stage', on: true });   // back after a dropped connection
    } else if (m.t === 'count') showCount(m.n | 0);
    else if (m.t === 'fed') { sfx.upgrade(); bettySays(t('sushi.fed', { name: t('sushi.names.' + m.id) })); }
    else if (m.t === 'view') {
      if (m.v === 'farm') {
        guestNet.note.hide();
        if (game.where === 'road' && game.state !== 'dusk') { game.state = 'dusk'; transition('dusk', 450, enterFarm); }
      } else if (m.v === 'jam') guestNet.note.hide();
      else if (m.v === 'over' && game.where === 'farm' && game.state === 'farm') guestNet.note.show(t('guest.nextDay'));   // their day is ending: next time
    }
  });
  applyCrew(guestNet.farm.walkers || []);
  showOwnPurse();
  placeFarmHero();
  setHint();
}
if (new URLSearchParams(location.search).has('debug')) window.__hop = { setInst, playPad, letGoAll, jamModes, jamMode, goSkate, endSkate, spinJump, rink, SEASON, winter, songStyle, songList, setSong, applySong, givePrize, openEvent, askOffer, sayYes, plantSpooky, pickHero, lounge, showLoungeCard, party, peers, die, respawn, laneAt, P, game, lanes, move, step, pollPad, get camera() { return camera; }, farm, sfx, renderer, scene, watchFrames, autoQ, jam, fishers, FISH, songRhythm, goFish, landFish, rollFish, goSwing, standUp, walkerOf, swingCam, farmCam, offBeat, stageShow: show, shots, myKey, get music() { return music; }, get snow() { return snow; }, flurry, farmTime(k) { farmTimeAt = k; }, farmLight, lamps, get tapHelp() { return tap; }, keyNow, pentHz, songKey, buyKey, setShopTab, setKeyScale, noteFreq, spooky, startSpooky, endSpooky, goRoad, lanes, spawnMover, settleEvent, addPumpkin, bonePad, buildPumpking, openJam, closeJam, layoutStage, syncTune, tuneSync, earLag, heardBeat, startDay, syncStage, showCount, stageCrew, onPlayer, assign, nearUse, pollPad, addPiece, trackPlayers, farmPlayers, buyPorch, shopPorch, openRewards, goDance, endGroove, leaveCloseUp, mastered, caughtOn, openMastery, refreshMastery, setDance, placeSquare, fishBook: () => fishBook, setBook: b => { fishBook = b; store.set(FISH_KEY, b); }, questAdd, questsToday, openQuests, rowDice, flipLane, startReel, reelGame, reelBeats, showCatch, sushi, dash, mealOf, feedSushi, openSushi, closeSushi, cookSushi, eatSushi, buySushi, startSushi, SUSHI, dropFlower, get pumpkins() { return pumpkins; }, get counting() { return counting; } };
