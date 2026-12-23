// Betty Lou's farm tune: 8-bit vaporwave bluegrass, synthesized live with WebAudio.
// No audio files. Bluegrass parts (banjo roll, boom-chick bass, mandolin chop,
// fiddle) are played on chiptune voices (thin pulse, triangle, square, noise) over
// jazzy vaporwave chords, then run through a tape wobble, a dusty low-pass, an
// echo and a soft reverb. D major, 84 BPM, 32 bars (about 90 s) on a loop:
// A (band only), A (fiddle comes in), B, A.
//
// Hop Supporters can switch to other versions, all the same chords and fiddle tune:
// drum and bass (a two-step break at double time, 168, a reese bass, no swing), Farm
// House (minimal house at 125) and Psy Farm (psytrance at 144). The tempo changes over
// on a bar line, and the song carries on from the same bar.
//
// Players can buy other keys and scales: setKey(n, scale) moves every note n semitones
// (-6..5) from D and into the scale (see SCALES), on a bar line, and the game's hopper
// sounds follow the same key (see `key` and `scale`).

const SWING = 0.06;                 // a touch of lilt on the off-sixteenths
const STYLES = {
  classic: { bpm: 84, swing: SWING }, dnb: { bpm: 84, swing: 0 }, house: { bpm: 125, swing: 0 }, psy: { bpm: 144, swing: 0 },
  organ: { bpm: 84, swing: SWING },   // the spooky farm's: not a choice, the song goes there by itself
  winter: { bpm: 116, swing: 0.1 },   // Winter Wonderland's: everyone's to choose, and the snowy road plays a bigger version of it
};
export const SONGS = ['classic', 'dnb', 'house', 'psy'];   // the songs with a fish to catch in each (Fishing Mastery)
export const SEASONAL = ['winter'];                          // and the extras, for everyone
const stepOf = st => 60 / STYLES[st].bpm / 4;   // one sixteenth note, in seconds

// Chords as MIDI note lists (low to high). A: I-vi-IV-V with sevenths and ninths.
const C = {
  Dmaj7: [50, 54, 57, 61], Bm9: [47, 50, 54, 57, 61], Gmaj7: [43, 47, 50, 54],
  A7sus: [45, 50, 52, 55], A7: [45, 49, 52, 55], Em7: [40, 43, 47, 50],
  Fsm7: [42, 45, 49, 52], Em9: [40, 43, 47, 50, 54], A13: [45, 49, 55, 59, 66],
  DoverFs: [42, 50, 54, 57],
};
const A_PROG = [C.Dmaj7, C.Bm9, C.Gmaj7, C.A7sus, C.Dmaj7, C.Bm9, C.Em7, C.A7];
const B_PROG = [C.Gmaj7, C.Fsm7, C.Em9, C.A13, C.DoverFs, C.Gmaj7, C.A7sus, C.A7];

// Fiddle tune: per bar, [sixteenth, midi note, length in sixteenths].
const A_TUNE = [
  [[0, 74, 4], [4, 73, 2], [6, 71, 2], [8, 69, 6], [14, 66, 2]],
  [[0, 66, 3], [3, 69, 1], [4, 71, 4], [8, 74, 4], [12, 73, 4]],
  [[0, 71, 6], [6, 69, 2], [8, 67, 4], [12, 66, 4]],
  [[0, 64, 4], [4, 66, 2], [6, 67, 2], [8, 69, 8]],
  [[0, 78, 4], [4, 76, 2], [6, 74, 2], [8, 73, 4], [12, 74, 4]],
  [[0, 71, 4], [4, 69, 4], [8, 66, 4], [12, 69, 4]],
  [[0, 67, 4], [4, 71, 2], [6, 69, 2], [8, 67, 4], [12, 64, 4]],
  [[0, 69, 8], [8, 61, 2], [10, 64, 2], [12, 66, 2], [14, 69, 2]],
];
const B_TUNE = [
  [[0, 71, 4], [4, 74, 4], [8, 78, 8]],
  [[0, 76, 4], [4, 73, 4], [8, 69, 8]],
  [[0, 71, 2], [2, 74, 2], [4, 78, 4], [8, 76, 4], [12, 74, 4]],
  [[0, 73, 8], [8, 71, 4], [12, 69, 4]],
  [[0, 66, 4], [4, 69, 4], [8, 74, 8]],
  [[0, 74, 2], [2, 76, 2], [4, 74, 4], [8, 71, 4], [12, 67, 4]],
  [[0, 69, 6], [6, 71, 2], [8, 74, 8]],
  [[0, 73, 4], [4, 71, 4], [8, 69, 4], [12, 67, 4]],
];
// Song form: which progression and whether the fiddle plays, per 8-bar section.
const FORM = [[A_PROG, null], [A_PROG, A_TUNE], [B_PROG, B_TUNE], [A_PROG, A_TUNE]];
// Banjo forward roll: which chord tone (lowest = 0) each sixteenth picks.
const ROLL = [0, 1, 2, 0, 1, 2, 0, 3, 1, 2, 3, 1, 2, 3, 1, 2];

// The drum and bass break, one bar per string, a character per sixteenth (of the
// 84 grid, so an eighth note at 168): K kick, S the backbeat snare, g a ghost
// snare, r a snare roll. Bar 4 of every 4 is a fill.
const BREAKS = [
  'K.S..KS.K.S..KS.',
  'K.S.gKS.K.Sg.KS.',
  'K.S..KS.KgS..KSg',
  'K.S.gKS.K.SrrSrr',
];
// How hard each hit is to tap along with when fishing (see the game's startReel).
export function breakHit(step) {
  const s = ((step % 16) + 16) % 16, c = BREAKS[Math.floor(step / 16) % 4][s];
  if (c === '.') return 0;
  return c === 'S' ? 1 : c === 'K' ? (s % 4 === 0 ? 2 : 5) : c === 'g' ? 7 : 8;
}

