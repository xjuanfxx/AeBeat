/* Actualizaciones desde las Releases de GitHub.
   - La respuesta de GitHub solo aporta un numero de version (validado) y texto. Las direcciones se construyen aqui.
   - Solo HTTPS y solo servidores de GitHub, tambien en cada redireccion.
   - El instalador se ejecuta unicamente si coincide con su SHA-256, sin pasar por una consola. */
(function (root) {
  'use strict';
  const HOSTS = ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
  const MAX_SETUP = 300 * 1024 * 1024;

  function parse(v) {
    const m = typeof v === 'string' && /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v);
    return m ? m.slice(1).map(Number) : null;
  }
  function isNewer(a, b) {
    const x = parse(a), y = parse(b);
    if (!x || !y) return false;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  }
  function allowed(url) {
    try { const u = new URL(url); return u.protocol === 'https:' && !u.port && !u.username && !u.password && HOSTS.includes(u.hostname); }
    catch (_) { return false; }
  }

  /* -> null si no hay nada nuevo, o {version, notes, setup}. Lanza un Error con un mensaje para el usuario. */
  async function check(app, fetcher) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000);
    try {
      let r;
      try {
        r = await (fetcher || fetch)(`https://api.github.com/repos/${app.repo}/releases/latest`,
          { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', cache: 'no-store', redirect: 'follow', signal: stop.signal });
      } catch (_) { throw new Error("Couldn't reach GitHub. Check your connection and try again."); }
      if (r.status === 404) return null; // todavia no hay releases
      if (r.status === 403 || r.status === 429) throw new Error('GitHub is limiting requests. Try again in an hour.');
      if (!r.ok) throw new Error(`GitHub answered with error ${Number(r.status) || 0}. Try again later.`);
      let j;
      try { j = await r.json(); } catch (_) { throw new Error("GitHub's answer couldn't be read. Try again later."); }
      const tag = j && j.tag_name;
      if (!parse(tag) || !isNewer(tag, app.version)) return null;
      const names = Array.isArray(j.assets) ? j.assets.map(a => a && a.name) : [], file = `${app.name}-Setup.exe`;
      return { version: parse(tag).join('.'), tag, notes: typeof j.body === 'string' ? j.body.slice(0, 1200) : '',
        setup: names.includes(file) && names.includes(file + '.sha256') };
    } finally { clearTimeout(timer); }
  }

  function get(https, url, limit, progress, hops) {
    return new Promise((ok, bad) => {
      if (!allowed(url)) return bad(new Error('The download pointed outside GitHub, so it was stopped.'));
      const req = https.get(url, { headers: { 'User-Agent': 'updater' } }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          if (!hops) return bad(new Error('The download was redirected too many times.'));
          let next; try { next = new URL(res.headers.location, url).href; } catch (_) { return bad(new Error('The download address is not valid.')); }
          return get(https, next, limit, progress, hops - 1).then(ok, bad);
        }
        if (res.statusCode !== 200) { res.resume(); return bad(new Error("The update couldn't be downloaded. Try again later.")); }
        const total = Number(res.headers['content-length']) || 0, parts = []; let n = 0;
        res.on('data', b => { n += b.length; if (n > limit) return req.destroy(new Error('The download is larger than expected, so it was stopped.')); parts.push(b); if (progress && total) progress(Math.min(1, n / total)); });
        res.on('end', () => total && n !== total ? bad(new Error('The download was cut short. Try again.')) : ok(Buffer.concat(parts)));
        res.on('aborted', () => bad(new Error('The download was cut short. Try again.')));
      });
      req.on('error', bad);
      req.setTimeout(30000, () => req.destroy(new Error('The download stopped responding. Try again.')));
    });
  }

  /* Descarga y comprueba el instalador. Devuelve su ruta. */
  async function download(app, up, node, progress) {
    if (!parse(up.tag)) throw new Error('The version number is not valid.');
    const file = `${app.name}-Setup.exe`, base = `https://github.com/${app.repo}/releases/download/${up.tag}/${file}`;
    const sum = (await get(node.https, base + '.sha256', 1024, null, 5)).toString('utf8').trim().split(/\s+/)[0].toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sum)) throw new Error('The checksum file is not valid, so nothing was installed.');
    const data = await get(node.https, base, MAX_SETUP, progress, 5);
    if (node.crypto.createHash('sha256').update(data).digest('hex') !== sum) throw new Error("The download doesn't match its checksum, so nothing was installed.");
    // carpeta nueva y propia: en %TEMP% suelto, otra app podria dejar un DLL junto al instalador
    const dir = node.fs.mkdtempSync(node.path.join(node.os.tmpdir(), app.name + '-')), out = node.path.join(dir, file);
    node.fs.writeFileSync(out, data, { flag: 'wx' });
    return out;
  }
  function run(node, path) {
    return new Promise((ok, bad) => {
      const p = node.child_process.spawn(path, ['--update'], { detached: true, stdio: 'ignore', shell: false });
      p.once('error', () => bad(new Error("The installer couldn't be opened."))); p.once('spawn', ok); setTimeout(ok, 3000); p.unref();
    });
  }
  /* Node solo existe dentro de After Effects */
  function node() {
    const q = root.cep_node && root.cep_node.require || (typeof root.require === 'function' ? root.require : null);
    if (!q) return null;
    const n = {}; for (const m of ['https', 'crypto', 'fs', 'path', 'os', 'child_process']) n[m] = q(m);
    return n;
  }
  const API = { parse, isNewer, allowed, check, download, run, node };
  root.Updater = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
