# Installing Tilody

The easiest way is the [Chrome Web Store](https://chromewebstore.google.com/detail/tilody/icbbkddooinlfdeignfbnjlkidgfalji). That version updates by itself. In Edge, allow extensions from other stores when it asks.

Turn off any other new tab extension, only one can be active.

## Loading it yourself

1. Download the latest `tilody` zip from [Releases](https://github.com/cenodude/Tilody/releases).
2. Unzip it and put the `tilody` folder somewhere it can stay. Chrome loads it from there every time, so don't leave it in Downloads.
3. Open `chrome://extensions`. In Edge that's `edge://extensions`, in Brave `brave://extensions`.
4. Turn on **Developer mode** at the top right.
5. Choose **Load unpacked** and pick the `tilody` folder.

Open a new tab. Chrome may ask if you want to keep the change.

## Updating a version you loaded yourself

1. Replace the files in the same folder with the new ones.
2. Click the reload arrow on the Tilody card at `chrome://extensions`.

Your page stays as it was. A version you load yourself doesn't update on its own. Tilody also makes a restore point before a new version starts. You'll find it under **Settings > Data**.

## Switching to the store version

Chrome sees the store version as a separate extension, so your page doesn't move along by itself.

1. In your current version, go to **Settings > Data** and export. Tick the option for your own photos if you use them.
2. Install Tilody from the store and turn off the old one at `chrome://extensions`. Don't remove it yet.
3. Open a new tab and import the file under **Settings > Data**.
4. Connect Home Assistant and your other services again. Their keys are never in the file.
5. Everything there? Then you can remove the old one.

## Moving to another computer

Go to **Settings > Data** and export. Import that file on the other computer. Your own photos only go along if you tick that option. Keys for Home Assistant and other services are never in the file, so you connect those again.

## Coming from Infinity New Tab

Make a backup in Infinity, then import that file under **Settings > Data**. Tilody downloads your icons and looks for better ones where they're blurry.
