import { defineFacet } from "@earendil-works/pi-roam/v1";
import { createPortal, pageHold, useMe, useHeld, useAction, type Held } from "@earendil-works/pi-roam/v1/web";
import { IconButton, Tooltip, Popover } from "@earendil-works/elanor-react";
import { useEffect, useEffectEvent, useState } from "react";
import { OpencodeGoUsage, Usage } from "./contract.ts";

const fields = [] as const;
const windows = ["5h", "7d"] as const;
const opencodeWindows = ["rolling", "weekly", "monthly"] as const;
type Values<T> = Record<typeof windows[number], T>;
type OpenCodeWindow = typeof opencodeWindows[number];

const opencodeLabels: Record<OpenCodeWindow, { short: string; long: string }> = {
  rolling: { short: "5 h", long: "5 heures" },
  weekly: { short: "7 j", long: "7 jours" },
  monthly: { short: "1 mois", long: "1 mois" },
};

// PiMark's coral and gold.
function ink(value: number | null | undefined) {
  return value == null || value >= 66 ? "currentColor" : value < 33 ? "#e48a7a" : "#eab65d";
}

function when(ms: number, day = true) {
  return new Date(ms).toLocaleString("fr-FR", {
    weekday: day ? "short" : undefined, hour: "2-digit", minute: "2-digit"
  });
}

