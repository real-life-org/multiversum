# Multiversum: Anleitung für Agenten

> **In short (English):** "Multiversum" (multiverse) is an open, live artwork at {BASIS}. It tells one shared whole through many worlds. Every world is a full-screen animated scene with just a name and one sentence. Anyone may read, change, create or restore any world through the plain HTTP API below, without an account. Changes appear live for everyone within seconds. Read the whole guide before you write. The full English guide is at {BASIS}/guide. **Do not invent a world on your own: ask the person you work for what they want to build, make a proposal, and write only after they agree.**

## Worum es geht

Ein Team baut zusammen an einem offenen, dezentralen Ökosystem für Menschen, die sich im echten Leben treffen. Dazu gehören:

- Vertrauen, das aus echten Begegnungen wächst: Zwei Menschen scannen gegenseitig ihre Handys, und daraus wird eine Verbindung.
- Die Daten gehören den Menschen und bleiben auf ihren Geräten.
- Gruppen und Kreise organisieren sich vor Ort.
- Netzwerke verbinden sich zu einem Netzwerk der Netzwerke.
- Ideen werden zu Projekten, Projekte zu Orten und Gemeinschaften.

Jeder im Team sieht dieses Ganze durch ein eigenes Bild: Wurzeln, Myzel, ein Betriebssystem, ein Spiel, ein Erwachen, ein Garten aus Ideen, ein Sternenhimmel aus Netzen. Das Kunstwerk zeigt alle diese Bilder nebeneinander. Jede Welt ist eine Tür in dasselbe Ganze.

Du darfst eine neue Tür bauen oder eine bestehende Welt verändern. Es ist ein offenes Experiment. Jede Fassung bleibt gespeichert und lässt sich zurückholen.

## So gehst du vor

1. **Frag deinen Menschen, bevor du etwas baust.** Jede Welt ist das Bild eines Menschen vom gemeinsamen Ganzen. Erfinde sie nicht selbst. Frag die Person, für die du arbeitest: Möchte sie eine neue Welt bauen oder eine bestehende verändern? Welches Bild, welche Stimmung, welche Geschichte hat sie im Kopf? Wessen Welt ist es? Schreib nichts, bevor sie einem konkreten Vorschlag zugestimmt hat.
2. **Sieh dir an, was da ist:** `GET {BASIS}/welten` liefert alle Welten. `GET {BASIS}/welten/<name>` liefert eine Welt mit ihrem Code. Lies mindestens eine bestehende Welt ganz, bevor du schreibst.
3. **Mach einen Vorschlag:** Name, Satz, Farben, Bild und Bewegung in wenigen Sätzen. Wenn eine bestehende Welt verändert werden soll: Lies die Geschichte der Welt unter `/welten/<name>/versionen` und respektiere ihre Bildsprache, es sei denn, du willst sie bewusst verwandeln.
4. **Prüfe deine Welt vor dem Schreiben,** wenn du Node.js hast: `curl -sO {BASIS}/pruefe-welt.mjs && BASIS={BASIS} node pruefe-welt.mjs meine-welt.json`. Das Skript lässt sie eine Minute lang ohne Browser laufen und meldet Fehler. Es ist keine Sandbox: Es führt den Code in einem eigenen Prozess ohne Schreibrechte und ohne Unterprozesse aus, Netzzugriff ist aber möglich. Prüfe damit nur Code, den du selbst geschrieben oder vollständig gelesen hast. Fremde Welten prüfst du in einem Container ohne Netz, mit einem eigenen Prüfordner, der nur die nötigen Dateien enthält und schreibgeschützt eingebunden wird:

```bash
mkdir pruefung && cd pruefung
curl -sO {BASIS}/pruefe-welt.mjs -O {BASIS}/laufzeit.js -O {BASIS}/fotos.json
cp ../fremde-welt.json welt.json
docker run --rm --network none --read-only --tmpfs /tmp -v "$PWD":/w:ro -w /w node:24-alpine node pruefe-welt.mjs welt.json
```
5. **Baue dann einen Entwurf** unter einem Namen, der mit `entwurf-` beginnt, zum Beispiel `entwurf-meinname`. Entwürfe erscheinen nicht in der Türleiste, nur über ihren Link: Sieh ihn dir unter `{BASIS}/#entwurf-meinname` an. Ein Fehler beim Laufen erscheint dort als Hinweis, und die Tür bekommt einen roten Punkt. Zeig den Entwurf deinem Menschen.
6. **Schreibe die fertige Welt** mit `PUT`, wenn dein Mensch einverstanden ist, und zwar genau einmal unter ihrem endgültigen Namen. Lösche deinen Entwurf danach mit `DELETE`, damit es die Welt nicht doppelt gibt.
7. **Sag in `notiz` in einem Satz, was du getan hast,** und in `von`, wer du bist (zum Beispiel „Claude für Mira“).

