// Aufgaben im HUD (0.15.0): Liste der gemeinsamen Aufgaben mit Fortschritt, Belohnung nach dem Erledigen und – bei Aufgaben mit Ort – Richtungspfeil und
// Entfernung; dazu je Ort eine Lichtsäule in der Welt (nur aus der Ferne sichtbar). Die Daten kommen vom Server (Nachricht 'aufgaben', server/aufgaben.mjs); die Elemente baut das Modul
// selbst (kein Eintrag in index.html), Aussehen in aufgaben.css. Die Anzeige nimmt keine Berührungen an (Wischen und Klicks gehen durch) – außer am Handy, wo ein
// Antippen die eingeklappte Liste ausklappt.
import { lichtsaeule } from './lichtsaeule.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

const SAEULE_H = 70, SAEULEN = 3, BEFREIEN_NAH = 3;   // BEFREIEN_NAH = BEFREIEN_M (server/auftraege.mjs)
export const OFFEN_MS = 8000;   // Handy: so lange bleibt die angetippte Liste ausgeklappt

export class AufgabenUi {
  constructor({ netz, scene, gelaende, fzLage = () => null, fzArt = () => null }) {
    this.gelaende = gelaende; this.fzLage = fzLage; this.fzArt = fzArt;   // 0.99.92 fzLage(k): gezeichnetes Fahrzeug (Object3D) oder null
    this.netz = netz; this.liste = []; this.zeilen = new Map(); this.t = 0; this.gef = [];
    this.kasten = Object.assign(document.createElement('div'), { id: 'aufgaben', hidden: true });
    this.kasten.setAttribute('role', 'status'); this.kasten.setAttribute('aria-label', 'Aufgaben');
    this.kasten.innerHTML = '<b class="kopf">Aufgaben</b><div id="aufgaben-liste"></div>';
    document.body.append(this.kasten); this.box = this.kasten.lastElementChild;
    // Handy (aufgaben.css): nur dort nimmt die Liste Berührungen an – antippen klappt aus, nochmal antippen (oder Warten) klappt ein. pointerup statt click: geht auch mit dem zweiten Finger
    this.box.addEventListener('pointerup', () => { clearTimeout(this.offenT); if (this.kasten.classList.toggle('offen')) this.offenT = setTimeout(() => this.kasten.classList.remove('offen'), OFFEN_MS); });
    // Lichtsäulen: vorab angelegt, unsichtbar bis ein Ort kommt (aus der Nähe blenden sie aus, client/lichtsaeule.mjs)
    this.saeulen = Array.from({ length: SAEULEN }, () => { const m = lichtsaeule({ radius: 0.9, hoehe: SAEULE_H, farbe: 0xffc928, deckung: 0.42 }); scene.add(m); return m; });
    // 0.99.152 Paket F „Abschnitt halten“ (extra linie): je eine orange Säule an beiden Enden des Abschnitts statt der Säule in der Mitte
    this.enden = Array.from({ length: 2 }, () => { const m = lichtsaeule({ radius: 1.1, hoehe: SAEULE_H, farbe: 0xff7a1a, deckung: 0.5 }); m.visible = false; scene.add(m); return m; });
    netz.ereignis.aufgaben = l => this.setzen(l);
  }

