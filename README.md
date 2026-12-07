# Karang Senja FC

[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?ref=k5tbdw2z)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/ZephyrGraphic/karang-senja-fc/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?ref=k5tbdw2z)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/ZephyrGraphic/karang-senja-fc/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?ref=k5tbdw2z)

An original 5-a-side top-down HTML5 Canvas2D soccer game built for the [make.fun Best Soccer Game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600?ref=k5tbdw2z): **Karang Senja** (teal & gold) vs **Badai Utara** (crimson red) at Stadion Karang Senja.

Zero external assets, zero network requests, and procedural WebAudio only.

## Features
- **Complete 5v5 Match**: Marked pitch, two goals with rippling nets, reactive stadium crowd, broadcast scoreboard, 2-minute match clock, kickoffs after goals, and full-time result screen with match statistics.
- **Depth & Tactics**: Lead-receiver passing, hold-to-charge rising & curving shots, pressing/tackling, stamina management with sprint drain & recovery, support-run teammate AI, diving goalkeepers, and pressing opponent AI.
- **Keyboard & Mouse Controls**:
  - `WASD` / `Arrow Keys`: Move nearest/controlled player
  - `Shift`: Sprint (drains stamina)
  - `Space` (tap) / `J`: Pass to teammate (or tackle when defending)
  - `Space` (hold) / `K`: Charge rising & curving shot
  - `Q` / `Tab`: Switch active player
  - `Mouse`: Click pitch to move, click a teammate to pass directly, hold click to charge a shot toward cursor

## Run Locally

```bash
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Build Dossier

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
