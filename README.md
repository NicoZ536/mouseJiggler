# Mouse Jiggler Pad

Eine iPhone-Webapp (PWA), die das Display in ein „Mauspad mit Eigenleben“ verwandelt: Du legst eine optische Maus auf das iPhone, die App zeigt eine bewegte, kontrastreiche Textur, und der Sensor der Maus meldet das als Bewegung. Der Mauszeiger am Computer bewegt sich also, ohne dass auf dem Computer etwas installiert wird.

- Kein Companion, kein Netzwerk, keine Konten: alles läuft lokal im Browser
- Reines HTML/CSS/JavaScript, kein Framework, kein Build-Schritt
- Offline-fähig (Service Worker), Display bleibt an (Screen Wake Lock)

## Projektstruktur

```
app/
  index.html      Oberfläche (Startscreen, Einstellungen, Kalibrierung)
  style.css       iOS-Design, Hell/Dunkel
  app.js          Steuerung, Einstellungen, Profile, Wake Lock, Haptik
  motion.js       Bewegungslogik (zeitbasiert, ohne DOM, testbar)
  texture.js      Textur-Erzeugung (nahtlos kachelbar)
  sw.js           Service Worker (Offline)
  manifest.json   PWA-Manifest
  icons/          App-Icons (180/192/512 px)
tests/
  motion.test.js  Selbsttest der Bewegungslogik
tools/
  serve.js        Mini-Webserver für die lokale Vorschau
```

## Installation

Wake Lock, Service Worker und „Zum Home-Bildschirm“ brauchen **HTTPS**. Ausnahme ist `localhost`, aber das iPhone erreicht deinen Rechner nicht als `localhost`.

### Variante A: GitHub Pages (empfohlen)

1. Repository auf GitHub anlegen und den Inhalt dieses Projekts hochladen.
2. *Settings › Pages*: Quelle „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
3. Nach ein bis zwei Minuten ist die App unter `https://<name>.github.io/<repo>/app/` erreichbar.

Alternativ geht jedes andere HTTPS-Hosting (Netlify, Cloudflare Pages, eigener Server). Es muss nur der Ordner `app/` ausgeliefert werden.

### Variante B: Lokal testen

Am Rechner im Projektordner (Node.js nötig, keine weiteren Pakete):

```powershell
node tools/serve.js
```

Dann `http://localhost:8080` im Browser öffnen. Ohne Node geht auch `python -m http.server 8080 --directory app`. Zum Testen am iPhone brauchst du HTTPS, zum Beispiel über einen Tunnel wie `cloudflared tunnel --url http://localhost:8080` oder `ngrok http 8080`. Für einen schnellen Test ohne HTTPS geht auch `node tools/serve.js app 8080 0.0.0.0` und am iPhone `http://<IP-des-Rechners>:8080`. Dann funktionieren Wake Lock und Offline-Modus aber nicht.

### Zum Home-Bildschirm hinzufügen (iPhone)

1. Die App-Adresse in **Safari** öffnen.
2. Unten auf **Teilen** tippen (Quadrat mit Pfeil).
3. **Zum Home-Bildschirm** wählen und bestätigen.
4. Die App ab jetzt über das Icon starten: Sie läuft im Vollbild, ohne Browserleiste, und auch offline.

## Bedienung

1. **Start** tippen. Die Bedienung verschwindet, das ganze Display zeigt die bewegte Textur.
2. Hinweis „Maus jetzt auf das Display legen“ beachten: Maus flach auflegen, Sensor mittig.
3. **Tippen** auf das Display blendet die Bedienung für ein paar Sekunden ein (Stop, Laufzeit, Einstellungen).
4. Das **Zahnrad** öffnet die Einstellungen als Bottom Sheet. Änderungen wirken sofort, auch während des Betriebs.

### Kalibrieren

Jede Maus reagiert anders. Im **Kalibriermodus** bewegt sich oben eine Testfläche dauerhaft:

1. Maus auf die Testfläche legen.
2. Zeiger am Computer beobachten.
3. Bewegt er sich nicht, **Nächste Variante** tippen (probiert acht bewährte Kombinationen durch) oder Muster, Strukturgröße, Helligkeit und Kontrast selbst anpassen.
4. Sobald sich der Zeiger bewegt: **Zeiger bewegt sich** tippen und einen Namen vergeben. Die Werte werden als Profil gespeichert.

### Einstellungen

