// Serverinfo (/info): Version, optionale Dateien in assets/ (Töne, Figuren-GLB wie *_lod) – einmal geladen, damit der Client nicht ins Leere fragt (404 im Konsolenprotokoll).
let p = null;
export const infoLaden = () => (p ??= fetch('info').then(r => r.json()).catch(() => ({})));
