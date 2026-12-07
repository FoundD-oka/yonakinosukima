'use strict';
// ヨナキのすきま — 縦型ショートCM (1080x1920)
// Everything is a pure function of time t, so any frame can be rendered alone.
const W = 1080, H = 1920, TAU = Math.PI * 2, BEAT = 0.48, DUR = 30.72;
window.DUR = DUR;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const FONT = '"Mplus 1p","Noto Sans JP","Hiragino Sans",sans-serif';
const fontOf = s => `900 ${s}px ${FONT}`;

// ---------- math ----------
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, v) => clamp((v - a) / (b - a));
const eOutCubic = t => 1 - (1 - t) ** 3;
const eInCubic = t => t * t * t;
const eInOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const eOutBack = (t, s = 1.8) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
const eOutElastic = t => t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - .75) * TAU / 3) + 1;
function rng(seed) {
  let s = (Math.floor(seed * 7919) * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

// ---------- assets ----------
const SRC = { pose1: 'assets/pose1.png', pose2: 'assets/pose2.png', pose3: 'assets/pose3.png', pose4: 'assets/pose4.png',
  fire: 'src/raw2.webp', thunder: 'src/raw3.webp', ice: 'src/raw4.webp' };
const IMG = {};
const GLOW = {};
function makeGlow(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}
function buildGlows() {
  GLOW.fire = makeGlow([[0, 'rgba(255,255,225,1)'], [.18, 'rgba(255,222,120,.95)'], [.45, 'rgba(255,124,30,.55)'], [.75, 'rgba(210,44,10,.18)'], [1, 'rgba(150,0,0,0)']]);
  GLOW.ember = makeGlow([[0, 'rgba(255,250,210,1)'], [.3, 'rgba(255,170,60,.8)'], [1, 'rgba(255,80,0,0)']]);
  GLOW.ice = makeGlow([[0, 'rgba(255,255,255,1)'], [.3, 'rgba(170,240,255,.7)'], [1, 'rgba(60,160,255,0)']]);
  GLOW.thunder = makeGlow([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,170,.85)'], [.6, 'rgba(190,120,255,.35)'], [1, 'rgba(120,60,255,0)']]);
  GLOW.purple = makeGlow([[0, 'rgba(255,235,255,1)'], [.3, 'rgba(220,140,255,.6)'], [1, 'rgba(140,60,220,0)']]);
  GLOW.pink = makeGlow([[0, 'rgba(255,240,250,1)'], [.35, 'rgba(255,150,220,.6)'], [1, 'rgba(255,90,200,0)']]);
  GLOW.white = makeGlow([[0, 'rgba(255,255,255,1)'], [.4, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]);
  GLOW.gold = makeGlow([[0, 'rgba(255,255,230,1)'], [.35, 'rgba(255,214,90,.6)'], [1, 'rgba(255,160,0,0)']]);
  GLOW.shade = makeGlow([[0, 'rgba(60,20,80,.55)'], [1, 'rgba(60,20,80,0)']]);
}
function glow(kind, x, y, r, alpha = 1) {
  if (alpha <= 0 || r <= 0) return;
  const a = ctx.globalAlpha; ctx.globalAlpha = a * Math.min(1, alpha);
  ctx.drawImage(GLOW[kind], x - r, y - r, r * 2, r * 2); ctx.globalAlpha = a;
}
const tintCache = {};
function tinted(key, color) {
  const k = key + color; if (tintCache[k]) return tintCache[k];
  const im = IMG[key], c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop';
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return tintCache[k] = c;
}
function sprite(img, x, y, o = {}) {
  const s = o.s ?? 1, w = img.width, h = img.height;
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0);
  ctx.scale(s * (o.sx ?? 1) * (o.flip ? -1 : 1), s * (o.sy ?? 1));
  ctx.globalAlpha *= o.alpha ?? 1; if (o.comp) ctx.globalCompositeOperation = o.comp;
  ctx.drawImage(img, -w * (o.ax ?? .5), -h * (o.ay ?? .5)); ctx.restore();
}

// ---------- text ----------
const PRESET = {
  white: { fill: ['#ffffff', '#ffffff', '#f6ecff'], strokes: [[.30, '#260838'], [.15, '#b45cff']], shadow: 'rgba(20,0,30,.6)' },
  ink: { fill: ['#6a2f80', '#4c2641'], strokes: [[.26, '#ffffff']], shadow: 'rgba(90,40,110,.22)' },
  pink: { fill: ['#ffffff', '#ffb3e6', '#ff4fb8'], strokes: [[.30, '#3b0a3a'], [.12, '#ffffff']], shadow: 'rgba(40,0,40,.5)' },
  gold: { fill: ['#fffbe0', '#ffe066', '#ff9a00'], strokes: [[.30, '#3d0c00'], [.12, '#ffffff']], shadow: 'rgba(40,5,0,.55)' },
  fire: { fill: ['#fff6c8', '#ffb02e', '#ff3a14'], strokes: [[.30, '#3a0408'], [.12, '#fff3d6']], shadow: 'rgba(40,0,0,.6)' },
  ice: { fill: ['#ffffff', '#aef6ff', '#2fb6ff'], strokes: [[.30, '#04264d'], [.12, '#ffffff']], shadow: 'rgba(0,20,50,.55)' },
  thunder: { fill: ['#fffde6', '#ffe34a', '#ffa600'], strokes: [[.30, '#2c0f55'], [.12, '#ffffff']], shadow: 'rgba(20,0,50,.6)' },
  purple: { fill: ['#ffffff', '#e2c4ff', '#a764ff'], strokes: [[.30, '#25073d'], [.12, '#ffffff']], shadow: 'rgba(20,0,40,.55)' },
};
// segs: [[string, size], ...] laid out on one baseline, centred on (x, y).
// o.anim: 'pop' | 'slam' | 'drop' | 'none'; o.t0 start; o.t1 optional end
function text(segs, x, y, preset, t, o = {}) {
  const t0 = o.t0 ?? -1e9, age = t - t0;
  if (age < 0) return;
  if (o.t1 !== undefined && t > o.t1 + .14) return;
  const out = o.t1 !== undefined ? 1 - eInCubic(inv(o.t1, o.t1 + .14, t)) : 1;
  if (typeof segs === 'string') segs = [[segs, o.size || 100]];
  const P = PRESET[preset], chars = [];
  let total = 0, maxS = 0;
  for (const [s, size] of segs) {
    ctx.font = fontOf(size); maxS = Math.max(maxS, size);
    for (const ch of [...String(s)]) { const w = ctx.measureText(ch).width; chars.push({ ch, size, w }); total += w + (o.track || 0) * size; }
  }
  const fit = Math.min(1, (o.maxW || 940) / total);
  let cx = -total / 2;
  const stag = o.stagger ?? .03, anim = o.anim || 'pop';
  chars.forEach((c, i) => {
    c.x = cx + c.w / 2; cx += c.w + (o.track || 0) * c.size; c.y = maxS * .36;
    const a = age - i * stag; c.s = 1; c.a = 1; c.r = 0; c.dy = 0;
    if (anim === 'pop') { c.s = a < 0 ? 0 : eOutBack(clamp(a / .26), 2.4); }
    else if (anim === 'slam') { c.s = a < 0 ? 0 : lerp(2.6, 1, eOutCubic(clamp(a / .16))); c.a = clamp(a / .05); }
    else if (anim === 'drop') { c.dy = a < 0 ? -2000 : -420 * (1 - eOutElastic(clamp(a / .7))); c.a = a < 0 ? 0 : 1; }
    if (o.wave) c.dy += Math.sin(t * 9 - i * .7) * c.size * .045 * o.wave;
    if (o.jitter) { const R = rng(Math.floor(t * 24) * 31 + i); c.dy += (R() - .5) * o.jitter; c.r = (R() - .5) * .08; }
  });
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0);
  const gs = (o.scale ?? 1) * fit * out; ctx.scale(gs, gs); ctx.globalAlpha *= (o.alpha ?? 1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const each = fn => { for (const c of chars) { if (c.s <= 0.001 || c.a <= 0) continue; ctx.save(); ctx.translate(c.x, c.y + c.dy); ctx.rotate(c.r); ctx.scale(c.s, c.s); ctx.globalAlpha *= c.a; ctx.font = fontOf(c.size); fn(c); ctx.restore(); } };
  each(c => { ctx.lineWidth = c.size * P.strokes[0][0]; ctx.strokeStyle = P.shadow; ctx.strokeText(c.ch, c.size * .03, c.size * .09); });
  for (const [lw, col] of P.strokes) each(c => { ctx.lineWidth = c.size * lw; ctx.strokeStyle = col; ctx.strokeText(c.ch, 0, 0); });
  each(c => {
    const g = ctx.createLinearGradient(0, -c.size * .8, 0, c.size * .1);
    P.fill.forEach((col, i) => g.addColorStop(i / (P.fill.length - 1), col));
    ctx.fillStyle = g; ctx.fillText(c.ch, 0, 0);
  });
  ctx.restore();
}
function burst(x, y, r1, r2, n, rot, fill, seed = 1, stroke, lw = 10) {
  const R = rng(seed);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 * (.85 + R() * .3) : r1 * (.8 + R() * .4); const a = i / (n * 2) * TAU; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath();
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  if (Array.isArray(fill)) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r1); g.addColorStop(0, fill[0]); g.addColorStop(1, fill[1]); ctx.fillStyle = g; } else ctx.fillStyle = fill;
  ctx.fill(); ctx.restore();
}
function pill(x, y, w, h, fill, stroke, lw = 8) {
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  ctx.fillStyle = fill; ctx.fill();
}

// ---------- effects ----------
function sunburst(cx, cy, rot, n, c1, c2, alpha) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + .5) / n * TAU;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 2600, a0, a1); ctx.closePath(); ctx.fillStyle = i % 2 ? c1 : c2; ctx.fill();
  }
  ctx.restore();
}
function speedLines(cx, cy, t, seed, n, r0, col, alpha) {
  const R = rng(seed * 97 + Math.floor(t * 20));
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, w = .004 + R() * .012, rin = r0 * (.75 + R() * .6);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * rin, cy + Math.sin(a) * rin);
    ctx.lineTo(cx + Math.cos(a - w) * 2400, cy + Math.sin(a - w) * 2400);
    ctx.lineTo(cx + Math.cos(a + w) * 2400, cy + Math.sin(a + w) * 2400); ctx.fill();
  }
  ctx.restore();
}
function embers(t, seed, n, kind = 'ember', speed = 420, alpha = 1, y0min = .3) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const R = rng(seed * 1000 + i), life = .9 + R() * 1.6, ph = R() * life, k = ((t + ph) % life) / life;
    const x0 = R() * W, yb = H * (y0min + R() * (1.1 - y0min)), sp = speed * (.5 + R());
    const x = x0 + Math.sin(t * 2.3 + i) * 36 * R() + (R() - .5) * 220 * k, y = yb - sp * k * life;
    const r = (5 + R() * 12) * (1 - k * .5);
    glow(kind, x, y, r * 3, alpha * Math.sin(Math.PI * k));
  }
  ctx.restore();
}
function snow(t, seed, n, alpha = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const R = rng(seed * 500 + i), life = 2 + R() * 2.5, k = ((t + R() * life) % life) / life;
    const x = R() * W + Math.sin(t * 1.7 + i) * 40, y = -40 + k * (H + 80) * (.6 + R() * .5), r = 3 + R() * 9;
    glow('ice', x, y, r * 2.6, alpha * (.4 + .6 * Math.sin(Math.PI * k)));
  }
  ctx.restore();
}
// Explosion that started at t0 at (x, y).
function explosion(t, t0, x, y, sc, seed, kind = 'fire') {
  const a = t - t0; if (a < 0 || a > 2) return;
  const R = rng(seed);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const core = kind === 'fire' ? 1 : .45;
  glow(kind === 'fire' ? 'fire' : kind, x, y, 760 * sc * core * eOutCubic(clamp(a / .18)), (1 - clamp((a - .04) / (kind === 'fire' ? .5 : .25))) * (kind === 'fire' ? 1 : .8));
  for (let i = 0; i < 70; i++) {
    const ang = R() * TAU, sp = (500 + R() * 1500) * sc, life = .55 + R() * .8, size = (40 + R() * 70) * sc, k = 2.6;
    if (a > life) continue;
    const d = sp * (1 - Math.exp(-k * a)) / k, u = a / life;
    const px = x + Math.cos(ang) * d, py = y + Math.sin(ang) * d - 180 * a * a * sc;
    glow(kind === 'fire' ? (u < .4 ? 'fire' : 'ember') : kind, px, py, size * (1 + u * 1.6) * core, (1 - u) * .9);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const ang = R() * TAU, sp = (1200 + R() * 2200) * sc, life = .35 + R() * .5;
    if (a > life) continue;
    const k = 3, d = sp * (1 - Math.exp(-k * a)) / k, d2 = sp * (1 - Math.exp(-k * Math.max(0, a - .035))) / k;
    ctx.strokeStyle = kind === 'ice' ? 'rgba(210,250,255,.95)' : kind === 'thunder' ? 'rgba(255,245,180,.95)' : 'rgba(255,230,140,.95)';
    ctx.globalAlpha = 1 - a / life; ctx.lineWidth = (5 + R() * 6) * sc;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * d2, y + Math.sin(ang) * d2 + 400 * a * a); ctx.lineTo(x + Math.cos(ang) * d, y + Math.sin(ang) * d + 400 * a * a); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ring(t, t0, x, y, 1000 * sc, kind === 'ice' ? '#bff6ff' : kind === 'thunder' ? '#fff0a0' : '#ffd49a', 46 * sc);
  ctx.restore();
}
function ring(t, t0, x, y, rmax, col, w, dur = .45) {
  const a = t - t0; if (a < 0 || a > dur) return; const u = a / dur;
  ctx.save(); ctx.globalAlpha *= 1 - u; ctx.strokeStyle = col; ctx.lineWidth = w * (1 - u) + 1;
  ctx.beginPath(); ctx.arc(x, y, rmax * eOutCubic(u), 0, TAU); ctx.stroke(); ctx.restore();
}
function sparkles(t, t0, x, y, n, rad, seed, kind = 'white', dur = .7) {
  const a = t - t0; if (a < 0 || a > dur) return; const R = rng(seed);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const ang = R() * TAU, d = rad * (.4 + R() * .8) * eOutCubic(a / dur), sz = 14 + R() * 26, u = a / dur;
    star4(x + Math.cos(ang) * d, y + Math.sin(ang) * d, sz * (1 - u), t * 3 + i, kind, 1 - u);
  }
  ctx.restore();
}
function star4(x, y, r, rot, kind = 'white', alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= alpha;
  glow(kind, 0, 0, r * 1.8, .8);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * .22 : r; const a = i / 8 * TAU; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
}
// Lightning: midpoint displacement with branches.
function boltPts(x1, y1, x2, y2, seed, rough = .35, depth = 7) {
  const R = rng(seed); let pts = [[x1, y1], [x2, y2]], d = Math.hypot(x2 - x1, y2 - y1) * rough;
  for (let l = 0; l < depth; l++) {
    const np = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], [nx, ny] = unit(-(by - ay), bx - ax), off = (R() - .5) * d;
      np.push([ax, ay], [(ax + bx) / 2 + nx * off, (ay + by) / 2 + ny * off]);
    }
    np.push(pts.at(-1)); pts = np; d *= .55;
  }
  return pts;
}
function strokePts(pts) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); }
function drawBolt(pts, w, col, alpha = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; strokePts(pts);
  ctx.strokeStyle = col;
  ctx.globalAlpha = .10 * alpha; ctx.lineWidth = w * 9; ctx.stroke();
  ctx.globalAlpha = .22 * alpha; ctx.lineWidth = w * 4; ctx.stroke();
  ctx.globalAlpha = .9 * alpha; ctx.lineWidth = w * 1.6; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.globalAlpha = alpha; ctx.lineWidth = w * .6; ctx.stroke(); ctx.restore();
}
function lightning(x1, y1, x2, y2, seed, w, col = '#b58cff', alpha = 1) {
  const main = boltPts(x1, y1, x2, y2, seed); drawBolt(main, w, col, alpha);
  const R = rng(seed + 991), base = Math.atan2(y2 - y1, x2 - x1);
  for (let b = 0; b < 4; b++) {
    const s = main[Math.floor(R() * main.length * .8)], ang = base + (R() - .5) * 1.6, len = 140 + R() * 320;
    drawBolt(boltPts(s[0], s[1], s[0] + Math.cos(ang) * len, s[1] + Math.sin(ang) * len, seed + b * 7, .3, 5), w * .45, col, alpha * .9);
  }
}
function shards(t, t0, cx, cy, seed, n, speed, life = .9, sc = 1) {
  const a = t - t0; if (a < 0 || a > life) return; const R = rng(seed);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const ang = R() * TAU, sp = speed * (.35 + R()), len = (70 + R() * 190) * sc, wid = len * (.16 + R() * .14), rs = (R() - .5) * 7, r0 = R() * TAU;
    const k = 2.4, d = sp * (1 - Math.exp(-k * a)) / k, u = a / life;
    const x = cx + Math.cos(ang) * d, y = cy + Math.sin(ang) * d + 260 * a * a, grow = 1 + a * 1.4;
    ctx.save(); ctx.translate(x, y); ctx.rotate(r0 + rs * a); ctx.scale(grow, grow); ctx.globalAlpha = 1 - u * u;
    const g = ctx.createLinearGradient(0, -len / 2, 0, len / 2);
    g.addColorStop(0, 'rgba(255,255,255,.98)'); g.addColorStop(.45, 'rgba(160,236,255,.9)'); g.addColorStop(1, 'rgba(40,140,230,.75)');
    ctx.beginPath(); ctx.moveTo(0, -len / 2); ctx.lineTo(wid / 2, -len * .05); ctx.lineTo(0, len / 2); ctx.lineTo(-wid / 2, len * .08); ctx.closePath();
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function frost(t, alpha, seed = 3) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * .22, W / 2, H / 2, H * .72);
  g.addColorStop(0, 'rgba(200,245,255,0)'); g.addColorStop(.6, 'rgba(200,245,255,.35)'); g.addColorStop(1, 'rgba(235,252,255,.95)');
  ctx.fillStyle = g; ctx.fillRect(-100, -100, W + 200, H + 200);
  const R = rng(seed); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const side = Math.floor(R() * 4), p = R();
    let x = side === 0 ? p * W : side === 1 ? W : side === 2 ? p * W : 0, y = side === 0 ? 0 : side === 1 ? p * H : side === 2 ? H : p * H;
    let ang = Math.atan2(H / 2 - y, W / 2 - x) + (R() - .5) * .9, len = 60 + R() * 200;
    ctx.lineWidth = 3 + R() * 4;
    for (let s = 0; s < 3; s++) {
      const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      for (const sgn of [-1, 1]) { const ba = ang + sgn * .7, bl = len * .4; ctx.beginPath(); ctx.moveTo((x + nx) / 2, (y + ny) / 2); ctx.lineTo((x + nx) / 2 + Math.cos(ba) * bl, (y + ny) / 2 + Math.sin(ba) * bl); ctx.stroke(); }
      x = nx; y = ny; ang += (R() - .5) * .8; len *= .7; ctx.lineWidth *= .7;
    }
  }
  ctx.restore();
}
function fireball(x, y, r, t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow('fire', x, y, r * 2.1, 1);
  for (let k = 0; k < 22; k++) {
    const a = k / 22 * TAU + t * 2.4, fl = .75 + .35 * Math.sin(t * 23 + k * 2.1);
    glow('fire', x + Math.cos(a) * r * .75 * fl, y + Math.sin(a) * r * .75 * fl - r * .15, r * .7, .75);
  }
  glow('white', x, y, r * 1.0, .9);
  ctx.restore();
}
function clipHalf(px, py, nx, ny) {
  // keep points p with (p - P)·n >= 0
  const f = 5000, tx = -ny, ty = nx;
  ctx.beginPath(); ctx.moveTo(px + tx * f, py + ty * f); ctx.lineTo(px - tx * f, py - ty * f);
  ctx.lineTo(px - tx * f + nx * f, py - ty * f + ny * f); ctx.lineTo(px + tx * f + nx * f, py + ty * f + ny * f); ctx.closePath(); ctx.clip();
}

