# Random Physics Online — V2.3

Originales, serverseitig simuliertes 3D-Multiplayer-Spiel. Bis zu 16 Spieler in einem Raum, 4 Maps, 39 Physikvarianten, 7 Spielmodi. Browser-Client ohne externe JS- oder Asset-CDNs. WebGL-Renderer, Node.js und WebSocket-Mehrspieler.

## Neu in V2.3: Controller und Emotionen
Das Spiel unterstützt Xbox-Controller mit der Gamepad API im Browser. Controller per USB oder Bluetooth mit deinem Gerät verbinden, Spiel auf Render (HTTPS) oder localhost öffnen und eine Controller-Taste drücken. Unter **Grafik → Controller** oder direkt über **Controller konfigurieren** findest du die Einstellungen.

| Aktion | Tastatur | Xbox-Standard |
|---|---|---|
| Laufen | WASD / Pfeiltasten | Linker Stick |
| Springen | Leertaste | A |
| Dash | Shift | B |
| Wütend 😠 | 1 | Steuerkreuz oben |
| Lachend 😂 | 2 | Steuerkreuz rechts |
| Verspottend 😜 | 3 | Steuerkreuz links |
| Traurig 😢 | 4 | Steuerkreuz unten |

- In den Controller-Einstellungen sind Bewegungsstick (links/rechts), Totzone, Empfindlichkeit, X/Y-Umkehr sowie alle sechs Tastenaktionen einstellbar. „Lernen“ anklicken und die gewünschte Taste drücken oder eine Taste im Dropdown auswählen. Doppelte Tasten werden getauscht. Die Konfiguration bleibt lokal im Browser gespeichert. Standardbelegung kann jederzeit wiederhergestellt werden.
- Im Controller-Menü zeigt ein Live-Sticktest die analogen Achsen und gedrückten Tasten an. Falls der Browser kein Standard-Gamepad-Mapping bereitstellt, können Tasten je nach Gerät abweichen; prüfe sie im Einstellungsmenü.
- Auf Handy/Tablet öffnet der Smiley ein kleines nicht-modales Fenster. Während es offen ist, bleiben Bewegungsstick, Springen und Dash benutzbar. Am PC öffnet E dasselbe Fenster. Die sechs früheren Emotes sind weiterhin unter „Weitere Emotes“ verfügbar.
- Alle Emotionen erscheinen als synchronisierte Sprechblasen seitlich am Charakter (auch wenn Spielernamen ausgeblendet sind). Eine kurze serverseitige Abklingzeit verhindert Spam; jede Blase bleibt ungefähr 2,6 Sekunden sichtbar.
- Eine physische Controller-Verbindung und die tatsächliche Darstellung auf einem iPhone wurden in dieser Umgebung nicht getestet. Die automatisierten Tests verwenden simulierte Gamepad-API-Eingaben, DOM-Interaktionen und echte lokale WebSockets.

## Neu in V2.2
- Automatische Sichtfreigabe: Die steilere, schnell reagierende Kamera macht störende Kulissen und Hindernisse durchsichtig, wenn sie die Spielfigur verdecken. Die physische Kollision bleibt erhalten. Der Fabrikkran wurde hinter die eigentliche Arena verschoben.
- Kollisionssystem auf kleine Bewegungsschritte und mehrfach aufgelöste Kontakte umgestellt. Die Größe der Figur bestimmt den Kollisionsradius; Blockoberflächen, dynamische Stoßkörper und andere Spieler sind solide, auch während kurzer Schutzzeiten. Sprünge über niedrige Objekte und Landungen darauf bleiben möglich.
- Überlappende Plattformflächen werden für den Renderer exakt aufgeteilt; die ursprüngliche Bodenunion bleibt für die Physik erhalten. Verfeinerte Materialien, Beleuchtung, zusätzliche Details und neue Physik-Effekte.
- Regelwechsel standardmäßig alle 15 Sekunden; Host kann 5/10/15 Sekunden wählen. Standardrunde 60 Sekunden (optional 30+). Öffentlicher Start 3 s, privater Start 2 s, Training 1 s. Ergebnis 3 s, Übergang zur nächsten Map 2 s, Respawn 1 s. Nach dem ersten privaten Start geht es automatisch weiter; Map-Abstimmung im Countdown.
- Magnetfeld zieht aktive Spieler im Umkreis von 18 m deutlich und symmetrisch zusammen; sichtbare Energielinien. Abstoßung wirkt bis 14 m. 8 weitere Physikvarianten, zusammen 39.
- Der V2.1-Fix gegen unbeabsichtigtes Teleportieren bleibt erhalten: automatische Teleport-Regel entfernt; hohe Sprünge und Regelwechsel lösen keinen Positionsreset aus.