// Psy Farm's own melody, over the same chords, and different in every section: a call and answer
// to open, then the hook (rolling sixteenths that climb through each chord and land on a long
// note), long floating notes through the bridge that wind up into the last section, and the hook
// again, higher and busier. Written an octave up, like the fiddle tune; the lead plays it an octave
// down. Every note here is a note the fishing reel can ask for, and the one a catch sings.
const PSY_INTRO = [
  [[0, 74, 3], [3, 73, 1], [4, 69, 4], [8, 66, 2], [10, 69, 2], [12, 74, 4]],
  [[0, 73, 2], [2, 71, 2], [4, 69, 4], [8, 66, 4], [12, 62, 4]],
  [[0, 71, 3], [3, 69, 1], [4, 67, 4], [8, 71, 2], [10, 74, 2], [12, 78, 4]],
  [[0, 76, 2], [2, 74, 2], [4, 76, 4], [8, 69, 8]],
  [[0, 74, 3], [3, 76, 1], [4, 78, 4], [8, 81, 2], [10, 78, 2], [12, 74, 4]],
  [[0, 78, 2], [2, 76, 2], [4, 73, 4], [8, 71, 4], [12, 69, 4]],
  [[0, 67, 3], [3, 69, 1], [4, 71, 4], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
  [[0, 76, 4], [4, 73, 4], [8, 69, 4], [12, 73, 2], [14, 76, 2]],
];
const PSY_HOOK = [
  [[0, 74, 1], [1, 73, 1], [2, 74, 1], [3, 78, 1], [4, 81, 2], [6, 78, 2], [8, 76, 1], [9, 74, 1], [10, 73, 2], [12, 74, 2], [14, 69, 2]],
  [[0, 71, 2], [2, 74, 2], [4, 78, 2], [6, 76, 1], [7, 74, 1], [8, 73, 4], [12, 71, 2], [14, 69, 2]],
  [[0, 67, 1], [1, 71, 1], [2, 74, 1], [3, 79, 1], [4, 78, 2], [6, 74, 2], [8, 71, 2], [10, 74, 2], [12, 78, 2], [14, 79, 2]],
  [[0, 81, 4], [4, 79, 2], [6, 76, 2], [8, 74, 2], [10, 76, 2], [12, 69, 4]],
  [[0, 74, 1], [1, 76, 1], [2, 78, 1], [3, 81, 1], [4, 86, 4], [8, 85, 2], [10, 81, 2], [12, 78, 2], [14, 76, 2]],
  [[0, 78, 2], [2, 76, 1], [3, 74, 1], [4, 73, 2], [6, 74, 2], [8, 71, 4], [12, 73, 2], [14, 74, 2]],
  [[0, 76, 1], [1, 74, 1], [2, 71, 1], [3, 67, 1], [4, 71, 2], [6, 74, 2], [8, 79, 2], [10, 78, 2], [12, 76, 2], [14, 74, 2]],
  [[0, 73, 2], [2, 76, 2], [4, 79, 2], [6, 81, 2], [8, 85, 4], [12, 81, 2], [14, 79, 2]],
];
const PSY_FLOAT = [
  [[0, 78, 6], [6, 79, 2], [8, 83, 8]],
  [[0, 81, 6], [6, 78, 2], [8, 76, 4], [12, 73, 4]],
  [[0, 71, 4], [4, 74, 4], [8, 78, 4], [12, 79, 2], [14, 78, 2]],
  [[0, 76, 6], [6, 78, 2], [8, 81, 4], [12, 83, 4]],
  [[0, 81, 3], [3, 78, 3], [6, 74, 2], [8, 78, 3], [11, 81, 3], [14, 86, 2]],
  [[0, 83, 3], [3, 79, 3], [6, 74, 2], [8, 79, 3], [11, 83, 3], [14, 86, 2]],
  [[0, 81, 3], [3, 79, 3], [6, 76, 2], [8, 74, 2], [10, 76, 2], [12, 79, 2], [14, 81, 2]],
  [[0, 85, 2], [2, 81, 2], [4, 79, 2], [6, 76, 2], [8, 73, 1], [9, 76, 1], [10, 79, 1], [11, 81, 1], [12, 85, 4]],
];
const PSY_HOOK2 = [
  [[0, 81, 2], [2, 78, 1], [3, 81, 1], [4, 86, 2], [6, 85, 2], [8, 81, 2], [10, 78, 1], [11, 76, 1], [12, 74, 2], [14, 78, 2]],
  [[0, 83, 3], [3, 81, 1], [4, 78, 2], [6, 74, 2], [8, 73, 2], [10, 74, 1], [11, 78, 1], [12, 81, 4]],
  [[0, 79, 2], [2, 83, 2], [4, 86, 2], [6, 83, 1], [7, 79, 1], [8, 78, 2], [10, 79, 2], [12, 83, 4]],
  [[0, 81, 3], [3, 79, 1], [4, 76, 2], [6, 74, 2], [8, 76, 1], [9, 79, 1], [10, 81, 2], [12, 86, 4]],
  [[0, 85, 2], [2, 81, 2], [4, 78, 1], [5, 81, 1], [6, 85, 2], [8, 86, 4], [12, 81, 2], [14, 78, 2]],
  [[0, 78, 1], [1, 81, 1], [2, 83, 2], [4, 85, 2], [6, 83, 2], [8, 81, 2], [10, 78, 2], [12, 74, 2], [14, 73, 2]],
  [[0, 71, 2], [2, 74, 2], [4, 76, 1], [5, 79, 1], [6, 83, 2], [8, 86, 2], [10, 83, 2], [12, 79, 2], [14, 76, 2]],
  [[0, 79, 1], [1, 76, 1], [2, 73, 1], [3, 69, 1], [4, 73, 2], [6, 76, 2], [8, 79, 2], [10, 81, 2], [12, 85, 2], [14, 81, 2]],
];
const PSY_TUNES = [PSY_INTRO, PSY_HOOK, PSY_FLOAT, PSY_HOOK2];   // per 8-bar section, like FORM
// Winter Wonderland's own song: a sleigh ride in the major key, its own chords and tune (an
// original, not a carol). A trots along I vi ii V with the tune on the bells; B opens out into
// long chimes over IV, a wistful minor iv, and home; then A again with the bells in thirds.
const W = {
  D: [50, 57, 62, 66], Bm: [47, 54, 62, 66], Em: [52, 55, 59, 67], A7: [45, 52, 61, 67], Fsm: [42, 57, 61, 66], G: [43, 55, 59, 62],
  G6: [43, 55, 59, 64], Gm6: [43, 55, 58, 64], DF: [42, 57, 62, 66], B7: [47, 57, 63, 66], Asus: [45, 52, 62, 67],
};
const WINTER_A = [W.D, W.Bm, W.Em, W.A7, W.D, W.Fsm, W.G, W.A7], WINTER_B = [W.G6, W.Gm6, W.DF, W.B7, W.Em, W.A7, W.D, W.Asus];
const WINTER_TUNE_A = [
  [[0, 78, 2], [2, 76, 2], [4, 74, 4], [8, 69, 2], [10, 74, 2], [12, 78, 4]],
  [[0, 81, 4], [4, 78, 2], [6, 76, 2], [8, 74, 8]],
  [[0, 76, 2], [2, 74, 2], [4, 71, 4], [8, 71, 2], [10, 76, 2], [12, 79, 4]],
  [[0, 78, 4], [4, 76, 2], [6, 73, 2], [8, 76, 8]],
  [[0, 78, 2], [2, 76, 2], [4, 74, 4], [8, 69, 2], [10, 74, 2], [12, 78, 4]],
  [[0, 85, 4], [4, 81, 2], [6, 78, 2], [8, 81, 8]],
  [[0, 83, 2], [2, 81, 2], [4, 79, 2], [6, 78, 2], [8, 79, 4], [12, 83, 4]],
  [[0, 81, 4], [4, 79, 2], [6, 76, 2], [8, 73, 4], [12, 76, 4]],
];
const WINTER_TUNE_B = [
  [[0, 83, 6], [6, 81, 2], [8, 79, 8]],
  [[0, 82, 6], [6, 79, 2], [8, 76, 8]],
  [[0, 81, 6], [6, 78, 2], [8, 74, 8]],
  [[0, 75, 4], [4, 78, 4], [8, 81, 8]],
  [[0, 79, 4], [4, 76, 2], [6, 79, 2], [8, 83, 4], [12, 79, 4]],
  [[0, 81, 4], [4, 79, 4], [8, 76, 4], [12, 73, 4]],
  [[0, 74, 2], [2, 78, 2], [4, 81, 4], [8, 86, 8]],
  [[0, 85, 4], [4, 83, 2], [6, 81, 2], [8, 79, 4], [12, 76, 4]],
];
const WINTER_FORM = [[WINTER_A, WINTER_TUNE_A], [WINTER_A, WINTER_TUNE_A], [WINTER_B, WINTER_TUNE_B], [WINTER_A, WINTER_TUNE_A]];
// The sleigh bells: a shake on every beat, and something fancier to finish every fourth bar
// (X a full shake, x a light one). Shared with winterHit below.
const WINTER_BELLS = ['X...X...X...X...', 'X...X...X...X.x.', 'X...X.x.X.xxX.x.'];
const winterBells = i => WINTER_BELLS[i === 7 ? 2 : i === 3 ? 1 : 0];

// One shake of the sleigh bells. They're little bells all but alike, so they ring in a few tight
// clusters with nothing between, the top ones as strong as the bottom: [Hz, level, how long it
// rings]. The shake rattles lightly, lands its big hit SHAKE_LEAD seconds in, and flutters away; a
// light one is only a small hit.
const SHAKE_LEAD = 0.1;
const BELL_MODES = [
  [2408, 0.25, 0.1], [2536, 0.8, 0.1], [2616, 0.65, 0.12], [2968, 0.05, 0.15], [3136, 0.07, 0.09], [3304, 0.05, 0.13],
  [5600, 0.08, 0.1], [5904, 0.26, 0.12], [6688, 0.75, 0.095], [6745, 0.3, 0.11], [6968, 0.08, 0.15],
  [9392, 0.5, 0.13], [10344, 0.12, 0.11], [10440, 1.1, 0.1], [10608, 0.1, 0.13], [10760, 0.16, 0.09], [10856, 0.45, 0.095],
];
export function bellShake(sr, light) {
  const n = Math.floor(sr * (light ? 0.4 : 0.6)), d = new Float32Array(n), rnd = (a, b) => a + Math.random() * (b - a), knocks = [];
  const lead = light ? 0.004 : SHAKE_LEAD;
  if (!light) for (let t = 0.004; t < lead - 0.012; t += rnd(0.007, 0.014)) knocks.push([t, rnd(0.13, 0.28) * (0.4 + t / lead)]);   // the pellets start to roll
  for (let k = 0; k < 4; k++) knocks.push([lead + k * rnd(0.004, 0.008), rnd(0.55, 0.8)]);                                          // the hit: the bells land all but together
  for (let t = lead + 0.035; t < lead + (light ? 0.07 : 0.17); t += rnd(0.009, 0.02)) knocks.push([t, rnd(0.1, 0.3)]);             // and bounce
  const ring = (hz, amp, tau) => {   // one ringing pitch, struck by every knock
    if (hz > sr * 0.46) return;
    const w = 2 * Math.PI * hz / sr, r = Math.exp(-1 / (tau * sr)), c = 2 * r * Math.cos(w), rr = r * r, hits = new Map();
    for (const [t, v] of knocks) { const i = Math.floor(t * sr); hits.set(i, (hits.get(i) || 0) + v * amp * rnd(0.35, 1) * (Math.random() < 0.5 ? -1 : 1) * Math.sin(w)); }
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const y = c * y1 - rr * y2 + (hits.get(i) || 0); d[i] += y; y2 = y1; y1 = y; }
  };
  for (const [hz, amp, tau] of BELL_MODES) ring(hz * rnd(0.998, 1.002), amp, tau * 0.7);
  for (let k = 0; k < 7; k++) ring(rnd(2700, 4600), 0.16, 0.014);   // the tick of metal on metal
  let top = 0;
  for (const x of d) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < n; i++) d[i] *= Math.min(1, (n - i) / (sr * 0.08)) / top;
  return d;
}

