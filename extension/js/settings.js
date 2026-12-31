/* Preferencias: temas, colores, tamano y actualizaciones. */
(function () {
  'use strict';
  const $ = i => document.getElementById(i), KEY = 'aebeat.settings';
  // los mismos temas de AeConsole: base, mantle, crust, surface0, surface1, subtext, text, acento, y los tonos para marcas
  const THEMES = {
    aebeat: ['AeBeat (Mocha)', '1E1E2E', '181825', '11111B', '313244', '45475A', 'A6ADC8', 'CDD6F4', '7A80C2'],
    mocha: ['Mocha', '1E1E2E', '181825', '11111B', '313244', '45475A', 'A6ADC8', 'CDD6F4', 'CBA6F7'],
    macchiato: ['Macchiato', '24273A', '1E2030', '181926', '363A4F', '494D64', 'A5ADCB', 'CAD3F5', 'C6A0F6'],
    frappe: ['Frappé', '303446', '292C3C', '232634', '414559', '51576D', 'A5ADCE', 'C6D0F5', 'CA9EE6'],
    tokyo: ['Tokyo Night', '1A1B26', '16161E', '101014', '292E42', '3B4261', 'A9B1D6', 'C0CAF5', '7AA2F7'],
    rose: ['Rosé Pine', '191724', '1F1D2E', '111019', '26233A', '403D52', '908CAA', 'E0DEF4', 'C4A7E7'],
    nord: ['Nord', '2E3440', '292E39', '242933', '3B4252', '434C5E', 'D8DEE9', 'ECEFF4', '88C0D0'],
    dracula: ['Dracula', '282A36', '21222C', '191A21', '343746', '44475A', 'BFBFBF', 'F8F8F2', 'BD93F9'],
    gruvbox: ['Gruvbox', '282828', '1D2021', '141617', '3C3836', '504945', 'BDAE93', 'EBDBB2', 'D3869B'],
    onedark: ['One Dark', '282C34', '21252B', '1B1F24', '2C313C', '3E4451', 'ABB2BF', 'DCDFE4', '61AFEF'],
    native: ['After Effects', '232323', '1D1D1D', '161616', '383838', '454545', 'A8A8A8', 'E0E0E0', '2D8CEB']
  };
  const INKS = { peach: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', teal: '#94e2d5', sky: '#89dceb', lavender: '#b1aeff', pink: '#f5c2e7', red: '#f38ba8' };
  const LANES = [['g', 'Hits'], ['s', 'Snares'], ['x', 'Impacts'], ['b', 'Beats']];
  const CHOICES = { theme: Object.keys(THEMES), g: Object.keys(INKS), s: Object.keys(INKS), x: Object.keys(INKS), b: Object.keys(INKS), size: ['90', '100', '115', '130'], wave: ['full', 'layers', 'simple'], tint: [true, false], auto: [true, false] };
  const DEFAULTS = { theme: 'aebeat', g: 'peach', s: 'sky', x: 'red', b: 'lavender', size: '100', wave: 'layers', tint: true, auto: true };
  // lo guardado se trata como ajeno: cada valor tiene que ser uno de los posibles
  function clean(o) { const r = {}; for (const k in DEFAULTS) r[k] = o && typeof o === 'object' && CHOICES[k].includes(o[k]) ? o[k] : DEFAULTS[k]; return r; }
  function load() { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (_) { return clean(null); } }
  let P = load();
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  function colors() {
    const [, ...h] = THEMES[P.theme], [panel, mantle, well, raise, line, soft, text, accent] = h.map(x => '#' + x), own = P.theme == 'aebeat';
    const light = own ? '#b1aeff' : mix(accent, '#ffffff', .3), deep = own ? '#484b8c' : mix(accent, well, .52);
    return { panel, mantle, well, raise, line, soft, text, accent, light, deep, on: own || lum(accent) < .2 ? '#ffffff' : well, hover: mix(panel, raise, .45),
      lane: { g: INKS[P.g], s: INKS[P.s], x: INKS[P.x], b: INKS[P.b] } };
  }
  function apply() {
    const c = colors(), st = document.documentElement.style;
    for (const k in c) if (k != 'lane') st.setProperty('--' + k, c[k]);
    st.setProperty('--glow', `rgba(${rgb(c.light)},.42)`); st.setProperty('--ring', `rgba(${rgb(c.accent)},.35)`);
    if (window.Panel) window.Panel.restyle(Object.assign({ rgb, mix, wave: P.wave, tint: P.tint, size: +P.size / 100 }, c));
  }
  function set(k, v) { if (!CHOICES[k].includes(v)) return; P[k] = v; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (_) { } apply(); paint(); }
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  /* ---- ventana ---- */
  function build() {
    for (const id in THEMES) {
      const [name, ...h] = THEMES[id], b = el('button', 'theme'), s = el('span', 'mini'); b.dataset.v = id; b.setAttribute('role', 'radio');
      s.style.background = '#' + h[2]; const lit = '#' + h[7];
      [10, 18, 13, 24, 15, 21, 9, 16, 11].forEach((n, i) => { const q = el('i'); q.style.height = n + 'px'; q.style.background = i == 3 ? INKS.peach : i == 6 ? INKS.sky : lit; s.append(q); });
      b.append(s, el('span', '', name)); b.onclick = () => set('theme', id); $('themes').append(b);
    }
    for (const [k, name] of LANES) {
      const r = el('div', 'row'), g = el('div', 'inks'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', name + ' color');
      for (const i in INKS) { const b = el('button', 'ink'); b.dataset.k = k; b.dataset.v = i; b.title = i[0].toUpperCase() + i.slice(1); b.setAttribute('aria-label', b.title); b.setAttribute('role', 'radio'); b.style.setProperty('--c', INKS[i]); b.onclick = () => set(k, i); g.append(b); }
      r.append(el('span', '', name), g); $('lanes').append(r);
    }
    document.querySelectorAll('.pick button').forEach(b => b.onclick = () => set(b.parentNode.dataset.k, b.dataset.v));
    for (const k of ['tint', 'auto']) $('p-' + k).onclick = () => set(k, !P[k]);
    $('gear').onclick = open; $('p-close').onclick = () => $('prefs').close();
    $('prefs').addEventListener('click', e => { if (e.target == $('prefs')) $('prefs').close(); });
    $('p-reset').onclick = () => { P = clean(null); try { localStorage.removeItem(KEY); } catch (_) { } apply(); paint(); };
    $('p-author').onclick = () => window.openLink('author'); $('p-repo').onclick = () => window.openLink('repo');
    $('p-ver').textContent = `${window.APP.name} ${window.APP.version}`; $('p-check').onclick = () => action();
    paint();
  }
  function paint() {
    document.querySelectorAll('.theme').forEach(b => b.setAttribute('aria-checked', b.dataset.v == P.theme));
    document.querySelectorAll('.ink').forEach(b => b.setAttribute('aria-checked', P[b.dataset.k] == b.dataset.v));
    document.querySelectorAll('.pick button').forEach(b => b.setAttribute('aria-checked', P[b.parentNode.dataset.k] == b.dataset.v));
    for (const k of ['tint', 'auto']) $('p-' + k).setAttribute('aria-checked', P[k]);
  }
  function open() { if (!$('prefs').open) $('prefs').showModal(); }

  /* ---- actualizaciones ---- */
  let up = null, busy = false;
  function status(txt, btn) { $('p-status').textContent = txt; $('p-check').textContent = btn; $('p-check').disabled = busy; $('gear').classList.toggle('new', !!up); $('gear').title = up ? `Settings (version ${up.version} is available)` : 'Settings'; }
  async function look(quiet) {
    if (busy) return; busy = true; if (!quiet) status('Checking for updates…', 'Checking…');
    try { up = await window.Updater.check(window.APP); busy = false; up ? offer() : status(quiet ? '' : 'You have the latest version.', 'Check for updates'); }
    catch (e) { busy = false; status(quiet ? '' : e.message, 'Check for updates'); }
  }
  const canInstall = () => up && up.setup && navigator.platform.startsWith('Win') && window.Updater.node();
  function offer() { $('p-notes').textContent = up.notes; $('p-notes').hidden = !up.notes; status(`Version ${up.version} is available.`, canInstall() ? 'Install update' : 'Open download page'); }
  async function action() {
    if (!up) return look(false);
    const n = canInstall(); if (!n) return window.openLink('releases');
    busy = true; status('Downloading… 0%', 'Installing…');
    try {
      const f = await window.Updater.download(window.APP, up, n, q => { $('p-status').textContent = `Downloading… ${Math.round(q * 100)}%`; });
      await window.Updater.run(n, f); busy = false; status('The installer is open. Close After Effects to finish.', 'Install update');
    } catch (e) { busy = false; status(e.message, 'Try again'); }
  }
  window.Settings = { start() { build(); apply(); status('', 'Check for updates'); if (P.auto) look(true); }, clean, open, look, ink: k => P[k] };
})();
