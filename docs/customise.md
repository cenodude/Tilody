# Customising

Press the pencil at the top right, or **E**. Tap an element and a panel opens with four tabs: Content, Look, Rules and Tap.


## Pages

Every page keeps its own elements. Clear page 1 and page 2 stays the way it is.

- **To another page:** drag an element to the edge of the screen and wait a moment, or right-click it and choose **Move to**.
- **A new page:** drag past the last page, or choose **Move to > New page**.
- **Close the gaps:** go to **Settings > Layout** and click **Fill**. Everything in that space moves up once.
- **The old way:** turn off **Keep pages as they are** in the same place. Then everything flows on from page to page.

On a smaller screen a full page can be split in two. Your pages aren't changed by that.

## Keys

| Key | Does |
| --- | --- |
| `E` | Start or stop editing |
| `/` | Search |
| `N` | Add a shortcut |
| `Ctrl` `Z` | Undo |
| `1` – `9` | Go to a space |
| `←` `→` | Other page |
| `Alt` `←` `→` | Move an icon |
| `Delete` | Delete |

Hold `Alt` while dragging in free placing to switch off the guide lines.

## Live values in text

Put a formula between double braces:

```
{{ states("sensor.grid_power") | round }} W
{{ on("light.kitchen", "light.hall") }} lights on
{{ "Home" if state == "home" else "Away" }}
```

| Write | Get |
| --- | --- |
| `state` | State of this device |
| `states("sensor.x")` | State of another device |
| `attr("battery")` | Attribute of this device |
| `on("light.a", "light.b")` | How many of these are on |
| `sum("sensor.a", "sensor.b")` | Added up |
| `crosswatch("last_sync")` | A value from CrossWatch, see below |
| `x \| round(1)` | Rounded to one decimal |
| `a if b else c` | One or the other |

You can use `+ - * /`, comparisons, `and`, `or` and `not`. Rules use the same formulas, without the braces.

Values you can use from [CrossWatch](home-lab.md#connecting-crosswatch):

| Name | What it is |
| --- | --- |
| `state`, `online` | "Running" or "Offline", and the same as true or false for rules |
| `last_sync`, `sync_minutes` | "5 min ago", and the same as a number |
| `sync_status`, `sync_failed` | "OK" or "Failed", and how many syncs failed |
| `sync_changes` | What the last sync changed |
| `connections`, `disconnected` | Which services aren't connected, and how many |
| `last_watched`, `last_watched_by` | The last title, and who watched it |
| `watching` | How many people are watching now |

For example, a rule that makes a pill orange when nothing has synced for a day: `crosswatch("sync_minutes") > 1440`.

## Code

Behind the **Code** button are the same settings as text. Both stay in step, and a mistake never overwrites the last good version.

```yaml
type: pill
entity: person.sam
text: "{{ state }}"
style:
  radius: 24
rules:
  - if: state == "home"
    border: "#35c98a"
  - if: state != "home"
    opacity: 60%
tap: details
```

`css:` adds your own CSS to one element. It can't load anything from outside, and JavaScript isn't possible.

**Copy to share** leaves out addresses inside your home network. Names of devices stay in, so check those before you post it somewhere.
