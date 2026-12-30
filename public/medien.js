// Bilder verkleinern, Standbilder und Ton aus Videos holen. Alles passiert auf dem Gerät.
export const lies = blob => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(blob); });
export const ladeBild = src => new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error('Das Bild lässt sich nicht öffnen.')); i.src = src; });
export function male(q, max, guete = .82, a = null) {
  const w = q.videoWidth || q.naturalWidth || q.width, h = q.videoHeight || q.naturalHeight || q.height;
  a ||= { x: 0, y: 0, w, h };
  const f = Math.min(1, max / Math.max(a.w, a.h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(a.w * f)); c.height = Math.max(1, Math.round(a.h * f));
  const k = c.getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height);
  k.drawImage(q, a.x, a.y, a.w, a.h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', guete);
}
export async function ausDatei(f) {
  const u = URL.createObjectURL(f);
  try { return male(await ladeBild(u), 1600, .85); } finally { URL.revokeObjectURL(u); }
}
const warte = (z, ereignis, ms) => new Promise((ok, nein) => {
  const t = setTimeout(() => nein(new Error('Das Video lässt sich nicht öffnen.')), ms);
  z.addEventListener(ereignis, () => { clearTimeout(t); ok(); }, { once: true });
  z.addEventListener('error', () => { clearTimeout(t); nein(new Error('Dieses Videoformat kann der Browser nicht lesen.')); }, { once: true });
});
export async function standbilder(f, n = 9) {
  const v = document.createElement('video'), u = URL.createObjectURL(f), aus = [];
  Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
  try {
    const da = warte(v, 'loadeddata', 25000); v.src = u; v.load(); await da;
    await v.play().then(() => v.pause()).catch(() => { });
    const d = isFinite(v.duration) ? v.duration : 30;
    for (let i = 0; i < n; i++) {
      const fertig = warte(v, 'seeked', 8000); v.currentTime = d * (i + .5) / n;
      try { await fertig; aus.push(male(v, 1000, .72)); } catch { }
    }
  } finally { URL.revokeObjectURL(u); v.removeAttribute('src'); }
  if (!aus.length) throw new Error('Aus dem Video ließen sich keine Bilder holen.');
  return aus;
}
// Ton als 16-kHz-WAV in Stücken zu 40 Sekunden (Base64), höchstens 4 Minuten
export async function ton(f) {
  if (f.size > 150e6) return [];
  const A = window.AudioContext || window.webkitAudioContext, c = new A();
  let b; try { b = await c.decodeAudioData(await f.arrayBuffer()); } catch { return []; } finally { c.close(); }
  const s = Math.min(b.duration, 240), o = new OfflineAudioContext(1, Math.ceil(s * 16000), 16000), q = o.createBufferSource();
  q.buffer = b; q.connect(o.destination); q.start();
  const d = (await o.startRendering()).getChannelData(0), aus = [];
  if (!d.some(x => Math.abs(x) > .01)) return [];
  for (let i = 0; i < d.length; i += 640000) {
    const t = d.subarray(i, i + 640000), w = new DataView(new ArrayBuffer(44 + t.length * 2)), z = (p, x) => [...x].forEach((k, j) => w.setUint8(p + j, k.charCodeAt()));
    z(0, 'RIFF'); w.setUint32(4, 36 + t.length * 2, true); z(8, 'WAVEfmt '); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true);
    w.setUint32(24, 16000, true); w.setUint32(28, 32000, true); w.setUint16(32, 2, true); w.setUint16(34, 16, true); z(36, 'data'); w.setUint32(40, t.length * 2, true);
    t.forEach((x, j) => w.setInt16(44 + j * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
    aus.push((await lies(new Blob([w]))).split(',')[1]);
  }
  return aus;
}
