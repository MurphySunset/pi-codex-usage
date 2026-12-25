# pi-subscriptions-quota

![pi-subscriptions-quota screenshot](https://raw.githubusercontent.com/MurphySunset/pi-subscriptions-quota/main/assets/pi-codex-usage-screen.png)

Codex and OpenCode Go usage quotas in the Pi CLI footer and the Pi Roam sidebar.

## Install

### Pi CLI

```bash
pi install git:github.com/MurphySunset/pi-subscriptions-quota
```

### Pi Roam

```bash
pi-roam plugin install git:github.com/MurphySunset/pi-subscriptions-quota
```

Or paste `git:github.com/MurphySunset/pi-subscriptions-quota` into **Plugins → Add plugin**.
The sidebar gauges are for Roam owners only. Sign in to Codex in Pi CLI and to OpenCode Go as a
model provider in Pi Roam on the server as the user running Roam. See
[Roam setup and development](roam/README.md).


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

## Pi Roam sidebar

Two gauges sit in the coding sidebar footer, before Inbox:

- **Codex**: the remaining 5-hour and 7-day windows, their reset times and consumption forecasts.
- **OpenCode Go**: the remaining rolling 5-hour, weekly and monthly allowances of the OpenCode Go model
  provider configured in Pi Roam, with each reset time. The key stays in Pi Roam's Secrets vault and is
  resolved on the server for each usage request.
