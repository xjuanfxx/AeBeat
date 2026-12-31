"""Crea la cancion de demostracion (sintetica, sin derechos de nadie) y js/demo.js."""
import base64, json, os, subprocess, sys, tempfile, wave
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100

BPM, BARS = 140, 12
rng = np.random.default_rng(7)
step = 60 / BPM / 4
x = np.zeros(int((BARS * 16 * step + 1) * SR))


def put(s, t):
    i = int(t * SR); s = s[:len(x) - i]; x[i:i + len(s)] += s


def T(d): return np.arange(int(d * SR)) / SR
def kick(): t = T(.16); return np.sin(2 * np.pi * np.cumsum(50 + 170 * np.exp(-t * 45)) / SR) * np.exp(-t * 26) + .25 * rng.normal(size=len(t)) * np.exp(-t * 500)
def bass(n, d): t = T(d); return np.tanh(1.8 * np.sin(2 * np.pi * n * t)) * np.minimum(1, t / .006) * np.exp(-t * 2.2) * np.minimum(1, (d - t) / .02) * .8
def snare(): t = T(.2); return .5 * np.sin(2 * np.pi * 200 * t) * np.exp(-t * 28) + .45 * rng.normal(size=len(t)) * np.exp(-t * 20)
def hat(): t = T(.05); return .16 * np.diff(rng.normal(size=len(t) + 1)) * np.exp(-t * 90)
def pad(n, d): t = T(d); return .05 * sum(np.sin(2 * np.pi * n * k * t + k) / k for k in (1, 1.004, 2, 3)) * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .3)


def boom():
    """Explosion: impacto y un retumbo que tiembla sin ritmo."""
    t = T(1.7); y = kick()[:int(.16 * SR)] * 1.2; out = np.zeros(len(t)); out[:len(y)] += y
    at = .2
    while at < 1.5:
        d = T(.12); s = np.sin(2 * np.pi * rng.uniform(42, 60) * d) * np.minimum(1, d / .02) * np.exp(-d * 22) * (1.3 - at * .3)
        i = int(at * SR); out[i:i + len(s)] += s[:len(out) - i]; at += rng.uniform(.13, .3)
    return out


for b in range(BARS):
    for n in ((110, 164.8, 261.6), (87.3, 130.8, 220))[b % 2]:
        put(pad(n * 2, 16 * step), b * 16 * step)
    if b < 2:
        for h in range(0, 16, 4): put(hat(), (b * 16 + h) * step)
        continue
    if b == 7:
        put(boom(), b * 16 * step); continue
    for s16, kind in {0: "kb", 3: "b", 6: "kb", 10: "k" if b % 2 else "kb", 14: "b"}.items():
        t = (b * 16 + s16) * step
        if "k" in kind: put(kick(), t)
        if "b" in kind: put(bass((46.2, 41.2)[b % 2], 3 * step), t)
    put(snare(), (b * 16 + 8) * step)
    for h in range(0, 16, 2): put(hat(), (b * 16 + h) * step)
x = np.tanh(1.3 * x) * .85
with tempfile.TemporaryDirectory() as d:
    w = os.path.join(d, "demo.wav")
    with wave.open(w, "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    raw = os.path.join(d, "demo.f32"); x.astype("<f4").tofile(raw)
    js = "const b=require('fs').readFileSync(process.argv[1]);console.log(JSON.stringify(require(process.argv[2]).analyze(new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),'Demo beat')))"
    data = json.loads(subprocess.run(["node", "-e", js, raw, os.path.join(HERE, "..", "extension", "js", "analyzer.js")], capture_output=True, check=True).stdout)
    mp3 = subprocess.run(["ffmpeg", "-v", "error", "-i", w, "-b:a", "112k", "-f", "mp3", "-"], capture_output=True, check=True).stdout
data["audio"] = "data:audio/mpeg;base64," + base64.b64encode(mp3).decode()
with open(os.path.join(HERE, "..", "extension", "js", "demo.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("/* Generado por tests/make_demo.py */\nwindow.SONG=" + json.dumps(data, separators=(",", ":")) + ";\n")
c = {}
for m in data["marks"]: c[m["k"], m["n"]] = c.get((m["k"], m["n"]), 0) + 1
print(data["bpm"], data["phase"], c)