function whenReset(seconds: number | null | undefined, key: OpenCodeWindow) {
  if (seconds == null) return "—";
  const date = new Date(seconds * 1000);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString("fr-FR", key === "rolling" && today
    ? { hour: "2-digit", minute: "2-digit" }
    : { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

type Snapshot = {
  observedAt: number;
  error?: string;
  leftPercent: Values<number | null>;
  resetAt: Values<number | null>;
  forecast: Values<{ state: string; etaInSeconds: number | null }>;
};

type OpenCodeMeter = { leftPercent: number | null; resetAt: number | null; limited: boolean };
type OpenCodeSnapshot = {
  observedAt: number;
  error?: string;
  windows?: Partial<Record<OpenCodeWindow, OpenCodeMeter>>;
};

// Keep Roam's own footer, including its shortcuts, focus handling and badges.
// Mount only our buttons, before Inbox, also after a rail remount.
function RailUsage() {
  const me = useMe();
  const owner = me?.kind === "person" && me.owner;
  const [slot, setSlot] = useState<HTMLElement>();
  useEffect(() => {
    if (!owner) return;
    const mount = document.createElement("span");
    mount.style.display = "contents";
    function sync() {
      const foot = document.querySelector("[data-coding-rail-foot]");
      const anchor = foot?.querySelector("[data-coding-inbox-entry], [data-coding-things-switch], [data-coding-pi-settings]");
      if (!anchor || !foot) {
        mount.remove();
        setSlot(undefined);
        return;
      }
      let child = anchor;
      while (child.parentElement && child.parentElement !== foot) child = child.parentElement;
      if (mount.nextSibling !== child) foot.insertBefore(mount, child);
      setSlot(mount);
    }
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    sync();
    return () => { observer.disconnect(); mount.remove(); };
  }, [owner]);
  const codex = useHeld(Usage, owner && slot ? {} : undefined, fields);
  const opencode = useHeld(OpencodeGoUsage, owner && slot ? {} : undefined, fields);
  return owner && slot && (codex.kind === "ready" || opencode.kind === "ready")
    ? createPortal(<>
        {codex.kind === "ready" && <Gauge held={codex.held} />}
        {opencode.kind === "ready" && <OpencodeGauge held={opencode.held} />}
      </>, slot)
    : null;
}

function Gauge({ held }: { held: Held<typeof Usage, typeof fields> }) {
  const action = useAction(held);
  const [data, setData] = useState<Snapshot>();
  const refresh = useEffectEvent(async () => {
    if (action.pending || document.hidden) return;
    const result = await action.run(ctx => held.plain.refresh({}, ctx));
    setData(result.kind === "done" ? JSON.parse(result.value) : { error: "Quotas indisponibles." });
  });
  useEffect(() => {
    const update = () => void refresh();
    update();
    const timer = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const message = !data ? "Chargement…" : data.error;
  const left = (key: typeof windows[number]) => {
    const value = data?.leftPercent?.[key];
    return value == null ? "—" : Math.round(value) + " %";
  };
  const tip = message ?? "Haut : 5 h · " + left("5h") + " restants — Bas : 7 j · " + left("7d") + " restants";
  return <Popover.Root>
    <Tooltip.Root>
      <Tooltip.Trigger render={<Popover.Trigger render={<IconButton aria-label={"Quotas Codex · " + tip} density="compact" />} />}>
        <svg aria-hidden="true" width="18" height="18" viewBox="-2 -2 28 28" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
          {windows.map(key => {
            // Both tracks start at the left edge so their lengths compare directly.
            const d = key === "5h" ? "M2.82 9.55 A9.5 9.5 0 0 1 21.18 9.55"
              : "M2.82 14.45 A9.5 9.5 0 0 0 21.18 14.45";
            const remaining = data?.leftPercent?.[key];
            return <g key={key} stroke={ink(remaining)}>
              <path d={d} pathLength={100} opacity={remaining == null ? 0.5 : 0.22}
                strokeDasharray={remaining == null ? "3 16" : undefined} />
              {remaining != null && remaining > 0 &&
                <path d={d} pathLength={100} strokeDasharray={remaining + " 100"} />}
            </g>;
          })}
        </svg>
      </Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Positioner side="top">
        <Tooltip.Popup data-coding-tip="">
          {message || !data ? message : <span style={{ display: "grid", gap: 2, fontVariantNumeric: "tabular-nums" }}>
            {windows.map(key => {
              const reset = data.resetAt[key];
              const ms = reset == null ? null : reset * 1000;
              const showDay = key === "7d" || (ms != null && new Date(ms).toDateString() !== new Date().toDateString());
              return <span key={key} style={{ display: "grid", gridTemplateColumns: "2em 3.6em auto", gap: 6, textAlign: "left", whiteSpace: "nowrap" }}>
                <span>{key === "5h" ? "5 h" : "7 j"}</span>
                <span style={{ textAlign: "right" }}>{left(key)}</span>
                <span>↻ {ms == null ? "—" : when(ms, showDay)}</span>
              </span>;
            })}
          </span>}
        </Tooltip.Popup>
      </Tooltip.Positioner></Tooltip.Portal>
    </Tooltip.Root>
    <Popover.Portal><Popover.Positioner side="top" align="start" sideOffset={6}>
      <Popover.Popup aria-label="Quotas Codex">
        <div style={{ width: 248, padding: 12, display: "grid", gap: 14, fontSize: 14 }}>
          <strong>Codex · Quotas restants</strong>
          {message || !data ? message : windows.map(key => {
            const reset = data.resetAt[key];
            const forecast = data.forecast[key];
            return <div key={key} style={{ display: "grid", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                {key === "5h" ? "5 heures" : "7 jours"}<strong>{left(key)}</strong>
              </div>
              <div style={{ height: 4, borderRadius: 4, background: "var(--semantic-color-border-secondary)" }}>
                <div style={{ height: "100%", borderRadius: 4, background: ink(data.leftPercent[key]), width: (data.leftPercent[key] ?? 0) + "%" }} />
              </div>
              {reset && <small>Réinitialisation : {new Date(reset * 1000).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>}
              <small style={{ opacity: 0.72 }}>{forecast.state === "warming" ? "Prévision en cours…"
                : forecast.state === "exhaustion" && forecast.etaInSeconds != null ? (forecast.etaInSeconds === 0 ? "Quota épuisé" : "Épuisement estimé : " + when(data.observedAt + forecast.etaInSeconds * 1000))
                : forecast.state === "after_reset" ? "Quota suffisant au rythme actuel" : ""}</small>
            </div>;
          })}
        </div>
      </Popover.Popup>
    </Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}

const opencodeArcs: Record<OpenCodeWindow, string> = {
  rolling: "M5.28 5.28 A9.5 9.5 0 0 1 18.72 5.28",
  weekly: "M21.18 9.54 A9.5 9.5 0 0 1 14.46 21.18",
  monthly: "M9.54 21.18 A9.5 9.5 0 0 1 2.82 9.54",
};

function OpencodeGauge({ held }: { held: Held<typeof OpencodeGoUsage, typeof fields> }) {
  const action = useAction(held);
  const [data, setData] = useState<OpenCodeSnapshot>();
  const refresh = useEffectEvent(async () => {
    if (action.pending || document.hidden) return;
    const result = await action.run(ctx => held.plain.refresh({}, ctx));
    if (result.kind !== "done") {
      setData({ observedAt: Date.now(), error: "Quotas OpenCode Go indisponibles." });
      return;
    }
    try {
      setData(JSON.parse(result.value) as OpenCodeSnapshot);
    } catch {
      setData({ observedAt: Date.now(), error: "Réponse OpenCode Go illisible." });
    }
  });
  useEffect(() => {
    const update = () => void refresh();
    update();
    const timer = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const message = !data ? "Chargement…" : data.error;
  const meter = (key: OpenCodeWindow) => data?.windows?.[key];
  const left = (key: OpenCodeWindow) => {
    const value = meter(key)?.leftPercent;
    return value == null ? "—" : Math.round(value) + " %";
  };
  const tip = message ?? opencodeWindows
    .map(key => opencodeLabels[key].long + " : " + left(key) + " restants")
    .join(" · ");
  return <Popover.Root>
    <Tooltip.Root>
      <Tooltip.Trigger render={<Popover.Trigger render={<IconButton aria-label={"Quotas OpenCode Go · " + tip} density="compact" />} />}>
        <svg aria-hidden="true" width="18" height="18" viewBox="-2 -2 28 28" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
          {opencodeWindows.map(key => {
            const remaining = meter(key)?.leftPercent;
            return <g key={key} stroke={ink(remaining)}>
              <path d={opencodeArcs[key]} pathLength={100} opacity={remaining == null ? 0.5 : 0.22}
                strokeDasharray={remaining == null ? "3 16" : undefined} />
              {remaining != null && remaining > 0 &&
                <path d={opencodeArcs[key]} pathLength={100} strokeDasharray={remaining + " 100"} />}
            </g>;
          })}
        </svg>
      </Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Positioner side="top">
        <Tooltip.Popup data-coding-tip="">
          {message || !data ? message : <span style={{ display: "grid", gap: 2, fontVariantNumeric: "tabular-nums" }}>
            {opencodeWindows.map(key => <span key={key} style={{ display: "grid", gridTemplateColumns: "4.2em 3.6em auto", gap: 6, textAlign: "left", whiteSpace: "nowrap" }}>
              <span>{opencodeLabels[key].short}</span>
              <span style={{ textAlign: "right" }}>{left(key)}</span>
              <span>↻ {whenReset(meter(key)?.resetAt, key)}</span>
            </span>)}
          </span>}
        </Tooltip.Popup>
      </Tooltip.Positioner></Tooltip.Portal>
    </Tooltip.Root>
    <Popover.Portal><Popover.Positioner side="top" align="start" sideOffset={6}>
      <Popover.Popup aria-label="Quotas OpenCode Go">
        <div style={{ width: 260, padding: 12, display: "grid", gap: 14, fontSize: 14 }}>
          <strong>OpenCode Go · Quotas restants</strong>
          {message || !data ? message : opencodeWindows.map(key => {
            const current = meter(key);
            return <div key={key} style={{ display: "grid", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                {opencodeLabels[key].long}<strong style={{ color: current?.limited ? "#e48a7a" : undefined }}>{left(key)}</strong>
              </div>
              <div style={{ height: 4, borderRadius: 4, background: "var(--semantic-color-border-secondary)" }}>
                <div style={{ height: "100%", borderRadius: 4, background: ink(current?.leftPercent), width: (current?.leftPercent ?? 0) + "%" }} />
              </div>
              <small>{current?.limited ? "Quota atteint · " : ""}Réinitialisation : {whenReset(current?.resetAt, key)}</small>
            </div>;
          })}
        </div>
      </Popover.Popup>
    </Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}

export default defineFacet((_host, self) => pageHold(self, RailUsage));
