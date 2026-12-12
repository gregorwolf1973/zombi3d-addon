// Bilder der Gegenstände (client/grafik/dinge/<id>.webp, 128 × 128, erzeugt mit tools/dinge_bilder.mjs; Herkunft: CREDITS.md). iconHtml(id) liefert das <img> als Text,
// für Gegenstände ohne Bild ein Fragezeichen.
export const DING_BILDER = ['pistole', 'gewehr', 'schrot', 'armbrust', 'mun_armbrust', 'granate', 'molotow', 'messer', 'schlaeger', 'faust', 'mun_pistole', 'mun_gewehr', 'mun_schrot', 'verband', 'medikit', 'wasser', 'konserve', 'riegel',
  'bretter', 'rucksack', 'taschenlampe', 'funkgeraet', 'autoschluessel', 'benzin', 'schalldaempfer', 'spritze', 'ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust', 'mun_rakete', 'kampfheadset'];
// Gegenstände mit eingebautem Vektorbild (kein webp nötig) – Westen (0.75); die Spritze (0.42.0) hat ein selbst gezeichnetes WebP
const SVG_BILDER = {
  helm: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path d="M18 84 C18 40 44 22 64 22 C84 22 110 40 110 84 L118 90 L118 98 L10 98 L10 90 Z" fill="#55603f" stroke="#111" stroke-width="4" stroke-linejoin="round"/><path d="M30 70 C40 60 88 60 98 70" fill="none" stroke="#3a4229" stroke-width="5"/><rect x="40" y="88" width="48" height="6" fill="#2c3220"/></svg>',
  splitterweste: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path d="M34 14 L52 14 L64 30 L76 14 L94 14 L108 36 L102 112 L26 112 L20 36 Z" fill="#5d6b4a" stroke="#111" stroke-width="4" stroke-linejoin="round"/><path d="M52 14 L64 30 L76 14 L76 112 L52 112 Z" fill="#4a573a" stroke="#111" stroke-width="3"/><rect x="30" y="64" width="18" height="22" rx="2" fill="#3a452e" stroke="#111" stroke-width="2"/><rect x="80" y="64" width="18" height="22" rx="2" fill="#3a452e" stroke="#111" stroke-width="2"/></svg>',   // 0.75: selbst gezeichnete Westen (keine fremden Bilder)
  schutzweste: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><path d="M34 14 L52 14 L64 30 L76 14 L94 14 L108 36 L102 112 L26 112 L20 36 Z" fill="#2f3438" stroke="#111" stroke-width="4" stroke-linejoin="round"/><path d="M52 14 L64 30 L76 14 L76 112 L52 112 Z" fill="#23272a" stroke="#111" stroke-width="3"/><rect x="36" y="44" width="56" height="44" rx="4" fill="#41484d" stroke="#111" stroke-width="3"/><text x="64" y="76" font-size="26" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#e8e8e8">IV</text></svg>',
};
const svgUrl = id => 'data:image/svg+xml,' + encodeURIComponent(SVG_BILDER[id]);
const MIT = new Set(DING_BILDER);
export const dingBild = id => `grafik/dinge/${id}.webp`;
export const iconHtml = (id, px = 48) => (SVG_BILDER[id] ? `<img class="ding" src="${svgUrl(id)}" width="${px}" height="${px}" alt="" draggable="false">` : MIT.has(id) ? `<img class="ding" src="${dingBild(id)}" width="${px}" height="${px}" alt="" draggable="false">`
  : `<span class="ding unbekannt" style="width:${px}px;height:${px}px">?</span>`);
