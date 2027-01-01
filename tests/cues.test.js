'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { read, place } = require('../extension/js/cues.js');
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4)); return b; };
const chunk = (id, d) => Buffer.concat([Buffer.from(id), u32(d.length), d, Buffer.alloc(d.length & 1)]);
const fmt = (rate = 44100) => { const b = Buffer.alloc(16); b.writeUInt16LE(1, 0); b.writeUInt16LE(2, 2); b.writeUInt32LE(rate, 4); b.writeUInt32LE(rate * 4, 8); b.writeUInt16LE(4, 12); b.writeUInt16LE(16, 14); return chunk('fmt ', b); };
const info = app => chunk('LIST', Buffer.concat([Buffer.from('INFO'), chunk('ISFT', Buffer.from(app + '\0'))]));
/* igual que los escribe Edison: cue + LIST adtl con labl y ltxt */
function wav(points, { rate = 44100, tempo = 0, app = 'FL Studio 2026', extra = [] } = {}) {
  const parts = [fmt(rate), chunk('data', Buffer.alloc(64))];
  if (tempo) { const a = Buffer.alloc(24); a.writeFloatLE(tempo, 20); parts.push(chunk('acid', a)); }
  if (points.length) {
    parts.push(chunk('cue ', Buffer.concat([u32(points.length), ...points.map((p, i) => Buffer.concat([u32(i + 1, Math.round(p.t * rate)), Buffer.from('data'), u32(0, 0, Math.round(p.t * rate))]))])));
    parts.push(chunk('LIST', Buffer.concat([Buffer.from('adtl'), ...points.flatMap((p, i) => [p.name ? chunk('labl', Buffer.concat([u32(i + 1), Buffer.from(p.name + '\0')])) : Buffer.alloc(0), p.len ? chunk('ltxt', Buffer.concat([u32(i + 1, Math.round(p.len * rate)), Buffer.from('rgn '), u32(0, 0)])) : Buffer.alloc(0)])])));
  }
  const body = Buffer.concat([Buffer.from('WAVE'), ...parts, ...extra, info(app)]); return new Uint8Array(Buffer.concat([Buffer.from('RIFF'), u32(body.length), body]));
}
const song = o => Object.assign({ dur: 20, bpm: 130.2, phase: .01, marks: [] }, o), lanes = r => r.marks.map(m => m.k + m.t).join(' ');

