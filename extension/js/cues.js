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
    /* Lo que marco la persona se copia tal cual: el sonido no quita, no agrega ni cambia de carril nada.
       FL guarda las banderitas sin largo ("Auto #2" si no se nombran), y los clips y notas con largo y el nombre de su canal:
       si hay banderitas solo cuentan ellas; si no, las notas, pero no un clip largo, que es un pedazo de la cancion */
    const dur = song.dur, LONG = 2.5, marks = [], seen = new Set(), flags = found.app === 'FL Studio' && found.points.some(p => !p.len);
    for (const p of found.points) {
      const k = lane(p.name) || 'g', t = Math.round(p.t * 1000) / 1000;
      if (!(p.t >= 0 && t < dur) || p.len && (flags || k !== 'x' && p.len > LONG) || seen.has(k + t)) continue;
      const m = { t, k, n: 1 }; seen.add(k + t); if (k === 'x') m.end = Math.min(dur, t + (p.len > .1 ? Math.min(p.len, 3) : 1)); // un clip suele durar mas que su sonido
      marks.push(m);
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
