# Random Physics Online — V2.5

Originales, serverseitig simuliertes 3D-Multiplayer-Spiel. Bis zu 16 Spieler in einem Raum, 4 Maps, 39 Physikvarianten, 7 Spielmodi. Browser-Client ohne externe JS- oder Asset-CDNs. WebGL-Renderer, Node.js und WebSocket-Mehrspieler.

## Neu in V2.5: Online-Spielerliste, Host-Kicks und Live-Chat
- Im Hauptmenü zeigt die Online-Spielerliste öffentliche Spitznamen und den groben Status (Hauptmenü, im Raum, spielt) aller aktuell verbundenen Spieler an. Nicht benannte Gäste werden gezählt. Keine IP-Adressen, Spieler-IDs oder privaten Raumcodes werden in dieser Liste veröffentlicht. Der Spitzname wird öffentlich angezeigt: bitte keine persönlichen Daten verwenden.
- In der Lobby/Map-Abstimmung und während jeder Runde stehen vollständige Raum-Spielerlisten mit Host-Markierung, Online-Status, Bots und Zuschauern zur Verfügung. Beim Spielen ist die Liste über **Spieler** aufklappbar.
- Der aktuelle Host kann in jeder Spielphase menschliche Mitglieder seines eigenen Raums entfernen, auch getrennte Spieler mit reserviertem Platz. Zweimal auf **Kick / Entfernen?** drücken. Die Berechtigung und Zugehörigkeit werden vom Server geprüft; kein Zugriff auf fremde Räume, keine Selbst-Kicks. Der entfernte Spieler landet im Hauptmenü, der alte Wiederverbindungstoken wird ungültig. Eine 60-Sekunden-Sperre für denselben Raum schützt vor unmittelbarer Rückkehr (Verbindung und kurzfristige Namens-/Adresskombination, keine dauerhafte kontobasierte Sperre). Andere Räume bleiben verfügbar. Beim Verlassen des Hosts wird dessen Rolle übertragen.
- **Chat** ist jetzt auch während aktiver Runden, beim Respawn, im Zuschauermodus und im Ergebnisbildschirm verfügbar. Per Chat-Button öffnen oder am PC Enter drücken; mit Esc schließen. Der Chat ist nicht modal, sodass Controller und Touch-Steuerung weiter benutzbar bleiben. Beim Tippen sind Tastatur-Spielaktionen vorübergehend deaktiviert. Chatverlauf und Entwurf werden zwischen Lobby und laufendem Spiel übernommen. Ein Zähler signalisiert neue Nachrichten bei geschlossenem Chat.
- Spam-Schutz, einfache Link-/Kontaktdatenfilter und lokale Stummschaltung gelten auch während des Spiels. Keine Direktnachrichten. Das ist keine umfassende Moderation; persönliche Daten gehören nicht in den öffentlichen Chat.

## Seit V2.4: Sabotage und Chat
- **Schubsen:** Nahe an eine andere Figur herangehen, Q (Xbox LB) drücken. Der Server wählt die nächstgelegene gültige Zielfigur; orange Zielmarkierung. Beide Figuren werden animiert; die geschubste Figur stolpert, fällt um und steht nach ungefähr 0,85 Sekunden wieder auf. An einer Kante kann sie aus der Arena fallen.
- **Werfen:** E (Xbox RB) drücken. Die Zielfigur wird kurz angehoben, in einem großen Bogen in Richtung Arenarand geworfen und fällt schließlich außerhalb der Plattform. Erst dann verliert sie genau ein Leben. Hebephase, Abwurf, Rotation im Flug und Flug-Effekte werden für alle Clients synchronisiert.
- Beide Aktionen teilen sich einen **serverseitigen 5-Sekunden-Cooldown**. Fehlgeschlagene Aktionen verbrauchen ihn nicht. Nur nahe Gegner auf ungefähr derselben Höhe und ohne Hindernis dazwischen können ausgewählt werden. Frisch respawnte Figuren besitzen kurzen Schutz; in Team Battle sind Teamkameraden geschützt. Der Cooldown läuft auch nach einem eigenen Sturz weiter. Ein neuer Rundenstart setzt ihn zurück.
- **Tastatur:** Einstellungen → Tastatur → Tasten für Schubsen und Werfen frei aus den verfügbaren Tasten auswählen oder über „Lernen“ setzen. Bewegung, Emotionen und R (Emote-Menü) sind reserviert. Controllerbelegung unter Einstellungen → Controller. Beide Konfigurationen bleiben lokal gespeichert.
- **Handy/Tablet:** zwei kompakte Schaltflächen bei Sprung/Dash, Bewegung bleibt über den rechten Stick möglich. Die HUD-Anzeige zeigt die verbleibende Abklingzeit.
- **Chat:** öffentlicher Hauptmenü-Chat und eigener Chat pro Raum in sämtlichen Spielphasen; keine Direktnachrichten. Maximal 160 Zeichen, letzte 40 Nachrichten pro Bereich, lokal stummschaltbare Absender, einfacher Link-/Kontaktdatenfilter. Der Filter ersetzt keine vollständige Moderation; keine persönlichen Daten teilen.
- **Spam-Schutz:** ab 6 Sendeversuchen in 4 Sekunden, 10 in 12 Sekunden oder 3 gleichen Nachrichten innerhalb von 8 Sekunden wird der Spieler serverseitig aus dem Raum entfernt, sein Wiederverbindungstoken gelöscht und eine 30-Sekunden-Sperre gesetzt. Im Hauptmenü löst Spam dieselbe Sperre aus. Die Sperre gilt für die Verbindung und kurzfristig dieselbe Namens-/Adresskombination; kein dauerhaftes Konto- oder Geräteverbot. Chatverlauf und Sperren liegen nur im Server-RAM.

