// Befehlsleiste, reine Logik (ohne DOM, auch im Server-Test): die Befehle mit Beschriftung und dem gesendeten Chat-Satz in Deutsch und Englisch (verstanden von
// server/botplan.mjs und server/botbefehle.mjs) und der Punkt unter dem Fadenkreuz für „Dorthin“.
// Reihenfolge = Tasten: die ersten neun mit 1–9, der Rest mit 0 und dann 1–9.
// Je Sprache [Beschriftung, Satz an alle (nach „alle“/„all“), Satz an einen (nach „<Name>,“)]
export const BEFEHLE = [
  { k: 'komm', de: ['Folgen', 'folgt mir', 'folge mir'], en: ['Follow me', 'follow me', 'follow me'] },
  { k: 'deck', de: ['Deck mich', 'deckt mich', 'deck mich'], en: ['Cover me', 'cover me', 'cover me'] },
  { k: 'wache', de: ['Hier bleiben', 'bleibt hier', 'bleib hier'], en: ['Stay here', 'stay here', 'stay here'] },
  { k: 'dorthin', de: ['Dorthin', 'dorthin', 'dorthin'], en: ['Go there', 'go there', 'go there'] },
  { k: 'hilf', de: ['Hilf mir', 'helft mir', 'hilf mir'], en: ['Help me', 'help me', 'help me'] },
  { k: 'ruhig', de: ['Nicht schießen', 'nicht schießen', 'nicht schießen'], en: ['Hold fire', 'hold fire', 'hold fire'] },
  { k: 'feuerfrei', de: ['Feuer frei', 'Feuer frei', 'Feuer frei'], en: ['Fire at will', 'fire at will', 'fire at will'] },
  { k: 'suchen', de: ['Durchsuchen', 'durchsuchen', 'durchsuchen'], en: ['Search', 'search', 'search'] },
  { k: 'safe', de: ['Zum Safehouse', 'zum Safehouse', 'zum Safehouse'], en: ['To safehouse', 'go to the safehouse', 'go to the safehouse'] },
  { k: 'holen', was: 'verband', de: ['Verband holen', 'holt Verband', 'hol Verband'], en: ['Get bandages', 'get bandages', 'get bandages'] },
  { k: 'holen', was: 'munition', de: ['Munition holen', 'holt Munition', 'hol Munition'], en: ['Get ammo', 'get ammo', 'get ammo'] },
  { k: 'bau', de: ['Barrikade', 'verbarrikadieren', 'verbarrikadiere'], en: ['Barricade', 'barricade', 'barricade'] },
  { k: 'ein', de: ['Einsteigen', 'einsteigen', 'steig ein'], en: ['Get in', 'get in', 'get in'] },
  { k: 'aus', de: ['Aussteigen', 'aussteigen', 'steig aus'], en: ['Get out', 'get out', 'get out'] },
  { k: 'frei', de: ['Frei wählen', 'frei', 'frei'], en: ['Free', 'free', 'free'] },
  { k: 'pzf', krieg: true, de: ['Panzerabwehr!', 'gebt Panzerabwehr-Munition', 'gib Panzerabwehr-Munition'], en: ['Anti-tank ammo', 'give anti-tank ammo', 'give anti-tank ammo'] },   // 0.99.152 ein Bot gibt Panzerfaust/Geschosse ab
  { k: 'vor', krieg: true, de: ['Vorrücken', 'rückt vor', 'rück vor'], en: ['Advance', 'advance', 'advance'] },   // 0.89.0 Gefecht: Feuer und Bewegung
  { k: 'flanke', krieg: true, de: ['Flankieren', 'flankieren', 'flankier'], en: ['Flank', 'flank', 'flank'] },
  { k: 'einsickern', krieg: true, de: ['Einsickern', 'einsickern', 'sicker ein'], en: ['Infiltrate', 'infiltrate', 'infiltrate'] },
  { k: 'auftrag', krieg: true, de: ['Zum Auftrag', 'geht zum Auftrag', 'geh zum Auftrag'], en: ['To the objective', 'go to the objective', 'go to the objective'] },   // 24.12. server/botauftrag.mjs
  { k: 'hx2', krieg: true, direkt: 'vpziel', de: ['Drohne auf Ziel', 'Drohne auf Ziel', 'Drohne auf Ziel'], en: ['Drone on target', 'drone on target', 'drone on target'] },   // 24.12. kein Satz an die Bots: Startrampe (server/hx2.mjs), Ziel = Fahrzeug in Blickrichtung
  { k: 'halten', krieg: true, de: ['Stellung halten', 'Stellung halten', 'Stellung halten'], en: ['Hold position', 'hold position', 'hold position'] },
];
// 0.89.0 Befehle je Spielart: im Krieg ohne Safehouse, Barrikade, Verband/Munition holen, Durchsuchen; sonst ohne die Gefechtsbefehle (höchstens 18 = 2 × 9 Tasten)
const NUR_ZOMBIE = new Set(['safe', 'bau', 'suchen', 'holen']);
// 17.12. Gregor: im Gefecht die wichtigen zuerst (bisher 01–06), dann „Hilf mir“ (bisher 5), dann der Rest wie gehabt
const KRIEG_ZUERST = ['frei', 'pzf', 'vor', 'flanke', 'einsickern', 'halten', 'hilf'], rang = b => (KRIEG_ZUERST.indexOf(b.k) + 1) || (b.k === 'hx2' ? 101 : b.k === 'auftrag' ? 100 : 99);   // „Zum Auftrag“ zuletzt: die gewohnten Tasten bleiben
export const befehleFuer = (krieg, rampe = true) => (krieg ? BEFEHLE.filter(b => !NUR_ZOMBIE.has(b.k) && (rampe || b.k !== 'hx2')).sort((a, b) => rang(a) - rang(b)) : BEFEHLE.filter(b => !b.krieg));
export const SPRACHEN = ['de', 'en'];
export const TEXTE = {
  de: { knopf: 'Befehle', titel: 'Befehle an die Bots', alle: 'Alle', keine: 'Keine Bots im Spiel.', zu: 'Schließen', hinweis: '1–9 Befehl · 0 weitere · Tab Bot wählen · Rechtsklick Maus frei · Q/Esc zu', hinweisTouch: '„Dorthin“ meint die Bildmitte.',
    tun: { komm: 'folgt', deck: 'deckt', wache: 'wartet', dorthin: 'geht hin', hilf: 'hilft', pzf: 'bringt PzF', suchen: 'sucht', safe: 'Safehouse', holen: 'besorgt', bau: 'baut', ein: 'steigt ein', posten: 'wartet', auftrag: 'zum Auftrag', vor: 'rückt vor', flanke: 'flankiert', einsickern: 'sickert ein' }, ruhig: 'schießt nicht', unten: 'am Boden', fz: 'im Fahrzeug' },
  en: { knopf: 'Orders', titel: 'Orders for the bots', alle: 'All', keine: 'No bots in the game.', zu: 'Close', hinweis: '1–9 order · 0 more · Tab pick bot · right click frees mouse · Q/Esc close', hinweisTouch: '“Go there” means the screen centre.',
    tun: { komm: 'following', deck: 'covering', wache: 'waiting', dorthin: 'moving', hilf: 'helping', pzf: 'bringing AT', suchen: 'searching', safe: 'safehouse', holen: 'fetching', bau: 'building', ein: 'boarding', posten: 'waiting', auftrag: 'to objective', vor: 'advancing', flanke: 'flanking', einsickern: 'infiltrating' }, ruhig: 'holding fire', unten: 'down', fz: 'in vehicle' },
};
export const botName = name => String(name ?? '').replace(/\s*🤖\s*/, '').trim();
// Chat-Satz zum Befehl b: an alle (wer = null) oder an den Bot mit dem Namen wer
export function befehlsSatz(b, sprache, wer = null) {
  const [, alle, einer] = b[sprache];
  return wer ? `${botName(wer)}, ${einer}` : `${sprache === 'en' ? 'all' : 'alle'} ${alle}`;
}

