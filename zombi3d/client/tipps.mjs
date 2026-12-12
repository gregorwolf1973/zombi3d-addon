// 0.99.81 Paket 2 Neulingshilfe: kurze Tipps in den ersten Minuten, ausgelöst durch Zeit oder Ereignis (erster Auftrag, erster Treffer, am Boden …).
// Jeder Tipp erscheint je Browser nur einmal (localStorage SCHLUESSEL), höchstens einer zugleich, ZEIGEN s lang, dann der nächste aus der Warteschlange.
// Spielmenü: „Tipps für Einsteiger“ (einst.tipps); wer es wieder anschaltet, bekommt alle Tipps noch einmal. Texte für Tastatur und Touch getrennt.
const SCHLUESSEL = 'zombi3d.tipps', ZEIGEN = 11, ABSTAND = 4;

// id → { k: nur im Krieg, z: s Spielzeit (ohne: nur über ereignis()), t: Tastatur, h: Touch (ohne: wie t) }
export const TIPPS = {
  start: { z: 6, t: 'Willkommen! WASD laufen, Maus umsehen, linke Maustaste feuern, R nachladen. F3 zeigt alle Tasten.', h: 'Willkommen! Links laufen, rechts wischen zum Umsehen, rechts unten feuern. Weitere Knöpfe am Rand, Einstellungen im Menü.' },
  auftrag: { k: 1, t: 'Neuer Auftrag: Er steht rechts oben, das Ziel ist auf der Karte markiert (M). Erfüllte Aufträge bringen Nachschub für alle.', h: 'Neuer Auftrag: Er steht rechts oben, das Ziel ist auf der Karte markiert (Eckkarte antippen). Erfüllte Aufträge bringen Nachschub für alle.' },
  erfuellt: { k: 1, t: 'Nach einigen Aufträgen beginnt eine neue Runde, der Feind wird stärker. Nach der letzten Runde kommt der Endkampf – haltet ihn auf, dann habt ihr gewonnen.' },
  getroffen: { t: 'Unter Beschuss? Y legt dich hin, liegend bist du schwerer zu treffen. H legt einen Verband an.', h: 'Unter Beschuss? „Hinlegen“ macht dich schwerer zu treffen, „Verband“ heilt.' },
  unten: { t: 'Du liegst am Boden. Ein Mitspieler oder Bot mit großem Medikit kann dich aufrichten (E halten).' },
  untenKrieg: { k: 1, t: 'Liegen alle Mitspieler der Bundeswehr zugleich am Boden, ist der Einsatz verloren – bleibt zusammen.' },
  bots: { z: 100, t: 'Bots kämpfen mit dir. Mit Q gibst du ihnen Befehle, zum Beispiel Feuerschutz oder Haus sichern.', h: 'Bots kämpfen mit dir. Über „Befehle“ sagst du ihnen, was sie tun sollen, zum Beispiel Feuerschutz oder Haus sichern.' },
  panzer: { k: 1, z: 200, t: 'Feindpanzer halten von vorn viel aus. Triff sie mit Panzerfaust oder RPG in Seite oder Heck – oder schick eine Drohne (C).', h: 'Feindpanzer halten von vorn viel aus. Triff sie mit Panzerfaust oder RPG in Seite oder Heck – oder schick eine Drohne.' },
  nacht: { k: 1, z: 320, t: 'Nachts hilft das Nachtsichtgerät (N). U zeigt die Lage, P deine Punkte.', h: 'Nachts hilft „Nachtsicht“. Die Lage und deine Punkte stehen oben am Rand.' },
};

function lesen() { try { return new Set(JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]')); } catch { return new Set(); } }
function schreiben(s) { try { localStorage.setItem(SCHLUESSEL, JSON.stringify([...s])); } catch { /* ohne Speicher eben jedes Mal */ } }

export class Tipps {
  // o: { el (Anzeige), an: () => bool, touch: () => bool, krieg: () => bool, speicher? (für Tests: { lesen, schreiben }) }
  constructor(o) {
    this.o = o; this.sp = o.speicher ?? { lesen, schreiben }; this.gesehen = this.sp.lesen();
    this.schlange = []; this.zeit = 0; this.zeigt = 0; this.pause = 0; this.aktuell = null; this.war = { auftrag: false, ok: false, unten: false };
  }
  zuruecksetzen() { this.gesehen.clear(); this.sp.schreiben(this.gesehen); }
  // Tipp `id` vormerken (nichts, wenn schon gesehen, abgeschaltet oder nicht passend zur Spielart)
  ereignis(id) {
    const T = TIPPS[id]; if (!T || !this.o.an() || this.gesehen.has(id) || this.schlange.includes(id) || this.aktuell === id || (T.k && !this.o.krieg())) return;
    this.schlange.push(id);
  }
  text(id) { const T = TIPPS[id]; return this.o.touch() && T.h ? T.h : T.t; }
  // jedes Bild, solange gespielt wird. lage: { frei (kein Menü/Fenster), unten, aufgaben: Liste der Auftragsanzeige }
  schritt(dt, lage) {
    this.zeit += dt;
    for (const [id, T] of Object.entries(TIPPS)) if (T.z && this.zeit >= T.z) this.ereignis(id);
    const a = lage.aufgaben ?? [], auftrag = a.some(x => x.id !== 'runde' && !x.ok), ok = a.some(x => x.id !== 'runde' && x.ok);
    if (auftrag && !this.war.auftrag) this.ereignis('auftrag');
    if (ok && !this.war.ok) this.ereignis('erfuellt');
    if (lage.unten && !this.war.unten) { this.ereignis('unten'); this.ereignis('untenKrieg'); }
    Object.assign(this.war, { auftrag, ok, unten: !!lage.unten });
    const el = this.o.el;
    if (this.aktuell) {
      if ((this.zeigt -= dt) > 0 && this.o.an()) return;
      this.aktuell = null; this.pause = ABSTAND; if (el) el.hidden = true;
    }
    if ((this.pause -= dt) > 0 || !lage.frei || !this.schlange.length || !this.o.an()) return;
    const id = this.schlange.shift();
    this.aktuell = id; this.zeigt = ZEIGEN; this.gesehen.add(id); this.sp.schreiben(this.gesehen);
    if (el) { el.textContent = '💡 ' + this.text(id); el.hidden = false; }
  }
}
