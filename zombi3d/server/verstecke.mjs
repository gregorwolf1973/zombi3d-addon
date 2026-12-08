// Verstecke (Schnittstelle für P7; P6 legt nur an, wie Zombies damit umgehen). Ein Raum meldet Orte an, an denen man sich verbergen kann (Schrank, Bett,
// Kofferraum, Gebüsch …). Wer versteckt ist, trägt lauf.versteckt = Versteck-Id: Zombies sehen ihn nicht (zombie_ki.mjs bemerkt); suchende Zombies sehen in
// Verstecken in der Nähe nach (ki_suchen.mjs) und holen ihn heraus (ZombieSystem.gefunden). Bots nutzen dieselben Funktionen: nahe → belegen → verlassen.
export class Verstecke {
  constructor() { this.liste = new Map(); }
  melden({ id, x, z, ebene = 0, art = 'versteck' }) { this.liste.set(id, { id, x, z, ebene, art, wer: null }); return this.liste.get(id); }
  entfernen(id) { this.liste.delete(id); }
  // Verstecke im Umkreis r, die nächsten zuerst; ebene = null: alle Geschosse; nurFrei: unbelegte
  nahe(x, z, r, ebene = null, nurFrei = false) {
    const aus = [];
    for (const v of this.liste.values()) { const d = Math.hypot(v.x - x, v.z - z); if (d <= r && (ebene === null || v.ebene === ebene) && !(nurFrei && v.wer)) aus.push({ v, d }); }
    return aus.sort((a, b) => a.d - b.d).map(e => e.v);
  }
  von(wer) { for (const v of this.liste.values()) if (v.wer === wer) return v; return null; }
  belegen(id, wer) { const v = this.liste.get(id); if (!v || (v.wer && v.wer !== wer)) return false; this.verlassen(wer); v.wer = wer; return true; }
  verlassen(wer) { const v = this.von(wer); if (v) v.wer = null; return !!v; }
  // Ein Zombie sieht nach: liefert, wer darin steckte (das Versteck ist danach leer), sonst null
  // findet (P7, server/versteckspiel.mjs): entscheidet, ob dieses Nachsehen jemanden entdeckt (Vorgabe: immer)
  durchsuchen(id, z = null) { const v = this.liste.get(id); if (!v?.wer || (this.findet && !this.findet(v, z))) return null; const w = v.wer; v.wer = null; return w; }
}
