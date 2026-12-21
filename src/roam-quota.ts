import { getUsage } from "./codex-usage/usage";
import { calculateForecasts } from "./codex-usage/forecast";
import type { UsageSample } from "./codex-usage/domain";

let account: string | undefined;
let samples: UsageSample[] = [];

export async function readUsage(): Promise<string> {
  try {
    const usage = await getUsage(undefined);
    const { accountId, observedAt, leftPercent, resetAt } = usage;
    if (account !== accountId) samples = [];
    account = accountId;
    samples = samples.filter(s => s.observedAt > Date.now() - 21600000);
    if (observedAt && resetAt) samples.push({ observedAt, leftPercent, resetAt });
    return JSON.stringify({ observedAt, leftPercent, resetAt, forecast: calculateForecasts(samples, usage) });
  } catch (error) {
    return JSON.stringify({ error: /OAuth|401/.test(String(error))
      ? "Reconnecte Codex dans Pi CLI."
      : "Quotas indisponibles. Nouvel essai dans une minute." });
  }
}
