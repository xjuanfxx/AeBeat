'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { analyze, SR } = require('../extension/js/analyzer.js');
let seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 1073741824 - 1; };
const noise = (n, v = .5) => Float32Array.from({ length: n }, () => rnd() * v), put = (x, y, t) => { const i = Math.round(t * SR); for (let j = 0; j < y.length && i + j < x.length; j++) x[i + j] += y[j]; };
const kick = () => { let p = 0; return Float32Array.from({ length: .16 * SR }, (_, i) => { const t = i / SR; p += 2 * Math.PI * (50 + 170 * Math.exp(-t * 45)) / SR; return Math.sin(p) * Math.exp(-t * 26); }); };
const snare = () => Float32Array.from({ length: .2 * SR }, (_, i) => { const t = i / SR; return .5 * Math.sin(2 * Math.PI * 200 * t) * Math.exp(-t * 28) + .8 * rnd() * Math.exp(-t * 20); });
const near = (list, t, d) => list.some(u => Math.abs(u - t) < d), at = (d, k) => d.marks.filter(m => m.k == k && m.n <= 3).map(m => m.t);
function sane(d) {
  JSON.stringify(d, (_, v) => { if (typeof v == 'number') assert.ok(Number.isFinite(v)); return v; });
  assert.ok(d.bpm >= 70 && d.bpm <= 180); for (const m of d.marks) assert.ok('gsx'.includes(m.k) && m.n >= 1 && m.n <= 5 && m.t >= 0 && m.t <= d.dur);
  for (const b of d.bands) assert.ok(b.every(v => v >= 0 && v <= 99));
}

test('rejects empty, short, silent and endless audio', () => {
  for (const x of [new Float32Array(0), noise(20000), new Float32Array(441000)]) assert.throws(() => analyze(x, 'x'));
  assert.throws(() => analyze({ length: 7200 * SR }, 'x'), /15 minutes/);
});
test('survives strange audio', () => {
  const click = new Float32Array(400000); click[200000] = 1;
  for (const x of [noise(60000), new Float32Array(441000).fill(1), click]) sane(analyze(x, 'x'));
});
test('survives NaN, infinity and huge samples', () => {
  const x = noise(200000); for (let i = 0; i < x.length; i += 7) x[i] = NaN; for (let i = 1; i < x.length; i += 9) x[i] = Infinity; x[5] = 1e30; sane(analyze(x, 'x'));
});
test('finds the tempo, every hit and every snare', () => {
  const x = new Float32Array(20 * SR), b = 60 / 130, hits = [], snares = [];
  for (let i = 0; i * b < 19; i++) if (i % 2) { snares.push(i * b); put(x, snare(), i * b); } else { hits.push(i * b); put(x, kick(), i * b); }
  const d = analyze(x, 'x'), g = at(d, 'g'), s = at(d, 's'); sane(d);
  assert.ok(Math.abs(d.bpm - 130) < .3 || Math.abs(d.bpm - 65) < .3, String(d.bpm));
  assert.ok(hits.filter(t => near(g, t, .025)).length >= hits.length - 1); assert.ok(snares.filter(t => near(s, t, .025)).length >= snares.length - 1);
});
test('marks where each sound starts, not where it is loudest', () => {
  const x = noise(20 * SR, .03), b = 60 / 97.5, T = { g: [], s: [] };
  const deep = () => { let p = 0; return Float32Array.from({ length: .42 * SR }, (_, i) => { const t = i / SR; p += 2 * Math.PI * (45 + 220 * Math.exp(-t * 60)) / SR; return .9 * Math.tanh(2.5 * Math.sin(p)) * Math.min(1, (.42 - t) * 20); }); };
  for (let i = 0; i * b < 18; i++) { T[i % 2 ? 's' : 'g'].push(i * b); put(x, i % 2 ? snare() : deep(), i * b); }
  const d = analyze(x, 'x'); sane(d);
  for (const k of 'gs') { const L = at(d, k); assert.ok(T[k].filter(t => near(L, t, .006)).length >= T[k].length - 1, k + ' ' + L.slice(0, 5)); }
});
test('puts the start of the grid on the beat', () => {
  const x = new Float32Array(16 * SR), b = 60 / 140; for (let t = .2; t < 15; t += b) put(x, kick(), t);
  const d = analyze(x, 'x'), off = Math.abs((d.phase - .2 + 10 * b + b / 2) % b - b / 2); assert.ok(off < .02, String(off));
});
test('finds an 808 that restarts over another one at the same volume', () => {
  const x = new Float32Array(16 * SR), q = 15 / 150, hits = [];
  for (let i = 0; i < 9; i++) for (const s of [0, 3]) hits.push(.5 + i * 16 * q + s * q);
  hits.forEach((t, i) => { const a = Math.round(t * SR), e = Math.min(x.length, Math.round((hits[i + 1] || 16) * SR)); for (let j = a; j < e; j++) { const u = (j - a) / SR; x[j] = .8 * Math.sin(2 * Math.PI * 52 * u) * Math.exp(-u * 1.5); } });
  const g = at(analyze(x, 'x'), 'g'); for (const t of hits) assert.ok(near(g, t, .02), `missing ${t}: ${g}`);
  assert.ok(g.length <= hits.length + 1, String(g));
});
