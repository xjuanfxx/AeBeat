'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { toWav } = require('../extension/js/aiff.js');
const chunk = (id, b) => { const h = Buffer.alloc(8); h.write(id, 'latin1'); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b, Buffer.alloc(b.length & 1)]); };
function aiff(data, { ch = 1, bits = 16, kind, rate = 44100 } = {}) {
  const c = Buffer.alloc(kind ? 24 : 18), e = Math.floor(Math.log2(rate)); c.writeUInt16BE(ch); c.writeUInt32BE(data.length / (ch * Math.ceil(bits / 8)), 2); c.writeUInt16BE(bits, 6); c.writeUInt16BE(16383 + e, 8); c.writeUInt32BE(rate * 2 ** (31 - e), 10); if (kind) c.write(kind, 18);
  const body = Buffer.concat([Buffer.from(kind ? 'AIFC' : 'AIFF'), chunk('NAME', Buffer.from('odd')), chunk('COMM', c), chunk('SSND', Buffer.concat([Buffer.alloc(8), data]))]);
  return new Uint8Array(chunk('FORM', body));
}
const wav = u => { const b = Buffer.from(u); return { b, format: b.readUInt16LE(20), ch: b.readUInt16LE(22), rate: b.readUInt32LE(24), bits: b.readUInt16LE(34), size: b.readUInt32LE(40), data: b.subarray(44) }; };

test('converts every AIFF layout without changing a sample', () => {
  const w = wav(toWav(aiff(Buffer.from([0x12, 0x34, 0xff, 0xfe]), { ch: 2, rate: 48000 }))); assert.deepEqual([w.format, w.ch, w.rate, w.bits, w.size, w.data.readInt16LE(0), w.data.readInt16LE(2)], [1, 2, 48000, 16, 4, 0x1234, -2]);
  assert.equal(wav(toWav(aiff(Buffer.from([0x80, 0, 1]), { bits: 24 }))).data.readIntLE(0, 3), -0x7fffff); assert.equal(wav(toWav(aiff(Buffer.from([0, 0x80]), { bits: 8 }))).data.toString('hex'), '8000');
  assert.equal(wav(toWav(aiff(Buffer.from([0x34, 0x12]), { kind: 'sowt' }))).data.readInt16LE(0), 0x1234);
  const f = Buffer.alloc(4), d = Buffer.alloc(8); f.writeFloatBE(.5); d.writeDoubleBE(-.25);
  assert.equal(wav(toWav(aiff(f, { bits: 32, kind: 'fl32' }))).data.readFloatLE(0), .5); assert.equal(wav(toWav(aiff(d, { bits: 64, kind: 'FL64' }))).data.readFloatLE(0), -.25);
});
test('leaves other formats alone and refuses compressed ones', () => {
  assert.equal(toWav(new Uint8Array(0)), null); assert.equal(toWav(new Uint8Array(Buffer.from('RIFF0000WAVEfmt '))), null); assert.throws(() => toWav(aiff(Buffer.alloc(8), { kind: 'ima4' })));
});
test('a broken file is an error, never a crash or a huge allocation', () => {
  const ok = aiff(Buffer.alloc(400, 7), { ch: 2 }); let seed = 7; const r = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 20000; i++) { const b = ok.slice(0, r(4) ? ok.length : r(ok.length)); for (let k = r(6); k >= 0; k--) if (b.length > 12) b[12 + r(Math.min(60, b.length - 12))] = r(256); try { const o = toWav(b); if (o) assert.ok(o.length <= b.length + 44); } catch (e) { assert.equal(e.message, 'Broken AIFF'); } }
});
