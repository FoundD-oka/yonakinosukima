// Turn the three gameplay captures into one CM timeline (build/timeline.json).
// The CM runs on the game's own grid: 125 BPM, a beat is 0.48 s, a bar 1.92 s.
// The fire take's backing loop starts on the bar at T = 3.84, so its audio and
// the loops the CM lays around it are one continuous piece of the game's music.
const fs = require('fs'), path = require('path');
const BEAT = 0.48, BAR = 1.92, SIXTEENTH = BEAT / 4;
const load = n => JSON.parse(fs.readFileSync(path.join(__dirname, 'capture', n, 'events.json'), 'utf8'));
const playOf = n => JSON.parse(fs.readFileSync(path.join(__dirname, 'plays', n + '.json'), 'utf8'));
const origin = ev => ev.events.find(e => e.kind === 'backing').at;
const r3 = x => +x.toFixed(4);

const fire = load('fire'), fo = origin(fire), shift = 2 * BAR - fo;
const ofKind = (ev, k, sh) => ev.events.filter(e => e.kind === k).map(e => ({ T: r3(e.t + sh), n: e.combo, x: e.x }));
const toFrame = (ev, x, y) => [2 * (x + ev.info.rect.x), 2 * (y + ev.info.rect.y)];
const strokes = (name, ev, sh) => playOf(name).strokes.map(s => ({ T: r3(s.t + sh), d: s.d, hold: s.hold || 0, pts: s.pts.map(([x, y]) => toFrame(ev, x, y)) }));

const game = {
  name: 'fire', in: 1.5 * BAR, out: 7 * BAR, shift: r3(shift), origin: fo,
  pops: ofKind(fire, 'pop', shift), swallows: ofKind(fire, 'swallow', shift), jumps: ofKind(fire, 'jump', shift),
  peeks: ofKind(fire, 'peek', shift), eruptions: ofKind(fire, 'eruption', shift), casts: ofKind(fire, 'cast', shift),
  strokes: strokes('fire', fire, shift),
};

// A short clip of a muted-backing take, placed at Tin for dur seconds. The in
// point is the busiest stretch of eruptions, nudged so the take's sixteenth grid
// (counted from its own backing start) lands on the CM's.
function clip(name, Tin, dur) {
  const ev = load(name), o = origin(ev);
  const play = playOf(name);
  const er = ev.events.filter(e => e.kind === 'eruption').map(e => e.t);
  let best = null;
  for (let c = Math.max(play.shotFrom + .05, 6); c + dur < play.shotTo - .05; c += 1 / 60) {
    const n = er.filter(t => t >= c + .05 && t <= c + dur - .25).length;
    if (!best || n > best.n) best = { c, n };
  }
  const k = Math.round((Tin + o - best.c) / SIXTEENTH);
  const cin = Tin + o - k * SIXTEENTH, sh = Tin - cin;
  return { name, Tin, dur, cin: r3(cin), shift: r3(sh), origin: o, eruptions: ofKind(ev, 'eruption', sh), pops: ofKind(ev, 'pop', sh) };
}
// The DJ take: its backing starts on bar 11, so every note it plays (and both
// pattern switches it triggers from the bottom-right cell) sit on the CM's bars.
const djEv = load('dj'), djo = origin(djEv), djShift = 11 * BAR - djo;
const dj = {
  name: 'dj', in: 11 * BAR, out: 14 * BAR, shift: r3(djShift), origin: djo,
  rect: djEv.info.rect,
  notes: djEv.events.filter(e => e.kind === 'note' && e.level >= .6).map(e => ({ T: r3(e.at + djShift), id: e.id, x: e.x, y: e.y })),
  switches: djEv.events.filter(e => e.kind === 'switch').map(e => ({ T: r3(e.t + djShift), at: r3(e.at + djShift), track: e.track })),
  strokes: strokes('dj', djEv, djShift),
};
const timeline = {
  BEAT, BAR, DUR: 16 * BAR, dj,
  game,
  ice: clip('ice', 8.5 * BAR, BEAT * 2),
  thunder: clip('thunder', 9.5 * BAR, BEAT * 2),
};
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'build/timeline.json'), JSON.stringify(timeline, null, 1));
console.log('fire origin', fo.toFixed(3), 'shift', shift.toFixed(3), 'pops', game.pops.map(p => `${p.n}@${p.T.toFixed(2)}`).join(' '));
console.log('ice', JSON.stringify({ cin: timeline.ice.cin, n: timeline.ice.eruptions.filter(e => e.T >= timeline.ice.Tin && e.T < timeline.ice.Tin + timeline.ice.dur).length }));
console.log('thunder', JSON.stringify({ cin: timeline.thunder.cin, n: timeline.thunder.eruptions.filter(e => e.T >= timeline.thunder.Tin && e.T < timeline.thunder.Tin + timeline.thunder.dur).length }));
