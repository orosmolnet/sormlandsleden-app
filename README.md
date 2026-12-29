# Etappkartan

A small, mobile-first web app for hiking Sörmlandsleden, a long-distance trail south of Stockholm, Sweden.
It shows where you are on a stage, how far you have walked and how far is left.

**Live: https://etappkartan.se** (the interface is in Swedish)

Etappkartan is an unofficial hobby project with no connection to Föreningen Sörmlandsleden, the association that maintains the trail.

## Features

- All 62 main stages and 30 side stages. Side stages are drawn dashed in purple.
- Your position on the trail, with distance walked and remaining. "Börja här" (start here) counts from where you
  are, and can be pressed before you reach the trail.
- Water, shelters, fire places, public transport, food and lodging along the whole trail, with a filter for what to show.
- Departures: live from SL in the Stockholm region, otherwise from a timetable. Stops that SL shares with other companies
  show both.
- "Mina etapper" (my stages): tick off completed stages, see your progress and copy a backup link.
- Works offline once opened. The base map is saved on the phone one stage at a time, on request.

## Privacy

There are no accounts, cookies or analytics. Your position is only used while the app is visible, and your
coordinates are never sent. Unless a stage is saved, map tiles for the area you look at are fetched from GitHub, which
can then tell roughly where that is. Completed stages are stored only on the phone. SL can see which stop you open, and
GitHub, which hosts the site, may log visits.

## Run locally

You need Node.js 22 or later and Python 3. The app itself has no build step and no dependencies to install.

```sh
npm start   # then open http://127.0.0.1:8080
npm test
```

Use a private window when you try out changes, since the browser otherwise shows its saved copy of the app.

The base map and the timetable are generated files that are not in the repository. Without them the app still runs, but
with an empty background and without departures outside SL. To create them:

| Command | Creates | Needs |
| --- | --- | --- |
| `npm run bygg-karta` | `karta/`, the base map tiles | `npm ci` and [go-pmtiles](https://github.com/protomaps/go-pmtiles) |
| `npm run hamta-tidtabell` | `data/tidtabell.json`, the timetable | `GTFS_KEY` in `.env`, see `.env-example` |

`npm run prova-trafiklab` checks which departures Trafiklab has outside SL. It needs `TRAFIKLAB_KEY` in `.env`.

## Updating the trail data

`data/etapper.json` holds the stages and all places along them. `scripts/build.mjs` builds it from OpenStreetMap; the
queries to run first are at the top of that file. Your own notes about places go in `data/noteringar.json` and are
included in the next build. This is done by hand, so that the changes can be reviewed before they are published. Links to
domains that no longer exist are left out. The date of the data is shown in the app.

## Publishing

GitHub Actions ([publicera.yml](.github/workflows/publicera.yml)) runs the tests and publishes to GitHub Pages on every
push to `main` and once a night. It also downloads the timetable daily and rebuilds the base map monthly. The timetable
needs the repository secret `GTFS_KEY`. If a download or build fails, the previous result is published and the next run
tries again.

GitHub pauses the nightly run after 60 days without activity in the repository. It has to be enabled again under Actions,
otherwise departures outside SL disappear after about a month.

Phones use their saved copy of the app until the version of `CACHE` in `sw.js` changes. The workflow sets it from the
commit, so there is nothing to bump. New files must be added to `FILES` in `sw.js`.

## Project structure

| Path | Contents |
| --- | --- |
| `index.html`, `style.css`, `js/` | The app: plain HTML, CSS and JavaScript modules. `js/app.js` ties it together. |
| `sw.js` | The service worker that makes the app work offline |
| `404.html`, `robots.txt`, `sitemap.xml` | The page for unknown addresses, and files for search engines. `security.txt` is written when publishing. |
| `data/` | Stages, places and notes |
| `scripts/` | Builds the data, the base map and the timetable |
| `tests/` | Tests, run with Node's built-in test runner |
| `vendor/` | Leaflet and protomaps-leaflet |

Comments, test names and documentation are written in English. Text shown to visitors is in Swedish.

## Sources and licences

- Trail, places and base map: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under
  the [Open Database License](https://opendatacommons.org/licenses/odbl/). The data in `data/` has been processed.
- Base map tiles: made from the daily builds by [Protomaps](https://protomaps.com).
- Live departures: SL through [Trafiklab.se](https://www.trafiklab.se).
- Timetable: GTFS Sverige 2 from Samtrafiken through [Trafiklab.se](https://www.trafiklab.se).
- [Leaflet](https://leafletjs.com) (`vendor/leaflet/LICENSE`) and
  [protomaps-leaflet](https://github.com/protomaps/protomaps-leaflet) (`vendor/protomaps/LICENSE`).

The map may be wrong or out of date. Always follow the markings along the trail, and check fire bans and local rules.
The water has not been tested.
