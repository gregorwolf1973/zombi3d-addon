// 24.12.2026 Sammeldatei der Töne für die PC-Fassung (tools/pc_paket.py): Pixabay und Sonniss erlauben ihre Aufnahmen im fertigen Spiel, aber nicht als einzelne Dateien.
// Liegt <assetDir>/toene.paket, liefert der Server die Töne daraus unter denselben Adressen (/assets/toene/<Datei>) aus dem Speicher. Auf HA gibt es die Datei nicht – dort ändert sich nichts.
// Aufbau: Kennung „G3DTON1\n“, Länge des Verzeichnisses (UInt32 LE), Verzeichnis (JSON [[Name, Bytes], …]), dann alle Dateien hintereinander; Verzeichnis und Daten mit MASKE verknüpft
// (kein Kopierschutz, nur damit kein Programm darin einzelne Tondateien erkennt).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const PAKET_DATEI = 'toene.paket';
const KENNUNG = Buffer.from('G3DTON1\n'), MASKE = 0xa7;
const TYP = { '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const maskiert = b => { const a = Buffer.allocUnsafe(b.length); for (let i = 0; i < b.length; i++) a[i] = b[i] ^ MASKE; return a; };

// dateien: [[Name, Buffer], …] → Buffer der Sammeldatei
export function packen(dateien) {
  const kopf = Buffer.from(JSON.stringify(dateien.map(([n, b]) => [n, b.length]))), laenge = Buffer.alloc(4); laenge.writeUInt32LE(kopf.length);
  return Buffer.concat([KENNUNG, laenge, maskiert(Buffer.concat([kopf, ...dateien.map(d => d[1])]))]);
}

// Buffer der Sammeldatei → Map Name → Buffer; beschädigt: Fehler
export function auspacken(roh) {
  const vorn = KENNUNG.length + 4;
  if (roh.length < vorn || !roh.subarray(0, KENNUNG.length).equals(KENNUNG)) throw new Error('keine Ton-Sammeldatei');
  const n = roh.readUInt32LE(KENNUNG.length), daten = maskiert(roh.subarray(vorn)), aus = new Map(); let p = n;
  for (const [name, bytes] of JSON.parse(daten.subarray(0, n).toString('utf8'))) { aus.set(name, daten.subarray(p, p + bytes)); p += bytes; }
  if (p !== daten.length) throw new Error('Ton-Sammeldatei unvollständig');
  return aus;
}

// Töne aus der Sammeldatei: Map (leer, wenn es keine gibt)
export function ladeTonpaket(assetDir) {
  const datei = path.join(assetDir, PAKET_DATEI);
  if (!fs.existsSync(datei)) return new Map();
  try { return auspacken(fs.readFileSync(datei)); } catch (e) { console.error(`Töne nicht lesbar (${datei}): ${e.message}`); return new Map(); }
}

// Express: /assets/toene/<Datei> aus der Sammeldatei, mit Teilabrufen (Musik springt im Stück) und Prüfsumme wie server/statisch.mjs
export function tonpaketAusliefern(app, toene) {
  if (!toene.size) return;
  const etags = new Map();
  app.get('/assets/toene/:datei', (req, res, next) => {
    const b = toene.get(req.params.datei); if (!b) return next();
    let etag = etags.get(req.params.datei); if (!etag) etags.set(req.params.datei, etag = `"${crypto.createHash('sha1').update(b).digest('base64url').slice(0, 22)}"`);
    res.set({ 'Content-Type': TYP[path.extname(req.params.datei).toLowerCase()] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=0', ETag: etag });
    if (req.headers['if-none-match'] === etag) return res.status(304).end();
    const teil = req.headers['if-range'] && req.headers['if-range'] !== etag ? undefined : req.range(b.length);
    if (teil === -1) return res.status(416).set('Content-Range', `bytes */${b.length}`).end();
    const t = Array.isArray(teil) && teil.type === 'bytes' && teil.length === 1 ? teil[0] : null, daten = t ? b.subarray(t.start, t.end + 1) : b;
    if (t) res.status(206).set('Content-Range', `bytes ${t.start}-${t.end}/${b.length}`);
    res.set('Content-Length', String(daten.length)).end(req.method === 'HEAD' ? undefined : daten);
  });
}
