# Sörmlandsleden etapp 1 i mobilen

En liten webbapp som visar etapp 1, din position och hur långt du har gått och har kvar.
Den visar också eldstäder och vatten nära leden. Appen är ett privat projekt och har ingen
koppling till Föreningen Sörmlandsleden.

Positionen används bara när appen syns på skärmen och skickas inte till någon server.
Kartbilderna hämtas från OpenStreetMap, som därför kan se vilket område som visas.

## Köra lokalt

```sh
npm start   # öppna http://127.0.0.1:8080
npm test
```

Höj versionen i `sw.js` när en fil ändras, annars får mobiler inte uppdateringen.

## Källor och licenser

- Ledens sträckning och platserna i `data/`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  tillgängliga under [Open Database License](https://opendatacommons.org/licenses/odbl/).
- Kartbiblioteket [Leaflet](https://leafletjs.com): se `vendor/leaflet/LICENSE`.

Kontrollera alltid eldningsförbud och lokala regler. Vattnet är inte kontrollerat.