// The house and psy parts' patterns, a character per sixteenth: shared with songHit below.
const HOUSE_RIM = '...x..x...x..x..', HOUSE_BASS = { 2: 0, 6: 0, 10: 0, 13: 7, 14: 12 };
const PSY_GATE = 'x.xx.xx.xx.x.xx.';
// What the band plays on each sixteenth of the song (counted from the top of the loop), as how
// hard it is to tap along with: 1 the plainest beat up to 9 the busiest runs, 0 for nothing there.
// The fishing notes are made from this, so they are always the song itself; it follows the
// arrangement in play() below, and changes there belong here too.
export function songHit(style, step) {
  if (style === 'dnb') return breakHit(step);
  if (style === 'winter') return winterHit(step);
  const s = ((step % 16) + 16) % 16, bar = Math.floor(step / 16) % 32, i = bar % 8, sec = Math.floor(bar / 8);
  const [prog, farmTune] = FORM[sec], tune = style === 'psy' ? PSY_TUNES[sec] : farmTune;   // Psy Farm has a melody of its own
  let d = 0;
  const hit = v => { if (!d || v < d) d = v; };
  if (tune && tune[i].some(n => n[0] === s)) hit(s % 2 ? 7 : s % 4 ? 4 : 3);   // the tune: fiddle, pluck or lead
  if (style === 'house') {
    if (s % 4 === 0 && !(i === 7 && s === 12)) hit(1);                          // four to the floor (bar 8 takes a breath)
    if (s === 4 || s === 12) hit(2);                                            // the clap
    if (s % 4 === 2) hit(3);                                                    // the off-beat hat and sub
    if (s === 3 || s === 11) hit(5);                                            // the chord stabs
    if (HOUSE_RIM[s] === 'x' || HOUSE_BASS[s] !== undefined) hit(6);            // the rim ticks and the sub's pickups
  } else if (style === 'psy') {
    const open = bar === 16 || bar === 17;                                      // the bridge: no kick, no bass
    if (open) { if (s === 0) hit(1); if (s % 4 === 2) hit(2); }                 // the held chord, the off-beat hat
    else {
      if (s % 4 === 0) hit(1);                                                  // the kick on every beat
      if (s % 4 === 2) hit(3);                                                  // the rolling bass's off-beat
      if (s % 2) hit(8);                                                        // and its sixteenths
    }
    if (PSY_GATE[s] === 'x' && s % 2) hit(6);                                   // the acid line's off-sixteenths
    if (sec && (s === 4 || s === 12)) hit(2);                                   // the clap
  } else {                                                                      // Classic
    if (s === 0 || s === 8) hit(1);                                             // the kick and the bass's boom
    if (s === 4 || s === 12) hit(2);                                            // the mandolin's chop
    if (s === 14 && (prog[i][0] - prog[(i + 1) % 8][0]) % 12) hit(5);          // the bass walking into a new chord
    if (s % 4 === 2) hit(6);                                                    // the banjo roll's eighths...
    if (s % 4 === 3) hit(9);                                                    // ...and the pick on the "a" of each beat
  }
  return d;
}