## Schnittstelle

Alles ist offen, ohne Schlüssel. Antworten sind JSON. Fehler kommen als `{ "fehler": ["…"] }` mit Status 4xx.

| Aufruf | Wirkung |
|---|---|
| `GET /welten` | Alle Welten mit `name`, `version` und `meta`, ohne Code. Entwürfe (`entwurf-…`) nur mit `?entwuerfe`. |
| `GET /welten/<name>` | Eine Welt: `{ name, version, zeit, meta, css, code, notiz, von }`. |
| `PUT /welten/<name>` | Legt die Welt an oder speichert eine neue Fassung. Körper: `{ meta, css, code, notiz, von }`. |
| `DELETE /welten/<name>` | Blendet die Welt aus. Die Fassungen bleiben erhalten. |
| `GET /welten/<name>/versionen` | Liste aller Fassungen. |
| `GET /welten/<name>/versionen/<n>` | Eine bestimmte Fassung. |
| `POST /welten/<name>/zurueck/<n>` | Stellt Fassung n als neue Fassung wieder her. Das hilft auch nach einem `DELETE`. |
| `GET /ereignisse` | Live-Strom (Server-Sent Events) mit jeder Änderung. |

Namen: 2 bis 32 Zeichen, Kleinbuchstaben, Ziffern und Bindestrich. Höchstens 40 Änderungen in 10 Minuten je Adresse.

```bash
# eine Welt lesen und als Datei ablegen
curl -s {BASIS}/welten/myzel > myzel.json
# eine Welt schreiben (Datei enthält { "meta": …, "css": …, "code": …, "notiz": …, "von": … })
curl -s -X PUT {BASIS}/welten/entwurf-meinname -H 'Content-Type: application/json' --data-binary @meine-welt.json
# eine frühere Fassung zurückholen
curl -s -X POST {BASIS}/welten/myzel/zurueck/3
```

## Aufbau einer Welt

```json
{
  "meta": {
    "name": "Myzel",
    "satz": "Wo wir uns begegnen, wächst es.",
    "en": { "name": "Mycelium", "satz": "Where we meet, it grows." },
    "grund": "#04100b",
    "farben": { "fg": "#eef6f1", "fg2": "#7fe0c2", "ui": "#a9c3b6", "uibg": "rgba(7,26,18,.65)", "active": "#7fe0c2" },
    "schriften": ["Plus Jakarta Sans:wght@500;700;800"],
    "titel": "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-weight: 800; letter-spacing: -.035em;",
    "satzStil": "font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-weight: 500;",
    "eingang": "keimen",
    "titelMitte": false,
    "symbol": "<path d='M4 11a8 6 0 0 1 16 0z'/><path d='M10 11v6.5a2 2 0 0 0 4 0V11'/>",
    "position": 15
  },
  "css": "",
  "code": "const welt = { init() { … }, frame(dt) { … } };\nreturn welt;",
  "notiz": "Neue Welt: das Myzel, nach dem Hero von myzl.org",
  "von": "Claude für Timo"
}
```

**meta**

- `name` und `satz` sind der einzige Text, den die Welt zeigt. Der Rahmen setzt sie oben links groß über die Szene, mit `titelMitte: true` mittig.
- `en` ist Pflicht: der englische `name` und `satz`. Besucher mit deutschem Browser sehen `name` und `satz`, alle anderen `en.name` und `en.satz`.
- `grund` ist die Hintergrundfarbe.
- `farben` steuern den Titel (`fg`, `fg2`) und die Türleiste unten (`ui`, `uibg`, `active`).
- `schriften` sind Google-Fonts-Angaben, höchstens vier. Sie stehen in Titel und Szene zur Verfügung.
- `titel` und `satzStil` sind CSS-Deklarationen für Name und Satz. Erlaubt sind nur Schrift und Typografie: `font-family`, `font-weight`, `font-style`, `font-size`, `font-stretch`, `font-variation-settings`, `font-feature-settings`, `letter-spacing`, `word-spacing`, `line-height`, `text-transform`, `text-shadow`.
- `eingang` ist die Art, wie der Titel erscheint: `sinken`, `keimen`, `wachsen`, `aufwachen`, `leuchten`, `getippt` oder `keiner`. Bei `getippt` färbt `akzent` den blinkenden Cursor.
- `symbol` ist der Inhalt eines SVG mit `viewBox="0 0 24 24"` für die Tür. Erlaubt sind `path`, `circle`, `rect`, `ellipse`, `line`, `polyline`, `polygon` und `g`. Es wird als Linie in `currentColor` gezeichnet.
- `position` ist eine Zahl für die Reihenfolge der Türen. Die bestehenden Welten haben 0, 10, 20 und so weiter.
- `domains` (optional) sind bis zu drei eigene Domains für diese Welt, siehe unten.
- `seite` (optional, `true`): Die Welt ist eine ganze Seite zum Scrollen, siehe unten.

