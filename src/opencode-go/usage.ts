// OpenCode Go usage meters (https://opencode.ai/docs/console/go#usage): the rolling 5-hour window, the weekly limit
// and the monthly allowance, each as the share left and when it resets.

export const OPENCODE_GO_USAGE_URL = "https://opencode.ai/inference/go/v1/usage";

export const opencodeWindows = ["rolling", "weekly", "monthly"] as const;
export type OpenCodeWindow = typeof opencodeWindows[number];

export type OpenCodeWindowUsage = {
	leftPercent: number | null;
	resetAt: number | null;
	limited: boolean;
};

export type OpenCodeUsageSnapshot = {
	observedAt: number;
	windows: Record<OpenCodeWindow, OpenCodeWindowUsage>;
};

function asObject(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function percentLeft(percent: unknown): number | null {
	return typeof percent === "number" && Number.isFinite(percent)
		? Math.min(100, Math.max(0, 100 - percent))
		: null;
}

function resetAt(resetsAt: unknown): number | null {
	if (typeof resetsAt !== "string") return null;
	const parsed = Date.parse(resetsAt);
	return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : null;
}

export function parseOpenCodeUsage(data: unknown, observedAt = Date.now()): OpenCodeUsageSnapshot {
	const usage = asObject(asObject(data)?.usage);
	if (!usage) throw new Error("OpenCode Go usage response has no usage");
	const windows = {} as Record<OpenCodeWindow, OpenCodeWindowUsage>;
	for (const name of opencodeWindows) {
		const meter = asObject(usage[name]);
		const left = percentLeft(meter?.percent);
		windows[name] = {
			leftPercent: left,
			resetAt: resetAt(meter?.resetsAt),
			limited: meter?.status === "rate-limited" || left === 0,
		};
	}
	return { observedAt, windows };
}
