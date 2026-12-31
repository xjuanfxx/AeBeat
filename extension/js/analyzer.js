/* Detecta golpes, snares, explosiones y BPM. Trabaja sobre audio mono a 44100 Hz (Float32Array).
   Corre en un Worker para no congelar el panel; tambien se puede llamar directo. */
(function (root) {
  'use strict';
  const SR = 44100, HOP = 441, FPS = 100, TOP_HZ = 6000, MAX_SECONDS = 15 * 60;

  /* ---- utilidades numericas ---- */
  function makeFFT(n) {
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    for (let i = 0; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
    return function (re, im) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let size = 2; size <= n; size *= 2) {
        const half = size / 2, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half, a = re[l] * cos[k] + im[l] * sin[k], b = im[l] * cos[k] - re[l] * sin[k];
          re[l] = re[j] - a; im[l] = im[j] - b; re[j] += a; im[j] += b;
        }
      }
    };
  }
  /* percentil con interpolacion lineal, sin ordenar todo (quickselect) */
  function percentile(src, p) {
    const n = src.length; if (!n) return 0;
    const a = Float32Array.from(src), at = (n - 1) * p / 100, k = Math.floor(at);
    let l = 0, r = n - 1;
    while (l < r) {
      const v = a[(l + r) >> 1]; let i = l, j = r;
      while (i <= j) { while (a[i] < v) i++; while (a[j] > v) j--; if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
      if (k <= j) r = j; else if (k >= i) l = i; else break;
    }
    if (k + 1 >= n) return a[k];
    let next = Infinity; for (let i = k + 1; i < n; i++) if (a[i] < next) next = a[i];
    return a[k] + (next - a[k]) * (at - k);
  }
  const mean = (a, i, j) => { i = Math.max(0, i); j = Math.min(a.length, j); let s = 0; for (let k = i; k < j; k++) s += a[k]; return s / (j - i); };
  const most = (a, i, j) => { i = Math.max(0, i); j = Math.min(a.length, j); let m = -Infinity; for (let k = i; k < j; k++) if (a[k] > m) m = a[k]; return m; };
  const least = (a, i, j) => { i = Math.max(0, i); j = Math.min(a.length, j); let m = Infinity; for (let k = i; k < j; k++) if (a[k] < m) m = a[k]; return m; };
  const mod = (a, b) => ((a % b) + b) % b, r3 = v => Math.round(v * 1000) / 1000, clip = (i, n) => i < 0 ? 0 : i > n ? n : i;

  /* ---- espectro ---- */
  function stft(x, n) {
    const bins = Math.ceil(TOP_HZ * n / SR), count = Math.floor((x.length + n / 2 + n - n) / HOP), S = new Float32Array(Math.max(0, count) * bins);
    const w = new Float64Array(n), re = new Float64Array(n), im = new Float64Array(n), fft = makeFFT(n), pad = n / 2;
    for (let i = 0; i < n; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1));
    // dos cuadros reales por cada transformada compleja
    for (let f = 0; f < count; f += 2) {
      const a = f * HOP - pad, b = a + HOP, two = f + 1 < count;
      for (let i = 0; i < n; i++) { re[i] = (x[a + i] || 0) * w[i]; im[i] = two ? (x[b + i] || 0) * w[i] : 0; }
      fft(re, im);
      for (let k = 0; k < bins; k++) {
        const m = (n - k) % n, ar = (re[k] + re[m]) / 2, ai = (im[k] - im[m]) / 2, br = (im[k] + im[m]) / 2, bi = (re[m] - re[k]) / 2;
        S[f * bins + k] = Math.sqrt(ar * ar + ai * ai); if (two) S[(f + 1) * bins + k] = Math.sqrt(br * br + bi * bi);
      }
    }
    return { S, bins, count, hz: SR / n };
  }
  const range = (T, lo, hi) => [Math.ceil(lo / T.hz), Math.min(T.bins, Math.ceil(hi / T.hz))];
  /* subida de energia por banda, en log, contra 30 ms antes */
  function flux(T, lo, hi, comp) {
    const [a, b] = range(T, lo, hi), w = b - a, L = new Float32Array(T.count * w);
    for (let i = 0; i < T.count; i++) L.set(T.S.subarray(i * T.bins + a, i * T.bins + b), i * w);
    const top = percentile(L, 99.5) + 1e-9, d = new Float64Array(T.count);
    for (let i = 0; i < L.length; i++) L[i] = Math.log1p(comp * L[i] / top);
    for (let i = 3; i < T.count; i++) { let s = 0; for (let k = 0; k < w; k++) { const v = L[i * w + k] - L[(i - 3) * w + k]; if (v > 0) s += v; } d[i] = s / w; }
    return d;
  }
  function level(T, lo, hi) {
    const [a, b] = range(T, lo, hi), o = new Float32Array(T.count);
    for (let i = 0; i < T.count; i++) { let s = 0; for (let k = i * T.bins + a; k < i * T.bins + b; k++) s += T.S[k] * T.S[k]; o[i] = Math.sqrt(s); }
    return o;
  }
  function peaks(d, thr, gap) {
    const min = thr * (percentile(d, 99) + 1e-9), kept = [];
    for (let i = 1; i < d.length - 1; i++) {
      if (d[i] < min || d[i] < d[i - 1] || d[i] <= d[i + 1]) continue;
      const last = kept.length - 1;
      if (last >= 0 && i - kept[last] < gap) { if (d[i] > d[kept[last]]) kept[last] = i; } else kept.push(i);
    }
    return kept;
  }
  /* 1 = ruido (snare, clap), 0 = nota. Mira solo lo que se agrega en el golpe */
  function noisiness(T, i) {
    const [a, b] = range(T, 1500, 6000), P = new Float64Array(b - a);
    const avg = (k, f0, f1) => { f1 = Math.min(f1, T.count); let s = 0; for (let f = f0; f < f1; f++) { const v = T.S[f * T.bins + k]; s += v * v; } return s / (f1 - f0); };
    let top = 0; for (let k = a; k < b; k++) { P[k - a] = Math.max(0, avg(k, i + 2, i + 8) - avg(k, Math.max(0, i - 5), Math.max(1, i - 2))); if (P[k - a] > top) top = P[k - a]; }
    let lg = 0, s = 0; for (const v of P) { const q = v + 1e-6 * top + 1e-12; lg += Math.log(q); s += q; }
    return Math.exp(lg / P.length) / (s / P.length);
  }
  function tempo(env) {
    const n = env.length; if (n < 100) return 120;
    let size = 2; while (size < 2 * n) size *= 2;
    const re = new Float64Array(size), im = new Float64Array(size), fft = makeFFT(size), m = mean(env, 0, n);
    for (let i = 0; i < n; i++) re[i] = env[i] - m;
    fft(re, im); for (let i = 0; i < size; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; } fft(re, im);
    const ac = i => re[i] / size / (n - i + 1); let best = -1e9, bpm = 120;
    for (let j = 0; j < 1100; j++) {
      const v = 70 + j * .1, lag = 60 * FPS / v; let s = 0, c = 0;
      for (let k = 1; k <= 16; k++) { const q = k * lag; if (q >= n - 1) break; const i = Math.floor(q); s += ac(i) + (ac(i + 1) - ac(i)) * (q - i); c++; }
      if (!c) continue; s = s / c * Math.exp(-.5 * (Math.log2(v / 125) / .7) ** 2);
      if (s > best) { best = s; bpm = v; }
    }
    return Math.round(bpm * 10) / 10;
  }

  /* ---- deteccion ---- */
  function features(x) {
    let T = stft(x, 2048); const low = flux(T, 30, 130, 10), click = flux(T, 1500, 6000, 10), lowlev = level(T, 30, 110); T = null;
    const T5 = stft(x, 1024), punch = level(T5, 170, 300), mid = level(T5, 1500, 6000), a = most(low, 0, low.length) + 1e-9, b = most(click, 0, click.length) + 1e-9;
    const f = { T5, low, click, lowlev, punch, mid, ref: percentile(lowlev, 98) + 1e-9, mref: percentile(mid, 99.5) + 1e-9, bpm: tempo(low.map((v, i) => v / a + click[i] / b)), snares: [] };
    for (const i of peaks(click, .25, 8)) { // el ruido de un snare sigue vivo 30-80 ms despues; un hi-hat ya se apago
      if (i + 9 > mid.length) continue;
      const after = mean(mid, i + 3, i + 8), prev = mean(mid, Math.max(0, i - 5), Math.max(1, i - 2)), rise = (after - prev) / f.mref;
      if (rise > .12 && after > 2 * prev) f.snares.push({ i, q: noisiness(T5, i) });
    }
    f.T5 = null; return f;
  }
  /* golpes graves con cierta sensibilidad: rise = subida minima en dB de un 808 sin ataque */
  function lows(F, thr, rise, explosion) {
    const { lowlev, punch, ref } = F, ev = [];
    for (const i of peaks(F.low, thr, 9)) {
      const peak = most(lowlev, i, i + 8); if (peak < .25 * ref || i + 18 > lowlev.length) continue;
      const long = mean(lowlev, i + 12, i + 18) > .35 * peak, attack = (most(punch, i - 2, i + 4) - mean(punch, Math.max(0, i - 5), Math.max(1, i - 2))) / peak, sharp = attack > .14;
      if (!long && !sharp) continue;
      if (!sharp && peak < Math.pow(10, rise / 20) * least(lowlev, Math.max(0, i - 6), Math.max(1, i - 2))) continue;
      ev.push({ t: i / FPS, a: Math.round(attack * 100) / 100 });
    }
    return explosion ? impacts(ev, F.bpm) : ev;
  }
  /* una explosion tiembla: rafaga de golpes debiles a intervalos irregulares. Queda el impacto y los golpes claros a ritmo */
  function impacts(ev, bpm) {
    if (ev.length < 4) return ev;
    const T = ev.map(e => e.t), s16 = 15 / bpm; let c = 0, s = 0;
    for (const t of T) { c += Math.cos(2 * Math.PI * t / s16); s += Math.sin(2 * Math.PI * t / s16); }
    const phase = Math.atan2(s, c) / (2 * Math.PI) * s16, off = T.map(t => Math.abs(mod(t - phase + s16 / 2, s16) - s16 / 2)), weak = ev.map(e => e.a < .3), keep = ev.map(() => true);
    for (let a = 0, b; a < T.length; a = b + 1) {
      b = a; while (b + 1 < T.length && T[b + 1] - T[b] < .32) b++;
      const runs = [];
      for (let j = a + 1, k; j <= b; j = k + 1) {
        k = j; while (k <= b && weak[k]) k++;
        if (k > j) {
          const g = []; for (let q = j; q < k; q++) g.push(T[q] - T[q - 1]);
          const m = mean(g, 0, g.length), sd = Math.sqrt(g.reduce((v, q) => v + (q - m) ** 2, 0) / g.length), odd = g.length > 1 && sd / m > .12;
          if (k - j >= 3 && odd || k - j == 2 && off[j] > .03 && off[j + 1] > .03) runs.push([j, k - 1]);
        }
      }
      if (runs.length) {
        const first = runs[0][0] - 1, last = runs[runs.length - 1][1];
        for (let j = first + 1; j <= last; j++) keep[j] = !weak[j] && off[j] < .025;
        ev[first].end = T[last];
      }
    }
    return ev.filter((_, i) => keep[i]);
  }

  /* picos de grave, medio y agudo (0-99) para dibujar la onda */
  function waveform(x) {
    const q = 110, n = Math.floor(x.length / q) * q, N = 1 << 20, pad = q * 200, block = Math.floor((N - 2 * pad) / q) * q, fft = makeFFT(N), hz = SR / N;
    const cuts = [[20, 160], [160, 2000], [2000, 18000]], out = cuts.map(() => new Float32Array(n / q)), re = new Float64Array(N), im = new Float64Array(N), R = new Float64Array(N), I = new Float64Array(N);
    for (let a = 0; a < n; a += block) {
      im.fill(0); for (let i = 0; i < N; i++) re[i] = x[a - pad + i] || 0; fft(re, im);
      // dos bandas por transformada: una en la parte real y otra en la imaginaria
      for (const set of [[0, 1], [2]]) {
        R.fill(0); I.fill(0);
        set.forEach((b, z) => { for (let k = Math.ceil(cuts[b][0] / hz); k < cuts[b][1] / hz; k++) for (const j of [k, N - k]) if (z) { R[j] -= im[j]; I[j] += re[j]; } else { R[j] += re[j]; I[j] += im[j]; } });
        for (let i = 0; i < N; i++) I[i] = -I[i]; fft(R, I); // inversa por conjugado
        set.forEach((b, z) => { const s = z ? I : R; for (let c = a; c < Math.min(n, a + block); c += q) { let m = 0; for (let i = c - a + pad, e = i + q; i < e; i++) { const v = Math.abs(s[i]); if (v > m) m = v; } out[b][c / q] = m / N; } });
      }
    }
    const hold = (b, k) => b.map((_, i) => most(b, i - k + 1, i + 1));
    return [hold(out[0], 8), hold(out[1], 3), out[2]].map((b, i) => { const top = percentile(b, i ? 99.8 : 99.7) + 1e-6; return Array.from(b, v => Math.min(99, Math.floor(v / top * 99))); });
  }

  /* La deteccion dice que hay un golpe; aqui se busca donde empieza: el punto con mas contraste entre lo que suena
     justo despues y justo antes. Los filtros solo miran hacia atras: uno simetrico subiria antes del golpe */
  const CELL = 55;
  function energy(x) {
    const n = Math.floor(x.length / CELL), out = [0, 1, 2].map(() => new Float64Array(n + 1)), k = hz => 1 - Math.exp(-2 * Math.PI * hz / SR), kl = k(200), kh = k(2000);
    let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < n; i++) {
      let l = 0, m = 0, h = 0;
      for (let j = i * CELL, e = j + CELL; j < e; j++) { const v = x[j]; a += kl * (v - a); b += kl * (a - b); c += kh * (v - c); d += kh * (c - d); const q = d - a, z = v - c; l += b * b; m += q * q; h += z * z; }
      out[0][i + 1] = out[0][i] + l; out[1][i + 1] = out[1][i] + m; out[2][i + 1] = out[2][i] + h;
    }
    return out;
  }
  function starts(E, weights) {
    const n = E[0].length - 1, N = 12, power = (c, i) => c[clip(i + N, n)] - c[clip(i, n)];
    const floor = E.map(c => { const p = new Float32Array(Math.ceil(n / N)); for (let i = 0; i < p.length; i++) p[i] = power(c, i * N); return .003 * percentile(p, 99) + 1e-12; });
    return t => {
      const mid = Math.round(t * SR / CELL); let best = -Infinity, at = mid;
      for (let i = Math.max(0, mid - 40); i <= mid + 6; i++) {
        let v = 0; for (let b = 0; b < 3; b++) if (weights[b]) v += weights[b] * Math.max(0, Math.log((power(E[b], i) + floor[b]) / (power(E[b], i - N) + floor[b])));
        v -= .5 * (((i - mid) * CELL / SR + .015) / .018) ** 2; // la deteccion llega unos 15 ms tarde: lejos de ahi seria otro sonido
        if (v > best) { best = v; at = i; }
      }
      return best > .3 ? at * CELL / SR : t;
    };
  }

  /* Un 808 que vuelve a sonar encima de otro casi no sube el volumen, pero corta la onda y la empieza de nuevo.
     Una nota que solo se apaga o cambia de tono se puede predecir con sus ultimos 70 ms; un corte, no.
     err = cuanto fallo la prediccion, floor = cuanto falla alrededor (alto donde todo es ruido) */
  function restarts(x) {
    const Q = 42, R = SR / Q, P = 6, B = 70, F = 14, H = 2, W = 20, n = Math.floor(x.length / Q), y = new Float64Array(n), k = 1 - Math.exp(-2 * Math.PI * 170 / SR);
    let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < n; i++) { for (let j = i * Q; j < i * Q + Q; j++) { a += k * (x[j] - a); b += k * (a - b); c += k * (b - c); d += k * (c - d); } y[i] = d; }
    const m = Math.floor(n / H), err = new Float64Array(m), loud = new Float64Array(m), A = Array.from({ length: P }, () => new Float64Array(P + 1)), w = new Float64Array(P), z = new Float64Array(P + F);
    for (let f = Math.ceil(B / H); f * H + F < n; f++) {
      const t = f * H; let after = 0, before = 0, miss = 0;
      for (let i = 0; i < F; i++) { after += y[t + i] ** 2; before += y[t - 1 - i] ** 2; }
      loud[f] = Math.sqrt(after / F);
      let sum = 0; for (const v of A) v.fill(0);
      for (let i = t - B + P; i < t; i++) { sum += y[i] * y[i]; for (let p = 0; p < P; p++) { const u = y[i - 1 - p]; for (let q = p; q < P; q++) A[p][q] += u * y[i - 1 - q]; A[p][P] += u * y[i]; } }
      for (let p = 0; p < P; p++) { for (let q = 0; q < p; q++) A[p][q] = A[q][p]; }
      for (let p = 0; p < P; p++) A[p][p] += 1e-4 * sum + 1e-12;
      for (let p = 0; p < P; p++) for (let i = p + 1; i < P; i++) { const g = A[i][p] / A[p][p]; for (let q = p; q <= P; q++) A[i][q] -= g * A[p][q]; }
      for (let p = P - 1; p >= 0; p--) { let v = A[p][P]; for (let q = p + 1; q < P; q++) v -= A[p][q] * w[q]; w[p] = v / A[p][p]; }
      for (let i = 0; i < P; i++) z[i] = y[t - P + i];
      for (let i = 0; i < F; i++) { let v = 0; for (let p = 0; p < P; p++) v += w[p] * z[P + i - 1 - p]; z[P + i] = v; miss += (y[t + i] - v) ** 2; }
      err[f] = miss / (Math.max(after, before) + 1e-9);
    }
    const min = .25 * percentile(loud, 98), out = [];
    for (let i = 0; i < m; i++) {
      if (err[i] < 1 || loud[i] < min || err[i] < most(err, i - W, i + W + 1)) continue;
      const near = []; for (let j = Math.max(0, i - 50); j <= Math.min(m - 1, i + 50); j++) if (Math.abs(j - i) > 12) near.push(err[j]);
      out.push({ t: i * H / R, err: err[i], floor: percentile(near, 50) });
    }
    return out;
  }

  /* todo lo que necesita el panel. n = nivel de sensibilidad (1-5) en que aparece cada marca */
  function analyze(x, name) {
    if (x.length < SR) throw new Error('The audio is shorter than one second.');
    if (x.length > MAX_SECONDS * SR) throw new Error('The song is longer than 15 minutes.');
    let top = 0; for (let i = 0; i < x.length; i++) { if (!(x[i] >= -8 && x[i] <= 8)) x[i] = 0; const v = Math.abs(x[i]); if (v > top) top = v; }
    if (top < 1e-4) throw new Error('The audio is silent.');
    const F = features(x), bpm = F.bpm, near = (t, L) => L.some(u => Math.abs(t - u) < .045);
    const marks = lows(F, .25, 4, true).filter(e => e.end).map(e => ({ t: e.t, end: e.end, k: 'x', n: 1 })), zones = marks.map(m => [m.t, m.end]), seen = marks.map(m => m.t);
    [9, 6, 4, 3, 2].forEach((db, i) => { for (const on of [true, false]) for (const e of lows(F, i < 4 ? .25 : .15, db, on)) {
      if (near(e.t, seen)) continue; seen.push(e.t); const m = { t: e.t, k: 'g', n: i + 1 }; if (zones.some(z => z[0] < e.t && e.t <= z[1] + .02)) m.ex = 1; marks.push(m); } });
    const cuts = restarts(x), hits = marks.filter(m => m.k == 'g');
    for (const c of cuts) { // la deteccion llega hasta 40 ms antes o despues que el corte
      if (c.floor >= .12 || c.err < 1.5) continue;
      const n = c.err >= 2 ? 2 : 3, m = hits.find(h => Math.abs(h.t - c.t) < .045);
      if (m) m.n = Math.min(m.n, n); else if (!near(c.t, seen)) { seen.push(c.t); const h = { t: c.t, k: 'g', n }; if (zones.some(z => z[0] < c.t && c.t <= z[1] + .02)) h.ex = 1; marks.push(h); }
    }
    const sn = []; [.4, .25, .15, .08, 0].forEach((q, i) => { for (const e of F.snares) if (e.q > q && !near(e.i / FPS, sn)) { sn.push(e.i / FPS); marks.push({ t: e.i / FPS, k: 's', n: i + 1 }); } });
    const E = energy(x), low = starts(E, [1, 1, .4]), high = starts(E, [0, .7, 1]); for (const m of marks) m.t = r3((m.k == 's' ? high : low)(m.t));
    // la rejilla: que los golpes caigan en semicorchea, y el pulso donde estan los snares
    const g = marks.filter(m => m.k == 'g' && m.n <= 3 && !m.ex).map(m => m.t), s = marks.filter(m => m.k == 's' && m.n <= 3).map(m => m.t), b = 60 / bpm, q = b / 4;
    let phase = 0, best = Infinity;
    if (g.length) for (let i = 0; i * .001 < q; i++) { let v = 0; for (const t of g) { const d = mod(t - i * .001, q); v += Math.min(d, q - d); } if (v < best - 1e-9) { best = v; phase = i * .001; } }
    // dentro de una explosion, un corte fuerte y a ritmo es un golpe de verdad
    for (const c of cuts) if (c.err >= 3) {
      const t = r3(low(c.t)), d = mod(t - phase, q); if (Math.min(d, q - d) > .02) continue;
      const m = marks.find(h => h.ex && Math.abs(h.t - t) < .045);
      if (m) { delete m.ex; m.n = Math.min(m.n, 2); m.t = t; } else if (zones.some(z => z[0] + .05 < t && t <= z[1]) && !marks.some(h => h.k != 's' && Math.abs(h.t - t) < .045)) marks.push({ t, k: 'g', n: 2 });
    }
    const on = (L, p) => L.filter(t => Math.abs(mod(t - p + b / 2, b) - b / 2) < .04).length; let start = phase, score = -1;
    for (let i = 0; i < 4; i++) { const p = phase + i * q, v = on(g, p) + 3 * on(s, p); if (v > score) { score = v; start = p; } }
    if (b - start < .015) start -= b; // el primer pulso cae un pelo antes del 0: sigue siendo el primero
    return { name, dur: x.length / SR, bpm, phase: r3(start), rate: SR / 110, bands: waveform(x), marks: marks.sort((a, b) => a.t - b.t) };
  }
  const API = { analyze, SR, MAX_SECONDS };
  root.Analyzer = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined' && typeof root.postMessage === 'function' && typeof process === 'undefined')
    root.onmessage = e => { try { root.postMessage({ song: analyze(e.data.x, e.data.name) }); } catch (err) { root.postMessage({ error: String(err && err.message || err) }); } };
})(typeof self !== 'undefined' ? self : globalThis);