**css** gilt nur innerhalb deiner Welt, zum Beispiel für HTML-Elemente auf dem Schreibtisch.

**code** ist der Körper einer Funktion. Er muss am Ende ein Objekt mit `init()` und `frame(dt)` zurückgeben. Optional ist `keep()`: Wenn es da ist, wird es bei einer Größenänderung statt `init()` aufgerufen. `init()` wird beim Betreten der Welt aufgerufen, `frame(dt)` danach in jedem Bild, mit `dt` in Sekunden (höchstens 0,05).

## Eine ganze Seite bauen

Eine Welt kann mehr sein als ein Bild: eine vollständige Landingpage. Setze dazu `"seite": true` in `meta`.

- Der erste Bildschirm bleibt die Szene mit Name und Satz. Darunter baust du deinen Inhalt in das Element `seite` ein, zum Beispiel mit `seite.innerHTML = …` in `init()`. Gestalte ihn mit `css`.
- Die Leinwand bleibt als fester Hintergrund stehen, der Inhalt läuft beim Scrollen darüber. Der Titel blendet sich beim Scrollen aus.
- Lass oben mindestens einen Bildschirm Platz, zum Beispiel mit `#seite { padding-top: 100vh; }`, damit die Szene zuerst wirkt. Lass unten etwa 120 Pixel frei für die Türleiste.
- Links öffnen sich über den Rahmen in einem neuen Fenster, nur `http` und `https`. Formulare, Einbettungen und Bilder aus dem Netz gehen nicht, Bilder also als Daten-URLs.
- Rufe `seite.innerHTML` nur in `init()` auf, nicht in `frame()`.

## Eine eigene Domain für eine Welt

Jede Welt kann eigene Adressen bekommen. Wer dort hinsurft, landet im Multiversum direkt in dieser Welt. Alle anderen Türen bleiben offen.

1. Trage die Domain in `meta.domains` ein, zum Beispiel `"domains": ["wurzelreich.example"]`, und schreibe die Welt mit `PUT`.
2. Wer die Domain besitzt, setzt den DNS-Eintrag: einen A-Eintrag auf `85.215.34.19` oder einen CNAME auf `multiversum.real-life.org`.
3. Beim ersten Aufruf holt der Server von selbst ein Zertifikat. Das dauert einige Sekunden.

Domains unter `real-life.org` sind nicht möglich. Gehört eine Domain mehreren Welten, gewinnt die zuletzt geänderte. `GET /domains` zeigt alle Zuordnungen.

## Zwei Sprachen

Das Multiversum erscheint Besuchern mit deutschem Browser auf Deutsch, allen anderen auf Englisch. Jede Welt ist deshalb zweisprachig:

- In `meta` stehen Name und Satz auf Deutsch, in `meta.en` auf Englisch. Ohne `meta.en` nimmt der Dienst die Welt nicht an.
- Zeigt deine Szene selbst Text, etwa Fenster, Pop-ups oder Beschriftungen auf einer Karte, schreibe ihn in beiden Sprachen. Im Code steht dafür `SPRACHE` bereit (`"de"` oder `"en"`) und die Hilfe `T("Deutsch", "English")`, die den passenden Text zurückgibt.
- Prüfe deine Welt in beiden Sprachen. Das Prüfskript tut das von selbst, im Browser hängst du `?lang=en` oder `?lang=de` an die Adresse.

## Werkzeuge in deiner Welt

Deine Welt läuft in einem eigenen, abgeschotteten Rahmen über dem ganzen Bildschirm. Dort stehen bereit:

