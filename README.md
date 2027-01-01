<p align="center"><img src="docs/images/icon.png" width="96" alt="Tilody icon"></p>

<h1 align="center">Tilody</h1>

<p align="center">A new tab page for Chrome with your shortcuts, folders, Home Assistant devices and CrossWatch.</p>

<p align="center">
  <a href="docs/install.md">Install</a> ·
  <a href="docs/home-lab.md">Home lab</a> ·
  <a href="#crosswatch">CrossWatch</a> ·
  <a href="docs/customise.md">Customise</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="PRIVACY.md">Privacy</a>
</p>

![Tilody with people, solar and lights in the bar, a TV widget, light switches and app icons](docs/images/home.webp)

Tilody started as my own take on Infinity New Tab: my shortcuts, my icons, no clutter. Then Home Assistant came in, and it kept growing from there.

You can use it as a plain page with shortcuts. If you run Home Assistant, Sonarr or something similar at home, it does a lot more.

**[Get it from the Chrome Web Store](https://chromewebstore.google.com/detail/tilody/icbbkddooinlfdeignfbnjlkidgfalji)**

## Moving things around

Everything stays locked until you press the pencil. After that you can drag, resize and restyle whatever you see, and drop things into the bar next to the clock. Made a mess? Cancel puts it all back.

![Dragging a weather widget into the bar, moving an icon, deleting one and bringing it back](docs/images/moving.gif)

Tap an element while editing to change its text, colours and what a tap does. You can also add rules, like "turn red when the battery is below 15%".

![Edit mode with the settings panel open for one element](docs/images/edit.webp)

## Home Assistant

Connect it once and pick your devices from real widgets, sorted by kind and by room. The preview on the right shows what you'll get before you add anything.

![Choosing Home Assistant devices from a gallery of widgets with a live preview](docs/images/gallery.webp)

- Changes come in live. Switch a lamp at the wall and the tile follows.
- Already have a dashboard? Tilody can copy its names, headings and icons into a new space.
- Locks and alarms are view only. Garage doors and gates ask before they move.

## Films, series and downloads

Tilody also talks to Tautulli, SABnzbd, qBittorrent, Seerr, Sonarr, Radarr and Uptime Kuma. That gives you posters of what's coming up, what's playing on Plex, download speeds and which services are down.

![Posters of upcoming films next to a TV widget](docs/images/posters.webp)

## CrossWatch

[CrossWatch](https://www.crosswatch.app) is my other project ([source](https://github.com/cenodude/CrossWatch)). It keeps your media servers and trackers in sync. Connect it to Tilody and everything you've linked there shows up on your new tab page:

- **Playing now**, **Continue watching** and your **Watchlist** as rows of posters.
- Small pills for the top or bottom bar: whether CrossWatch is running, when it last synced, which service isn't connected and what you watched last.

Tilody only reads from CrossWatch, it never changes anything.

### Create a token

You need CrossWatch 0.17.5 or newer. Tilody signs in with a monitor token, which can look but not change anything.

1. Run this on the machine where CrossWatch runs in Docker. Is your container called something else? Then change the first `crosswatch`.

   ```bash
   docker exec -it crosswatch cw auth token create --name Tilody --access monitor
   ```

2. Copy the token right away, it's only shown once.
3. In Tilody, go to **Settings > Home lab** and choose **CrossWatch**.
4. Enter the address, for example `http://192.168.1.10:8787`, and paste the token.
5. Press the pencil, choose **Add element** and pick what you want to see.

A monitor token sees every account in CrossWatch, so also what others at home are watching. Empty lists or missing posters? The [home lab guide](docs/home-lab.md#connecting-crosswatch) has the answers.

## Styles

There are five to start from: Glass, Night, Clear, Bold and Paper. Change one until you like it and save it as your own. The eleven backgrounds are included, or you can use your own photos.

![The same page in all five styles](docs/images/styles.webp)

## Also in there

- Spaces, so work and home each get their own page.
- Folders, search, weather, tasks, notes and a focus timer.
- Import from Infinity New Tab, your bookmarks or your open tabs.
- Export, import and restore points.
- Swiping and dragging on a touchscreen.
- English and Dutch.

## Install

**[Get Tilody from the Chrome Web Store](https://chromewebstore.google.com/detail/tilody/icbbkddooinlfdeignfbnjlkidgfalji)**, then open a new tab. If your browser asks whether you want to keep the change, say yes. It also works in Edge and Brave, and updates by itself.

Still see your old new tab page? Turn off other new tab extensions, only one can be active.

### Without the store

You can also load it yourself in developer mode, in Chrome 120 or newer, Edge or Brave.

1. **Download** the latest `tilody` zip from [Releases](https://github.com/cenodude/Tilody/releases). Take the one without `store` in the name.
2. **Unzip it** and put the `tilody` folder somewhere it can stay. The browser loads it from there every time, so not in Downloads.
3. **Open the extensions page:** `chrome://extensions`, `edge://extensions` or `brave://extensions`.
4. **Turn on Developer mode** with the switch at the top right.
5. **Click Load unpacked** and pick the `tilody` folder, the one with `manifest.json` in it.
6. **Open a new tab.** If your browser asks whether you want to keep the change, say yes.

**Updating:** replace the files in that same folder and click the reload arrow on the Tilody card. Your page stays as it was. This version doesn't update itself, the one from the store does.

There's more in the [install guide](docs/install.md), such as switching to the store version or moving to another computer.

## Your data

Everything lives in your own browser. There's no server, no account and no tracking. Keys for Home Assistant and the rest stay on that computer and are never synced or exported. They're stored encrypted, but someone who can use your browser can use the connections too, so pick a token from an account without admin rights.

If you want the same page on more computers, sign in with Google under Settings > Data. It syncs through a hidden folder in your own Google Drive and stays off until you turn it on. More in the [privacy policy](PRIVACY.md).

## Building it yourself

There's no build step or framework. Load the `extension` folder straight into Chrome and reload after a change.

```bash
node --test "tests/*.test.js"       # checks the formulas and the code view
python3 scripts/build.py  # makes the zips in dist/
```

Found a bug or missing something? [Open an issue](https://github.com/cenodude/Tilody/issues).

## Disclaimer

Tilody is an independent project. It isn't part of Home Assistant, Plex, Google or any other service it connects to, and their names and logos belong to them.

You use it as it is, without any warranty. Don't rely on it for your safety: check locks and alarms in their own app.

## Licence

[AGPL-3.0](LICENSE). Icons, fonts and other people's work are listed in [CREDITS.md](CREDITS.md).
