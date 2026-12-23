// Winter Wonderland's models: the snowflake that starts it, the Candy Canes, the winter
// stand-ins for the road's traffic, two hoppers and an outfit, and what goes on the farm.
// Kept apart from game.js as the pattern for the next season: one file of looks, handed the
// game's own builder (k), while the rules stay where they are. Traffic faces +x, hoppers
// face -z and farm pieces have their front at +z, like everything else.

export const RED = 0xe0323f, SNOW = 0xf6faff, SNOW_D = 0xd3e1f5, ICE = 0xaee6fb, ICE_D = 0x7cc6ea, PINE = 0x2f8a4a, PINE_D = 0x236b3a, GOLD = 0xffcf3a;
const COAL = 0x2a2433, CARROT = 0xff8a2a, WOOD = 0x9c6b3c, WOOD_D = 0x7a4f2c;
const BULBS = [0xff4b5c, 0xffd23f, 0x5fe07a, 0x5bc8ff, 0xff8fe0];   // fairy lights

export function createWinter(k) {
  const { THREE, VB } = k;
  const D = 0.6;   // the traffic's level of detail
  // Fairy lights are cheap: a piece's bulbs are only three meshes, every third bulb in each, and the
  // three share materials that brighten and dim in turn, so a string of them twinkles as it stands.
  let wink = null;
  const twinkle = t => wink?.forEach((m, i) => m.color.setScalar(0.92 + 0.3 * Math.sin(t * 3.2 + i * 2.1)));
  function bulbSet(g) {
    wink ??= [0, 1, 2].map(() => k.GLOW_VMAT.clone());
    const sets = wink.map(() => new VB(0.3));
    let n = 0;
    return {
      add(x, y, z, size, c) { sets[n++ % 3].ball(size, size * 1.25, size, x, y, z, c); },
      done() { sets.forEach((v, i) => { if (v.p.length) g.add(new THREE.Mesh(v.geometry(), wink[i])); }); },
    };
  }
  const lit = v => new THREE.Mesh(v.geometry(), k.GLOW_VMAT);   // lit from inside, day and night

  // A chunky five-pointed Christmas star: on the tree, on the posts, and on Comet's sunglasses.
  function starInto(v, s, x = 0, y = 0, z = 0, points = [0xffd23f], middle = 0xffe066) {
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4 + Math.PI / 2; v.cone(0.085 * s, 0.24 * s, x + Math.cos(a) * 0.13 * s, y + Math.sin(a) * 0.13 * s, z, points[i % points.length], 0, 0, a - Math.PI / 2); }
    v.ball(0.115 * s, 0.115 * s, 0.08 * s, x, y, z, middle);
  }

  // ---------- picked up on the road ----------
  // The snowflake: six feathered arms round a star, standing up to face you.
  function snowflakeGeo() {
    const v = new VB(0.6), Y = 0.62, W = 0xffffff, B = 0xbfeaff;
    v.ball(0.075, 0.075, 0.05, 0, Y, 0, W);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), at = r => [c * r, Y + s * r];
      const [ax, ay] = at(0.21);
      v.cap(0.028, 0.34, ax, ay, 0, W, 0, 0, a - Math.PI / 2);
      for (const [r, len] of [[0.17, 0.09], [0.28, 0.12]]) for (const side of [-1, 1]) {   // the little branches
        const [x, y] = at(r), b = a + side * 0.95;
        v.cap(0.02, len, x + Math.cos(b) * (len / 2 + 0.01), y + Math.sin(b) * (len / 2 + 0.01), 0, B, 0, 0, b - Math.PI / 2);
      }
      const [tx, ty] = at(0.42);
      v.ball(0.036, 0.036, 0.03, tx, ty, 0, B);
    }
    return v.geometry();
  }
  // A candy cane: short bands of red and white up the stick and round the crook.
  function caneInto(v, x, y, z, s = 1, tilt = 0, H = 5) {   // H: how many bands tall the stick is
    const r = 0.036 * s, band = 0.072 * s, R = 0.085 * s;
    const put = (px, py, a, i) => {
      const c = Math.cos(tilt), n = Math.sin(tilt);
      v.cyl(r, r, band * 1.04, x + px * c - py * n, y + px * n + py * c, z, i % 2 ? 0xffffff : RED, 0, 0, a + tilt);
    };
    for (let i = 0; i < H; i++) put(0, band * (i + 0.5), 0, i);
    const top = band * H;
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 4.4; put(R - Math.cos(a) * R, top + Math.sin(a) * R, -a, H + i); }
    v.ball(r, r, r, x, y, z, RED);
  }
  function caneGeo() {
    const v = new VB(0.7);
    caneInto(v, -0.07, 0.1, 0, 1.25, 0.14);
    v.ball(0.05, 0.032, 0.03, -0.12, 0.3, 0.05, PINE);                      // a green bow
    v.ball(0.05, 0.032, 0.03, -0.03, 0.31, 0.05, PINE);
    v.ball(0.024, 0.024, 0.024, -0.075, 0.305, 0.07, GOLD);
    return v.geometry();
  }
  // What the lily pads turn into: a thick little ice floe.
  function floeGeo() {
    const v = new VB(0.4);
    v.cyl(0.38, 0.34, 0.08, 0, -0.005, 0, 0xc4ecfb);
    v.cyl(0.33, 0.36, 0.03, 0.01, 0.045, -0.01, 0xffffff);
    v.ball(0.09, 0.05, 0.08, -0.16, 0.06, -0.14, 0xffffff);
    return v.geometry();
  }

  // ---------- the traffic's winter stand-ins ----------
  function snowmanInto(v, x, y, z, s, scarf) {   // facing +z
    v.ball(0.27 * s, 0.24 * s, 0.26 * s, x, y + 0.22 * s, z, SNOW);
    v.ball(0.2 * s, 0.18 * s, 0.19 * s, x, y + 0.54 * s, z, SNOW);
    v.ball(0.15 * s, 0.145 * s, 0.145 * s, x, y + 0.81 * s, z, SNOW);
    v.torus(0.125 * s, 0.04 * s, Math.PI * 2, x, y + 0.68 * s, z, scarf, Math.PI / 2, 0, 0);
    v.rbox(0.08 * s, 0.2 * s, 0.04 * s, x + 0.09 * s, y + 0.57 * s, z + 0.17 * s, scarf, 0.015, 0, 0, 0.15);
    v.cone(0.032 * s, 0.17 * s, x, y + 0.81 * s, z + 0.21 * s, CARROT, Math.PI / 2, 0, 0);
    for (const e of [-1, 1]) {
      v.ball(0.022 * s, 0.028 * s, 0.015 * s, x + e * 0.055 * s, y + 0.86 * s, z + 0.128 * s, COAL);
      v.cap(0.014 * s, 0.24 * s, x + e * 0.28 * s, y + 0.6 * s, z, WOOD_D, 0, 0, -e * 0.95);   // twig arms
    }
    for (const b of [0.48, 0.58]) v.ball(0.02 * s, 0.02 * s, 0.012 * s, x, y + b * s, z + 0.187 * s, COAL);
    v.cyl(0.16 * s, 0.16 * s, 0.025 * s, x, y + 0.92 * s, z, COAL);        // a top hat
    v.cyl(0.1 * s, 0.105 * s, 0.17 * s, x, y + 1.01 * s, z, COAL);
    v.cyl(0.108 * s, 0.108 * s, 0.035 * s, x, y + 0.95 * s, z, scarf);
  }
  function buildSnowmen() {   // two snowmen sliding along side by side (a tractor's length)
    const b = new VB(D), parts = [];
    [[-0.42, 0, RED], [0.42, 2.2, 0x3f8fe0]].forEach(([x, ph, c]) => {
      b.ball(0.32, 0.03, 0.27, x, 0.02, 0, SNOW_D);
      const v = new VB(D);
      snowmanInto(v, 0, 0, 0, 1.08, c);
      parts.push(k.part(v.geometry(), x, 0.05, 0, 'float', { rate: 4.4, ph, amp: 0.035 }));
    });
    return { geo: b.geometry(), parts, noFlip: true };
  }
  function buildBear() {   // a polar bear in a scarf, plodding along (a cow's length)
    const b = new VB(D), W = 0xfbfaf4, W_D = 0xe6e4da, parts = [];
    b.ball(0.5, 0.32, 0.33, 0, 0.66, 0, W);
    b.ball(0.28, 0.26, 0.27, -0.28, 0.72, 0, W);
    b.ball(0.22, 0.2, 0.2, 0.56, 0.84, 0, W);
    b.ball(0.12, 0.09, 0.12, 0.74, 0.78, 0, W_D);
    b.ball(0.035, 0.03, 0.045, 0.85, 0.81, 0, COAL);
    b.torus(0.19, 0.055, Math.PI * 2, 0.42, 0.76, 0, RED, 0, Math.PI / 2 - 0.3, 0);
    b.rbox(0.1, 0.26, 0.05, 0.44, 0.6, 0.22, RED, 0.02);
    b.ball(0.06, 0.06, 0.06, -0.56, 0.74, 0, W);
    for (const s of [-1, 1]) {
      b.ball(0.06, 0.065, 0.04, 0.5, 1.02, s * 0.13, W);
      b.ball(0.026, 0.03, 0.02, 0.68, 0.9, s * 0.13, COAL);
    }
    const lg = k.legGeo(0.5, 0.085, W, W_D);
    for (const [x, z, ph] of [[0.28, 0.18, 0], [0.28, -0.18, Math.PI], [-0.28, 0.18, Math.PI], [-0.28, -0.18, 0]]) parts.push(k.part(lg, x, 0.5, z, 'leg', { ph }));
    return k.centred({ geo: b.geometry(), parts }, -0.56, 0.84);
  }
  // A reindeer's body, head and antlers, facing +x.
  function deerInto(b, x, y, s, fur = 0xa8744a) {
    const F_D = k.shade(fur, 0.78), A = 0xe2c79a;
    b.ball(0.34 * s, 0.19 * s, 0.18 * s, x, y + 0.62 * s, 0, fur);
    b.cap(0.075 * s, 0.24 * s, x + 0.32 * s, y + 0.84 * s, 0, fur, 0, 0, -0.55);
    b.ball(0.15 * s, 0.11 * s, 0.105 * s, x + 0.47 * s, y + 1.02 * s, 0, fur);
    b.ball(0.08 * s, 0.065 * s, 0.07 * s, x + 0.59 * s, y + 0.98 * s, 0, 0xe8d0b0);
    b.ball(0.04 * s, 0.04 * s, 0.04 * s, x + 0.665 * s, y + 1.0 * s, 0, COAL);
    b.torus(0.1 * s, 0.03 * s, Math.PI * 2, x + 0.27 * s, y + 0.76 * s, 0, RED, 0, Math.PI / 2 - 0.55, 0);   // a collar with a bell
    b.ball(0.04 * s, 0.04 * s, 0.04 * s, x + 0.35 * s, y + 0.65 * s, 0, GOLD);
    b.ball(0.05 * s, 0.05 * s, 0.05 * s, x - 0.34 * s, y + 0.7 * s, 0, 0xfff4e0);
    for (const e of [-1, 1]) {
      b.ball(0.02 * s, 0.026 * s, 0.016 * s, x + 0.52 * s, y + 1.07 * s, e * 0.085 * s, COAL);
      b.ball(0.07 * s, 0.03 * s, 0.045 * s, x + 0.38 * s, y + 1.07 * s, e * 0.14 * s, F_D, e * 0.5, 0, 0);
      b.cap(0.018 * s, 0.26 * s, x + 0.36 * s, y + 1.27 * s, e * 0.13 * s, A, e * 0.45, 0, 0.25);   // antlers, forked twice
      b.cap(0.015 * s, 0.13 * s, x + 0.43 * s, y + 1.3 * s, e * 0.15 * s, A, e * 0.3, 0, -0.8);
      b.cap(0.014 * s, 0.1 * s, x + 0.27 * s, y + 1.37 * s, e * 0.19 * s, A, e * 0.8, 0, 0.9);
    }
  }
  function buildReindeer() {   // a cow's length
    const b = new VB(D), parts = [], fur = 0xa8744a;
    deerInto(b, -0.05, 0, 1.12, fur);
    const lg = k.legGeo(0.54, 0.045, fur, COAL);
    for (const [x, z, ph] of [[0.18, 0.12, 0], [0.18, -0.12, Math.PI], [-0.27, 0.12, Math.PI], [-0.27, -0.12, 0]]) parts.push(k.part(lg, x, 0.54, z, 'leg', { ph }));
    return k.centred({ geo: b.geometry(), parts }, -0.48, 0.72);
  }
  function buildPenguins() {   // a penguin and her three chicks, all in a row (the geese's length)
    const b = new VB(D), parts = [];
    const bird = (x, s, baby) => {
      const K = baby ? 0x8d97a8 : 0x2b3040;
      b.ball(0.18 * s, 0.27 * s, 0.17 * s, x, 0.36 * s, 0, K);
      b.ball(0.13 * s, 0.22 * s, 0.13 * s, x + 0.075 * s, 0.34 * s, 0, 0xffffff);
      b.ball(0.13 * s, 0.125 * s, 0.125 * s, x + 0.02 * s, 0.69 * s, 0, K);
      b.ball(0.085 * s, 0.085 * s, 0.095 * s, x + 0.075 * s, 0.67 * s, 0, 0xffffff);
      b.cone(0.034 * s, 0.11 * s, x + 0.19 * s, 0.67 * s, 0, CARROT, 0, 0, -Math.PI / 2);
      if (baby) { b.ball(0.12 * s, 0.07 * s, 0.12 * s, x + 0.01 * s, 0.79 * s, 0, RED); b.ball(0.05 * s, 0.05 * s, 0.05 * s, x, 0.88 * s, 0, 0xffffff); }   // bobble hats
      else b.torus(0.12 * s, 0.035 * s, Math.PI * 2, x + 0.02 * s, 0.58 * s, 0, RED, Math.PI / 2, 0, 0);
      for (const z of [-1, 1]) {
        b.ball(0.018 * s, 0.023 * s, 0.014 * s, x + 0.12 * s, 0.73 * s, z * 0.06 * s, COAL);
        const w = new VB(D), f = new VB(D);
        w.ball(0.06 * s, 0.17 * s, 0.028 * s, 0, -0.14 * s, 0, K);
        parts.push(k.part(w.geometry(), x - 0.01 * s, 0.5 * s, z * 0.17 * s, 'flap', { axis: 'x', s: -z, rate: 9, ph: x * 4, amp: 0.45 }));
        f.ball(0.085 * s, 0.025 * s, 0.055 * s, 0.03 * s, -0.08 * s, 0, CARROT);
        parts.push(k.part(f.geometry(), x, 0.1 * s, z * 0.075 * s, 'leg', { ph: z > 0 ? 0 : Math.PI }));
      }
    };
    bird(0.75, 1.12);
    for (const x of [0.12, -0.36, -0.84]) bird(x, 0.66, true);
    return { geo: b.geometry(), parts };
  }
  function buildMammoth() {   // a woolly mammoth at full charge (a bull's length)
    const b = new VB(D), F = 0x8a5a3e, F_L = 0xa9714f, TUSK = 0xfff4dc, parts = [];
    b.ball(0.5, 0.36, 0.36, -0.05, 0.76, 0, F);
    b.ball(0.3, 0.24, 0.3, 0.12, 1.0, 0, F_L);                                // a shaggy hump
    b.ball(0.26, 0.27, 0.25, 0.56, 0.92, 0, F);
    b.ball(0.19, 0.14, 0.2, 0.52, 1.17, 0, F_L);                              // a mop of hair
    b.cap(0.075, 0.26, 0.81, 0.72, 0, F, 0, 0, 0.2);                          // the trunk, curling up
    b.cap(0.06, 0.16, 0.9, 0.5, 0, F, 0, 0, 0.75);
    b.ball(0.055, 0.055, 0.055, 0.99, 0.46, 0, F_L);
    b.cap(0.025, 0.22, -0.56, 0.74, 0, F, 0, 0, 0.4);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.cone(0.09, 0.24, -0.4 + i * 0.16, 0.5, s * 0.27, i % 2 ? F : F_L, Math.PI, 0, 0);   // long fur, hanging
    for (const s of [-1, 1]) {
      b.cap(0.036, 0.2, 0.8, 0.72, s * 0.17, TUSK, 0, 0, 1.0);                // tusks sweep out and up
      b.cap(0.03, 0.18, 0.915, 0.75, s * 0.18, TUSK, 0, 0, -0.35);
      b.ball(0.05, 0.13, 0.1, 0.42, 0.93, s * 0.27, F_L, s * 0.3, 0, 0);
      b.ball(0.028, 0.03, 0.02, 0.755, 0.99, s * 0.14, 0x1a1420);
      b.ball(0.05, 0.015, 0.02, 0.76, 1.045, s * 0.14, 0x4a2c1e, 0, 0, -0.35);   // cross brows
    }
    const lg = k.legGeo(0.54, 0.095, F, 0xe8d8c0);
    for (const [x, z, ph] of [[0.3, 0.2, 0], [0.3, -0.2, 0.5], [-0.32, 0.2, Math.PI], [-0.32, -0.2, Math.PI + 0.5]]) parts.push(k.part(lg, x, 0.54, z, 'leg', { ph }));
    return k.centred({ geo: b.geometry(), parts }, -0.65, 0.92);
  }
  function santaBustInto(b, x, y, s, side = 1) {   // sat in the sleigh, facing +x
    b.ball(0.16 * s, 0.18 * s, 0.17 * s, x, y + 0.14 * s, 0, RED);
    b.ball(0.11 * s, 0.11 * s, 0.11 * s, x + 0.03 * s, y + 0.38 * s, 0, 0xffd3b4);
    b.ball(0.09 * s, 0.1 * s, 0.11 * s, x + 0.1 * s, y + 0.3 * s, 0, 0xffffff);
    b.torus(0.1 * s, 0.032 * s, Math.PI * 2, x, y + 0.46 * s, 0, 0xffffff, Math.PI / 2, 0, 0);
    b.cone(0.1 * s, 0.24 * s, x - 0.05 * s, y + 0.57 * s, 0, RED, 0, 0, 0.45);
    b.ball(0.045 * s, 0.045 * s, 0.045 * s, x - 0.13 * s, y + 0.68 * s, 0, 0xffffff);
    for (const z of [-1, 1]) {
      b.ball(0.016 * s, 0.02 * s, 0.012 * s, x + 0.12 * s, y + 0.42 * s, z * 0.05 * s, COAL);
      b.cap(0.04 * s, 0.16 * s, x + 0.12 * s, y + 0.17 * s, z * 0.13 * s, RED, 0, 0, -1.2);
      b.ball(0.05 * s, 0.045 * s, 0.045 * s, x + 0.23 * s, y + 0.2 * s, z * 0.12 * s, PINE);
    }
  }
  function buildSleigh() {   // Santa's sleigh, skimming low behind a reindeer (the crop duster's spot)
    const b = new VB(D), parts = [], fur = 0xa8744a, SX = -0.62, Y = 0.5;
    b.rbox(0.86, 0.24, 0.52, SX, Y + 0.14, 0, RED, 0.09);
    b.rbox(0.2, 0.42, 0.52, SX - 0.4, Y + 0.32, 0, RED, 0.08, 0, 0, 0.2);        // the high back
    b.ball(0.14, 0.17, 0.26, SX + 0.42, Y + 0.24, 0, RED);                       // the curled front
    b.rbox(0.9, 0.05, 0.56, SX, Y + 0.27, 0, GOLD, 0.02);
    for (const s of [-1, 1]) {
      b.cap(0.024, 1.0, SX + 0.02, Y - 0.12, s * 0.22, GOLD, 0, 0, Math.PI / 2);  // runners
      b.cap(0.024, 0.16, SX + 0.58, Y - 0.05, s * 0.22, GOLD, 0, 0, -0.7);
      for (const x of [-0.25, 0.25]) b.cap(0.018, 0.12, SX + x, Y - 0.03, s * 0.22, GOLD);
      b.cap(0.008, 0.7, 0.18, Y + 0.32, s * 0.1, 0x7a3a2a, 0, 0, Math.PI / 2 - 0.12);   // reins
    }
    santaBustInto(b, SX + 0.08, Y + 0.24, 1);
    b.ball(0.2, 0.24, 0.2, SX - 0.24, Y + 0.44, 0, 0x8a5a3a);                    // the sack...
    b.rbox(0.13, 0.13, 0.13, SX - 0.2, Y + 0.7, 0.05, 0x5bb4ff, 0.02, 0.2, 0.3, 0);   // ...with presents peeping out
    b.rbox(0.11, 0.11, 0.11, SX - 0.34, Y + 0.67, -0.07, 0x6bd864, 0.02, 0, 0.5, 0.2);
    deerInto(b, 0.62, Y - 0.24, 0.72, fur);
    const lg = k.legGeo(0.34, 0.034, fur, COAL);
    for (const [x, z, ph] of [[0.76, 0.08, 0], [0.76, -0.08, 0.6], [0.46, 0.08, Math.PI], [0.46, -0.08, Math.PI + 0.6]])
      parts.push(k.part(lg, x, Y + 0.14, z, 'flap', { axis: 'z', s: 1, rate: 13, ph, amp: 0.7 }));   // galloping on air
    return { geo: b.geometry(), parts };
  }
  function buildCaneLog(len) {   // a giant peppermint stick to ride (a log's length)
    const b = new VB(D), n = len * 4, w = len / n;
    for (let i = 0; i < n; i++) b.cyl(0.17, 0.17, w * 1.02, -len / 2 + w * (i + 0.5), 0, 0, i % 2 ? 0xffffff : RED, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.cyl(0.14, 0.14, 0.02, s * (len / 2 + 0.005), 0, 0, 0xffffff, 0, 0, Math.PI / 2);
      b.cyl(0.07, 0.07, 0.03, s * (len / 2 + 0.005), 0, 0, RED, 0, 0, Math.PI / 2);
    }
    return { geo: b.geometry(), parts: [] };
  }
  function buildFloe(len) {   // a long raft of ice with a seal pup along for the ride (a kayak's length)
    const b = new VB(D), x = -len / 2 + 0.28, S = 0xf4f6fb;
    b.rbox(len, 0.16, 0.62, 0, 0, 0, 0xb4e6fa, 0.07);
    b.rbox(len - 0.12, 0.06, 0.52, 0, 0.085, 0, 0xffffff, 0.03);
    b.ball(0.12, 0.07, 0.12, len / 2 - 0.2, 0.12, -0.12, 0xffffff);
    b.ball(0.2, 0.12, 0.14, x, 0.2, 0, S);                                    // the pup
    b.ball(0.12, 0.115, 0.115, x + 0.16, 0.33, 0, S);
    b.ball(0.05, 0.035, 0.06, x + 0.26, 0.31, 0, 0xdfe5f0);
    b.ball(0.02, 0.017, 0.024, x + 0.305, 0.325, 0, COAL);
    for (const s of [-1, 1]) {
      b.ball(0.02, 0.024, 0.016, x + 0.25, 0.37, s * 0.055, COAL);
      b.ball(0.08, 0.02, 0.045, x + 0.06, 0.13, s * 0.16, 0xdfe5f0, 0, s * 0.6, 0);
      b.ball(0.07, 0.02, 0.035, x - 0.2, 0.16, s * 0.05, 0xdfe5f0, 0, -s * 0.5, 0);
    }
    return { geo: b.geometry(), parts: [] };
  }
  const TRACTORS = [[0xd8323f, 0xffffff], [0x2f8a4a, GOLD], [0x3f8fe0, 0xffffff], [0xd8323f, GOLD]];
  function buildTraffic(kind, LEN) {
    if (kind === 'snowmen') return buildSnowmen();
    if (kind === 'bear') return buildBear();
    if (kind === 'reindeer') return buildReindeer();
    if (kind === 'penguins') return buildPenguins();
    if (kind.startsWith('tractor')) { const [c, h] = TRACTORS[+kind.slice(7)]; return k.buildTractor(c, h, false, false, true); }
    if (kind.startsWith('wagon')) { const [c, h] = TRACTORS[+kind.slice(5)]; return k.buildTractor(c, h, true, false, true); }
    if (kind.startsWith('kayak')) return buildFloe(+kind[5]);
    if (kind === 'bull') return buildMammoth();
    if (kind === 'combine') return k.buildCombine(false, true);
    if (kind === 'plane') return buildSleigh();
    return buildCaneLog(LEN[kind]);
  }
  // Which stand-in a mover wears, its own skin roll mixing the two kinds.
  function trafficKind(m) {
    if (m.kind.startsWith('tractor')) return m.skin < 0.45 ? 'snowmen' : m.kind;
    if (m.kind === 'cow') return m.skin < 0.5 ? 'bear' : 'reindeer';
    if (m.kind === 'geese') return 'penguins';
    return m.kind;
  }
  function presentInto(v, x, y, z, w, h, col, ribbon, turn = 0) {
    v.rbox(w, h, w, x, y + h / 2, z, col, 0.02, 0, turn, 0);
    v.rbox(w * 1.03, h * 1.02, w * 0.2, x, y + h / 2, z, ribbon, 0.01, 0, turn, 0);
    v.rbox(w * 0.2, h * 1.02, w * 1.03, x, y + h / 2, z, ribbon, 0.01, 0, turn, 0);
    for (const s of [-1, 1]) v.ball(w * 0.2, w * 0.1, w * 0.1, x + Math.cos(turn) * s * w * 0.17, y + h + w * 0.08, z - Math.sin(turn) * s * w * 0.17, ribbon, 0, turn, s * 0.5);
  }

  // ---------- the hoppers ----------
  function buildSanta() {   // Santa Claus: a round red coat, a great white beard, and his sack over one shoulder
    const SKIN = 0xffd3b4, W = 0xffffff, W_D = 0xe8edf5, R = 0xd8283a, BOOT = 0x2e2633;
    const group = new THREE.Group(), inner = new THREE.Group();
    group.add(inner);
    const b = new VB();
    for (const s of [-1, 1]) {
      b.ball(0.085, 0.06, 0.12, s * 0.1, 0.055, -0.03, BOOT);
      b.cap(0.062, 0.08, s * 0.1, 0.16, 0, R);
      b.torus(0.068, 0.024, Math.PI * 2, s * 0.1, 0.125, 0, W, Math.PI / 2, 0, 0);   // fluffy boot tops
      b.cap(0.056, 0.12, s * 0.23, 0.44, 0, R, 0, 0, s * 0.3);
      b.ball(0.062, 0.035, 0.062, s * 0.262, 0.345, -0.01, W);                 // cuffs
      b.ball(0.052, 0.052, 0.052, s * 0.275, 0.295, -0.015, 0x2f8a4a);        // green mittens
      b.ball(0.03, 0.036, 0.02, s * 0.08, 0.79, -0.212, 0x2a2420);
      b.ball(0.012, 0.013, 0.008, s * 0.08 + 0.01, 0.803, -0.229, W);
      b.rbox(0.085, 0.03, 0.03, s * 0.085, 0.85, -0.205, W, 0.013, 0, 0, -s * 0.18);   // jolly brows
      b.ball(0.044, 0.028, 0.012, s * 0.145, 0.735, -0.186, 0xff8f9c);         // rosy cheeks
      b.ball(0.07, 0.12, 0.1, s * 0.205, 0.75, 0.02, W);                       // side whiskers
      b.ball(0.078, 0.04, 0.042, s * 0.062, 0.698, -0.216, W, 0, 0, s * 0.3);  // moustache
      b.torus(0.034, 0.006, Math.PI * 2, s * 0.08, 0.782, -0.232, GOLD);        // little round spectacles
    }
    b.ball(0.25, 0.22, 0.225, 0, 0.42, 0, R);                                 // a big round coat
    b.torus(0.215, 0.036, Math.PI * 2, 0, 0.245, 0, W, Math.PI / 2, 0, 0);    // its furry hem...
    b.rbox(0.07, 0.3, 0.03, 0, 0.44, -0.212, W, 0.014, 0.05, 0, 0);           // ...and front
    b.cyl(0.253, 0.253, 0.05, 0, 0.38, 0, BOOT);                              // belt
    b.rbox(0.1, 0.075, 0.03, 0, 0.38, -0.25, GOLD, 0.012);
    b.rbox(0.055, 0.035, 0.034, 0, 0.38, -0.252, BOOT, 0.008);
    b.hiBall(0.225, 0.215, 0.21, 0, 0.78, 0, SKIN);
    b.ball(0.04, 0.035, 0.034, 0, 0.752, -0.226, 0xf5a08c);                   // a cherry nose
    b.ball(0.2, 0.15, 0.13, 0, 0.635, -0.085, W);                             // the beard
    b.ball(0.13, 0.12, 0.1, 0, 0.545, -0.125, W);
    b.ball(0.07, 0.07, 0.06, 0, 0.465, -0.17, W_D);
    b.ball(0.028, 0.014, 0.01, 0, 0.668, -0.212, 0xc2475f);                   // a smile in it
    b.torus(0.205, 0.045, Math.PI * 2, 0, 0.92, 0.005, W, Math.PI / 2 - 0.06, 0, 0);   // hat brim
    b.ball(0.2, 0.13, 0.195, 0, 0.97, 0.01, R);
    b.ball(0.17, 0.2, 0.15, 0.1, 0.42, 0.25, 0x9a6a42);                       // the sack
    b.cap(0.03, 0.06, 0.14, 0.62, 0.22, 0x7a4f2c, 0.4, 0, -0.3);
    b.rbox(0.07, 0.07, 0.07, 0.05, 0.62, 0.27, 0x5bb4ff, 0.012, 0.3, 0.4, 0);
    inner.add(b.mesh());
    const hat = new VB();                                                   // the floppy end of his hat, bobbing
    hat.cone(0.125, 0.24, 0.045, 0.09, 0, R, 0, 0, -0.45);
    hat.cap(0.045, 0.08, 0.135, 0.17, 0, R, 0, 0, -1.5);
    hat.ball(0.058, 0.058, 0.058, 0.215, 0.135, 0, W);
    return k.finishHero(group, inner, [k.wobble(inner, hat, 0, 1.02, 0.02, 1)]);
  }
  let shadesMat = null;
  function buildComet() {   // Comet: a young reindeer (id 'rudolph', his first name, in saves) with a scarf, a bell and star-shaped sunglasses
    const F = 0xb07a4c, F_D = 0x8a5a36, CREAM = 0xf3dfc2, A = 0xe2c79a, K = 0x2a2024, W = 0xffffff, SCARF = 0x2f9a5a;
    const group = new THREE.Group(), inner = new THREE.Group();
    group.add(inner);
    const b = new VB();
    for (const s of [-1, 1]) {
      b.ball(0.065, 0.045, 0.085, s * 0.09, 0.045, -0.02, K);                 // hooves
      b.cap(0.052, 0.1, s * 0.09, 0.17, 0, F);
      b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, F, 0, 0, s * 0.25);
      b.ball(0.044, 0.044, 0.044, s * 0.212, 0.31, -0.03, K);
      starInto(b, 0.53, s * 0.118, 0.825, -0.188, [RED, 0x2f9a4a, RED, 0x2f9a4a, s > 0 ? 0x2f9a4a : RED], RED);   // his sunglasses: the rims in red and green...
      for (let i = 0; i < 5; i++) b.ball(0.016, 0.016, 0.02, s * (0.212 + i * 0.001), 0.835, -0.135 + i * 0.03, i % 2 ? RED : 0x2f9a4a);   // ...and the arms, striped, back to his ears
      b.ball(0.038, 0.02, 0.01, s * 0.155, 0.725, -0.166, 0xff9e9e);
      b.cap(0.018, 0.17, s * 0.13, 1.06, 0.03, A, 0, 0, -s * 0.35);            // antlers...
      b.cap(0.015, 0.09, s * 0.205, 1.08, 0.03, A, 0, 0, -s * 1.15);           // ...with a fork or two
      b.cap(0.014, 0.08, s * 0.175, 1.19, 0.03, A, 0, 0, s * 0.35);
    }
    b.ball(0.17, 0.175, 0.145, 0, 0.36, 0, F);
    b.ball(0.11, 0.13, 0.04, 0, 0.35, -0.118, CREAM);
    b.hiBall(0.215, 0.195, 0.19, 0, 0.78, 0, F);
    b.ball(0.12, 0.09, 0.11, 0, 0.71, -0.135, CREAM);                         // muzzle
    b.torus(0.03, 0.008, Math.PI, 0, 0.675, -0.23, 0x9a4a3e, 0, 0, Math.PI);
    b.ball(0.046, 0.036, 0.034, 0, 0.752, -0.24, K);                          // nose
    b.ball(0.014, 0.008, 0.006, 0.012, 0.768, -0.27, 0x8a7a80);
    for (const x of [-0.016, 0, 0.016]) b.ball(0.012, 0.015, 0.02, x, 0.838, -0.2, x ? 0x2f9a4a : RED);   // the bridge of the glasses
    b.ball(0.055, 0.045, 0.05, 0, 0.965, -0.03, F_D);                         // a tuft
    b.torus(0.125, 0.042, Math.PI * 2, 0, 0.555, 0, SCARF, Math.PI / 2, 0, 0);
    b.rbox(0.075, 0.17, 0.035, 0.085, 0.45, -0.135, SCARF, 0.014, 0.1, 0, 0.1);
    b.rbox(0.077, 0.022, 0.037, 0.08, 0.4, -0.14, W, 0.006, 0.1, 0, 0.1);
    b.ball(0.034, 0.034, 0.034, 0, 0.52, -0.155, GOLD);                       // his bell
    b.ball(0.01, 0.01, 0.01, 0, 0.5, -0.182, K);
    inner.add(b.mesh());
    const wob = [];
    for (const s of [-1, 1]) {                                               // ears that flap
      const e = new VB();
      e.ball(0.085, 0.036, 0.045, s * 0.075, 0, 0, F, 0, 0, s * 0.2);
      e.ball(0.055, 0.02, 0.02, s * 0.075, 0.002, -0.032, 0xf2b8a4, 0, 0, s * 0.2);
      wob.push(k.wobble(inner, e, s * 0.18, 0.88, 0.02, s));
    }
    const tail = new VB();
    tail.ball(0.05, 0.05, 0.055, 0, 0, 0.03, CREAM);
    wob.push(k.wobble(inner, tail, 0, 0.29, 0.13, 1));
    const hero = k.finishHero(group, inner, wob);
    const lens = new VB();                                                   // the lenses: the tree's gold star, small, with a shine of its own
    for (const s of [-1, 1]) starInto(lens, 0.4, s * 0.118, 0.825, -0.214);
    const lg = lens.geometry();
    lg.deleteAttribute('color');                                             // (one colour, from its own material)
    shadesMat ??= k.toon({ color: 0xffd23f, emissive: 0xffa81a, emissiveIntensity: 0.55 });
    inner.add(new THREE.Mesh(lg, shadesMat));
    return hero;
  }
  function buildBunnyCaptain() {   // Captain Awesome in a pink bunny suit, and every bit as stern about it
    const SKIN = 0xf5caa8, W = 0xf6f4ef, W_D = 0xe4e0d8, P = 0xff9ecb, P_D = 0xf27fb4, P_L = 0xffe3f0;
    const group = new THREE.Group(), inner = new THREE.Group();
    group.add(inner);
    const b = new VB();
    for (const s of [-1, 1]) {
      b.ball(0.095, 0.062, 0.15, s * 0.1, 0.06, -0.05, P);                    // big bunny feet...
      for (const d of [-0.04, 0, 0.04]) b.ball(0.014, 0.014, 0.01, s * 0.1 + d, 0.075, -0.19, P_D);   // ...with toes
      b.cap(0.068, 0.09, s * 0.1, 0.18, 0, P);
      b.cap(0.058, 0.13, s * 0.225, 0.43, 0, P, 0, 0, s * 0.2);
      b.ball(0.058, 0.055, 0.058, s * 0.25, 0.31, -0.01, P_L);                // paws
      b.ball(0.034, 0.037, 0.02, s * 0.08, 0.78, -0.218, 0x2a2420);
      b.ball(0.014, 0.014, 0.008, s * 0.08 + 0.011, 0.791, -0.235, 0xffffff);
      b.rbox(0.095, 0.036, 0.034, s * 0.083, 0.838, -0.214, W, 0.014, 0, 0, s * 0.2);   // the brows say it all
      b.ball(0.042, 0.024, 0.01, s * 0.145, 0.722, -0.196, 0xff9e9e);
      b.ball(0.075, 0.042, 0.04, s * 0.058, 0.688, -0.22, W, 0, 0, s * 0.25);
    }
    b.ball(0.225, 0.22, 0.185, 0, 0.42, 0, P);                                // the suit
    b.ball(0.145, 0.16, 0.05, 0, 0.4, -0.15, P_L);                            // a pale tummy
    b.cap(0.007, 0.24, 0, 0.43, -0.198, P_D);                                 // its zip
    b.ball(0.016, 0.02, 0.01, 0, 0.545, -0.176, GOLD);
    b.hiBall(0.262, 0.255, 0.235, 0, 0.8, 0.025, P);                          // the hood...
    b.hiBall(0.205, 0.195, 0.19, 0, 0.775, -0.045, SKIN);                     // ...with his face looking out of it
    b.torus(0.192, 0.034, Math.PI * 2, 0, 0.785, -0.13, P_L);                 // its fluffy edge
    b.ball(0.036, 0.032, 0.03, 0, 0.745, -0.236, 0xeeac8c);
    b.ball(0.17, 0.12, 0.1, 0, 0.645, -0.13, W);                              // the big white beard, spilling out
    b.ball(0.115, 0.08, 0.075, 0, 0.585, -0.155, W_D);
    b.torus(0.03, 0.008, Math.PI, 0, 0.655, -0.225, 0x8a3a3a, 0, 0, Math.PI);
    inner.add(b.mesh());
    const wob = [];
    for (const s of [-1, 1]) {                                               // long ears, one of them folded over
      const e = new VB(), flop = s > 0;
      e.ball(0.062, 0.15, 0.042, 0, 0.12, 0, P, 0, 0, -s * 0.12);
      e.ball(0.034, 0.1, 0.012, 0, 0.12, -0.036, P_L, 0, 0, -s * 0.12);
      if (flop) { e.ball(0.058, 0.11, 0.04, 0.085, 0.235, -0.01, P, 0, 0, 1.9); e.ball(0.03, 0.075, 0.012, 0.09, 0.225, -0.046, P_L, 0, 0, 1.9); }
      else { e.ball(0.055, 0.11, 0.038, -0.03, 0.28, 0, P, 0, 0, 0.12); e.ball(0.03, 0.08, 0.012, -0.03, 0.27, -0.034, P_L, 0, 0, 0.12); }
      wob.push(k.wobble(inner, e, s * 0.11, 1.0, 0.03, s));
    }
    const t = new VB();
    t.ball(0.085, 0.085, 0.08, 0, 0, 0.05, 0xffffff);                         // a cotton tail
    wob.push(k.wobble(inner, t, 0, 0.27, 0.16, 1));
    const gm = k.guitarMesh();                                               // his guitar comes too
    gm.name = 'backGuitar';
    gm.position.set(0.02, 0.56, 0.235);
    gm.rotation.set(0.1, 0, -0.55);
    inner.add(gm);
    return k.finishHero(group, inner, wob);
  }

  // The Candy Cane Guitar: a peppermint swirl for a body, a candy cane for a neck, gold strings
  // and a green bow. Like the other guitar, the front faces +z and the neck points up.
  function buildCaneGuitar() {
    const v = new VB(0.8), W = 0xffffff;
    for (const [y, r, n] of [[0, 0.18, 6], [0.2, 0.125, 5]]) {   // two peppermints, one above the other
      v.ball(r, r, 0.055, 0, y, 0, W);
      v.torus(r * 0.97, 0.018, Math.PI * 2, 0, y, 0, RED);
      for (let i = 0; i < n; i++) {   // the swirl: curved red petals round the middle
        const a = i / n * Math.PI * 2;
        for (const f of [-1, 1]) for (const [q, off, len] of [[0.42, 0, 0.3], [0.72, 0.28, 0.3]]) v.ball(r * 0.16, r * len, 0.012, Math.cos(a + off) * r * q, y + Math.sin(a + off) * r * q, f * (0.05 - q * q * 0.022), RED, 0, 0, a + off - Math.PI / 2 + 0.55);
      }
    }
    starInto(v, 0.36, 0, 0.09, 0.062);                                        // a gold star where the sound hole would be
    caneInto(v, 0, 0.24, 0.005, 0.95, 0, 7);                                  // the neck
    v.rbox(0.09, 0.028, 0.025, 0, -0.085, 0.06, PINE, 0.008);                 // the bridge
    for (const x of [-0.015, -0.005, 0.005, 0.015]) v.cyl(0.0035, 0.0035, 0.36, x, 0.1, 0.066, GOLD);   // (over the body only: up the neck they would hide its stripes)
    for (const s of [-1, 1]) v.ball(0.05, 0.03, 0.025, s * 0.045, 0.32, 0.045, PINE, 0, 0, s * 0.35);   // the bow
    v.ball(0.022, 0.022, 0.022, 0, 0.32, 0.062, GOLD);
    return v.mesh();
  }

  // ---------- on the farm ----------
  // A string of fairy lights along pts ([x, y, z]...), sagging between them. glow: how big a halo every third one gets after dark.
  function fairyLights(g, pts, { per = 4, sag = 0.08, size = 0.045, glow = 0.42, wire = 0x2f5a3a } = {}) {
    const w = new VB(0.4), bulbs = bulbSet(g);
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * sag, a[2] + (b[2] - a[2]) * u];
      for (let j = 0; j < per; j++) {
        const p = at(j / per), q = at((j + 1) / per), d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), len = d.length();
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        w.add(k.prim('wire', () => new THREE.CylinderGeometry(0.007, 0.007, 1, 5)), wire, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, e.x, e.y, e.z, 1, len, 1);
        const c = BULBS[n % BULBS.length], [x, y, z] = at((j + 0.5) / per);
        bulbs.add(x, y - size, z, size, c);
        if (glow && n % 3 === 0) k.glowAt(g, x, y - size, z, c, glow);
        n++;
      }
    }
    bulbs.done();
    const wires = w.mesh();
    wires.castShadow = false;
    g.add(wires);
  }
  // Glowing stars on slender posts, turning slowly. v: the piece's own builder, for the posts. Returns their tick.
  function starPosts(g, v, spots, h, r) {
    const b = new VB(0.6);
    starInto(b, 1);
    const geo = b.geometry(), stars = spots.map(([x, z], i) => {
      v.cyl(0.028, 0.04, h, x, h / 2, z, 0xf2f6ff);
      v.cyl(0.085, 0.1, 0.05, x, 0.04, z, SNOW);
      v.torus(0.045, 0.02, Math.PI * 2, x, h * 0.8, z, RED, Math.PI / 2, 0, 0);
      const m = new THREE.Mesh(geo, k.GLOW_VMAT);
      m.position.set(x, h + 0.2, z);
      g.add(m);
      k.glowAt(g, x, h + 0.2, z, 0xffdc6a, 1.35);
      k.lamps.push({ o: m, r, s: 0.95 });   // (not a torch: those go out by day)
      return m;
    });
    return t => stars.forEach((m, i) => { m.rotation.y = Math.sin(t * 0.8 + i * 1.3) * 0.7; });
  }
  function buildXmasTree(g) {   // a big snowy tree, lit from top to bottom, with presents under it
    const v = new VB(0.6), bulbs = bulbSet(g);
    v.cyl(0.62, 0.7, 0.07, 0, 0.02, 0, SNOW);
    v.cyl(0.11, 0.14, 0.4, 0, 0.2, 0, WOOD_D);
    const TIERS = [[0.78, 0.78, 0.68], [0.64, 0.72, 1.12], [0.49, 0.64, 1.54], [0.33, 0.54, 1.92]];
    TIERS.forEach(([r, h, y], i) => {
      v.cone(r, h, 0, y, 0, i % 2 ? PINE : PINE_D, 0, i * 0.5, 0);
      v.cone(r * 0.6, h * 0.5, 0, y + h * 0.27, 0, SNOW, 0, i * 0.5 + 0.2, 0);   // snow on each tier
    });
    const at = (y0, r, a) => [Math.cos(a) * r, y0, Math.sin(a) * r];
    for (let i = 0; i < 26; i++) {   // lights winding down and round
      const u = i / 25, a = i * 0.98, tier = TIERS[Math.min(3, Math.floor((1 - u) * 4))], y = tier[2] - tier[1] * 0.4 + ((1 - u) * 4 % 1) * 0.16, r = tier[0] * (0.93 - ((1 - u) * 4 % 1) * 0.2);
      const c = BULBS[i % BULBS.length], [x, , z] = at(y, r, a);
      bulbs.add(x, y, z, 0.05, c);
      if (i % 4 === 0) k.glowAt(g, x * 1.05, y, z * 1.05, c, 0.55);
    }
    bulbs.done();
    for (let i = 0; i < 14; i++) {   // baubles
      const [r, h, y] = TIERS[i % 4], a = i * 2.4 + 0.5;
      v.ball(0.06, 0.06, 0.06, Math.cos(a) * r * 0.82, y - h * 0.3, Math.sin(a) * r * 0.82, [RED, GOLD, 0x5bb4ff, 0xffffff][i % 4]);
    }
    presentInto(v, 0.55, 0.03, 0.5, 0.3, 0.24, 0x5bb4ff, 0xffffff, 0.4);
    presentInto(v, -0.52, 0.03, 0.52, 0.26, 0.3, RED, GOLD, -0.3);
    presentInto(v, 0.12, 0.03, 0.72, 0.22, 0.16, 0xffffff, RED, 0.15);
    g.add(v.mesh());
    const star = new VB(0.6);   // the star on top
    starInto(star, 1);
    const s = lit(star);
    s.position.y = 2.42;
    g.add(s);
    k.glowAt(g, 0, 2.42, 0.05, 0xffe066, 1.7);
    k.lamps.push({ o: s, r: 2.1, s: 0.95, c: [1, 0.9, 0.7] });
    return t => { twinkle(t); s.rotation.y = t * 0.9; };
  }
  function buildCabin(g) {   // Santa's Cabin: logs and gingerbread trim under a thick quilt of snow
    const v = new VB(0.6), LOG = 0xb9743f, LOG_D = 0x9c5e31, END = 0xf0c48a, W = 2.3, DP = 1.7, H = 1.08, r = 0.09;
    v.rbox(W + 0.5, 0.08, DP + 0.6, 0, 0.02, 0.05, SNOW, 0.04);
    const logs = Math.round(H / (r * 2));
    for (let i = 0; i < logs; i++) {
      const y = 0.08 + r + i * r * 2, c = i % 2 ? LOG : LOG_D;
      for (const s of [-1, 1]) {
        v.cyl(r, r, W + 0.2, 0, y, s * DP / 2, c, 0, 0, Math.PI / 2);
        v.cyl(r, r, DP + 0.2, s * W / 2, y + r * 0.5, 0, c, Math.PI / 2, 0, 0);
        for (const e of [-1, 1]) v.cyl(r * 0.75, r * 0.75, 0.02, e * (W / 2 + 0.105), y, s * DP / 2, END, 0, 0, Math.PI / 2);
      }
    }
    v.rbox(W - 0.1, H, DP - 0.1, 0, 0.08 + H / 2, 0, LOG_D, 0.02);
    const top = 0.08 + logs * r * 2, rise = (DP + 0.6) / Math.sqrt(3) / 2 * 0.78;
    v.roof(DP + 0.6, W + 0.5, 0.78, 0, top + rise, 0, 0xc23a3f);
    v.roof(DP + 0.62, W + 0.36, 0.8, 0, top + rise + 0.09, 0, SNOW);                 // the snow on it
    for (let i = 0; i < 9; i++) v.ball(0.15, 0.09, 0.1, -W / 2 - 0.12 + i * (W + 0.24) / 8, top + 0.02, DP / 2 + 0.3, SNOW);   // drooping over the eaves
    for (let i = 0; i < 6; i++) v.cone(0.025, 0.14 + (i % 3) * 0.05, -W / 2 + 0.1 + i * 0.42, top - 0.12, DP / 2 + 0.33, ICE, Math.PI, 0, 0);   // icicles
    v.rbox(0.36, 0.95, 0.36, 0.7, top + 0.62, -0.25, 0xb4574a, 0.05);                 // chimney
    v.rbox(0.44, 0.12, 0.44, 0.7, top + 1.12, -0.25, SNOW, 0.05);
    v.rbox(0.5, 0.76, 0.07, 0, 0.46, DP / 2 + 0.1, 0x2f8a4a, 0.05);                   // a green door...
    v.ball(0.03, 0.03, 0.03, 0.16, 0.44, DP / 2 + 0.16, GOLD);
    v.torus(0.12, 0.04, Math.PI * 2, 0, 0.62, DP / 2 + 0.16, PINE_D);                  // ...with a wreath
    v.ball(0.05, 0.035, 0.03, 0, 0.51, DP / 2 + 0.19, RED);
    for (const a of [0.6, 2.2, 3.9, 5.3]) v.ball(0.018, 0.018, 0.018, Math.cos(a) * 0.12, 0.62 + Math.sin(a) * 0.12, DP / 2 + 0.2, RED);
    v.rbox(0.8, 0.06, 0.46, 0, 0.05, DP / 2 + 0.36, 0xc0565a, 0.02);                   // a red mat
    for (const s of [-1, 1]) {
      v.rbox(0.44, 0.42, 0.05, s * 0.72, 0.68, DP / 2 + 0.1, 0xffffff, 0.03);         // window frames
      v.rbox(0.5, 0.07, 0.12, s * 0.72, 0.45, DP / 2 + 0.13, SNOW, 0.03);
      caneInto(v, s * 0.42, 0.06, DP / 2 + 0.4, 2.1, 0);                               // candy cane posts
    }
    v.rbox(0.86, 0.24, 0.06, 0, top - 0.06, DP / 2 + 0.2, 0xfff1d8, 0.05);             // a sign: a snowflake between two bells
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) v.cap(0.012, 0.13, 0, top - 0.06, DP / 2 + 0.24, 0x5bb4ff, 0, 0, a);
    for (const s of [-1, 1]) v.ball(0.045, 0.045, 0.03, s * 0.25, top - 0.06, DP / 2 + 0.24, GOLD);
    snowmanInto(v, 1.42, 0.02, 0.98, 0.72, RED);                                      // someone's on the doorstep
    g.add(v.mesh());
    const win = new VB(0.6);                                                        // warm windows
    for (const s of [-1, 1]) win.rbox(0.34, 0.32, 0.06, s * 0.72, 0.68, DP / 2 + 0.11, 0xffd88a, 0.02);
    const panes = lit(win);
    g.add(panes);
    const bars = new VB(0.6);
    for (const s of [-1, 1]) { bars.rbox(0.03, 0.34, 0.03, s * 0.72, 0.68, DP / 2 + 0.15, 0xffffff, 0.01); bars.rbox(0.36, 0.03, 0.03, s * 0.72, 0.68, DP / 2 + 0.15, 0xffffff, 0.01); }
    g.add(bars.mesh());
    for (const s of [-1, 1]) k.glowAt(g, s * 0.72, 0.68, DP / 2 + 0.3, 0xffc266, 1.3);
    const spot = new THREE.Object3D();
    spot.position.set(0, 0.5, DP / 2 + 0.6);
    g.add(spot);
    k.lamps.push({ o: spot, r: 2.7, s: 1.1, torch: true, ph: 2 });
    const z = DP / 2 + 0.36;
    fairyLights(g, [[-W / 2 - 0.2, top + 0.0, z], [-0.55, top - 0.02, z], [0.55, top - 0.02, z], [W / 2 + 0.2, top + 0.0, z]], { per: 5, sag: 0.1 });
    const puff = new THREE.SphereGeometry(0.13, 10, 8), mat = new THREE.MeshBasicMaterial({ color: 0xf2f6ff, transparent: true, opacity: 0.55, depthWrite: false });
    const smoke = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(puff, mat); m.layers.set(k.GLOW_LAYER); g.add(m); return [m, i / 4]; });
    return t => {
      twinkle(t);
      for (const [m, ph] of smoke) {   // smoke from the chimney, growing as it drifts up and away
        const u = (t * 0.22 + ph) % 1;
        m.position.set(0.7 + Math.sin(u * 4 + ph * 6) * 0.1 + u * 0.35, top + 1.2 + u * 1.3, -0.25);
        m.scale.setScalar(u < 0.12 ? u * 6 : (0.72 + u * 1.3) * Math.min(1, (1 - u) * 4));
      }
    };
  }
  // The skating rink: an oval of ice in a bank of snow, fairy lights set into the ice all round
  // its edge, a glowing star on a post at each corner, a little bench and a stack of spare skates. RINK: the ice's half-sizes.
  const RINK = [2.95, 1.95];
  function buildRink(g) {
    const [RX, RZ] = RINK, v = new VB(0.5), disc = () => k.prim('disc48', () => new THREE.CylinderGeometry(1, 1, 0.1, 48));
    v.add(disc(), SNOW_D, 0, -0.02, 0, 0, 0, 0, RX + 0.34, 1, RZ + 0.34);
    v.add(disc(), 0xa9d8fb, 0, 0.0, 0, 0, 0, 0, RX, 1, RZ);
    v.add(disc(), 0xc3e6ff, 0.1, 0.006, -0.05, 0, 0, 0, RX * 0.8, 1, RZ * 0.78);
    for (let i = 0; i < 9; i++) {                                                 // skate marks
      const a = i * 0.7, q = 0.35 + (i % 4) * 0.14;
      v.rbox(0.7, 0.004, 0.018, Math.cos(a) * RX * q, 0.058, Math.sin(a) * RZ * q, 0xffffff, 0.001, 0, -a + 1.3, 0);
    }
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) v.rbox(0.95, 0.005, 0.05, 0, 0.0585, 0, 0x8fd2f0, 0.002, 0, a, 0);   // a snowflake frozen into the middle
    for (let i = 0; i < 40; i++) {                                                 // the snow bank, open at the front
      const a = i / 40 * Math.PI * 2;
      if (Math.abs(a - Math.PI / 2) < 0.3) continue;
      v.ball(0.24, 0.13 + (i % 3) * 0.025, 0.2, Math.cos(a) * (RX + 0.2), 0.06, Math.sin(a) * (RZ + 0.2), i % 2 ? SNOW : 0xe9f1fd, 0, -a, 0);
    }
    v.rbox(1.1, 0.03, 0.42, 0, 0.02, RZ + 0.32, 0xc0565a, 0.015);                   // a red mat at the way on
    const posts = [[-RX - 0.15, -RZ - 0.02], [RX + 0.15, -RZ - 0.02], [RX + 0.15, RZ + 0.02], [-RX - 0.15, RZ + 0.02]];
    const turn = starPosts(g, v, posts, 1.15, 2.7), edge = bulbSet(g), N = 48;
    for (let i = 0; i < N; i++) {                                                  // the lights in the ice's edge
      const a = i / N * Math.PI * 2, x = Math.cos(a) * (RX - 0.13), z = Math.sin(a) * (RZ - 0.13), c = BULBS[i % BULBS.length];
      edge.add(x, 0.055, z, 0.055, c);
      if (i % 3 === 0) k.glowAt(g, x, 0.09, z, c, 0.6);
    }
    edge.done();
    v.rbox(0.9, 0.06, 0.26, -1.55, 0.3, RZ + 0.62, WOOD, 0.02);                     // the bench
    for (const s of [-1, 1]) v.rbox(0.06, 0.28, 0.22, -1.55 + s * 0.36, 0.14, RZ + 0.62, WOOD_D, 0.02);
    for (const [x, c] of [[-1.75, 0xffffff], [-1.45, RED]]) for (const d of [-0.055, 0.055]) {   // spare skates on it
      v.rbox(0.075, 0.13, 0.08, x + d, 0.42, RZ + 0.58, c, 0.02);
      v.rbox(0.075, 0.06, 0.16, x + d, 0.38, RZ + 0.62, c, 0.02);
      v.rbox(0.014, 0.03, 0.2, x + d, 0.335, RZ + 0.62, 0xb8c4d4, 0.004);
    }
    g.add(v.mesh());
    return t => { twinkle(t); turn(t); };
  }
  // The Ice Pond: the pond's edge banked in snow, crystals that glow in pastel colours all
  // round it, fairy lights strung from one to the next, and glowing stars in place of its
  // torches (at: their angles). (v: the pond's own builder.)
  function dressIcePond(g, v, rx, rz, at, clear) {
    const turn = starPosts(g, v, at.map(a => [Math.cos(a) * (rx + 0.5), Math.sin(a) * (rz + 0.45)]), 0.95, 2.2);
    for (let i = 0; i < 30; i++) {
      const a = i / 30 * Math.PI * 2;
      v.ball(0.2, 0.1 + (i % 3) * 0.02, 0.17, Math.cos(a) * (rx + 0.16), 0.03, Math.sin(a) * (rz + 0.16), i % 2 ? SNOW : 0xe6f0fd, 0, -a, 0);
    }
    for (const [a, q, s] of [[0.5, 0.78, 1], [1.9, 0.8, 0.8], [3.4, 0.74, 1.1], [4.6, 0.82, 0.9], [5.6, 0.7, 0.75]]) {   // plates of ice drifting at the edge
      v.add(k.prim('hexplate', () => new THREE.CylinderGeometry(1, 1, 1, 7)), 0xe4f8ff, Math.cos(a) * rx * q, 0.06, Math.sin(a) * rz * q, 0, a, 0, 0.26 * s, 0.03, 0.2 * s);
    }
    const all = new VB(0.6), tips = [], COL = [0x8fe4ff, 0xc9a8ff, 0xff9fe0, 0x8fffd8, 0xffe08f, 0x9fb8ff];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2;
      if (clear(a)) continue;                                                    // not where you fish from
      const x = Math.cos(a) * (rx + 0.42), z = Math.sin(a) * (rz + 0.4), c = COL[i % COL.length], shard = k.prim('shard', () => new THREE.ConeGeometry(1, 1, 6));
      for (const [dx, dz, h, w, lean] of [[0, 0, 0.62, 0.1, 0], [0.11, 0.04, 0.38, 0.075, -0.3], [-0.1, 0.05, 0.42, 0.075, 0.28], [0.02, -0.1, 0.3, 0.06, 0.1]]) all.add(shard, c, x + dx, h / 2, z + dz, 0, 0, lean, w, h, w);
      const m = new THREE.Object3D();
      m.position.set(x, 0, z);
      g.add(m);
      tips.push([x, 0.66, z]);
      k.glowAt(g, x, 0.35, z, c, 1.25);
      const col = new THREE.Color(c);
      k.lamps.push({ o: m, r: 0.95, s: 0.8, c: [0.4 + col.r * 0.6, 0.4 + col.g * 0.6, 0.4 + col.b * 0.6] });
    }
    g.add(lit(all));
    if (tips.length > 2) fairyLights(g, tips, { per: 4, sag: 0.16, size: 0.035, glow: 0, wire: 0xdfeaf8 });
    return t => { twinkle(t); turn(t); };
  }

  // The noticeboard's bulbs: a bauble, a candy cane and a star.
  function bulbGeos() {
    const a = new VB(0.6), c = new VB(0.5), s = new VB(0.6);
    a.ball(0.066, 0.066, 0.066, 0, 0, 0, 0xff4b5c);
    a.cyl(0.018, 0.018, 0.03, 0, 0.072, 0, GOLD);
    caneInto(c, -0.02, -0.07, 0, 0.42, 0);
    for (let i = 0; i < 5; i++) { const q = i * Math.PI * 0.4 + Math.PI / 2; s.cone(0.026, 0.07, Math.cos(q) * 0.04, Math.sin(q) * 0.04, 0, 0xffe066, 0, 0, q - Math.PI / 2); }
    s.ball(0.034, 0.034, 0.026, 0, 0, 0, 0xfff3a8);
    return [a.geometry(), c.geometry(), s.geometry()];
  }

  // ---------- the poster ----------
  function flake(c, x, y, r, rot, col, w) {
    c.save();
    c.translate(x, y); c.rotate(rot);
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.moveTo(0, 0); c.lineTo(0, -r);
      for (const q of [0.45, 0.72]) for (const s of [-1, 1]) { c.moveTo(0, -r * q); c.lineTo(s * r * 0.24, -r * (q + 0.2)); }
      c.stroke();
    }
    c.restore();
  }
  function drawPoster(c, w, h, t0, P) {   // P: the poster's lettering tools, and its words
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#17306b'); g.addColorStop(0.65, '#3f74c4'); g.addColorStop(1, '#8fc4f0');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(w * 0.86, 56, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255, 255, 255, .85)';
    for (let i = 0; i < 46; i++) { c.beginPath(); c.arc((i * 97 + Math.sin(t0 + i) * 8) % w, (i * 61 + t0 * 6) % h, 1.6 + (i % 3), 0, Math.PI * 2); c.fill(); }   // falling snow
    c.fillStyle = '#dcebfc'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.8); c.quadraticCurveTo(w * 0.28, h * 0.66, w * 0.6, h * 0.82); c.quadraticCurveTo(w * 0.82, h * 0.9, w, h * 0.74); c.lineTo(w, h); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.92); c.quadraticCurveTo(w * 0.4, h * 0.8, w, h * 0.93); c.lineTo(w, h); c.fill();
    c.strokeStyle = '#1b2f55'; c.lineWidth = 4; c.lineJoin = 'round';
    const tx = 62, ty = h - 30;                                                  // a lit tree
    c.fillStyle = '#7a4f2c'; c.fillRect(tx - 7, ty - 12, 14, 18);
    for (const [r, y] of [[46, 0], [37, -34], [27, -64]]) { c.fillStyle = '#2f8a4a'; c.beginPath(); c.moveTo(tx - r, ty - 10 + y); c.lineTo(tx + r, ty - 10 + y); c.lineTo(tx, ty - 66 + y); c.closePath(); c.fill(); c.stroke(); }
    [[-24, -22], [4, -18], [26, -24], [-14, -54], [15, -52], [0, -86], [-6, -38]].forEach(([x, y], i) => { c.fillStyle = ['#ff4b5c', '#ffd23f', '#5bc8ff', '#ffffff'][i % 4]; c.beginPath(); c.arc(tx + x, ty + y, 5, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = '#ffe066'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 6 : 14; c.lineTo(tx + Math.cos(a) * r, ty - 134 + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke();
    const sx = w - 62, sy = h - 40;                                              // a snowman
    c.fillStyle = '#ffffff';
    for (const [y, r] of [[0, 32], [-42, 23], [-74, 17]]) { c.beginPath(); c.arc(sx, sy + y, r, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = '#e0323f'; c.beginPath(); c.roundRect(sx - 20, sy - 62, 40, 10, 5); c.fill(); c.stroke();
    c.fillStyle = '#1b2f55'; c.fillRect(sx - 14, sy - 112, 28, 24); c.fillRect(sx - 22, sy - 92, 44, 6);
    for (const s of [-1, 1]) { c.beginPath(); c.arc(sx + s * 6, sy - 78, 2.6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#ff8a2a'; c.beginPath(); c.moveTo(sx, sy - 75); c.lineTo(sx - 20, sy - 70); c.lineTo(sx, sy - 69); c.closePath(); c.fill();
    flake(c, 60, 66, 34, t0 * 0.2, '#e8f7ff', 5);
    flake(c, w * 0.72, 40, 17, -t0 * 0.15, '#cfeeff', 3.4);
    P.text(P.title, w / 2, 122, 58, '#ffffff', w - 70, -0.03);
    P.text(P.sub, w / 2, 186, 30, '#ffd9df', w - 150, 0.015);
    P.pill(P.left, w / 2, 256, 32, '#fff8ec', '#d8283a');
    c.font = P.font(20, 600); c.fillStyle = '#24508f'; c.textAlign = 'center';
    c.fillText(P.tap, w / 2, h - 24);
  }

  return { buildCaneGuitar, snowflakeGeo, caneGeo, floeGeo, buildTraffic, trafficKind, presentInto, buildSanta, buildComet, buildBunnyCaptain, buildXmasTree, buildCabin, buildRink, RINK, dressIcePond, bulbGeos, drawPoster };
}
