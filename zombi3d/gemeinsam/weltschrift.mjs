// 24.12. Gregor: „Die Geschäftsnamen (z. B. Tankstelle) und Texte aller Art sollten in Kertsch russisch sein“ – Schriftzüge IN DER WELT (Schilder, Hallen, Plakate, Zeitungen) in der
// Sprache des Ortes. Der Katalog nennt sie je Level (gemeinsam/levelkatalog.mjs `schrift`); client/welt.mjs setzt sie vor allem anderen. Alles, was ein Spieler lesen MUSS (Karte, Anzeigen,
// Aufträge), bleibt in seiner Sprache: ortAufKarte() liefert deutsche Gattungsnamen, umschrift() deutsche Umschrift der Straßennamen. Namen sind erfunden (keine echten Betriebe).
// Ohne three.js und DOM, prüfbar in Node (tests/weltschrift.test.mjs).
let sprache = null;
export const schriftSetzen = s => { sprache = s === 'ru' ? 'ru' : null; };
export const weltSprache = () => sprache;

const RU = {
  // Gebäude und Läden (gemeinsam/orte.mjs ORT_ARTEN, gemeinsam/laeden.mjs LADEN_ARTEN)
  'Kirche · Safehouse': 'ХРАМ', 'Hangar · Safehouse': 'АНГАР', 'Korbwunder Markt': 'УНИВЕРСАМ «БЕРЕГ»', 'Durstquell Getränke': 'НАПИТКИ «РОДНИК»', 'Mörtelmeister Baustoffe': 'СТРОЙМАТЕРИАЛЫ',
  'Rundlauf Reifen': 'ШИНОМОНТАЖ', 'Gutschritt Sanitätshaus': 'МЕДТЕХНИКА', 'Hochregal Nord': 'СКЛАД № 4', Lagerhalle: 'СКЛАД', 'Kinderhaus Wirbelwind': 'ДЕТСКИЙ САД «ЧАЙКА»', Seniorenheim: 'ДОМ ВЕТЕРАНОВ',
  Tierarztpraxis: 'ВЕТКЛИНИКА', 'Spielhalle Glücksrad': 'ИГРОВОЙ ЗАЛ', TANKSTELLE: 'АЗС · БЕНЗИН', 'Lernwerk Schule': 'СРЕДНЯЯ ШКОЛА', 'Pillendreher Apotheke': 'АПТЕКА', 'Praxis Heilfroh': 'ПОЛИКЛИНИКА',
  Feuerwache: 'ПОЖАРНАЯ ЧАСТЬ', Rathaus: 'АДМИНИСТРАЦИЯ', 'Kramladen Krümel': 'ПРОДУКТЫ',
  'Backstube Kornfeld': 'ХЛЕБ «КОЛОСОК»', 'Ofenfrisch Bäckerei': 'ГОРЯЧИЙ ХЛЕБ', 'Brotzeit-Backhaus': 'ПЕКАРНЯ', 'Goldkruste Bäckerei': 'БУЛОЧНАЯ', 'Bäckerei Sonnenlaib': 'КАРАВАЙ', 'Metzgerei Saftig': 'МЯСО',
  'Fleischerei Alpenrind': 'МЯСНАЯ ЛАВКА', 'Anatolia Grill': 'ШАУРМА', 'Bosporus Döner': 'ШАУРМА «БОСФОР»', 'Kebabhaus Halbmond': 'ШАШЛЫК', 'Pizzeria Bella Luna': 'ПИЦЦЕРИЯ', 'Trattoria Vesuvio': 'ПИЦЦА',
  'Lotus Asia Imbiss': 'СУШИ-БАР', 'Bambus Garten': 'КАФЕ «ЛОТОС»', 'Taj Curry Haus': 'ПЛОВ', 'Masala Palast': 'ЧАЙХАНА', 'Imbiss Schnellbiss': 'ЗАКУСОЧНАЯ', Brotzeitstüberl: 'ПЕЛЬМЕННАЯ', Snackeck: 'ЧЕБУРЕКИ',
  'Gasthof zur Linde': 'СТОЛОВАЯ', 'Wirtshaus Isarblick': 'РЕСТОРАН «ПРОЛИВ»', 'Zum Goldenen Hirsch': 'РЕСТОРАН «ЯКОРЬ»', 'Zum Krug': 'ПИВО', 'Bierstüberl Eck': 'ПИВНАЯ', 'Café Milchschaum': 'КАФЕ «ВОЛНА»',
  'Kaffeehaus Bohne': 'КОФЕЙНЯ', 'Café am Platz': 'КАФЕ', 'Eiscafé Gelato Mio': 'МОРОЖЕНОЕ', 'Eisdiele Venezia': 'МОРОЖЕНОЕ', 'Salon Schnittpunkt': 'ПАРИКМАХЕРСКАЯ', Haarwerk: 'САЛОН КРАСОТЫ',
  'Friseur Kammzug': 'ПАРИКМАХЕРСКАЯ', Scherenschnitt: 'СТРИЖКА', 'Salon Lockenpracht': 'САЛОН «ЛОКОН»', 'Haar & Mehr': 'ПАРИКМАХЕРСКАЯ', 'Kosmetikstudio Rosenblatt': 'КОСМЕТИКА', 'Nagelstudio Glanz': 'МАНИКЮР',
  'Beauty Lounge': 'САЛОН КРАСОТЫ', 'Modehaus Faden': 'ОДЕЖДА', 'Boutique Masche': 'ТКАНИ', Kleiderstange: 'ОДЕЖДА', 'Jeans & Co': 'ДЖИНСЫ', 'Schuhhaus Leisten': 'ОБУВЬ', 'Sporthaus Gipfelsturm': 'СПОРТТОВАРЫ',
  'Bergsport Alpenhorn': 'РЫБОЛОВ', 'Radl & Ski': 'СПОРТТОВАРЫ', 'Sport Flink': 'СПОРТТОВАРЫ', 'Optik Scharfblick': 'ОПТИКА', 'Brillenhaus Klarsicht': 'ОПТИКА', 'Juwelier Goldfaden': 'ЗОЛОТО', 'Buchhandlung Seitenwind': 'КНИГИ',
  'Blumen Tausendschön': 'ЦВЕТЫ', 'Elektro Funke': 'ЭЛЕКТРОТОВАРЫ', 'Technik-Eck': 'ТЕЛЕФОНЫ', 'Radl-Werkstatt Speiche': 'ВЕЛОСИПЕДЫ', 'Zweirad Kurbel': 'МОТО · ВЕЛО', 'Autohaus Isartal': 'АВТОСАЛОН', 'Autohaus Bergland': 'АВТОСАЛОН',
  'Kfz-Werkstatt Schraube': 'АВТОСЕРВИС', 'Auto-Service Ölwechsel': 'ЗАМЕНА МАСЛА', 'Kiosk am Eck': 'КИОСК', 'Lotto & Tabak Glückspfennig': 'ТАБАК', 'Zeitschriften Blätterwald': 'ГАЗЕТЫ', 'Drogerie Seifenblase': 'ХОЗТОВАРЫ',
  'Möbel Wohnglück': 'МЕБЕЛЬ', 'Hörstudio Ohrwurm': 'СЛУХОВЫЕ АППАРАТЫ', 'Reisebüro Fernweh': 'ТУРАГЕНТСТВО', 'Schlüsseldienst Bartsicher': 'КЛЮЧИ', 'Bestattungen Ruhestatt': 'РИТУАЛЬНЫЕ УСЛУГИ', 'Fitnessstudio Muskelkater': 'ФИТНЕС',
  Kreisbank: 'БАНК', 'Volksspar Bank': 'СБЕРКАССА', 'Alpenland Bank': 'БАНК «ПРОЛИВ»', 'Post & Paket': 'ПОЧТА', Paketshop: 'ПОСЫЛКИ', 'Zahnarztpraxis Lächeln': 'СТОМАТОЛОГИЯ', 'Zahnarztpraxis Weißzahn': 'СТОМАТОЛОГИЯ',
  'Zu vermieten': 'АРЕНДА', Kramladen: 'ПРОДУКТЫ', 'Geschenke Allerlei': 'ПОДАРКИ', 'Haushaltswaren Topf': 'ХОЗТОВАРЫ', ZU: 'СДАЁТСЯ', VERMIETEN: 'В АРЕНДУ', Kleiderhaus: 'ОДЕЖДА', 'FEUERWACHE NORD': 'ПОЖАРНАЯ ЧАСТЬ',
  // Hallen (gemeinsam/fassaden.mjs FIRMEN)
  METALLBAU: 'СУДОРЕМОНТ', SPEDITION: 'ГРУЗОПЕРЕВОЗКИ', SCHREINEREI: 'СТОЛЯРНЫЙ ЦЕХ', BAUSTOFFE: 'СТРОЙМАТЕРИАЛЫ', KÄLTETECHNIK: 'ХОЛОДИЛЬНИК', DRUCKEREI: 'ТИПОГРАФИЯ', LAGERHAUS: 'СКЛАД', ELEKTROTECHNIK: 'ЭЛЕКТРОЦЕХ',
  // Absperrungen, Straßenmöbel
  SPERRGEBIET: 'ЗАПРЕТНАЯ ЗОНА', QUARANTÄNE: 'КАРАНТИН', 'Betreten verboten': 'Вход воспрещён', 'KEIN DURCHGANG': 'ПРОХОДА НЕТ', BAUSTELLE: 'СТРОЙКА', 'Betreten verboten!': 'Вход запрещён!', 'Eltern haften für': 'Опасно', 'ihre Kinder': 'для жизни',
  STREUGUT: 'ПЕСОК', Leerung: 'Выемка', 'Mo–Fr': 'пн–пт', Sa: 'сб', So: 'вс', keine: '—', WEISSGLAS: 'СТЕКЛО', BRAUNGLAS: 'ПЛАСТИК', GRÜNGLAS: 'БУМАГА', PARKEN: 'ПАРКОВКА', '0,00 €': '0,00 ₽', TELEFON: 'ТЕЛЕФОН', STOP: 'СТОП', ZONE: 'ЗОНА',
  'Anlieger frei': 'кроме жильцов', Einbahnstraße: 'Одностороннее',
  // Fundstücke aus den Häusern (Ausrüstung der Bundeswehr bleibt deutsch)
  ARZNEIMITTEL: 'ЛЕКАРСТВА', KLARER: 'РУССКАЯ', KORN: 'ВОДКА', '38 % vol · 0,7 l': '40 % об. · 0,7 л', Brennerei: 'Керчь', BENZIN: 'БЕНЗИН', ENTZÜNDBAR: 'ОГНЕОПАСНО', 'F · Fahrzeug': 'АИ-92',
  // Zeitungen an den Scheiben (erfundene Blätter)
  'Isar-Loisach-Bote': 'Голос пролива', 'Geretsrieder Rundschau': 'Вечерний берег', Wochenblatt: 'Наша неделя', 'STADT WIRD GERÄUMT': 'ГОРОД ЭВАКУИРУЮТ', 'Ausgangssperre verlängert': 'Комендантский час', 'Wo ist die Bundeswehr?': 'Порт закрыт', 'Wasser knapp': 'Воды не хватает',
  'Kämpfe an der B11': 'Бои у причала', 'Schulen bleiben zu': 'Школы закрыты',
};
export const ws = t => (sprache === 'ru' ? RU[t] ?? t : t);
export const hatRussisch = t => t in RU;