## V2.2 aktualisieren / auf Render veröffentlichen
1. ZIP entpacken und den **Inhalt des Ordners RandomPhysics** in dein bestehendes GitHub-Repository übernehmen. Die bisherigen Dateien ersetzen; neue Ordner und Dateien ebenfalls hochladen. Achte darauf, auch `server.js`, `public/shared.js`, `public/engine.js` und sämtliche übrigen Dateien zu aktualisieren.
2. Committen. Der mit GitHub verbundene Render Web Service kann mit denselben Einstellungen erneut deployen.
3. Root Directory muss zu dem Verzeichnis passen, in dem `package.json` liegt. Wenn du die Dateien im bisherigen Projektordner ersetzt, bleibt das bisherige Root Directory unverändert (z. B. `RandomPhysics_V2.0/RandomPhysics`). Bei einem neuen äußeren Ordner `RandomPhysics_V2.3` ist es `RandomPhysics_V2.3/RandomPhysics`. Liegt `package.json` direkt im Repository-Stamm, bleibt Root Directory leer.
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
- Drei Leben pro Runde; ein tatsächlicher Fall aus der Arena kostet ein Leben. Nach einer Sekunde wird bei verbleibenden Leben ein möglichst nahe gelegener sicherer Spawn gesucht. Dash lädt normalerweise 3 Sekunden auf; Regeln können die Abklingzeit verändern.
- 1, 2, 3, 4 bzw. Steuerkreuz: vier Emotionen. E (Desktop) oder Smiley-Schaltfläche: Emote-Auswahl.
- Ausgeschieden? Kamera frei drehen, zoomen und verschieben (WASD/Pfeile, Kamera-Schaltflächen, Maus ziehen und scrollen).
- FPS- und Ping-Anzeige sowie Grafikeinstellungen im Zahnrad-Menü.
- Private Lobbys: Host bestimmt Spielmodus, Rundendauer, Regelwechsel und feste Map oder lässt abstimmen. Beim ersten privaten Match startet der Host. Anschließend wechseln öffentliche und private Spiele automatisch in die nächste Runde; bei Map-Abstimmung gilt ohne eindeutiges Votum eine andere Map.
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

39 Physikvarianten: Normal, Mondgravitation, Glatteis, Verkehrte Welt, Hyperspeed, Schwer, Gummiboden, Wind, Schrumpfzone, Magnetfeld, Mini, Giant, Tilt, Erdbeben, Sandsturm, Ragdoll, Black Hole, Chaos, Slow Motion, Super Jump, Gravity Flip, Schlammboden, Unterwasser, Abstoßung, Fließband, Schockwellen, Federfeld, Stromfelder, Bumper Rush, Dash Frenzy, Bodenhaftung, Zyklon, Anti-Gravitationsfeld, Aufwind, Gravitationsimpuls, Turbofelder, Rotierende Steuerung, Impulswahnsinn und Doppelsprung. Random Chaos setzt drei kompatible Effekte gemeinsam ein. Sandbox kombiniert numerische Effekte, bei widersprüchlichen Regeln sind neutrale oder abgeschwächte Resultate möglich.
- Sandsturm ersetzt die alte Teleport-Regel.
- Schockwellen und Stromfelder kündigen ihre Wirkung sichtbar an. Synchronisierte Federfelder und Förderbandpfeile zeigen die aktiven Effekte.
- Gravity Flip verwendet ein sichtbares oberes Kraftfeld.
- Ragdoll ist ein kurzer physikalisch beeinflusster Stolper-/Umfallzustand, kein vollständiger Mehrkörper-Gelenk-Simulator.
- Tilt verändert die Bodenhöhe und Beschleunigung. Die sichtbaren Plattformen neigen sich passend zur Serverphysik.

## Grafik und Fortschritt
- Sechs unterschiedliche abgerundete, gegliederte Charaktermodelle, glänzende Materialien und Visierreflexe.
- Physikabhängige Oberfläche und Beleuchtung mit gleitenden Farbwechseln; 3D-Kristalle, Schnee, Sand, Wasserblasen und synchronisierte Warnringe; weiche Kontaktschatten, optionale dynamische Schlagschatten auf Desktop / hoher Qualität; Partikeleffekte und Kameraerschütterungen.
- Automatische Renderauflösung/Detailanpassung, FPS-Limit, Grafikeinstellungen.
- Münzen, XP, Level, Erfolge, Skins und lokale Statistik. Gesammelter Fortschritt wird im Browser gespeichert. Kein Echtgeld, keine Accounts. Server berechnet Rundenergebnisse, aber der lokal gespeicherte Fortschritt ist nicht betrugssicher und wird nicht geräteübergreifend synchronisiert.

## Tests und bekannte Grenzen
```bash
npm test
```
23 automatisierte Testgruppen: echte WebSocket-Verbindungen, Lobby/Voting, Host-Konfiguration, Bewegung, Wiederverbindung, späte Beitritte, Regeln über alle Maps, Kartenmechanik, Modi/Rundenergebnis, Renderer- und UI-JavaScript-Tests. Neu: Regressionstests für unerwartete Respawns, hohe Sprünge, sicheren Respawn nach Sturz, Gravitationswechsel, synchronisierte Spezialeffekte und alle Regel-Themen. Zusätzlich werden alle 39 Regeln gezielt auf ihre Wirkung getestet, darüber hinaus die 156 Regel/Map-Kombinationen auf stabile Koordinaten, Kollisionen aus verschiedenen Richtungen und Kamerapositionen an Rändern und auf Hindernissen. Der Hauptshader und Schattenpass wurden in einem Mesa-OpenGL-ES-Kontext kompiliert und zehn Szenen aus allen vier Maps gerendert. Neu hinzugekommen sind Gamepad-Tests für Standardbelegung, Tastenlernen, Totzone, diagonale Bewegung und Trennung/Wiederverbindung sowie Integrationstests für Touch, Tastatur, Sprechblasen und WebSocket-Übertragung. Ein durchgängiger Browser- oder Mobilgerätetest (insbesondere iOS/Safari und Render-Deployment) war nicht möglich.
- Serverdaten (Räume, laufende Runden, Wiederverbindungs-Tokens) liegen im RAM. Nach einem Neustart sind diese weg. Der Browser behält lokal gespeicherten Fortschritt.
- Räume sind auf 16 Spieler und der Server auf 250 Verbindungen begrenzt. Reale Kapazität hängt vom Hosting ab; kein Lasttest mit 16 echten Endgeräten.
- WebGL und Hardwarebeschleunigung erforderlich; falls das Gerät ruckelt, Grafikqualität Performance oder FPS-Limit 30 wählen.
