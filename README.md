# Your Bike Is Seeing Other People

You came to find yourself. Your bike already has. A two-player 3D adventure for computers, phones and tablets, in the browser, with the whole story playable solo.

**Play now, with a friend or alone:** https://deep.playa-ai.org/games/your-bike-affair/

**Based on the Burner Intelligence Constitution.** Consent, real choices, gifts, and leaving people more able than they came shaped how the game plays. [How it follows the document](docs/BURNER_CODE.md). The Constitution (also titled the Burner AI Constitution) is a draft that has not been adopted, and nobody behind it has endorsed this game.

Standalone: own folder, own port (4517), own room codes, own save names. It touches no other project.

## Play

Needs Node 20 or newer (tested on 22).

    npm install
    npm run play        # builds, then serves http://localhost:4517

After the first time, `npm start` is enough. Pick **Ride alone** or **Ride with a friend**.

## One file, solo only

    npm run onefile     # writes dist-onefile/index.html

That single page holds the whole solo story and makes no network requests, so it runs inside a locked-down frame on a games site.

## Two devices, privately

**Same Wi-Fi.** `npm start` prints a second address such as `http://192.168.1.20:4517`. Open that address on both computers, host on one, and type the five-letter code on the other. Allow Node through the firewall if asked.

**Different homes.** Put both computers on the same private network with a tool such as Tailscale, then use the host computer's address on it, port 4517. Nothing becomes public.

Do not forward the port on your router. There are no accounts: anyone who can reach the server and has the code can take the second seat until your friend does. After that, only your two browsers can return to those seats. A ride is kept for 6 hours. `PORT`, `HOST` and `YBISOP_SAVES` change the defaults.

## Hosting

The `Dockerfile` builds the page and the room server into one image: port 4517, non-root, writes only to `/data`. It works under any path, because the page finds its server relative to its own address.

| Setting | Default | |
|---|---|---|
| `PORT`, `HOST` | 4517, 0.0.0.0 | Where it listens |
| `YBISOP_SAVES` | `/data` in the image | Saved rides, kept 6 hours |
| `TRUST_PROXY` | 1 in the image | Count tries by the last `X-Forwarded-For` address. Set it only behind your own proxy |
| `BASE_PATH` | empty | Only if the proxy forwards the path prefix instead of stripping it |
| `MAX_RIDES` | 60 | Rides running at once |

Health check: `GET /health`. Serve the page from an address ending in `/`.

## Publishing

A push or merge to `main` goes live at https://deep.playa-ai.org/games/your-bike-affair/ by itself. GitHub runs the tests, then moves the `live` branch, and the server fetches that. It waits while anyone is riding, and goes back to the last version if the new one is unwell. Work on a branch and open a pull request for anything that should not be public yet. To undo, revert on `main`. `/health` says which commit is running.

## Controls

**Phone or tablet:** left thumb moves, right thumb looks, and the buttons say what they do. Hold the phone sideways for the best view. The table below is for a keyboard or gamepad.

| Keyboard and mouse | Gamepad | |
|---|---|---|
| Q | Y | Become your bike, or your human |
| Hold Q | Hold Y | Offer to trade places with your friend |
| WASD or arrows | Left stick, triggers | Move, pedal, steer |
| Mouse | Right stick | Look. Click the picture to capture the mouse |
| Shift | Push further | Faster |
| E / F | A / X | Do the thing on screen / the other thing |
| Space | | Brake |
| T | B | Foot down: ends a shared ride at any time |
| L / B | LB / RB | Lamp / bell |
| K | Left stick click | Lock or unlock your own bike |
| X | D-pad down | Whistle for your bike |
| G / O | D-pad up / View | Meet here / where now? |
| V | | Off the record |
| C | Right stick click | Camera height |
| Y / N | A / B | Answer an offer |
| Esc | Menu | Pause, settings, looks |

At the bench, drag to brush, or hold E for the one-button version.

## Tests

    npm test                 # rules, whole-story runs, room server
    npm run test:phone       # an emulated phone and a computer on one ride, real multi-touch (run a build first)
    npm run test:browser     # two Chromium clients with real key presses (run a build first)
    npm run frametime high   # frame time on this machine
    npm run shots            # retakes the five review screenshots

The browser scripts need `npx playwright install chromium`, or `CHROME=/path/to/chrome`.

See `docs/TEST_REPORT.md` for what was and was not tested, `docs/BURNER_CODE.md` for how the Burner AI drafts shaped the rules, and `CREDITS.md` for assets.

## Layout

`sim/` is the whole game with no graphics; the server and the solo page both run it. `client/` draws it. `server/main.ts` is the room server. `tools/` rebuilds the people from MakeHuman data.

## Licence

MIT, see `LICENSE`. Fonts, libraries and the human base mesh keep their own licences, listed in `CREDITS.md` with copies in `docs/licenses/`.
