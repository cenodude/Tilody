# Home lab

All of this is optional. You'll find it under **Settings > Home lab**.

| Service | What you get |
| --- | --- |
| Home Assistant | Lights, climate, media, sensors, locks, cameras, scenes and more |
| [CrossWatch](https://www.crosswatch.app) | Posters of what's playing, what you can continue and your watchlist |
| Tautulli | Who is watching what, and posters |
| Sonarr, Radarr | What's coming up, with posters |
| Seerr | Requests |
| SABnzbd, qBittorrent 5.2+ | Speed, queue, pause and resume |
| Uptime Kuma | Which services are down |

Chrome asks for permission for each address you add. Tilody only contacts the addresses you enter.

## Connecting Home Assistant

1. In Home Assistant, open your profile, go to **Security** and create a long-lived access token. Preferably do this with a separate account that isn't an admin.
2. In Tilody, go to **Settings > Home lab** and choose Home Assistant.
3. Enter the address and the token.
4. Choose **Add devices**.

Pick from the suggestions, or go by kind, by room or by one of your own dashboards. Click a device in the preview to change its size or put it in the bar.

## Connecting CrossWatch

[CrossWatch](https://www.crosswatch.app) keeps your media servers and trackers in sync, so Tilody can show all of them in one place. It only reads, it never changes anything.

1. Make sure you have CrossWatch 0.17.5 or newer.
2. Create a monitor token. That one can only read. In Docker:

   ```
   docker exec -it crosswatch cw auth token create --name Tilody --access monitor
   ```

   The token is shown once, so copy it now.
3. In Tilody, go to **Settings > Home lab** and choose CrossWatch. Enter the address, for example `http://192.168.1.10:8787`, and the token.
4. Press the pencil, choose **Add element** and pick what you want.

| Element | What it shows |
| --- | --- |
| Playing now, Continue watching, Watchlist | Rows of posters |
| Status | Whether CrossWatch is running. Turns red when it isn't |
| Last sync | How long ago the last sync was. Turns red when a sync failed |
| Connections | Whether all your services are connected, or which one isn't |
| Last watched | The last title CrossWatch passed on |

The last four are small. They start in the bar at the top. To move one to the bottom, drag it there or choose **Bottom** in its settings. Click one to see all your syncs.

Click the posters to open CrossWatch. A shortcut to CrossWatch also shows how many people are watching.

**No posters, only letters?** CrossWatch gets them from TMDb. Add a TMDb key in CrossWatch.

**Lists stay empty?** Check that CrossWatch has synced at least once. Playing now needs the Watcher.

**"This token may not see what you watch"?** Your CrossWatch is too old for this. Update it.

A monitor token sees all accounts in CrossWatch, so also those of other people at home. Does everyone have their own profile there? Then you can use a token of a managed user, which only shows that person's titles:

```
docker exec -it crosswatch cw auth token create --user USERNAME --name Tilody
```

Don't use an admin token. It works, but it can change everything in CrossWatch, and a browser is not the place for that.

## Good to know

- Addresses, tokens and keys are stored encrypted (AES-256) in this browser profile. The key is made on your computer and can't be exported. This keeps them out of the files Chrome writes as readable text. It doesn't protect you from someone who can use your browser or from malware on your computer. They are never synced or exported.
- Plain `http` is fine inside your own network. Over the internet, use `https`.
- Locks and alarms are view only, on purpose.
- Garage doors, gates and doors ask before they open or close.
- A tab in the background makes no requests.
