'use strict';
/* El puente con After Effects: un nombre raro no puede convertirse en codigo, y host.jsx toca solo sus capas */
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '../extension', p), 'utf8');
function comp() {
  class CompItem { } class AVLayer { } class FootageItem { } class FileSource { }
  const undo = [], c = Object.assign(new CompItem(), { id: 1, name: 'Edit "1"', duration: 30, frameDuration: 1 / 24, list: [], undo });
  let id = 10; const layer = (o, base = {}) => { const keys = new Map(), l = Object.assign(base, { id: ++id, name: '', comment: '', label: 0, locked: false, selected: false, startTime: 0, inPoint: 0, outPoint: 30, stretch: 100, hasAudio: false, keys,
    remove() { assert.ok(!l.locked); c.list.splice(c.list.indexOf(l), 1); }, moveBefore(o) { c.list.splice(c.list.indexOf(l), 1); c.list.splice(c.list.indexOf(o), 0, l); },
    property: () => ({ get numKeys() { return keys.size; }, removeKey() { assert.ok(!l.locked); keys.delete([...keys.keys()].pop()); }, setValueAtTime(t, v) { assert.ok(!l.locked); keys.set(t, v); } }) }, o); c.list.unshift(l); return l; };
  Object.defineProperties(c, { numLayers: { get: () => c.list.length }, selectedLayers: { get: () => c.list.filter(l => l.selected) } });
  c.layer = i => c.list[i - 1]; c.layers = { addShape: () => layer({}) };
  const song = layer({ name: 'song.wav', hasAudio: true, startTime: 2, inPoint: 2, outPoint: 22, source: Object.assign(new FootageItem(), { footageMissing: false, mainSource: Object.assign(new FileSource(), { file: { fsName: 'C:\\a "b"\\ñ.wav' } }) }) }, new AVLayer());
  const box = { $: { global: {} }, CompItem, AVLayer, FootageItem, FileSource, MarkerValue: class { constructor(c) { this.comment = c; } }, app: { project: { activeItem: c, numItems: 1, item: () => c }, beginUndoGroup: n => undo.push(n), endUndoGroup: () => undo.push(0) } };
  vm.createContext(box); vm.runInContext(read('jsx/host.jsx'), box); return { c, song, layer, box, ae: box.$.global.AeBeat };
}
const lane = (k, marks, on = true) => ({ k, on, name: k, ink: 'peach', marks });

