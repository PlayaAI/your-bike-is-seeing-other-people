# Test report, 23 December 2026

Everything below ran on one Linux cloud machine: 4 Xeon cores, no graphics card, Node 22, headless Chromium with a software renderer.

## Passed

- **Rules** (`npm test`): all four human/bike combinations; refused, ignored and accepted paired swaps; both switching on one tick; switching while mounted and during a shared ride; either rider stopping a ride; disconnect during service; locks; off the record; save and load.
- **Whole story, scripted players**: solo, solo with a locked bike, both locked, one locked and one wandering, one staying a bike, both pages burned. An earlier sweep of 168 runs (24 seeds, 7 styles) also all finished. Scripts that never stop to look take about 14 minutes. **The 20 to 25 minute target has not been timed with people.**
- **Dust**: after one storm the covered bike held 36% dust, the exposed one 96%. Badges appeared with about 90% of the bike still dusty. Holding one button reveals the badge in about a second.
- **Two browsers over localhost** (`npm run test:browser`): host, join by code, ride apart and back together, all combinations, refuse and accept a trade, shared ride ended by a mid-ride switch, reload into the same seat, connection cut during brushing and restored, same surface, weather and Barbara on both screens, pause and controls menus. Repeated with 160 ms of added delay.

- **A phone and a computer on one ride** (`npm run test:phone`): an emulated touch phone opens the invite link, pedals with one thumb while looking with the other, walks, runs, switches, offers and accepts trades, uses the tray and menu, brushes with a finger and uses quick service. Sideways and upright layouts are checked for overlaps and small buttons. This is Chromium pretending to be a phone, not a real one.
- **One-file solo build**: loads and starts in a sandboxed frame with every network request blocked and no page storage. The start of the story was checked there and on the Deep Playa games site, not the whole of it.
- **Hosting**: the two-browser test also passes behind a local proxy that strips a path prefix. Wrong-code limits per player and rides surviving a restart are tested. **The Docker image itself has not been built**, because there was no Docker daemon; its production layout was run by hand as a non-root user.

## Measured

- Frame time with **no GPU** (software rendering): low 648 ms at 922x518, high 1,897 ms at 1280x720. This is not playable and says nothing about a real graphics card. Game logic alone took 0.6 ms a step.
- Sound was checked as signal level only: every effect produces sound and nothing clips.

## Not tested

- Two real devices over the internet. The hosted game was checked with two emulated players (a computer and a phone) from one cloud machine: they joined by invite link and saw the same ride at about 135 ms. A person played two-player on a Mac and a phone over Wi-Fi on 23 December 2026 and reported that it worked; frame rate, phone model and how far they got were not recorded.
- A real GPU, so the 60 fps goal is unproven. On Auto quality the game lowers its own settings if frames run slow.
- On a real phone: measured frame rate, heat, and which browsers work.
- Safari, Firefox, and a physical gamepad.
- Nobody has listened to the sound or music.
- The sound-off run was not played as a full session. Every line of dialogue is subtitled and key sounds have captions.

## Fixed because a test caught it

- A ride was lost if the server stopped just as the last player left.
- Hosting a ride crashed the draw loop before the first snapshot arrived.
- One-button cleaning stopped short of revealing the badge.
- A covered Kevin could not be uncovered by a solo player, which blocked the story.
- Hands had no fingers. Juno's hug missed a moving bike. The storm front had no shape.

## Reference photographs

- **Opened:** Mark Fromson, *The Beam at Sunrise* and *Peaking at Robot Heart*.
- **Tried, not seen:** the three Wikimedia Commons photographs (art bike, bicycle crowd, 2016 dust storm). The site answered "too many requests".
- **Not tried:** the National Geographic and Burning Man gallery pages.

The sunrise shot was the weakest against its photograph: pale lavender and overlit, where the real one is deep amber with near-black figures. The dawn sky, light and exposure were regraded to match that mood, and the shot was retaken. The other four shots follow the brief's written directions only.

## Screenshots

`screenshots/greeting.jpg`, `rack.jpg`, `front.jpg`, `bench.jpg`, `sunrise.jpg` come from the running game with staged cameras and the HUD hidden. For `rack` the bike was placed at the rack, and for `bench` extra wipes were applied, to frame the moment. `screenshots/tests/` shows the normal play cameras from the two-browser test, 3D view only.
