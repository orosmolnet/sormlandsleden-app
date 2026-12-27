# Etappkartan: Sörmlandsleden i mobilen

En liten webbapp som visar Sörmlandsledens etapper, din position och hur långt du har gått
och har kvar. Den visar också vindskydd, eldstäder, vatten, mat, övernattning och hållplatser nära
leden, med avgångstider: live där SL kör, annars enligt tidtabell. Man väljer själv vad som syns på kartan,
och kan kryssa i vilka etapper man har gått. Kryssen sparas bara i mobilen. Appen är ett privat projekt och har ingen
koppling till Föreningen Sörmlandsleden.

Positionen används bara när appen syns på skärmen och skickas inte till någon server.
Kartan ligger på samma webbplats som appen och kan sparas i mobilen etapp för etapp.
SL ser vilken hållplats man öppnar.

## Köra lokalt

```sh
npm start   # öppna http://127.0.0.1:8080
npm test
```

`scripts/build.mjs` bygger `data/etapper.json` från OpenStreetMap. Egna noteringar om platser
skrivs i `data/noteringar.json`, och kommer med vid nästa bygge.

Höj versionen i `sw.js` när en fil ändras, annars får mobiler inte uppdateringen.

## Källor och licenser

- Ledens sträckning och platserna i `data/`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  tillgängliga under [Open Database License](https://opendatacommons.org/licenses/odbl/).
- Avgångstider: SL via [Trafiklab.se](https://www.trafiklab.se). Hämtas när man trycker på en hållplats.
- Tidtabell utanför SL: GTFS Sverige 2 från [Trafiklab.se](https://www.trafiklab.se). `npm run hamta-tidtabell` hämtar den
  med en egen nyckel, se `.env-example`.
- Bakgrundskartan: OpenStreetMap-data i [Protomaps](https://protomaps.com) format. `npm run bygg-karta` bygger `karta/`.
  Ritas med protomaps-leaflet, se `vendor/protomaps/LICENSE`.
- Kartbiblioteket [Leaflet](https://leafletjs.com): se `vendor/leaflet/LICENSE`.

Kontrollera alltid eldningsförbud och lokala regler. Vattnet är inte kontrollerat.
