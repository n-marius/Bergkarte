# Bergkarte

Web-App für das iPhone: GPS auf OSM- und Topo-Karte, offline nutzbar, mit Touren in Tagesabschnitten und Gefahrenstellen. Weltweit einsetzbar. Eigene Einträge bleiben auf dem Gerät, Touren kommen aus dem Ordner `touren/` in diesem Repo.

## Veröffentlichen

GitHub: Settings, Pages, „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.

Nach jeder Änderung an den Dateien `python3 build-sw.py` ausführen, sonst bleibt auf dem iPhone die alte Fassung aktiv. In der App dann „Mehr“, „Nach Update suchen“.

## Installieren

Seite in Safari öffnen, Teilen-Taste, „Zum Home-Bildschirm“. Danach nur noch über das Symbol öffnen, denn Safari und die installierte App haben getrennte Speicher.

## Touren im Repo

Die App liest `touren/index.json` beim Öffnen (höchstens alle 10 Minuten) und lädt neue oder geänderte Touren von selbst. Danach liegen sie auf dem Gerät und funktionieren offline.

Tour hinzufügen oder ändern:

1. GPX-Datei nach [GPX-FORMAT.md](GPX-FORMAT.md) in `touren/` ablegen. Eine geänderte Tour behält ihren Dateinamen, sonst gilt sie als neue Tour.
2. `python3 build-touren.py` ausführen. Das prüft die Dateien und schreibt das Verzeichnis neu.
3. Beides auf `main` übertragen. `build-sw.py` ist dafür nicht nötig.

Verhalten der App:

- Während einer Führung oder Aufzeichnung wird keine Tour ausgetauscht. Die neue Fassung wartet, bis sie beendet ist.
- Eigene und selbst geänderte Einträge bleiben bei einer neuen Fassung erhalten. Ausgeblendetes und Gelöschtes bleibt es, solange der Eintrag im Repo unverändert ist.
- Wird eine Datei aus dem Repo entfernt, bleibt die Tour auf dem Gerät.
- Repo und Seite sind öffentlich, also auch die Touren.

## Touren aus anderen Quellen

[GPX-FORMAT.md](GPX-FORMAT.md) beschreibt, wie Gefahren, Flächen und Tagesabschnitte in einer GPX-Datei stehen müssen.

## Zusatzebenen für Island

In der Kartenansicht lassen sich zwei Ebenen einschalten. Sie liegen als Dateien in `layers/` und funktionieren offline (Stand 28.12.2026).

- **Kein Handyempfang** (`netz.json`): berechnete 4G-Abdeckung aller Anbieter im Freien, Quelle Fjarskiptastofa über gis.natt.is, auf ein 100-m-Raster zusammengefasst. Lücken unter etwa 0,12 km² sind nicht dargestellt.
- **Drohnenzonen** (`drohnen.json`): Verbots- und Bedingungszonen der Samgöngustofa, dazu Schutzgebiete der Náttúruverndarstofnun. Kontrollzonen der Flughäfen, NOTAMs und zeitweilige Sperrungen fehlen.

## Grenzen

- iOS hält Web-Apps an, sobald das iPhone gesperrt oder die App gewechselt wird. Ortung und Aufzeichnung laufen nur im Vordergrund.
- Die App zeigt den Abstand zu Gefahren, Route und Korridorrand an, warnt aber nicht.
- Die Hangneigung stammt aus groben Höhendaten und ersetzt keine Beurteilung im Gelände.

## Datenquellen

- Karte online: OpenStreetMap-Standardkacheln. Offline-Downloads sind dort verboten, die App speichert sie deshalb nicht.
- Offline-Karte: OpenFreeMap (OpenMapTiles, Daten © OpenStreetMap-Mitwirkende, ODbL). Erlaubt sind 3.000 Kacheln und 50 MB je Download bei vier parallelen Anfragen, die App hält das ein.
- Höhen: Terrain Tiles, https://registry.opendata.aws/terrain-tiles
- Bibliotheken: MapLibre GL JS (BSD-3-Clause), maplibre-contour (BSD-3-Clause), Material Design Icons (Apache 2.0), Noto Sans (OFL)
