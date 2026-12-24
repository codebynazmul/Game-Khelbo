<div align="center">

<img src="public/assets/aistudio/logo.webp" alt="GAME KHELBO logo" width="160" />

# GAME KHELBO

A browser gaming portal with eleven games built on Three.js, React and Vite.

A sister concern of [Udvranto](https://www.udvranto.com)

</div>

![Desk Racer: an elevated race track looping around a desk at night](public/assets/aistudio/desk-racer.webp)

## Games

| Game | Genre | How you play |
| --- | --- | --- |
| [Desk Racer](#desk-racer) | 3D racing | Solo time trial, or against 3 AI karts |
| [Wizard Chess 3D](#wizard-chess-3d) | 3D strategy | Against the AI, as White or Black |
| [Chor Dakat Police Babu](#chor-dakat-police-babu) (চোর ডাকাত পুলিশ বাবু) | Party / tabletop | Against 3 AI bots, in English or Bangla |
| [BuildCity](#buildcity) | City builder | Single player, tycoon economy or free build |
| [Dune Rover](#dune-rover) | 2D driving | Single player, 50-level campaign or endless run |
| [PathFinder](#pathfinder) | Route puzzle | Single player, 130-level campaign and daily challenge |
| [Hopper's Hollow](#hoppers-hollow) | 2D platformer | Single player, 6 courses with checkpoints and 18 carrots |
| [Moto Rush](#moto-rush) | 3D racing | Single player, 3-lane highway traffic and 5 unlockable bikes |
| [Level Hard](#level-hard) | 2D platformer | Single player, 10 chapters and 100 precision levels |
| [Ring Rush](#ring-rush) | 2D platformer | Single player, 7 courses and 70 hoops |
| [Slingtails](#slingtails) | Physics puzzle | Single player, 12 slingshot levels and 36 stars |

The homepage has search and category filters. Each game downloads and starts only when you first open it, and the **Home** button returns you to the portal.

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

No API keys or environment variables are needed.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server on port 3000 |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs the TypeScript compiler without emitting files (`tsc --noEmit`) |
| `npm test` | Runs the chess rules, Chor Dakat, lap counting and race record tests |
| `npm run clean` | Deletes `dist/` (Unix-like shells) |

### Direct links

Opening a game adds its query string to the URL, so you can copy the link. The browser's Back and Forward buttons move between the homepage and games. These links skip the homepage:

| URL | Opens |
| --- | --- |
| `/?play=1` | Desk Racer |
| `/?game=chess` | Wizard Chess 3D |
| `/?game=chordakat` | Chor Dakat Police Babu |
| `/?game=buildcity` | BuildCity |
| `/?game=dunerover` | Dune Rover |
| `/?game=pathfinder` | PathFinder |
| `/?game=hoppershollow` | Hopper's Hollow |
| `/?game=motorush` | Moto Rush |
| `/?game=levelhard` | Level Hard |
| `/?game=ringrush` | Ring Rush |
| `/?game=slingtails` | Slingtails |

## Desk Racer

Race a 1:87 micro-kart for three laps around a banked track built over a desk. The six-sector circuit includes a 360° helix around a cat and a corkscrew around a lamp.

- **Modes:** solo time trial, or a four-kart race against AI rivals. The in-game "Multiplayer" mode is this AI race, not online play.
- **Driving:** automatic five-speed gearbox, speed boosts and an optional autopilot.
- **Display:** six selectable cameras, a minimap, a lap timer and a speedometer.
- **Mobile:** on-screen steering, pedal and camera buttons.
- **Records:** your fastest lap and three-lap race are saved in the browser's `localStorage`. Both modes share the same records. After you use autopilot, times don't count until you restart from the grid.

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
- **Saved data:** settings, the current match (choose **Resume Match** on the title screen) and the last 30 completed matches are kept in the browser's `localStorage`.

| Key | Action |
| --- | --- |
| `Enter` / `Space` | Continue the saved match, or start a new one, from the title screen |
| Hold `Space` | Peek at your chit |
| `1` / `2` | Choose a suspect when you are Police |
| `P` / `Esc` | Pause / resume |
| `R` | Restart the match |
| `L` | Switch between English and Bangla |
| `M` | Toggle sound |
| `H` | Collapse / expand the action panel |

## BuildCity

Build an alpine town and ski resort on an isometric pixel-art mountain, with ski lifts, rated ski runs, a mountain coaster, a Winter Festival and hundreds of animated skiers and visitors.

- **Modes:** Tycoon Economy, where lift passes, shops and dining earn money, or Free-Build with no limits. Choose a starting valley on the game's own title screen.
- **Resort stats:** money, crowd size, a 1–5 star reputation, guest warmth and thrill, and 12 milestones in the Resort Guide.
- **Lighting:** Bluebird Day, Alpenglow and Night Ski.
- **Export:** save the whole mountain as a PNG.
- **No saving:** the city starts over when you reload or return to the portal.

| Key | Action |
| --- | --- |
| `P` | Pause / play the simulation |
| `Ctrl`/`Cmd` + `Z` / `Y` | Undo / redo |
| `+` / `-` | Zoom in / out |
| `0` | Reset zoom and centre the mountain |
| `G` | Open the Resort Guide |
| `F` | Start the Winter Festival finale |
| `C` | Toggle the showcase camera tour |
| `H` | Hide the interface |
| `M` | Toggle sound |
| `Esc` | Leave the current build tool |

BuildCity was made separately as a plain-JavaScript page. Its copy lives in `public/buildcity/` and is shown in a frame (see [How it fits together](#how-it-fits-together)).

## Dune Rover

Drive a rover across procedurally generated desert hills with spring-damper suspension physics. The ground changes from sand dunes to a red rock canyon to salt flats the further you go.

- **Modes:** a 50-level campaign with up to 3 stars per level, or an endless run.
- **Stunts:** land a full front or back flip for coins, slow motion and a nitro boost.
- **Garage:** 4 upgrade tracks (engine, tires, suspension, fuel tank) and 7 rover bodies.
- **Saving:** coins, upgrades and best distance are kept in the browser's `localStorage`.

| Key | Action |
| --- | --- |
| `D` / `→` | Gas |
| `A` / `←` | Brake / reverse |
| `W` / `↑`, `S` / `↓` | Tilt forward / backward in the air |
| `P` / `Esc` | Pause |

On touch screens, use the on-screen GAS and BRAKE pedals.

Dune Rover was made separately as a plain-JavaScript page. Its copy lives in `public/dune-rover/` and is shown in a frame, like BuildCity.

## PathFinder

Guide a sea turtle (or unlockable companions) across coastal reef grids, collecting every required checkpoint without crossing your own trail before the tide clock runs out.

- **Modes:** a 130-level campaign with up to 3 stars per level, plus a Daily Challenge with streak tracking.
- **Tools:** undo, restart and a built-in shortest-route hint solver.
- **Saving:** stars, best times, daily streaks, unlocked characters and settings are kept in the browser's `localStorage`.

| Input | Action |
| --- | --- |
| Drag or tap adjacent tile | Extend your route |
| Arrow keys / `W` `A` `S` `D` | Move one tile |
| `Backspace` | Undo last move |

PathFinder was made separately as a plain-JavaScript page. Its copy lives in `public/pathfinder/` and is shown in a frame, like BuildCity and Dune Rover.

## Hopper's Hollow

Run and double-jump across six courses, bounce on enemies, avoid spikes, activate checkpoints and collect coins and up to three carrots per course on your way to the glowing doorway.

- **Progression:** six courses unlock in order, with each tenth coin restoring a missing heart.
- **Saving:** level access, completed-stage records and sound preference are kept in the browser's `localStorage` under `gamekhelbo.hoppersHollow.1`.

| Key | Action |
| --- | --- |
| `A` `D` / `←` `→` | Run |
| `Space` / `W` / `Z` / `↑` | Jump / double jump (hold to jump higher) |
| `P` / `Esc` | Pause / resume |
| `M` | Toggle sound |

Hopper's Hollow was built separately as a standalone HTML page. Its copy lives in `public/hoppers-hollow/` and is shown in a frame, like BuildCity, Dune Rover and PathFinder.

## Moto Rush

Race a motorcycle through three-lane coastal highway traffic, hit the boost for double distance points, collect coins, thread close passes and unlock five bikes in the Bike Shop.

- **Bikes:** Crimson GT starts unlocked, followed by four unlockable bikes tracked in the Bike Shop.
- **Saving:** mileage and bike selection are kept in the browser's `localStorage` under `moto-garage-v1`.

| Key | Action |
| --- | --- |
| `A` `D` / `←` `→` | Steer (drag or hold touch buttons on mobile) |
| `Space` | Boost (until road speed exceeds the brake limit) |
| `P` | Pause / resume |

Moto Rush was built separately as a standalone HTML page with Three.js and Web Audio. Its copy lives in `public/moto-rush/` and is shown in a frame, like BuildCity, Dune Rover and PathFinder.

## Level Hard

Run and jump through 10 chapters and 100 precision platformer levels filled with spikes, crumbling floors, moving platforms and timed traps, with instant retry on death.

- **Progression:** levels unlock in sequence across 10 chapters.
- **Saving:** your highest unlocked level and campaign completion status are kept in the browser's `localStorage` under `level-hard-progress-v1`.

| Key | Action |
| --- | --- |
| `A` `D` / `←` `→` | Move left / right |
| `Space` / `W` / `↑` | Jump (hold repeats) |
| `R` | Restart level |
| `Esc` | Pause / resume |

Level Hard was built separately as a plain-JavaScript page. Its copy lives in `public/level-hard/` and is shown in a frame, like BuildCity, Dune Rover and PathFinder.

## Ring Rush

Roll, jump and dive a ball through seven pixel-art courses. Go through every gold hoop to open the exit gate, and watch out for spikes and spinning traps.

- **Pads:** springs launch you, blue plus pads inflate the ball so it floats, and red minus pads shrink it.
- **Lives:** three per course, with checkpoint flags.
- **Saving:** unlocked courses, best scores and sound preference are kept in the browser's `localStorage` under `gamekhelbo.ringrush.v1`.

| Key | Action |
| --- | --- |
| `A` `D` / `←` `→` | Roll |
| `Space` / `W` / `↑` | Jump / swim |
| `P` / `Esc` | Pause / resume |
| `M` | Toggle sound |
| `F` | Fullscreen |

Ring Rush was built separately as a standalone HTML page. Its copy lives in `public/ring-rush/` and is shown in a frame, like BuildCity, Dune Rover and PathFinder.

## Slingtails

Launch kittens from a slingshot to topple towers and knock out every bat across 12 levels.

- **Kittens:** each has a power you trigger in flight: Blast, Split or Dash.
- **Star Strike:** collect three coins to call one down.
- **Saving:** best scores and sound settings are kept in the browser's `localStorage` under `slingtails.v1`.

| Input | Action |
| --- | --- |
| Drag back and release | Aim and launch |
| Click or tap in flight | Use the kitten's power |
| Arrow keys, then `Space` | Aim, then launch or use the power |
| `Q` | Swap kitten |
| `R` | Restart level |
| `P` / `Esc` | Pause (`Esc` also resumes) |

Slingtails was built separately as a plain-JavaScript page with the Matter.js physics engine. Its copy, with the licenses for Matter.js and its font, lives in `public/slingtails/` and is shown in a frame, like BuildCity, Dune Rover and PathFinder.

## Tech stack

| Area | Technology |
| --- | --- |
| Build tools | Vite 8, TypeScript 7 |
| 3D graphics | Three.js, with post-processing and custom GLSL shaders |
| Portal, Desk Racer and Wizard Chess | JavaScript and HTML |
| Chor Dakat Police Babu | React 19 and TypeScript, with Canvas 2D and Three.js tables |
| BuildCity | Plain JavaScript and Canvas 2D pixel art, in an iframe |
| Dune Rover | Plain JavaScript and Canvas 2D, in an iframe |
| PathFinder | Plain JavaScript, HTML and CSS, in an iframe |
| Hopper's Hollow | Standalone HTML, Canvas 2D and Web Audio, in an iframe |
| Moto Rush | Standalone HTML, Three.js and Web Audio, in an iframe |
| Level Hard | Plain JavaScript, Canvas 2D and Web Audio, in an iframe |
| Ring Rush | Standalone HTML, Canvas 2D and Web Audio, in an iframe |
| Slingtails | Plain JavaScript, Matter.js, Canvas 2D and Web Audio, in an iframe |
| Desk Racer driving | Custom spline-based vehicle physics |
| Styling | Plain CSS and Tailwind CSS 4 |
| Audio | Web Audio API; Desk Racer also uses WAV samples |
| Hosting | Static site, configured for Vercel |

## Project structure

```text
.
├── index.html                    # Portal and containers for every game
├── src/
│   ├── main.js                   # Entry point: portal, navigation and game loading
│   ├── deskRacer.js              # Desk Racer scene, interface and controls
│   ├── style.css                 # Site-wide styles
│   ├── audio/                    # Desk Racer audio
│   ├── physics/                  # Kart physics, AI rivals, lap logic and saved records
│   ├── scene/                    # Desk Racer track, kart, desk, room and lighting
│   ├── chess/
│   │   ├── chessRules.js         # Legal moves and check detection
│   │   ├── wizardChessEngine.js  # Chess scene, AI and input
│   │   └── wizardChessAudio.js   # Chess sound effects
│   └── chordakat/
│       ├── ChorDakatApp.tsx      # Game flow and interface
│       ├── game/                 # Rules, bots, translations, storage and audio
│       └── components/           # 2.5D and 3D tables, icons and dialogs
├── public/
│   ├── buildcity/                # BuildCity: its own page, scripts, CSS and sprite sheets
│   ├── dune-rover/               # Dune Rover: its own page, script bundle and CSS
│   ├── pathfinder/               # PathFinder: its own page, script, CSS and artwork
│   ├── hoppers-hollow/           # Hopper's Hollow: standalone HTML build and cover image
│   ├── moto-rush/                # Moto Rush: standalone HTML build and cover image
│   ├── level-hard/               # Level Hard: standalone HTML, CSS and JS modules
│   ├── ring-rush/                # Ring Rush: standalone HTML build
│   ├── slingtails/               # Slingtails: its own page, script, artwork and licenses
│   ├── thumble/                  # Game card posters (.webp) and gameplay loops (.webm)
│   └── assets/
│       ├── audio/                # Desk Racer sound samples
│       ├── data/                 # Track spline and desk layout
│       ├── models/               # Desk Racer 3D models
│       └── aistudio/             # Site images and game card pictures
├── vite.config.ts
└── vercel.json
```

### How it fits together

- `index.html` loads `src/main.js`, which shows and hides the portal and game containers. Every game is listed once in the `GAMES` table there, with its link, how to load and start it, and its pause controls. `bootGame()` downloads each game's code with a dynamic import the first time it opens. There is no router library: `navigateTo()` updates the URL, and `popstate` handles Back and Forward.
- `document.body.dataset.activeGame` identifies the open game, so game controls don't respond in the wrong one.
- Chor Dakat Police Babu mounts as a React app inside its container.
- BuildCity and Dune Rover load `/buildcity/index.html` and `/dune-rover/index.html` into iframes (`frameGame()` in `src/main.js`), which keeps their styles and element IDs apart from the portal. Leaving a game unloads its frame to stop its sound and animation.
- Chor Dakat's rules in `src/chordakat/game/engine.ts` are separate from its interface.
- Run-time assets belong in `public/` and use root-relative URLs such as `/assets/data/track_spline.json`.

### 3D models

Desk Racer's detailed models are in `public/assets/models/`. If a model can't be loaded, the game uses a version generated in code.

Wizard Chess 3D builds all of its models in code. Fonts come from Google Fonts.

### Adding a game

1. Add a game card and a hidden game container to `index.html`. Set the card's `data-game-cat` and `data-game-keywords` for filtering and search. Add its poster and gameplay loop as `public/thumble/<id>.webp` and `public/thumble/<id>.webm`; the tests require both.
2. Put the game code in its own folder under `src/`.
   A game that is already a finished standalone page can go in `public/<name>/` and load in an iframe instead, like BuildCity.
3. In `src/main.js`, add an entry to the `GAMES` table: its URL `link`, `load` and `start` functions, and a `control` with `onEnterGame` / `onExitToHome`. Launch buttons with `data-launch-<id>` and back buttons with `data-back-to-portal` are connected automatically. The container's ID must be `<id>-stage`.
4. Check `document.body.dataset.activeGame` before handling keyboard input, and pause the game in `onExitToHome`.

## Deployment

`vercel.json` contains the Vercel settings, so you can import the repository without extra build configuration:

| Setting | Value |
| --- | --- |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |

For another static host, run `npm run build` and upload `dist/`. Serve it from the domain root because asset URLs start with `/`.

Everything in `public/` is included in the deployed site. Don't put private files there.

## Known limitations

- **Pass & Play isn't available.** Some code for it exists, but there is no way to select it.
- **BuildCity has no save.** Its city resets on reload or when you go back to the portal.
- **BuildCity and Dune Rover are copies.** Changes in their own repositories don't appear here until `public/buildcity/` or `public/dune-rover/` is updated.
- **Leaving Dune Rover ends the current run.** Coins and upgrades are saved, but a drive in progress is lost.
- **Some chess rules are missing.** There is no en passant, choice of promotion piece, or draw by repetition, the fifty-move rule or insufficient material.

## License

This repository does not include a license file. Contact the project owner before reusing the code or assets.

---

<div align="center">

© 2026 GAME KHELBO · A sister concern of [Udvranto](https://www.udvranto.com)

</div>
