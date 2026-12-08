// Ansteckung durch Zombiebisse (Paket D, Vorbild 2D-Spiel zombies-addon: server/raum.mjs BISS_CHANCE/INFEKTION_DAUER, client welt.mjs). Server UND Client.
export const INFEKT_TEMPO = 0.85;      // Tempo-Faktor der Infizierten (Vorbild 2D: ×0,85)
export const INFEKT_CHANCE = 12;       // % je Zombiebiss (Vorbild: 12 % je Sekunde Biss, hier je Treffer)
export const INFEKT_MINUTEN = 90;      // bis zur Folge (Vorbild INFEKTION_DAUER = 5400 s)
export const INFEKT_FOLGEN = [{ id: 'boden', name: 'Am Boden, dann Neustart' }, { id: 'zombie', name: 'Wird zum Zombie' }];
export const INFEKT_SPRITZE = 'spritze';   // Gegenstand, der die Infektion heilt

// Zustand je Figur (Lauf): infekt = Restsekunden bis zur Folge (0 = gesund), infektF = Tempo-Faktor (gemeinsam/bewegung.mjs)
export const infiziert = l => (l.infekt ?? 0) > 0;
export function setzeInfekt(l, sek) { l.infekt = Math.max(0, sek); l.infektF = l.infekt > 0 ? INFEKT_TEMPO : 1; }
export const heilen = l => { const war = infiziert(l); setzeInfekt(l, 0); return war; };

// Restzeit als „1:12:30“ bzw. „12:30“
export function restText(sek) {
  const s = Math.max(0, Math.ceil(sek)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60, z = n => String(n).padStart(2, '0');
  return h ? `${h}:${z(m)}:${z(r)}` : `${m}:${z(r)}`;
}
