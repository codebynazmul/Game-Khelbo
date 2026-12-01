<div align="center">

<img src="public/assets/aistudio/Neon_GameKhelbo_Gaming_Mascot_Logo_b7e32b16.png" alt="GAME KHELBO logo" width="160" />

# GAME KHELBO

A browser gaming portal with three games built on Three.js, React and Vite.

A sister concern of [Udvranto](https://www.udvranto.com)

</div>

![Desk Racer: an elevated race track looping around a desk at night](public/assets/aistudio/image_feedc408.png)

## Games

| Game | Genre | How you play |
| --- | --- | --- |
| [Desk Racer](#desk-racer) | 3D racing | Solo time trial, or against 3 AI karts |
| [Wizard Chess 3D](#wizard-chess-3d) | 3D strategy | Against the AI, as White or Black |
| [Chor Dakat Police Babu](#chor-dakat-police-babu) (চোর ডাকাত পুলিশ বাবু) | Party / tabletop | Against 3 AI bots, in English or Bangla |

The homepage has search and category filters. Each game starts only when you first open it, and the **Home** button returns you to the portal.

## Getting started

You need:

- Node.js 20.19 or later in the 20.x line, or 22.12 or later
- A modern browser with WebGL 2

```bash
git clone https://github.com/codebynazmul/Game-Khelbo.git
cd Game-Khelbo
npm install
npm run dev
```

Open <http://localhost:3000>. The dev server listens on `0.0.0.0`, so other devices on your network can also reach it.

No API keys or environment variables are needed. The code doesn't currently use the values in `.env.example`.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server on port 3000 |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs the TypeScript compiler without emitting files (`tsc --noEmit`) |
| `npm run clean` | Deletes `dist/` and `server.js` (Unix-like shells) |

There is no automated test suite yet.

### Direct links

Add a query string to the site URL to skip the homepage:

| URL | Opens |
| --- | --- |
| `/?play=1` | Desk Racer |
| `/?game=chess` | Wizard Chess 3D |
| `/?game=chordakat` | Chor Dakat Police Babu |

## Desk Racer

Race a 1:87 micro-kart for three laps around a banked track built over a desk. The six-sector circuit includes a 360° helix around a cat and a corkscrew around a lamp.

- **Modes:** solo time trial, or a four-kart race against AI rivals. The in-game "Multiplayer" mode is this AI race, not online play.
- **Driving:** automatic five-speed gearbox, speed boosts and an optional autopilot.
- **Display:** six selectable cameras, a minimap, a lap timer and a speedometer.
- **Mobile:** on-screen steering, pedal and camera buttons.

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `1`–`6` | Choose a camera: chase, cockpit, full desk, drone, hood, far chase |
| `C` / `V` | Next camera |
| `Enter` | Start the race, or resume when paused |
| `Space` / `Esc` | Pause / resume |
| `P` | Toggle autopilot |
| `R` | Reset to the start |
| `M` | Toggle sound |

## Wizard Chess 3D

Play chess in a Gothic cathedral with stone pieces, animated battles for captures, and a checkmate sequence.

- **Rules:** legal-move checks, castling, check, checkmate and stalemate. Pawns promote to queens automatically.
- **AI:** scores its immediate moves by captures, centre control, pawn advances, checks and whether the moved piece can be attacked. It doesn't search further ahead.
- **Options:** switch sides, ask the AI to move for you, or start a new game.
- **Views:** Player, Overhead, Side and Cathedral. Select the active view again to flip it.

| Input | Action |
| --- | --- |
| Click or tap | Select a piece, then its destination |
| Left-drag / one-finger drag | Orbit the camera |
| Right-drag / two-finger drag | Pan |
| Scroll / pinch | Zoom |
| `W` `A` `S` `D` or arrow keys, plus `R` / `F` | Move the camera |
| `M` | Toggle sound |
| `H` / `U` | Show / hide the interface |

## Chor Dakat Police Babu

This is a digital version of the traditional South Asian paper-chit game. Four players are secretly dealt one role each: Babu, Police, Dakat or Chor.

1. Hold your chit to peek at your role.
2. Babu and Police are revealed, and Babu orders the investigation.
3. Police decides which of the other two players is the Chor.
4. The round is scored and roles are dealt again. The highest total at the end of the match wins.

| Role | Chor caught | Chor escapes |
| --- | ---: | ---: |
| Babu (বাবু) | 1000 | 1000 |
| Police (পুলিশ) | 800 | 0 |
| Dakat (ডাকাত) | 500 | 500 |
| Chor (চোর) | 0 | 800 |

- **Match setup:** 3, 5 or 10 rounds, three bot difficulties and an optional 15-second Police timer. If time runs out, a suspect is picked at random.
- **Table:** switch between 2.5D icons and 3D figurines.
- **Player options:** edit names, switch language, and control sound and vibration.
- **Saved data:** settings, the current match and the last 30 completed matches are kept in the browser's `localStorage`.

| Key | Action |
| --- | --- |
| `Enter` / `Space` | Start a bot match from the title screen |
| Hold `Space` | Peek at your chit |
| `1` / `2` | Choose a suspect when you are Police |
| `P` / `Esc` | Pause / resume |
| `R` | Restart the match |
| `L` | Switch between English and Bangla |
| `M` | Toggle sound |
| `H` | Collapse / expand the action panel |

## Tech stack

| Area | Technology |
| --- | --- |
| Build tools | Vite 8, TypeScript 7 |
| 3D graphics | Three.js, with post-processing and custom GLSL shaders |
| Portal, Desk Racer and Wizard Chess | JavaScript and HTML |
| Chor Dakat Police Babu | React 19 and TypeScript, with Canvas 2D and Three.js tables |
| Desk Racer driving | Custom spline-based vehicle physics |
| Styling | Plain CSS and Tailwind CSS 4 |
| Audio | Web Audio API; Desk Racer also uses WAV samples |
| Hosting | Static site, configured for Vercel |

Desk Racer also sets up a Rapier world and colliders, but does not step the simulation. The custom controller handles kart movement.

## Project structure

```text
.
├── index.html                    # Portal and containers for all three games
├── src/
│   ├── main.js                   # Entry point: Desk Racer, portal and navigation
│   ├── style.css                 # Site-wide styles
│   ├── audio/                    # Desk Racer audio
│   ├── physics/                  # Kart physics, AI rivals and lap logic
│   ├── scene/                    # Desk Racer track, kart, desk, room and lighting
│   ├── chess/
│   │   ├── wizardChessEngine.js  # Chess scene, rules, AI and input
│   │   └── wizardChessAudio.js   # Chess sound effects
│   └── chordakat/
│       ├── ChorDakatApp.tsx      # Game flow, interface and room lobby
│       ├── game/                 # Rules, bots, translations, storage and audio
│       ├── components/           # 2.5D and 3D tables, icons and dialogs
│       └── android/              # Sample Kotlin code shown in the game
├── public/assets/
│   ├── audio/                    # Desk Racer sound samples
│   ├── data/                     # Track spline and desk layout
│   └── aistudio/                 # Site images and archived AI Studio files
├── vite.config.ts
└── vercel.json
```

### How it fits together

- `index.html` loads `src/main.js`, which shows and hides the portal and game containers. There is no router.
- `document.body.dataset.activeGame` identifies the open game, so game controls don't respond in the wrong one.
- Chor Dakat Police Babu mounts as a React app inside its container. `src/main.tsx` and `src/App.tsx` are unused starter files.
- Chor Dakat's rules in `src/chordakat/game/engine.ts` are separate from its interface.
- Run-time assets belong in `public/` and use root-relative URLs such as `/assets/data/track_spline.json`.

### 3D models

The detailed models are not in this repository. They are downloaded from `gstatic.com` at run time:

| Game | Optional local folder | Load order |
| --- | --- | --- |
| Desk Racer | `public/assets/models/` | Remote, then local |
| Wizard Chess 3D | `public/assets/glb/` | Local, then remote |

If a model can't be loaded, the game uses a version generated in code. Fonts come from Google Fonts.

### Adding a game

1. Add a game card and a hidden game container to `index.html`. Set the card's `data-game-cat` and `data-game-keywords` for filtering and search.
2. Put the game code in its own folder under `src/`.
3. In `src/main.js`, add an enter function, connect its launch buttons, and hide the new container in the other enter functions and `exitToPortalHome()`.
4. Check `document.body.dataset.activeGame` before handling keyboard input, and pause the game when the player leaves.
5. Update the game and category counts in `index.html` and `src/main.js`.

## Deployment

`vercel.json` contains the Vercel settings, so you can import the repository without extra build configuration:

| Setting | Value |
| --- | --- |
| Install command | `npm install --legacy-peer-deps` |
| Build command | `npm run build` |
| Output directory | `dist` |

For another static host, run `npm run build` and upload `dist/`. Serve it from the domain root because asset URLs start with `/`.

Everything in `public/` is included in the deployed site, including the archived files in `public/assets/aistudio/`. Don't put private files there.

## Known limitations

- **Room codes don't provide online play.** Chor Dakat rooms use `BroadcastChannel`, which only connects tabs in the same browser on the same site. Lobby joins are shared, but match starts and moves are not. Matches with more than one human seat can't move past the peek step. Entering an unknown code opens a simulated lobby instead of showing an error. Online play needs a shared backend.
- **Pass & Play isn't available.** Some code for it exists, but there is no way to select it.
- **Chor Dakat has no background music.** The ambience setting is saved, but no music is implemented.
- **Some chess rules are missing.** There is no en passant, choice of promotion piece, or draw by repetition, the fifty-move rule or insufficient material.
- **The initial download is large.** All three games share one JavaScript bundle of about 5.8 MB (2.1 MB gzipped).
- **Site metadata is out of date.** The page title and descriptions in `index.html` and `metadata.json` still describe an earlier maintenance page.

## License

This repository does not include a license file. Contact the project owner before reusing the code or assets.

---

<div align="center">

© 2026 GAME KHELBO · A sister concern of [Udvranto](https://www.udvranto.com)

</div>
