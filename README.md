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
- Untap lands one at a time or all at once, empty the pool, and undo.
- Everything is saved in the browser (localStorage).

## Running it

No dependencies, no build step: open `index.html` in a browser.

To put it online with GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root*.
