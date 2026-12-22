# pi-codex-usage

![pi-codex-usage screenshot](https://raw.githubusercontent.com/calesennett/pi-codex-usage/main/assets/pi-codex-usage-screen.png)

Codex usage windows in the Pi CLI footer and Pi Roam sidebar.

## Install

### Pi CLI

```bash
pi install git:github.com/MurphySunset/pi-codex-usage
```

### Pi Roam

```bash
pi-roam plugin install git:github.com/MurphySunset/pi-codex-usage
```

Or paste `git:github.com/MurphySunset/pi-codex-usage` into **Plugins → Add plugin**.
The sidebar is for Roam owners only. Sign in to Codex in Pi CLI on the server
as the user running Roam. See [Roam setup and development](roam/README.md).


## Pi CLI display

When the extension is present, it automatically displays the remaining Codex 7-day and 5-hour usage in the footer:

```text
Cx 7d: 100% (7d) 5h: 100% (5h0m)
```

The percentage and countdown for each window share the same status color.

After a short calibration period, the extension also displays the recent account-wide consumption rate:

```text
Cx 7d: 58% (1d3h5m) 5h: 73% (3h5m) / Rate/6h 7d: ~3%/h 5h: ~10%/h
```

The rates are percentage points consumed per hour, calculated from the last six hours of observations. A rate that would exhaust a window before its reset is shown with the `error` theme color. Rates are not shown until enough observations are available; history is stored locally.
