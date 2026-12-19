# Random Physics Online — V2.0

Originales, serverseitig simuliertes 3D-Multiplayer-Spiel. Bis zu 16 Spieler in einem Raum, 4 Maps, 21 Physikvarianten, 7 Spielmodi. Browser-Client ohne externe JS- oder Asset-CDNs. WebGL-Renderer, Node.js und WebSocket-Mehrspieler.

## V1.0 aktualisieren / auf Render veröffentlichen
1. ZIP entpacken und den **Inhalt des Ordners RandomPhysics** in dein bestehendes GitHub-Repository übernehmen. Die bisherigen Dateien ersetzen; neue Ordner und Dateien ebenfalls hochladen. Achte insbesondere auf den neuen Ordner `public/assets` und `public/shared.js`.
2. Committen. Der mit GitHub verbundene Render Web Service kann mit denselben Einstellungen erneut deployen.
3. Wenn `package.json` in GitHub direkt im Stammverzeichnis liegt, Root Directory **leer** lassen. Wenn du dagegen den vollständigen Ordner RandomPhysics als Unterordner hochgeladen hast, Root Directory auf `RandomPhysics` setzen.
4. Einstellungen:
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/health`
5. Render-URL öffnen, bei Bedarf einmal hart neu laden (Strg+F5). Freunde öffnen dieselbe Adresse. Privaten Raum erstellen, Einladung oder Raumcode weitergeben. Der Host startet die erste Runde, wenn alle bereit sind.

`render.yaml` enthält eine Blueprint-Konfiguration. Der Server lauscht auf dem PORT aus der Render-Umgebung. Der Browser verwendet die gleiche HTTPS/WSS-Domain wie das Hosting. Keine zweite Server-URL und keine Datenbank erforderlich.

**Lokal:** Node.js 22 oder neuer. Im entpackten Projektordner:
```bash
npm install
npm start
```
Danach http://localhost:3000 öffnen. Die HTML-Datei nicht direkt doppelklicken; der Node-Server muss laufen.

## Gameplay
- WASD / Pfeiltasten zum Bewegen, Leertaste = Springen, Shift = Dash.
- Mobil: Steuerknüppel rechts, Sprung und Dash links; Querformat empfohlen.
- Drei Leben pro Runde; Fall aus der Arena kostet ein Leben. Dash lädt 3 Sekunden auf.
- E (Desktop) oder Smiley-Schaltfläche: Emotes.
- Ausgeschieden? Kamera frei drehen, zoomen und verschieben (WASD/Pfeile, Kamera-Schaltflächen, Maus ziehen und scrollen).
- FPS- und Ping-Anzeige sowie Grafikeinstellungen im Zahnrad-Menü.
- Private Lobbys: Host bestimmt Spielmodus, Rundendauer, Regelwechsel und feste Map oder lässt abstimmen. Öffentlich: der Server startet automatisch; Abstimmung im Countdown.
- Spieler, die in den ersten 15 Sekunden beitreten, können gleich spielen, danach schauen sie bis zur nächsten Runde zu.
- Bei Verbindungsverlust versucht der Client ca. 45 Sekunden lang, den selben Platz wiederherzustellen. Ein Server-Neustart beendet jedoch alle Räume.

## Maps
- **Space Station:** Satellitenmodule, schwebende Plattformen, Brücken und Energie-Hindernisse.
- **Volcano:** Lavafelder, Felsen, zerbrechende und regenerierende Außeninseln.
- **Industrial Factory:** Förderbänder, bewegliche Stoßkörper, rotierende Hindernisse, Kräne, Tanks und Hallenarchitektur.
- **Ice Mountain:** abschüssige Kulisse, Eisflächen, Brücken und rollende Schneekugeln.

Die Umgebung ist stilisierte, selbst erzeugte Echtzeit-3D-Grafik (keine Fotokopien der vorherigen Referenzen). UI-Vorschaubilder stammen aus denselben gerenderten Spielmodellen.

## Modi und Regeln
- **Energy Arena:** Die meisten verbleibenden Leben, bei Gleichstand die meisten Energiepunkte.
- **Last Man Standing:** Letzter Spieler mit mindestens einem Leben gewinnt.
- **Team Battle:** Zwei Teams; die Summe der eingesammelten Energiekerne gewinnt.
- **King of the Hill:** Punkte für ungestörte Kontrolle der Mitte.
- **Random Race:** Vier Checkpoints in zwei Runden, mit allen Physikhindernissen; erste vollständige Runde 2 gewinnt.
- **Endless Survival:** keine feste Zeitgrenze, immer häufigere Regelwechsel und schnellere Hindernisse; Ende wenn alle ausgeschieden sind.
- **Custom Sandbox:** bis zu drei gleichzeitig gewählte Regeln, im laufenden Spiel durch den Host über das Zahnrad änderbar.

21 Physikvarianten einschließlich Normal, Mondgravitation, Glatteis, Verkehrte Welt, Hyperspeed, Schwer, Gummiboden, Wind, Schrumpfzone, Magnetfeld, Mini, Giant, Tilt, Erdbeben, Teleport, Ragdoll, Black Hole, Chaos, Slow Motion, Super Jump und Gravity Flip. Random Chaos setzt drei kompatible Effekte gemeinsam ein. Sandbox kombiniert numerische Effekte, bei widersprüchlichen Regeln sind neutrale oder abgeschwächte Resultate möglich.
- Gravity Flip verwendet ein sichtbares oberes Kraftfeld.
- Ragdoll ist ein kurzer physikalisch beeinflusster Stolper-/Umfallzustand, kein vollständiger Mehrkörper-Gelenk-Simulator.
- Tilt verändert die Bodenhöhe und Beschleunigung. Die sichtbaren Plattformen neigen sich passend zur Serverphysik.

## Grafik und Fortschritt
- Sechs unterschiedliche abgerundete, gegliederte Charaktermodelle, glänzende Materialien und Visierreflexe.
- Animierte Umgebung; 3D-Kristalle, weiche Kontaktschatten, optionale dynamische Schlagschatten auf Desktop / hoher Qualität; Partikeleffekte und Kameraerschütterungen.
- Automatische Renderauflösung/Detailanpassung, FPS-Limit, Grafikeinstellungen.
- Münzen, XP, Level, Erfolge, Skins und lokale Statistik. Gesammelter Fortschritt wird im Browser gespeichert. Kein Echtgeld, keine Accounts. Server berechnet Rundenergebnisse, aber der lokal gespeicherte Fortschritt ist nicht betrugssicher und wird nicht geräteübergreifend synchronisiert.

## Tests und bekannte Grenzen
```bash
npm test
```
Automatisierte Tests: echte WebSocket-Verbindungen, Lobby/Voting, Host-Konfiguration, Bewegung, Wiederverbindung, späte Beitritte, Regeln über alle Maps, Kartenmechanik, Modi/Rundenergebnis, Renderer- und UI-JavaScript-Tests. Zusätzlich wurden die GLSL-Shader samt Schattenpass in einem echten Mesa-OpenGL-ES-Kontext kompiliert und alle vier Karten und sechs Charaktere gerendert. Ein durchgängiger Browser- oder Mobilgerätetest (insbesondere iOS/Safari und Render-Deployment) war nicht möglich.
- Serverdaten (Räume, laufende Runden, Wiederverbindungs-Tokens) liegen im RAM. Nach einem Neustart sind diese weg. Der Browser behält lokal gespeicherten Fortschritt.
- Räume sind auf 16 Spieler und der Server auf 250 Verbindungen begrenzt. Reale Kapazität hängt vom Hosting ab; kein Lasttest mit 16 echten Endgeräten.
- WebGL und Hardwarebeschleunigung erforderlich; falls das Gerät ruckelt, Grafikqualität Performance oder FPS-Limit 30 wählen.
