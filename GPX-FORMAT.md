# GPX-Format für die App „Bergkarte“

Anleitung für den Chat, der eine Tour erarbeitet hat und sie an die App übergeben soll.

## Auftrag

Erzeuge aus dem zuletzt gültigen Stand der Tour **eine einzige GPX-Datei** in diesem Format und lege sie im Repo `n-marius/Bergkarte` unter `touren/` ab. Führe dort `python3 build-touren.py` aus und übertrage GPX-Datei und `touren/index.json` zusammen auf `main`. Die App lädt die Tour dann von selbst. Eine geänderte Tour behält ihren Dateinamen. Ohne Zugriff auf das Repo sendest du dem Nutzer die Datei zum Importieren.

- Nimm die Koordinaten aus den eigenen Daten und Skripten (Höhenmodell, Route, Korridor), nie aus dem Gedächtnis und nie von einer Karte abgelesen. Fehlen die Arbeitsdateien, berechne sie mit denselben Skripten und Parametern neu und vergleiche Länge und Abstände mit den zuletzt genannten Werten. Gelingt das nicht, sag es, statt Werte zu schätzen.
- Übernimm jede Gefahr, die in der Karte, im Roadbook oder im Chat genannt wurde. Zeichne sie als Fläche oder Linie, wenn die Ausdehnung bekannt ist. Ein einzelner Punkt genügt nur für punktförmige Gefahren.
- Keine Hilfspunkte für andere Geräte (z. B. „K1 L50 R250“ oder „!SCHL 1“ bis „!SCHL 8“). Der Korridor kommt als Fläche, die Schluchtkante als durchgehende Linie.

## Aufbau

Koordinaten in WGS84, Dezimalgrad mit Punkt, mindestens 5 Nachkommastellen. Datei in UTF-8. In Namen `&` als `&amp;` und `<` als `&lt;` schreiben. Die Zusatzfelder mit `bk:` stehen immer in `<extensions>`.

| Inhalt | GPX-Element | Zusatzfelder |
|---|---|---|
| Name der Tour | `<metadata><name>` | keine |
| Tagesabschnitt | `<trk>`, je Tag ein eigener, in zeitlicher Reihenfolge | **keine**, sonst wird es kein Abschnitt |
| Punkt | `<wpt>` | `bk:typ` |
| Kreis | `<wpt>` am Mittelpunkt | `bk:typ`, `bk:radius` |
| Linie | `<trk>` | `bk:typ`, `bk:form` = `line` |
| Fläche | `<trk>`, Umriss geschlossen (letzter Punkt = erster) | `bk:typ`, `bk:form` = `area` |

- **Radius** in ganzen Metern, ohne Einheit.
- **Notiz** (optional) in `<desc>`, direkt nach `<name>`.
- **Höhen:** Jeder Punkt eines Tagesabschnitts braucht `<ele>` in Metern, sonst fehlen Höhenprofil und Gehzeit. Bei Flächen und Linien weglassen, außer bei Alternativrouten.
- **Aussparungen:** weitere `<trkseg>` im selben `<trk>`. Sie müssen ganz innerhalb des Umrisses liegen. Getrennte Flächen bekommen je einen eigenen `<trk>`.
- **Punktdichte:** Tagesabschnitte höchstens etwa alle 25 bis 50 m ein Punkt. Umrisse dürfen vereinfacht werden, aber nur so, dass Gefahrenflächen nicht kleiner und der Korridor nicht größer wird.
- **Umrisse glatt zeichnen:** Rasterkanten (Treppenstufen) vor dem Export glätten und danach am Höhenmodell prüfen, dass der Korridor kein ungeprüftes Gelände einschließt.
- **Umrisse am Gelände ausrichten:** Sperrzonen, Schluchten, Seen und Steilhänge folgen dem tatsächlichen Rand. Ein Kreis nur, wenn die Ausdehnung nicht genauer bekannt ist.
- **Alternativrouten** als Linie mit `bk:typ` = `alternative`, mit `<ele>`. Die App zeichnet sie gestrichelt mit Namen. Als Tagesabschnitt zählen sie nicht.
- **Rahmen:** eine Fläche mit `bk:typ` = `rahmen` zeigt, wie weit die Eintragungen reichen. Innerhalb müssen alle Gefahren erfasst sein. In die Notiz gehört, was erfasst wurde und was nicht. Er wird nur als Umriss gezeichnet.
- **Hin- und Rückweg** auf derselben Spur bleiben in einem Tagesabschnitt und werden ausgeschrieben, also hin und wieder zurück.

## Korridor

Der Korridor ist die zulässige Abweichung von der Route, kein Gebiet zur freien Wegwahl: ein durchgehendes Band beidseits der Linie, so breit, wie das Gelände geprüft und die Abweichung sinnvoll ist (Richtwert bis 300 m je Seite). Vor Hindernissen wird er allmählich schmaler. Lagerflächen liegen ganz im Korridor, soweit sie ohne Hindernis erreichbar sind. Keine Löcher, Ausläufer oder Sackgassen, keine Flächen hinter Bächen oder anderen Hindernissen. Die ganze Route einschließlich Start und Ziel muss im Korridor liegen. Jede Alternativroute bekommt einen eigenen, ebenso geprüften Korridor, der lückenlos an den Hauptkorridor anschließt. Der Name nennt die Alternative. Aneinander grenzende Korridore behandelt die App als ein Gebiet: Der angezeigte Abstand zum Korridorrand zählt gemeinsame Kanten nicht mit.

