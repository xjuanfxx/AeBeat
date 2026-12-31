/* El motor del panel no abre AIFF. Aqui se pasa a WAV sin perder calidad. Devuelve null si no es AIFF;
   lanza un error si lo es pero no se puede leer. Ningun tamano del archivo se usa sin comprobarlo. */
(function (root) {
  'use strict';
  const LITTLE = { sowt: 1 }, FLOAT = { fl32: 4, FL32: 4, fl64: 8, FL64: 8 }, INT = { NONE: 0, twos: 0, sowt: 0, in24: 3, in32: 4 };
  function toWav(raw) {
    const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), id = i => String.fromCharCode(raw[i], raw[i + 1], raw[i + 2], raw[i + 3]), bad = () => new Error('Broken AIFF');
    if (raw.length < 12 || id(0) !== 'FORM' || !/^AIF[FC]$/.test(id(8))) return null;
    let c = null, at = -1, size = 0;
    for (let i = 12; i + 8 <= raw.length;) {
      const n = v.getUint32(i + 4), s = i + 8;
      if (id(i) === 'COMM' && n >= 18 && s + 18 <= raw.length) {
        // la frecuencia viene en 80 bits: exponente y mantisa
        c = { ch: v.getUint16(s), bits: v.getUint16(s + 6), rate: Math.round(v.getUint32(s + 10) * Math.pow(2, (v.getUint16(s + 8) & 0x7fff) - 16383 - 31)), kind: id(8) === 'AIFC' && n >= 22 && s + 22 <= raw.length ? id(s + 18) : 'NONE' };
      } else if (id(i) === 'SSND' && n >= 8 && s + 8 <= raw.length) { at = s + 8 + v.getUint32(s); size = Math.min(s + n, raw.length) - at; }
      i = s + n + (n & 1);
    }
    if (!c || at < 0 || size <= 0 || c.ch < 1 || c.ch > 32 || !(c.rate >= 3000 && c.rate <= 768000)) throw bad();
    const float = FLOAT[c.kind]; if (!float && !(c.kind in INT)) throw bad();
    const w = float || INT[c.kind] || Math.ceil(c.bits / 8); if (w < 1 || w > 8 || !float && w > 4) throw bad();
    const o = float ? 4 : w, count = Math.floor(size / (w * c.ch)) * c.ch, out = new Uint8Array(44 + count * o), d = new DataView(out.buffer); if (!count) throw bad();
    const text = (i, s) => { for (let k = 0; k < 4; k++) out[i + k] = s.charCodeAt(k); };
    text(0, 'RIFF'); d.setUint32(4, 36 + count * o, true); text(8, 'WAVE'); text(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, float ? 3 : 1, true); d.setUint16(22, c.ch, true);
    d.setUint32(24, c.rate, true); d.setUint32(28, c.rate * c.ch * o, true); d.setUint16(32, c.ch * o, true); d.setUint16(34, o * 8, true); text(36, 'data'); d.setUint32(40, count * o, true);
    if (w === 8) for (let i = 0; i < count; i++) d.setFloat32(44 + i * 4, v.getFloat64(at + i * 8), true);
    else if (LITTLE[c.kind]) out.set(raw.subarray(at, at + count * w), 44);
    else for (let i = 0; i < count; i++) for (let k = 0; k < w; k++) out[44 + i * w + k] = raw[at + i * w + w - 1 - k];
    if (w === 1) for (let i = 44; i < out.length; i++) out[i] ^= 128; // WAV de 8 bits va sin signo
    return out;
  }
  root.Aiff = { toWav };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Aiff;
})(typeof self !== 'undefined' ? self : globalThis);