test('describes the song, whatever its name is', () => {
  const { ae, song } = comp(); song.name = 'x"); alert(1); // \u2028 音'; const r = ae.song(); assert.ok(/^[\x20-\x7e]*$/.test(r));
  assert.deepEqual(JSON.parse(r), { path: 'C:\\a "b"\\ñ.wav', name: song.name, comp: 1, layer: song.id });
});
test('finds the open composition when something else is selected in the project', () => {
  const { ae, box, c, song } = comp(); box.ViewerType = { VIEWER_COMPOSITION: 1 }; box.app.project.activeItem = {}; box.app.activeViewer = { type: 1, setActive: () => { box.app.project.activeItem = c; } };
  assert.equal(JSON.parse(ae.song()).layer, song.id); box.app.project.activeItem = {}; box.app.activeViewer.type = 2; assert.match(JSON.parse(ae.song()).error, /Open the composition/);
});
test('explains what is wrong instead of failing', () => {
  for (const [change, say] of [[o => o.song.stretch = -100, /backwards/], [o => o.song.timeRemapEnabled = true, /time remapping/], [o => o.song.source.footageMissing = true, /missing/], [o => o.c.list.length = 0, /no song/], [o => o.box.app.project.activeItem = null, /Open the composition/]]) { const o = comp(); change(o); assert.match(JSON.parse(o.ae.song()).error, say); }
});
test('places markers on the nearest frame, following the layer', () => {
  const { ae, c, song } = comp(); song.stretch = 200; const r = JSON.parse(ae.add({ comp: 1, layer: song.id, lanes: [lane('g', [[1, 0], [2.013, 0], [15, 0]]), lane('x', [[3, .5]])] }));
  assert.deepEqual(r, { added: 3, skipped: 1, comp: c.name }); const [g, x] = ['g', 'x'].map(k => c.list.find(l => l.comment == `AeBeat:${k}:${song.id}`));
  assert.deepEqual([...g.keys.keys()].map(t => Math.round(t * 24)), [96, 145]); assert.equal([...x.keys.values()][0].duration, 1); assert.deepEqual(c.undo, ['AeBeat: add markers', 0]);
});
test('adding again replaces only its own layers', () => {
  const { ae, c, song, layer } = comp(), mine = layer({ name: 'g' }); mine.keys.set(1, 'mine'); const add = (...l) => JSON.parse(ae.add({ comp: 1, layer: song.id, lanes: l }));
  add(lane('g', [[1, 0], [2, 0]]), lane('s', [[3, 0]])); c.list.find(l => l.comment.startsWith('AeBeat:s')).locked = true; song.selected = true;
  assert.equal(add(lane('g', [[4, 0]]), lane('s', [], false)).added, 1); assert.equal(c.list.length, 3); assert.equal(mine.keys.get(1), 'mine'); assert.ok(song.selected);
  c.list.splice(c.list.indexOf(song), 1); assert.match(add(lane('g', [[1, 0]])).error, /not in/);
});
test('removes its own layers, even locked, and nothing else', () => {
  const { ae, c, song, layer, box } = comp(), mine = layer({ name: 'g' }); mine.keys.set(1, 'mine'); const rm = () => JSON.parse(ae.remove());
  assert.deepEqual(rm(), { removed: 0, comp: c.name }); assert.equal(c.undo.length, 0); ae.add({ comp: 1, layer: song.id, lanes: [lane('g', [[1, 0], [2, 0]]), lane('s', [[3, 0]])] });
  c.list[0].locked = c.list.find(l => l.comment.startsWith('AeBeat:s')).locked = true; assert.equal(rm().removed, 3); assert.deepEqual(new Set(c.list), new Set([mine, song])); assert.equal(c.undo.at(-2), 'AeBeat: remove markers');
  box.app.project.activeItem = null; assert.match(rm().error, /Open the composition/);
});
test('data sent to After Effects never becomes code', async () => {
  const sent = [], window = { __adobe_cep__: { evalScript: (s, done) => { sent.push(s); done('{"added":1}'); } } };
  vm.runInNewContext(read('js/host.js'), { window, setTimeout, clearTimeout, navigator: { platform: 'Win32' }, location: { search: '' } }); const evil = { name: '");app.quit();//\u2028\\"音' }; await window.Host.add(evil);
  assert.ok(/^[\x20-\x7e]+$/.test(sent[0])); let got, quit = 0; vm.runInNewContext(sent[0], { $: { global: { AeBeat: { add: a => { got = a; } } } }, app: { quit: () => quit++ } });
  assert.equal(got.name, evil.name); assert.equal(quit, 0);
});
test('asks to restart Cinema 4D when the plugin in memory is older than the panel', async () => {
  const host = status => { const window = {}; vm.runInNewContext(read('js/host.js'), { window, navigator: { platform: 'Win32' }, location: { search: '?host=c4d' }, fetch: async () => ({ ok: status === 200, status, json: async () => ({ removed: 2 }) }) }); return window.Host; };
  await assert.rejects(host(404).remove(), /restart Cinema 4D/); await assert.rejects(host(500).remove(), /didn't answer/); assert.equal((await host(200).remove()).removed, 2);
});
test('claims the right keys on each system, so Delete never reaches the project', () => {
  const keys = platform => { let k; vm.runInNewContext(read('js/host.js'), { navigator: { platform }, location: { search: '' }, setTimeout, clearTimeout, window: { __adobe_cep__: { evalScript() { }, registerKeyEventsInterest: s => { k = JSON.parse(s); } } } }); return k; };
  const win = keys('Win32'), mac = keys('MacIntel'), has = (l, c) => l.some(k => k.keyCode === c && !k.ctrlKey && !k.metaKey);
  for (const c of [32, 46, 8, 27]) assert.ok(has(win, c)); for (const c of [49, 117, 51, 53]) assert.ok(has(mac, c));
  assert.equal(win.length, mac.length); assert.ok(mac.some(k => k.keyCode === 6 && k.metaKey) && !mac.some(k => k.ctrlKey) && !win.some(k => k.metaKey));
});
