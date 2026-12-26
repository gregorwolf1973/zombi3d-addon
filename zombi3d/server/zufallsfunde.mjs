// Zufallsfunde (nur für Menschen, nicht für Bots und AFK-Vertretungen; alles entscheidet der Server): beim ersten Einsteigen in ein Fahrzeug, beim ersten
// Verstecken in einem Versteck (je Fahrzeug bzw. Versteck und Spiel ein einziger Versuch, ob etwas kommt oder nicht) und selten bei erledigten Zombies (der Fund
// liegt beim Körper). Funde gehen ins Inventar, was nicht passt, liegt daneben am Boden. Chancen und Schalldämpfer in der Verwaltung (Gruppe „Zufallsfunde“,
// 0 = aus). Nie ein großes Medikit. Welche Orte schon dran waren, steht in server/spielstand.mjs (bleibt, wenn alle gehen; beginnt mit dem neuen Spiel neu).
import { GEGENSTAENDE, munitionsItem } from '../gemeinsam/gegenstaende.mjs';
import { zufallStand } from './spielstand.mjs';

// Gewichte je Fundart (der Schalldämpfer kommt davor mit eigenem Anteil)
export const ZUFALL_LISTEN = {
  fahrzeug: { mun: 40, verband: 25, taschenlampe: 12, funkgeraet: 8, benzin: 15 },
  versteck: { mun: 45, verband: 35, taschenlampe: 12, funkgeraet: 8 },
  zombie: { mun: 70, verband: 30 },
};
export const ZOMBIE_DAEMPFER_ANTEIL = 0.25;   // bei Zombies „ganz selten“: ein Viertel des Anteils sonst
const NUR_EINMAL = new Set(['taschenlampe', 'funkgeraet']);   // wer eins trägt, findet kein zweites
const FAHRZEUG_ORT = { panzer: 'Im Staufach', lkw: 'Im Staufach', pkw: 'Im Handschuhfach', polizei: 'Im Handschuhfach', laster: 'Im Handschuhfach', bus: 'Unter einem Sitz', feuerwehr: 'Im Gerätefach', rtw: 'Im Handschuhfach' };
const VERSTECK_ORT = { schrank: 'Im Schrank', bett: 'Unter dem Bett' };
const KOERPER_ABSTAND = 0.6;   // m neben dem Zombie, zum Schützen hin (sonst verdeckt der Körper den Fund)

export class ZufallsFunde {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; }
  get einst() { return this.raum.einst.zufall; }
  mensch(sid) { const l = this.raum.lauf.get(sid); return l && !l.bot && !l.afkBot ? l : null; }

  // Erster Versuch an diesem Ort? Merkt ihn sich; liefert true, wenn jetzt auch etwas kommt
  versuch(merker, ort, chance) {
    const schluessel = `${this.raum.einst.level}:${ort}`; if (!(chance > 0) || merker.has(schluessel)) return false;
    merker.add(schluessel); return this.rnd() < chance;
  }
  // Was liegt da? { id, n }. menge = Anteil der üblichen Munitionsmenge je Fund
  ziehe(art, l, daempferAnteil, menge = 1) {
    if (this.rnd() < daempferAnteil && zufallStand.daempfer < this.einst.daempferMax) { zufallStand.daempfer++; return { id: 'schalldaempfer', n: 1 }; }
    const wahl = Object.entries(ZUFALL_LISTEN[art]).filter(([id]) => !(NUR_EINMAL.has(id) && l.inv.zaehle(id)));
    let r = this.rnd() * wahl.reduce((s, [, g]) => s + g, 0);
    const id = (wahl.find(([, g]) => (r -= g) < 0) ?? wahl[0])[0];
    if (id !== 'mun') return { id, n: 1 };
    const arten = [...new Set(l.w.plaetze.filter(Boolean).map(p => p.art))].filter(a => GEGENSTAENDE[munitionsItem(a)]);   // passend zu den getragenen Schusswaffen, ohne Waffe: Pistole. 26.12. MG5, G28, Panzerfaust … haben kein Päckchen (Serverfehler beim Einsteigen)
    const mun = munitionsItem(arten.length ? arten[Math.floor(this.rnd() * arten.length)] : 'pistole');
    return { id: mun, n: Math.ceil(GEGENSTAENDE[mun].fund * menge) };
  }
  // ins Inventar, der Rest an der Stelle { x, z, e } auf den Boden; liefert den Meldungstext
  geben(l, item, wo, ort, neben) {
    const k = l.inv.hinzu(item.id, item.n), rest = item.n - k;
    if (rest > 0) this.raum.boden.legeHin({ id: item.id, n: rest }, wo.x, wo.z, wo.e ?? 0);
    l.w.aenderung = true;
    return `${ort} gefunden: ${name(item)}${rest ? ` – Inventar voll, ${k ? 'der Rest ' : ''}liegt ${neben}` : ''}`;
  }

  // Ein Mensch ist in das Fahrzeug f gestiegen; vorher = Stelle, an der er stand. Liefert den Meldungstext oder null
  fahrzeug(sid, f, vorher) {
    const l = this.mensch(sid), e = this.einst; if (!l || !this.versuch(zufallStand.fahrzeuge, f.k, e.fahrzeug)) return null;
    return this.geben(l, this.ziehe('fahrzeug', l, f.art === 'polizei' ? e.daempferPolizei : e.daempfer), vorher, FAHRZEUG_ORT[f.klasse] ?? 'Im Fahrzeug', 'neben dem Fahrzeug');
  }
  // Ein Mensch hat sich im Versteck v verkrochen; vorher = Stelle, an der er stand
  versteck(sid, v, vorher) {
    const l = this.mensch(sid), e = this.einst; if (!l || !this.versuch(zufallStand.verstecke, v.id, e.versteck)) return null;
    return this.geben(l, this.ziehe('versteck', l, e.daempfer, 0.5), vorher, VERSTECK_ORT[v.art] ?? 'Im Versteck', 'davor');
  }
  // Der Zombie z wurde von jager erledigt: selten liegt etwas beim Körper (aufheben wie alles am Boden)
  zombie(z, jager) {
    const l = this.mensch(jager), e = this.einst; if (!l || !(e.zombie > 0) || !(this.rnd() < e.zombie)) return null;
    const item = this.ziehe('zombie', l, e.daempfer * ZOMBIE_DAEMPFER_ANTEIL, 0.5), d = Math.hypot(l.x - z.x, l.z - z.z) || 1;
    let x = z.x + (l.x - z.x) / d * KOERPER_ABSTAND, y = z.z + (l.z - z.z) / d * KOERPER_ABSTAND;
    if (this.raum.welt.kollision.blockiert(x, y, 0.2, z.ebene ?? 0)) { x = z.x; y = z.z; }
    const b = this.raum.boden.legeHin(item, x, y, z.ebene ?? 0);
    this.raum.clientSenden(jager, 'meldung', `Beim Zombie liegt etwas: ${name(item)}`);
    return b;
  }
}
const name = item => GEGENSTAENDE[item.id].name + (item.n > 1 ? ' × ' + item.n : '');
