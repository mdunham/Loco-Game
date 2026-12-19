"""
Rebuilds public/audio/*.mp3 and src/audio/sampleManifest.ts from CC0 freesound.org
recordings (see docs/ASSET_MANIFEST.md for the credits table).

Usage: python3 -I tools/audio/build_samples.py <dir with downloaded previews named <id>.mp3>
Needs ffmpeg (libmp3lame) and numpy. Download each source with:
  https://freesound.org/s/<id>/ -> the page's data-mp3 preview, "-lq" replaced by "-hq".

Loops are written as "seamless sustain" files: [lead-in][loop body][post-roll] where the
body's last FADE+MARGIN seconds crossfade into the audio just before the loop start. The
signal is then continuous across loopEnd -> loopStart even if a browser's MP3 decoder
shifts the whole buffer by a few tens of milliseconds (encoder priming), so no decoder
needs to be gapless.
"""
import json, os, subprocess, sys
import numpy as np

SR = 44100
FADE = 0.22   # loop crossfade, s
MARGIN = 0.08 # tolerance for decoder offset, s

# name: (freesound id, start s, end s, kind, options)
#  kind 'oneshot': fade_in, fade_out
#  kind 'loop':    a = loop start (s from cut start), L = loop length (s)
#  kind 'horn':    like loop, plus optional tail (start,end in source seconds) appended after
SPECS = {
    'engine-idle':  (545406, 4.60, 9.70, 'loop', dict(a=0.40, L=4.60, hp=25, lp=7000)),
    'engine-run':   (545406, 11.20, 17.40, 'loop', dict(a=0.40, L=5.60, hp=25, lp=7000)),
    'bell':         (545406, 3.265, 4.60, 'oneshot', dict(hp=480, fade_in=0.002, fade_out=0.45)),
    'chuff':        (623817, 0.0, 0.69, 'oneshot', dict(fade_in=0.002, fade_out=0.15)),
    'horn-kettle':  (71778, 0.25, 2.35, 'horn', dict(a=0.85, L=1.20, hp=120, tail=(2.35, 3.19), fade_in=0.05)),
    'horn-road':    (455015, 6.72, 10.85, 'horn', dict(a=0.40, L=3.70, hp=90, fade_in=0.06)),
    'horn-bullet':  (647668, 0.10, 1.95, 'horn', dict(a=0.50, L=1.30, hp=150, tail=(1.95, 2.47), fade_in=0.02)),
    'flange':       (700035, 2.00, 7.60, 'loop', dict(a=0.40, L=5.00, hp=900)),
    'brake-squeal': (449912, 28.60, 34.20, 'loop', dict(a=0.40, L=5.00, hp=1500)),
    'air-release':  (388568, 0.03, 3.70, 'oneshot', dict(fade_in=0.01, fade_out=0.9, hp=150)),
    'clack-1':      (455775, 9.80, 10.16, 'oneshot', dict(fade_in=0.003, fade_out=0.14, hp=60)),
    'clack-2':      (455775, 11.58, 11.94, 'oneshot', dict(fade_in=0.003, fade_out=0.14, hp=60)),
    'couple-hard':  (723528, 0.22, 3.00, 'oneshot', dict(fade_in=0.004, fade_out=0.8, hp=30)),
    'couple-soft':  (675302, 3.70, 5.60, 'oneshot', dict(fade_in=0.004, fade_out=0.6, hp=30)),
    # Ambience (added for crossings and scenery; loop lengths chosen so the loop is seamless).
    # Crossing bell: the loop runs from just before one strike to just before the 7th after it
    # (2.383 -> 5.057 s in the source, the steadiest stretch), so the rhythm survives the loop.
    'crossing-bell': (457125, 1.963, 5.20, 'loop', dict(a=0.40, L=2.674, hp=500, kbps=64)),
    'wind':          (675711, 30.00, 42.60, 'loop', dict(a=0.40, L=12.00, hp=40, kbps=48)),
    'birds':         (456122, 2.00, 14.60, 'loop', dict(a=0.40, L=12.00, hp=250, kbps=48)),
    'steam-idle':    (686062, 4.00, 15.60, 'loop', dict(a=0.40, L=11.00, hp=60, kbps=48)),
    # Full-throttle diesel set, one real engine "cranking it up" in the Oakland rail yards
    # (freesound 233344): firing fundamental idle 47 Hz, low 73.5 Hz, mid 87 Hz, high 120 Hz,
    # with the turbo whine audible spooling up and down. All share one gain so their relative
    # loudness is the engine's own. lazy: not preloaded; load on demand with loadSamples().
    'diesel-idle':        (233344, 56.00, 66.40, 'loop', dict(a=0.40, L=10.00, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-notch-low':   (233344, 34.60, 46.00, 'loop', dict(a=0.40, L=11.00, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-notch-mid':   (233344, 29.20, 32.60, 'loop', dict(a=0.40, L=3.00, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-notch-high':  (233344, 7.90, 12.30, 'loop', dict(a=0.40, L=4.00, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-throttle-up': (233344, 0.00, 8.00, 'oneshot', dict(fade_in=0.15, fade_out=0.4, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-throttle-down': (233344, 24.40, 34.60, 'oneshot', dict(fade_in=0.15, fade_out=0.5, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    'diesel-settle-idle': (233344, 51.00, 56.60, 'oneshot', dict(fade_in=0.15, fade_out=0.5, hp=25, gain_db=6.8, kbps=56, lazy=True)),
    # No CC0 recording of a locomotive starting or stopping exists on freesound, so the
    # start and shutdown come from a 400 kW Generac diesel generator (169940, CC0).
    'diesel-start':       (169940, 0.00, 7.00, 'oneshot', dict(fade_in=0.02, fade_out=1.0, hp=25, kbps=56, lazy=True)),
    'diesel-shutdown':    (169940, 56.50, 68.00, 'oneshot', dict(fade_in=0.4, fade_out=0.8, hp=25, kbps=48, lazy=True)),
    # Heavy pass-by: BNSF coal train lead units roaring past (399932, CC0).
    'diesel-pass':        (399932, 12.00, 22.00, 'oneshot', dict(fade_in=1.0, fade_out=1.5, hp=25, kbps=56, lazy=True)),
    # Ambience for The Yard (lazy: fetched by Ambience after the everyday set).
    'amb-horn-far-1':     (846266, 0.00, 4.20, 'oneshot', dict(fade_in=0.05, fade_out=0.4, hp=150, kbps=48, lazy=True)),
    'amb-horn-far-2':     (571073, 21.50, 33.00, 'oneshot', dict(fade_in=0.5, fade_out=1.0, hp=120, kbps=48, lazy=True)),
    'amb-train-far':      (633133, 46.80, 58.00, 'oneshot', dict(fade_in=0.6, fade_out=2.0, hp=40, kbps=48, lazy=True)),
    'amb-rail-roar':      (113998, 60.00, 72.60, 'loop', dict(a=0.40, L=12.00, hp=40, lp=4000, kbps=48, lazy=True)),
    'amb-compressor':     (386139, 28.00, 39.60, 'loop', dict(a=0.40, L=11.00, hp=60, kbps=48, lazy=True)),
    'amb-compressor-stop': (386139, 46.50, 54.50, 'oneshot', dict(fade_in=0.05, fade_out=1.0, hp=60, kbps=48, lazy=True)),
    'amb-slack':          (453436, 53.40, 56.40, 'oneshot', dict(fade_in=0.03, fade_out=0.6, hp=40, kbps=56, lazy=True)),
    'amb-rain':           (475215, 47.00, 59.60, 'loop', dict(a=0.40, L=12.00, hp=80, kbps=48, lazy=True)),
    'amb-thunder-1':      (398166, 3.00, 13.00, 'oneshot', dict(fade_in=0.05, fade_out=1.5, hp=25, kbps=48, lazy=True)),
    'amb-thunder-2':      (572443, 9.00, 17.00, 'oneshot', dict(fade_in=0.3, fade_out=1.5, hp=25, kbps=48, lazy=True)),
    'amb-depot':          (420659, 100.00, 112.60, 'loop', dict(a=0.40, L=12.00, hp=60, kbps=48, lazy=True)),
}

def load(path, t0, t1, hp=None, lp=None):
    af = []
    if hp: af.append(f'highpass=f={hp}')
    if lp: af.append(f'lowpass=f={lp}')
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(t0), '-to', str(t1), '-i', path, '-ac', '1', '-ar', str(SR)]
    if af: cmd += ['-af', ','.join(af)]
    cmd += ['-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).astype(np.float64)

def ramp(n):
    return 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))

def seamless(x, a, L):
    """Returns x[:a] + body(L) + post-roll; body ends in exactly the audio before a."""
    F, M = int(FADE * SR), int(MARGIN * SR)
    assert a >= F + M, 'loop start too early for the crossfade'
    assert a + L <= len(x), 'loop runs past the cut'
    body = x[a:a + L].copy()
    w = ramp(F)
    s = L - F - M
    body[s:s + F] = np.sqrt(1 - w) * x[a + s:a + s + F] + np.sqrt(w) * x[a + s - L:a + s - L + F]
    body[L - M:] = x[a - M:a]
    return np.concatenate([x[:a], body, body[:M]])

def write(name, y, out_dir, kbps):
    wav = f'/tmp/{name}.f32'
    y.astype(np.float32).tofile(wav)
    mp3 = os.path.join(out_dir, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', wav,
                    '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', mp3], check=True)
    os.remove(wav)
    return os.path.getsize(mp3)

def main(src_dir, repo):
    out_dir = os.path.join(repo, 'public', 'audio')
    os.makedirs(out_dir, exist_ok=True)
    manifest = {}
    total = 0
    for name, (sid, t0, t1, kind, o) in SPECS.items():
        x = load(os.path.join(src_dir, f'{sid}.mp3'), t0, t1, o.get('hp'), o.get('lp'))
        entry = {}
        if kind == 'oneshot':
            fi, fo = int(o['fade_in'] * SR), int(o['fade_out'] * SR)
            x[:fi] *= ramp(fi)
            x[-fo:] *= ramp(fo)[::-1]
            if 'gain_db' in o:
                y = np.clip(x * 10 ** (o['gain_db'] / 20), -0.99, 0.99)
            else:
                y = x / (np.abs(x).max() + 1e-9) * 0.89
        else:
            a, L = int(o['a'] * SR), int(o['L'] * SR)
            fi = int(o.get('fade_in', 0.0) * SR)
            if fi:
                x[:fi] *= ramp(fi)
            y = seamless(x, a, L)
            entry['loopStart'] = round(a / SR, 4)
            entry['loopEnd'] = round((a + L) / SR, 4)
            if kind == 'horn' and o.get('tail'):
                tail = load(os.path.join(src_dir, f'{sid}.mp3'), o['tail'][0], o['tail'][1], o.get('hp'))
                fo = int(0.05 * SR)
                tail[:int(0.03 * SR)] *= ramp(int(0.03 * SR))
                tail[-fo:] *= ramp(fo)[::-1]
                gap = np.zeros(int(0.1 * SR))
                entry['tailStart'] = round((len(y) + len(gap)) / SR, 4)
                y = np.concatenate([y, gap, tail])
            # Loops are normalised by loudness (RMS of the body), capped at a -1 dB peak.
            body = y[a:a + L]
            if 'gain_db' in o:
                g = 10 ** (o['gain_db'] / 20)
            else:
                g = min(10 ** (-16 / 20) / (np.sqrt(np.mean(body ** 2)) + 1e-9), 0.89 / (np.abs(y).max() + 1e-9))
            y = np.clip(y * g, -0.99, 0.99)
        kbps = o.get('kbps') or (80 if name.startswith(('horn', 'bell')) else 64)
        size = write(name, y, out_dir, kbps)
        total += size
        entry['url'] = f'audio/{name}.mp3'
        if o.get('lazy'):
            entry['lazy'] = True
        manifest[name] = entry
        print(f'{name:13s} {len(y) / SR:5.2f}s {size / 1024:6.1f} KB  {entry}')
    print(f'total {total / 1024:.0f} KB')
    ts = ['/** Generated by tools/audio/build_samples.py. Do not edit by hand. */',
          'export interface SampleInfo {', '  url: string;', '  /** Seconds; present for sustained loops. */',
          '  loopStart?: number;', '  loopEnd?: number;', '  /** Seconds; a horn\'s natural release, played on stop. */',
          '  tailStart?: number;', '  /** Not fetched by preloadSamples(); load with loadSamples([...]). */', '  lazy?: boolean;', '}', '', 'export const SAMPLES = {']
    for name, e in manifest.items():
        fields = ', '.join(f'{k}: {json.dumps(v)}' for k, v in e.items())
        ts.append(f"  '{name}': {{ {fields} }},")
    ts += ['} as const satisfies Record<string, SampleInfo>;', '', 'export type SampleId = keyof typeof SAMPLES;', '']
    open(os.path.join(repo, 'src', 'audio', 'sampleManifest.ts'), 'w').write('\n'.join(ts))

if __name__ == '__main__':
    main(sys.argv[1], os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
