# Customising

Press the pencil at the top right, or **E**. Tap an element and a panel opens with four tabs: Content, Look, Rules and Tap.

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
| `x \| round(1)` | Rounded to one decimal |
| `a if b else c` | One or the other |

You can use `+ - * /`, comparisons, `and`, `or` and `not`. Rules use the same formulas, without the braces.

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