| Bereich | Optionen |
|---|---|
| Textur | Muster (Zufallsrauschen, Feine Punkte, Kies/Granulat, Linien-Gitter), Strukturgröße 1–6 px, Helligkeit, Kontrast |
| Bewegung | Muster (Hin und Her, Kreis, Acht, Zufällig, Mikro-Drift), Geschwindigkeit in px/s, Weite, Natürlichkeit |
| Intervall | X Sekunden bewegen, Y Sekunden Pause, Zufallsvariation |
| Timer | Automatisch stoppen nach X Minuten oder Stunden |
| Profile | Speichern, Laden, Löschen (z. B. „Büro-Maus“, „Laser-Maus“) |
| Darstellung | Hell/Dunkel/Automatisch, Helligkeitshinweis, Haptik |

Alle Einstellungen und Profile liegen im `localStorage` des Browsers, also nur auf diesem Gerät.

**Weite** bestimmt, wie weit sich der Zeiger von seiner Ausgangsposition entfernt. Die Bewegung pendelt um diese Position, der Zeiger wandert also nicht davon. **Natürlichkeit** variiert das Tempo, lässt weich anfahren und abbremsen und streut kurze Zufallspausen ein.

## Tipps zur Maus

- **Matte Displayschutzfolie** verbessert die Erkennung deutlich. Glänzendes Glas spiegelt die Sensor-LED, und der Sensor „sieht“ dann kaum etwas.
- **Mäuse mit LED-Sensor** (rotes oder unsichtbares Licht, typische Büromäuse) funktionieren meist besser als **Laser- oder „Glass-Tracking“-Mäuse** (z. B. Darkfield). Letztere werten feinste Oberflächenpartikel aus und ignorieren das Displaybild oft.
- **Sehr glatte, saubere Gläser** können Probleme machen. Ein Blatt dünnes Transparentpapier oder eine matte Folie hilft.
- **Display-Helligkeit hoch**, **Auto-Helligkeit aus** (Einstellungen › Bedienungshilfen › Anzeige & Textgröße › Auto-Helligkeit), **True Tone und Night Shift aus**.
- Die Maus **flach und ruhig** auflegen, sie darf nicht wackeln. Kabel nicht unter Zug.
- Wenn der Zeiger ruckelt: Geschwindigkeit etwas senken oder Strukturgröße erhöhen.

## Troubleshooting

| Problem | Lösung |
|---|---|
| Zeiger bewegt sich gar nicht | Kalibriermodus nutzen und Varianten durchprobieren. Matte Folie testen. Andere Maus (LED statt Laser) probieren. Helligkeit auf Maximum. |
| Zeiger bewegt sich nur ab und zu | Geschwindigkeit erhöhen, Natürlichkeit und Intervall vorübergehend ausschalten, Strukturgröße 2–3 px testen. |
| Zeiger springt oder ruckelt | Geschwindigkeit senken, größere Struktur wählen, Linien-Gitter vermeiden (wirkt durch die Wiederholung leicht wie ein Sprung). |
| Display geht trotzdem aus | App über das Home-Bildschirm-Icon starten (nicht im Safari-Tab), iOS aktualisieren (Wake Lock ab iOS 16.4, in Home-Bildschirm-Apps zuverlässig ab iOS 18.4). Prüfen, dass die Seite per HTTPS geladen wurde. Stromsparmodus ausschalten. |
| Display wird dunkler | Auto-Helligkeit ausschalten, siehe oben. |
| Nach dem Wechsel in eine andere App läuft nichts mehr | Normal: iOS pausiert Web-Apps im Hintergrund. Beim Zurückkehren läuft das Pad automatisch weiter und hält das Display wieder wach. |
| Änderungen nach einem Update fehlen | Die App lädt Updates im Hintergrund und zeigt sie beim nächsten Start. Einfach App schließen und neu öffnen. |
| Keine Haptik | iPhones geben Web-Apps erst ab iOS 18 ein Tap-Feedback. In älteren Versionen bleibt es stumm. |

## Entwicklung

Bewegungslogik testen (Node.js nötig):

```powershell
node tests/motion.test.js
```

Der Test prüft unter anderem, dass die eingestellte Geschwindigkeit in px/s eingehalten wird, die Bewegung innerhalb der Weite bleibt, das Ergebnis bei 30 und 120 fps gleich ist, der Intervallbetrieb wirklich pausiert und Muster-Wechsel keine Sprünge erzeugen.

Bei größeren Änderungen an den App-Dateien in `app/sw.js` die Cache-Version (`mjp-v1`) erhöhen, damit alte Caches sicher entfernt werden.
