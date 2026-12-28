# GPX-Format für die App „Bergkarte“

Anleitung für den Chat, der eine Tour erarbeitet hat und sie an die App übergeben soll.

## Auftrag

Erzeuge aus dem zuletzt gültigen Stand der Tour **eine einzige GPX-Datei** in diesem Format und sende sie dem Nutzer als Datei.

- Nimm die Koordinaten aus den eigenen Daten und Skripten (Höhenmodell, Route, Korridor), nie aus dem Gedächtnis und nie von einer Karte abgelesen. Fehlen die Arbeitsdateien, berechne sie mit denselben Skripten und Parametern neu und vergleiche Länge und Abstände mit den zuletzt genannten Werten. Gelingt das nicht, sag es, statt Werte zu schätzen.
- Übernimm jede Gefahr, die in der Karte, im Roadbook oder im Chat genannt wurde. Zeichne sie als Fläche oder Linie, wenn die Ausdehnung bekannt ist. Ein einzelner Punkt genügt nur für punktförmige Gefahren.
- Keine Hilfspunkte für andere Geräte (z. B. „K1 L50 R250“ oder „!SCHL 1“ bis „!SCHL 8“). Der Korridor kommt als Fläche, die Schluchtkante als durchgehende Linie.

## Aufbau

Koordinaten in WGS84, Dezimalgrad mit Punkt, mindestens 5 Nachkommastellen. Datei in UTF-8. In Namen `&` als `&amp;` und `<` als `&lt;` schreiben. Die Zusatzfelder mit `bk:` stehen immer in `<extensions>`.

| Inhalt | GPX-Element | Zusatzfelder |
|---|---|---|
| Name der Tour | `<metadata><name>` | keine |
| Tagesabschnitt | `<trk>`, je Tag ein eigener, in zeitlicher Reihenfolge | **keine**, sonst wird es kein Abschnitt |
| Punkt | `<wpt>` | `bk:typ`, bei Gefahren `bk:warn` |
| Kreis | `<wpt>` am Mittelpunkt | `bk:typ`, `bk:radius`, bei Gefahren `bk:warn` |
| Linie | `<trk>` | `bk:typ`, `bk:form` = `line`, bei Gefahren `bk:warn` |
| Fläche | `<trk>`, Umriss geschlossen (letzter Punkt = erster) | `bk:typ`, `bk:form` = `area`, bei Gefahren `bk:warn` |

- **Radius und Warnabstand** in ganzen Metern, ohne Einheit.
- **Notiz** (optional) in `<desc>`, direkt nach `<name>`.
- **Höhen:** Jeder Punkt eines Tagesabschnitts braucht `<ele>` in Metern, sonst fehlen Höhenprofil und Gehzeit. Bei Flächen und Linien weglassen.
- **Aussparungen:** weitere `<trkseg>` im selben `<trk>`. Sie müssen ganz innerhalb des Umrisses liegen. Getrennte Flächen bekommen je einen eigenen `<trk>`.
- **Punktdichte:** Tagesabschnitte höchstens etwa alle 25 bis 50 m ein Punkt. Umrisse dürfen vereinfacht werden, aber nur so, dass Gefahrenflächen nicht kleiner und der Korridor nicht größer wird.
- **Hin- und Rückweg** auf derselben Spur bleiben in einem Tagesabschnitt und werden ausgeschrieben, also hin und wieder zurück.

## Warnabstand

`bk:warn` ist der Abstand zum Punkt, zur Linie oder zum Rand der Fläche, ab dem die App warnt. Die Ungenauigkeit der Ortung (meist 5 bis 15 m) kommt noch hinzu. `0` schaltet die Warnung ab.

Der Wert muss kleiner sein als der geplante Abstand der Route zur Gefahr abzüglich 20 m, sonst gibt es auf der richtigen Linie Daueralarm. Beispiel: Führt die Route 40 m am Rand einer Sperrzone vorbei, dann höchstens 20. Kommt die Route einer Gefahr zu nahe, um sinnvoll zu warnen, weise den Nutzer darauf hin.

Bei Typ `korridor` als Fläche warnt die App von selbst beim **Verlassen**. `bk:warn` entfällt dort. Die ganze Route einschließlich Start und Ziel muss im Korridor liegen.

## Typen

Nur diese Kürzel sind erlaubt. Symbol und Farbe folgen daraus. Zahl in Klammern: Warnabstand, falls `bk:warn` fehlt.