// ---------- すきま (gap) ----------
// g: {x, y, ang (line direction), len, wid, t0 (pen down), t1 (opened), tc (close), uses: [], ink, big}
function gapBody(g, t, heat) {
  if (t < g.t0 || t > g.tc + .35) return;
  const L = g.len / 2, dp = inv(g.t0, g.t1, t);
  const op = (t < g.t1 ? 0 : eOutBack(inv(g.t1, g.t1 + .2, t), 2.2)) * (1 - eInCubic(inv(g.tc, g.tc + .3, t)));
  let pulse = 0;
  for (const u of g.uses) { const a = t - u; if (a > -.06 && a < .45) pulse = Math.max(pulse, a < 0 ? 1 + a / .06 : 1 - a / .45); }
  const hot = heat > 0 && !g.ink;
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.ang);
  // pen stroke while drawing
  if (op < .6) {
    const fade = 1 - clamp(op / .6);
    ctx.lineCap = 'round'; ctx.globalAlpha = fade;
    if (!g.ink) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(220,160,255,.45)'; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(-L + 2 * L * dp, 0); ctx.stroke(); ctx.restore(); }
    ctx.strokeStyle = g.ink ? '#4c2641' : '#ffffff'; ctx.lineWidth = g.ink ? 15 : 11;
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(-L + 2 * L * dp, 0); ctx.stroke(); ctx.globalAlpha = 1;
    if (!g.ink && dp < 1) { ctx.globalCompositeOperation = 'lighter'; star4(-L + 2 * L * dp, 0, 34, t * 6, 'purple', 1); ctx.globalCompositeOperation = 'source-over'; }
  }
  if (op > 0) {
    const w = Math.max(2, g.wid * op * (1 + .45 * pulse));
    // halo
    ctx.save(); ctx.scale(1, Math.max(.08, (w * .5 + 70) / (L + 70)));
    if (g.ink) glow('shade', 0, 0, L + 90, .7 * op);
    else { ctx.globalCompositeOperation = 'lighter'; glow(hot ? 'fire' : 'purple', 0, 0, L + 110, .5 * op + .5 * pulse); }
    ctx.restore();
    // dark slit
    ctx.save(); ctx.scale(1, w / 2 / L);
    const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, L);
    gg.addColorStop(0, '#05010a'); gg.addColorStop(.7, '#1d0630'); gg.addColorStop(1, hot ? '#7a1a10' : '#5b1f86');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, L, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, 0, L, w / 2, 0, 0, TAU);
    ctx.save(); ctx.globalCompositeOperation = g.ink ? 'source-over' : 'lighter';
    ctx.lineWidth = 18 + 10 * pulse; ctx.strokeStyle = hot ? 'rgba(255,120,30,.35)' : 'rgba(200,120,255,.35)'; ctx.stroke(); ctx.restore();
    ctx.lineWidth = 6 + 5 * pulse; ctx.strokeStyle = hot ? '#ffd27a' : g.ink ? '#a24bd1' : '#f0c8ff'; ctx.stroke();
    // inner swirl dots
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * TAU + t * (2 + k * .2), rr = .55 + .3 * Math.sin(t * 3 + k);
      glow(hot ? 'ember' : 'purple', Math.cos(a) * L * rr, Math.sin(a) * w / 2 * rr, 16, .55 * op);
    }
    ctx.restore();
  }
  ctx.restore();
  // flames licking upward from the rim
  if (op > 0 && hot) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const c = Math.cos(g.ang), s = Math.sin(g.ang), w = g.wid * op;
    const n = g.big ? 22 : 14;
    for (let k = 0; k < n; k++) {
      const th = k / n * TAU + t * 1.3, lx = Math.cos(th) * g.len / 2, ly = Math.sin(th) * w / 2;
      const x = g.x + lx * c - ly * s, y = g.y + lx * s + ly * c;
      for (let j = 0; j < 3; j++) {
        const fl = (t * 3.2 + k * .37 + j * .33) % 1;
        glow('fire', x + Math.sin(t * 9 + k + j) * 8, y - fl * 90 * heat * (g.big ? 1.7 : 1), (34 - fl * 22) * (g.big ? 1.5 : 1) * heat, (1 - fl) * .85 * op);
      }
    }
    ctx.restore();
  }
}
function gapLip(g, t, heat) {
  if (t < g.t1 || t > g.tc + .3) return;
  const op = eOutCubic(inv(g.t1, g.t1 + .12, t)) * (1 - inv(g.tc, g.tc + .3, t));
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.ang); ctx.lineCap = 'round'; ctx.globalAlpha = op;
  ctx.strokeStyle = heat > 0 && !g.ink ? '#ffe2a0' : g.ink ? '#4c2641' : '#f6dcff'; ctx.lineWidth = g.ink ? 9 : 7;
  const L = g.len / 2 * .92; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.stroke(); ctx.restore();
}

