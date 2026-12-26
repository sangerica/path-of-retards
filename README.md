# Path of Retards

An AI advisor that sits over Path of Exile 2. Ask it questions out loud, compare two items by pointing at them, and get warned before you sell an upgrade or walk past a Divine Orb.

**Early access.** Every version below 1.0 is a test build. It hasn't been proven against every patch, class or screen setup.

![Home](docs/renders/home.jpg)

## What it does

| | |
|---|---|
| **Overlay button** | Opens the advisor over the game. |
| **Talk button** | Hold it, ask, let go. The advisor talks back, and the answer appears over the game. |
| **Compare button** | Press it over one item, then over another. You get a verdict for your build. |
| **Sell warnings** | In town, hold Ctrl over an item. If it beats what you're wearing, you're told before you click. |
| **Loot alerts** | A sound and a pop-up when a jackpot currency, a unique or anything on your own list drops. |
| **What matters now** | Shows what's worth picking up for your level, act, build and gear, tells you when a boss drops a permanent bonus, and lets you turn picks off or add your own. |
| **Build import** | Paste a Path of Building 2 code to see its damage, defences, skills and gear, and to give the advisor the full picture. |
| **Updates** | The app checks for new versions and installs them when you say so. |

You choose the three buttons the first time you open the app. Side mouse buttons work.

![What matters in act 3](docs/renders/alerts-act3.jpg)

![Comparing two bows](docs/renders/compare.jpg)

![Sell warning](docs/renders/hud-sell.jpg)

## Install

1. Download the installer from [Releases](../../releases).
2. Windows will say the publisher is unknown, because the app isn't code-signed. Choose **More info**, then **Run anyway**, if you trust it. The full source is here.
3. Set the game to **Windowed Fullscreen**. Overlays can't show over exclusive fullscreen.
4. Follow the setup. Import a build or use **Save my worn gear** so sell warnings have something to compare against.
5. For loot alerts, press **Save loot filter**, then pick **PathOfRetards** in the game's item filter options.

## The advisor

The advisor is an AI that runs on your PC. It's free, needs no account or key, and works offline after one download.

| Model | Download | Good for |
| --- | --- | --- |
| Fast | 2.7 GB | Almost any gaming PC |
| Smart | 5.7 GB | A 12 GB graphics card, or plenty of free memory |

The app picks one for your PC, and you can change it in Settings. It uses your graphics card if there's room next to the game, and your processor if not, which is slower. After ten quiet minutes it gives the memory back.

A model this size doesn't know Path of Exile 2 well by itself, so the app doesn't rely on its memory. For each question it looks up the right pages in a reference book built from the current game files (gems, supports, uniques, modifiers and their tiers, passives, currency, bosses, game terms), and works out your weak spots in code. The model turns that into an answer. It can still be wrong, so check before you spend anything valuable.

## Limits

- **English game client only.** Item text is read in English.
- **The score is rough.** It adds up stats by weight for your build. It can't judge unique effects or skill interactions, and it isn't a price check.
- **Sell warnings need a beat.** Hold Ctrl and pause on the item before you click. If you click at once, the item is gone before it can be read.
- **Loot alerts see what's on your screen.** Hidden or off-screen labels are missed.
- **Imported weapons have no damage figures.** Path of Building doesn't export them. Save your weapon in game before you compare it.
- **Numbers come from Path of Building.** The app shows what was in your code. It doesn't recalculate when you change gear.
- **Boss bonuses are incomplete.** Only the ones several guides agree on are listed. Normal monsters and bosses share the same drop pool by area level, so the picks go by that.
- **Some newer items have no picture yet.** They're missing from the export the app uses.
- **The advisor has no live prices or build guides.** It knows what the game files say, not what the market or the community thinks today.
- **Main monitor only.**

## How it reads the game

It never touches the game's memory or files, sends nothing to the game server, and never clicks for you. It uses:

- the item text the game copies when you press Ctrl+C (the app presses it for you)
- `Client.txt`, the game's log, for your zone and level
- a picture of your screen twice a second, checked for the filter's colours, then thrown away

Third-party tools are always at your own risk. Grinding Gear Games decides what it allows, and this app has not been reviewed by them. If you want fewer automatic key presses, turn off sell warnings.

## Your data

- Your questions, build and answers never leave your PC. The AI model and the speech model (about 80 MB) are each downloaded once from Hugging Face.
- There's no account and no server of ours. Your build, gear and settings stay on your PC.
- Item pictures are downloaded from a public export of the game files on GitHub, or from the game's own image server, the first time each one is shown. After that they're kept on your PC.
- Answers are spoken with the voices installed in Windows.
- The app asks GitHub for new versions when it starts and every four hours.
- Buttons are detected with a system-wide key listener. It only reacts to the keys you chose, plus Ctrl and Esc, and records nothing.

## Build it yourself

```bash
npm install
npm test
npm start
npm run dist
```

`npm run dist` makes the Windows installer. The full app test runs on Linux with `xvfb-run -s "-screen 0 1600x900x24" npm run test:app` and needs Playwright, openbox, picom, xdotool and ImageMagick.

---

Fan-made. Not affiliated with or endorsed by Grinding Gear Games. The code is under the MIT licence. Item art and game data belong to Grinding Gear Games and aren't covered by it. The app downloads the art instead of shipping it. Screenshots show made-up item rolls and answers.

Game data comes from [repoe-fork/poe2](https://github.com/repoe-fork/poe2) and [Path of Building 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2). Run `node scripts/gamedata.js` and `node scripts/knowledge.js` after a game patch to refresh it.

The advisor runs [Qwen3.5](https://huggingface.co/Qwen) (Apache 2.0) through [node-llama-cpp](https://github.com/withcatai/node-llama-cpp) (MIT). `node test/exam.js model.gguf` asks it questions with known answers and marks them.