// Punkt unter der Bildmitte: Strahl ab der Kamera o in Richtung d ({x,y,z}) bis zum ersten Treffer auf dem Boden (Geschoss des Spielers) oder dicht vor eine Wand.
// ich: { x, z, ebene }; boden(x, z, eb) = Bodenhöhe; frei(x0, z0, x1, z1, eb) = keine Wand dazwischen. Liefert [x, z, ebene] oder null (Himmel).
export const ZIEL_STRAHL = 90, ZIEL_SCHRITT = 0.25, ZIEL_WAND_HOCH = 2.4;
export function zielUnterKreuz({ o, d, ich, boden, frei, weit = ZIEL_STRAHL }) {
  const eb = ich.ebene ?? 0, flach = Math.hypot(d.x, d.z) || 1, rund = v => Math.round(v * 100) / 100;
  let vor = null;
  for (let t = 0; t <= weit; t += ZIEL_SCHRITT) {
    const p = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
    if (((p.x - ich.x) * d.x + (p.z - ich.z) * d.z) / flach < 0.5) continue;   // noch hinter bzw. bei der Figur (Verfolgerkamera)
    const h = p.y - boden(p.x, p.z, eb), a = vor ?? ich;
    if (h < ZIEL_WAND_HOCH && !frei(a.x, a.z, p.x, p.z, eb)) { const l = Math.hypot(p.x - a.x, p.z - a.z) || 1, r = Math.min(0.5, Math.hypot(a.x - ich.x, a.z - ich.z)); return [rund(a.x - (p.x - a.x) / l * r), rund(a.z - (p.z - a.z) / l * r), eb]; }
    if (h <= 0.05) return [rund(p.x), rund(p.z), eb];
    vor = p;
  }
  return d.y < -0.01 && vor ? [rund(vor.x), rund(vor.z), eb] : null;
}