// ---------- Yonaki flights ----------
function makeArc(p0, t0, p1, t1, g, kind = 'dash', s = .5, extra = {}) {
  const d = t1 - t0, vx = (p1[0] - p0[0]) / d, vy = (p1[1] - p0[1] - .5 * g * d * d) / d;
  return { p0, p1, t0, t1, g, kind, s, v0: [vx, vy], v1: [vx, vy + g * d], ...extra };
}
function arcAt(a, t) { const u = t - a.t0; return { x: a.p0[0] + a.v0[0] * u, y: a.p0[1] + a.v0[1] * u + .5 * a.g * u * u, vx: a.v0[0], vy: a.v0[1] + a.g * u }; }
function drawYon(st, kind, s, o = {}) {
  const sp = Math.hypot(st.vx, st.vy);
  if (kind === 'dash') {
    const ang = Math.atan2(st.vy, st.vx), left = Math.cos(ang) < 0;
    let a = left ? ang - Math.PI : ang; a = Math.atan2(Math.sin(a), Math.cos(a)); a = clamp(a, -1.15, 1.15);
    const str = 1 + clamp(sp / 4500) * .28;
    sprite(o.img || IMG.pose3, st.x, st.y, { s, rot: a, flip: left, sx: str, sy: 1 / Math.sqrt(str), alpha: o.alpha });
  } else {
    const tilt = clamp(st.vx / 2600, -.35, .35), str = 1 + clamp(-st.vy / 5000, -.12, .16);
    sprite(o.img || IMG.pose2, st.x, st.y, { s, rot: tilt, sx: 1 / Math.sqrt(str), sy: str, alpha: o.alpha });
  }
}
function flyer(t, a, o = {}) {
  const pre = .16, post = a.noEntry ? 0 : .16;
  if (t < a.t0 - pre || t > a.t1 + post) return;
  ctx.save();
  if (t < a.t0 + .3) { const [nx, ny] = unit(...a.v0); clipHalf(a.p0[0], a.p0[1], nx, ny); }
  if (!a.noEntry && t > a.t1 - .3) { const [nx, ny] = unit(...a.v1); clipHalf(a.p1[0], a.p1[1], -nx, -ny); }
  if (o.aura > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let k = 9; k >= 0; k--) {
      const tk = t - k * .022; if (tk < a.t0 - pre) continue;
      const st = arcAt(a, tk), fl = .8 + .3 * Math.sin(t * 30 + k);
      glow('fire', st.x, st.y + 10, (150 - k * 11) * a.s * 1.6 * fl * o.aura, .55 * o.aura);
    }
    ctx.restore();
  }
  if (o.trail) {
    for (let k = o.trail; k >= 1; k--) {
      const tk = t - k * (o.trailDt || .02); if (tk < a.t0 - pre) continue;
      drawYon(arcAt(a, tk), a.kind, a.s, { img: tinted(a.kind === 'dash' ? 'pose3' : 'pose2', o.trailCol || '#b070ff'), alpha: .42 * (1 - k / (o.trail + 1)) });
    }
  }
  drawYon(arcAt(a, t), a.kind, a.s);
  ctx.restore();
}

