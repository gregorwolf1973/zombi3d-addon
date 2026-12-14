// 12.12. Gregor: Die Scharfschützen-Warnung (server/scharfmeldung.mjs, Text immer deutsch) wird gesprochen – aus drei Bausteinen in der Sprache des Spielers
// (client/toene/scharf/<de|en>_achtung.ogg, _m<n>.ogg 10 … 500 m, _r<i>.ogg 0 = Nord … 7 = Nordwest; erzeugt mit tools/scharf_stimme.py), zu einem Puffer zusammengesetzt.
export const SCHARF_MUSTER = /Achtung, Scharfschütze! (\d+) Meter (\S+?)!/;
export const SCHARF_RICHTUNG = Object.freeze(['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest']);

// Dateien für diesen Meldungstext (null = keine Scharfschützen-Warnung)
export function scharfTeile(text, en = false) {
  const m = typeof text === 'string' ? SCHARF_MUSTER.exec(text) : null, r = m ? SCHARF_RICHTUNG.indexOf(m[2]) : -1;
  if (r < 0) return null;
  const n = Math.min(500, Math.max(10, Math.round(Number(m[1]) / 10) * 10)), s = en ? 'en' : 'de';
  return [`scharf/${s}_achtung.ogg`, `scharf/${s}_m${n}.ogg`, `scharf/${s}_r${r}.ogg`];
}

// lädt die Bausteine, legt sie hintereinander und spielt sie als Funkspruch; false = nichts gesprochen (dann piept der Aufrufer)
// eigener Lader wie client/ausbilder.mjs (toene/<ordner>/…): ton.laden kennt keine Unterordner (gemeinsam/toene.mjs dateiPfad kodiert den Schrägstrich)
const puffer = new Map();
function hole(ton, d) {
  if (!puffer.has(d)) puffer.set(d, fetch('toene/' + d).then(r => (r.ok ? r.arrayBuffer() : null)).then(a => a && ton.listener.context.decodeAudioData(a)).catch(() => null)
    .then(b => { if (!b) puffer.delete(d); return b; }));
  return puffer.get(d);
}
export async function scharfSprechen(ton, teile) {
  if (!ton?.listener) return false;
  const bufs = await Promise.all(teile.map(d => hole(ton, d)));
  if (bufs.some(b => !b)) return false;
  const ctx = ton.listener.context, rate = bufs[0].sampleRate, laenge = bufs.reduce((s, b) => s + b.length, 0), aus = ctx.createBuffer(1, laenge, rate);
  let pos = 0;
  for (const b of bufs) { aus.getChannelData(0).set(b.getChannelData(0), pos); pos += b.length; }
  const name = teile.join('+'); ton.dateien.set(name, aus);
  const ok = ton.spiele('funk', null, 1, 1, { eigen: true, datei: name });
  ton.dateien.delete(name);
  return ok;
}
