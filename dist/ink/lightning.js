// Thunder drawn the way the fire is: flat, opaque washes that read on pale
// paper, with no light falloff outside the dark slit. A strike lands in full on
// its first frame, re-routes while it is on screen, and leaves a scorch, smoke
// and stray crackles behind.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const clamp = x => Math.min(1, Math.max(0, x));
  function ramp(a, b, x) {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function noise(key) {
    const x = Math.sin(key * 41.7 + 7.1) * 4391.81;
    return x - Math.floor(x);
  }
  const ink = '#300b2b';
  // The deep violet rim keeps the gold readable on cream; the white core is the light.
  const gold = { edge:'#3e2a68', body:'#ffbd3a', core:'#fff8dc' };
  const violet = { edge:'#3e2a68', body:'#9a80e8', core:'#f1ecff' };
  // Bolts are redrawn along a new route this many times a second, like a hand-drawn
  // effect held for a few frames. The route depends on time, not on the frame rate.
  const boilRate = 15;
  // The first frames of a strike print as solid ink: an impact frame on light paper.
  const impactFrame = .034;

  function glow(c, x, y, rx, ry, center, middle, edge) {
    if (rx <= 0 || ry <= 0) return;
    c.save(); c.translate(x, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, center); g.addColorStop(.4, middle); g.addColorStop(1, edge);
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }
  // Rim, body and core scales. The rim stays thin so the gold, not the outline, carries the shape.
  function passes(pal, dark, outer = 1.15, mid = .82, inner = .36) {
    return dark ? [[outer, ink]] : [[outer, pal.edge], [mid, pal.body], [inner, pal.core]];
  }

  // A zigzag between two points. Elbows alternate sides so it reads as a bolt
  // rather than a wobble; the same key always gives the same route. `torn`
  // breaks each long leg into short kinks, so the channel looks ripped rather
  // than ruled; strands that share a key but not a tornKey braid around each other.
  function route(x0, y0, x1, y1, key, segments = 7, jag = .16, torn = 0, tornKey = key) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const pts = [{ x:x0, y:y0 }];
    let side = noise(key) > .5 ? 1 : -1;
    for (let i = 1; i < segments; i++) {
      const u = (i + (noise(key + i * 3.1) - .5) * .55) / segments;
      const off = side * (.35 + .65 * noise(key + i * 7.3)) * jag * len; side = -side;
      pts.push({ x:x0 + dx * u + nx * off, y:y0 + dy * u + ny * off });
    }
    pts.push({ x:x1, y:y1 });
    if (!torn) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ey = b.y - a.y, l = Math.hypot(ex, ey) || 1;
      for (const u of [.3, .62]) {
        const off = (noise(tornKey * 1.31 + i * 5.1 + u * 7) - .5) * torn * l;
        out.push({ x:a.x + ex * u - ey / l * off, y:a.y + ey * u + ex / l * off });
      }
      out.push(b);
    }
    return out;
  }
  // A filled ribbon along a route, tapering from w0 to w1. One bank is wider,
  // like a nib pressed on one edge, so elbows leave hooks instead of beads.
  // `vary` swells and pinches the width along the way, like a torn channel.
  function ribbon(c, pts, w0, w1, color, vary = 0) {
    const n = pts.length;
    if (n < 2 || (w0 <= 0 && w1 <= 0)) return;
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b.x - a.x, ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const w = (w0 + (w1 - w0) * i / (n - 1)) * (vary ? .62 + .76 * noise(vary + i * 2.7) : 1);
      left.push(pts[i].x - ty * w, pts[i].y + tx * w);
      right.push(pts[i].x + ty * w * .72, pts[i].y - tx * w * .72);
    }
    c.beginPath(); c.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) c.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2) c.lineTo(right[i], right[i + 1]);
    c.closePath(); c.fillStyle = color; c.fill();
  }
  // Every rim is laid down before any body, and every body before any core, so
  // forks merge into their channel the way the fire's washes overlap.
  function paint(c, list, pal, dark) {
    for (const [k, color] of passes(pal, dark))
      for (const s of list) ribbon(c, s.pts, s.w0 * k, s.w1 * k, color, s.vary);
  }
  // A channel plus forks that leave from its elbows and die in open air.
  function bolt(list, x0, y0, x1, y1, width, key, forks = 2, segments = 7, jag = .16, end = .45, look = {}) {
    const pts = route(x0, y0, x1, y1, key, segments, jag, look.torn, look.tornKey);
    list.push({ pts, w0:width, w1:width * end, vary:look.vary });
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let f = 0; f < forks; f++) {
      const i = 1 + Math.floor(noise(key + f * 5.7) * (pts.length - 2)), p = pts[i], q = pts[i + 1];
      const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, side = noise(key + f * 9.1) > .5 ? 1 : -1;
      const reach = len * (.2 + .22 * noise(key + f * 2.2));
      const ex = p.x + (dx / l * .72 - dy / l * side * .7) * reach, ey = p.y + (dy / l * .72 + dx / l * side * .7) * reach;
      list.push({ pts:route(p.x, p.y, ex, ey, key + f * 31, 4, .22), w0:width * .62 * (1 - .4 * i / pts.length), w1:0 });
    }
    return pts;
  }
  // A spiked splash between two angles. from=PI, to=2PI gives the upward fan
  // that sits on a struck plane; 0..2PI gives a whole ball.
  function spikes(c, rx, ry, from, to, count, key, pal, dark, layers = passes(pal, dark, 1, .86, .5)) {
    if (rx <= .2 || ry <= .2) return;
    const whole = to - from >= tau - 1e-6, pts = [];
    // A fan keeps its outer spikes off the struck plane, so none lies flat along it.
    const a0 = whole ? from : from + .12 * Math.PI, a1 = whole ? to : to - .12 * Math.PI;
    const gaps = whole ? count : count - 1, step = (a1 - a0) / gaps;
    for (let j = 0; j < count; j++) {
      const a = a0 + step * j;
      pts.push([a, .66 + .42 * noise(key + j * 1.7)]);
      if (whole || j < count - 1) pts.push([a + step * .5, .34 + .14 * noise(key + j * 2.3)]);
    }
    for (const [k, color] of layers) {
      c.beginPath();
      if (!whole) c.moveTo(-rx * k * .3, 0);
      pts.forEach(([a, m], i) => {
        const x = Math.cos(a) * rx * k * m, y = Math.sin(a) * ry * k * m;
        if (i || !whole) c.lineTo(x, y); else c.moveTo(x, y);
      });
      if (!whole) c.lineTo(rx * k * .3, 0);
      c.closePath(); c.fillStyle = color; c.fill();
    }
  }
  // Short tapered shards; sparks are flat colour, never white on white.
  function splinter(c, x, y, dx, dy, w, color) {
    const len = Math.hypot(dx, dy);
    if (len < .0001) return;
    const nx = -dy / len * w, ny = dx / len * w;
    c.beginPath(); c.moveTo(x, y);
    c.lineTo(x + dx * .27 + nx, y + dy * .27 + ny); c.lineTo(x + dx, y + dy);
    c.lineTo(x + dx * .42 - nx * .55, y + dy * .42 - ny * .55); c.closePath();
    c.fillStyle = color; c.fill();
  }
  function sparks(c, r, t, seed, down, count, reach, dark) {
    for (let i = 0; i < count; i++) {
      const a = noise(seed * 3 + i * 11), b = noise(seed + i * 5), z = noise(seed + 3 + i * 7);
      const u = clamp((t - z * .1) / (.62 - z * .1));
      if (u <= 0 || u >= 1) continue;
      const vx = (a - .5) * 3.6 * reach, vy = -(.7 + b * 2.0) * reach, pull = 1.9;
      const x = r * (vx * u + down.x * pull * u * u), y = r * (vy * u + down.y * pull * u * u);
      const streak = r * (.07 + .1 * z) * (1 - .6 * u);
      splinter(c, x, y, (vx + 2 * down.x * pull * u) * streak, (vy + 2 * down.y * pull * u) * streak,
        r * (.02 + .018 * b) * (1 - .5 * u), dark ? ink : i % 3 === 0 ? violet.edge : i % 2 ? '#f2a51f' : '#9a80e8');
    }
  }
  function smoke(c, r, t, seed, reach) {
    const puff = globalThis.InkFX?.puff;
    if (!puff || t <= 0) return;
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, s = noise(seed + i * 1.7), p = clamp((t - s * .25) / (.75 + s * .25));
      if (p <= 0 || p >= 1) continue;
      const x = side * reach * (.12 + .5 * s + .1 * p) + Math.sin(p * 3 + i) * r * .1;
      const y = -r * (.08 + p * (.9 + 1.1 * s)), size = r * (.17 + .24 * s) * (.6 + 1.6 * p);
      puff(c, x, y, size, side * (p * 1.1 + s) + i * .32, ramp(0, .16, p) * (1 - ramp(.5, 1, p)) * .8, '#a397ad', seed + i);
    }
  }
  // Scorched, branching cracks stay on the struck plane after the light is gone.
  function scar(c, r, key, reach, alpha) {
    if (alpha <= .01 || reach <= 1) return;
    c.save(); c.globalAlpha *= alpha; c.scale(1, .3);
    const list = [];
    for (const side of [-1, 1]) bolt(list, 0, 0, side * reach, (noise(key + side) - .5) * r * .7, r * .06, key + side * 13, 2, 6, .2);
    for (const s of list) ribbon(c, s.pts, s.w0, s.w1, '#4b2b4f');
    c.restore();
    c.save(); c.globalAlpha *= alpha;
    c.beginPath(); c.moveTo(-reach * .75, 0);
    c.bezierCurveTo(-reach * .4, -r * .07, reach * .45, -r * .065, reach * .75, 0);
    c.bezierCurveTo(reach * .35, r * .06, -reach * .45, r * .07, -reach * .75, 0);
    c.fillStyle = ink; c.fill(); c.restore();
  }
  function crackles(c, r, t, key, reach, from, to) {
    const life = ramp(from, from + .05, t) * (1 - ramp(to - .12, to, t));
    if (life <= 0) return;
    const step = Math.floor(t * 1.12 * boilRate), list = [];
    for (let i = 0; i < 4; i++) {
      const k = key + step * 13 + i * 7;
      if (noise(k) < .45) continue;
      const x = (noise(k + 1) - .5) * reach * 1.5, len = r * (.35 + .4 * noise(k + 2)) * life;
      const lean = (noise(k + 3) - .5) * 1.4;
      bolt(list, x, 0, x + Math.sin(lean) * len, -Math.cos(lean) * len, r * .055, k, 1, 4, .25);
    }
    paint(c, list, gold);
  }

  // Lit cracks race across the struck plane from the contact, seen in
  // perspective, then burn out from their tips back toward the centre.
  function veins(c, r, t, key, reach, dark) {
    const run = ramp(0, .055, t), fade = 1 - ramp(.16, .4, t);
    if (run <= 0 || fade <= 0) return;
    const list = [];
    for (let i = 0; i < 10; i++) {
      const a = tau * (i + .6 * noise(key + i)) / 10, len = reach * (.5 + .55 * noise(key + i * 3)) * run * (.35 + .65 * fade);
      bolt(list, 0, 0, Math.cos(a) * len, Math.sin(a) * len, r * .085, key + i * 41, 2, 5, .22, 0, { torn:.25 });
    }
    // Foreshorten the routes, not the canvas, so the cracks keep their width.
    for (const s of list) s.pts = s.pts.map(q => ({ x:q.x, y:q.y * .28 }));
    paint(c, list, gold, dark);
  }
  // Light pooled on the plane, cel-shaded in hard bands rather than a falloff.
  function pool(c, r, t, reach) {
    const s = ramp(0, .05, t) * (1 - ramp(.3, .78, t));
    if (s <= 0) return;
    for (const [k, color] of [[1, '#f8e7b0'], [.62, '#fbd986'], [.3, '#fff5d4']]) {
      c.beginPath(); c.ellipse(0, 0, reach * .95 * k * (.55 + .45 * s), r * .34 * k * (.55 + .45 * s), 0, 0, tau);
      c.fillStyle = color; c.fill();
    }
  }
  // A thin shock ring runs out across the plane just after contact.
  function ring(c, r, t, reach, dark) {
    const u = ramp(0, .2, t), fade = 1 - ramp(.1, .28, t);
    if (u <= 0 || fade <= 0) return;
    const R = reach * (.25 + 1.0 * u);
    c.save(); c.globalAlpha *= fade; c.scale(1, .3); c.setLineDash([R * .5, R * .09, R * .22, R * .14]);
    c.beginPath(); c.ellipse(0, 0, R, R, 0, 0, tau);
    c.lineWidth = r * (.16 * (1 - u) + .05); c.strokeStyle = dark ? ink : gold.edge; c.stroke();
    if (!dark) { c.lineWidth *= .45; c.strokeStyle = gold.body; c.stroke(); }
    c.restore();
  }
  // After the main burst, smaller ones pop around it in quick succession.
  function pops(c, r, t, key, reach, dark) {
    for (let i = 0; i < 3; i++) {
      const at = .07 + .075 * i + .03 * noise(key + i * 2), u = (t - at) / .1;
      if (u <= 0 || u >= 1) continue;
      const s = r * (.45 + .3 * noise(key + i)) * Math.sin(Math.PI * Math.min(1, u * 1.4));
      c.save(); c.translate((noise(key + i * 7) - .5) * reach * 1.2, -r * (.35 + 1.3 * noise(key + i * 9)));
      spikes(c, s, s, 0, tau, 6, key + i * 13 + Math.floor(u * 3), gold, dark);
      c.restore();
    }
  }
  // Cool-coloured motes float up out of the strike and linger, the counterweight
  // to the gold. They are short dashes, not dots, so they read as motion.
  function motes(c, r, t, seed, reach) {
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const s = noise(seed * 7 + i * 3.3), start = .04 + .22 * noise(seed + i * 1.9), u = clamp((t - start) / (.5 + .35 * s));
      if (u <= 0 || u >= 1) continue;
      const x = (noise(seed + i * 5.1) - .5) * reach * 1.4 + Math.sin(u * 5 + i) * r * .12;
      const y = -r * (.15 + u * (1.4 + 1.6 * s)), len = r * (.16 + .12 * s) * (1 - .4 * u);
      const a = -Math.PI / 2 + (noise(seed + i) - .5) * .7;
      c.globalAlpha = Math.sin(Math.PI * u);
      c.strokeStyle = i % 3 ? '#6b55c9' : gold.edge; c.lineWidth = r * (.05 + .03 * s);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    }
    c.restore();
  }

  function eruption(c, r, p, t, seed, down) {
    const key = Math.floor(seed * 19), age = t * 1.12, boil = Math.floor(age * boilRate);
    const dark = age < impactFrame;
    const h = r * (3.2 + .9 * p), x = r * (noise(key) - .5) * 1.1, reach = r * (2.8 + 1.2 * p);
    pool(c, r, t, reach);
    scar(c, r, key, reach * .85 * ramp(0, .05, t), .62 * (1 - ramp(.5, .95, t)));
    smoke(c, r, clamp((t - .3) / .66), seed, reach);
    veins(c, r, t, key + boil * 7, reach, dark);
    ring(c, r, t, reach, dark);
    // A fan of filaments rises from the plane and holds while it boils, the
    // electric counterpart of the fire's flame fan: same beds, same cooling.
    // Each filament re-routes on its own beat, so the fan never jumps all at once.
    const rise = ramp(.01, .1, t), cool = 1 - ramp(.5, .84, t);
    if (rise > 0 && cool > 0) {
      const H = r * (2.2 + 1.0 * p) * rise * (.45 + .55 * cool), front = [], back = [];
      const field = reach * .8 * rise * (.6 + .4 * cool);
      spikes(c, field, H * .95, Math.PI, tau, 11, key + Math.floor(age * 8) * 3, null, false, [[1, dark ? ink : '#dcd0f5']]);
      const beds = [[-.64, -.62, .58], [-.38, -.32, .92], [-.13, -.1, .7], [.11, .14, .82], [.36, .36, 1], [.62, .6, .6]];
      beds.forEach(([bx, tilt, tall], i) => {
        const k = key + Math.floor(age * 11 + noise(key + i)) * 19 + i * 23;
        if (i % 2 && noise(k) < .25) return; // the side filaments drop out for a beat now and then
        const x0 = reach * .7 * bx, len = H * tall * (.86 + .22 * noise(k + 1));
        bolt(i % 2 ? back : front, x0, 0, x0 + tilt * len * .8, -len, r * (i % 2 ? .27 : .34) * (.6 + .4 * cool), k, 1, 4, .19, 0,
          { torn:.16, vary:k });
      });
      paint(c, back, violet, dark); paint(c, front, gold, dark);
    }
    // The main channel re-strikes along new routes, as real return strokes do.
    // Two strands share its elbows and braid where their torn kinks part.
    const strokes = [[0, .13], [.16, .245], [.28, .34]];
    const on = strokes.findIndex(([a, b]) => t >= a && t < b);
    if (on >= 0) {
      const k = key + on * 17 + boil * 3, front = [], back = [], w = r * (.32 + .06 * p) * (on ? .82 : 1);
      bolt(back, x + r * .6 * (noise(k + 4) - .3), -h * .92, r * .15, 0, r * .16, k + 40, 1, 7, .2, .45, { torn:.2 });
      bolt(front, x, -h, 0, 0, w, k, 3, 8, .15, .45, { torn:.18, vary:k });
      bolt(front, x, -h, 0, 0, w * .42, k, 0, 8, .15, .3, { torn:.42, tornKey:k + 77 });
      paint(c, back, violet, dark); paint(c, front, gold, dark);
    }
    // A spiked splash at the contact, full size within three frames.
    const grow = ramp(0, .045, t), shrink = 1 - ramp(.2, .42, t);
    if (grow > 0 && shrink > 0) {
      const s = grow * (.55 + .45 * shrink);
      spikes(c, r * (1.6 + .6 * p) * s, r * (1.45 + .55 * p) * s, Math.PI, tau, 9, key + boil * 5, gold, dark);
    }
    pops(c, r, t, key + 500, reach, dark);
    sparks(c, r, t, seed, down, 18, 1 + .4 * p, dark);
    motes(c, r, t, seed, reach);
    crackles(c, r, t, key + 900, reach * .45, .3, .86);
  }

  function impact(c, r, p, t, seed) {
    const age = t * .43, boil = Math.floor(age * boilRate), key = Math.floor(seed * 23) + boil * 5;
    const dark = age < impactFrame, fade = 1 - ramp(.5, 1, t), grow = ramp(0, .1, t);
    if (fade <= 0) return;
    c.save(); c.globalAlpha *= fade;
    const s = r * (.55 + .35 * p), list = [];
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * (1.22 + .28 * i + .12 * (noise(key + i) - .5)), len = s * (1.15 + .6 * noise(key + i + 3)) * grow;
      bolt(list, 0, 0, Math.cos(a) * len, Math.sin(a) * len, r * .075, key + i * 13, 1, 5, .18);
    }
    paint(c, list, gold, dark);
    spikes(c, s * 1.05 * grow, s * .9 * grow, Math.PI, tau, 7, key, gold, dark);
    sparks(c, r * .7, t, seed, { x:0, y:1 }, 8, 1, dark);
    c.restore();
  }

  // Inside the open slit the paper is gone, so a soft light can stay here.
  function interior(c, width, depth, time, seed) {
    glow(c, -width * .07, 0, width * .49, depth * .98, '#9672b6', 'rgba(82,62,125,.86)', 'rgba(59,48,89,0)');
    const boil = Math.floor(time * boilRate);
    if (noise(boil + seed) < .4) return;
    const list = [];
    bolt(list, -width * .4, depth * .15, width * .4, -depth * .15, depth * .2, boil * 3 + Math.floor(seed * 7), 1, 6, .12);
    paint(c, list, violet);
  }

  // A struck gate keeps discharging like the fire's jet: a bundle of filaments
  // that boils and flickers, taller right after the hit and shrinking as it cools.
  function vent(c, unit, heat, age, seed) {
    const key = Math.floor(seed * 7), fresh = 1 - ramp(0, .4, age);
    const h = unit * 1.75 * (.35 + .75 * heat) * (1 + .3 * fresh);
    // A pale flat body gives the jet the fire's mass; the bolts boil inside it.
    spikes(c, h * .34, h * .95, Math.PI, tau, 5, key + Math.floor(age * 8) * 3, null, false, [[1, '#dcd0f5']]);
    const front = [], back = [];
    for (let i = 0; i < 3; i++) {
      const k = key + Math.floor(age * 11 + noise(key + i)) * 11 + i * 7;
      if (i !== 1 && noise(k + 5) < .3) continue;
      const lean = (i - 1) * .42 + (noise(k) - .5) * .4, len = h * (i === 1 ? 1 : .58 + .28 * noise(k + 2));
      bolt(i === 1 ? front : back, (i - 1) * unit * .1, 0, Math.sin(lean) * len, -Math.cos(lean) * len,
        unit * (i === 1 ? .2 : .15) * (1 + .25 * fresh), k, 1, 4, .19, 0);
    }
    paint(c, back, violet); paint(c, front, gold);
    const crown = unit * (.24 + .18 * heat) * (1 + .6 * fresh);
    spikes(c, crown, crown * .8, Math.PI, tau, 6, key + Math.floor(age * boilRate) * 5, gold);
  }
  // A small crackle for the gate rim, pointing along `angle`.
  function crackle(c, x, y, size, key, angle) {
    if (size <= .3) return;
    const list = [];
    bolt(list, x, y, x + Math.cos(angle) * size * 2.2, y + Math.sin(angle) * size * 2.2, size * .3, key, 0, 4, .26);
    paint(c, list, gold);
  }

  // Ball lightning: a spiked head that spins as it boils, dragging a zigzag
  // ribbon along the sampled arc, solid like the fire's comet tail.
  function projectile(c, o, size) {
    const boil = Math.floor(o.age * boilRate), key = boil * 7 + o.hops * 31;
    const trail = o.trail.concat([{ x:o.x, y:o.y }]);
    if (trail.length > 2) {
      const n = trail.length;
      const pts = trail.map((q, i) => {
        if (i === 0 || i === n - 1) return q;
        const a = trail[i - 1], b = trail[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
        const off = (i % 2 ? 1 : -1) * size * (.25 + .35 * noise(key + i)) * (i / n);
        return { x:q.x - dy / l * off, y:q.y + dx / l * off };
      });
      paint(c, [{ pts, w0:0, w1:size }], violet);
    }
    c.save(); c.translate(o.x, o.y); c.rotate(boil * .9);
    spikes(c, size * 1.6, size * 1.6, 0, tau, 7, key, gold);
    c.restore();
  }

  function mantle(c, pose, mouth) {
    const { phase, heat, blow } = pose, boil = Math.floor(phase * boilRate);
    for (const side of [-1, 1]) {
      const key = boil * 5 + (side + 1) * 3;
      if (noise(key) < .35) continue;
      const x = side * (.78 + .035 * Math.sin(phase * 2 + side)), y = .35 + .055 * Math.sin(phase * 2.8 + side);
      const list = [];
      bolt(list, x, y, x + side * (.18 + .22 * noise(key + 1)), y + .28 + .3 * noise(key + 2), .04, key, 1, 4, .22);
      if (heat > .5) bolt(list, x, y, x + side * .46, y - .2, .034 * (heat - .5) * 2, key + 9, 0, 4, .22);
      paint(c, list, heat > .5 ? gold : violet);
    }
    if (blow > .01 && mouth) {
      c.save(); c.translate(mouth.x, mouth.y);
      spikes(c, .34 * blow, .34 * blow, 0, tau, 6, boil * 3, gold);
      c.restore();
    }
  }

  globalThis.InkLightning = { eruption, interior, vent, crackle, projectile, mantle, impact };
})();
