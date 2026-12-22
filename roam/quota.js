// ../src/codex-usage/domain.ts
var SPARK_MODEL_ID = "gpt-5.3-codex-spark";
var windows = {
  "7d": { label: "7d:", field: "secondary_window" },
  "5h": { label: "5h:", field: "primary_window" }
};
var windowNames = Object.keys(windows);
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}

// ../src/codex-usage/preferences.ts
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
var agentDir = process.env.PI_CODING_AGENT_DIR?.trim() || path.join(os.homedir(), ".pi", "agent");
var AUTH_FILE = path.join(agentDir, "auth.json");
var USAGE_HISTORY_FILE = path.join(agentDir, "codex-usage-history.json");
async function readJsonObject(file) {
  try {
    return asObject(JSON.parse(await fs.readFile(file, "utf8"))) ?? {};
  } catch (error) {
    if (asObject(error)?.code === "ENOENT") return {};
    throw error;
  }
}

// ../src/codex-usage/usage.ts
var USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
var SPARK_LIMIT_NAME = "GPT-5.3-Codex-Spark";
var MISSING_AUTH_ERROR = "Missing openai-codex OAuth access/accountId";
async function loadAuthCredentials() {
  const auth = await readJsonObject(AUTH_FILE);
  const entry = asObject(auth["openai-codex"]);
  const accessToken = entry?.type === "oauth" && typeof entry.access === "string" ? entry.access.trim() : void 0;
  const rawAccountId = entry?.accountId ?? entry?.account_id;
  const accountId = typeof rawAccountId === "string" ? rawAccountId.trim() : void 0;
  if (!accessToken || !accountId) throw new Error(`${MISSING_AUTH_ERROR} in ${AUTH_FILE}`);
  return { accessToken, accountId };
}
async function requestUsage() {
  const { accessToken, accountId } = await loadAuthCredentials();
  const response = await fetch(USAGE_URL, {
    signal: AbortSignal.timeout(15e3),
    headers: {
      accept: "*/*",
      authorization: `Bearer ${accessToken}`,
      "chatgpt-account-id": accountId
    }
  });
  if (!response.ok) throw new Error(`Codex usage request failed (${response.status}) for ${USAGE_URL}`);
  return { data: await response.json(), accountId, observedAt: Date.now() };
}
function toPercentLeft(used) {
  return typeof used === "number" && !Number.isNaN(used) ? Math.min(100, Math.max(0, 100 - used)) : null;
}
function resetAtSeconds(window, observedAt) {
  if (typeof window?.reset_at === "number" && !Number.isNaN(window.reset_at)) {
    return window.reset_at > 1e11 ? window.reset_at / 1e3 : window.reset_at;
  }
  if (typeof window?.reset_after_seconds === "number" && !Number.isNaN(window.reset_after_seconds)) {
    return observedAt / 1e3 + window.reset_after_seconds;
  }
  return null;
}
function resetSeconds(window, observedAt) {
  const resetAt = resetAtSeconds(window, observedAt);
  return resetAt === null ? null : Math.max(0, resetAt - observedAt / 1e3);
}
function rateLimitBucket(value) {
  const record = asObject(value);
  return record && ("primary_window" in record || "secondary_window" in record || "limit_reached" in record || "allowed" in record) ? record : null;
}
function selectedBucket(data, modelId) {
  if (modelId !== SPARK_MODEL_ID) return rateLimitBucket(data.rate_limit);
  const additionalLimits = Array.isArray(data.additional_rate_limits) ? data.additional_rate_limits : Object.values(asObject(data.additional_rate_limits) ?? {});
  for (const value of additionalLimits) {
    const record = asObject(value);
    const bucket = record?.limit_name === SPARK_LIMIT_NAME && rateLimitBucket(record.rate_limit);
    if (bucket) return bucket;
  }
  return null;
}
async function getUsage(modelId) {
  const request = await requestUsage();
  const bucket = selectedBucket(request.data, modelId);
  const snapshot = {
    leftPercent: { "5h": null, "7d": null },
    resetInSeconds: { "5h": null, "7d": null },
    resetAt: { "5h": null, "7d": null },
    observedAt: request.observedAt,
    accountId: request.accountId,
    isLimited: bucket?.limit_reached === true || bucket?.allowed === false
  };
  for (const name of windowNames) {
    const window = bucket?.[windows[name].field];
    snapshot.leftPercent[name] = toPercentLeft(window?.used_percent);
    snapshot.resetInSeconds[name] = resetSeconds(window, request.observedAt);
    snapshot.resetAt[name] = resetAtSeconds(window, request.observedAt);
  }
  return snapshot;
}

