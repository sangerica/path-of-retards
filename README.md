# Path of Retards

An AI advisor that sits over Path of Exile 2. Ask it questions out loud, compare two items by pointing at them, and get warned before you sell an upgrade or walk past a Divine Orb.

**Early access.** Every version below 1.0 is a test build. It hasn't been proven against every patch, class or screen setup.

![Home](docs/renders/home.jpg)

## What it does

| | |
|---|---|
| **Overlay button** | Opens the advisor over the game. |
| **Talk button** | Hold it, ask, let go. The answer appears over the game and can be read aloud. |
| **Compare button** | Press it over one item, then over another. You get a verdict for your build. |
| **Sell warnings** | In town, hold Ctrl over an item. If it beats what you're wearing, you're told before you click. |
| **Loot alerts** | A sound and a pop-up when a jackpot currency, a unique or anything on your own list drops. |
| **Build import** | Paste a Path of Building 2 code to see its damage, defences, skills and gear, and to give the advisor the full picture. |
| **Account** | Optional. Carries your build and settings to another PC. No email needed. |
| **Updates** | The app checks for new versions and installs them when you say so. |

You choose the three buttons the first time you open the app. Side mouse buttons work.

![Comparing two bows](docs/renders/compare.jpg)

![Sell warning](docs/renders/hud-sell.jpg)

## Install

1. Download the installer from [Releases](../../releases).
2. Windows will say the publisher is unknown, because the app isn't code-signed. Choose **More info**, then **Run anyway**, if you trust it. The full source is here.
3. Set the game to **Windowed Fullscreen**. Overlays can't show over exclusive fullscreen.
4. Follow the setup. Import a build or use **Save my worn gear** so sell warnings have something to compare against.
5. For loot alerts, press **Save loot filter**, then pick **PathOfRetards** in the game's item filter options.

The advisor and voice questions need a [Claude API key](https://platform.claude.com), billed to your own account. Everything else works without one.

## Limits

- **English game client only.** Item text is read in English.
- **The score is rough.** It adds up stats by weight for your build. It can't judge unique effects or skill interactions, and it isn't a price check.
- **Sell warnings need a beat.** Hold Ctrl and pause on the item before you click. If you click at once, the item is gone before it can be read.
- **Loot alerts see what's on your screen.** Hidden or off-screen labels are missed.
- **Imported weapons have no damage figures.** Path of Building doesn't export them. Save your weapon in game before you compare it.
- **Numbers come from Path of Building.** The app shows what was in your code. It doesn't recalculate when you change gear.
- **Main monitor only.**

## How it reads the game

It never touches the game's memory or files, sends nothing to the game server, and never clicks for you. It uses:

- the item text the game copies when you press Ctrl+C (the app presses it for you)
- `Client.txt`, the game's log, for your zone and level
- a picture of your screen twice a second, checked for the filter's colours, then thrown away

Third-party tools are always at your own risk. Grinding Gear Games decides what it allows, and this app has not been reviewed by them. If you want fewer automatic key presses, turn off sell warnings.

## Your data

- Speech is turned into text on your PC. The speech model (about 80 MB) is downloaded once from Hugging Face.
- When you ask a question, the question, your build, level, zone, saved gear and last comparison go to Anthropic. Nothing else goes to them.
- Without an account, your build and settings stay on your PC. With one, your build, gear, buttons, alert choices and advisor settings are saved on our Cloudflare server. Your API key, file paths and conversations are not. Deleting the account deletes the copy.
- The server never receives your password, only a slow hash of it. There's no email on file, so keep your recovery code.
- The app asks GitHub for new versions when it starts and every four hours.
- Your API key is encrypted with Windows' own protection and stays on your PC.
- Buttons are detected with a system-wide key listener. It only reacts to the keys you chose, plus Ctrl and Esc, and records nothing.

## Build it yourself

```bash
npm install
npm test
npm start
npm run dist
```

`npm run dist` makes the Windows installer. The full app test runs on Linux with `xvfb-run -s "-screen 0 1600x900x24" npm run test:app` and needs the server's packages (`npm install` in `server`), Playwright, openbox, picom, xdotool and ImageMagick.

The account server is in [`server`](server/README.md).

---

Fan-made. Not affiliated with or endorsed by Grinding Gear Games. No game art is included. Pictures use made-up items and answers. MIT licence.
