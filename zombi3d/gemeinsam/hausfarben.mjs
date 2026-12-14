// 13.12. Gregor: „mach die Außenfassaden und Farben“ – echte Wandfarben nach Street View (Sichtung je Adresse, nur sichere), erzeugt mit tools/hausfarben_vorbereiten.py.
// Haus-ID → [r, g, b, flags] (flags 1 = Holzverschalung oben, 2 = Klinker). Eingebunden in gemeinsam/sonderhaeuser.mjs. Hausnummern-Zuordnung über OSM (© OpenStreetMap-Mitwirkende, ODbL).
export const HAUSFARBEN = {
  DEBY_LOD2_4533422: [225, 210, 170, 0],   // Egerlandstraße 39
  DEBY_LOD2_4533427: [225, 165, 115, 0],   // Egerlandstraße 47
  DEBY_LOD2_4533108: [225, 215, 190, 0],   // Egerlandstraße 59
  DEBY_LOD2_4533283: [235, 230, 220, 0],   // Egerlandstraße 61
  DEBY_LOD2_4533057: [225, 220, 200, 0],   // Egerlandstraße 69
  DEBY_LOD2_4533201: [230, 230, 228, 0],   // Egerlandstraße 71
  DEBY_LOD2_4533038: [238, 236, 230, 0],   // Egerlandstraße 86
  DEBY_LOD2_4533039: [238, 236, 230, 0],   // Egerlandstraße 88
  DEBY_LOD2_4533075: [228, 218, 190, 0],   // Graslitzer Straße 10
  DEBY_LOD2_4533074: [228, 218, 190, 0],   // Graslitzer Straße 12
  DEBY_LOD2_4533314: [225, 215, 190, 0],   // Graslitzer Straße 12a
  DEBY_LOD2_4467372: [235, 232, 225, 0],   // Graslitzer Straße 13
  DEBY_LOD2_4533894: [232, 228, 200, 0],   // Graslitzer Straße 14
  DEBY_LOD2_4467452: [205, 200, 215, 0],   // Graslitzer Straße 16
  DEBY_LOD2_4467451: [232, 230, 195, 0],   // Graslitzer Straße 18
  DEBY_LOD2_4533070: [232, 222, 185, 0],   // Graslitzer Straße 2
  DEBY_LOD2_4467450: [225, 175, 130, 0],   // Graslitzer Straße 20
  DEBY_LOD2_4467449: [240, 238, 232, 0],   // Graslitzer Straße 22
  DEBY_LOD2_4467448: [240, 238, 232, 0],   // Graslitzer Straße 24
  DEBY_LOD2_4467447: [240, 238, 232, 0],   // Graslitzer Straße 26
  DEBY_LOD2_4467373: [222, 218, 205, 0],   // Graslitzer Straße 27
  DEBY_LOD2_4467446: [228, 228, 218, 0],   // Graslitzer Straße 28
  DEBY_LOD2_4467366: [238, 236, 232, 0],   // Graslitzer Straße 29
  DEBY_LOD2_4467377: [242, 240, 236, 0],   // Graslitzer Straße 3
  DEBY_LOD2_4467411: [238, 236, 230, 0],   // Graslitzer Straße 34
  DEBY_LOD2_4467427: [222, 218, 205, 0],   // Graslitzer Straße 36
  DEBY_LOD2_4467365: [242, 242, 240, 0],   // Graslitzer Straße 37
  DEBY_LOD2_4467410: [225, 232, 235, 0],   // Graslitzer Straße 38
  DEBY_LOD2_4533068: [228, 220, 185, 0],   // Graslitzer Straße 4
  DEBY_LOD2_75907: [240, 238, 235, 0],   // Graslitzer Straße 45
  DEBY_LOD2_4467394: [225, 210, 190, 0],   // Graslitzer Straße 47
  DEBY_LOD2_4467402: [238, 238, 235, 0],   // Graslitzer Straße 48
  DEBY_LOD2_4467393: [218, 215, 185, 0],   // Graslitzer Straße 49
  DEBY_LOD2_4467400: [238, 238, 235, 0],   // Graslitzer Straße 50
  DEBY_LOD2_4533067: [225, 215, 185, 0],   // Graslitzer Straße 6
  DEBY_LOD2_4533076: [228, 218, 190, 0],   // Graslitzer Straße 8
  DEBY_LOD2_4533315: [228, 218, 190, 0],   // Graslitzer Straße 8a
  DEBY_LOD2_4533245: [225, 215, 185, 0],   // Hermann-Löns-Weg 16
  DEBY_LOD2_4533113: [235, 235, 232, 0],   // Hermann-Löns-Weg 20
  DEBY_LOD2_4533112: [235, 235, 232, 0],   // Hermann-Löns-Weg 22
  DEBY_LOD2_4533888: [240, 238, 232, 0],   // Hermann-Löns-Weg 27
  DEBY_LOD2_42929185: [232, 225, 205, 0],   // Hermann-Löns-Weg 29
  DEBY_LOD2_4532996: [235, 215, 160, 0],   // Karl-Lederer-Platz 1
  DEBY_LOD2_4533016: [235, 225, 195, 0],   // Karl-Lederer-Platz 5
  DEBY_LOD2_4467436: [240, 240, 238, 0],   // Kirchplatz 1
  DEBY_LOD2_4467435: [232, 232, 228, 0],   // Kirchplatz 11
  DEBY_LOD2_4467398: [200, 200, 205, 1],   // Kirchplatz 13
  DEBY_LOD2_4467431: [225, 220, 205, 0],   // Kirchplatz 15
  DEBY_LOD2_4467433: [232, 232, 228, 0],   // Kirchplatz 7
  DEBY_LOD2_4533311: [235, 230, 215, 1],   // Schlesische Straße 1
  DEBY_LOD2_107585807: [240, 238, 232, 0],   // Schlesische Straße 20
  DEBY_LOD2_107394143: [242, 236, 222, 0],   // Schlesische Straße 4
};