function winterHit(step) {   // the same for Winter Wonderland (see playWinter)
  const s = ((step % 16) + 16) % 16, bar = Math.floor(step / 16) % 32, i = bar % 8, sec = Math.floor(bar / 8);
  let d = 0;
  const hit = v => { if (!d || v < d) d = v; };
  if (WINTER_FORM[sec][1][i].some(n => n[0] === s)) hit(s % 2 ? 7 : s % 4 ? 4 : 3);   // the tune on the bells
  if (s % 4 === 0) hit(s % 8 === 4 ? 2 : 1);                                          // the sleigh bells' shake on every beat
  if (s % 4 === 2) hit(sec === 2 ? 5 : 3);                                            // the hooves and plucked strings off the beat (the celesta, in the bridge)
  if (winterBells(i)[s] === 'x') hit(s % 2 ? 7 : 3);                                  // and their fancier bars
  if (i % 4 === 3 && (s === 13 || s === 15) && sec !== 2) hit(8);                     // the hooves' skip into the next
  return d;
}
// Winter's chords under each bar, as [root (a pitch class), third, fifth] in semitones above it.
const WINTER_ARP = [[2, 4], [11, 3], [4, 3], [9, 4], [2, 4], [6, 3], [7, 4], [9, 4]], WINTER_ARP_B = [[7, 4], [7, 3], [2, 4], [11, 4], [4, 3], [9, 4], [2, 4], [9, 5]];

// The chord under each bar, as its root (a pitch class of D major) and whether it's a sus chord
// (the 3rd swapped for a 4th), section by section like FORM.
const CHORD_ROOTS = { A: [2, 11, 7, 9, 2, 11, 4, 9], B: [7, 6, 4, 9, 2, 7, 9, 9] }, SUS = { A: [3], B: [6] };
const D_MAJOR = [2, 4, 6, 7, 9, 11, 1];   // the tune's scale, D E F# G A B C#
// The arpeggio a catch plays over that bar (MIDI, in D major, root to octave): the triad the key
// builds on the chord's root (in a major key I ii iii IV V vi vii°; inScale turns these into the
// minor key's own i ii° III iv v VI VII), or on a sus chord its root, 4th and 5th, as the band
// plays them. Each root sits between G3 and F#4, so the shape never flips octave.
export function chordArp(step, style) {
  if (style === 'winter') {
    const b = Math.floor(step / 16) % 32, [pc, third] = (Math.floor(b / 8) === 2 ? WINTER_ARP_B : WINTER_ARP)[b % 8], root = 55 + (((pc - 55) % 12) + 12) % 12;
    return [root, root + third, root + 7, root + 12];
  }
  const bar = Math.floor(step / 16) % 32, part = FORM[Math.floor(bar / 8)][0] === A_PROG ? 'A' : 'B', i = bar % 8;
  const pc = CHORD_ROOTS[part][i], d = D_MAJOR.indexOf(pc), root = 55 + (((pc - 55) % 12) + 12) % 12;
  const above = (from, want) => { let m = from + 1; while (((m % 12) + 12) % 12 !== want) m++; return m; };
  const third = SUS[part].includes(i) ? above(root, D_MAJOR[(d + 3) % 7]) : above(root, D_MAJOR[(d + 2) % 7]);
  return [root, third, above(third, D_MAJOR[(d + 4) % 7]), root + 12];
}
export const chordAt = step => Math.floor(step / 16) % 32;   // which bar's chord (they change every bar)

