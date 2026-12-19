// 18.12.2026 PC-Fassung Gefecht3D (Gregor: „damit nicht jeder das Spiel einfach kopieren kann … Lizenzen verkaufen“): Lizenzschlüssel, offline geprüft.
// Schlüssel = „G3D-“ + base64url( Nutzlast 5 Byte [Fassung 1, Lizenznummer uint32 BE] + Ed25519-Signatur 64 Byte ). Signiert wird ZWECK + Nutzlast.
// Erzeugt werden die Schlüssel nur mit Gregors privatem Schlüssel (tools/lizenz.mjs, Schlüsseldatei nie im Repo); hier steht nur der öffentliche Teil.
// Nur in der PC-Fassung (ZOMBI3D_PC=1) verlangt; das Home-Assistant-Add-on prüft nichts.
import crypto from 'node:crypto';
import fs from 'node:fs';

export const OEFFENTLICH = 'MCowBQYDK2VwAyEAu51ltw0N0O5WMVVxC6uEWamKZDC1aWZ4VYRuFZkmat8=';   // SPKI/DER, base64
const ZWECK = Buffer.from('Gefecht3D-Lizenz\0'), FASSUNG = 1;
const schluesselObjekt = b64 => crypto.createPublicKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'spki' });

// Text → { nr } oder null (Leerzeichen, Zeilenumbrüche und Groß/klein beim Präfix egal)
export function lizenzPruefen(text, oeffentlich = OEFFENTLICH) {
  const roh = String(text ?? '').replace(/\s+/g, '').replace(/^g3d-/i, '');
  if (!/^[A-Za-z0-9_-]{90,96}$/.test(roh)) return null;
  const b = Buffer.from(roh, 'base64url');
  if (b.length !== 69 || b[0] !== FASSUNG) return null;
  const nutz = b.subarray(0, 5), sig = b.subarray(5);
  try { return crypto.verify(null, Buffer.concat([ZWECK, nutz]), schluesselObjekt(oeffentlich), sig) ? { nr: nutz.readUInt32BE(1) } : null; } catch { return null; }
}

// Nur für tools/lizenz.mjs und Tests: Schlüssel zur Nummer mit einem privaten Schlüssel (KeyObject oder PEM)
export function lizenzErzeugen(nr, privat) {
  const nutz = Buffer.alloc(5); nutz[0] = FASSUNG; nutz.writeUInt32BE(nr >>> 0, 1);
  return 'G3D-' + Buffer.concat([nutz, crypto.sign(null, Buffer.concat([ZWECK, nutz]), privat)]).toString('base64url');
}

// Gespeicherte Lizenz im Datenordner (lizenz.txt): laden bzw. nach Prüfung speichern
export class LizenzDatei {
  constructor(datei, oeffentlich = OEFFENTLICH) { this.datei = datei; this.oeffentlich = oeffentlich; this.stand = null; try { this.stand = datei ? lizenzPruefen(fs.readFileSync(datei, 'utf8'), oeffentlich) : null; } catch { /* noch keine */ } }
  get gueltig() { return !!this.stand; }
  eintragen(text) {
    const s = lizenzPruefen(text, this.oeffentlich); if (!s) return null;
    if (this.datei) fs.writeFileSync(this.datei, String(text).replace(/\s+/g, '') + '\n', { mode: 0o600 });
    this.stand = s; return s;
  }
}
