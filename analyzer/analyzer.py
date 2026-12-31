"""Detecta golpes, snares, explosiones y BPM de una cancion.
Uso: python analyzer.py cancion.wav salida.json
Necesita numpy y ffmpeg. La salida es el JSON que lee el panel."""
import json
import os
import subprocess
import sys

import numpy as np

SR = 44100
HOP = 441  # 10 ms
FPS = SR / HOP
MAX_SECONDS = 15 * 60
TOP_HZ = 6000  # el analisis no mira mas arriba: guardar solo eso ahorra 3/4 de la memoria

# El archivo viene de cualquier parte. Solo formatos de audio y video de verdad: las listas
# (hls, concat, dash...) harian que ffmpeg abriera otros archivos o direcciones de internet.
FORMATS = ("wav,w64,aiff,caf,mp3,flac,ogg,aac,ac3,"
           "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,asf,mpegts,mpeg")


class AudioError(Exception):
    """Problema con el archivo, con un mensaje que se puede ensenar al usuario."""


def load(path, ffmpeg="ffmpeg"):
    path = os.path.abspath(path)
    if not os.path.isfile(path):
        raise AudioError("The file doesn't exist.")
    try:
        p = subprocess.run(
            [ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "file",
             "-format_whitelist", FORMATS, "-i", "file:" + path, "-map", "0:a:0",
             "-t", str(MAX_SECONDS + 1), "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
            stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
    except FileNotFoundError:
        raise AudioError("ffmpeg is missing.") from None
    except subprocess.TimeoutExpired:
        raise AudioError("The file took too long to read.") from None
    x = np.frombuffer(p.stdout[:len(p.stdout) // 4 * 4], np.float32)
    if p.returncode and not len(x):
        raise AudioError("This file has no audio that can be read.")
    if len(x) > MAX_SECONDS * SR:
        raise AudioError(f"The song is longer than {MAX_SECONDS // 60} minutes.")
    if len(x) < SR:
        raise AudioError("The audio is shorter than one second.")
    x = np.clip(np.nan_to_num(x, nan=0, posinf=0, neginf=0), -8, 8)
    if np.abs(x).max() < 1e-4:
        raise AudioError("The audio is silent.")
    return x


def stft(x, n=2048):
    x = np.pad(x, (n // 2, n))
    w = np.hanning(n)
    f = np.fft.rfftfreq(n, 1 / SR)
    keep = int(np.searchsorted(f, TOP_HZ))
    count = (len(x) - n) // HOP
    out = np.empty((count, keep), np.float32)
    for i in range(count):
        out[i] = np.abs(np.fft.rfft(x[i * HOP:i * HOP + n] * w))[:keep]
    return out, f[:keep]


def flux(S, f, lo, hi, comp=100):
    """Subida de energia por banda, comprimida en log. Compara con 30 ms antes."""
    B = S[:, (f >= lo) & (f < hi)]
    L = np.log1p(comp * B / (np.percentile(B, 99.5) + 1e-9))
    d = np.zeros(len(L))
    d[3:] = np.maximum(L[3:] - L[:-3], 0).mean(1)
    return d


def level(S, f, lo, hi):
    return np.sqrt((S[:, (f >= lo) & (f < hi)] ** 2).sum(1))


def peaks(d, thr, gap):
    """Maximos locales sobre un umbral relativo a los golpes fuertes."""
    ref = np.percentile(d, 99) + 1e-9
    kept = []
    for i in range(1, len(d) - 1):
        if d[i] < thr * ref or d[i] < d[i - 1] or d[i] <= d[i + 1]:
            continue
        if kept and i - kept[-1] < gap:
            if d[i] > d[kept[-1]]:
                kept[-1] = i
        else:
            kept.append(i)
    return kept


def noisiness(S, f, i, lo=1500, hi=6000):
    """1 = ruido (snare, clap), 0 = nota. Mira solo lo que se agrega en el golpe."""
    m = (f >= lo) & (f < hi)
    P = (S[i + 2:i + 8, m] ** 2).mean(0)
    P = np.maximum(P - (S[max(0, i - 5):max(1, i - 2), m] ** 2).mean(0), 0) + 1e-6 * P.max() + 1e-12
    return float(np.exp(np.log(P).mean()) / P.mean())


def tempo(env):
    e = env - env.mean()
    n = len(e)
    ac = np.fft.irfft(np.abs(np.fft.rfft(e, 2 * n)) ** 2)[:n]
    ac = ac / (n - np.arange(n) + 1.0)
    best = (-1e9, 0)
    for bpm in np.arange(70, 180, 0.1):
        lag = 60 * FPS / bpm
        ks = np.arange(1, 17) * lag
        ks = ks[ks < n - 1]
        s = np.interp(ks, np.arange(n), ac).mean()
        s *= np.exp(-0.5 * (np.log2(bpm / 125) / 0.7) ** 2)
        best = max(best, (s, bpm))
    return round(float(best[1]), 1) or 120.0


def explosions(events, bpm):
    """Una explosion es un retumbo que tiembla: rafaga de golpes sin ataque y a
    intervalos irregulares. Se queda el impacto y los golpes claros a ritmo."""
    if len(events) < 4:
        return events
    T = np.array([e["t"] for e in events])
    s16 = 15 / bpm
    phase = np.angle(np.exp(2j * np.pi * T / s16).mean()) / (2 * np.pi) * s16
    off = np.abs((T - phase + s16 / 2) % s16 - s16 / 2)
    weak = np.array([e["pegada"] < 0.3 for e in events])
    keep = np.ones(len(T), bool)
    a = 0
    while a < len(T):
        b = a
        while b + 1 < len(T) and T[b + 1] - T[b] < 0.32:
            b += 1
        # tramos de golpes debiles seguidos dentro de la rafaga
        runs, j = [], a + 1
        while j <= b:
            k = j
            while k <= b and weak[k]:
                k += 1
            if k > j:
                gaps = np.diff(T[j - 1:k])
                irregular = len(gaps) > 1 and gaps.std() / gaps.mean() > 0.12
                if (k - j >= 3 and irregular) or (k - j == 2 and (off[j:k] > 0.03).all()):
                    runs.append((j, k - 1))
            j = k + 1
        if runs:
            first, last = runs[0][0] - 1, runs[-1][1]
            for j in range(first + 1, last + 1):
                keep[j] = not weak[j] and off[j] < 0.025
            events[first]["explosion"] = True
            events[first]["fin"] = events[last]["t"]
        a = b + 1
    return [e for e, k in zip(events, keep) if k]


def features(x):
    """Lo caro, una sola vez: el espectro y lo que sale de el."""
    S, f = stft(x)
    S5, f5 = stft(x, 1024)
    low = flux(S, f, 30, 130, 10)
    click = flux(S, f, 1500, 6000, 10)
    lowlev = level(S, f, 30, 110)
    ref = np.percentile(lowlev, 98) + 1e-9
    punch = level(S5, f5, 170, 300)
    mid = level(S5, f5, 1500, 6000)
    mref = np.percentile(mid, 99.5) + 1e-9

    return dict(S5=S5, f5=f5, low=low, click=click, lowlev=lowlev, ref=ref, punch=punch, mid=mid, mref=mref,
                bpm=tempo(low / (low.max() + 1e-9) + click / (click.max() + 1e-9)))


def analyze(x, thr=0.25, rise_db=4, noise=0.15, explosion=True):
    return detect(features(x), thr, rise_db, noise, explosion)


def detect(F, thr=0.25, rise_db=4, noise=0.15, explosion=True):
    S5, f5, low, click, lowlev, ref, punch, mid, mref, bpm = (
        F[k] for k in "S5 f5 low click lowlev ref punch mid mref bpm".split())

    # snare: el ruido medio sigue vivo 30-80 ms despues (un hi-hat ya se apago)
    snares = []
    for i in peaks(click, thr, 8):
        if i + 9 > len(mid):
            continue
        after, prev = mid[i + 3:i + 8].mean(), mid[max(0, i - 5):max(1, i - 2)].mean()
        rise = (after - prev) / mref
        # en mezclas saturadas sobresale poco: cuenta mas la subida relativa (6 dB)
        if rise > 0.12 and after > 2 * prev and noisiness(S5, f5, i) > noise:
            snares.append((i, rise))

    events = []
    last_low = -1e9
    for i in peaks(low, thr, 9):
        peak = lowlev[i:i + 8].max()
        if peak < 0.25 * ref or i + 18 > len(lowlev):
            continue
        sustained = lowlev[i + 12:i + 18].mean() > 0.35 * peak
        attack = float((punch[max(0, i - 2):i + 4].max()
                        - punch[max(0, i - 5):max(1, i - 2)].mean()) / peak)
        punchy = attack > 0.14
        if not sustained and not punchy:
            continue
        # un 808 nuevo tiene que subir rise_db (sensibilidad); si no, es el bajo que ya sonaba
        before = lowlev[max(0, i - 6):max(1, i - 2)].min()
        if not punchy and peak < 10 ** (rise_db / 20) * before:
            continue
        kind = "drop" if sustained and punchy else "808" if sustained else "kick"
        ev = {"t": round(i / FPS, 3), "tipo": kind,
              "fuerza": round(float(min(1, peak / ref)), 2), "pegada": round(attack, 2)}
        if kind == "drop" and i - last_low > 8 * 60 * FPS / bpm:
            ev["entrada"] = True
        last_low = i
        events.append(ev)
    if explosion:
        events = explosions(events, bpm)

    # golpes suaves (intros filtradas): poco grave, pero ataque muy claro
    taken = [e["t"] * FPS for e in events] + [i for i, _ in snares]
    for i in peaks(low, 0.15, 9):
        if i + 18 > len(lowlev) or any(abs(i - j) < 9 for j in taken):
            continue
        peak = lowlev[i:i + 8].max()
        before = lowlev[max(0, i - 6):max(1, i - 2)].min()
        hit = punch[max(0, i - 2):i + 4].max() - punch[max(0, i - 5):max(1, i - 2)].mean()
        if peak > 0.05 * ref and hit > 0.15 * peak and (i < 6 or peak > 1.8 * before):
            events.append({"t": round(i / FPS, 3), "tipo": "kick", "suave": True,
                           "fuerza": round(float(min(1, peak / ref)), 2)})
    events += [{"t": round(i / FPS, 3), "tipo": "snare",
                "fuerza": round(float(min(1, r)), 2)} for i, r in snares]
    return {"bpm": bpm, "golpes": sorted(events, key=lambda e: e["t"])}


def waveform(x, rate=400):
    """Picos de grave, medio y agudo (0-99), por tramos para no gastar memoria en canciones largas."""
    q, bands = SR // rate, []
    n = len(x) // q * q
    block, pad = 20 * SR // q * q, SR // 2
    for lo, hi in ((20, 160), (160, 2000), (2000, 18000)):
        parts = []
        for i in range(0, n, block):
            a, b = max(0, i - pad), min(len(x), i + block + pad)
            f = np.fft.rfftfreq(b - a, 1 / SR)
            y = np.fft.irfft(np.fft.rfft(x[a:b]) * ((f >= lo) & (f < hi)), b - a)
            parts.append(np.abs(y[i - a:min(i + block, n) - a]).reshape(-1, q).max(1))
        bands.append(np.concatenate(parts))
    hold = lambda b, k: np.max([np.r_[np.zeros(j), b[:len(b) - j]] for j in range(k)], 0)
    bands = [hold(bands[0], 8), hold(bands[1], 3), bands[2]]
    top = [np.percentile(b, p) + 1e-6 for b, p in zip(bands, (99.7, 99.8, 99.8))]
    return [np.minimum(99, b / t * 99).astype(int).tolist() for b, t in zip(bands, top)]


def panel_data(x, name):
    """Todo lo que necesita el panel. Cada marca lleva el nivel de sensibilidad (1-5) en que aparece."""
    F = features(x)
    bpm = F["bpm"]
    near = lambda t, L: any(abs(t - u) < .045 for u in L)
    marks = [dict(t=e["t"], end=e["fin"], k="x", n=1) for e in detect(F)["golpes"] if e.get("explosion")]
    zones, seen = [(m["t"], m["end"]) for m in marks], [m["t"] for m in marks]
    for lvl, db in ((1, 9), (2, 6), (3, 4), (4, 3), (5, 2)):
        for on in (True, False):
            for e in detect(F, rise_db=db, thr=.25 if lvl < 5 else .15, explosion=on)["golpes"]:
                if e["tipo"] == "snare" or e.get("suave") or near(e["t"], seen):
                    continue
                seen.append(e["t"])
                inside = any(a < e["t"] <= b + .02 for a, b in zones)
                marks.append(dict(t=e["t"], k="g", n=lvl, **({"ex": 1} if inside else {})))
    snares = []
    for lvl, q in ((1, .4), (2, .25), (3, .15), (4, .08), (5, .0)):
        for e in detect(F, noise=q)["golpes"]:
            if e["tipo"] == "snare" and not near(e["t"], snares):
                snares.append(e["t"])
                marks.append(dict(t=e["t"], k="s", n=lvl))
    # la rejilla se alinea para que los golpes caigan en semicorcheas
    g = np.array([m["t"] for m in marks if m["k"] == "g" and m["n"] <= 3 and not m.get("ex")])
    b = 60 / bpm
    miss = lambda p: np.minimum((g - p) % (b / 4), b / 4 - (g - p) % (b / 4)).mean()
    phase = min(np.arange(0, b / 4, .005), key=miss) if len(g) else 0
    # de las 4 semicorcheas, el pulso es la que lleva los snares (y luego mas golpes)
    sn = np.array([m["t"] for m in marks if m["k"] == "s" and m["n"] <= 3])
    on = lambda T, p: int((np.abs((T - p + b / 2) % b - b / 2) < .04).sum())
    phase = max((phase + i * b / 4 for i in range(4)), key=lambda p: on(g, p) + 3 * on(sn, p))
    return dict(name=name, dur=len(x) / SR, bpm=bpm, phase=round(float(phase), 3), rate=SR / (SR // 400),
                bands=waveform(x), marks=sorted(marks, key=lambda m: m["t"]))


def main(argv):
    if len(argv) != 3:
        print("Usage: analyzer.py song output.json", file=sys.stderr)
        return 2
    try:
        d = panel_data(load(argv[1]), os.path.splitext(os.path.basename(argv[1]))[0])
    except (AudioError, MemoryError) as e:
        print(json.dumps({"error": str(e) or "There isn't enough memory for this song."}))
        return 1
    with open(argv[2], "w", encoding="utf-8") as fh:
        json.dump(d, fh, allow_nan=False)
    print(json.dumps({"ok": True, "bpm": d["bpm"], "markers": len(d["marks"])}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
