// Record the real game (../dist) frame by frame with its real sound.
//   node capture.js <edition> <play.json> <outDir> [fps] [every]
// The page clock is virtual: requestAnimationFrame and AudioContext.currentTime
// only move when this script steps them, so every frame and every note lands
// exactly where the game put it. The AudioContext is an OfflineAudioContext in
// disguise; at the end its render is the game's own mix, sample-accurate.
// Writes outDir/f00000.png..., outDir/audio.wav, outDir/events.json
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const GAME = path.join(__dirname, '../dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.jpg': 'image/jpeg' };

function serve(root) {
  return new Promise(res => {
    const s = http.createServer((req, resp) => {
      const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(root)) { resp.writeHead(403); resp.end(); return; }
      fs.readFile(p, (e, d) => {
        if (e) { resp.writeHead(404); resp.end(); return; }
        resp.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); resp.end(d);
      });
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

function initScript({ edition, seconds, muteBacking }) {
  // Runs before any game script.
  const last = { fire: 'thunder', ice: 'fire', thunder: 'ice' }[edition];
  try { sessionStorage.setItem('yonaki-editions-v1', JSON.stringify({ last, remaining: [edition] })); } catch {}
  let vt = 0, queue = [];
  window.requestAnimationFrame = cb => { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = () => {};
  window.__step = ms => { vt = ms / 1000; const run = queue; queue = []; for (const cb of run) cb(ms); };
  window.__vt = () => vt;
  // Seeded randomness so a take can be repeated.
  let seed = 12345;
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const SR = 48000, Off = window.OfflineAudioContext;
  window.__ctxs = [];
  class VirtualAudioContext extends Off {
    constructor() { super({ numberOfChannels: 2, length: Math.ceil(SR * seconds), sampleRate: SR }); window.__ctxs.push(this); }
    get currentTime() { return vt; }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  window.AudioContext = VirtualAudioContext; window.webkitAudioContext = VirtualAudioContext;
  // Note every looped backing start; optionally keep the backing silent so the
  // CM can lay its own copy of the same loop on its beat grid.
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
    if (this.loop) {
      window.__events.push({ t: vt, kind: 'backing', at: when, dur: this.buffer?.duration });
      if (muteBacking) return;
    }
    return start.call(this, when, ...rest);
  };
  // Log what the world does, with the virtual time it happened at.
  window.__events = [];
  let ink;
  Object.defineProperty(globalThis, 'InkWorld', {
    configurable: true,
    get() { return ink; },
    set(v) {
      ink = v;
      const proto = v.World.prototype, notify = proto.notify, step = proto.step;
      proto.notify = function (kind, power = 1, detail) {
        window.__events.push({ t: vt, kind, combo: this.combo, power, state: this.state, x: detail?.x });
        return notify.call(this, kind, power, detail);
      };
      proto.step = function (dt) { window.__world = this; return step.call(this, dt); };
    },
  });
  // Log every pad note the instrument plays and every backing-pattern switch.
  let strokeSound;
  Object.defineProperty(globalThis, 'StrokeSound', {
    configurable: true,
    get() { return strokeSound; },
    set(v) {
      strokeSound = v;
      const proto = v.Instrument.prototype, play = proto.play, fireCell = proto.fireCell;
      proto.play = function (id, at, pos, level, ...rest) {
        window.__events.push({ t: vt, kind: 'note', id, at, x: pos?.x, y: pos?.y, level });
        return play.call(this, id, at, pos, level, ...rest);
      };
      proto.fireCell = function (id, pos, take) {
        const before = this.nextSwitch, r = fireCell.call(this, id, pos, take);
        if (id === 27 && this.nextSwitch !== before) window.__events.push({ t: vt, kind: 'switch', at: this.nextSwitch, track: this.track });
        return r;
      };
    },
  });
  window.__renderAudio = async () => {
    const ctx = window.__ctxs[0]; if (!ctx) return null;
    const buf = await ctx.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    let bin = ''; const u8 = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(bin);
  };
}

function wav(pcmBuf, sr = 48000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcmBuf.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 4, 28);
  h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([h, pcmBuf]);
}

// Pen position along a stroke at time t (strokes are polylines in stage px).
function penAt(s, t) {
  const u = Math.min(1, Math.max(0, (t - s.t) / s.d)), k = u * u * (3 - 2 * u);
  const pts = s.pts, segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  let d = k * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) { const f = segs[i] ? Math.min(1, d / segs[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; }
    d -= segs[i];
  }
  return pts.at(-1);
}

(async () => {
  const [edition = 'fire', playFile, outDir, fpsArg = '60', everyArg = '1'] = process.argv.slice(2);
  const play = JSON.parse(fs.readFileSync(playFile, 'utf8'));
  const fps = +fpsArg, every = +everyArg, seconds = play.seconds;
  const shotFrom = play.shotFrom ?? 0, shotTo = play.shotTo ?? seconds;
  fs.mkdirSync(outDir, { recursive: true });
  const server = await serve(GAME), port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('[console]', m.text()); });
  await context.addInitScript(initScript, { edition, seconds: seconds + 4, muteBacking: !!play.muteBacking });
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const c = document.getElementById('playfield'), b = c.getBoundingClientRect();
    return { renderer: c.dataset.renderer, rect: { x: b.x, y: b.y, w: b.width, h: b.height }, edition: document.getElementById('edition').textContent };
  });
  // run a couple of frames so the world exists
  for (let i = 0; i < 2; i++) await page.evaluate(ms => window.__step(ms), i * 1000 / fps);
  const world = await page.evaluate(() => ({ r: window.__world.r, home: window.__world.home, w: window.__world.width, h: window.__world.height }));
  console.log(JSON.stringify({ ...info, world }));
  const strokes = play.strokes.map(s => ({ ...s, down: false, up: false }));
  const n = Math.round(seconds * fps);
  const started = Date.now();
  for (let f = 0; f < n; f++) {
    const t = f / fps;
    for (const s of strokes) {
      if (s.up || t < s.t) continue;
      const [x, y] = penAt(s, t), px = info.rect.x + x, py = info.rect.y + y;
      if (!s.down) { await page.mouse.move(px, py); await page.mouse.down(); s.down = true; }
      else await page.mouse.move(px, py, { steps: 2 });
      if (t >= s.t + s.d + (s.hold || 0)) { await page.mouse.up(); s.up = true; }
    }
    await page.evaluate(ms => window.__step(ms), (f + 2) * 1000 / fps);
    const vt = (f + 2) / fps;
    if (f % every === 0 && vt >= shotFrom && vt <= shotTo) await page.screenshot({ path: path.join(outDir, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
    if (f % (fps * 2) === 0) console.log(`t=${t.toFixed(1)}s  ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
  const events = await page.evaluate(() => window.__events);
  fs.writeFileSync(path.join(outDir, 'events.json'), JSON.stringify({ fps, offset: 2 / fps, info, world, events }, null, 1));
  const b64 = await page.evaluate(() => window.__renderAudio());
  if (b64) fs.writeFileSync(path.join(outDir, 'audio.wav'), wav(Buffer.from(b64, 'base64')));
  console.log('done', n, 'frames', events.filter(e => e.kind === 'pop').map(e => `${e.t.toFixed(2)}:${e.combo}`).join(' '));
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
