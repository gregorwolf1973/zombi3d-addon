// Ein Licht für beides (client/fahrklient.mjs exLicht): Leuchtet der Explosionsblitz (Stärke, Abstand m) beim Spieler gerade heller als das nächste Feuer?
const beiMir = (stark, d) => stark / (4 + Math.max(0, d)) ** 1.4;
export const blitzVorrang = (blitz, dBlitz, brand, dBrand) => beiMir(blitz, dBlitz) > beiMir(brand, dBrand);
