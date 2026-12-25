// Text-Chat für alle im Raum, unabhängig von der Entfernung (aus dem 2D-Vorbild zombies-addon server/raum.mjs `chat`): Nachricht 'chat' { text } vom Client,
// 'chat' { id, von (sessionId), name, zeit, text, ort } an alle, beim Beitritt 'chatVerlauf' { nachrichten }. Der Verlauf lebt im Arbeitsspeicher des Raums.
export const CHAT_MAX = 300, CHAT_VERLAUF = 100, CHAT_ANZAHL = 5, CHAT_FENSTER = 10000;   // Zeichen, gemerkte Nachrichten, höchstens 5 Nachrichten je 10 s
import { UG } from '../gemeinsam/tiefgarage.mjs';

export class Chat {
  constructor(raum) {
    this.raum = raum; this.verlauf = []; this.zeiten = new Map(); this.naechste = 1;
    const innen = raum.welt.innen, s = raum.welt.start?.[0];
    this.safeHaus = innen && s ? innen.hausAn(s.x, s.z) : -1;   // Safehouse (Kirche): Haus, in dem die Startplätze liegen
    raum.onMessage('chat', (c, m) => this.nachricht(c, m));
  }
  beitritt(client) { client.send('chatVerlauf', { nachrichten: this.verlauf }); }
  austritt(sid) { this.zeiten.delete(sid); }
  ort(l) {
    const tg = this.raum.welt.kollision.tg;
    if (l.ebene === UG) return !tg ? 'auf dem Dach' : tg.uf?.nah(l.x, l.z) ? 'in der Unterführung' : 'in der Tiefgarage';   // Hochhausdächer (HD_EB) haben dieselbe Ebene, aber nur in Leveln ohne Tiefgarage
    const h = this.raum.welt.innen ? this.raum.welt.innen.hausAn(l.x, l.z) : -1;
    return h < 0 ? 'draußen' : h === this.safeHaus ? 'im Safehouse' : l.ebene ? 'im Haus, Obergeschoss' : 'im Haus';
  }
  nachricht(client, m) {
    const sid = client.sessionId, p = this.raum.state.spieler.get(sid), l = this.raum.lauf.get(sid);
    if (!p || !l) return;
    const text = String(m?.text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, CHAT_MAX).trim();
    if (!text) return;
    const jetzt = Date.now(), zeiten = (this.zeiten.get(sid) ?? []).filter(z => jetzt - z < CHAT_FENSTER);
    if (zeiten.length >= CHAT_ANZAHL) { this.zeiten.set(sid, zeiten); client.send('meldung', 'Nicht so schnell – kurz warten, dann weiterschreiben'); return; }
    zeiten.push(jetzt); this.zeiten.set(sid, zeiten);
    const n = { id: this.naechste++, von: sid, name: p.name, zeit: jetzt, text, ort: this.ort(l) };
    this.verlauf.push(n);
    if (this.verlauf.length > CHAT_VERLAUF) this.verlauf.splice(0, this.verlauf.length - CHAT_VERLAUF);
    this.raum.broadcast('chat', n);
    this.raum.bots?.befehl(sid, text, m.ziel);   // Befehle an die Bots („Resi, komm“, „alle bleibt hier“ …; server/botplan.mjs); ziel: Punkt für „Dorthin“
  }
  // Nachricht eines Bots (ohne Mengenbegrenzung; die Bots halten sich selbst zurück)
  sagen(sid, text) {
    const p = this.raum.state.spieler.get(sid), l = this.raum.lauf.get(sid); if (!p || !l) return;
    const n = { id: this.naechste++, von: sid, name: p.name, zeit: Date.now(), text: String(text).slice(0, CHAT_MAX), ort: this.ort(l) };
    this.verlauf.push(n);
    if (this.verlauf.length > CHAT_VERLAUF) this.verlauf.splice(0, this.verlauf.length - CHAT_VERLAUF);
    this.raum.broadcast('chat', n);
  }
}