// Karte und Ortsanzeige: deutsche Gattungsnamen (auf dem Schild steht der russische Name)
const KARTE_RU = { kirche: 'Kirche', markt: 'Supermarkt', getraenke: 'Getränkeladen', baustoffe: 'Baumarkt', reifen: 'Reifendienst', sanitaet: 'Sanitätshaus', lager: 'Lagerhaus', halle: 'Lagerhalle', kinderhaus: 'Kindergarten', heim: 'Altenheim',
  tierarzt: 'Tierarzt', spielhalle: 'Spielhalle', tankstelle: 'Tankstelle', schule: 'Schule', apotheke: 'Apotheke', arzt: 'Arztpraxis', feuerwehr: 'Feuerwache', rathaus: 'Rathaus', laden: 'Laden' };
export const ortAufKarte = (art, sonst) => (sprache === 'ru' ? KARTE_RU[art] ?? sonst : sonst);

// Deutsche Umschrift (Duden-Art, vereinfacht) für die Anzeige: „улица Свердлова“ → „Uliza Swerdlowa“
const UM = { а: 'a', б: 'b', в: 'w', г: 'g', д: 'd', е: 'e', ё: 'jo', ж: 'sch', з: 's', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'ch', ц: 'z', ч: 'tsch', ш: 'sch', щ: 'schtsch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'ju', я: 'ja' };
export function umschrift(t) {
  if (!t || !/[а-яё]/i.test(t)) return t;
  let aus = ''; for (const [i, c] of [...t].entries()) {
    const k = c.toLowerCase(); let u = UM[k]; if (u === undefined) { aus += c; continue; }
    if (k === 'е' && (i === 0 || /[^а-яё]|[аеёиоуыэюяьъ]/i.test(t[i - 1]))) u = 'je';
    if (k === 'с' && i > 0 && /[аеёиоуыэюя]/i.test(t[i - 1]) && /[аеёиоуыэюя]/i.test(t[i + 1] ?? '')) u = 'ss';
    if (k === 'й' && /[иы]/i.test(t[i - 1] ?? '')) u = '';
    aus += c === k ? u : u.charAt(0).toUpperCase() + u.slice(1);
  }
  return aus.charAt(0).toUpperCase() + aus.slice(1);
}
