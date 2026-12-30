# Unsere Rezepte

Rezeptbuch für den Haushalt. Läuft auf Cloudflare Workers (Server und KI) mit D1 als Datenbank, auch für die Bilder.

## Online stellen
1. Cloudflare-Dashboard, **Workers & Pages**, **Create application**, GitHub, Repo `rezepte` wählen.
2. Projektname `rezepte`, Deploy-Befehl `npx wrangler deploy`. Die Datenbank entsteht beim ersten Deploy von selbst.
3. Adresse sofort öffnen und den Haushaltscode festlegen. Wer zuerst kommt, legt ihn fest.

Jede Änderung im Repo geht danach automatisch online.

## Aufbau
- `src/worker.js` Anmeldung, Rezepte, Bilder
- `src/lesen.js` Links lesen (Rezeptseiten, Instagram, TikTok, YouTube)
- `src/ki.js` KI für Texte, Bilder und Ton
- `public/` Oberfläche

## Code vergessen
Im Dashboard unter D1 in der Konsole `DELETE FROM einstellungen` ausführen und die Adresse sofort öffnen. Rezepte bleiben erhalten.

## Einkaufsliste
`public/einkauf.js` zerlegt Zutaten in Menge, Einheit und Name, zählt Gleiches zusammen und sortiert nach Supermarkt-Abteilung. Jede Zutat steht einzeln in der Datenbank, zusammengezählt wird erst in der Anzeige.
