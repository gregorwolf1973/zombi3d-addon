// 0.97 Hinlegen und Aufstehen aus Bewegungsaufnahmen (client/lagewechsel.mjs, Daten client/daten/bewegung_lage.json aus tools/cmu_bewegung.mjs).
// Dauern in s – gelten für die Clips und für die Sperre: Soldaten (server/gegner_ki.mjs) und Spieler (client/spiel.mjs) bleiben so lange am Ort.
export const AUFSTEHEN_S = 2.7, HINLEGEN_S = 1.8;
// 20.12. Gregor: „Hinlegen sofort liegen, aufstehen sofort loslaufen (minimal animiert)“ – Spieler und Spieler-Bots spielen dieselben Clips schneller ab
// und werden dabei nicht mehr festgehalten; Soldaten (server/gegner_ki.mjs) behalten die vollen Dauern
export const SPIELER_LAGE_S = Object.freeze({ auf: 0.9, ab: 0.6 });
export const SPIELER_LAGE_TEMPO = Object.freeze({ auf: AUFSTEHEN_S / SPIELER_LAGE_S.auf, ab: HINLEGEN_S / SPIELER_LAGE_S.ab });
export const LAGE_EIN = { auf: 0.25, ab: 0.3 }, LAGE_AUS = { auf: 0.45, ab: 0.4 };   // Überblenden aus der bisherigen Haltung in den Clip bzw. am Ende aus dem Clip (s)
// 0.99.150 Paket E (Gregor 11.12.: „Hüfte gleitet beim Aufstehen ~0,5 m“): Wer aus der Bauchlage aufsteht, steht danach über seinen Füßen – rund AUFSTEH_VERSATZ Hüfthöhen hinter
// der Stelle, an der die Hüfte lag (CMU 139_17, tools/cmu_bewegung.mjs). Soldaten rückt der Server darum beim Aufstehen so weit zurück (server/gegner_ki.mjs), der Clip
// (client/lagewechsel.mjs) bleibt mit den Füßen am Platz. HUEFT_ANTEIL: Hüfthöhe (Ruhehaltung, wie lagewechsel ziel.hoehe) / Körpergröße, gemessen g_s1 0,493, bw_m5 0,505.
export const AUFSTEH_VERSATZ = 0.547, HUEFT_ANTEIL = 0.5;
export const aufstehRueck = groesse => AUFSTEH_VERSATZ * HUEFT_ANTEIL * groesse;   // m
export const HINLEG_VERSATZ = 0.736;   // 0.99.150 Gregor 11.12.: beim Hinlegen liegt die Hüfte so viele Hüfthöhen vor dem alten Standort (CMU 139_16, LAGE_GLEIT.ab)
export const hinlegVor = groesse => HINLEG_VERSATZ * HUEFT_ANTEIL * groesse;   // m: so weit rückt der Server Soldaten beim Hinlegen nach vorn
// 0.99.150 Gregor 11.12. (Spielfiguren: Aufstehen und Hinlegen ohne Gleiten): Spieler verschieben ihren Standort während des Clips um LAGE_GLEIT[art] Hüfthöhen (Figurrahmen:
// x links, z nach vorn; aus g in client/daten/bewegung_lage.json: g(Anfang) − g(Ende)) mal SPIELER_HUEFTE, verteilt wie der gleitende Bezug der Aufnahme (lageGleitAnteil,
// Smoothstep). Der Client zeichnet weiter h + g relativ zum Standort – beides hebt sich auf, die Füße bleiben am Platz (gemeinsam/bewegung.mjs, Server und Vorhersage gleich).
export const LAGE_GLEIT = Object.freeze({ auf: Object.freeze([0.1157, -0.5466]), ab: Object.freeze([0.0255, 0.7359]) });
export const SPIELER_HUEFTE = HUEFT_ANTEIL * 1.8;   // m (Figuren auf 1,8 m gebracht, gemessen 0,887–0,909)
export const lageGleitAnteil = u => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
