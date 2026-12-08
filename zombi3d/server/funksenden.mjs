// 0.99.23 Funkspruch an einen Client: mit Ort als 'funk' [Text, x m, z m] (Client filtert nach Umkreis, gemeinsam/funkfilter.mjs), sonst als 'meldung'
export function funkSenden(c, text, ort = null) {
  if (ort && Number.isFinite(ort.x) && Number.isFinite(ort.z)) c.send('funk', [text, Math.round(ort.x), Math.round(ort.z)]);
  else c.send('meldung', text);
}
