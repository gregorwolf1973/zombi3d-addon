// 20.12. Gregor: „Tote sollen in Geretsried und Königsdorf dauerhaft liegen bleiben und nicht von alleine verschwinden. Bergung beibehalten,
// Säcke dauerhaft liegen lassen.“ In diesen Levels läuft kein Zeitablauf für Leichen (Zombies, Soldaten, Zivilisten); die Obergrenzen dienen nur als Schutz
// (älteste nach Todeszeit zuerst weg). Andere Level: wie bisher (Liegezeit einst.leicheS, 60 Leichen, 40 Säcke).
export const LEICHEN_DAUER = Object.freeze({ levels: ['geretsried', 'koenigsdorf'], max: 300, saecke: 300 });
export const leichenBleiben = einst => LEICHEN_DAUER.levels.includes(einst?.level);