const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// Scales the tune can be played in. The tune is written in D major; deg moves each of
// its seven notes (D E F# G A B C#) by that many semitones, so every part keeps its
// shape. pent is the scale's own five-note (pentatonic) set, in semitones above the
// key note, that the hoppers sing in. More scales (Dorian, Mixolydian...) are one line each.
export const SCALES = {
  major: { deg: [0, 0, 0, 0, 0, 0, 0], pent: [0, 2, 4, 7, 9] },
  minor: { deg: [0, 0, -1, 0, 0, -1, -1], pent: [0, 3, 5, 7, 10] },   // natural minor
  // The spooky farm's: harmonic minor (a flat third and sixth under a raised seventh).
  // Not for sale: the song only goes there while the farm is haunted.
  spooky: { deg: [0, 0, -1, 0, 0, -1, 0], pent: [0, 3, 5, 7, 8], hidden: true },
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
// MIDI note m of the D major tune, moved into scale s and k semitones from D.
export function inScale(m, s, k) {
  const d = MAJOR.indexOf((((m - 62) % 12) + 12) % 12);
  return m + k + (d < 0 ? 0 : (SCALES[s] || SCALES.major).deg[d]);
}

export function createMusic(ctx, out) {
  // ---- signal chain: voices -> bus -> tape wobble -> dusty low-pass -> out, plus reverb ----
  const bus = ctx.createGain();
  bus.gain.value = 0;
  const wobble = ctx.createDelay(0.05);
  wobble.delayTime.value = 0.012;
  const lfo = ctx.createOscillator(), lfoAmt = ctx.createGain();
  lfo.frequency.value = 0.33;                       // slow tape wow
  lfoAmt.gain.value = 0.0022;
  lfo.connect(lfoAmt).connect(wobble.delayTime);
  lfo.start();
  const dusty = ctx.createBiquadFilter();
  dusty.type = 'lowpass';
  dusty.frequency.value = 4200;
  dusty.Q.value = 0.4;
  const level = ctx.createGain();
  level.gain.value = 1;
  let day = 1, spook = 0, haunted = false, want = 'classic';
  const shade = () => {   // daylight and the spooky farm together set the low-pass and the reverb (winter opens it right up: bells need the air)
    dusty.frequency.setTargetAtTime((haunted || want) === 'winter' ? 7000 + 4500 * day : 1300 + 2900 * day, ctx.currentTime, 0.5);
    verbIn.gain.setTargetAtTime(0.5 + 0.35 * (1 - day) + 0.45 * spook, ctx.currentTime, 0.5);
  };
  bus.connect(wobble).connect(dusty).connect(level).connect(out);
  const scope = ctx.createAnalyser();   // listens in, for whatever dances to the song
  scope.fftSize = 256;
  scope.smoothingTimeConstant = 0.55;
  dusty.connect(scope);
  const bins = new Uint8Array(scope.frequencyBinCount);

  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 1.6);   // short tail: cheap enough for phones
  const verbIn = ctx.createGain();
  verbIn.gain.value = 0.5;
  verbIn.connect(verb).connect(dusty);

  let STEP = stepOf('classic');
  const echo = ctx.createDelay(1);                  // dotted-eighth echo for the banjo
  echo.delayTime.value = STEP * 3;
  const echoFb = ctx.createGain();
  echoFb.gain.value = 0.3;
  const echoOut = ctx.createGain();
  echoOut.gain.value = 0.35;
  echo.connect(echoFb).connect(echo);
  echo.connect(echoOut).connect(bus);

  // 12.5% pulse: the thin, twangy NES-style wave used for the banjo
  const pulse = (() => {
    const n = 40, real = new Float32Array(n), imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.125);
    return ctx.createPeriodicWave(real, imag);
  })();
  // a drawbar organ: the fundamental with octaves and a twelfth, a little bright on top
  const organ = (() => {
    const amp = [0, 1, 0.65, 0.45, 0.4, 0, 0.22, 0, 0.28], real = new Float32Array(amp.length), imag = new Float32Array(amp);
    return ctx.createPeriodicWave(real, imag);
  })();
  const noiseBuf = (() => {
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  })();

  // ---- voices ----
  function voice(wave, midi, t, dur, vol, { attack = 0.004, to = bus, cutoff = 0, detune = 0, vibrato = 0, slideFrom = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    if (wave === 'pulse') o.setPeriodicWave(pulse); else if (wave === 'organ') o.setPeriodicWave(organ); else o.type = wave;
    o.detune.value = detune;
    if (slideFrom) {                                  // fiddle slides up into the note
      o.frequency.setValueAtTime(hz(slideFrom), t);
      o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.06);
    } else o.frequency.setValueAtTime(hz(midi), t);
    if (vibrato) {
      const v = ctx.createOscillator(), vg = ctx.createGain();
      v.frequency.value = 5.5;
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(vibrato, t + 0.25);   // vibrato blooms after the attack
      v.connect(vg).connect(o.detune);
      v.start(t); v.stop(t + dur + 0.1);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      node = node.connect(f);
    }
    for (const d of [].concat(to)) node.connect(d);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, type, freq, to = bus) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  function kick(t, vol, len = 0.22) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + 0.25);
  }
  // chord tones moved into a range, low to high
  const inRange = (chord, lo, hi) => {
    const out = new Set();
    for (const m of chord) for (let o = -24; o <= 36; o += 12) if (m + o >= lo && m + o <= hi) out.add(m + o);
    return [...out].sort((a, b) => a - b);
  };
  // the bass's fifth: a chord's own (diminished in a minor key's ii chord), else a plain fifth
  const fifthOf = (chord, r) => chord.some(m => (m - r - 7) % 12 === 0) || !chord.some(m => (m - r - 6) % 12 === 0) ? r + 7 : r + 6;
  const rootOf = chord => { let r = chord[0]; while (r > 45) r -= 12; while (r < 33) r += 12; return r; };

  // The house and psy parts that duck out of the kick's way go through here.
  const pump = ctx.createGain();
  pump.connect(bus);
  function duck(t) {
    pump.gain.setValueAtTime(0.3, t);
    pump.gain.linearRampToValueAtTime(1, t + STEP * 3);
  }
  function snare(t, vol) {   // a crack of noise over a short tone
    noise(t, 0.13, vol, 'bandpass', 1900);
    noise(t, 0.05, vol * 0.6, 'highpass', 5000);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    g.gain.setValueAtTime(vol * 0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + 0.1);
  }
  // The drum and bass parts, in place of the boom-chick bass, the mandolin and the kick.
  function playDnb(step, t, bar, s, chord, next) {
    const c = BREAKS[bar % 4][s];
    if (c === 'K') kick(t, 0.36, 0.18);
    if (c === 'S') snare(t, 0.2);
    if (c === 'g') snare(t, 0.06);
    if (c === 'r') { snare(t, 0.09); snare(t + STEP / 2, 0.11); }
    noise(t, 0.03, s % 2 ? 0.03 : 0.045, 'highpass', 8000);              // hats on every eighth at 168...
    if (s % 4 === 3) noise(t + STEP / 2, 0.025, 0.02, 'highpass', 9000);  // ...and a skip into each beat
    // reese bass: two detuned saws, dark, over a sine sub, following the kick
    const root = rootOf(chord), nr = rootOf(next);
    const bass = (m, at, len, vol) => {
      for (const dt of [-14, 14]) voice('sawtooth', m + 12, at, len, vol * 0.42, { attack: 0.01, cutoff: 520, detune: dt });
      voice('sine', m, at, len, vol, { attack: 0.01 });
    };
    if (s === 0) bass(root, t, STEP * 4.6, 0.17);
    if (s === 5) bass(root, t, STEP * 2.6, 0.14);
    if (s === 8) bass(fifthOf(chord, root), t, STEP * 3.6, 0.14);
    if (s === 13) bass(nr !== root ? nr : root + 12, t, STEP * 2.6, 0.13);
  }

  // Farm House: minimal, a lot of space. Four to the floor, a clap on 2 and 4, an off-beat
  // hat and a rim tick, an off-beat sub, and dub chord stabs that open up as each section
  // goes on. The banjo comes down to a quiet roll, and the tune is a short pluck.
  function playHouse(t, bar, s, chord, tune, i) {
    const sec = Math.floor(bar / 8), root = rootOf(chord), open = 600 + 110 * i + 220 * sec;
    if (s % 4 === 0 && !(i === 7 && s === 12)) { kick(t, 0.4, 0.2); duck(t); }   // (a breath before each new section)
    if (s === 4 || s === 12) { noise(t, 0.11, 0.08, 'bandpass', 1700); noise(t, 0.04, 0.04, 'highpass', 4200); }
    if (s % 4 === 2) noise(t, 0.1, 0.055, 'highpass', 8500);
    else if (s % 2) noise(t, 0.02, 0.014, 'highpass', 9500);
    if (HOUSE_RIM[s] === 'x') noise(t, 0.025, 0.05, 'bandpass', 3400);
    const b = HOUSE_BASS[s];
    if (b !== undefined) {
      voice('sine', root + b, t, STEP * 1.7, 0.2, { attack: 0.006 });
      voice('sawtooth', root + b + 12, t, STEP * 1.3, 0.022, { attack: 0.006, cutoff: 420 });
    }
    if (s === 3 || s === 11 || (sec && s === 6)) {
      for (const m of inRange(chord, 57, 72).slice(0, 4)) voice('sawtooth', m, t, STEP * 1.3, 0.018, { attack: 0.004, cutoff: open, to: [pump, echo, verbIn] });
    }
    if (sec && s % 2 === 0) {
      const tones = inRange(chord, 62, 79);
      voice('pulse', tones[ROLL[s] % tones.length], t, 0.09, s % 4 ? 0.011 : 0.017, { attack: 0.002, cutoff: 1500 + 180 * i, to: [pump, echo] });
    }
    if (tune) {
      for (const [at, m, len] of tune[i]) {
        if (at === s) voice('pulse', note(m), t, Math.min(STEP * len, 0.42), 0.055, { attack: 0.003, cutoff: 2000, to: [bus, echo, verbIn] });
      }
    }
  }
  // Psy Farm: a kick on every beat with the rolling bass filling the three sixteenths
  // between, a squelchy acid line picking the banjo's roll, its own melody (PSY_TUNES) down low on
  // a warm, detuned lead, and a rush of noise into each new section. The bridge opens on two bars with no kick.
  function acid(m, t, dur, vol, cut) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz(m), t);
    f.type = 'lowpass';
    f.Q.value = 13;
    f.frequency.setValueAtTime(cut * 2.6, t);
    f.frequency.exponentialRampToValueAtTime(cut * 0.7, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(pump);
    g.connect(echo);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function riser(t, len) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuf;
    n.loop = true;
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(6500, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.03);
    n.connect(f).connect(g).connect(bus);
    n.start(t); n.stop(t + len + 0.04);
  }
  function playPsy(t, bar, s, chord, tune, i) {
    const sec = Math.floor(bar / 8), root = rootOf(chord), open = bar === 16 || bar === 17;
    if (!open) {
      if (s % 4 === 0) { kick(t, 0.42, 0.15); noise(t, 0.012, 0.1, 'highpass', 3000); duck(t); }
      else {
        voice('sawtooth', root, t, STEP * 0.85, 0.12, { attack: 0.003, cutoff: 300 + 30 * i });
        voice('sine', root, t, STEP * 0.8, 0.09, { attack: 0.003 });
      }
    }
    if (s % 4 === 2) noise(t, 0.07, 0.05, 'highpass', 9000);
    noise(t, 0.014, s % 2 ? 0.01 : 0.016, 'highpass', 10000);
    if (sec && (s === 4 || s === 12)) noise(t, 0.09, 0.05, 'bandpass', 2100);
    if (PSY_GATE[s] === 'x') {
      const tones = inRange(chord, 50, 74);
      acid(tones[ROLL[s] % tones.length], t, STEP * 0.95, 0.042, 420 + 260 * i);
    }
    if (open && s === 0) {   // the bridge: the chord held, wide
      for (const m of inRange(chord, 50, 69)) for (const dt of [-9, 9]) voice('sawtooth', m, t, STEP * 16, 0.016, { attack: 0.25, cutoff: 1600, detune: dt, to: [bus, verbIn] });
    }
    if (i === 7 && s === 0) riser(t, STEP * 16);
    if (i === 0 && s === 0 && bar) noise(t, 1.2, 0.07, 'highpass', 6000);
    const riff = PSY_TUNES[sec];
    if (riff) {
      for (const [at, m, len] of riff[i]) {
        if (at !== s) continue;
        for (const dt of [-8, 8]) voice('sawtooth', note(m) - 12, t, STEP * len * 0.92, 0.026, { attack: 0.012, cutoff: 1900, detune: dt, vibrato: len >= 4 ? 12 : 0, to: [bus, echo, verbIn] });
      }
    }
  }

  // ---- the arrangement, one sixteenth at a time ----
  let lastFiddle = 0, style = 'classic', swing = SWING, LOOP = 512 * STEP;
  // The key: [semitones from D, scale]. keyAt: when (context time) it took over from lastKey.
  let key = [0, 'major'], wantKey = key, lastKey = key, keyAt = 0;
  const note = m => inScale(m, key[1], key[0]);
  function play(step, t) {
    const bar = Math.floor(step / 16) % 32, s = step % 16;
    const now = haunted === 'winter' ? 'winter' : haunted ? 'organ' : want;
    if (s === 0 && style !== now) {   // switch on a bar line, and pick up the same bar at the new tempo
      style = now;
      STEP = stepOf(style);
      LOOP = 512 * STEP;
      swing = STYLES[style].swing;
      t0 = t - at(step);
      echo.delayTime.setValueAtTime(STEP * 3, t);
    }
    if (s === 0 && key !== wantKey) { lastKey = key; key = wantKey; keyAt = t; }
    if (style === 'winter') { playWinter(t, bar, s); return; }
    const dnb = style === 'dnb', org = style === 'organ';
    const [prog, tune] = FORM[Math.floor(bar / 8)];
    const i = bar % 8, chord = prog[i].map(note), next = prog[(i + 1) % 8].map(note);

    if (org) { playOrgan(t, s, chord, tune, i); return; }
    if (style === 'house') { playHouse(t, bar, s, chord, tune, i); return; }
    if (style === 'psy') { playPsy(t, bar, s, chord, tune, i); return; }
    // vaporwave pad: the whole chord, slow swell, mostly reverb
    if (s === 0) {
      for (const m of inRange(chord, 50, 66)) {
        for (const dt of [-8, 8]) voice('sawtooth', m, t, STEP * 16 * 1.05, 0.012, { attack: 0.5, cutoff: 1100, detune: dt, to: [bus, verbIn] });
      }
    }
    // banjo roll on a thin pulse, with the echo
    const tones = inRange(chord, 62, 79);
    voice('pulse', tones[ROLL[s] % tones.length], t, 0.2, (s % 4 === 0 ? 0.05 : 0.034) * (dnb ? 0.75 : 1), { attack: 0.002, cutoff: 3200, to: [bus, echo] });

    if (dnb) playDnb(step, t, bar, s, chord, next);
    else playClassic(t, s, chord, next);
    playFiddle(t, s, tune, i);
  }
  function playClassic(t, s, chord, next) {
    // boom-chick bass on a triangle, walking up into the next chord
    const root = rootOf(chord), nr = rootOf(next);
    if (s === 0) voice('triangle', root, t, STEP * 7, 0.2);
    if (s === 8) voice('triangle', fifthOf(chord, root), t, STEP * 3.5, 0.17);
    if (s === 12 && nr !== root) voice('triangle', nr + (nr > root ? -2 : 2), t, STEP * 1.8, 0.15);
    if (s === 14 && nr !== root) voice('triangle', nr + (nr > root ? -1 : 1), t, STEP * 1.8, 0.15);

    // mandolin chop on 2 and 4, kick on 1 and 3, a quiet shaker
    if (s === 4 || s === 12) {
      for (const m of inRange(chord, 60, 72).slice(0, 3)) voice('square', m, t, 0.06, 0.012, { cutoff: 2600 });
      noise(t, 0.07, 0.07, 'bandpass', 2800);
    }
    if (s === 0 || s === 8) kick(t, 0.32);
    if (s % 2 === 0) noise(t, 0.04, s % 4 === 2 ? 0.035 : 0.018, 'highpass', 7000);
  }
  // The spooky organ: the chord held on the organ with a slow wobble, a broken-chord run
  // on the eighths, a pedal note under it, the tune on a lead stop, and a clock ticking.
  function playOrgan(t, s, chord, tune, i) {
    if (s === 0) {
      for (const m of inRange(chord, 50, 67)) voice('organ', m, t, STEP * 16 * 1.02, 0.02, { attack: 0.08, cutoff: 2200, vibrato: 6, to: [bus, verbIn] });
      const root = rootOf(chord);
      voice('organ', root, t, STEP * 15.5, 0.06, { attack: 0.06, cutoff: 700 });       // pedal
      voice('sine', root - 12, t, STEP * 15.5, 0.12, { attack: 0.06 });
      kick(t, 0.16, 0.3);
    }
    if (s % 2 === 0) {
      const tones = inRange(chord, 62, 81);
      voice('organ', tones[ROLL[s] % tones.length], t, STEP * 1.9, 0.016, { attack: 0.01, cutoff: 2800, to: [bus, echo] });
    }
    if (s % 4 === 0) noise(t, 0.025, s % 8 ? 0.012 : 0.02, 'highpass', 6500);   // tick... tock
    if (tune) {
      for (const [at, m, len] of tune[i]) {
        if (at !== s) continue;
        voice('organ', note(m) + 12, t, STEP * len * 0.95, 0.024, { attack: 0.03, cutoff: 3400, to: [bus, verbIn], vibrato: len >= 4 ? 9 : 0 });
      }
    }
  }
  // ---- Winter Wonderland's band ----
  // A struck bell: the note with its own out-of-tune partials, the high ones gone first.
  // Little and bright (a glockenspiel), or long and solemn (tubular bells).
  function bell(midi, t, dur, vol, tubular = false) {
    const f = hz(midi), P = tubular ? [[1, 0.7, 1], [2, 1, 0.8], [3.01, 0.5, 0.5], [4.17, 0.28, 0.32]] : [[1, 1, 1], [2.76, 0.3, 0.35], [5.4, 0.12, 0.14]];
    for (const [k, v, d] of P) {
      if (f * k > 15000) continue;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * k;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d);
      o.connect(g);
      g.connect(bus); g.connect(verbIn);
      o.start(t); o.stop(t + dur * d + 0.03);
    }
  }
  function sleighBells(t, vol) {   // a shake of the harness: a hiss of metal, and two bright pings in it
    noise(t, 0.09, vol, 'highpass', 8500);
    noise(t + 0.028, 0.06, vol * 0.6, 'bandpass', 10500);
    for (const f of [4430, 5870, 7400]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * (0.99 + Math.random() * 0.02);
      g.gain.setValueAtTime(vol * 0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(bus);
      o.start(t); o.stop(t + 0.16);
    }
  }
  function woodblock(t, f, vol) {   // clip, clop
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f * 1.25, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.012);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + 0.09);
    noise(t, 0.015, vol * 0.35, 'bandpass', f * 2.4);
  }
  // Sleigh bells on the eighths, the horse's hooves on wood blocks, plucked strings on the
  // off-beats over a strolling bass, warm strings behind, and the tune on the bells.
  // The sleigh bells (see bellShake): a few different shakes are worked out once, the first time
  // they're wanted; after that each is a single sample.
  let shakes = null, lastShake = 0;
  function sleighBells(t, vol, light = false) {
    shakes ||= [false, false, false, true, true].map(l => {
      const d = bellShake(ctx.sampleRate, l), buf = ctx.createBuffer(1, d.length, ctx.sampleRate);
      buf.getChannelData(0).set(d);
      return buf;
    });
    lastShake = light ? 3 + (lastShake + 1) % 2 : (lastShake + 1) % 3;   // never the same one twice running
    const src = ctx.createBufferSource(), g = ctx.createGain(), at = t - (light ? 0 : SHAKE_LEAD), late = Math.max(0, ctx.currentTime - at);
    src.buffer = shakes[lastShake];
    g.gain.value = vol;
    src.connect(g).connect(bus);
    src.start(at + late, late);   // it swells into the beat, so it starts a little before
  }
  // A celesta: felt hammers on little steel bars over wooden boxes. A round, sweet note, with a
  // glint two octaves up that's gone at once.
  function celesta(midi, t, vol, dur = 0.85) {
    for (const [k, v, d] of [[1, 1, 1], [2, 0.1, 0.5], [4, 0.2, 0.22]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz(midi) * k;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d);
      o.connect(g);
      g.connect(bus); g.connect(verbIn);
      o.start(t); o.stop(t + dur * d + 0.03);
    }
  }
  // The celesta's part, only on the snowy road: it sweeps in on the first beat after the snowflake,
  // rocks through the chord in eighths, and answers the tune in quick sixteenths wherever it holds
  // a long note. In the bridge it ripples all the way through.
  let celestaIn = 0;   // when it may make its entrance (once the snowflake's own flourish is over)
  const CELESTA_ROCK = [0, 2, 1, 3, 0, 2, 1, 2], CELESTA_ANSWER = [0, 1, 2, 3, 4, 3, 2, 1], CELESTA_RIPPLE = [0, 1, 2, 3, 4, 3, 2, 1, 1, 2, 3, 4, 5, 4, 3, 2];
  function playCelesta(t, s, i, chord, tune, bridge) {
    const low = inRange(chord, 69, 88), high = inRange(chord, 79, 100), pick = (l, k) => l[Math.min(k, l.length - 1)];
    if (celestaIn && t >= celestaIn && s % 4 === 0) {
      celestaIn = 0;
      inRange(chord, 69, 100).slice(0, 8).forEach((m, k) => celesta(m, t + k * STEP / 2, 0.03 + k * 0.004, 1.1));
      return;
    }
    if (celestaIn) return;
    if (i === 7 && s >= 8) { celesta(pick(inRange(chord, 69, 100), s - 8), t, 0.03 + (s - 8) * 0.003); return; }   // up into the next verse
    if (bridge) { celesta(pick(low, CELESTA_RIPPLE[s]), t, s % 4 === 0 ? 0.042 : 0.028); return; }
    const held = tune.find(([at, , len]) => len >= 4 && s >= at + 2 && s < at + len);
    if (held) celesta(pick(high, CELESTA_ANSWER[(s - held[0] - 2) % 8]), t, 0.04);
    else if (s % 2 === 0) celesta(pick(low, CELESTA_ROCK[s / 2]), t, 0.03);
  }
  // On the snowy road itself (full) it swells: a drum on every beat with a brushed snare, a bouncing
  // bass, a choir over the strings, and the celesta.
  function playWinter(t, bar, s) {
    const full = haunted === 'winter';
    const sec = Math.floor(bar / 8), i = bar % 8, [prog, tune] = WINTER_FORM[sec], chord = prog[i].map(note), bridge = sec === 2;
    const shake = winterBells(i)[s];
    if (shake !== '.') sleighBells(t, shake === 'x' ? 0.05 : s % 8 === 4 ? 0.105 : 0.09, shake === 'x');
    if (!bridge) {   // clip-clop, clip-clop, and a skip into the next bar
      if (s % 4 === 0) woodblock(t, 1080, 0.085);
      if (s % 4 === 2) woodblock(t, 780, 0.06);
      if (i % 4 === 3 && (s === 13 || s === 15)) woodblock(t, 1080, 0.05);
    } else if (s === 0 || s === 8) woodblock(t, 780, 0.05);
    const root = rootOf(chord), fifth = fifthOf(chord, root);
    if (full) {
      if (s % 4 === 0 && s) kick(t, 0.17, 0.16);
      if (s === 4 || s === 12) noise(t, 0.1, 0.045, 'bandpass', 2600);
      if (s === 4 || s === 12) voice('triangle', root + 12, t, STEP * 2, 0.1);
      playCelesta(t, s, i, chord, tune[i], bridge);
      if (s === 0) for (const m of inRange(chord, 62, 78).slice(0, 4)) voice('organ', m, t, STEP * 16.2, 0.011, { attack: 0.22, cutoff: 2600, vibrato: 11, to: [bus, verbIn] });
    }
    if (s === 0) { voice('triangle', root, t, STEP * 5, 0.2); kick(t, 0.2, 0.16); }
    if (s === 8) voice('triangle', fifth, t, STEP * 5, 0.17);
    if (s === 14 && !bridge) voice('triangle', root + 12, t, STEP * 1.8, 0.09);
    if (s % 4 === 2 && !bridge) for (const m of inRange(chord, 59, 74).slice(0, 3)) voice('triangle', m, t, 0.16, 0.034, { attack: 0.002, cutoff: 3000, to: [bus, verbIn] });   // pizzicato
    if (s === 0) for (const m of inRange(chord, 54, 71)) for (const dt of [-7, 7]) voice('sawtooth', m, t, STEP * 16.5, bridge ? 0.0125 : 0.0075, { attack: 0.35, cutoff: bridge ? 2300 : 1700, detune: dt, vibrato: 5, to: [bus, verbIn] });   // the strings
    if (bridge && !full && s % 2 === 0) {   // little bells run up and down through the bridge
      const tones = inRange(chord, 74, 91), up = [0, 1, 2, 3, 4, 3, 2, 1][s / 2];
      bell(tones[up % tones.length], t, 0.5, 0.016);
    }
    if (i === 0 && s === 0) for (const m of [root + 24, root + 31]) bell(m, t, 3.2, 0.055, true);   // the tower's bells mark each verse
    if (bridge && s === 0) bell(root + 24, t, 2.6, 0.045, true);
    if (i === 7 && !full && s >= 8 && s % 2 === 0) bell(inRange(chord, 78, 98)[(s - 8) / 2] ?? chord[0] + 36, t, 0.8, 0.022);   // a run up into the next
    for (const [at, m, len] of tune[i]) {
      if (at !== s) continue;
      const n = note(m), dur = Math.max(0.7, STEP * len * 1.7);
      if (full) bell(n + 12, t + 0.012, 0.5, 0.03);
      if (bridge) { bell(n, t, dur * 1.6, 0.05, true); bell(n + 12, t, dur, 0.02); continue; }
      bell(n, t, dur, sec === 0 ? 0.07 : 0.085);
      if (sec) voice('triangle', n - 12, t, STEP * len * 0.92, 0.045, { attack: 0.02, cutoff: 2200, vibrato: len >= 4 ? 8 : 0, to: [bus, verbIn] });   // a flute under it
      if (sec === 3) { const under = inRange(chord, n - 9, n - 3); if (under.length) bell(under[under.length - 1], t, dur * 0.8, 0.04); }   // and the last time, in harmony
    }
  }
  function playFiddle(t, s, tune, i) {
    // the fiddle: square wave, sliding into notes, vibrato on the long ones
    if (tune) {
      for (const [at, m, len] of tune[i]) {
        if (at !== s) continue;
        const dur = STEP * len * 0.95;
        voice('square', note(m), t, dur, 0.04, {
          attack: 0.03, cutoff: 2400, to: [bus, verbIn],
          vibrato: len >= 4 ? 14 : 0, slideFrom: lastFiddle && Math.abs(m - lastFiddle) <= 4 ? note(m) - 1 : 0,
        });
        lastFiddle = m;
      }
    }
  }

  // ---- scheduler: queues notes a little ahead of the audio clock ----
  // Step k of the song starts at t0 + at(k) (swing shifts the odd sixteenths, pairs stay even).
  // (LOOP, above: 32 bars of sixteenths.)
  const at = k => Math.floor(k / 2) * 2 * STEP + (k % 2 ? STEP * (1 + swing) : 0);
  let step = 0, next = 0, timer = null, playing = false, t0 = 0;
  function tick() {
    if (next < ctx.currentTime - 0.1) { next = ctx.currentTime + 0.05; t0 = next - at(step); }   // fell behind (tab was hidden): skip ahead
    while (next < ctx.currentTime + 0.25) {
      play(step, next);
      swing = STYLES[style].swing;
      next += STEP * (1 + (step % 2 ? -swing : swing));
      step++;
    }
  }
  return {
    start() {
      if (playing) return;
      playing = true;
      step = 0;
      next = ctx.currentTime + 0.1;
      t0 = next;
      bus.gain.setTargetAtTime(1.2, ctx.currentTime, 1.2);   // gentle fade-in
      timer = setInterval(tick, 40);
      tick();
    },
    stop() {
      playing = false;
      clearInterval(timer);
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    },
    // Dusk and night make the tune duskier: the low-pass closes and the reverb grows.
    setDay(d) {
      day = d;
      shade();
    },
    // The spooky farm (0..1): the reverb swells, like the tune is echoing round an old church.
    setSpooky(k) {
      spook = k;
      shade();
    },
    // The season's arrangement takes over from the band at the next bar line: 'spooky' (the
    // organ) or 'winter' (sleigh bells and chimes); false for the farm's own song.
    setHaunted(on) {
      if (on === 'winter' && haunted !== 'winter') celestaIn = ctx.currentTime + 0.9;
      haunted = on || false;
      shade();
    },
    get haunted() { return haunted; },
    // One of SONGS (Hop Supporters): changes over at the next bar line.
    setStyle(s) { want = SONGS.includes(s) || SEASONAL.includes(s) ? s : 'classic'; shade(); },
    get style() { return want; },
    // How much bass, middle and top the song has in it this moment, each 0..1.
    levels() {
      scope.getByteFrequencyData(bins);
      const band = (a, b) => { let n = 0; for (let i = a; i < b; i++) n += bins[i]; return n / (b - a) / 255; };
      return [band(0, 4), band(4, 24), band(24, 90)];
    },
    // The song's beat and its 32-bar loop right now, in seconds.
    get beat() { return STEP * 4; },
    get loop() { return LOOP; },
    // Bought keys: n semitones from D, in a scale from SCALES. Changes over at the next bar
    // line, like the style; returns how many seconds from now that is (0 when the tune isn't playing).
    setKey(n, scale = 'major') {
      const same = key[0] === n && key[1] === scale;
      wantKey = same ? key : [n, SCALES[scale] ? scale : 'major'];
      if (!playing) { lastKey = key = wantKey; return 0; }
      const bar = Math.ceil(step / 16) * 16;
      return same ? 0 : Math.max(0, t0 + at(bar) - ctx.currentTime);
    },
    // The key and scale sounding right now, so the hopper sounds are always in tune with the tune.
    get key() { return (ctx.currentTime < keyAt ? lastKey : key)[0]; },
    get scale() { return (ctx.currentTime < keyAt ? lastKey : key)[1]; },
    // The song's sixteenth (counted from the top of the loop) playing at position pos.
    stepAt(pos) { return Math.round(pos / STEP); },
    // Duck under menus (e.g. 0.45 on the game-over sign), back to 1 in play.
    setLevel(v) { level.gain.setTargetAtTime(v, ctx.currentTime, 0.4); },
    // Seconds into the 32-bar loop right now, and jumping to a place in it: so friends
    // jamming on different devices hear the same bar of the tune.
    position() { return (((ctx.currentTime - t0) % LOOP) + LOOP) % LOOP; },
    // What the speakers are playing: the song position, and when (performance.now(),
    // in seconds) it's heard. Audio leaves the speakers a little after it's scheduled
    // (20-60 ms on a PC, far more over Bluetooth); the browser says how much.
    heard() {
      const ts = ctx.getOutputTimestamp?.(), now = performance.now() / 1000;
      let ct = ctx.currentTime, pt = now + (ctx.outputLatency || ctx.baseLatency || 0);
      if (ts && ts.contextTime > 0 && Math.abs(ts.performanceTime / 1000 - now) < 1) { ct = ts.contextTime; pt = ts.performanceTime / 1000; }
      return { pos: (((ct - t0) % LOOP) + LOOP) % LOOP, at: pt, swing };
    },
    // How long (seconds) a sound started right now takes to reach the ears. The output
    // timestamp says when an earlier moment of the context was heard, so add on how far
    // the context has run since; without one, the browser's own latency figure.
    lag() {
      const ts = ctx.getOutputTimestamp?.(), now = performance.now() / 1000;
      if (ts && ts.contextTime > 0 && Math.abs(ts.performanceTime / 1000 - now) < 1) return Math.max(0, ts.performanceTime / 1000 + ctx.currentTime - ts.contextTime - now);
      return ctx.outputLatency || ctx.baseLatency || 0;
    },    seek(pos) {
      if (!playing) return;
      t0 = ctx.currentTime - pos;
      const from = ctx.currentTime + 0.05 - t0;
      step = Math.floor(from / (2 * STEP)) * 2;
      while (at(step) < from) step++;
      next = t0 + at(step);
    },
    // Queue `secs` of music up front, without the timer: for offline previews and tests.
    prime(secs) {
      step = 0;
      next = ctx.currentTime + 0.05;
      bus.gain.value = 1.2;
      while (next < secs) {
        play(step, next);
        swing = STYLES[style].swing;
        next += STEP * (1 + (step % 2 ? -swing : swing));
        step++;
      }
    },
  };
}

// A soft stereo reverb tail: decaying noise.
function impulse(ctx, secs) {
  const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}
