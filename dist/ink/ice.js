// Ice drawn the way the fire is: flat, cel-shaded crystals with a dark rim, no
// painted textures and no light falloff on the paper. A strike freezes in full
// within a tenth of a second, shivers, cracks along the planes it will break on
// and shatters while the eruption is still large, then leaves frost, mist and
// glitter behind.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const clamp = x => Math.min(1, Math.max(0, x));
  function ramp(a, b, x) { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function noise(i) { const v = Math.sin(i * 27.37 + .86) * 13871.3; return v - Math.floor(v); }
  // Spring a little past full size and settle: ice snaps into place.
  function snap(u) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    const v = u - 1, s = 1.9;
    return 1 + (s + 1) * v * v * v + s * v * v;
  }
  const ink = '#300b2b';
  // The dark rim and the shaded face carry the shape on cream paper; white only
  // appears inside a rim, never loose on the paper.
  const ice = { rim:'#1d4560', shade:'#4c98c2', body:'#8fd6ea', light:'#dcf6fb', glint:'#ffffff' };
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, t) => t <= .01 ? a : 'rgb(' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * Math.min(1, t))).join(',') + ')';
  // The first frames of a strike print as solid ink: an impact frame on light paper.
  const impactFrame = .034;

  // One hexagonal prism seen from the side, standing on (0,0) and pointing up
  // (-y): a dark rim, a shaded left face, a lit right face and a glint.
  // `frost` whitens it just before it cracks; `sheen` (0..1) runs a glint
  // across the faces from left to right.
  function crystal(c, w, h, dark, frost = 0, sheen = -1) {
    if (w <= .02 || h <= .02) return;
    const tx = w * .08;
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * .7); c.lineTo(tx, -h); c.lineTo(w / 2, -h * .76); c.lineTo(w / 2, 0); c.closePath();
    c.lineJoin = 'miter'; c.miterLimit = 3;
    c.lineWidth = w * .16; c.strokeStyle = dark ? ink : ice.rim; c.stroke();
    c.fillStyle = dark ? ink : mix(ice.body, '#ffffff', frost); c.fill();
    if (dark) return;
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * .7); c.lineTo(tx, -h); c.lineTo(-w * .04, 0); c.closePath();
    c.fillStyle = mix(ice.shade, '#ffffff', frost * .7); c.fill();
    c.beginPath(); c.moveTo(w * .16, 0); c.lineTo(w * .18, -h * .7); c.lineTo(tx + w * .05, -h * .93); c.lineTo(w * .3, -h * .74); c.lineTo(w * .3, 0); c.closePath();
    c.fillStyle = ice.light; c.fill();
    if (sheen >= 0 && sheen <= 1) {
      const top = x => x < tx ? -h * (.7 + .3 * (x + w / 2) / (tx + w / 2)) : -h * (1 - .24 * (x - tx) / (w / 2 - tx));
      const a = -w * .5 + w * .85 * sheen, b = Math.min(w * .5, a + w * .16);
      c.beginPath(); c.moveTo(a, 0); c.lineTo(a, top(a) * .97); c.lineTo(b, top(b) * .97); c.lineTo(b, 0); c.closePath();
      c.fillStyle = '#ffffff'; c.fill();
    }
    c.beginPath(); c.moveTo(tx + w * .08, -h * .9); c.lineTo(w * .38, -h * .77);
    c.lineWidth = w * .07; c.lineCap = 'round'; c.strokeStyle = ice.glint; c.stroke();
  }
  // Ragged cuts across a crystal: the same lines show as cracks, then part.
  function splitY(row, column, salt) {
    if (row === 0) return 0;
    if (row === 4) return 1;
    return row * .25 + (noise(salt + row * 9 + column) - .5) * .2;
  }
  function cracks(c, w, h, salt, k) {
    if (k <= .01) return;
    c.save(); c.globalAlpha *= k; c.lineJoin = 'miter'; c.lineCap = 'round';
    c.beginPath();
    for (let row = 1; row < 4; row++) for (let j = 0; j < 5; j++) {
      const x = (j / 4 - .5) * w, y = (splitY(row, j, salt) - 1) * h;
      if (j) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.lineWidth = w * .1; c.strokeStyle = ice.rim; c.stroke();
    c.lineWidth = w * .045; c.strokeStyle = '#ffffff'; c.stroke();
    c.restore();
  }
  // A standing crystal shivers, whitens and cracks just before breakAt, then
  // comes apart along those cracks: the tip goes first and every piece tumbles
  // about itself as it falls toward `down`.
  function spire(c, x, y, w, h, angle, grow, t, breakAt, salt, r, down, dark, sheen = -1) {
    if (grow <= 0) return;
    if (t <= breakAt) {
      const warn = ramp(breakAt - .06, breakAt, t);
      const shiver = warn ? Math.sin(t * 977 + salt) * r * .03 * warn : 0;
      c.save(); c.translate(x + shiver, y); c.rotate(angle);
      crystal(c, w * grow, h * grow, dark, warn * .75, sheen); cracks(c, w * grow, h * grow, salt, warn);
      c.restore(); return;
    }
    for (let row = 0; row < 4; row++) {
      const u = clamp((t - breakAt - row * .018) / .3);
      if (u >= 1) continue;
      const pivot = (-1 + (row + .5) / 4) * h;
      const dir = noise(salt + row * 5) - .5, lift = (1.25 + .9 * noise(salt + row + 3)) * (1 - row * .12);
      c.save(); c.globalAlpha *= 1 - ramp(.45, 1, u);
      c.translate(x + r * (2.3 * dir * u + down.x * 1.8 * u * u), y + r * (-lift * u + down.y * 1.8 * u * u));
      c.rotate(angle); c.translate(0, pivot); c.rotate(u * dir * 3.2); c.translate(0, -pivot);
      c.beginPath();
      for (let j = 0; j < 5; j++) {
        const px = (j / 4 - .5) * w * 1.3, py = (splitY(row, j, salt) - 1) * h;
        if (j) c.lineTo(px, py); else c.moveTo(px, py);
      }
      for (let j = 4; j >= 0; j--) c.lineTo((j / 4 - .5) * w * 1.3, (splitY(row + 1, j, salt) - 1) * h);
      c.closePath(); c.clip();
      crystal(c, w, h, dark, .55 * (1 - u));
      c.restore();
    }
  }
  // A six-pointed frost flash, the ice counterpart of the fire's flare.
  function star(c, rx, ry, key, dark, count = 6, inner = .3) {
    if (rx <= .02) return;
    const layers = dark ? [[1, ink]] : [[1, ice.rim], [.84, ice.body], [.6, ice.light], [.3, '#ffffff']];
    for (const [k, color] of layers) {
      c.beginPath();
      for (let i = 0; i < count * 2; i++) {
        const a = -Math.PI / 2 + tau * i / (count * 2);
        const m = i % 2 ? inner * (.8 + .4 * noise(key + i)) : .75 + .35 * noise(key + i * 1.7);
        const x = Math.cos(a) * rx * k * m, y = Math.sin(a) * ry * k * m;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath(); c.fillStyle = color; c.fill();
    }
  }
  // A four-pointed twinkle: white inside a dark rim, so it reads on paper.
  function twinkle(c, x, y, s, dark) {
    if (s <= .02) return;
    for (const [k, color] of dark ? [[1, ink]] : [[1, ice.rim], [.58, '#ffffff']]) {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, m = (i % 2 ? .26 : 1) * s * k;
        if (i) c.lineTo(x + Math.cos(a) * m, y + Math.sin(a) * m); else c.moveTo(x + m, y);
      }
      c.closePath(); c.fillStyle = color; c.fill();
    }
  }
  // A drawn snowflake: six arms with paired twigs.
  function flake(c, x, y, s, turn, dark) {
    if (s <= .02) return;
    const path = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = turn + i * tau / 6, ca = Math.cos(a), sa = Math.sin(a);
      path.moveTo(x, y); path.lineTo(x + ca * s, y + sa * s);
      for (const u of [.45, .72]) {
        const bx = x + ca * s * u, by = y + sa * s * u, bl = s * (.38 - .22 * u);
        for (const side of [-1, 1]) {
          const ba = a + side * Math.PI / 3;
          path.moveTo(bx, by); path.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
        }
      }
    }
    c.save(); c.lineCap = 'round';
    c.lineWidth = s * .22; c.strokeStyle = dark ? ink : ice.rim; c.stroke(path);
    if (!dark) { c.lineWidth = s * .09; c.strokeStyle = '#ffffff'; c.stroke(path); }
    c.restore();
  }
  // Light pooled on the plane, cel-shaded in hard bands.
  function pool(c, r, reach, s) {
    if (s <= 0) return;
    for (const [k, color] of [[1, '#dff2f6'], [.64, '#c3e9f2'], [.3, '#f6fdff']]) {
      c.beginPath(); c.ellipse(0, 0, reach * .95 * k * (.55 + .45 * s), r * .34 * k * (.55 + .45 * s), 0, 0, tau);
      c.fillStyle = color; c.fill();
    }
  }
  // Frost races across the plane in straight runs that branch at sixty degrees,
  // like real dendrites, foreshortened onto the plane.
  function frost(c, r, reach, key, run, alpha, dark) {
    if (run <= 0 || alpha <= .01) return;
    const trunk = new Path2D(), twig = new Path2D(), y = v => v * .3;
    for (let i = 0; i < 8; i++) {
      const a = tau * (i + .5 * noise(key + i)) / 8, len = reach * (.45 + .55 * noise(key + i * 3)) * run;
      const ex = Math.cos(a), ey = Math.sin(a);
      trunk.moveTo(0, 0); trunk.lineTo(ex * len, y(ey * len));
      for (let b = 0; b < 3; b++) {
        const u = .3 + .22 * b + .1 * noise(key + i * 7 + b), bl = len * (.18 + .12 * noise(key + i + b * 5)) * (1 - u * .5);
        for (const side of [-1, 1]) {
          const ba = a + side * Math.PI / 3, bx = ex * len * u, by = ey * len * u;
          twig.moveTo(bx, y(by)); twig.lineTo(bx + Math.cos(ba) * bl, y(by + Math.sin(ba) * bl));
        }
      }
    }
    c.save(); c.globalAlpha *= alpha; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [k, color] of dark ? [[1, ink]] : [[1, ice.rim], [.45, '#ffffff']]) {
      c.strokeStyle = color;
      c.lineWidth = r * .075 * k; c.stroke(trunk);
      c.lineWidth = r * .05 * k; c.stroke(twig);
    }
    c.restore();
  }
  function ring(c, r, reach, u, fade, dark) {
    if (u <= 0 || fade <= 0) return;
    const R = reach * (.25 + 1.0 * u);
    c.save(); c.globalAlpha *= fade; c.scale(1, .3); c.setLineDash([R * .45, R * .1, R * .2, R * .14]);
    c.beginPath(); c.ellipse(0, 0, R, R, 0, 0, tau);
    c.lineWidth = r * (.16 * (1 - u) + .05); c.strokeStyle = dark ? ink : ice.rim; c.stroke();
    if (!dark) { c.lineWidth *= .45; c.strokeStyle = '#ffffff'; c.stroke(); }
    c.restore();
  }
  function mist(c, r, t, seed, reach, count, color = '#b6d4de') {
    const puff = globalThis.InkFX?.puff;
    if (!puff || t <= 0) return;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1, s = noise(seed + i * 1.7), p = clamp((t - s * .25) / (.75 + s * .25));
      if (p <= 0 || p >= 1) continue;
      const x = side * reach * (.15 + .55 * s + .12 * p) + Math.sin(p * 3 + i) * r * .1;
      const y = -r * (.05 + p * (.55 + .8 * s)), size = r * (.2 + .26 * s) * (.6 + 1.5 * p);
      puff(c, x, y, size, side * (p * .9 + s) + i * .32, ramp(0, .16, p) * (1 - ramp(.5, 1, p)) * .85, color, seed + i);
    }
  }
  // Shards and fine glitter thrown out by a break, falling toward `down`.
  function chips(c, r, t, seed, reach, down, count, dark) {
    for (let i = 0; i < count; i++) {
      const a = noise(seed + i * 9), b = noise(seed + i * 11 + 6), u = clamp((t - a * .05) / .55);
      if (u <= 0 || u >= 1) continue;
      const x = (a - .5) * reach * 1.9 * u + down.x * r * 2 * u * u;
      const y = -r * (.3 + b * 1.6) * u * 2 + down.y * r * 2.2 * u * u - r * .3;
      const d = r * (.08 + .14 * b) * (1 - .3 * u);
      c.save(); c.globalAlpha *= 1 - ramp(.55, 1, u); c.translate(x, y); c.rotate(a * 6 + u * (b - .5) * 9);
      if (i % 3) {
        c.beginPath(); c.moveTo(0, -d); c.lineTo(d * .55, d * .4); c.lineTo(-d * .5, d * .3); c.closePath();
        c.lineJoin = 'miter'; c.lineWidth = d * .3; c.strokeStyle = dark ? ink : ice.rim; c.stroke();
        c.fillStyle = dark ? ink : i % 2 ? ice.body : ice.light; c.fill();
      } else twinkle(c, 0, 0, d * .9, dark);
      c.restore();
    }
  }

  // Offset along the slit, height, outward lean and width. The tall
  // asymmetric crown sits behind the tilted foreground plates.
  const bed = [
    [-.53, .46, -1.14, .82], [.51, .52, 1.04, .86], [-.29, .60, -.72, .89],
    [.26, .69, .54, .87], [-.12, .71, -.41, .74], [.04, 1, -.08, .90],
    [.23, .54, .73, .94], [-.28, .52, -.94, .91], [-.04, .40, -.54, .84], [.08, .39, .49, .87]
  ];
  function eruption(c, r, p, t, seed, down) {
    const life = 1.62, age = t * life, key = Math.floor(seed * 17), dark = age < impactFrame;
    const reach = r * (3.1 + 1.0 * p), height = r * (2.9 + 1.1 * p), broken = .33;
    pool(c, r, reach, ramp(0, .03, t) * (1 - ramp(.3, .6, t)));
    frost(c, r, reach, key, ramp(0, .04, t), 1 - ramp(.62, .92, t), dark);
    ring(c, r, reach, ramp(0, .12, t), 1 - ramp(.06, .16, t), dark);
    ring(c, r, reach * .8, ramp(broken, broken + .12, t), (t > broken) * (1 - ramp(broken + .06, broken + .16, t)), dark);
    // Mist rolls along the base while it holds, then billows when it breaks.
    mist(c, r * .95, clamp(t / .36), seed + 30, reach * .9, 6);
    mist(c, r, clamp((t - broken) / .55), seed, reach, 7);
    // Every crystal is up within a tenth of a second and keeps creeping while it holds.
    const tips = [];
    bed.forEach(([offset, size, lean, thick], i) => {
      const a = noise(seed + i * 3), b = noise(seed + i * 7 + 1);
      const start = .004 + .012 * Math.abs(offset) + .01 * a;
      const grow = snap(clamp((t - start) / .045)) * (1 + .06 * ramp(.06, broken, t));
      const h = height * size * (i === 5 ? 1 : .87 + .2 * a), w = h * (.3 + .14 * thick);
      const x = reach * .62 * offset * (.85 + .15 * b), y = r * (.02 + .12 * Math.sin(i * 1.81));
      const angle = lean * .62 + (b - .5) * (i === 5 ? .12 : .25);
      const sweep = (age * 2.1 + a * 1.3) % 1.5;
      spire(c, x, y, w, h, angle, grow, t, broken + .025 * (1 - size) + .015 * a, seed + 9 * i, r, down, dark, sweep);
      if (grow > .9 && t < broken) tips.push([x + Math.sin(angle) * h * grow * .9, y - Math.cos(angle) * h * grow * .9]);
    });
    // Glints run over the tips while the cluster holds.
    const beat = Math.floor(age * 9);
    tips.forEach(([x, y], i) => {
      const k = noise(beat * 3.1 + i * 7.7 + key);
      if (k > .72) twinkle(c, x, y, r * (.14 + .14 * (k - .72) / .28), dark);
    });
    // The freeze flash at the contact, and a second one when it all breaks.
    const flash = ramp(0, .025, t) * (1 - ramp(.08, .2, t)), burst = (t > broken) * (1 - ramp(broken, broken + .1, t));
    for (const [s, k] of [[flash, 1], [burst, .8]]) if (s > 0) {
      c.save(); c.translate(0, -r * .15); star(c, r * (1.35 + .5 * p) * s * k, r * (1.05 + .4 * p) * s * k, key + beat, dark); c.restore();
    }
    // Small crystals snap up around the cluster in quick succession.
    for (let i = 0; i < 3; i++) {
      const at = .03 + .035 * i, u = clamp((t - at) / .04);
      if (u <= 0) continue;
      const x = (noise(key + i * 7) - .5) * reach * 1.5, h = r * (.55 + .4 * noise(key + i));
      spire(c, x, r * .05, h * .38, h, (noise(key + i * 5) - .5) * 1.2, snap(u), t, broken - .05 + .02 * i, key + i * 31, r, down, dark);
    }
    chips(c, r, clamp((t - broken) / .55), seed, reach, down, 22, dark);
    // Diamond dust drifts up and twinkles until the end.
    for (let i = 0; i < 12; i++) {
      const s = noise(seed * 5 + i * 2.3), u = clamp((t - .03 - .3 * noise(seed + i)) / (.5 + .3 * s));
      if (u <= 0 || u >= 1) continue;
      const x = (noise(seed + i * 4.1) - .5) * reach * 1.4 + Math.sin(u * 4 + i) * r * .15, y = -r * (.3 + u * (1.3 + 1.5 * s));
      twinkle(c, x, y, r * (.1 + .08 * s) * Math.sin(Math.PI * u) * (noise(beat + i) > .3 ? 1 : .45), dark);
    }
  }

  function impact(c, r, p, t, seed, down) {
    const age = t * .43, key = Math.floor(seed * 23), dark = age < impactFrame;
    const s = ramp(0, .1, t) * (1 - ramp(.3, .6, t));
    if (s > 0) { c.save(); c.translate(0, -r * .1); star(c, r * (.7 + .3 * p) * s, r * (.55 + .2 * p) * s, key, dark); c.restore(); }
    for (let i = 0; i < 3; i++) {
      const h = r * (.55 + .35 * noise(key + i)) * (1 + .3 * p);
      spire(c, (i - 1) * r * .32, 0, h * .38, h, (i - 1) * .55 + (noise(key + i * 3) - .5) * .3,
        snap(clamp((t - .02 * i) / .12)), t, .48 + .05 * i, key + i * 17, r * .6, down, dark);
    }
    chips(c, r * .6, clamp((t - .45) / .55), seed, r * 1.2, down, 7, dark);
  }

  // Inside the open slit the paper is gone, so a soft cold light can stay here.
  function interior(c, width, depth, time, seed) {
    c.save(); c.translate(Math.sin(time * .5 + seed) * width * .05, 0); c.scale(width * .5, depth);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#d6f7fb'); g.addColorStop(.45, 'rgba(116,196,222,.85)'); g.addColorStop(1, 'rgba(60,118,150,0)');
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }

  // A struck gate keeps breathing cold, the ice counterpart of the fire's jet:
  // three nested tongues of cold air sway up out of the slit, heavier and
  // slower than flame, over a few crystals that melt down as it cools.
  function tongue(c, len, half, phase, layer, color) {
    const span = len * (1 - layer * .2), width = half * (1 - layer * .24), steps = 10;
    const wave = x => len * (.07 * Math.sin(x * 5 - phase) + .05 * Math.sin(x * 2.3 + phase * .6)) * x;
    const amp = (x, side) => width * Math.pow(Math.max(0, 1 - x), .8) * (1 + .16 * Math.sin(phase * .9 - x * 9 + side * 1.7));
    c.beginPath();
    for (let i = 0; i <= steps; i++) { const x = i / steps; if (i) c.lineTo(x * span, wave(x) - amp(x, 0)); else c.moveTo(0, -amp(0, 0)); }
    for (let i = steps; i >= 0; i--) { const x = i / steps; c.lineTo(x * span, wave(x) + amp(x, 1)); }
    c.closePath(); c.fillStyle = color; c.fill();
  }
  function vent(c, unit, heat, age, seed) {
    const fresh = 1 - ramp(0, .4, age), h = unit * 1.75 * (.35 + .75 * heat) * (1 + .3 * fresh);
    const phase = age * 4.2 + seed * 1.7, key = Math.floor(seed * 7);
    c.save(); c.rotate(-Math.PI / 2);
    ['#5fb0cf', '#a3dcec', '#e8f9fc'].forEach((color, layer) => tongue(c, h, unit * .5 * (.6 + .4 * heat), phase, layer, color));
    c.restore();
    for (let i = 0; i < 3; i++) {
      const ch = unit * (.38 + .22 * noise(key + i)) * (.35 + .65 * heat) * (1 + .25 * fresh);
      c.save(); c.translate((i - 1) * unit * .26, 0); c.rotate((i - 1) * .5 + (noise(key + i * 3) - .5) * .2);
      crystal(c, ch * .4, ch, false); c.restore();
    }
    for (let i = 0; i < 4; i++) {
      const u = (age * (.55 + .2 * noise(key + i)) + noise(key + i * 5)) % 1;
      twinkle(c, (noise(key + i * 9) - .5) * unit * .7 + Math.sin(u * 5 + i) * unit * .08, -h * (.25 + .8 * u),
        unit * .07 * Math.sin(Math.PI * u), false);
    }
  }

  // An ice shard flies point first, dragging a solid frosted tail like the
  // fire's comet, with flakes shed along the arc.
  function projectile(c, o, size) {
    const trail = o.trail.concat([{ x:o.x, y:o.y }]), n = trail.length;
    if (n > 2) {
      for (const [k, color] of [[1, '#3f86ad'], [.5, '#b5e6f1']]) {
        const left = [], right = [];
        for (let i = 0; i < n; i++) {
          const a = trail[Math.max(0, i - 1)], b = trail[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
          const w = size * .62 * k * (i / (n - 1)) ** 1.2;
          left.push([trail[i].x - dy / l * w, trail[i].y + dx / l * w]); right.push([trail[i].x + dy / l * w, trail[i].y - dx / l * w]);
        }
        c.beginPath(); c.moveTo(...left[0]);
        for (const q of left.slice(1)) c.lineTo(...q);
        for (const q of right.reverse()) c.lineTo(...q);
        c.closePath(); c.fillStyle = color; c.fill();
      }
      for (let i = 1; i < n - 2; i += 3) {
        const q = trail[i], u = i / n;
        twinkle(c, q.x + Math.sin(o.age * 9 + i) * size * .4, q.y + size * (1 - u) * .8, size * .22 * u, false);
      }
    }
    c.save(); c.translate(o.x, o.y); c.rotate(Math.atan2(o.vy, o.vx) + Math.PI / 2 + .15 * Math.sin(o.age * 14));
    c.translate(0, size * 1.3); crystal(c, size * 1.05, size * 2.7, false);
    c.restore();
    twinkle(c, o.x, o.y, size * (.45 + .2 * Math.sin(o.age * 16)), false);
  }

  function mantle(c, pose, mouth) {
    const p = pose.heat, t = pose.phase, b = pose.blow;
    for (const side of [-1, 1]) {
      const x = side * (.8 + .035 * Math.sin(t * 2 + side)), y = .35 + .055 * Math.sin(t * 2.8 + side);
      flake(c, x, y, .13 + .08 * p, side * t * .5, false);
      const u = (t * .63 + (side + 1) * .36) % 1;
      c.save(); c.globalAlpha *= Math.sin(Math.PI * u); c.translate(x + side * .16 * u, y - .3 * u); c.rotate(side * .5 + u);
      crystal(c, .06, .17, false); c.restore();
    }
    if (b > .01 && mouth) {
      globalThis.InkFX?.puff?.(c, mouth.x, mouth.y, .3 * b, t * .4, .85, '#b6d4de', 3);
      c.save(); c.translate(mouth.x, mouth.y); star(c, .26 * b, .26 * b, Math.floor(t * 9), false); c.restore();
    }
  }

  globalThis.InkIce = { eruption, impact, interior, vent, projectile, mantle, flake, twinkle };
})();
