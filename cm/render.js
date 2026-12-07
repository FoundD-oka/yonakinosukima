// Render the CM with headless Chromium.
//   node render.js stills 0.2,1.0,3.5 [outDir]   -> PNG stills
//   node render.js video [fps] [out.mp4]          -> silent video
// Always writes build/sfx.json (the sound cue list from the timeline).
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright-core');
const ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };

function serve() {
  return new Promise(res => {
    const s = http.createServer((req, resp) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT)) { resp.writeHead(403); resp.end(); return; }
      fs.readFile(p, (e, d) => {
        if (e) { resp.writeHead(404); resp.end(); return; }
        resp.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); resp.end(d);
      });
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

(async () => {
  const mode = process.argv[2] || 'stills';
  const server = await serve(), port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html?render=1`);
  await page.evaluate(() => window.ready);
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'build/sfx.json'), JSON.stringify(await page.evaluate(() => window.SFX), null, 1));
  const grab = t => page.evaluate(async t => { await window.prepare(t); renderFrame(t); return document.getElementById('c').toDataURL('image/png'); }, t)
    .then(u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
  if (mode === 'stills') {
    const times = (process.argv[3] || '0').split(',').map(Number);
    const outDir = process.argv[4] || path.join(ROOT, 'build/stills');
    fs.mkdirSync(outDir, { recursive: true });
    for (const t of times) fs.writeFileSync(path.join(outDir, `t${t.toFixed(2).padStart(5, '0')}.png`), await grab(t));
  } else {
    const fps = +(process.argv[3] || 60), out = process.argv[4] || path.join(ROOT, 'build/video.mp4');
    const dur = await page.evaluate(() => window.DUR), n = Math.round(dur * fps);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const started = Date.now();
    for (let i = 0; i < n; i++) {
      const buf = await grab(i / fps);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % (fps * 2) === 0) console.log(`frame ${i}/${n}  ${((Date.now() - started) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    console.log('wrote', out);
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
