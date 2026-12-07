"""Build the CM soundtrack from the game's own audio only.

Usage: python3 tools/mix.py
Reads build/timeline.json and build/sfx.json, the captured game audio in
capture/<take>/audio.wav, and the game's sound files in ../dist/sound.

- The fire take is used as recorded (its backing loop, the stroke notes and the
  element sounds), from where the gameplay starts to where it ends.
- Around it the game's backing loops play on the same 125 BPM grid, switching
  patterns on bar lines the way the game does.
- The DJ take is used as recorded from bar 11 to the end, including the two
  backing-pattern switches it triggers.
- The ice and thunder takes were recorded with the backing muted, so their notes
  and element sounds sit on top of that loop.
- Art scenes get the game's element sounds, layered the way element-voices.js
  layers them, and a few of the game's pad notes.
Writes build/mix.wav (48 kHz, 16-bit).
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SND = ROOT.parent / 'dist' / 'sound'
SR = 48000
BUS = 0.52  # the game's master bus gain before its limiter

tl = json.loads((ROOT / 'build' / 'timeline.json').read_text())
cues = json.loads((ROOT / 'build' / 'sfx.json').read_text())
BEAT, BAR, DUR = tl['BEAT'], tl['BAR'], tl['DUR']
SIX = BEAT / 4
N = int(round(DUR * SR))
out = np.zeros((N, 2))


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(float)


_cache = {}


def snd(name):
    if name not in _cache:
        _cache[name] = load(SND / f'{name}.mp3')
    return _cache[name]


def resample(x, rate):
    if abs(rate - 1) < 1e-6:
        return x
    n = int(len(x) / rate)
    idx = np.arange(n) * rate
    return np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], axis=1)


def put(t0, x, gain=1.0, pan=0.0, fade_in=0.0, fade_out=0.0):
    i = int(round(t0 * SR))
    x = np.array(x, dtype=float) * gain
    if fade_in:
        k = min(len(x), int(fade_in * SR))
        x[:k] *= np.linspace(0, 1, k)[:, None]
    if fade_out:
        k = min(len(x), int(fade_out * SR))
        x[len(x) - k:] *= np.linspace(1, 0, k)[:, None]
    if pan:
        x[:, 0] *= np.sqrt(1 - max(0, pan))
        x[:, 1] *= np.sqrt(1 + min(0, pan))
    if i < 0:
        x, i = x[-i:], 0
    j = min(N, i + len(x))
    if j > i:
        out[i:j] += x[: j - i]


def backing(track, t0, t1, fade_out=0.0):
    """Loop back_trN from phase 0 at t0 until t1, as the game's backing does."""
    loop = snd(f'back_tr{track}')[: int(round(2 * BAR * SR))]
    n = int(round((t1 - t0) * SR))
    reps = int(np.ceil(n / len(loop)))
    x = np.tile(loop, (reps, 1))[:n]
    put(t0, x, 2 * BUS, fade_in=0.004, fade_out=fade_out or 0.006)


def take(name, cin, t0, t1, fade_in=0.006, fade_out=0.02):
    x = load(ROOT / 'capture' / name / 'audio.wav')
    a = int(round(cin * SR))
    n = int(round((t1 - t0) * SR))
    put(t0, x[a:a + n], 1.0, fade_in=fade_in, fade_out=fade_out)


# element-voices.js: levels per element and kind, and how each sound is layered
LEVELS = {'fire': {'cast': .52, 'hit': 1.3, 'eruption': 1}, 'ice': {'cast': .42, 'hit': 2.4, 'eruption': .85},
          'thunder': {'cast': .43, 'hit': 1, 'eruption': 1}}


def element(t, el, kind, v=1.0):
    lvl = LEVELS[el][kind] * BUS * v

    def layer(name, dt, gain, dur=None, offset=0.0):
        x = snd(name)[int(offset * SR):]
        if dur is not None:
            x = x[: int(dur * SR)].copy()
            h = len(x) // 2
            x[h:] *= np.linspace(1, 0, len(x) - h)[:, None]
        put(t + dt, x, gain * lvl)
    if el == 'fire':
        if kind == 'cast':
            layer('sel_fire_cast', 0, 1)
        elif kind == 'hit':
            layer('sel_fire_body', 0, .6, .4)
            layer('sel_fire_roar', 0, .9, .3)
        else:
            layer('sel_fire_roar', 0, 1)
            layer('sel_fire_body', 0, .7)
    elif el == 'ice':
        if kind == 'cast':
            layer('sel_ice_cast', 0, 1)
        elif kind == 'hit':
            layer('sel_ice_crack', 0, 1)
        else:
            layer('sel_ice_freeze', 0, 1)
            layer('sel_ice_shatter', 4 * SIX, 1)
    else:
        if kind == 'cast':
            layer('sel_thunder_cast', 0, 1)
        elif kind == 'hit':
            layer('sel_thunder_strike', 0, 1)
            layer('sel_thunder_crackle', 0, 1, .1)
        else:
            for k, g in enumerate([1, .75, .55]):
                layer('sel_thunder_crackle', k * SIX, 1.6 * g, .1, k * .2)
            layer('sel_thunder_strike', 0, 1)
            layer('sel_thunder_rumble', 0, .8)


game, ice, thunder = tl['game'], tl['ice'], tl['thunder']
origin_T = game['origin'] + game['shift']          # = 2 bars

# 1. hook on pattern 3, until the recorded fire take's own loop takes over
backing(3, 0, origin_T)
# 2. the fire take as recorded (its loop starts at origin_T)
take('fire', game['in'] - game['shift'], game['in'], game['out'], fade_in=0.002)
# 3. art + clips on pattern 3
backing(3, game['out'], 11 * BAR)
# 4. the DJ take as recorded from bar 11: its own loop, the notes, and the two
#    pattern switches it plays; it keeps going under the end card
dj = tl['dj']
take('dj', dj['in'] - dj['shift'], dj['in'], DUR, fade_in=0.002, fade_out=0.6)
for clip in (ice, thunder):
    take(clip['name'], clip['cin'], clip['Tin'], clip['Tin'] + clip['dur'])

for c in cues:
    t, name, v = c['t'], c['name'], c.get('v', 1.0)
    if name in ('cast', 'hit', 'eruption'):
        element(t, c['el'], name, v)
    elif name == 'tw':
        put(t, snd(f"tw{c['id']}"), v * BUS)
    else:
        print('unknown cue', name)

# the game's limiter, roughly: a short look-ahead gain that keeps peaks under the ceiling
from scipy.ndimage import minimum_filter1d, uniform_filter1d
peak = np.max(np.abs(out))
need = np.minimum(1, 0.89 / np.maximum(1e-9, np.abs(out).max(axis=1)))
w = int(0.005 * SR)
gain = uniform_filter1d(minimum_filter1d(need, 2 * w + 1), w)
out *= gain[:, None]
pcm = (np.clip(out, -1, 1) * 32767).astype(np.int16)
with wave.open(str(ROOT / 'build' / 'mix.wav'), 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f'wrote build/mix.wav {N / SR:.2f}s, raw peak {peak:.2f}')
