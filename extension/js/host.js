/* Puente con After Effects o Cinema 4D: pide la cancion, la decodifica, la analiza y manda los marcadores. */
(function () {
  'use strict';
  const cep = window.__adobe_cep__, c4d = !cep && /[?&]host=c4d\b/.test(location.search), MAX_BYTES = 500 * 1024 * 1024;
  const need = m => window.cep_node ? window.cep_node.require(m) : window.require(m);

  /* En Cinema 4D la pagina la sirve el propio plugin, y solo le habla a el */
  async function web(fn, arg) {
    let r, old = false; try { r = await fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(arg || {}) }); old = r.status === 404; if (!r.ok) throw 0; r = await r.json(); }
    catch (_) { // el panel ya es nuevo, pero Cinema 4D sigue con el plugin que cargo al abrir
      if (old) throw new Error('AeBeat was updated. Save your scene and restart Cinema 4D to use this.');
      throw new Error("Cinema 4D didn't answer. Close the panel, open it again and retry."); }
    if (r.error) throw new Error(String(r.error)); return r;
  }
  async function read(s) {
    if (c4d) { const r = await fetch('audio'); if (!r.ok) throw new Error("The song's file couldn't be opened."); return new Uint8Array(await r.arrayBuffer()); }
    const fs = need('fs').promises; let size; try { size = (await fs.stat(s.path)).size; } catch (_) { throw new Error("The song's file couldn't be opened."); }
    if (size > MAX_BYTES) throw new Error('The file is larger than 500 MB. Use a WAV or MP3 with only the song.');
    return new Uint8Array(await fs.readFile(s.path));
  }
  /* Los datos viajan como texto JSON en ASCII puro: un nombre nunca puede convertirse en codigo */
  function call(fn, arg) {
    if (c4d) return web(fn, arg);
    const data = arg === undefined ? '' : JSON.stringify(arg).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    return new Promise((ok, bad) => {
      const timer = setTimeout(() => bad(new Error('After Effects is busy. Close any open dialog and try again.')), 60000);
      cep.evalScript(`$.global.AeBeat.${fn}(${data})`, r => {
        clearTimeout(timer); let j;
        try { j = JSON.parse(r); } catch (_) { return bad(new Error("After Effects didn't answer. Close the panel, open it again and retry.")); }
        j && j.error ? bad(new Error(String(j.error))) : ok(j);
      });
    });
  }
  function duration(url) {
    return new Promise((ok, bad) => {
      const a = new Audio(), end = f => { a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); f(); };
      a.preload = 'metadata'; a.onloadedmetadata = () => { const d = a.duration; end(() => ok(d)); }; a.onerror = () => end(() => bad(new Error('unreadable'))); a.src = url;
    });
  }
  function work(x, name) {
    const direct = () => new Promise((ok, bad) => setTimeout(() => { try { ok(window.Analyzer.analyze(x, name)); } catch (e) { bad(e); } }, 50));
    return new Promise((ok, bad) => {
      let w; try { w = new Worker('js/analyzer.js'); } catch (_) { return direct().then(ok, bad); }
      w.onmessage = e => { w.terminate(); e.data.error ? bad(new Error(e.data.error)) : ok(e.data.song); };
      w.onerror = e => { e.preventDefault(); w.terminate(); direct().then(ok, bad); };
      w.postMessage({ x, name });
    });
  }
  /* la onda tal cual suena, como la dibuja un DAW: el punto mas alto y el mas bajo de cada 16 muestras */
  function shape(x, sr) {
    const Q = 16, n = Math.ceil(x.length / Q), hi = new Int8Array(n), lo = new Int8Array(n); let top = 1e-6;
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > top) top = v; }
    for (let i = 0; i < n; i++) { let a = -1, b = 1; for (let j = i * Q, e = Math.min(x.length, j + Q); j < e; j++) { const v = x[j] / top; if (v > a) a = v; if (v < b) b = v; } hi[i] = Math.round(a * 127); lo[i] = Math.round(b * 127); }
    return { rate: sr / Q, hi, lo };
  }
  /* -> {song, url, comp, layer}. step(texto) avisa del avance */
  async function analyze(step) {
    step('Reading the song…');
    const s = await call('song');
    const unreadable = () => new Error("This format can't be read here. Use a WAV or MP3 of the song.");
    let raw = await read(s), cues = null; try { cues = window.Cues.read(raw); } catch (_) { } // sin marcadores legibles, se detecta como siempre
    try { raw = window.Aiff.toWav(raw) || raw; } catch (_) { throw unreadable(); }
    const url = URL.createObjectURL(new Blob([raw]));
    try {
      const d = await duration(url).catch(() => { throw unreadable(); });
      if (!(d <= window.Analyzer.MAX_SECONDS)) throw new Error('The song is longer than 15 minutes.');
      const b = await new OfflineAudioContext(1, 1, window.Analyzer.SR).decodeAudioData(raw.buffer).catch(() => { throw unreadable(); });
      const x = new Float32Array(b.length);
      for (let c = 0; c < b.numberOfChannels; c++) { const y = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += y[i] / b.numberOfChannels; }
      step('Finding hits, snares and tempo…');
      const song = await work(x, String(s.name).replace(/\.\w{2,4}$/, ''));
      song.shape = shape(x, window.Analyzer.SR);
      if (cues) song.cues = window.Cues.place(cues, song);
      return { song, url, comp: s.comp, layer: s.layer };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
  }
  /* sin esto, Delete o Espacio en el panel actuarian sobre el proyecto de After Effects */
  // cada sistema tiene sus propios codigos de tecla: espacio, borrar, retroceso, escape, flechas, H, S, I / Z, Y, A
  const MAC = /^Mac/.test(navigator.platform), mod = MAC ? 'metaKey' : 'ctrlKey';
  const plain = MAC ? [49, 117, 51, 53, 123, 124, 125, 126, 4, 1, 34] : [32, 46, 8, 27, 37, 38, 39, 40, 72, 83, 73], [Z, Y, A] = MAC ? [6, 16, 0] : [90, 89, 65];
  if (cep && cep.registerKeyEventsInterest) cep.registerKeyEventsInterest(JSON.stringify(
    plain.map(keyCode => ({ keyCode })).concat([{ keyCode: Z, [mod]: true }, { keyCode: Z, [mod]: true, shiftKey: true }, { keyCode: Y, [mod]: true }, { keyCode: A, [mod]: true }])));
  window.Host = cep ? { analyze, add: a => call('add', a), remove: () => call('remove'), app: 'After Effects', place: 'composition', outside: 'fell outside the song layer', intro: 'Open your composition and select the song.' }
    : c4d ? { analyze, add: a => call('add', a), remove: () => call('remove'), app: 'Cinema 4D', link: id => web('link', { id }), place: 'scene', outside: 'after the end of the scene', intro: 'AeBeat uses the sound track of your scene, or lets you choose a song.' } : null;
})();