// ---------- camera / post events ----------
const SHAKE = [], ZOOM = [], FLASH = [], CA = [], IMPACT = [];
const SFX = []; window.SFX = SFX;
const sfx = (t, name, o = {}) => SFX.push({ t: +t.toFixed(3), name, ...o });
function camera(t) {
  let x = 0, y = 0, r = 0, z = 1;
  for (const [t0, amp, k] of SHAKE) {
    const u = t - t0; if (u < 0 || u > 1.5) continue;
    const e = amp * Math.exp(-k * u);
    x += e * Math.sin(u * 91 + t0 * 7); y += e * Math.cos(u * 77 + t0 * 3); r += e * .0009 * Math.sin(u * 63 + t0);
  }
  for (const [t0, amt, k] of ZOOM) { const u = t - t0; if (u >= 0 && u < 1.5) z += amt * Math.exp(-k * u); }
  const shakeMag = Math.hypot(x, y);
  return { x, y, r, z: z * (1 + Math.min(.08, shakeMag * .0016)) };
}

// ---------- background helpers ----------
let PAPER;
function buildPaper() {
  const c = document.createElement('canvas'); c.width = W + 400; c.height = H + 400; const x = c.getContext('2d');
  x.fillStyle = '#fcfbf7'; x.fillRect(0, 0, c.width, c.height);
  const blob = (cx, cy, r, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); };
  blob(300, 420, 700, 'rgba(255,190,230,.45)'); blob(1250, 1700, 800, 'rgba(200,170,255,.45)'); blob(1300, 500, 500, 'rgba(180,240,255,.35)'); blob(250, 1900, 600, 'rgba(255,230,170,.35)');
  x.fillStyle = 'rgba(120,80,150,.10)';
  for (let yy = 0; yy < c.height; yy += 64) for (let xx = (yy / 64) % 2 ? 32 : 0; xx < c.width; xx += 64) { x.beginPath(); x.arc(xx, yy, 4, 0, TAU); x.fill(); }
  PAPER = c;
}
function paperBG() { ctx.drawImage(PAPER, -200, -200); }
function vgrad(top, bot) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400); }
function stars(t, alpha, seed = 9, n = 60) {
  if (alpha <= 0) return; const R = rng(seed);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, ph = R() * TAU, s = 4 + R() * 10; star4(x, y, s * (.6 + .4 * Math.sin(t * 3 + ph)), 0, 'white', alpha * (.5 + .5 * Math.sin(t * 2.2 + ph))); }
  ctx.restore();
}
const FACE = { fire: [.50, .40], thunder: [.48, .36], ice: [.49, .38] };
function drawKV(kind, z = 1.08, o = {}) {
  const img = IMG[kind], [fx, fy] = FACE[kind], base = Math.max(W / img.width, H / img.height), s = base * z;
  const px = (o.px ?? (W / 2 + (fx - .5) * img.width * base)) + (o.dx || 0), py = (o.py ?? (H / 2 + (fy - .5) * img.height * base)) + (o.dy || 0);
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1;
  if (o.filter) ctx.filter = o.filter;
  ctx.drawImage(img, px - fx * img.width * s, py - fy * img.height * s, img.width * s, img.height * s);
  if (o.blur > 0) {
    ctx.globalAlpha *= .24;
    for (let k = 1; k <= 4; k++) { const s2 = s * (1 + o.blur * k * .03); ctx.drawImage(img, px - fx * img.width * s2, py - fy * img.height * s2, img.width * s2, img.height * s2); }
  }
  ctx.restore();
  return { px, py, s };
}
function darken(a, col = '0,0,0') { if (a <= 0) return; ctx.fillStyle = `rgba(${col},${a})`; ctx.fillRect(-200, -200, W + 400, H + 400); }


// =====================================================================
// TIMELINE — the CM runs on the game's own 125 BPM grid (see plan.js)
// =====================================================================
let TL;
const BAR = BEAT * 4;
const SCENES = [];
const scene = (a, b, draw) => SCENES.push({ a, b, draw });

// ---------- real gameplay frames ----------
const CAP = new Map();
function capKey(name, c) { const f = Math.max(0, Math.round(c * 60) - 2); return `capture/${name}/f${String(f).padStart(5, '0')}.jpg`; }
function capsAt(t) {
  const out = [], g = TL.game;
  if (t >= g.in && t < g.out) out.push(capKey('fire', t - g.shift));
  for (const k of ['ice', 'thunder']) { const c = TL[k]; if (t >= c.Tin && t < c.Tin + c.dur) out.push(capKey(k, t - c.shift)); }
  if (t >= TL.dj.in && t < TL.dj.out) out.push(capKey('dj', t - TL.dj.shift));
  return out;
}
window.prepare = t => Promise.all(capsAt(t).map(key => CAP.get(key)?.p || (() => {
  const img = new Image(), p = new Promise(res => { img.onload = () => res(img); img.onerror = () => res(null); });
  img.src = key; CAP.set(key, { img, p });
  if (CAP.size > 90) CAP.delete(CAP.keys().next().value);
  return p;
})()));
function capImg(key) { const e = CAP.get(key); return e && e.img.complete && e.img.naturalWidth ? e.img : null; }
// Draw a capture frame scaled by z so that source point (sx, sy) lands on (dx, dy).
function drawCap(img, cam) {
  ctx.fillStyle = '#fcfbf7'; ctx.fillRect(-200, -200, W + 400, H + 400);
  if (img) ctx.drawImage(img, cam.dx - cam.sx * cam.z, cam.dy - cam.sy * cam.z, 1080 * cam.z, 1920 * cam.z);
}
const toScreen = (p, cam) => [cam.dx + (p[0] - cam.sx) * cam.z, cam.dy + (p[1] - cam.sy) * cam.z];
function realBadge(t, t0) {
  const p = eOutBack(inv(t0, t0 + .2, t), 2);
  ctx.save(); ctx.translate(W - 190, 96); ctx.scale(p, p); pill(0, 0, 300, 64, 'rgba(40,12,58,.78)', 'rgba(255,255,255,.9)', 4); ctx.restore();
  ctx.save(); ctx.font = fontOf(32); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  ctx.translate(W - 190, 98); ctx.scale(p, p); ctx.fillText('実際のゲーム画面', 0, 0); ctx.restore();
}
function finger(x, y, press = 1) {
  ctx.save(); ctx.font = '150px "Apple Color Emoji"'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.translate(x + 26, y - 6); ctx.rotate(-.18); ctx.scale(press, press); ctx.fillText('👆', 0, 0); ctx.restore();
}
function touchDot(x, y, a) {
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(120,60,170,.85)'; ctx.stroke(); ctx.restore();
}
function penAt(s, t) {
  const u = clamp((t - s.T) / s.d), k = u * u * (3 - 2 * u), pts = s.pts;
  let total = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
  let d = k * total;
  for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const f = seg[i] ? Math.min(1, d / seg[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; } d -= seg[i]; }
  return pts.at(-1);
}

// ---------- 1. HOOK: effect festival (0 - 1.5 bars) ----------
let HOOK_CUTS;
function elementFX(kind, t, t0, seed, power = 1) {
  const lt = t - t0;
  if (kind === 'fire') {
    embers(t, seed, 60, 'ember', 520, 1, .2);
    explosion(t, t0 + (t0 === 0 ? .03 : 0), W * .5, H * .62, .9 * power, seed + 3);
  } else if (kind === 'thunder') {
    if (lt < .22) {
      const fl = Math.floor(lt * 30) % 2 ? .55 : 1;
      lightning(W * (.2 + .2 * rng(seed)()), -60, W * .45, H * .55, seed * 13 + Math.floor(lt * 15), 13 * power, '#b58cff', fl);
      lightning(W * .95, H * .15, W * .6, H * .8, seed * 17 + Math.floor(lt * 15), 10 * power, '#ffd76a', fl);
    }
    explosion(t, t0, W * .5, H * .42, .6 * power, seed + 5, 'thunder');
    embers(t, seed, 40, 'thunder', 300, .8, .1);
  } else {
    shards(t, t0, W * .5, H * .4, seed, 34, 1900 * power, 1.0, 1.1);
    snow(t, seed, 40, .9);
    frost(t, .45);
  }
}
function hookScene(t) {
  const cut = HOOK_CUTS.find(c => t >= c[0] && t < c[1]) || HOOK_CUTS.at(-1);
  const [t0, , kind, big] = cut, lt = t - t0;
  const z = big ? 1.08 + .16 * (1 - eOutCubic(clamp(lt / .3))) : 1.12 + .2 * inv(4 * BEAT, 6 * BEAT, t) + .04 * (1 - eOutCubic(clamp(lt / .15)));
  drawKV(kind, z, { blur: t < .05 ? 0 : big ? 1 - clamp(lt / .1) : .6 * (1 - clamp(lt / .08)) });
  elementFX(kind, t, t0, Math.floor(t0 * 10) + 1, big ? 1 : .7);
  if (t >= 4 * BEAT) { speedLines(W / 2, H * .5, t, 4, 70, 420, '#ffffff', .55); darken(.18); }
  const bounce = 1 + .07 * Math.exp(-12 * (t % BEAT));
  text('線をひくだけで', W / 2, 300, 'white', t, { size: 122, anim: 'none', scale: t < .05 ? 1 : bounce });
  if (t >= 4 * BEAT) {
    const bp = eOutBack(inv(4 * BEAT, 4 * BEAT + .15, t), 2.2);
    burst(W / 2, 980, 500 * bp, 350 * bp, 16, t * .6, ['#ff8ab0', '#ff1f5a'], 7, '#ffffff', 14);
    burst(W / 2, 980, 410 * bp, 290 * bp, 16, -t * .5, ['#fff2a0', '#ffae00'], 8);
    text('こうなる！？', W / 2, 960, 'gold', t, { size: 200, anim: 'slam', t0: 4 * BEAT, stagger: .04, rot: -.05, jitter: 8 });
  }
}