## Controller und Emotionen (seit V2.3)
Das Spiel unterstützt Xbox-Controller mit der Gamepad API im Browser. Controller per USB oder Bluetooth mit deinem Gerät verbinden, Spiel auf Render (HTTPS) oder localhost öffnen und eine Controller-Taste drücken. Unter **Grafik → Controller** oder direkt über **Controller konfigurieren** findest du die Einstellungen.

| Aktion | Tastatur | Xbox-Standard |
|---|---|---|
| Laufen | WASD / Pfeiltasten | Linker Stick |
| Springen | Leertaste | A |
| Dash | Shift | B |
| Schubsen | Q | LB |
| Werfen | E | RB |
| Wütend 😠 | 1 | Steuerkreuz oben |
| Lachend 😂 | 2 | Steuerkreuz rechts |
| Verspottend 😜 | 3 | Steuerkreuz links |
| Traurig 😢 | 4 | Steuerkreuz unten |

- In den Controller-Einstellungen sind Bewegungsstick (links/rechts), Totzone, Empfindlichkeit, X/Y-Umkehr sowie alle acht Tastenaktionen einstellbar. „Lernen“ anklicken und die gewünschte Taste drücken oder eine Taste im Dropdown auswählen. Doppelte Tasten werden getauscht. Die Konfiguration bleibt lokal im Browser gespeichert. Standardbelegung kann jederzeit wiederhergestellt werden.
- Im Controller-Menü zeigt ein Live-Sticktest die analogen Achsen und gedrückten Tasten an. Falls der Browser kein Standard-Gamepad-Mapping bereitstellt, können Tasten je nach Gerät abweichen; prüfe sie im Einstellungsmenü.
- Auf Handy/Tablet öffnet der Smiley ein kleines nicht-modales Fenster. Während es offen ist, bleiben Bewegungsstick, Springen und Dash benutzbar. Am PC öffnet R dasselbe Fenster. Die sechs früheren Emotes sind weiterhin unter „Weitere Emotes“ verfügbar.
- Alle Emotionen erscheinen als synchronisierte Sprechblasen seitlich am Charakter (auch wenn Spielernamen ausgeblendet sind). Eine kurze serverseitige Abklingzeit verhindert Spam; jede Blase bleibt ungefähr 2,6 Sekunden sichtbar.
- Eine physische Controller-Verbindung und die tatsächliche Darstellung auf einem iPhone wurden in dieser Umgebung nicht getestet. Die automatisierten Tests verwenden simulierte Gamepad-API-Eingaben, DOM-Interaktionen und echte lokale WebSockets.

## Neu in V2.2
- Automatische Sichtfreigabe: Die steilere, schnell reagierende Kamera macht störende Kulissen und Hindernisse durchsichtig, wenn sie die Spielfigur verdecken. Die physische Kollision bleibt erhalten. Der Fabrikkran wurde hinter die eigentliche Arena verschoben.
- Kollisionssystem auf kleine Bewegungsschritte und mehrfach aufgelöste Kontakte umgestellt. Die Größe der Figur bestimmt den Kollisionsradius; Blockoberflächen, dynamische Stoßkörper und andere Spieler sind solide, auch während kurzer Schutzzeiten. Sprünge über niedrige Objekte und Landungen darauf bleiben möglich.
- Überlappende Plattformflächen werden für den Renderer exakt aufgeteilt; die ursprüngliche Bodenunion bleibt für die Physik erhalten. Verfeinerte Materialien, Beleuchtung, zusätzliche Details und neue Physik-Effekte.
- Regelwechsel standardmäßig alle 15 Sekunden; Host kann 5/10/15 Sekunden wählen. Standardrunde 60 Sekunden (optional 30+). Öffentlicher Start 3 s, privater Start 2 s, Training 1 s. Ergebnis 3 s, Übergang zur nächsten Map 2 s, Respawn 1 s. Nach dem ersten privaten Start geht es automatisch weiter; Map-Abstimmung im Countdown.
- Magnetfeld zieht aktive Spieler im Umkreis von 18 m deutlich und symmetrisch zusammen; sichtbare Energielinien. Abstoßung wirkt bis 14 m. 8 weitere Physikvarianten, zusammen 39.
- Der V2.1-Fix gegen unbeabsichtigtes Teleportieren bleibt erhalten: automatische Teleport-Regel entfernt; hohe Sprünge und Regelwechsel lösen keinen Positionsreset aus.

