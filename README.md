# Bergkarte

Web-App für das iPhone: GPS auf OSM- und Topo-Karte, offline nutzbar, mit Touren in Tagesabschnitten und Gefahrenstellen. Weltweit einsetzbar. Alle Einträge bleiben auf dem Gerät.

## Veröffentlichen

GitHub: Settings, Pages, „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.

Nach jeder Änderung an den Dateien `python3 build-sw.py` ausführen, sonst bleibt auf dem iPhone die alte Fassung aktiv. In der App dann „Mehr“, „Nach Update suchen“.

## Installieren

Seite in Safari öffnen, Teilen-Taste, „Zum Home-Bildschirm“. Danach nur noch über das Symbol öffnen, denn Safari und die installierte App haben getrennte Speicher.

## Touren aus anderen Quellen

[GPX-FORMAT.md](GPX-FORMAT.md) beschreibt, wie Gefahren, Flächen und Tagesabschnitte in einer GPX-Datei stehen müssen.

## Grenzen

- iOS hält Web-Apps an, sobald das iPhone gesperrt oder die App gewechselt wird. Ortung und Aufzeichnung laufen nur im Vordergrund.
- Die App zeigt den Abstand zur nächsten eingetragenen Gefahr an, warnt aber nicht.
- Die Hangneigung stammt aus groben Höhendaten und ersetzt keine Beurteilung im Gelände.

## Datenquellen

- Karte online: OpenStreetMap-Standardkacheln. Offline-Downloads sind dort verboten, die App speichert sie deshalb nicht.
- Offline-Karte: OpenFreeMap (OpenMapTiles, Daten © OpenStreetMap-Mitwirkende, ODbL). Erlaubt sind 3.000 Kacheln und 50 MB je Download bei vier parallelen Anfragen, die App hält das ein.
- Höhen: Terrain Tiles, https://registry.opendata.aws/terrain-tiles
- Bibliotheken: MapLibre GL JS (BSD-3-Clause), maplibre-contour (BSD-3-Clause), Material Design Icons (Apache 2.0), Noto Sans (OFL)
