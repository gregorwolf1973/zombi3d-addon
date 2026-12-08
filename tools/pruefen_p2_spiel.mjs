// Teil „spiel“ von tools/pruefen_p2.mjs: HUD mit Durst/Hunger, Inventar und Fundfenster am PC und am Handy quer.
import path from 'node:path';
export default async function ({ chrome, url, tabOeffnen, SpielRaum, ZIEL, sleep }) {
  for (const [name, b, h, touch] of [['pc', 1280, 720, false], ['handy_740', 740, 360, true]]) {
    const t = await tabOeffnen(chrome.port, 'about:blank', { breite: b, hoehe: h });
    if (touch) { await t.rufe('Emulation.setDeviceMetricsOverride', { width: b, height: h, deviceScaleFactor: 1, mobile: true }); await t.touchAn(); }
    await t.rufe('Page.navigate', { url: url(`?auto=1&name=${name}&figur=greta&zeit=13:00`) });
    await t.warteBis('window.__z3d?.versorgungUi?.an === true', 90000);
    const r = [...SpielRaum.alle].at(-1), l = r.lauf.get(await t.ev('__z3d.netz.id')); r.zombies.nachschubAn = false; r.zombies.liste.clear(); l.schutzT = 999;
    l.durst = 17; l.hunger = 62;
    for (const [id, n, mag] of [['wasser', 3], ['konserve', 2], ['riegel', 4], ['bretter', 5], ['verband', 3], ['medikit', 1], ['mun_pistole', 30], ['mun_gewehr', 20], ['mun_schrot', 12], ['gewehr', 1, 5], ['messer', 1], ['taschenlampe', 1], ['funkgeraet', 1]]) { l.inv.rucksack = true; l.inv.hinzu(id, n, mag); }
    await sleep(2500); await t.shot(path.join(ZIEL, `hud_${name}.png`));
    await t.ev(`(() => { const u = __z3d.ui; u.umschalten(); u.auswahl = 0; u.zeichnen(); })()`); await sleep(800); await t.shot(path.join(ZIEL, `inventar_${name}.png`));
    await t.ev(`(() => { const u = __z3d.ui; u.schliessen(); u.aktualisieren = () => {}; u.fundEmpfangen({ id: 'x', art: 'kuehlschrank', name: 'Kühlschrank', inhalt: [['wasser', 2], ['konserve', 1], ['riegel', 1], ['bretter', 2]] }); })()`); await sleep(800); await t.shot(path.join(ZIEL, `fund_${name}.png`));
    console.log(name, 'Fehler:', t.fehler.filter(f => !/favicon/.test(f)).slice(0, 3).join(' | ') || 'keine'); await t.schliessen();
  }
}
