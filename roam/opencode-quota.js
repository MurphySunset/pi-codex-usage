// ../src/opencode-go/usage.ts
var OPENCODE_GO_USAGE_URL = "https://opencode.ai/inference/go/v1/usage";
var opencodeWindows = ["rolling", "weekly", "monthly"];
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function percentLeft(percent) {
  return typeof percent === "number" && Number.isFinite(percent) ? Math.min(100, Math.max(0, 100 - percent)) : null;
}
function resetAt(resetsAt) {
  if (typeof resetsAt !== "string") return null;
  const parsed = Date.parse(resetsAt);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1e3) : null;
}
function parseOpenCodeUsage(data, observedAt = Date.now()) {
  const usage = asObject(asObject(data)?.usage);
  if (!usage) throw new Error("OpenCode Go usage response has no usage");
  const windows = {};
  for (const name of opencodeWindows) {
    const meter = asObject(usage[name]);
    const left = percentLeft(meter?.percent);
    windows[name] = {
      leftPercent: left,
      resetAt: resetAt(meter?.resetsAt),
      limited: meter?.status === "rate-limited" || left === 0
    };
  }
  return { observedAt, windows };
}
export {
  OPENCODE_GO_USAGE_URL,
  opencodeWindows,
  parseOpenCodeUsage
};