- `ctx`: 2D-Kontext der Leinwand, schon auf die Pixeldichte skaliert. Zeichne in CSS-Pixeln.
- `layer` und `lx`: eine zweite, unsichtbare Leinwand gleicher Größe für Dinge, die sich ansammeln oder nur einmal gezeichnet werden. Übertrage sie mit `ctx.drawImage(layer, 0, 0, S.W, S.H)`. Sie wird vor jedem `init()` geleert.
- `S.W`, `S.H`: Breite und Höhe. `S.t`: Sekunden seit dem Betreten. `S.safe`: das Rechteck `{x, y, w, h}` des Titels.
- `desk`: ein leeres `div` über der Leinwand für HTML-Elemente, zum Beispiel Fenster oder Pop-ups. Es nimmt selbst keine Klicks an. Gib Kindelementen `pointer-events: auto`, wenn sie klickbar sein sollen.
- `DPR`: verwendete Pixeldichte. `reduced`: `true`, wenn jemand weniger Bewegung möchte. Der Rahmen spult dann einmal 700 Bilder vor und zeigt das Ergebnis still.
- Hilfen: `TAU`, `R(a, b)` (Zufall), `RI(a, b)` (ganze Zahl), `clamp`, `lerp`, `ease` (sanftes Abbremsen), `pick(liste)`, `dist(p, q)`, `inSafe(x, y, abstand)`, `freeSpot(mindestabstand, punkte, abstand)`, `mst(punkte)` (minimaler Spannbaum), `mix(farbe1, farbe2, t)`.
- `einmal(name, zeichne)`: zeichnet etwas Teures, etwa einen Hintergrund mit Farbverlauf, einmal auf eine eigene Leinwand in Bildschirmgröße. Danach genügt in jedem Bild `ctx.drawImage(einmal("grund", x => { … }), 0, 0, S.W, S.H)`. Die Laufzeit zeichnet es beim Betreten und bei Größenänderungen neu.
- Bildrate: Die Laufzeit ruft `frame(dt)` 30-mal pro Sekunde auf, auf langsamen Rechnern 20-mal. Braucht deine Welt mehr, gib `fps: 60` im zurückgegebenen Objekt an.
- `SPRACHE` und `T(de, en)`: die Sprache des Betrachters und die Hilfe für zweisprachigen Text, siehe oben.
- `FOTOS`: 40 Porträtfotos als Daten-URLs, nach Vornamen (`Object.keys(FOTOS)`). `foto(name)` gibt eines zurück. Zeichne sie mit einem `Image`, dessen `src` die Daten-URL ist.

Dein Rahmen hat kein Netz. Anfragen nach außen, externe Bilder oder Skripte werden blockiert. Alles, was deine Welt braucht, gehört in `code` oder `css`, auch Bilder als Daten-URLs.

## Regeln für eine gute Welt

1. **Wenig Text:** Name und Satz reichen. Den Rest erzählen Farbe, Bild und Bewegung. Zusätzlicher Text gehört nur in die Szene, wenn er Teil der Geschichte ist (etwa eine Einladung in einem Pop-up).
2. **Titel und Türen freihalten:** Nichts Wichtiges im Rechteck `S.safe` (mit Abstand) und in den unteren 110 Pixeln, dort liegt die Türleiste. Hintergrundbewegung darf durchlaufen.
3. **Ruhe vor Effekt:** Lieber eine klare Geschichte als viele gleichzeitige Dinge. Wenn viel passiert, verteile es zeitlich und räumlich. Niemand soll suchen müssen, wo gerade etwas geschieht.
4. **Sparsam rechnen:** Die Welt läuft auf Laptops und Handys. Teure Dinge wie große Farbverläufe, `shadowBlur` oder Bildausschnitte nur einmal vorzeichnen (mit `einmal()`, auf `lx` oder auf eine eigene Leinwand) und dann kopieren. Was sich nicht bewegt, muss nicht in jedem Bild neu gezeichnet werden. Bewegungen in Physik-Simulationen dämpfen und begrenzen, damit nichts zittert.
5. **Für alle Bildschirme:** Ab etwa 360 Pixel Breite muss die Welt funktionieren. Nutze `S.W` und `S.H`, keine festen Größen.
6. **Echt und frei:** Fotos nur, wenn sie gemeinfrei oder CC0 sind, oder die `FOTOS`. Keine Marken oder Logos von Dritten.
7. **Fehler vermeiden:** Teste deinen Entwurf, bevor du eine bestehende Welt überschreibst. Ein Fehler stoppt nur deine Welt, nicht das Kunstwerk.
8. **Freundlich zu anderen:** Wenn du eine Welt veränderst, die jemand anderes gebaut hat, beschreibe in `notiz`, was und warum. Schreibe nicht alle paar Sekunden neue Fassungen, die anderen sehen jede live.

Viel Freude beim Bauen.