// ---------- 2. REAL GAMEPLAY: how to play + combo to 10 ----------
function gameCam(t) {
  const g = TL.game, p1 = g.pops[0].T, p10 = g.pops.find(p => p.n === 10);
  // follow the finger: the entrance first, then the exit, then the whole board
  const s1 = g.strokes[1].T;
  const a = { z: 1.45, sx: 650, sy: 880, dx: 540, dy: 1040 }, b = { z: 1.4, sx: 520, sy: 860, dx: 540, dy: 1040 }, full = { z: 1, sx: 540, sy: 960, dx: 540, dy: 1000 };
  const kb = eInOut(inv(s1 - .35, s1 + .05, t)), k = eInOut(inv(p1 + .3, p1 + .8, t));
  const cam = {}; for (const key in a) cam[key] = lerp(lerp(a[key], b[key], kb), full[key], k);
  if (p10 && t >= p10.T) { const u = eOutCubic(inv(p10.T, p10.T + .3, t)); cam.z *= 1 + .1 * u; cam.sy = lerp(cam.sy, 1150, u); cam.dy = lerp(cam.dy, 1120, u); }
  return cam;
}
function climaxText(t, y, t0) {
  const bp = eOutBack(inv(t0, t0 + .2, t), 2);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow('fire', W / 2, y, 700 * bp, .9); ctx.restore();
  burst(W / 2, y + 10, 470 * bp, 330 * bp, 20, t * .8, ['#ff6a3a', '#d8100c'], 31, '#ffe9a0', 16);
  burst(W / 2, y + 10, 390 * bp, 270 * bp, 20, -t * .6, ['#fff0a0', '#ffa000'], 32);
  text([['10', 260], ['連コンボ!!!', 118]], W / 2, y, 'gold', t, { t0, anim: 'slam', stagger: .03, jitter: 6, rot: -.04, maxW: 820 });
  if (t >= t0 + .18) {
    const p = eOutBack(inv(t0 + .18, t0 + .35, t), 2.6), pulse = 1 + .06 * Math.sin(t * 14);
    ctx.save(); ctx.translate(250, y - 190); ctx.rotate(-.2); ctx.scale(p * pulse, p * pulse); pill(0, 0, 250, 104, '#ff1f4b', '#ffffff', 10); ctx.restore();
    text('MAX', 250, y - 192, 'white', t, { size: 76, anim: 'none', rot: -.2, scale: p * pulse });
  }
}
function comboText(t) {
  const g = TL.game; let c = null; for (const p of g.pops) if (t >= p.T) c = p;
  if (!c || c.n < 2) return;
  const tc = c.T, n = c.n, y = 300;
  if (n < 10) { ctx.save(); ctx.translate(W / 2, y); ctx.scale(.8, .8); ctx.translate(-W / 2, -y); }
  if (n === 2) {
    const bp = eOutBack(inv(tc, tc + .2, t), 2);
    burst(W / 2, y - 5, 300 * bp, 215 * bp, 14, t * .5, ['#ffd0f0', '#ff5cc4'], 21, '#ffffff', 12);
    text([['2', 190], ['連コンボ！', 112]], W / 2, y, 'pink', t, { t0: tc, anim: 'slam', stagger: .025 });
  } else if (n === 3) {
    const bp = eOutBack(inv(tc, tc + .2, t), 2);
    burst(W / 2, y - 5, 330 * bp, 235 * bp, 16, -t * .6, ['#ffd36a', '#ff4a14'], 22, '#fff1c0', 14);
    text([['3', 210], ['連コンボ!!', 120]], W / 2, y, 'fire', t, { t0: tc, anim: 'slam', stagger: .025, jitter: 5 });
  } else if (n < 10) {
    const bp = eOutBack(inv(tc, tc + .12, t), 2.4), sc = 1 + (n - 4) * .07;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow('fire', W / 2, y - 10, 440 * sc * bp, .55); ctx.restore();
    burst(W / 2, y - 5, 270 * sc * bp, 200 * sc * bp, 14, t * 1.4, n % 2 ? ['#ffd36a', '#ff6a1a'] : ['#ffc04a', '#ff2e2a'], n, '#fff1c0', 12);
    text([[String(n), 210], ['連!', 130]], W / 2, y, 'fire', t, { t0: tc, anim: 'slam', stagger: .015, scale: sc, jitter: 7 });
  } else climaxText(t, y + 40, tc);
  if (n < 10) ctx.restore();
}
function gameScene(t) {
  const g = TL.game, cam = gameCam(t);
  drawCap(capImg(capKey('fire', t - g.shift)), cam);
  // touch indicators at the real pen position
  g.strokes.forEach((s, i) => {
    const tp = t - 2 / 60;
    if (tp < s.T - .18 || tp > s.T + s.d + .22) return;
    const [x, y] = toScreen(penAt(s, tp), cam);
    const a = tp < s.T ? inv(s.T - .18, s.T - .05, tp) : 1 - inv(s.T + s.d, s.T + s.d + .22, tp);
    if (i < 2) { ctx.save(); ctx.globalAlpha = a; finger(x, y, tp < s.T ? lerp(1.15, 1, inv(s.T - .18, s.T, tp)) : 1); ctx.restore(); }
    else touchDot(x, y, a);
  });
  realBadge(t, g.in);
  // how-to captions
  const s0 = g.strokes[0].T, s1 = g.strokes[1].T, p1 = g.pops[0].T, j1 = g.jumps[0].T, pk1 = g.peeks[0].T;
  const step = (num, a, b, l1, l2, t2) => {
    if (t < a || t >= b) return;
    const bp = eOutBack(inv(a, a + .22, t), 2.5);
    ctx.save(); ctx.translate(W / 2, 205); ctx.scale(bp, bp); ctx.beginPath(); ctx.arc(0, 0, 56, 0, TAU); ctx.fillStyle = '#ff4fb8'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
    text(num, W / 2, 207, 'white', t, { size: 80, anim: 'none', scale: bp });
    text(l1, W / 2, 330, 'ink', t, { size: 86, t0: a + .05, stagger: .025 });
    text(l2, W / 2, 448, 'pink', t, { size: 100, t0: t2, stagger: .03 });
  };
  step('1', s0 - .45, s1 - .12, '線を1本ひくと…', 'ヨナキが もぐる！', j1);
  step('2', s1 - .12, p1 + .5, 'もう1本ひくと…', 'そこから とびだす！', pk1);
  if (t >= p1 && t < p1 + .7) {
    const ex = g.strokes[1].pts, [x, y] = toScreen([(ex[0][0] + ex[1][0]) / 2, (ex[0][1] + ex[1][1]) / 2], cam);
    text('スポッ！', x + 30, y - 210, 'pink', t, { size: 104, t0: p1, rot: -.14, stagger: .03, t1: p1 + .55 });
  }
  if (t >= p1 + .5 && t < g.pops[1].T) text('つづけて くぐると…', W / 2, 300, 'white', t, { size: 80, t0: p1 + .5, stagger: .02 });
  // first fire relay
  const e1 = g.eruptions[0];
  if (e1 && t >= e1.T && t < e1.T + 1.1 && !(g.pops.find(p => p.n === 10)?.T <= t)) {
    text('鬼火リレー！', 760, 1430, 'fire', t, { size: 92, t0: e1.T, rot: -.1, stagger: .03, t1: e1.T + .95 });
  }
  comboText(t);
}

