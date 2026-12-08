// Binärformat der Häuser (tools/haeuser.py): u32 Länge, JSON-Kopf { name: [Typ, Versatz, Bytes, (Werte je Instanz)] }, Datenblock.
// welt/kacheln/h_<i>_<j>.bin = Netze der Häuser einer Kachel, welt/haeuser_inst.bin = alle Fenster/Läden/Türen/Tore samt Kachelnummer (t_<art>).
const ARTEN = { f4: Float32Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array };

// buf: ArrayBuffer → { kopf, feld(name) → TypedArray (Sicht, keine Kopie), schritt(name) → Werte je Instanz }
export function binLesen(buf) {
  const hl = new DataView(buf).getUint32(0, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), basis = 4 + hl;
  return {
    kopf,
    feld(name) { const [dt, off, len] = kopf[name], A = ARTEN[dt]; return new A(buf, basis + off, len / A.BYTES_PER_ELEMENT); },
    schritt(name) { return kopf[name][3] ?? 0; },
  };
}
// Instanzliste `fenster` | `laden` | `tuer` | `tor`: { a (Float32), st, n, kachel (Uint16 je Instanz) }
export function instanzenVon(bin, art) {
  const a = bin.feld('i_' + art), st = bin.schritt('i_' + art);
  return { a, st, n: st ? a.length / st : 0, kachel: bin.feld('t_' + art) };
}
// Instanznummern je Kachel: { <k>: [i, …] }
export function jeKachel(kachel) {
  const aus = new Map();
  for (let i = 0; i < kachel.length; i++) { let l = aus.get(kachel[i]); if (!l) aus.set(kachel[i], l = []); l.push(i); }
  return aus;
}