## V2.5 aktualisieren / auf Render veröffentlichen
1. ZIP entpacken und den **Inhalt des Ordners RandomPhysics** in dein bestehendes GitHub-Repository übernehmen. Die bisherigen Dateien ersetzen; neue Ordner und Dateien ebenfalls hochladen. Achte darauf, auch `server.js`, `public/shared.js`, `public/engine.js` und sämtliche übrigen Dateien zu aktualisieren.
2. Committen. Der mit GitHub verbundene Render Web Service kann mit denselben Einstellungen erneut deployen.
3. Root Directory muss zu dem Verzeichnis passen, in dem `package.json` liegt. Wenn du die Dateien im bisherigen Projektordner ersetzt, bleibt das bisherige Root Directory unverändert (z. B. `RandomPhysics_V2.0/RandomPhysics`). Bei einem neuen äußeren Ordner `RandomPhysics_V2.5` ist es `RandomPhysics_V2.5/RandomPhysics`. Liegt `package.json` direkt im Repository-Stamm, bleibt Root Directory leer.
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
- 1, 2, 3, 4 bzw. Steuerkreuz: vier Emotionen. R (Desktop) oder Smiley-Schaltfläche: Emote-Auswahl.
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
33 automatisierte Testgruppen: echte WebSocket-Verbindungen, Lobby/Voting, Host-Konfiguration, Bewegung, Wiederverbindung, späte Beitritte, Regeln über alle Maps, Kartenmechanik, Modi/Rundenergebnis, Renderer- und UI-JavaScript-Tests. Neu: Regressionstests für unerwartete Respawns, hohe Sprünge, sicheren Respawn nach Sturz, Gravitationswechsel, synchronisierte Spezialeffekte und alle Regel-Themen. Zusätzlich werden alle 39 Regeln gezielt auf ihre Wirkung getestet, darüber hinaus die 156 Regel/Map-Kombinationen auf stabile Koordinaten, Kollisionen aus verschiedenen Richtungen und Kamerapositionen an Rändern und auf Hindernissen. Der Hauptshader und Schattenpass wurden in einem Mesa-OpenGL-ES-Kontext kompiliert und zehn Szenen aus allen vier Maps gerendert. Neu hinzugekommen sind Gamepad-Tests für Standardbelegung, Tastenlernen, Totzone, diagonale Bewegung und Trennung/Wiederverbindung sowie Integrationstests für Touch, Tastatur, Sprechblasen und WebSocket-Übertragung. V2.4 ergänzt Tests für Schubsen, gemeinsame Abklingzeit, Schutz und Reichweite, Wurf mit tatsächlichem Lebensverlust auf allen vier Maps bei vier Gravitations-/Zeiteffekten, alle Animationsphasen, Eingaben und echte Mehrspieler-Chat-Verbindungen mit Spam-Kick. V2.5 ergänzt echte Mehrspieler-Tests für Online-Präsenz, Host-Autorisierung, Kick in allen Spielphasen, Wiederbeitrittssperre, Chat während des Spiels und Spam-Kick im Zuschauermodus sowie DOM-Tests für die Live-Bedienung. Ein durchgängiger Browser- oder Mobilgerätetest (insbesondere iOS/Safari und Render-Deployment) war nicht möglich.
- Serverdaten (Räume, laufende Runden, Wiederverbindungs-Tokens) liegen im RAM. Nach einem Neustart sind diese weg. Der Browser behält lokal gespeicherten Fortschritt.
- Räume sind auf 16 Spieler und der Server auf 250 Verbindungen begrenzt. Reale Kapazität hängt vom Hosting ab; kein Lasttest mit 16 echten Endgeräten.
- WebGL und Hardwarebeschleunigung erforderlich; falls das Gerät ruckelt, Grafikqualität Performance oder FPS-Limit 30 wählen.