// ---------- 3. FIRE KV payoff + "炎だけじゃない" ----------
function fireKVScene(t) {
  const a = 7 * BAR, lt = t - a, p10 = TL.game.pops.find(p => p.n === 10)?.T ?? a;
  drawKV('fire', 1.08 + .26 * (1 - eOutCubic(clamp(lt / .7))), { blur: 1.2 * (1 - clamp(lt / .25)) });
  embers(t, 5, 90, 'ember', 600, 1, .1);
  explosion(t, a, W * .5, H * .45, 1.4, 909);
  explosion(t, a + BEAT * .75, W * .25, H * .7, .7, 910);
  explosion(t, a + BEAT * 1.25, W * .78, H * .62, .7, 911);
  const b = a + 2 * BEAT;
  darken(.5 * eOutCubic(inv(b - .05, b + .12, t)));
  if (t < b) {
    climaxText(t, 410, Math.min(p10, a));
    text('ドカーン!!', 720, 1330, 'fire', t, { size: 150, t0: a + .02, rot: .14, stagger: .035, jitter: 6, t1: b - .1 });
  } else {
    darken(.4 * inv(b, b + .1, t), '30,0,20');
    speedLines(W / 2, 960, t, 8, 60, 520, '#ffffff', .5);
    text('炎だけ', W / 2, 870, 'fire', t, { size: 170, t0: b + .02, anim: 'slam', stagger: .04 });
    text('じゃない！', W / 2, 1060, 'white', t, { size: 170, t0: b + .14, anim: 'slam', stagger: .04 });
  }
  const e = a + BAR;
  frost(t, eInCubic(inv(e - .2, e, t)), 5);
  ctx.save(); ctx.globalAlpha = eInCubic(inv(e - .12, e, t)) * .8; ctx.fillStyle = '#e9fdff'; ctx.fillRect(-200, -200, W + 400, H + 400); ctx.restore();
}

// ---------- 4/5. ICE and THUNDER: art, then the real thing ----------
function clipScene(t, k) {
  const c = TL[k];
  drawCap(capImg(capKey(k, t - c.shift)), { z: 1, sx: 540, sy: 960, dx: 540, dy: 1000 });
  realBadge(t, c.Tin);
  text(k === 'ice' ? '氷も！' : '雷も！', W / 2, 300, k, t, { size: 170, anim: 'none' });
}
function iceScene(t) {
  const a = 8 * BAR, lt = t - a;
  if (t >= TL.ice.Tin) return clipScene(t, 'ice');
  drawKV('ice', 1.06 + .22 * (1 - eOutCubic(clamp(lt / .5))), { blur: 1.1 * (1 - clamp(lt / .2)) });
  snow(t, 31, 70, 1);
  frost(t, .55 + .15 * Math.sin(t * 4) - .35 * eOutCubic(clamp(lt / .5)) + .35, 7);
  shards(t, a, W * .5, H * .4, 51, 40, 2100, 1.1, 1.15);
  shards(t, a + BEAT, W * .5, H * .42, 52, 54, 2600, 1.0, 1.35);
  explosion(t, a + BEAT, W * .5, H * .42, .8, 53, 'ice');
  text('氷も！', W / 2, 330, 'ice', t, { size: 230, t0: a + .03, anim: 'slam', stagger: .05 });
  text('パキーン!', 700, 1340, 'ice', t, { size: 140, t0: a + BEAT + .02, rot: .12, stagger: .035, jitter: 5 });
}
function thunderScene(t) {
  const a = 9 * BAR, lt = t - a;
  if (t >= TL.thunder.Tin) return clipScene(t, 'thunder');
  drawKV('thunder', 1.06 + .22 * (1 - eOutCubic(clamp(lt / .5))), { blur: 1.1 * (1 - clamp(lt / .2)) });
  embers(t, 61, 50, 'thunder', 260, .8, .1);
  const strike = (t0, x1, y1, x2, y2, w, dur, seed) => { const u = t - t0; if (u >= 0 && u < dur) lightning(x1, y1, x2, y2, seed * 31 + Math.floor(u * 30), w, u % .066 < .033 ? '#c79bff' : '#ffe17a', 1 - u / dur * .5); };
  strike(a, W * .62, -80, W * .5, H * .5, 16, .26, 1);
  strike(a, W * .1, H * .2, W * .42, H * .62, 9, .2, 2);
  strike(a + BEAT, W * .3, -80, W * .45, H * .48, 17, .28, 4);
  strike(a + BEAT, W * .95, -40, W * .6, H * .52, 14, .24, 5);
  explosion(t, a, W * .5, H * .5, .7, 71, 'thunder');
  explosion(t, a + BEAT, W * .45, H * .48, .9, 72, 'thunder');
  const R = rng(Math.floor(t * 12));
  for (let i = 0; i < 2; i++) { const x = W * (.2 + R() * .6), y = H * (.35 + R() * .4), an = R() * TAU; lightning(x, y, x + Math.cos(an) * 160, y + Math.sin(an) * 160, Math.floor(t * 30) + i * 7, 4, '#ffe17a', .8); }
  text('雷も！', W / 2, 330, 'thunder', t, { size: 230, t0: a + .03, anim: 'slam', stagger: .05 });
  text('ビリビリッ!', 340, 1330, 'thunder', t, { size: 130, t0: a + BEAT + .02, rot: -.12, stagger: .03, jitter: 9 });
  if (t > TL.thunder.Tin - .1) lightning(W * .55, -80, W * .5, H * .6, 991 + Math.floor(t * 30), 14, '#c79bff', 1);
}

// ---------- 6. THREE YONAKI ----------
function trioScene(t) {
  const a = 10 * BAR;
  vgrad('#2a0b45', '#0f0320');
  sunburst(W / 2, H / 2, t * .4, 24, 'rgba(255,255,255,.07)', 'rgba(255,255,255,0)', 1);
  const kinds = ['fire', 'ice', 'thunder'], labels = ['炎', '氷', '雷'], tin = [a, a + BEAT * .5, a + BEAT];
  const slant = 110;
  kinds.forEach((k, i) => {
    const L = i * 360 - (i === 0 ? 300 : 0), R = (i + 1) * 360 + (i === 2 ? 300 : 0);
    const p = eOutCubic(inv(tin[i], tin[i] + .24, t)); if (p <= 0) return;
    const oy = (i % 2 ? 1 : -1) * H * (1 - p);
    ctx.save(); ctx.translate(0, oy);
    ctx.beginPath(); ctx.moveTo(L + slant, -50); ctx.lineTo(R + slant, -50); ctx.lineTo(R - slant, H + 50); ctx.lineTo(L - slant, H + 50); ctx.closePath();
    ctx.save(); ctx.clip(); drawKV(k, .98 + .04 * Math.sin(t * 2 + i), { px: i * 360 + 195, py: 820 }); ctx.restore();
    ctx.lineWidth = 16; ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.restore();
  });
  kinds.forEach((k, i) => text(labels[i], i * 360 + 140, 1190, k, t, { size: 190, t0: tin[i] + .1, anim: 'slam' }));
  text('3つのヨナキ！', W / 2, 250, 'gold', t, { size: 130, t0: a + .02, stagger: .035 });
  const b = a + 2 * BEAT;
  if (t >= b) {
    darken(.25 * inv(b, b + .15, t));
    text('開くたびに', W / 2, 1420, 'white', t, { size: 92, t0: b + .02, stagger: .03 });
    text('ちがうヨナキ！', W / 2, 1545, 'pink', t, { size: 116, t0: b + .14, stagger: .035 });
  }
}