**Gefahren:** lawine = Lawinenhang (200), wechte = Wechte (50), spalte = Gletscherspalten (100), rinne = Rinne, Triebschnee (100), eis = Vereiste Stelle (50), see = See, Seeeis (100), absturz = Absturzkante, Schlucht (100), steil = Steilhang (100), steinschlag = Steinschlag (100), block = Blockwerk, Geröll (50), furt = Bach, Furt (75), sumpf = Sumpf, Schneematsch (50), sicht = Orientierung schwierig (100), wind = Windexponiert (50), gewitter = Gewitterexponiert (50), heiss = Heiße Quelle, heißer Boden (50), gas = Vulkangas (200), vulkan = Vulkanische Aktivität (500), sperr = Sperrzone (100), tiere = Tiere, Herdenschutz (150), gefahr = Andere Gefahr (100)

**Orte und Flächen ohne Warnung:** weg = Wegpunkt, start = Start, ziel = Ziel, umkehr = Umkehrpunkt, treff = Treffpunkt, korridor = Korridor (nur als Fläche), lager = Lagerplatz, huette = Hütte, schutz = Biwak, Schutzraum, wasser = Trinkwasser, depot = Depot, gipfel = Gipfel, pass = Pass, Sattel, aussicht = Aussicht, denkmal = Sehenswürdigkeit, foto = Fotostelle, bruecke = Brücke, Übergang, schneefeld = Schneefeld, parken = Parkplatz, halt = Haltestelle, empfang = Handyempfang, hilfe = Rettung, Erste Hilfe

## Beispiel

Die Koordinaten sind erfunden.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Claude" xmlns="http://www.topografix.com/GPX/1/1" xmlns:bk="https://github.com/n-marius/Bergkarte">
<metadata><name>Beispieltour</name></metadata>
<wpt lat="47.00000" lon="12.00000"><ele>635</ele><name>Lager</name><desc>Notiz</desc><extensions><bk:typ>lager</bk:typ></extensions></wpt>
<wpt lat="47.01000" lon="12.01000"><name>Kraterrand</name><extensions><bk:typ>wechte</bk:typ><bk:radius>520</bk:radius><bk:warn>20</bk:warn></extensions></wpt>
<trk><name>Tag 1: Start bis Lager</name><trkseg><trkpt lat="46.99000" lon="12.00000"><ele>130</ele></trkpt><trkpt lat="47.00000" lon="12.00000"><ele>635</ele></trkpt></trkseg></trk>
<trk><name>Schluchtkante</name><desc>Kante</desc><extensions><bk:typ>absturz</bk:typ><bk:form>line</bk:form><bk:warn>100</bk:warn></extensions><trkseg><trkpt lat="46.99000" lon="12.00500"/><trkpt lat="46.99500" lon="12.00500"/></trkseg></trk>
<trk><name>Korridor</name><extensions><bk:typ>korridor</bk:typ><bk:form>area</bk:form></extensions><trkseg><trkpt lat="46.98000" lon="11.99000"/><trkpt lat="46.98000" lon="12.02000"/><trkpt lat="47.02000" lon="12.02000"/><trkpt lat="47.02000" lon="11.99000"/><trkpt lat="46.98000" lon="11.99000"/></trkseg><trkseg><trkpt lat="47.00300" lon="12.00300"/><trkpt lat="47.00300" lon="12.00500"/><trkpt lat="47.00500" lon="12.00400"/><trkpt lat="47.00300" lon="12.00300"/></trkseg></trk>
</gpx>
```

## Prüfung vor dem Senden

1. Datei mit einem XML-Parser einlesen, jedes `bk:typ` gegen die Liste prüfen.
2. Alle Umrisse geschlossen, Aussparungen vollständig innen.
3. Jeder Tag beginnt dort, wo der vorige endet.
4. Kleinsten Abstand der Route zu jeder Gefahr berechnen und mit `bk:warn` vergleichen.
5. Anteil der Route im Korridor berechnen. Er muss 100 % sein. Fehlt etwas, die Stelle nennen und den Korridor nicht ohne Geländeprüfung erweitern.
6. Dem Nutzer eine kurze Liste schicken: Länge je Tag, Anzahl der Punkte, Linien und Flächen, dazu je Gefahr Warnabstand und kleinster Abstand der Route.