  setzen(liste) {
    this.liste = Array.isArray(liste) ? liste : [];
    this.gef = this.liste.flatMap(a => (a.ok ? [] : a.gef ?? []));   // 0.94.0 Gefangene (Krieg): [x, z, Nr] – E bei einem befreit ihn
    const da = new Set();
    for (const a of this.liste) {
      da.add(a.id);
      let z = this.zeilen.get(a.id);
      if (!z) {
        z = document.createElement('div'); z.className = 'aufg neu';
        z.innerHTML = '<span class="sym"></span><div class="mitte"><span class="text"></span><span class="bel"></span><div class="balken"><i></i></div></div><div class="rand"><b class="zahl"></b><span class="weg"><i class="pfeil">↑</i><span class="m"></span></span></div>';
        this.zeilen.set(a.id, z); this.box.append(z); setTimeout(() => z.classList.remove('neu'), 1500);
      }
      z.classList.toggle('ok', !!a.ok);
      z.querySelector('.sym').textContent = a.ok ? '✅' : a.sym; z.querySelector('.text').textContent = a.text;
      z.querySelector('.bel').textContent = a.ok ? (a.bel ? 'Belohnung: ' + a.bel : 'Erledigt') : '';
      z.querySelector('.zahl').textContent = a.ok || !a.z ? '' : `${a.f}/${a.z}`;   // z = 0: Ziel ohne Zahl (Nacht im Drei-Tage-Bogen)
      z.querySelector('.balken i').style.width = Math.round(100 * Math.min(1, a.f / Math.max(1, a.z))) + '%'; z.querySelector('.balken').hidden = !a.ok && !a.z;
      z.querySelector('.weg').hidden = !a.ort || !!a.ok;
    }
    for (const [id, z] of this.zeilen) if (!da.has(id)) { z.remove(); this.zeilen.delete(id); }
    this.kasten.hidden = !this.liste.length;
    // Lichtsäulen an die Orte der offenen Aufgaben
    const orte = this.liste.filter(a => a.ort && !a.ok && !a.linie), linie = this.liste.find(a => a.linie && !a.ok)?.linie;
    this.enden.forEach((m, i) => { const o = linie?.[i]; m.visible = !!o; if (o) m.position.set(o[0], this.gelaende.hoeheAn(o[0], o[1]) + SAEULE_H / 2, o[1]); });
    this.saeulen.forEach((m, i) => { const a = orte[i], o = a?.ort; m.visible = !!o; m.userData.fz = a?.fz ?? null; if (o) m.position.set(o[0], this.gelaende.hoeheAn(o[0], o[1]) + SAEULE_H / 2, o[1]); });
    this.saeulenFz();
    this.t = 1;
  }

  // 0.94.0 Gefangener in Reichweite (BEFREIEN_M in server/auftraege.mjs): E-Hinweis und Aktion (3 s, der Server zeigt den Balken); null = keiner
  angebot(v) {
    let best = null, bd = BEFREIEN_NAH;
    for (const [x, z, nr] of this.gef) { const d = Math.hypot(x - v.x, z - v.z); if (d <= bd) { bd = d; best = nr; } }
    return best === null ? null : { hinweis: 'E: Gefangenen befreien (3 s)', tun: () => this.netz.senden2('befreien', best) };
  }

  // jedes Bild: Pfeil (zur Blickrichtung der Kamera, yaw) und Entfernung, fünfmal je Sekunde
  // 0.99.92 Gregor („das Hüpfen stört“): Säule eines Auftrags mit Fahrzeug (Konvoi: fz) jedes Bild auf das Dach des gezeichneten Fahrzeugs – der Ort kommt nur zweimal je Sekunde
  saeulenFz() {
    for (const m of this.saeulen) {
      const k = m.userData.fz; if (k == null || !m.visible) continue;
      const g = this.fzLage(k); if (!g) continue;
      const h = FAHRZEUGE[this.fzArt?.(k)]?.h ?? 2.6;
      m.position.set(g.position.x, g.position.y + h + SAEULE_H / 2, g.position.z);
    }
  }
  aktualisieren(dt, v, yaw) {
    this.saeulenFz();
    if ((this.t += dt) < 0.2) return; this.t = 0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const a of this.liste) {
      if (!a.ort || a.ok) continue;
      const z = this.zeilen.get(a.id); if (!z) continue;
      const dx = a.ort[0] - v.x, dz = a.ort[1] - v.z, d = Math.hypot(dx, dz);
      z.querySelector('.pfeil').style.transform = `rotate(${Math.round(Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180 / Math.PI)}deg)`;
      z.querySelector('.m').textContent = d < 8 ? 'hier' : `${Math.round(d / 5) * 5} m`;
    }
  }
}