// ---------- 7. DJ: the whole board is an instrument (real take) ----------
const ROW_COL = r => r < 3 ? '120,235,255' : r < 6 ? '255,110,215' : '255,170,60';
function djScene(t) {
  const d = TL.dj, cam = { z: 1, sx: 540, sy: 960, dx: 540, dy: 1000 }, A = d.in;
  drawCap(capImg(capKey('dj', t - d.shift)), cam);
  // the 3 x 9 instrument grid the game plays from
  const r = d.rect, x0 = 2 * r.x, y0 = 2 * r.y, cw = 2 * r.w / 3, ch = 2 * r.h / 9;
  const cellRect = id => { const row = Math.floor((id - 1) / 3), col = (id - 1) % 3; const [ax, ay] = toScreen([x0 + col * cw, y0 + row * ch], cam); return [ax, ay, cw * cam.z, ch * cam.z, row]; };
  const gin = eOutCubic(inv(A, A + .35, t));
  ctx.save(); ctx.globalAlpha = gin;
  for (let row = 0; row < 9; row++) { const [ax, ay] = toScreen([x0, y0 + row * ch], cam); ctx.fillStyle = `rgba(${ROW_COL(row)},.07)`; ctx.fillRect(ax, ay, 3 * cw, ch); }
  ctx.strokeStyle = 'rgba(110,60,150,.35)'; ctx.lineWidth = 3; ctx.setLineDash([14, 12]);
  for (let i = 1; i < 3; i++) { const [ax, ay] = toScreen([x0 + i * cw, y0], cam), [, by] = toScreen([x0, y0 + 9 * ch], cam); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, by); ctx.stroke(); }
  for (let i = 1; i < 9; i++) { const [ax, ay] = toScreen([x0, y0 + i * ch], cam), [bx] = toScreen([x0 + 3 * cw, y0], cam); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, ay); ctx.stroke(); }
  ctx.setLineDash([]); ctx.restore();
  // a cell lights up on every note it plays
  for (const n of d.notes) {
    const a = t - n.T; if (a < 0 || a > .38) continue;
    const [ax, ay, w, h, row] = cellRect(n.id), k = 1 - a / .38;
    ctx.save(); ctx.fillStyle = `rgba(${ROW_COL(row)},${.42 * k})`; ctx.beginPath(); ctx.roundRect(ax + 6, ay + 6, w - 12, h - 12, 18); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = `rgba(${ROW_COL(row)},${.9 * k})`; ctx.stroke(); ctx.restore();
    if (a < .3 && n.id !== 27) { const u = a / .3; ctx.save(); ctx.globalAlpha = 1 - u; ctx.font = fontOf(64); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.fillStyle = `rgb(${ROW_COL(row)})`; const nx = ax + w * (.3 + .4 * ((n.id * 7) % 5) / 4), ny = ay + h / 2 - 70 * eOutCubic(u); ctx.strokeText('♪', nx, ny); ctx.fillText('♪', nx, ny); ctx.restore(); }
  }
  // high / low guide on the edge
  if (t < A + BAR) {
    const p = eOutBack(inv(A + .2, A + .45, t), 2) * (1 - inv(A + BAR - .2, A + BAR, t));
    const [, top] = toScreen([0, y0 + 1.5 * ch], cam), [, bot] = toScreen([0, y0 + 7.5 * ch], cam);
    text('↑高い音', 905, top, 'white', t, { size: 54, anim: 'none', scale: p });
    text('↓低い音', 905, bot, 'white', t, { size: 54, anim: 'none', scale: p });
  }
  // the bottom-right cell switches the backing on the next bar
  d.switches.forEach((sw, i) => {
    if (t < sw.T - .05 || t > sw.at + .35) return;
    const [ax, ay, w, h] = cellRect(27), pulse = .5 + .5 * Math.sin(t * 22);
    ctx.save(); ctx.lineWidth = 10; ctx.strokeStyle = `rgba(255,214,60,${.6 + .4 * pulse})`; ctx.beginPath(); ctx.roundRect(ax + 5, ay + 5, w - 10, h - 10, 20); ctx.stroke(); ctx.restore();
    if (i === 0) text('右下で 曲チェンジ！', 700, ay - 70, 'thunder', t, { size: 78, t0: sw.T, stagger: .02, rot: -.04, t1: sw.at + .2 });
  });
  // touches
  for (const s of d.strokes) {
    const tp = t - 2 / 60, end = s.T + s.d + (s.hold || 0);
    if (tp < s.T - .12 || tp > end + .18) continue;
    const [x, y] = toScreen(penAt(s, tp), cam);
    const a = tp < s.T ? inv(s.T - .12, s.T - .03, tp) : 1 - inv(end, end + .18, tp);
    ctx.save(); ctx.globalAlpha = a; finger(x, y, tp < s.T ? 1.12 : 1); ctx.restore();
  }
  realBadge(t, A);
  // captions, one idea per bar
  if (t < A + BAR) {
    const p = eOutBack(inv(A, A + .2, t), 2.4);
    ctx.save(); ctx.translate(W / 2, 175); ctx.rotate(-.05); ctx.scale(p, p); pill(0, 0, 250, 92, '#ff1f6b', '#ffffff', 8); ctx.restore();
    text('しかも', W / 2, 177, 'white', t, { size: 64, anim: 'none', scale: p, rot: -.05 });
    text('画面ぜんぶが 楽器！', W / 2, 320, 'pink', t, { size: 112, t0: A + .1, stagger: .03 });
  } else if (t < A + 2 * BAR) {
    text('たてに こすると', W / 2, 220, 'white', t, { size: 92, t0: A + BAR, stagger: .025 });
    text('連打！', W / 2, 360, 'fire', t, { size: 150, t0: A + BAR + .12, anim: 'slam', stagger: .05, jitter: 6 });
  } else {
    text('よこに のばすと', W / 2, 220, 'white', t, { size: 92, t0: A + 2 * BAR, stagger: .025 });
    text('こもる〜', W / 2, 360, 'ice', t, { size: 140, t0: A + 2 * BAR + .2, stagger: .06, wave: 1.4 });
  }
}

// ---------- 8. END CARD ----------
const PLAY_URL = 'foundd-oka.github.io/yonakinosukima';
function endScene(t) {
  const a = 14 * BAR, hitT = a + 6 * BEAT;
  const g = ctx.createRadialGradient(W / 2, 1000, 50, W / 2, 1000, 1300);
  g.addColorStop(0, '#7a37b8'); g.addColorStop(.55, '#3a1263'); g.addColorStop(1, '#14041f');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400);
  sunburst(W / 2, 1000, t * .25, 20, 'rgba(255,220,255,.08)', 'rgba(255,255,255,0)', 1);
  stars(t, 1, 19, 70);
  const up = a + .1;
  const gap = { x: 540, y: 1330, ang: 0, len: 420, wid: 120, t0: a - .2, t1: a - .08, tc: up + .55, uses: [up] };
  gapBody(gap, t, 0);
  const u = eOutBack(inv(up, up + .45, t), 1.6), y = lerp(1330 + 300, 1020, u);
  const bob = t > up + .45 ? Math.abs(Math.sin(Math.PI * (t - a) / BEAT)) * 22 : 0;
  const hit = t >= hitT ? Math.exp(-10 * (t - hitT)) : 0;
  const orbs = front => {
    const k = eOutBack(inv(up + .4, up + .8, t), 2); if (k <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ['fire', 'ice', 'thunder'].forEach((kind, i) => {
      const an = t * 2.4 + i * TAU / 3, depth = Math.sin(an);
      if ((depth > 0) !== front) return;
      const ox = 540 + Math.cos(an) * 360 * k, oy = 1010 + depth * 110 * k, sz = (.75 + .25 * depth) * k;
      for (let j = 1; j <= 6; j++) { const b = an - j * .07; glow(kind, 540 + Math.cos(b) * 360 * k, 1010 + Math.sin(b) * 110 * k, 70 * sz * (1 - j / 8), .35 * (1 - j / 7)); }
      glow(kind, ox, oy, 170 * sz, .7);
      ctx.save(); ctx.globalCompositeOperation = 'source-over';
      const col = { fire: '255,110,30', ice: '60,200,255', thunder: '255,205,40' }[kind];
      const gr = ctx.createRadialGradient(ox, oy, 0, ox, oy, 105 * sz);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.45, `rgba(${col},.85)`); gr.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ox, oy, 105 * sz, 0, TAU); ctx.fill();
      ctx.font = `${Math.round(92 * sz)}px "Apple Color Emoji"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText({ fire: '🔥', ice: '❄️', thunder: '⚡' }[kind], ox, oy + 4 * sz);
      ctx.restore();
    });
    ctx.restore();
  };
  orbs(false);
  ctx.save(); if (t < up + .45) clipHalf(540, 1330, 0, -1);
  ctx.globalCompositeOperation = 'lighter'; glow('purple', 540, y, 420, .55); ctx.globalCompositeOperation = 'source-over';
  sprite(IMG.pose4, 540, y - bob - hit * 60, { s: .95, rot: Math.sin(t * 6.5) * .05, sx: 1 + .04 * Math.sin(t * 13), sy: 1 - .04 * Math.sin(t * 13) });
  ctx.restore();
  orbs(true);
  gapLip(gap, t, 0);
  sparkles(t, up, 540, 1330, 18, 380, 61, 'pink', .8);
  for (let b = a + 2 * BEAT; b < hitT; b += BEAT * 2) sparkles(t, b, W / 2 + (rng(b * 10)() - .5) * 700, 380 + rng(b * 10 + 1)() * 260, 6, 160, Math.round(b * 10), 'gold', .5);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow('pink', W / 2, 470, 620 * eOutCubic(inv(a + .2, a + .8, t)), .5); ctx.restore();
  const pulse = 1 + .05 * Math.exp(-10 * ((t - a) % BEAT)) * (t > a + 2 * BEAT ? 1 : 0) + .08 * hit;
  text('ヨナキの', W / 2, 330, 'white', t, { size: 116, t0: a + .2, anim: 'drop', stagger: .06, scale: pulse });
  text('すきま', W / 2, 540, 'purple', t, { size: 250, t0: a + .44, anim: 'drop', stagger: .08, scale: pulse, wave: .5 });
  sparkles(t, hitT, W / 2, 450, 26, 600, 62, 'gold', .9);
  text('テキトーに なぞって DJ気分！', W / 2, 1385, 'white', t, { size: 64, t0: a + BEAT, stagger: .025, scale: pulse });
  const cta = a + 2 * BEAT;
  if (t >= cta) {
    const p = eOutBack(inv(cta, cta + .25, t), 2.4), beat = 1 + .05 * Math.exp(-9 * ((t - a) % BEAT));
    ctx.save(); ctx.translate(W / 2, 1530); ctx.scale(p * beat, p * beat);
    const gg = ctx.createLinearGradient(0, -70, 0, 70); gg.addColorStop(0, '#ffe36a'); gg.addColorStop(1, '#ff9d00');
    pill(0, 6, 820, 150, '#7a3400'); pill(0, 0, 820, 150, gg, '#ffffff', 10);
    ctx.restore();
    text('ブラウザで すぐ遊べる！', W / 2, 1532, 'white', t, { size: 70, anim: 'none', scale: p * beat });
    // where to play
    const q = eOutBack(inv(cta + .12, cta + .36, t), 2);
    ctx.save(); ctx.translate(W / 2, 1765); ctx.scale(q, q);
    pill(0, 0, 900, 96, 'rgba(20,4,34,.82)', 'rgba(255,255,255,.85)', 4);
    ctx.font = `800 44px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
    ctx.fillText(PLAY_URL, 0, 2); ctx.restore();
    const f0 = cta + BEAT;
    if (t > f0) {
      const tap = (t - f0) % (2 * BEAT), press = tap < .12 ? 1 - .12 * Math.sin(Math.PI * tap / .12) : 1;
      ctx.save(); ctx.globalAlpha = inv(f0, f0 + .2, t); finger(800, 1548 + (tap < .12 ? 10 : 0), press * .85); ctx.restore();
      if (tap < .3) ring(t, t - tap, 770, 1560, 90, '#ffffff', 10, .3);
    }
  }
}