// ../src/codex-usage/forecast.ts
var FORECAST_LOOKBACK_MS = 6 * 60 * 60 * 1e3;
var MIN_SAMPLE_COUNT = 3;
var MIN_SAMPLE_SPAN_MS = 10 * 60 * 1e3;
var RESET_TOLERANCE_MS = 5 * 60 * 1e3;
var MIN_RELIABLE_RATE_PERCENT_PER_HOUR = 0.05;
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function usedPercent(leftPercent) {
  return isFiniteNumber(leftPercent) ? Math.min(100, Math.max(0, 100 - leftPercent)) : null;
}
function resetAtFor(usage, name, observedAt) {
  const resetAt = usage.resetAt?.[name];
  if (isFiniteNumber(resetAt)) return resetAt * 1e3;
  const resetInSeconds = usage.resetInSeconds[name];
  return isFiniteNumber(resetInSeconds) ? observedAt + resetInSeconds * 1e3 : null;
}
function toPoint(sample, name) {
  const used = usedPercent(sample.leftPercent[name]);
  if (!isFiniteNumber(sample.observedAt) || used === null) return null;
  const resetAt = sample.resetAt[name];
  return {
    observedAt: sample.observedAt,
    usedPercent: used,
    resetAt: isFiniteNumber(resetAt) ? resetAt * 1e3 : null
  };
}
function sameReset(point, currentResetAt) {
  if (currentResetAt === null || point.resetAt === null) return true;
  return Math.abs(point.resetAt - currentResetAt) <= RESET_TOLERANCE_MS;
}
function linearRatePercentPerHour(points) {
  if (points.length < MIN_SAMPLE_COUNT) return null;
  const firstAt = points[0]?.observedAt;
  const lastAt = points.at(-1)?.observedAt;
  if (!isFiniteNumber(firstAt) || !isFiniteNumber(lastAt) || lastAt - firstAt < MIN_SAMPLE_SPAN_MS) return null;
  const origin = firstAt;
  const xValues = points.map((point) => (point.observedAt - origin) / 36e5);
  const yValues = points.map((point) => point.usedPercent);
  const meanX = xValues.reduce((sum, value) => sum + value, 0) / xValues.length;
  const meanY = yValues.reduce((sum, value) => sum + value, 0) / yValues.length;
  const numerator = xValues.reduce((sum, value, index) => sum + (value - meanX) * (yValues[index] - meanY), 0);
  const denominator = xValues.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  if (denominator === 0) return null;
  const rate = numerator / denominator;
  return Number.isFinite(rate) ? rate : null;
}
function forecastWindow(name, samples2, usage, now) {
  const observedAt = isFiniteNumber(usage.observedAt) ? usage.observedAt : now;
  const currentUsed = usedPercent(usage.leftPercent[name]);
  if (currentUsed === null) return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
  if (currentUsed >= 100) return { state: "exhaustion", etaInSeconds: 0, ratePercentPerHour: null };
  const currentResetAt = resetAtFor(usage, name, observedAt);
  const currentPoint = { observedAt, usedPercent: currentUsed, resetAt: currentResetAt };
  const points = [...samples2.map((sample) => toPoint(sample, name)).filter((point) => point !== null), currentPoint].sort((a, b) => a.observedAt - b.observedAt).filter((point) => point.observedAt <= now + 1e3 && point.observedAt >= now - FORECAST_LOOKBACK_MS).filter((point) => sameReset(point, currentResetAt));
  const firstPoint = points[0];
  const lastPoint = points.at(-1);
  if (points.length < MIN_SAMPLE_COUNT || !firstPoint || !lastPoint || lastPoint.observedAt - firstPoint.observedAt < MIN_SAMPLE_SPAN_MS) {
    return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
  }
  const ratePercentPerHour = linearRatePercentPerHour(points);
  if (ratePercentPerHour === null) return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
  if (ratePercentPerHour <= MIN_RELIABLE_RATE_PERCENT_PER_HOUR) {
    return {
      state: currentResetAt === null ? "stable" : "after_reset",
      etaInSeconds: null,
      ratePercentPerHour: ratePercentPerHour > 0 ? ratePercentPerHour : null
    };
  }
  const etaInSeconds = (100 - currentUsed) / ratePercentPerHour * 3600;
  const secondsUntilReset = currentResetAt === null ? null : Math.max(0, (currentResetAt - now) / 1e3);
  if (secondsUntilReset === null) return { state: "unknown", etaInSeconds, ratePercentPerHour };
  if (etaInSeconds >= secondsUntilReset) {
    return { state: "after_reset", etaInSeconds, ratePercentPerHour };
  }
  return { state: "exhaustion", etaInSeconds, ratePercentPerHour };
}
function calculateForecasts(samples2, usage, now = Date.now()) {
  const forecasts = {};
  for (const name of windowNames) forecasts[name] = forecastWindow(name, samples2, usage, now);
  return forecasts;
}

// ../src/roam-quota.ts
var account;
var samples = [];
async function readUsage() {
  try {
    const usage = await getUsage(void 0);
    const { accountId, observedAt, leftPercent, resetAt } = usage;
    if (account !== accountId) samples = [];
    account = accountId;
    samples = samples.filter((s) => s.observedAt > Date.now() - 216e5);
    if (observedAt && resetAt) samples.push({ observedAt, leftPercent, resetAt });
    return JSON.stringify({ observedAt, leftPercent, resetAt, forecast: calculateForecasts(samples, usage) });
  } catch (error) {
    return JSON.stringify({ error: /OAuth|401/.test(String(error)) ? "Reconnecte Codex dans Pi CLI." : "Quotas indisponibles. Nouvel essai dans une minute." });
  }
}
export {
  readUsage
};
