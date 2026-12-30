# Home lab

All of this is optional. You'll find it under **Settings > Home lab**.

| Service | What you get |
| --- | --- |
| Home Assistant | Lights, climate, media, sensors, locks, cameras, scenes and more |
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

## Good to know

- Tokens and keys are stored unencrypted in this browser profile. They are never synced or exported.
- Plain `http` is fine inside your own network. Over the internet, use `https`.
- Locks and alarms are view only, on purpose.
- Garage doors, gates and doors ask before they open or close.
- A tab in the background makes no requests.