Prüfgrundlage ist ein Höhenmodell mit 2 m Raster, wo es eins gibt (nördlich von 60° z. B. ArcticDEM, frei abrufbar). Geprüft werden Hangneigung, Stufen, Wasserflächen und der Auslauf von Lawinenhängen, nicht nur die Linie. Bäche und erkennbare Gräben kommen als Gefahr (`furt`) in die Datei. Route, Alternativen und Korridore queren sie nicht. Geht es nicht anders, muss die Querung belegt begehbar sein (z. B. Brücke), sonst entfällt die Variante.

## Typen

Nur diese Kürzel sind erlaubt. Symbol und Farbe folgen daraus.

**Gefahren:** lawine = Lawinenhang, wechte = Wechte, spalte = Gletscherspalten, rinne = Rinne, Triebschnee, eis = Vereiste Stelle, see = See, Seeeis, absturz = Absturzkante, Schlucht, steil = Steilhang, steinschlag = Steinschlag, block = Blockwerk, Geröll, furt = Bach, Furt, sumpf = Sumpf, Schneematsch, sicht = Orientierung schwierig, wind = Windexponiert, gewitter = Gewitterexponiert, heiss = Heiße Quelle, heißer Boden, gas = Vulkangas, vulkan = Vulkanische Aktivität, sperr = Sperrzone, tiere = Tiere, Herdenschutz, gefahr = Andere Gefahr

**Orte und Flächen:** weg = Wegpunkt, start = Start, ziel = Ziel, umkehr = Umkehrpunkt, treff = Treffpunkt, korridor = Korridor (nur als Fläche), alternative = Alternativroute (nur als Linie), rahmen = Erfasstes Gebiet (nur als Fläche), lager = Lagerplatz, huette = Hütte, schutz = Biwak, Schutzraum, wasser = Trinkwasser, depot = Depot, gipfel = Gipfel, pass = Pass, Sattel, aussicht = Aussicht, denkmal = Sehenswürdigkeit, foto = Fotostelle, bruecke = Brücke, Übergang, schneefeld = Schneefeld, parken = Parkplatz, halt = Haltestelle, empfang = Handyempfang, hilfe = Rettung, Erste Hilfe

## Beispiel

Die Koordinaten sind erfunden.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Claude" xmlns="http://www.topografix.com/GPX/1/1" xmlns:bk="https://github.com/n-marius/Bergkarte">
<metadata><name>Beispieltour</name></metadata>
<wpt lat="47.00000" lon="12.00000"><ele>635</ele><name>Lager</name><desc>Notiz</desc><extensions><bk:typ>lager</bk:typ></extensions></wpt>
<wpt lat="47.01000" lon="12.01000"><name>Kraterrand</name><extensions><bk:typ>wechte</bk:typ><bk:radius>520</bk:radius></extensions></wpt>
<trk><name>Tag 1: Start bis Lager</name><trkseg><trkpt lat="46.99000" lon="12.00000"><ele>130</ele></trkpt><trkpt lat="47.00000" lon="12.00000"><ele>635</ele></trkpt></trkseg></trk>
<trk><name>Schluchtkante</name><desc>Kante</desc><extensions><bk:typ>absturz</bk:typ><bk:form>line</bk:form></extensions><trkseg><trkpt lat="46.99000" lon="12.00500"/><trkpt lat="46.99500" lon="12.00500"/></trkseg></trk>
<trk><name>Korridor</name><extensions><bk:typ>korridor</bk:typ><bk:form>area</bk:form></extensions><trkseg><trkpt lat="46.98000" lon="11.99000"/><trkpt lat="46.98000" lon="12.02000"/><trkpt lat="47.02000" lon="12.02000"/><trkpt lat="47.02000" lon="11.99000"/><trkpt lat="46.98000" lon="11.99000"/></trkseg><trkseg><trkpt lat="47.00300" lon="12.00300"/><trkpt lat="47.00300" lon="12.00500"/><trkpt lat="47.00500" lon="12.00400"/><trkpt lat="47.00300" lon="12.00300"/></trkseg></trk>
</gpx>
```

## Prüfung vor dem Veröffentlichen

1. Datei mit einem XML-Parser einlesen, jedes `bk:typ` gegen die Liste prüfen.
2. Alle Umrisse geschlossen, Aussparungen vollständig innen.
3. Jeder Tag beginnt dort, wo der vorige endet.
4. Kleinsten Abstand der Route zu jeder Gefahr berechnen und nennen.
5. Anteil der Route im Korridor berechnen. Er muss 100 % sein. Fehlt etwas, die Stelle nennen und den Korridor nicht ohne Geländeprüfung erweitern.
6. Prüfen, dass alle Gefahren innerhalb des Rahmens liegen oder dort abgeschnitten sind.
7. Dem Nutzer eine kurze Liste schicken: Länge je Tag, Anzahl der Punkte, Linien und Flächen, dazu je Gefahr der kleinste Abstand der Route.
