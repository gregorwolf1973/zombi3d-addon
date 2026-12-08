// Wählbare Arme der Ego-Ansicht (Verwaltung „Ego-Arme“, gilt für alle Spieler): Kennung, Anzeigename und Datei unter client/modelle/.
// `standard` baut tools/egoarme_bauen.mjs, die übrigen tools/egoarme_wahl_bauen.mjs (gleiches Skelett, Quellen siehe CREDITS.md).
export const EGO_ARME = [
  { id: 'standard', name: 'Bisherige: schlichte Handschuhe', datei: 'egoarme.glb' },
  { id: 'arm3', name: 'Dunkle Jacke, Lederhandschuhe (DJMaesen)', datei: 'egoarme_arm3.glb' },
  { id: 'arm5', name: 'Abgetragene Jacke, offene Fingerkuppen (DJMaesen)', datei: 'egoarme_arm5.glb' },
  { id: 'arm6', name: 'Tarnjacke, fingerlose Handschuhe (Tactical_Beard)', datei: 'egoarme_arm6.glb' },
];
export const EGO_ARME_VORGABE = 'standard';
export const egoArmeEintrag = id => EGO_ARME.find(a => a.id === id) ?? EGO_ARME[0];