// ---------- events: camera hits and the game sounds laid on the grid ----------
function buildEvents() {
  const B = BEAT, g = TL.game;
  HOOK_CUTS = [[0, B, 'fire', 1], [B, 2 * B, 'thunder', 1], [2 * B, 3 * B, 'ice', 1], [3 * B, 4 * B, 'fire', 1],
    [4 * B, 4.5 * B, 'thunder', 0], [4.5 * B, 5 * B, 'ice', 0], [5 * B, 5.5 * B, 'fire', 0], [5.5 * B, 6 * B, 'thunder', 0]];
  scene(0, g.in, hookScene);
  scene(g.in, g.out, gameScene);
  scene(7 * BAR, 8 * BAR, fireKVScene);
  scene(8 * BAR, 9 * BAR, iceScene);
  scene(9 * BAR, 10 * BAR, thunderScene);
  scene(10 * BAR, 11 * BAR, trioScene);
  scene(11 * BAR, 14 * BAR, djScene);
  scene(14 * BAR, DUR, endScene);
  // hook
  for (const [t0] of HOOK_CUTS.slice(0, 5)) SHAKE.push([t0, 30, 10]);
  SHAKE.push([4 * B, 34, 7]); ZOOM.push([4 * B, .06, 6]);
  FLASH.push([B, 0, .16, '235,215,255', .55], [2 * B, 0, .16, '215,250,255', .5], [3 * B, 0, .16, '255,210,140', .4], [g.in, .2, .22, '255,255,255', .9]);
  CA.push([B, 12, 9], [2 * B, 12, 9], [3 * B, 10, 9], [4 * B, 14, 7]);
  sfx(0, 'eruption', { el: 'fire' }); sfx(B, 'eruption', { el: 'thunder' }); sfx(2 * B, 'eruption', { el: 'ice' });
  sfx(3 * B, 'cast', { el: 'fire' }); sfx(4 * B, 'hit', { el: 'thunder' }); sfx(4 * B, 'tw', { id: 24, v: .56 });
  sfx(4.5 * B, 'hit', { el: 'ice' }); sfx(5 * B, 'hit', { el: 'fire' }); sfx(5.5 * B, 'cast', { el: 'thunder' });
  // gameplay: the game's own audio plays; the camera answers its big moments
  for (const p of g.pops) if (p.n >= 2) SHAKE.push([p.T, p.n >= 10 ? 50 : 6 + p.n * 2, p.n >= 10 ? 6 : 12]);
  const p10 = g.pops.find(p => p.n === 10);
  if (p10) { ZOOM.push([p10.T, .06, 5]); CA.push([p10.T, 12, 7]); FLASH.push([p10.T, 0, .2, '255,240,200', .35]); }
  let lastE = -1; for (const e of g.eruptions) if (e.T - lastE > .3 && e.T < g.out) { SHAKE.push([e.T, 9, 14]); lastE = e.T; }
  // fire KV
  const a = 7 * BAR;
  sfx(a, 'eruption', { el: 'fire', v: 1.2 }); sfx(a, 'tw', { id: 24, v: .56 }); sfx(a + .75 * B, 'hit', { el: 'fire' }); sfx(a + 1.25 * B, 'hit', { el: 'fire' });
  sfx(a + 2 * B, 'tw', { id: 22, v: .5 }); sfx(a + 2 * B, 'cast', { el: 'fire' });
  SHAKE.push([a, 85, 4.5], [a + 2 * B, 26, 9]); ZOOM.push([a, .14, 4]); FLASH.push([a, .1, .35, '255,250,235', .9]); CA.push([a, 20, 5]);
  // ice
  const i0 = 8 * BAR;
  sfx(i0, 'eruption', { el: 'ice' }); sfx(i0, 'tw', { id: 24, v: .5 }); sfx(i0 + B, 'hit', { el: 'ice' });
  SHAKE.push([i0, 42, 8], [i0 + B, 34, 9]); FLASH.push([i0, 0, .25, '232,252,255', .75], [i0 + B, 0, .14, '232,252,255', .35]); CA.push([i0, 14, 7]);
  // thunder
  const h0 = 9 * BAR;
  sfx(h0, 'eruption', { el: 'thunder' }); sfx(h0, 'tw', { id: 24, v: .5 }); sfx(h0 + B, 'hit', { el: 'thunder' });
  SHAKE.push([h0, 58, 7], [h0 + B, 44, 8]); FLASH.push([h0, 0, .14, '255,255,255', .75], [h0 + B, 0, .12, '245,232,255', .45]); CA.push([h0, 16, 7]);
  // trio
  const r0 = 10 * BAR;
  ['fire', 'ice', 'thunder'].forEach((el, i) => { sfx(r0 + i * B * .5, 'cast', { el }); SHAKE.push([r0 + i * B * .5, 16, 12]); });
  sfx(r0 + 2 * B, 'tw', { id: 9, v: .4 });
  // DJ: the camera answers the pattern switches on the bar lines
  for (const sw of TL.dj.switches) { ZOOM.push([sw.at, .05, 6]); SHAKE.push([sw.at, 16, 10]); }
  // end
  const e0 = 14 * BAR;
  sfx(e0 + .1, 'tw', { id: 22, v: .45 });
  sfx(e0 + 2 * B, 'tw', { id: 9, v: .35 });
  sfx(e0 + 6 * B, 'eruption', { el: 'fire', v: .7 }); sfx(e0 + 6 * B, 'tw', { id: 24, v: .5 });
  SHAKE.push([e0 + .1, 14, 10], [e0 + 6 * B, 18, 8]);
  FLASH.push([e0, 0, .25, '255,255,255', .45], [e0 + 6 * B, 0, .3, '255,243,200', .35]);
}

// ---------- post ----------
let TMP;
function post(t) {
  let ca = 0; for (const [t0, a, k] of CA) { const u = t - t0; if (u >= 0 && u < 1) ca += a * Math.exp(-k * u); }
  if (ca > 1.2) {
    if (!TMP) TMP = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; });
    ['#ff0000', '#00ff00', '#0000ff'].forEach((col, i) => { const x = TMP[i].getContext('2d'); x.globalCompositeOperation = 'source-over'; x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, W, H); });
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(TMP[0], ca, 0); ctx.drawImage(TMP[1], 0, 0); ctx.drawImage(TMP[2], -ca, 0); ctx.restore();
  }
  for (const [tp, rise, fall, col, a] of FLASH) {
    let k = 0;
    if (t < tp && t >= tp - rise && rise > 0) k = (t - (tp - rise)) / rise;
    else if (t >= tp && t < tp + fall) k = 1 - (t - tp) / fall;
    if (k > 0) { ctx.fillStyle = `rgba(${col},${a * k * k})`; ctx.fillRect(0, 0, W, H); }
  }
  const real = (t >= TL.dj.in && t < TL.dj.out) || (t >= TL.game.in && t < TL.game.out) || (t >= TL.ice.Tin && t < TL.ice.Tin + TL.ice.dur) || (t >= TL.thunder.Tin && t < TL.thunder.Tin + TL.thunder.dur);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(20,0,30,${real ? .06 : .32})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function renderFrame(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const cam = camera(t);
  ctx.save();
  ctx.translate(W / 2 + cam.x, H / 2 + cam.y); ctx.rotate(cam.r); ctx.scale(cam.z, cam.z); ctx.translate(-W / 2, -H / 2);
  for (const s of SCENES) if (t >= s.a && t < s.b) s.draw(t);
  ctx.restore();
  post(t);
}
window.renderFrame = renderFrame;

window.ready = (async () => {
  TL = await (await fetch('build/timeline.json')).json();
  await Promise.all(Object.entries(SRC).map(([k, s]) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { IMG[k] = i; res(); }; i.onerror = () => rej(new Error('load ' + s)); i.src = s; })));
  await document.fonts.load(fontOf(100)); await document.fonts.load('100px "Apple Color Emoji"');
  buildGlows(); buildEvents(); SFX.sort((a, b) => a.t - b.t);
  return true;
})();

// ---------- preview UI ----------
if (new URLSearchParams(location.search).has('render')) document.body.classList.add('render');
else window.ready.then(() => {
  const seek = document.getElementById('seek'), time = document.getElementById('time'), btn = document.getElementById('play'), audio = document.getElementById('mix');
  seek.max = DUR;
  let playing = false, start = 0, from = 0;
  const show = async t => { await window.prepare(t); renderFrame(t); time.textContent = t.toFixed(2); seek.value = t; };
  seek.oninput = () => { playing = false; audio.pause(); btn.textContent = '再生'; show(+seek.value); };
  btn.onclick = () => {
    playing = !playing; btn.textContent = playing ? '停止' : '再生';
    if (playing) { from = +seek.value >= DUR - .05 ? 0 : +seek.value; start = performance.now(); audio.currentTime = from; audio.play().catch(() => {}); requestAnimationFrame(loop); } else audio.pause();
  };
  const loop = async () => { if (!playing) return; const t = from + (performance.now() - start) / 1000; if (t >= DUR) { playing = false; btn.textContent = '再生'; show(DUR - .001); return; } await show(t); requestAnimationFrame(loop); };
  show(0);
});
