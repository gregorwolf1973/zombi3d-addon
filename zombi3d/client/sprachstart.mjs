// 0.99.39 Englische Fassung: erstes Modul von client/spiel.mjs – lädt das Wörterbuch (client/uebersetzung.mjs), bevor die Oberfläche entsteht
import { uebersetzungStarten } from './uebersetzung.mjs';
export { sprache, englisch, spracheMerken, spracheDatei, t } from './uebersetzung.mjs';
await uebersetzungStarten();
