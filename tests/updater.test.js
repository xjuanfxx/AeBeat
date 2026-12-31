'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const U = require('../extension/js/updater.js'), { APP } = require('../extension/js/app.js');
const app = { ...APP, version: '1.2.3' }, DL = `https://github.com/${APP.repo}/releases/download/v2.0.0/${APP.name}-Setup.exe`;
const reply = (body, status = 200) => async () => ({ ok: status < 400, status, json: async () => { if (body instanceof Error) throw body; return body; } });
/* https falso: {url: {status, location, body, length}} */
function net(map, seen = []) {
  return { seen, get(url, _o, cb) {
    seen.push(url); const req = new EventEmitter(); req.setTimeout = () => { }; req.destroy = e => { req.dead = 1; if (e) req.emit('error', e); };
    setImmediate(() => { const a = map[url] || { status: 404 }, res = new EventEmitter(); res.statusCode = a.status || 200; res.resume = () => { }; res.headers = { location: a.location, 'content-length': a.length ?? (a.body ? a.body.length : 0) };
      cb(res); if (a.body) for (let i = 0; i < a.body.length && !req.dead; i += 4096) res.emit('data', a.body.subarray(i, i + 4096)); if (!req.dead) res.emit('end'); });
    return req;
  } };
}
const node = https => ({ https, crypto, fs, os, path }), exe = Buffer.from('fake installer '.repeat(2000)), sha = b => Buffer.from(crypto.createHash('sha256').update(b).digest('hex') + '  AeBeat-Setup.exe\n');

test('compares versions as numbers', () => {
  assert.ok(U.isNewer('v1.10.0', '1.9.9')); assert.ok(!U.isNewer('1.2.3', '1.2.3')); assert.ok(!U.isNewer('1.2.2', '1.2.3'));
  for (const v of ['../../evil', '9.9.9/../../x', '9.9', '9.9.9-rc', '9.9.9\n', '', null, {}, 99999]) assert.ok(!U.isNewer(v, '1.0.0'), String(v));
});
test('only HTTPS on GitHub hosts', () => {
  assert.ok(U.allowed(DL));
  for (const u of ['http://github.com/x', 'https://github.com.evil.com/x', 'https://github.com@evil.com/x', 'https://evil.com/github.com', 'https://github.com:444/x', 'file:///c:/x.exe', 'javascript:alert(1)', '']) assert.ok(!U.allowed(u), u);
});
test('check: new version, same version, no releases', async () => {
  const f = `${APP.name}-Setup.exe`;
  assert.deepEqual(await U.check(app, reply({ tag_name: 'v2.0.0', body: 'Notes', assets: [{ name: f }, { name: f + '.sha256' }], html_url: 'https://evil.com' })), { version: '2.0.0', tag: 'v2.0.0', notes: 'Notes', setup: true });
  assert.equal(await U.check(app, reply({ tag_name: 'v1.2.3' })), null); assert.equal(await U.check(app, reply({}, 404)), null);
  for (const j of [null, [], 'x', { tag_name: { a: 1 } }, { tag_name: 'v9.9.9/../..' }]) assert.equal(await U.check(app, reply(j)), null);
  const odd = await U.check(app, reply({ tag_name: '3.0.0', body: { a: 1 }, assets: [null, 5] })); assert.equal(odd.setup, false); assert.equal(odd.notes, '');
});
test('check: failures give a readable message', async () => {
  await assert.rejects(U.check(app, async () => { throw new TypeError('x'); }), /Couldn't reach GitHub/);
  await assert.rejects(U.check(app, reply({}, 403)), /limiting/); await assert.rejects(U.check(app, reply({}, 500)), /error 500/); await assert.rejects(U.check(app, reply(new Error('bad'))), /couldn't be read/);
});
test('download: follows GitHub, verifies and saves', async () => {
  const cdn = 'https://release-assets.githubusercontent.com/f?a=1', h = net({ [DL + '.sha256']: { body: sha(exe) }, [DL]: { status: 302, location: cdn }, [cdn]: { body: exe } }), seen = [];
  const p = await U.download(app, { tag: 'v2.0.0' }, node(h), v => seen.push(v));
  assert.deepEqual(fs.readFileSync(p), exe); assert.equal(seen.at(-1), 1); fs.rmSync(path.dirname(p), { recursive: true });
});
test('download: refuses anything suspicious', async () => {
  const go = (m, tag = 'v2.0.0') => U.download(app, { tag }, node(net(m)));
  await assert.rejects(go({ [DL + '.sha256']: { body: sha(Buffer.from('other')) }, [DL]: { body: exe } }), /doesn't match/);
  await assert.rejects(go({ [DL + '.sha256']: { body: Buffer.from('<html>') } }), /checksum file/);
  await assert.rejects(go({ [DL + '.sha256']: { body: sha(exe) }, [DL]: { status: 302, location: 'https://evil.com/x.exe' } }), /outside GitHub/);
  await assert.rejects(go({ [DL + '.sha256']: { body: sha(exe) }, [DL]: { status: 302, location: 'http://github.com/x.exe' } }), /outside GitHub/);
  await assert.rejects(go({ [DL + '.sha256']: { status: 302, location: DL + '.sha256' } }), /too many times/);
  await assert.rejects(go({ [DL + '.sha256']: { body: Buffer.alloc(5000, 97) } }), /larger/);
  await assert.rejects(go({ [DL + '.sha256']: { body: sha(exe) }, [DL]: { body: exe, length: exe.length + 5 } }), /cut short/);
  await assert.rejects(go({}, 'v2.0.0/../../x'), /version number/);
});
test('run: a missing installer is an error, not a crash', async () => {
  await assert.rejects(U.run({ child_process: require('node:child_process') }, path.join(os.tmpdir(), 'does-not-exist.exe')), /couldn't be opened/);
});
