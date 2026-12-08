// 0.65.0 Boss-Zombies: Arten und Maße (Server und Client). koerper = Trefferzonen in m (kopfVor: der Kopf sitzt so weit vor der Körpermitte).
// lp/schaden/tempo sind Faktoren auf die Verwaltungswerte; abstand = so nah kommt die Körpermitte an einen Spieler, reichweite = so weit schlägt er.
export const BOSS_ARTEN = ['boss_brocken', 'boss_daemon'];
export const BOSSE = {
  boss_brocken: { name: 'Der Brocken', lp: 1.3, schaden: 1.2, tempo: 0.72, abstand: 2.0, reichweite: 2.9, stoss: 3.2, koerper: { kopfY: 2.0, kopfR: 0.34, kopfVor: 0.75, rumpfR: 0.9, rumpfOben: 2.2, rumpfUnten: 0.8, beinR: 0.8 } },
  boss_daemon: { name: 'Der Höllendämon', lp: 1, schaden: 1, tempo: 0.95, abstand: 1.5, reichweite: 2.5, stoss: 2.2, koerper: { kopfY: 2.45, kopfR: 0.3, kopfVor: 0.2, rumpfR: 0.45, rumpfOben: 2.2, rumpfUnten: 1.2, beinR: 0.4 } },
};
export const BOSS_TAKT = 2.0, BOSS_WIRKUNG = 0.9;   // s je Schlag; so lange nach dem Ausholen trifft er
export const BOSS_TREFFER_MAX = 0.12;               // Anteil der Lebenspunkte, den ein einzelner Treffer höchstens nimmt (kein Panzer, keine Granate erledigt ihn mit einem Schlag)
