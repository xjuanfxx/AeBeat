(function () {
  'use strict';
  const $ = id => document.getElementById(id), all = (s, r) => [...(r || document).querySelectorAll(s)], root = document.documentElement;
  const on = (el, ev, fn, o) => { if (el) el.addEventListener(ev, fn, o); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  root.classList.add('js');

  /* ---------- reveals ---------- */
  const hero = $('hero');
  requestAnimationFrame(() => requestAnimationFrame(() => hero && hero.classList.add('lit')));
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(list => {
      let i = 0; for (const e of list) if (e.isIntersecting) { e.target.style.setProperty('--d', Math.min(i++, 6) * .07 + 's'); e.target.classList.add('in'); seen.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px' });
    all('.rv').forEach(e => seen.observe(e));
  } else all('.rv').forEach(e => e.classList.add('in'));

  /* ---------- header playhead: the page is a one-minute composition at 24 fps ---------- */
  const top = $('top'), tc = $('tc'); let ticking = false;
  const two = n => String(n).padStart(2, '0');
  function playhead() {
    ticking = false; const max = root.scrollHeight - innerHeight, p = max > 0 ? clamp(scrollY / max, 0, 1) : 0, f = Math.round(p * 60 * 24);
    if (top) top.style.setProperty('--p', p.toFixed(5));
    if (tc) tc.textContent = `00:${two(Math.floor(f / 1440))}:${two(Math.floor(f / 24) % 60)}:${two(f % 24)}`;
  }
  const later = () => { if (!ticking) { ticking = true; requestAnimationFrame(playhead); } };
  on(window, 'scroll', later, { passive: true }); on(window, 'resize', later); playhead();

  /* ---------- hero spotlight: the light moves, the grid inside it stays put ---------- */
  const spot = $('spot'), inner = spot && spot.firstElementChild;
  if (hero && inner && !calm && matchMedia('(hover: hover)').matches) {
    let x = 0, y = 0, tx = 0, ty = 0, run = false, first = true;
    const step = () => {
      x += (tx - x) * .11; y += (ty - y) * .11;
      spot.style.transform = `translate3d(${x}px,${y}px,0)`; inner.style.transform = `translate3d(${-x}px,${-y}px,0)`;
      run = Math.abs(tx - x) + Math.abs(ty - y) > .3; if (run) requestAnimationFrame(step);
    };
    on(hero, 'pointermove', e => {
      const r = hero.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (first) { x = tx; y = ty; first = false; } spot.classList.add('on'); if (!run) { run = true; requestAnimationFrame(step); }
    });
    on(hero, 'pointerleave', () => { spot.classList.remove('on'); });
  }

  /* ---------- songs, all from this site ---------- */
  async function songFile(name) {
    let r = null; try { r = await fetch('songs/' + name + '.mp3'); } catch (_) { }
    if (!r || !r.ok) throw new Error('This page could not load the song. Check your connection and try again.'); return r.arrayBuffer();
  }

  /* ---------- music: a loop that only plays when asked ---------- */
  (() => {
    const b = $('music'); if (!b) return; if (!window.AudioContext) { b.hidden = true; return; }
    const bars = all('i', b), LOOP = 1779224 / 44100; let ac = null, vol = null, ear = null, bins = null, ready = null, want = false, frame = 0;
    const draw = () => {
      ear.getByteFrequencyData(bins); let still = !want;
      bars.forEach((e, i) => { const v = want ? clamp((bins[[2, 5, 14, 40][i]] - 70) / 170, 0, 1) : 0; e.style.transform = `scaleY(${.2 + .8 * v})`; });
      frame = still ? 0 : requestAnimationFrame(draw);
    };
    async function set(v) {
      want = v; b.setAttribute('aria-pressed', v); b.title = v ? 'Turn the music off' : 'Turn the music on';
      if (v) {
        document.dispatchEvent(new Event('music'));
        try {
          if (!ac) { ac = new AudioContext(); vol = ac.createGain(); vol.gain.value = 0; ear = ac.createAnalyser(); ear.fftSize = 512; bins = new Uint8Array(ear.frequencyBinCount); vol.connect(ear).connect(ac.destination); }
          ac.resume().catch(() => { });
          await (ready = ready || songFile('keygen').then(d => ac.decodeAudioData(d)).then(buffer => {
            // the file has a bit of the end before the start and the other way around, so the loop closes without a gap
            const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = .125; s.loopEnd = .125 + LOOP; s.connect(vol); s.start(0, .125);
          }));
        } catch (_) { ready = null; want = false; b.setAttribute('aria-pressed', 'false'); b.title = 'The music could not load'; return; }
      }
      if (!ac || v !== want) return;
      const t = ac.currentTime; vol.gain.cancelScheduledValues(t); vol.gain.setTargetAtTime(want ? .11 : 0, t, want ? .15 : .03);
      if (!want) setTimeout(() => { if (!want) ac.suspend().catch(() => { }); }, 200);
      if (!frame && !calm) draw();
    }
    on(b, 'click', () => set(!want)); on(document, 'playground', () => { if (want) set(false); });
    on(document, 'visibilitychange', () => { if (ac && want) (document.hidden ? ac.suspend() : ac.resume()).catch(() => { }); });
  })();

  /* ---------- tabs ---------- */
  all('[data-tabs]').forEach(list => {
    const tabs = all('[role=tab]', list); list.style.setProperty('--n', tabs.length);
    const pick = (i, focus) => tabs.forEach((t, j) => {
      const is = i === j, panel = $(t.getAttribute('aria-controls')); t.setAttribute('aria-selected', is); t.tabIndex = is ? 0 : -1;
      if (panel) panel.hidden = !is; if (is) { list.style.setProperty('--i', i); if (focus) t.focus(); }
    });
    tabs.forEach((t, i) => on(t, 'click', () => pick(i)));
    on(list, 'keydown', e => {
      const i = tabs.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (i < 0) return; if (d) { e.preventDefault(); pick((i + d + tabs.length) % tabs.length, true); }
    });
  });

  /* ---------- copy buttons ---------- */
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { }
    const t = make('textarea', 'sr'); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) { } t.remove(); return ok;
  }
  all('.copy').forEach(b => {
    let timer; on(b, 'click', async () => {
      const code = b.parentElement && b.parentElement.querySelector('code'); if (!code) return;
      const ok = await copy(code.textContent); b.textContent = ok ? 'Copied' : 'Select it'; b.classList.toggle('ok', ok);
      clearTimeout(timer); timer = setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('ok'); }, 1600);
    });
  });
  // Casual right-clicks on headings and artwork do nothing. Text, links, fields and paths keep the browser menu
  on(document, 'contextmenu', e => { const t = e.target instanceof Element ? e.target : null; if (t && !t.closest('a,input,.copyable') && t.closest('.lock,h1,h2,h3,header,svg,.name')) e.preventDefault(); });

  /* ---------- plugin showcase ---------- */
  const PALS = [['AeBeat (Mocha)', '1e1e2e', '7a80c2'], ['Mocha', '1e1e2e', 'cba6f7'], ['Macchiato', '24273a', 'c6a0f6'], ['Frappé', '303446', 'ca9ee6'], ['Tokyo Night', '1a1b26', '7aa2f7'], ['Rosé Pine', '191724', 'c4a7e7'], ['Nord', '2e3440', '88c0d0'], ['Dracula', '282a36', 'bd93f9'], ['Gruvbox', '282828', 'd3869b'], ['One Dark', '282c34', '61afef'], ['After Effects', '232323', '2d8ceb']];
  const pals = $('pals'), palName = $('pal-name'), palN = $('pal-n');
  if (pals) PALS.forEach(([name, p, a], i) => {
    const b = make('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', i === 0); b.style.setProperty('--p', '#' + p); b.style.setProperty('--a', '#' + a);
    const show = () => { [...pals.children].forEach(c => c.setAttribute('aria-pressed', c === b)); if (palName) palName.textContent = name; if (palN) palN.textContent = `${i + 1} of ${PALS.length}`; };
    on(b, 'pointerenter', show); on(b, 'focus', show); on(b, 'click', show); pals.append(b);
  });
  const INKS = [['Peach', 'fab387'], ['Yellow', 'f9e2af'], ['Green', 'a6e3a1'], ['Teal', '94e2d5'], ['Sky', '89dceb'], ['Lavender', 'b1aeff'], ['Pink', 'f5c2e7'], ['Red', 'f38ba8']], inks = $('inks');
  if (inks) [['Hits', 0], ['Snares', 4], ['Impacts', 7], ['Beats', 5]].forEach(([name, pick]) => {
    const row = make('div'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', name + ' color'); row.append(make('span', '', name));
    INKS.forEach(([ink, hex], i) => { const b = make('button'); b.type = 'button'; b.setAttribute('aria-label', ink); b.setAttribute('aria-pressed', i === pick); b.style.setProperty('--ink', '#' + hex); on(b, 'click', () => all('button', row).forEach(c => c.setAttribute('aria-pressed', c === b))); row.append(b); });
    inks.append(row);
  });
  const shape = k => { let up = '', down = ''; for (let i = 0; i <= 80; i++) { const h = 3 + k * 34 * Math.exp(-(i % 20) / (k > .8 ? 9 : k > .5 ? 5 : 2)) * (i % 40 < 20 ? 1 : .75); up += `L${i * 2} ${(39 - h).toFixed(1)}`; down = `L${i * 2} ${(39 + h).toFixed(1)}` + down; } return 'M' + up.slice(1) + down + 'Z'; };
  const wa = $('wv-a'), wb = $('wv-b'), wf = $('wv-f');
  if (wf) { let d = ''; for (let i = 0; i <= 160; i++) d += `${i ? 'L' : 'M'}${i} ${(39 + (i % 2 ? 1 : -1) * (2 + 35 * Math.exp(-(i % 40) / 17) * (i % 80 < 40 ? 1 : .75) * (.8 + .2 * Math.sin(i * 2.7)))).toFixed(1)}`; const p = svg('path', { d, fill: 'none', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }); p.style.stroke = 'var(--beats)'; wf.append(p); }
  if (wa) [[1, '--beats', .4], [.7, '--beats', .75], [.4, '--text', 1]].forEach(([k, c, o]) => { const p = svg('path', { d: shape(k), opacity: o }); p.style.fill = `var(${c})`; wa.append(p); });
  if (wb) { const p = svg('path', { d: shape(1) }); p.style.fill = 'var(--beats)'; wb.append(p); }
  const bin = $('bin'); let refill; on($('trash'), 'click', () => { if (!bin) return; bin.classList.add('gone'); clearTimeout(refill); refill = setTimeout(() => bin.classList.remove('gone'), 1800); });

  /* ================================================================== *
   *  Playground
   * ================================================================== */
  const cv = $('cv'), stage = $('stage'), pg = $('pg'), g = cv && cv.getContext('2d'); if (!g || !stage || !pg) return;
  const LANES = ['g', 's', 'x', 'b'], NAME = { g: 'Hits', s: 'Snares', x: 'Impacts', b: 'Beats' }, ONE = { g: 'hit', s: 'snare', x: 'impact', b: 'beat' }, AMOUNT = ['', 'Fewest', 'Fewer', 'Balanced', 'More', 'Most'], RATE = 44100;
  let song = null, marks = [], noBeat = new Set(), sens = { g: 3, s: 3 }, picked = new Set(), past = [], next = [], attacks = [];
  let snapOn = true, clickOn = false, view = { a: 0, span: 10 }, W = 0, H = 0, inView = false, keysView = false, hover = null, drag = null, pulses = [], col = {}, dirty = true, small = true, token = 0; // small: the overview has to be painted again

  const say = t => { const e = $('say'); if (e && e.textContent !== t) e.textContent = t; };
  const active = m => m.user || (!m.ex && (m.k === 'x' || m.n <= sens[m.k]));
  const beatLen = () => 60 / song.bpm, beatAt = i => song.phase + i * beatLen(), beats = () => { const o = []; for (let i = 0; beatAt(i) < song.dur; i++) if (beatAt(i) >= 0) o.push(i); return o; };

  /* ---------- demo songs ---------- */
  const TRACKS = [['Phonk 130', 'phonk'], ['Jersey 148', 'jersey'], ['Rage 154', 'rage']].map(([name, file]) => ({ name, file }));
  const render = async T => new OfflineAudioContext(1, 1, RATE).decodeAudioData(await songFile(T.file));

  /* ---------- the plugin's own analysis, in a worker ---------- */
  let worker = null;
  function analyze(x, name) {
    if (worker) worker.terminate();
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(new Blob([$('analyzer').textContent], { type: 'text/javascript' })), w = worker = new Worker(url), end = () => { w.terminate(); URL.revokeObjectURL(url); if (worker === w) worker = null; };
      w.onmessage = e => { end(); e.data.song ? ok(e.data.song) : no(new Error(e.data.error)); }; w.onerror = () => { end(); no(new Error('The analysis could not start in this browser.')); };
      w.postMessage({ x, name }, [x.buffer]);
    });
  }
  const MAX = 8 * 60, cache = new Map();
  async function load(key, name, get) {
    const id = ++token; stop(true); $('busy').classList.add('on'); $('play').disabled = true;
    all('#tracks button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === key));
    try {
      let s = cache.get(key);
      if (!s) {
        const buffer = await get(); if (id !== token) return;
        if (buffer.duration > MAX) throw new Error('This page takes songs up to 8 minutes. The plugin takes up to 15.');
        say(`Analyzing ${name}.`);
        const n = buffer.length, x = new Float32Array(n); for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / buffer.numberOfChannels; }
        const shape = shapeOf(x, buffer.sampleRate), r = await analyze(x, name); if (id !== token) return;
        s = { name, buffer, dur: buffer.duration, bpm: r.bpm, phase: r.phase, marks: r.marks, shape }; if (key !== 'own') cache.set(key, s);
      }
      song = s; marks = s.marks.map(m => Object.assign({}, m)); attacks = [...new Set(s.marks.map(m => m.t))].sort((a, b) => a - b); noBeat = new Set(); picked.clear(); past = []; next = []; sens = { g: 3, s: 3 }; pos = 0;
      fitView(); $('play').disabled = false; ui(); const c = counts(); const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; say(`Found ${many(c.g, 'hit')}${c.x ? ', ' : ' and '}${many(c.s, 'snare')}${c.x ? ` and ${many(c.x, 'impact')}` : ''} at ${s.bpm.toFixed(1)} BPM. Press play, or click a lane to add a marker.`);
    } catch (err) {
      if (id !== token) return; const msg = err instanceof Error && /^(This page|The a|The s)/.test(err.message) ? err.message : 'This browser can\'t read that file. Try an MP3 or a WAV.';
      say(msg); if (song) { $('play').disabled = false; all('#tracks button').forEach(b => b.setAttribute('aria-pressed', b.dataset.name === song.name)); }
    } finally { if (id === token) $('busy').classList.remove('on'); dirty = true; }
  }
  const tracks = $('tracks'), file = $('file');
  TRACKS.forEach((T, i) => { const b = make('button', '', T.name); b.type = 'button'; b.dataset.id = 't' + i; b.dataset.name = T.name; b.setAttribute('aria-pressed', i === 0); on(b, 'click', () => load('t' + i, T.name, () => render(T))); tracks.append(b); });
  const own = make('button', 'own', 'Use your own song'); own.type = 'button'; own.dataset.id = 'own'; own.setAttribute('aria-pressed', 'false'); on(own, 'click', () => file && file.click()); tracks.append(own);
  function open(f) {
    if (!f) return; if (f.size > 2e8) return say('That file is over 200 MB. Try an MP3 or a shorter WAV.');
    const name = f.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Your song'; own.dataset.name = name; own.title = 'Choose another song';
    load('own', name, async () => { say(`Reading ${name}.`); const data = await f.arrayBuffer(); return new OfflineAudioContext(1, 1, RATE).decodeAudioData(data); }).then(() => { own.textContent = song && song.name === name ? name : 'Use your own song'; });
  }
  on(file, 'change', () => { open(file.files && file.files[0]); file.value = ''; });
  let depth = 0; const files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  on(pg, 'dragenter', e => { if (files(e)) { depth++; stage.classList.add('drop'); } }); on(pg, 'dragleave', e => { if (files(e) && --depth <= 0) { depth = 0; stage.classList.remove('drop'); } });
  on(window, 'dragover', e => { if (files(e)) e.preventDefault(); }); on(window, 'drop', e => { if (!files(e)) return; e.preventDefault(); depth = 0; stage.classList.remove('drop'); if (pg.contains(e.target)) open(e.dataTransfer.files[0]); });

  /* ---------- transport ---------- */
  let ctx = null, out = null, src = null, clicks = null, pos = 0, from = 0, t0 = 0, timer = 0, ahead = 0, playing = false;
  const lag = () => ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0;
  const now = () => playing ? clamp(from + ctx.currentTime - t0 - lag(), from, song.dur) : pos;
  function play() {
    if (!song || playing) return;
    try {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = .16; out.connect(ctx.destination); }
      if (ctx.state !== 'running') ctx.resume().catch(() => { });
    } catch (_) { return say('This browser can\'t play audio.'); }
    if (pos >= song.dur - .05) pos = 0;
    const fade = ctx.createGain(); t0 = ctx.currentTime + .03; from = pos; ahead = from;
    fade.gain.setValueAtTime(0, t0); fade.gain.linearRampToValueAtTime(1, t0 + .004); fade.connect(out); clicks = ctx.createGain(); clicks.connect(out);
    src = ctx.createBufferSource(); src.buffer = song.buffer; src.connect(fade); src.fade = fade; src.start(t0, from); src.onended = () => stop(true);
    document.dispatchEvent(new Event('playground')); playing = true; timer = setInterval(schedule, 25); schedule(); pg.classList.add('playing'); $('play').setAttribute('aria-label', 'Pause'); wake();
  }
  function stop(rewind) {
    if (playing) {
      pos = now(); playing = false; clearInterval(timer); const s = src, c = clicks, t = ctx.currentTime; src = clicks = null; s.onended = null;
      s.fade.gain.cancelScheduledValues(t); s.fade.gain.setValueAtTime(1, t); s.fade.gain.linearRampToValueAtTime(0, t + .012); try { s.stop(t + .02); } catch (_) { } s.onended = () => { s.disconnect(); s.fade.disconnect(); }; c.disconnect();
      pg.classList.remove('playing'); $('play').setAttribute('aria-label', 'Play');
    }
    if (rewind) pos = 0; dirty = true; wake();
  }
  const toggle = () => playing ? stop() : play(); on(document, 'music', () => stop());
  const seek = t => { const was = playing; if (was) stop(); pos = clamp(t, 0, song.dur); if (was) play(); dirty = true; wake(); };
  function schedule() { // short look-ahead, so the clicks are sample-accurate and stop with the song
    if (!playing) return; const end = Math.min(song.dur, from + ctx.currentTime - t0 + .12);
    if (end > ahead) { if (clickOn) { for (const m of marks) if (active(m) && m.t >= ahead && m.t < end) tick(m.k, m.t); for (const i of beats()) if (!noBeat.has(i) && beatAt(i) >= ahead && beatAt(i) < end) tick('b', beatAt(i)); } ahead = end; }
  }
  function tick(k, t) {
    const at = Math.max(ctx.currentTime, t0 + t - from), o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = { g: 1100, s: 2600, x: 520, b: 1800 }[k];
    v.gain.setValueAtTime(k === 'b' ? .16 : .4, at); v.gain.exponentialRampToValueAtTime(.001, at + .045); o.connect(v).connect(clicks); o.onended = () => { o.disconnect(); v.disconnect(); }; o.start(at); o.stop(at + .05);
  }
  on(document, 'visibilitychange', () => { if (document.hidden) stop(); }); on(window, 'pagehide', () => { stop(); if (worker) worker.terminate(); });

  /* ---------- editing ---------- */
  const shot = () => JSON.stringify({ marks: marks.map(m => Object.assign({ p: picked.has(m) ? 1 : 0 }, m)), nb: [...noBeat], sens });
  const save = () => { past.push(shot()); if (past.length > 100) past.shift(); next = []; };
  function restore(s) { const d = JSON.parse(s); picked.clear(); marks = d.marks.map(m => { const p = m.p; delete m.p; if (p) picked.add(m); return m; }); noBeat = new Set(d.nb); sens = d.sens; ui(); }
  const undo = () => { if (past.length) { next.push(shot()); restore(past.pop()); say('Undone.'); } }, redo = () => { if (next.length) { past.push(shot()); restore(next.pop()); say('Redone.'); } };
  function snap(t) { if (!snapOn) return t; let best = t, d = .07; for (const a of attacks) if (Math.abs(a - t) < d) { d = Math.abs(a - t); best = a; } return best; }
  function add(k, t, live) {
    t = clamp(snap(t), 0, song.dur - .01);
    if (k === 'b') { const i = Math.round((t - song.phase) / beatLen()); if (!noBeat.has(i)) return say('Beats follow the tempo, so that one is already there.'); save(); noBeat.delete(i); ui(); return say('Beat added.'); }
    const same = marks.find(m => m.k === k && Math.abs(m.t - t) < .02);
    if (same && active(same)) { if (live) pulse(k, t); return; }
    save(); let m = same; if (m) { m.user = 1; delete m.ex; } else { m = { t, k, n: 1, user: 1 }; if (k === 'x') m.end = Math.min(song.dur, t + 4 * beatLen()); marks.push(m); }
    picked.clear(); if (!live) picked.add(m); pulse(k, t); ui(); say(live ? `Marked ${k === 'x' ? 'an' : 'a'} ${ONE[k]} live.` : `${ONE[k][0].toUpperCase() + ONE[k].slice(1)} added. Drag it to move it.`);
  }
  const drop = list => { if (!list.length) return; save(); marks = marks.filter(m => !list.includes(m)); list.forEach(m => picked.delete(m)); ui(); say(list.length > 1 ? `Removed ${list.length} markers.` : 'Marker removed.'); };
  const nudge = d => { if (!picked.size) return; save(); for (const m of picked) { const len = m.end - m.t; m.t = clamp(m.t + d, 0, song.dur); m.user = 1; if (m.k === 'x') m.end = m.t + len; } ui(); say(`Moved ${d > 0 ? 'right' : 'left'} 10 ms.`); };
  const pulse = (k, t) => { if (!calm) pulses.push({ k, t, at: performance.now() }); wake(); };
  function counts() { const c = { g: 0, s: 0, x: 0, b: 0 }; for (const m of marks) if (active(m)) c[m.k]++; if (song) c.b = beats().filter(i => !noBeat.has(i)).length; return c; }
  function ui() { small = true;
    const c = counts(); for (const k of LANES) { const e = $('n-' + k); if (e) e.textContent = c[k]; } for (const k of ['g', 's']) knobs[k](sens[k]);
    for (const m of picked) if (!active(m)) picked.delete(m);
    $('undo').disabled = !past.length; $('del').disabled = !picked.size; $('rd-bpm').textContent = song ? song.bpm.toFixed(1) : '–'; dirty = true; wake();
  }

  /* ---------- knobs ---------- */
  const knobs = {};
  for (const k of ['g', 's']) {
    const el = $('kn-' + k), R = 29, C = 2 * Math.PI * R, s = svg('svg', { viewBox: '0 0 68 68', 'aria-hidden': 'true' }), ring = c => svg('circle', { class: c, cx: 34, cy: 34, r: R, transform: 'rotate(135 34 34)', 'stroke-dasharray': `${C * .75} ${C}` }), arc = ring('arc'), pt = svg('line', { class: 'pt', x1: 34, y1: 14, x2: 34, y2: 23 });
    s.append(ring('rail'), arc, svg('circle', { class: 'cap', cx: 34, cy: 34, r: 22 }), pt); el.append(s);
    knobs[k] = v => { arc.setAttribute('stroke-dashoffset', C * .75 * (1 - (v - 1) / 4)); pt.style.transform = `rotate(${-135 + (v - 1) * 67.5}deg)`; el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', AMOUNT[v]); $('a-' + k).textContent = AMOUNT[v]; };
    const set = (v, keep) => { v = clamp(Math.round(v), 1, 5); if (!song || v === sens[k]) return; if (!keep) save(); sens[k] = v; ui(); say(`${NAME[k]}: ${AMOUNT[v].toLowerCase()}. ${counts()[k]} kept.`); };
    let y0 = 0, v0 = 0, held = false, saved = false;
    on(el, 'pointerdown', e => { if (e.button) return; held = true; saved = false; y0 = e.clientY; v0 = sens[k]; el.setPointerCapture(e.pointerId); });
    on(el, 'pointermove', e => { if (!held) return; const v = v0 + (y0 - e.clientY) / 22; if (clamp(Math.round(v), 1, 5) !== sens[k]) { set(v, saved); saved = true; } });
    for (const ev of ['pointerup', 'pointercancel']) on(el, ev, () => { held = false; });
    on(el, 'dblclick', () => set(3)); on(el, 'keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); set(sens[k] + d); } });
    knobs[k](3);
  }

  /* ---------- canvas ---------- */
  let G = 92, OV = 30, RU = 26, LH = 40;
  const laneY = i => H - LH * (4 - i), px = t => G + (t - view.a) / view.span * (W - G), tm = x => view.a + (x - G) / (W - G) * view.span;
  function theme() { const s = getComputedStyle(root); for (const [k, v] of Object.entries({ g: '--hits', s: '--snares', x: '--impacts', b: '--beats', bg: '--crust', lane: '--mantle', line: '--line', line2: '--line-2', text: '--text', sub: '--sub', mute: '--mute', light: '--light', accent: '--accent' })) col[k] = s.getPropertyValue(v).trim(); dirty = small = true; wake(); }
  const maxSpan = () => song ? song.dur : 10;
  function fitView() { view.span = Math.min(maxSpan(), Math.max(4, (W - G) / 78)); view.a = 0; }
  function look(a, span) { if (span) view.span = clamp(span, Math.min(1, maxSpan()), maxSpan()); view.a = clamp(a, 0, Math.max(0, maxSpan() - view.span)); dirty = true; wake(); }
  function resize() { small = true;
    const r = stage.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1); if (!r.width || !r.height) return; const old = W;
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    G = W < 620 ? 64 : 92; LH = W < 620 ? 36 : 42; if (song && (!old || Math.abs(old - W) > 40)) { const a = view.a; fitView(); look(a); } dirty = true; draw();
  }
  let wait; if ('ResizeObserver' in window) new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(resize); }).observe(stage); on(window, 'resize', () => { clearTimeout(timerR); timerR = setTimeout(resize, 120); }); let timerR;

  /* the same waveform as the panel: the whole sound, highest and lowest point of every column, lit by the markers */
  const RAW = 16;
  function shapeOf(x, sr) {
    const n = Math.ceil(x.length / RAW), hi = new Int8Array(n), lo = new Int8Array(n); let top = 1e-6;
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > top) top = v; }
    for (let i = 0; i < n; i++) { let a = -1, b = 1; for (let j = i * RAW, e = Math.min(x.length, j + RAW); j < e; j++) { const v = x[j] / top; if (v > a) a = v; if (v < b) b = v; } hi[i] = Math.round(a * 127); lo[i] = Math.round(b * 127); }
    return { rate: sr / RAW, hi, lo };
  }
  function outline(y, h, t0, sp, x0, w) { // the columns belong to the song, not to the screen, so it scrolls without shimmering
    const { hi, lo, rate } = song.shape, n = Math.max(1, Math.round(sp / w * rate / Math.min(3, window.devicePixelRatio || 1))), dt = n / rate, p = new Path2D(), L = [];
    for (let i = Math.floor(t0 / dt) - 1; i * dt < t0 + sp + dt * 2; i++) { let a = 0, b = 0; for (let j = Math.max(0, i * n), e = Math.min(hi.length, i * n + n); j < e; j++) { if (hi[j] > a) a = hi[j]; if (lo[j] < b) b = lo[j]; } L.push([x0 + (i * dt - t0) / sp * w, Math.max(.35, a / 127 * h), Math.max(.35, -b / 127 * h)]); }
    p.moveTo(L[0][0], y); for (const [x, u] of L) p.lineTo(x, y - u); for (let i = L.length; i--;) p.lineTo(L[i][0], y + L[i][2]); p.closePath(); return p;
  }
  function paint(g, y, h, t0, sp, x0, w) {
    const p = outline(y, h, t0, sp, x0, w), x = t => x0 + (t - t0) / sp * w, q = g.createLinearGradient(0, y - h, 0, y + h);
    q.addColorStop(0, col.light); q.addColorStop(.5, col.accent); q.addColorStop(1, col.light); g.fillStyle = q; g.fill(p);
    g.save(); g.clip(p);
    for (const k of ['x', 'g', 's']) for (const m of marks) if (m.k === k && active(m)) {
      const end = k === 'x' ? m.end : m.t + (k === 'g' ? .17 : .13); if (m.t > t0 + sp || end <= t0) continue;
      const a = x(m.t), b = x(end), f = g.createLinearGradient(a, 0, b, 0); f.addColorStop(0, col[k]); f.addColorStop(k === 'x' ? .75 : .35, col[k] + 'b3'); f.addColorStop(1, col[k] + '00');
      g.fillStyle = f; g.fillRect(a, y - h, b - a, h * 2);
    }
    g.restore();
  }

  const mini = document.createElement('canvas');
  function draw() {
    if (!W) return; dirty = false; const p = song ? now() : 0, top = OV + RU, bottom = laneY(0), mid = (top + bottom) / 2, amp = (bottom - top) / 2 - 12;
    g.globalAlpha = 1; g.fillStyle = col.bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { if (i % 2 === 0) { g.fillStyle = col.lane; g.fillRect(0, laneY(i), W, LH); } g.fillStyle = col.line; g.fillRect(0, laneY(i), W, 1); }
    g.fillStyle = col.line; g.fillRect(0, OV, W, 1); g.fillRect(0, top, W, 1); g.fillRect(G, OV, 1, H - OV);
    g.font = `600 ${W < 620 ? 12 : 13.5}px "Plus Jakarta Sans",sans-serif`; g.textBaseline = 'middle'; LANES.forEach((k, i) => { g.fillStyle = col[k]; g.fillText(NAME[k], W < 620 ? 10 : 20, laneY(i) + LH / 2 + 1); });
    if (!song) return;
    // overview
    const ow = W - G;
    if (small) { // it only changes with the markers, the theme or the size
      small = false; mini.width = cv.width; mini.height = Math.ceil(OV * cv.width / W); const c = mini.getContext('2d'); c.scale(cv.width / W, cv.width / W); paint(c, OV / 2, OV / 2 - 5, 0, song.dur, G, ow);
    }
    g.drawImage(mini, 0, 0, W, mini.height * W / cv.width);
    if (view.span < song.dur - .01) { g.strokeStyle = col.text; g.lineWidth = 1; g.strokeRect(G + view.a / song.dur * ow + .5, 2.5, view.span / song.dur * ow - 1, OV - 5); }
    g.fillStyle = col.light; g.fillRect(G + p / song.dur * ow, 0, 1, OV);
    g.save(); g.beginPath(); g.rect(G, OV, W - G, H - OV); g.clip();
    // ruler and grid
    const bl = beatLen(), wide = bl / view.span * ow, every = wide * 4 > 34 ? 1 : wide * 16 > 34 ? 4 : 16; g.font = '400 11.5px "JetBrains Mono",monospace';
    for (let i = Math.max(0, Math.floor((view.a - song.phase) / bl)); beatAt(i) < view.a + view.span; i++) { const x = Math.round(px(beatAt(i))), bar = i % 4 === 0; if (bar && (i / 4) % every) continue; if (!bar && wide < 9) continue; g.fillStyle = bar ? col.line2 : col.line; g.fillRect(x, bar ? OV + 8 : top, 1, H); if (bar) { g.fillStyle = col.sub; g.fillText(i / 4 + 1, x + 6, OV + RU / 2 + 1); } }
    paint(g, mid, amp, view.a, view.span, G, ow);
    g.globalAlpha = 1;
    // markers
    const block = (k, x, w, i, state, hot) => {
      const y = laneY(i) + 8, h = LH - 15; g.fillStyle = g.strokeStyle = col[k];
      if (state === 'weak') { g.setLineDash([3, 3]); g.lineWidth = 1; g.globalAlpha = hot ? 1 : .6; g.strokeRect(x + .5, y + .5, w - 1, h - 1); g.setLineDash([]); g.globalAlpha = 1; return; }
      const f = p >= hot.t && playing ? Math.exp(-(p - hot.t) * 7) : 0; g.globalAlpha = .28 + f * .72; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.fillRect(x, y, 2.5, h);
      if (state === 'picked') { g.strokeStyle = col.text; g.lineWidth = 1.5; g.strokeRect(x - 1.5, y - 2, w + 3, h + 4); }
    };
    for (const m of marks) { const x = px(m.t), i = LANES.indexOf(m.k), w = m.k === 'x' ? Math.max(12, px(m.end) - x) : 12; if (x > W || x + w < G) continue; const a = active(m); if (a && m.k !== 'x') { g.globalAlpha = .28; g.fillStyle = col[m.k]; g.fillRect(x, top, 1, laneY(i) - top); g.globalAlpha = 1; } if (!a) block(m.k, x, w, i, 'weak', hover === m); else block(m.k, x, w, i, picked.has(m) ? 'picked' : 'on', m); }
    for (const i of beats()) { const x = px(beatAt(i)); if (x > W || x < G - 12) continue; if (noBeat.has(i)) block('b', x, 8, 3, 'weak'); else block('b', x, i % 4 ? 8 : 12, 3, 'on', { t: beatAt(i) }); }
    if (hover && hover.add) { const i = LANES.indexOf(hover.add), x = px(hover.t); g.globalAlpha = .5; g.fillStyle = col[hover.add]; g.fillRect(x, top, 1, laneY(i) + LH - 7 - top); g.fillRect(x, laneY(i) + 8, 12, LH - 15); g.globalAlpha = 1; }
    // pulse of a marker that was just dropped
    const clock = performance.now(); pulses = pulses.filter(q => clock - q.at < 650);
    for (const q of pulses) { const a = (clock - q.at) / 650, e = 1 - Math.pow(1 - a, 3), x = px(q.t); g.fillStyle = col[q.k]; g.globalAlpha = (1 - a) * .5; g.fillRect(x - e * 70, top, e * 140, bottom - top); g.globalAlpha = 1 - a; g.fillRect(x - 1, top, 2.5, H - top); g.globalAlpha = (1 - a) * .22; g.fillRect(G, laneY(LANES.indexOf(q.k)), W, LH); } g.globalAlpha = 1;
    // playhead
    const x = Math.round(px(p)); g.fillStyle = col.light; g.fillRect(x, OV, 1, H); g.beginPath(); g.moveTo(x - 6, OV + 1); g.lineTo(x + 7, OV + 1); g.lineTo(x + 7, OV + 8); g.lineTo(x + .5, OV + 14); g.lineTo(x - 6, OV + 8); g.fill(); g.restore();
  }
  let raf = 0; const rdT = $('rd-time'), rdB = $('rd-bar');
  function frame() {
    raf = 0; if (song) {
      const p = now(); if (playing && !drag) { const want = clamp(p - view.span * .38, 0, Math.max(0, song.dur - view.span)); view.a += (want - view.a) * (Math.abs(want - view.a) > view.span ? 1 : .14); }
      const c = Math.floor(p * 100), t = `${Math.floor(c / 6000)}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`, b = Math.max(0, Math.floor((p - song.phase) / beatLen() + .01)), s = `Bar ${Math.floor(b / 4) + 1}.${b % 4 + 1}`;
      if (rdT && rdT.textContent !== t) rdT.textContent = t; if (rdB && rdB.textContent !== s) rdB.textContent = s;
    }
    if (inView && (dirty || playing || pulses.length)) draw(); if (playing || pulses.length) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  /* ---------- pointer ---------- */
  const spotAt = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, i = Math.floor((y - laneY(0)) / LH); return { x, y, t: tm(x), k: i >= 0 && i < 4 ? LANES[i] : null, zone: y < OV ? 'over' : i < 0 ? 'wave' : 'lane' }; };
  function hit(s, slack) { let best = null, d = 1e9; for (const m of marks) if (m.k === s.k) { const x = px(m.t), w = m.k === 'x' ? Math.max(12, px(m.end) - x) : 12; if (s.x < x - slack || s.x > x + w + slack) continue; const q = Math.abs(s.x - x - 6) + (active(m) ? 0 : 4); if (q < d) { d = q; best = m; } } return best; }
  const beatHit = s => { const i = Math.round((s.t - song.phase) / beatLen()); return i >= 0 && beatAt(i) < song.dur && s.x >= px(beatAt(i)) - 7 && s.x <= px(beatAt(i)) + 17 ? i : -1; };
  const jump = s => seek(s.zone === 'over' ? (s.x - G) / (W - G) * song.dur : s.t);
  on(cv, 'pointerdown', e => {
    if (!song || e.button) return; cv.focus({ preventScroll: true }); const s = spotAt(e); if (s.x < G - 4) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { }
    if (s.zone !== 'lane') { jump(s); if (s.zone === 'over') look(now() - view.span / 2); drag = { seek: s.zone }; return; }
    if (s.k === 'b') { const i = beatHit(s); drag = { tap: () => i >= 0 && noBeat.has(i) ? add('b', beatAt(i)) : say('Beats follow the tempo. Right-click one to remove it.') }; return; }
    const m = hit(s, e.pointerType === 'touch' ? 10 : 3);
    if (m && !active(m)) { drag = { tap: () => { save(); m.user = 1; delete m.ex; picked.clear(); picked.add(m); pulse(m.k, m.t); ui(); say(`Weak ${ONE[m.k]} kept.`); } }; return; }
    if (m) { if (e.shiftKey) { picked.has(m) ? picked.delete(m) : picked.add(m); } else if (!picked.has(m)) { picked.clear(); picked.add(m); } drag = { m, x: s.x, moved: false, start: [...picked].map(q => [q, q.t, q.end]) }; ui(); return; }
    drag = { tap: () => add(s.k, s.t) };
  });
  on(cv, 'pointermove', e => {
    if (!song) return; const s = spotAt(e);
    if (!drag) { const was = hover, m = s.k && s.k !== 'b' ? hit(s, 3) : null; hover = e.pointerType === 'touch' || s.x < G ? null : m || (s.k && s.k !== 'b' ? { add: s.k, t: clamp(snap(s.t), 0, song.dur) } : null); cv.style.cursor = m ? active(m) ? 'grab' : 'pointer' : s.zone === 'lane' ? 'copy' : 'crosshair'; if (hover || was) { dirty = true; wake(); } return; }
    if (drag.seek) { if (!playing) { pos = clamp(drag.seek === 'over' ? (s.x - G) / (W - G) * song.dur : s.t, 0, song.dur); if (drag.seek === 'over') look(pos - view.span / 2); dirty = true; wake(); } return; }
    if (drag.m) {
      if (!drag.moved && Math.abs(s.x - drag.x) < 4) return; if (!drag.moved) { save(); drag.moved = true; $('undo').disabled = false; }
      const lead = drag.start.find(q => q[0] === drag.m) || drag.start[0]; if (!lead) return; const d = snap(lead[1] + (s.x - drag.x) / (W - G) * view.span) - lead[1];
      for (const [m, t, end] of drag.start) { m.t = clamp(t + d, 0, song.dur); m.user = 1; if (m.k === 'x') m.end = m.t + end - t; } dirty = true; wake();
    }
  });
  on(cv, 'pointerup', () => { const d = drag; drag = null; if (d && d.tap) d.tap(); else if (d && d.moved) { ui(); say(`Moved to ${d.m.t.toFixed(3)} s.`); } });
  on(cv, 'pointercancel', () => { drag = null; }); on(cv, 'pointerleave', () => { if (hover) { hover = null; dirty = true; wake(); } });
  on(cv, 'contextmenu', e => {
    e.preventDefault(); if (!song) return; drag = null; const s = spotAt(e);
    if (s.k === 'b') { const i = beatHit(s); if (i >= 0 && !noBeat.has(i)) { save(); noBeat.add(i); ui(); say('Beat removed.'); } return; }
    const m = s.k && hit(s, 5); if (m && active(m)) { hover = null; drop([m]); }
  });
  on(cv, 'wheel', e => { // the page keeps its scroll until someone clicks the waveform
    if (!song || document.activeElement !== cv) return; e.preventDefault(); flash(e.shiftKey ? 'swheel' : 'wheel');
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) look(view.a + (e.deltaX || e.deltaY) / 700 * view.span);
    else { const t = spotAt(e).t, k = Math.exp(clamp(e.deltaY * .002, -.4, .4)), span = clamp(view.span * k, Math.min(1, maxSpan()), maxSpan()); look(t - (t - view.a) * span / view.span, span); }
  }, { passive: false });

  /* ---------- buttons ---------- */
  const back = e => { if (e.detail) cv.focus({ preventScroll: true }); }; // after a mouse click, Space goes back to play
  on($('play'), 'click', e => { toggle(); back(e); }); on($('undo'), 'click', e => { undo(); back(e); }); on($('del'), 'click', e => { drop([...picked]); back(e); });
  on($('snap'), 'click', e => { snapOn = !snapOn; e.currentTarget.setAttribute('aria-pressed', snapOn); say(snapOn ? 'Snap on: markers land on the nearest attack.' : 'Snap off: markers stay where you drop them.'); back(e); });
  on($('click'), 'click', e => { clickOn = !clickOn; e.currentTarget.setAttribute('aria-pressed', clickOn); say(clickOn ? 'Click on: every active marker makes a sound.' : 'Click off.'); back(e); });
  all('#themes button').forEach(b => on(b, 'click', () => { root.dataset.theme = b.dataset.v; all('#themes button').forEach(c => c.setAttribute('aria-pressed', c === b)); const m = document.querySelector('meta[name=theme-color]'); theme(); if (m) m.content = getComputedStyle(root).getPropertyValue('--bg').trim(); }));

  /* ---------- keyboard and the lit keymap ---------- */
  const caps = {}; all('kbd[data-key]').forEach(k => (caps[k.dataset.key] = caps[k.dataset.key] || []).push(k));
  const light = (n, v) => (caps[n] || []).forEach(k => k.classList.toggle('on', v)), timers = {};
  function flash(n) { light(n, true); clearTimeout(timers[n]); timers[n] = setTimeout(() => light(n, false), 220); }
  const nameOf = e => e.key === ' ' ? 'space' : e.key === 'Control' || e.key === 'Meta' ? 'mod' : e.key === 'Backspace' ? 'delete' : e.key.toLowerCase();
  on(window, 'keydown', e => {
    if (!e.key) return; light(nameOf(e), true); const t = e.target instanceof Element ? e.target : document.body;
    if (!song || !(inView || keysView) || e.altKey || t.closest('input,textarea,[contenteditable],[role=slider],[role=tablist]')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), busy = t.closest('a,button,summary');
    if (mod) {
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'a') { e.preventDefault(); picked = new Set(marks.filter(active)); ui(); say(`Selected ${picked.size} markers.`); }
      return;
    }
    if (e.key === ' ') { if (busy) return; e.preventDefault(); if (!e.repeat) toggle(); }
    else if ('hsi'.includes(k) && k.length === 1) { if (!e.repeat) { const lane = { h: 'g', s: 's', i: 'x' }[k]; playing ? add(lane, now(), true) : say('Press play first, then mark along with the song.'); } }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && picked.size) { e.preventDefault(); nudge(e.key === 'ArrowLeft' ? -.01 : .01); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && picked.size) { e.preventDefault(); drop([...picked]); }
    else if (e.key === 'Escape' && picked.size) { picked.clear(); ui(); }
  });
  on(window, 'keyup', e => { if (!e.key) return; light(nameOf(e), false); if (e.key === 'Meta') for (const n in caps) light(n, false); }); // macOS drops the keyup of keys held with Cmd
  on(window, 'blur', () => { for (const n in caps) light(n, false); });
  on(window, 'wheel', e => { if (keysView && document.activeElement !== cv) flash(e.shiftKey ? 'swheel' : 'wheel'); }, { passive: true });

  /* ---------- start ---------- */
  theme(); resize();
  const start = () => { if (!song && !token) load('t0', TRACKS[0].name, () => render(TRACKS[0])); };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(l => { inView = l[l.length - 1].isIntersecting; if (inView) { dirty = true; wake(); } }, { rootMargin: '0px' }).observe(stage);
    const soon = new IntersectionObserver(l => { if (l.some(e => e.isIntersecting)) { soon.disconnect(); start(); } }, { rootMargin: '900px' }); soon.observe(stage);
    const ks = $('keys'); if (ks) new IntersectionObserver(l => { keysView = l[l.length - 1].isIntersecting; }).observe(ks);
  } else { inView = keysView = true; start(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true; wake(); });
})();
