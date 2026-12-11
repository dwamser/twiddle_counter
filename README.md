# Twiddle Counter

Kleine, mobile-first Web-App, um Mana-Rampen mit verzauberten Ländern in Paper-Magic (Pauper) mitzuzählen.

## Funktionen

- Beliebig viele Länder anlegen, je mit Name und den Farben, die das Land produziert
  (mehrere Farben → beim Tappen wird gefragt).
- Verzauberungen pro Land:
  - **Wild Growth**: +G
  - **Overgrowth**: +GG
  - **Utopia Sprawl**: Farbe wird beim Hinzufügen gewählt, +1 dieser Farbe
  - **Fertile Ground**: +1 beliebige Farbe, bei jedem Tappen abgefragt
  - **Market Festival**: +2 beliebige Farben, bei jedem Tappen abgefragt
- „Tappen“ legt das Mana automatisch in den Pool; offene Farbwahlen kommen in einem Dialog,
  die letzte Wahl ist vorausgewählt.
- Mana-Pool manuell mit ▲/▼ anpassen, oder mit der Tastatur: ←/→ Farbe wählen, ↑/↓ Menge ändern.
- Einzeln oder alle enttappen, Pool leeren, Rückgängig.
- Alles wird im Browser gespeichert (localStorage).

## Starten

Keine Abhängigkeiten, kein Build: `index.html` im Browser öffnen.

Online stellen über GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root*.
