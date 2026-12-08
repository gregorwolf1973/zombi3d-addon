// Kachel-Dateien laden (0.36.0): `vorab(url)` stößt den Abruf früh an (beim Start laufen die Downloads neben dem übrigen Laden), `hole(url)` nimmt das Ergebnis oder holt selbst.
const vorabMap = new Map();
export function vorab(url) { if (!vorabMap.has(url)) vorabMap.set(url, abrufen(url)); }
async function abrufen(url) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }
export function hole(url) { const p = vorabMap.get(url); if (p) { vorabMap.delete(url); return p.catch(() => abrufen(url)); } return abrufen(url); }
