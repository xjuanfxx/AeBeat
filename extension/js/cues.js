/* Marcadores que ya vienen dentro de un WAV: FL Studio, Edison y otros DAW los guardan ahi al exportar.
   read(bytes) -> {app, tempo, points: [{t, name, len}]}, o null si no trae. Ningun tamano del archivo se usa sin comprobarlo.
   place(found, song) reparte los puntos en carriles y dice que tempo usar. */
(function (root) {
  'use strict';
  const MAX = 20000;
  function read(raw) {
    const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), id = i => String.fromCharCode(raw[i], raw[i + 1], raw[i + 2], raw[i + 3]);
    if (raw.length < 12 || id(0) !== 'RIFF' || id(8) !== 'WAVE') return null;
    const text = (a, b) => { let s = ''; for (let i = a; i < b && i < a + 200 && raw[i]; i++) s += String.fromCharCode(raw[i]); return s.trim(); };
    const cues = new Map(), names = new Map(), lens = new Map(); let rate = 0, tempo = 0, app = '';
    // recorre bloques entre a y b; un tamano que se pasa del final se recorta
    const walk = (a, b, f) => { for (let i = a; i + 8 <= b;) { const n = v.getUint32(i + 4, true); f(id(i), i + 8, Math.min(b, i + 8 + n)); i += 8 + n + (n & 1); } };
    walk(12, raw.length, (k, a, b) => {
      if (k === 'fmt ' && b - a >= 16) rate = v.getUint32(a + 4, true);
      else if (k === 'acid' && b - a >= 24) tempo = v.getFloat32(a + 20, true);
      else if (k === 'cue ' && b - a >= 4) {
        for (let i = 0, n = Math.min(MAX, v.getUint32(a, true)), p = a + 4; i < n && p + 24 <= b; i++, p += 24) cues.set(v.getUint32(p, true), v.getUint32(p + 20, true) || v.getUint32(p + 4, true));
      } else if (k === 'LIST' && b - a >= 4) {
        const kind = id(a);
        if (kind === 'adtl') walk(a + 4, b, (q, c, d) => { if (d - c < 4) return; const at = v.getUint32(c, true); if (q === 'labl') names.set(at, text(c + 4, d)); else if (q === 'ltxt' && d - c >= 8) lens.set(at, v.getUint32(c + 4, true)); });
        else if (kind === 'INFO') walk(a + 4, b, (q, c, d) => { if (q === 'ISFT') app = text(c, d); });
      }
    });
    if (!(rate >= 3000 && rate <= 768000)) return null;
    const points = []; for (const [i, at] of cues) points.push({ t: at / rate, name: names.get(i) || '', len: (lens.get(i) || 0) / rate });
    points.sort((p, q) => p.t - q.t);
    if (!points.length || points.length === 1 && points[0].t < .001 && !points[0].name) return null; // Edison marca siempre el inicio
    return { app: /^(FL Studio|Edison|Fruity)/i.test(app) ? 'FL Studio' : 'File', tempo: tempo >= 30 && tempo <= 400 ? tempo : 0, points };
  }

  function lane(name) {
    const s = name.toLowerCase();
    return /snare|clap|caja|tarola/.test(s) ? 's' : /impact|explosi|boom|\bfx\b/.test(s) ? 'x' : /hit|kick|808|drop|bass|bombo|golpe/.test(s) ? 'g' : '';
  }
  function place(found, song) {
    const auto = k => song.marks.filter(m => m.k === k), all = { g: auto('g'), s: auto('s'), x: auto('x') }, dur = song.dur;
    const best = (k, t, d) => all[k].reduce((b, m) => Math.abs(m.t - t) < d && (!b || Math.abs(m.t - t) < Math.abs(b.t - t)) ? m : b, null);
    /* FL guarda las banderitas sin largo ("Auto #2" si no se nombran), y las notas y clips con largo y el nombre de su canal.
       Un clip largo es un pedazo de la cancion, no un golpe, y si hay banderitas mandan ellas: de los clips solo cuentan los que dicen que son */
    const flags = found.points.some(p => !p.len), LONG = 2.5, marks = [], used = [];
    const points = found.points.filter(p => p.t >= 0 && p.t < dur).map(p => ({ t: p.t, len: p.len, k: lane(p.name) })).filter(p => !p.len || (p.k ? p.k === 'x' || p.len <= LONG : !flags && p.len <= LONG));
    for (const p of points) {
      // una nota y una banderita en el mismo sitio son el mismo golpe: se queda la que dice que es
      if (!p.k && (points.some(q => q.k && Math.abs(q.t - p.t) < .008) || used.length && p.t - used[used.length - 1] < .008)) continue;
      let k = p.k; const x = best('x', p.t, .06); if (!k) used.push(p.t);
      // sin nombre decide el sonido: el analizador ya dijo que se oye ahi
      if (!k) { const g = best('g', p.t, .045), s = best('s', p.t, .045); k = x ? 'x' : s && (!g || s.n < g.n) ? 's' : 'g'; }
      const m = { t: Math.round(p.t * 1000) / 1000, k, n: 1 };
      if (k === 'x') m.end = Math.min(dur, x ? Math.max(x.end, p.t + .1) : p.len > .1 ? p.t + Math.min(p.len, 3) : p.t + 1); // un clip suele durar mas que su sonido
      if (!marks.some(q => q.k === k && q.t === m.t)) marks.push(m);
    }
    if (!marks.length) return null;
    // el tempo del proyecto solo vale si coincide con la cancion: mucha gente la mete sin cambiar el que viene por defecto
    let bpm = song.bpm, phase = song.phase;
    if (found.tempo && [.5, 1, 2].some(q => Math.abs(found.tempo * q / song.bpm - 1) < .01)) {
      bpm = Math.round(found.tempo * 100) / 100; const b = 60 / bpm, d = ((phase % b) + b) % b; if (Math.min(d, b - d) < .04) phase = 0; // el compas 1 de FL es el inicio del archivo
    }
    return { app: found.app, marks, bpm, phase };
  }
  root.Cues = { read, place };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Cues;
})(typeof self !== 'undefined' ? self : globalThis);
