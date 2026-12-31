/* Une la pagina con el panel de la demo: el titulo late con la musica y la pagina toma el tema del panel. */
(function () {
  'use strict';
  const frame = document.getElementById('panel'), root = document.documentElement, KEY = 'aebeat.settings';
  // aqui no hace falta que el panel busque actualizaciones
  try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; s.auto = false; localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { }

  let done = false;
  function join() {
    const win = frame.contentWindow, doc = frame.contentDocument;
    if (done || !doc || !win.SONG || !doc.querySelector('.theme')) return;
    done = true;
    const beats = doc.querySelector('#mod-b.off .pow'); if (beats) beats.click(); // la demo ensena los cuatro carriles
    const time = doc.getElementById('time'), play = doc.getElementById('play'), song = win.SONG;
    // la rueda y el dedo mueven la pagina; con Shift o Ctrl, la onda
    win.addEventListener('wheel', e => { if (!e.shiftKey && !e.ctrlKey) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    doc.getElementById('cv').style.touchAction = 'pan-y';

    const lines = [...document.querySelectorAll('.line')].map(el => ({ el, k: el.dataset.k })), beat = 60 / song.bpm;
    const at = { g: song.marks.filter(m => m.k == 'g' && m.n <= 3).map(m => m.t), s: song.marks.filter(m => m.k == 's' && m.n <= 3).map(m => m.t) };
    const since = (k, t) => { if (k == 'b') return (t - song.phase) % beat; let last = -1; for (const v of at[k]) { if (v > t) break; last = v; } return last < 0 ? 9 : t - last; };
    let running = false;
    const now = () => { const [m, s] = time.textContent.split(':'); return m * 60 + +s; };
    function tick() {
      running = play.getAttribute('aria-label') == 'Pause';
      for (const { el, k } of lines) el.style.setProperty('--v', running ? Math.exp(-since(k, now()) * 9).toFixed(3) : 0);
      if (running) requestAnimationFrame(tick);
    }
    new win.MutationObserver(() => { if (!running) tick(); }).observe(play, { attributes: true, attributeFilter: ['aria-label'] });

    // colores
    const names = ['panel', 'mantle', 'well', 'raise', 'line', 'text', 'soft', 'accent', 'light', 'on'], box = document.getElementById('themes'), from = doc.documentElement;
    const buttons = [...doc.querySelectorAll('.theme')].map(b => {
      const own = document.createElement('button'), mini = b.querySelector('.mini');
      own.type = 'button'; own.title = b.textContent.trim(); own.setAttribute('aria-label', own.title);
      own.style.setProperty('--p', mini.style.background); own.style.setProperty('--a', mini.firstChild.style.background);
      own.onclick = () => b.click(); box.append(own); return [own, b];
    });
    function paint() {
      for (const n of names) { const v = from.style.getPropertyValue('--' + n); if (v) root.style.setProperty('--' + n, v); }
      for (const k of ['g', 's', 'x', 'b']) root.style.setProperty('--' + k, { peach: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', teal: '#94e2d5', sky: '#89dceb', lavender: '#b1aeff', pink: '#f5c2e7', red: '#f38ba8' }[win.Settings.ink(k)]);
      requestAnimationFrame(() => { for (const [own, b] of buttons) own.setAttribute('aria-pressed', b.getAttribute('aria-checked') == 'true'); });
    }
    new win.MutationObserver(paint).observe(from, { attributes: true, attributeFilter: ['style'] });
    paint(); box.hidden = false;
  }
  frame.addEventListener('load', join); join();
})();