test('reads names, times and lengths at any sample rate', () => {
  for (const rate of [44100, 48000, 96000]) {
    const r = read(wav([{ t: 3, name: 'Impact', len: 1.5 }, { t: 1, name: 'Hit' }, { t: 2.25 }], { rate, tempo: 130 }));
    assert.equal(r.app, 'FL Studio'); assert.equal(r.tempo, 130); assert.deepEqual(r.points.map(p => [+p.t.toFixed(4), p.name, +p.len.toFixed(3)]), [[1, 'Hit', 0], [2.25, '', 0], [3, 'Impact', 1.5]]);
  }
});
test('a song without markers keeps the automatic detection', () => {
  assert.equal(read(wav([])), null); assert.equal(read(wav([{ t: 0 }])), null); assert.equal(read(new Uint8Array(0)), null); assert.equal(read(new Uint8Array(Buffer.from('ID3 not a wav file'))), null);
  assert.equal(place(read(wav([{ t: 99, name: 'Hit' }])), song()), null);
});
test('the name decides the lane', () => {
  const r = place(read(wav([['Kick 1', 1], ['snare_02', 2], ['CLAP', 3], ['808', 4], ['Boom', 5], ['Drop', 6]].map(([name, t]) => ({ name, t })))), song());
  assert.equal(lanes(r), 'g1 s2 s3 g4 x5 g6'); assert.equal(r.marks[4].end, 6);
});
test('the sound never moves, adds or removes a marker', () => {
  const marks = [{ t: 1.01, k: 'g', n: 1 }, { t: 2.01, k: 's', n: 2 }, { t: 3.02, k: 'x', n: 1, end: 5 }, { t: 9, k: 'g', n: 1 }];
  const r = place(read(wav([1, 2, 3, 3.005, 7].map(t => ({ t })))), song({ marks })); assert.equal(lanes(r), 'g1 g2 g3 g3.005 g7');
  assert.equal(place(read(wav([{ t: 3, name: 'Impact' }])), song({ marks })).marks[0].end, 4);
});
test('only an exact repeat in the same lane is dropped', () => {
  const r = place(read(wav([{ t: 1 }, { t: 1.002, name: 'Snare' }, { t: 1.003 }, { t: 2 }, { t: 2 }, { t: 3, name: 'Hit' }, { t: 3, name: 'Snare' }])), song());
  assert.equal(lanes(r), 'g1 s1.002 g1.003 g2 g3 s3');
});
test('with playlist markers, clips never add anything', () => { // como sale de FL Studio 2026 con las dos casillas
  const clips = [{ t: 0, name: 'my song w intro', len: 3.2 }, { t: 2, name: 'Bass', len: 1.5 }, { t: 3.2, name: 'Explosion', len: 10.8 }, { t: 6, name: 'Snare', len: .2 }], flags = [{ t: 3.2, name: 'Auto' }, { t: 4.4, name: 'Auto #2' }, { t: 5, name: 'Auto #3' }];
  const r = place(read(wav([...clips, ...flags])), song({ marks: [{ t: 3.21, k: 'x', n: 1, end: 4.1 }] })); assert.equal(lanes(r), 'g3.2 g4.4 g5');
  assert.equal(lanes(place(read(wav([...clips, ...flags], { app: 'REAPER' })), song())), 'g2 x3.2 g3.2 g4.4 g5 s6'); // en otros programas una region se pone a mano
  assert.equal(place(read(wav([{ t: 0, name: 'my song', len: 180 }])), song()), null); // solo la cancion: se detecta como siempre
});
test('notes of a silent pattern are hits, and the channel name is the lane', () => {
  const r = place(read(wav([{ t: 0, name: 'my song', len: 20 }, { t: 1, name: 'Sampler', len: .2 }, { t: 2, name: 'Snare', len: .1 }, { t: 3, name: '808', len: 1.8 }])), song()); assert.equal(lanes(r), 'g1 s2 g3');
});
test("uses the project's tempo only when it matches the song", () => {
  const at = (tempo, o) => { const r = place(read(wav([{ t: 1, name: 'Hit' }], { tempo })), song(o)); return [r.bpm, r.phase]; };
  assert.deepEqual(at(130), [130, 0]); assert.deepEqual(at(65), [65, 0]); assert.deepEqual(at(130, { phase: .2 }), [130, .2]);
  assert.deepEqual(at(130, { bpm: 154 }), [154, .01]); assert.deepEqual(at(NaN), [130.2, .01]);
});
test('other programs are not called FL Studio', () => assert.equal(read(wav([{ t: 1, name: 'x' }], { app: 'REAPER' })).app, 'File'));
test('broken files never crash or hang it', () => {
  const ok = wav([{ t: 1, name: 'Hit' }, { t: 2, len: 1 }], { tempo: 130 }); let seed = 9; const r = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 4000; i++) { const b = ok.slice(0, r(4) ? ok.length : r(ok.length)); for (let j = 0; j < 6 && b.length; j++) b[r(b.length)] = r(3) ? r(256) : 255; const f = read(b); if (f) { const p = place(f, song()); if (p) for (const m of p.marks) assert.ok(m.t >= 0 && m.t < 20 && (m.k !== 'x' || m.end > m.t && m.end <= 20)); } }
  const big = Array.from({ length: 30000 }, (_, i) => ({ t: 1 + i / 100 })); assert.ok(read(wav(big)).points.length <= 20000);
});
