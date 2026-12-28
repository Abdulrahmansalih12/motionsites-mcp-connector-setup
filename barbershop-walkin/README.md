# Barbershop Walk-In (Entwurf)

**Ansehen:** `python3 tools/preview.py` baut `../barbershop-vorschau.html` (alles in einer Datei), dann doppelklicken.
**Quellcode starten:** im Ordner `python3 -m http.server 8000`, dann `http://localhost:8000`. Kein Build nötig.

- `js/app.js` oben: Leistungen, Preise, Barber, Öffnungszeiten, Vorher/Nachher (`CUTS`: Bildpfade für echte Fotos).
- `js/walk.js`: Kamerafahrt. Test der Ausweichstufen mit `?tier=2` (Videosprung) und `?tier=3` (Standbilder).
- `tools/media.sh`: bereitet Originalvideos auf (ffmpeg). `tools/preview.py`: baut die Vorschau neu.

Film, Schleifen und Fotos: MotionSites, freier Prompt "Barbershop Walk-In". Vor kommerzieller Nutzung Lizenz prüfen.
Schriften: Marcellus, Hanken Grotesk (OFL). mp4box.js: BSD-3, siehe `js/mp4box.LICENSE.txt`.
Vor Veröffentlichung nötig: echter Name, Adresse, Impressum, Datenschutz, Buchungs-Backend.
