# DAJÉ!

**Un po' di italiano, ogni giorno.** A small Italian-practice game you can play for 15 seconds or 15 minutes. No account, ads, subscription, server or tracking. It runs from ordinary static files and works offline.

**Play: https://flavr57.github.io/daje/**

- [Put it online](#1-put-it-online)
- [Install it on an iPhone](#2-install-it-on-an-iphone)
- [Check that it works offline](#3-check-that-it-works-offline)
- [Update it](#4-update-it)
- [Back up and move progress](#5-back-up-and-move-progress)
- [How play works](#6-how-play-works)
- [Test results](#7-test-results)
- [Known limitations](#8-known-limitations)
- Adding words and phrases: [docs/ADDING-CONTENT.md](docs/ADDING-CONTENT.md)

## 1. Put it online

The app needs an `https://` address before an iPhone can install it and use it offline. Either host below has a free plan that is enough. There is nothing to compile.

**Files the app needs:** `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `js/`, `content/`, `icons/`. The `docs/`, `tests/` and `tools/` folders are not used by the app.

### GitHub Pages

1. Create a repository on GitHub. On a free account, Pages needs it to be **public**, so anyone could see these files. Your progress is never in them.
2. Upload the *contents* of this folder, with `index.html` at the top level. macOS hides `.nojekyll` in Finder; press Cmd+Shift+. to show it.
3. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two, the address appears on that page. It looks like `https://YOUR-NAME.github.io/REPOSITORY/`.

### Cloudflare Pages

1. In the Cloudflare dashboard, create a Pages project and choose to upload files directly.
2. Drag this folder in and deploy. Your address ends in `.pages.dev`.

Keep the same address for good. Progress belongs to the address, so moving to another one starts from zero unless you restore a backup.

### Try it on this computer first

```bash
node tools/serve.mjs
```

Open the address it prints. This needs Node.js and works only while the command is running. Opening `index.html` by double-clicking does not work.

## 2. Install it on an iPhone

**Install before you start playing.** On iPhone, the Home Screen app and Safari keep separate progress.

1. Open your address in **Safari**.
2. Open the page menu beside the address, then tap **Share**. On some iPhones the Share button is directly on the toolbar.
3. Tap **View More** if you see it, scroll down, and tap **Add to Home Screen**.
4. Leave **Open as Web App** on and tap **Add**.
5. Open **DAJÉ!** from the Home Screen. It fills the screen with no Safari address bar. If you can see the address bar, you are in Safari: go back and use the icon.

Already played in Safari? Move that progress with [a backup](#5-back-up-and-move-progress).

On a computer, use it in a browser tab, or use the browser's own install option if it offers one.

## 3. Check that it works offline

1. Open DAJÉ! from the Home Screen once while online, and wait about ten seconds.
2. Close it fully (swipe it away in the app switcher).
3. Turn on Airplane Mode, and make sure Wi-Fi is off too.
4. Open it again and play a few challenges. Everything should work, and your XP should still be there after closing and reopening.

Spoken Italian uses the voices on your device. Speech recognition, which is off by default, may need a connection.

## 4. Update it

1. Change what you want.
2. Run this, which checks the content and gives the release a new version number:

```bash
node tools/build.mjs
```

3. Upload the changed files to the same place (`git add -A`, `git commit -m "Update"`, `git push`). **Always include `sw.js`**: it is how phones notice an update.
4. Next time the app opens online, it shows **Nuova versione pronta · Aggiorna**. Tap it. If you are in the middle of a game, it waits until you leave. Progress is kept.

## 5. Back up and move progress

Everything is stored on the device. Clearing website data, or removing the app, can erase it.

- **Export:** Impostazioni → Backup → **Salva file**. Or use **Copia testo** to copy it.
- **Restore:** on the other device, or in the Home Screen app, open the same screen and choose the file or paste the text. You see a summary before anything is replaced, and you can undo the last restore.

A restore *replaces* the progress on that device. It does not merge two devices.

## 6. How play works

- **Missed answers come back.** You see the right answer, then get the same challenge again after three others. It stays on the list until you answer without help. If you leave first, home shows **Da riprovare**, and those come first next time.
- **Longer-term review** brings items back over days and weeks as you learn them.
- **A day counts** toward your streak after 3 challenges.
- **You can stop at any moment.** Play saves after each answer, and each matched pair.
- Goals, rewards, sounds, hints, levels and the amount of English are all in Impostazioni.

XP values, ranks, daily goals and the number of challenges before a retry (`retryAfter`) are in `content/rewards.json`.

### What is included

488 items: A1 88, A2 175, B1 141, B2 45, C1 23, C2 16. **A1 to B1 is the useful core. B2 is an introduction, and C1 and C2 are small samples, not courses.**

## 7. Test results

Last run 31 December 2026. Everything below passed.

**Automated** (`node --test`, 18 tests; `node tests/browser/run.mjs`, needs Google Chrome):

| Area | What was checked |
|---|---|
| Modes | Every game type, answered both right and wrong |
| Retry | Missed answers return in all six exercise modes, also after a reload |
| Controls | Hint, reveal, skip, "I know this", placement |
| Data | Import, duplicates, export, restore, damaged files, undo, reset |
| Saving | Reloading in the middle of play |
| Offline | 28 challenges with the network off |
| Updates | New version offered and applied without losing progress |
| Layout | Six sizes from 320×568 to 1280×800, keyboard open, side insets, no text cut off in buttons |
| Larger text | Every item in each exercise it can appear in, at four phone sizes: all fit without scrolling |

**On screen, iPhone Duo simulator (iOS 27.3):** matching, building, typing with the keyboard, a missed answer returning, leaving and resuming, updating, folding and unfolding, Add to Home Screen, full-screen launch, offline start, play and saving after a forced close, and moving progress from Safari into the Home Screen app.

**Live address (GitHub Pages):** all app files match this folder; play, saving, and offline play after a reload work; no other site is contacted.

**Not tested:** a physical iPhone, how the Italian voice sounds, vibration, live speech recognition, and Cloudflare hosting.

## 8. Known limitations

- **The Italian was written by an AI and has not been reviewed by a native speaker.** Expect mostly standard, everyday Italian, but check anything that matters.
- "Dajé" is a stylised spelling. The usual Roman form is "daje", and device voices may say either oddly.
- Voice quality depends on the device. If there is no Italian voice, listening games say so.
- Speech recognition is off by default. When on, the browser may send audio to Apple or Google. It is often unavailable in Home Screen apps; speaking practice still works by comparing yourself with the answer.
- iPhones may not vibrate for web apps.
- No sync between devices. Use the app in one tab at a time, because two open tabs can overwrite each other.
- An answer given in the very last instant before the phone closes the app could be lost.
- Matching boards earn XP quickly. Lower `abbina` under `modeMultiplier` in `content/rewards.json` if you want a slower pace.
- Safari may offer to translate the page. Decline, or the Italian is translated away.
