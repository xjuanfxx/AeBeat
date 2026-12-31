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
  const wa = $('wv-a'), wb = $('wv-b');
  if (wa) [[1, '--beats', .4], [.7, '--beats', .75], [.4, '--text', 1]].forEach(([k, c, o]) => { const p = svg('path', { d: shape(k), opacity: o }); p.style.fill = `var(${c})`; wa.append(p); });
  if (wb) { const p = svg('path', { d: shape(1) }); p.style.fill = 'var(--beats)'; wb.append(p); }
  const bin = $('bin'); let refill; on($('trash'), 'click', () => { if (!bin) return; bin.classList.add('gone'); clearTimeout(refill); refill = setTimeout(() => bin.classList.remove('gone'), 1800); });

  /* ================================================================== *
   *  Playground
   * ================================================================== */
  const cv = $('cv'), stage = $('stage'), pg = $('pg'), g = cv && cv.getContext('2d'); if (!g || !stage || !pg) return;
  const LANES = ['g', 's', 'x', 'b'], NAME = { g: 'Hits', s: 'Snares', x: 'Impacts', b: 'Beats' }, ONE = { g: 'hit', s: 'snare', x: 'impact', b: 'beat' }, AMOUNT = ['', 'Fewest', 'Fewer', 'Balanced', 'More', 'Most'], RATE = 44100, STEP = 400;
  let song = null, marks = [], noBeat = new Set(), sens = { g: 3, s: 3 }, picked = new Set(), past = [], next = [], attacks = [];
  let snapOn = true, clickOn = false, view = { a: 0, span: 10 }, W = 0, H = 0, inView = false, keysView = false, hover = null, drag = null, pulses = [], col = {}, dirty = true, token = 0;

  const say = t => { const e = $('say'); if (e && e.textContent !== t) e.textContent = t; };
  const active = m => m.user || (!m.ex && (m.k === 'x' || m.n <= sens[m.k]));
  const beatLen = () => 60 / song.bpm, beatAt = i => song.phase + i * beatLen(), beats = () => { const o = []; for (let i = 0; beatAt(i) < song.dur; i++) if (beatAt(i) >= 0) o.push(i); return o; };

  /* ---------- demo songs, synthesized offline from a pattern ---------- */
  function noise(ctx, seconds, seed) { const n = Math.ceil(seconds * RATE), b = ctx.createBuffer(1, n, RATE), d = b.getChannelData(0); let s = seed; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; } return b; }
  function kit(ctx, out) {
    const hiss = kit.hiss || (kit.hiss = noise(ctx, 2.5, 77));
    const env = (t, peak, len, attack) => { const v = ctx.createGain(); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(peak, t + (attack || .002)); v.gain.exponentialRampToValueAtTime(.0001, t + len); v.connect(out); return v; };
    const tone = (type, f0, f1, slide, t, len, peak, attack) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + slide); o.connect(env(t, peak, len, attack)); o.start(t); o.stop(t + len + .02); };
    // a held note: most of its volume until the end, then a short release
    const hold = (type, f0, f1, slide, t, len, peak, attack) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + slide); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(peak, t + attack); v.gain.exponentialRampToValueAtTime(peak * .4, t + Math.max(attack + .01, len - .03)); v.gain.linearRampToValueAtTime(0, t + len); o.connect(v).connect(out); o.start(t); o.stop(t + len + .01); };
    const burst = (type, f, q, t, len, peak, attack) => { const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(); s.buffer = hiss; l.type = type; l.frequency.value = f; l.Q.value = q; s.connect(l).connect(env(t, peak, len, attack)); s.start(t, (t * 7.3) % 1); s.stop(t + len + .02); };
    return {
      kick: t => { tone('sine', 190, 48, .05, t, .24, .95); burst('highpass', 2500, .5, t, .012, .22); },
      bass: (t, f, len) => { hold('sine', f * 5, f, .05, t, len, .74, .002); hold('triangle', f * 2, f * 2, 0, t, len, .12, .002); burst('highpass', 1800, .5, t, .012, .25); },
      soft: (t, f, len) => hold('sine', f * 1.5, f * 1.5, 0, t, len, .2, .05),
      rim: (t, v) => { tone('square', 1760, 1740, .1, t, .3, .13 * v); tone('sine', 2640, 2600, .1, t, .3, .1 * v); },
      snare: t => { burst('highpass', 1500, .4, t, .2, .5); tone('triangle', 240, 170, .05, t, .11, .32); },
      clap: t => { for (const d of [0, .011, .022]) burst('bandpass', 1900, .8, t + d, d ? .19 : .02, .75); },
      hat: (t, v) => burst('highpass', 8500, .6, t, .035, .1 * (v || 1)),
      bell: (t, f) => { tone('square', f, f, 0, t, .2, .06); tone('square', f * 1.48, f * 1.48, 0, t, .15, .04); },
      lead: (t, f, len) => { tone('sawtooth', f, f, 0, t, len, .045, .008); tone('sawtooth', f * 1.007, f * 1.007, 0, t, len, .045, .008); },
      pad: (t, f, len) => { tone('triangle', f, f, 0, t, len, .06, .25); tone('triangle', f * 1.5, f * 1.5, 0, t, len, .04, .3); },
      boom: t => { // a hit, then a rumble that shakes at uneven intervals
        hold('sine', 160, 42, .06, t, .2, .9, .002); burst('highpass', 900, .3, t, 1.6, .16); let at = 0, i = 0;
        for (const d of [.22, .15, .26, .18, .24, .14, .25]) { at += d; const v = .85 * Math.exp(-at * .3); hold('sine', 66 - i++ * 2, 44, .1, t + at, .11, v, .01); tone('sine', 230, 200, .05, t + at, .07, v * .6, .008); }
      }
    };
  }
  const M = n => 440 * Math.pow(2, (n - 69) / 12);
  const TRACKS = [
    { name: 'Phonk 130', bpm: 130, bars: 8, write(k, s16, at, lo, hi) {
      const mel = [69, 0, 72, 69, 0, 76, 0, 74, 72, 0, 69, 0, 67, 69, 0, 64], low = [33, 33, 29, 31];
      for (let b = lo; b < hi; b++) {
        for (let i = 0; i < 16; i++) { const t = at(b, i); if (i === 10 && b % 2 && b !== 4) k.rim(t, 1); if (b !== 4 && mel[i]) k.bell(t, M(mel[i] + (b % 4 === 2 ? -4 : 0))); if (b && b !== 4 && i % 2 === 0) k.hat(t, i % 4 ? .7 : 1); }
        if (b === 4) { k.boom(at(b, 0)); k.bass(at(b, 14), M(33), .25); continue; }
        if (!b) { k.bass(at(b, 14), M(33), .18); continue; }
        for (const [i, l] of b % 2 ? [[0, 5], [6, 3], [10, 4], [14, 2]] : [[0, 5], [6, 4], [11, 2], [13, 3]]) if (b !== 3 || i < 13) k.bass(at(b, i), M(low[b % 4]), l * s16 * .95);
        if (b % 4 !== 1) k.soft(at(b, b % 2 ? 3 : 2) , M(low[b % 4]), 2 * s16); k.clap(at(b, 4)); k.clap(at(b, 12));
      } } },
    { name: 'Jersey 142', bpm: 142, bars: 8, write(k, s16, at, lo, hi) {
      const ch = [57, 53, 60, 55];
      for (let b = lo; b < hi; b++) {
        k.pad(at(b, 0), M(ch[b % 4]), 16 * s16); for (const i of [0, 3, 6, 10, 13]) k.lead(at(b, i), M(ch[b % 4] + [12, 19, 24, 19, 15][i % 5]), s16 * 1.6);
        if (b === 5) { k.boom(at(b, 0)); continue; }
        for (const i of [0, 4, 8, 11, 14]) k.kick(at(b, i)); if (b % 2) k.kick(at(b, 15));
        if (b) { if (b % 2 === 0) k.rim(at(b, 7), 1); k.clap(at(b, 4)); k.clap(at(b, 12)); for (let i = 2; i < 16; i += 4) k.hat(at(b, i)); }
      } } },
    { name: 'Rage 155', bpm: 155, bars: 8, write(k, s16, at, lo, hi) {
      const arp = [64, 67, 71, 67, 72, 71, 67, 64], low = [28, 28, 31, 26];
      for (let b = lo; b < hi; b++) {
        for (let i = 0; i < 16; i += 2) k.lead(at(b, i), M(arp[i / 2] + (b % 4 > 1 ? -2 : 0)), s16 * 1.7); if (b) for (let i = 0; i < 16; i++) k.hat(at(b, i), i % 2 ? .45 : .9);
        if (b === 6) { k.boom(at(b, 0)); continue; }
        for (const [i, l] of b % 2 ? [[0, 3], [3, 3], [7, 3], [10, 2], [12, 2], [14, 2]] : [[0, 6], [7, 3], [10, 5]]) k.bass(at(b, i), M(low[b % 4] + 4), l * s16 * .95);
        if (b) { k.snare(at(b, 8)); if (b % 2) k.rim(at(b, 13), 1); }
      } } }
  ];
  // Each bar renders on its own with room for its tail. Together they cost far less than one long graph
  async function render(T) {
    const s16 = 15 / T.bpm, bar = 16 * s16, total = Math.ceil((T.bars * bar + 1.2) * RATE), mix = new OfflineAudioContext(1, total, RATE), sum = mix.createBuffer(1, total, RATE), d = sum.getChannelData(0);
    const parts = await Promise.all(Array.from({ length: T.bars }, (_, b) => {
      const c = new OfflineAudioContext(1, Math.ceil((bar + 2.2) * RATE), RATE); T.write(kit(c, c.destination), s16, (n, i) => .05 + ((n - b) * 16 + i) * s16, b, b + 1); return c.startRendering();
    }));
    parts.forEach((p, b) => { const x = p.getChannelData(0), o = Math.round(b * bar * RATE); for (let i = 0; i < x.length && o + i < total; i++) d[o + i] += x[i]; });
    const src = mix.createBufferSource(), squash = mix.createDynamicsCompressor(); src.buffer = sum;
    squash.threshold.value = -4; squash.ratio.value = 12; squash.attack.value = .001; squash.release.value = .06; src.connect(squash).connect(mix.destination); src.start(); return mix.startRendering();
  }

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
  function shapeOf(buffer) {
    const n = Math.ceil(buffer.duration * STEP), hop = buffer.sampleRate / STEP, d = buffer.getChannelData(0), out = new Float32Array(n); let top = 0;
    for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * hop), e = Math.min(d.length, (i + 1) * hop); j < e; j++) { const v = Math.abs(d[j]); if (v > m) m = v; } out[i] = m; if (m > top) top = m; }
    if (top) for (let i = 0; i < n; i++) out[i] /= top; return out;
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
        const r = await analyze(x, name); if (id !== token) return;
        s = { name, buffer, dur: buffer.duration, bpm: r.bpm, phase: r.phase, marks: r.marks, wave: shapeOf(buffer) }; if (key !== 'own') cache.set(key, s);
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
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = .8; out.connect(ctx.destination); }
      if (ctx.state !== 'running') ctx.resume().catch(() => { });
    } catch (_) { return say('This browser can\'t play audio.'); }
    if (pos >= song.dur - .05) pos = 0;
    const fade = ctx.createGain(); t0 = ctx.currentTime + .03; from = pos; ahead = from;
    fade.gain.setValueAtTime(0, t0); fade.gain.linearRampToValueAtTime(1, t0 + .004); fade.connect(out); clicks = ctx.createGain(); clicks.connect(out);
    src = ctx.createBufferSource(); src.buffer = song.buffer; src.connect(fade); src.fade = fade; src.start(t0, from); src.onended = () => stop(true);
    playing = true; timer = setInterval(schedule, 25); schedule(); pg.classList.add('playing'); $('play').setAttribute('aria-label', 'Pause'); wake();
  }
  function stop(rewind) {
    if (playing) {
      pos = now(); playing = false; clearInterval(timer); const s = src, c = clicks, t = ctx.currentTime; src = clicks = null; s.onended = null;
      s.fade.gain.cancelScheduledValues(t); s.fade.gain.setValueAtTime(1, t); s.fade.gain.linearRampToValueAtTime(0, t + .012); try { s.stop(t + .02); } catch (_) { } s.onended = () => { s.disconnect(); s.fade.disconnect(); }; c.disconnect();
      pg.classList.remove('playing'); $('play').setAttribute('aria-label', 'Play');
    }
    if (rewind) pos = 0; dirty = true; wake();
  }
  const toggle = () => playing ? stop() : play();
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
  function ui() {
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
  function theme() { const s = getComputedStyle(root); for (const [k, v] of Object.entries({ g: '--hits', s: '--snares', x: '--impacts', b: '--beats', bg: '--crust', lane: '--mantle', line: '--line', line2: '--line-2', text: '--text', sub: '--sub', mute: '--mute', light: '--light' })) col[k] = s.getPropertyValue(v).trim(); dirty = true; wake(); }
  const maxSpan = () => song ? song.dur : 10;
  function fitView() { view.span = Math.min(maxSpan(), Math.max(4, (W - G) / 78)); view.a = 0; }
  function look(a, span) { if (span) view.span = clamp(span, Math.min(1, maxSpan()), maxSpan()); view.a = clamp(a, 0, Math.max(0, maxSpan() - view.span)); dirty = true; wake(); }
  function resize() {
    const r = stage.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1); if (!r.width || !r.height) return; const old = W;
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    G = W < 620 ? 64 : 92; LH = W < 620 ? 36 : 42; if (song && (!old || Math.abs(old - W) > 40)) { const a = view.a; fitView(); look(a); } dirty = true; draw();
  }
  let wait; if ('ResizeObserver' in window) new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(resize); }).observe(stage); on(window, 'resize', () => { clearTimeout(timerR); timerR = setTimeout(resize, 120); }); let timerR;

  function draw() {
    if (!W) return; dirty = false; const p = song ? now() : 0, top = OV + RU, bottom = laneY(0), mid = (top + bottom) / 2, amp = (bottom - top) / 2 - 12;
    g.globalAlpha = 1; g.fillStyle = col.bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { if (i % 2 === 0) { g.fillStyle = col.lane; g.fillRect(0, laneY(i), W, LH); } g.fillStyle = col.line; g.fillRect(0, laneY(i), W, 1); }
    g.fillStyle = col.line; g.fillRect(0, OV, W, 1); g.fillRect(0, top, W, 1); g.fillRect(G, OV, 1, H - OV);
    g.font = `600 ${W < 620 ? 12 : 13.5}px "Plus Jakarta Sans",sans-serif`; g.textBaseline = 'middle'; LANES.forEach((k, i) => { g.fillStyle = col[k]; g.fillText(NAME[k], W < 620 ? 10 : 20, laneY(i) + LH / 2 + 1); });
    if (!song) return;
    // overview
    const ow = W - G, n = song.wave.length; g.fillStyle = col.mute;
    for (let x = 0; x < ow; x += 3) { let v = 0; for (let i = Math.floor(x / ow * n), e = Math.min(n, (x + 3) / ow * n); i < e; i++) if (song.wave[i] > v) v = song.wave[i]; const h = Math.max(1, v * (OV - 12)); g.fillRect(G + x, (OV - h) / 2, 1.5, h); }
    if (view.span < song.dur - .01) { g.strokeStyle = col.text; g.lineWidth = 1; g.strokeRect(G + view.a / song.dur * ow + .5, 2.5, view.span / song.dur * ow - 1, OV - 5); }
    g.fillStyle = col.light; g.fillRect(G + p / song.dur * ow, 0, 1, OV);
    g.save(); g.beginPath(); g.rect(G, OV, W - G, H - OV); g.clip();
    // ruler and grid
    const bl = beatLen(), wide = bl / view.span * ow, every = wide * 4 > 34 ? 1 : wide * 16 > 34 ? 4 : 16; g.font = '400 11.5px "JetBrains Mono",monospace';
    for (let i = Math.max(0, Math.floor((view.a - song.phase) / bl)); beatAt(i) < view.a + view.span; i++) { const x = Math.round(px(beatAt(i))), bar = i % 4 === 0; if (bar && (i / 4) % every) continue; if (!bar && wide < 9) continue; g.fillStyle = bar ? col.line2 : col.line; g.fillRect(x, bar ? OV + 8 : top, 1, H); if (bar) { g.fillStyle = col.sub; g.fillText(i / 4 + 1, x + 6, OV + RU / 2 + 1); } }
    // waveform: each bar takes the color of the marker that is ringing
    const live = marks.filter(m => m.k !== 'b' && active(m) && (m.end || m.t + .5) > view.a && m.t < view.a + view.span).sort((a, b) => a.t - b.t), gap = 3; let q = 0; const ring = [];
    for (let x = G; x < W; x += gap) {
      const t = tm(x), t1 = tm(x + gap); let v = 0; for (let i = Math.floor(t * STEP), e = Math.min(n, Math.max(i + 1, Math.floor(t1 * STEP))); i < e; i++) if (song.wave[i] > v) v = song.wave[i];
      while (q < live.length && live[q].t < t1) ring[{ g: 0, s: 1, x: 2 }[live[q].k]] = live[q++];
      const h = Math.max(.75, v * amp), done = t <= p; g.globalAlpha = done ? .95 : .5; g.fillStyle = col.text; g.fillRect(x, mid - h, 1.8, h * 2);
      for (const m of ring) if (m) { const a = m.k === 'x' ? (t < m.end ? .8 : 0) : Math.exp(-(t1 - m.t) * 9); if (a > .03) { g.globalAlpha = a; g.fillStyle = col[m.k]; g.fillRect(x, mid - h, 1.8, h * 2); } }
    }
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
    new IntersectionObserver(l => { inView = l[l.length - 1].isIntersecting; if (inView) { start(); dirty = true; wake(); } }, { rootMargin: '0px' }).observe(stage);
    const ks = $('keys'); if (ks) new IntersectionObserver(l => { keysView = l[l.length - 1].isIntersecting; }).observe(ks);
  } else { inView = keysView = true; }
  (window.requestIdleCallback || (f => setTimeout(f, 600)))(start, { timeout: 1500 });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true; wake(); });
})();
