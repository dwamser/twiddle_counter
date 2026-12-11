# Twiddle Counter

A small, mobile-first web app for tracking mana from enchanted lands when playing Magic (Pauper) in paper.

## Features

- Add any number of lands, each with a name and the colors it can produce
  (if a land produces more than one color, you're asked which one when you tap it).
- Enchantments per land:
  - **Wild Growth**: adds G
  - **Overgrowth**: adds GG
  - **Utopia Sprawl**: choose a color when you add it; adds one mana of that color
  - **Fertile Ground**: adds one mana of any color, asked on every tap
  - **Market Festival**: adds two mana in any combination of colors, asked on every tap
- **Tap** puts the mana into the pool automatically; open color choices are shown in a dialog,
  with your previous choice preselected.
- Adjust the mana pool by hand with ▲/▼, or with the keyboard: ←/→ selects a color, ↑/↓ changes the amount.
- Untap lands one at a time or all at once, empty the pool (with confirmation), and undo.
- **New turn** untaps everything, empties the pool and resets the storm count.
- **History** log for competitive REL: every tap (with the mana it made), untap, manual change,
  emptied pool and undo, with a timestamp and the pool after each step, grouped by turn.
- **Settings** (⚙): hide colors you don't play, turn on a storm counter, and switch the
  empty-pool confirmation on or off.
- Everything is saved in the browser (localStorage).
- Installable as an app (PWA) and works offline.

## Running it

No dependencies, no build step: open `index.html` in a browser.

To put it online with GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root*.

## Installing on your phone

Open the GitHub Pages URL, then:

- **Android (Chrome):** menu ⋮ → *Install app* (or *Add to Home screen*).
- **iPhone (Safari):** share button → *Add to Home Screen*.

It then starts full-screen from its own icon and works without a connection.
Updates are picked up automatically the next time you open it while online.

## Releasing changes

When you change `app.js` or `style.css`, bump the version in three places so phones
fetch the new files: the `?v=` numbers in `index.html`, and `VERSION` plus the
`?v=` numbers in `sw.js`.
