import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

export type JsonObject = Record<string, unknown>;
export type WindowName = "5h" | "7d";
export type Theme = ExtensionContext["ui"]["theme"];


export type UsageWindow = {
	used_percent?: number | null;
	reset_after_seconds?: number | null;
	reset_at?: number | null;
};

export type RateLimitBucket = {
	allowed?: boolean;
	limit_reached?: boolean;
	primary_window?: UsageWindow | null;
	secondary_window?: UsageWindow | null;
};

export type UsageSnapshot = {
	leftPercent: Record<WindowName, number | null>;
	resetInSeconds: Record<WindowName, number | null>;
	isLimited: boolean;
	observedAt?: number;
	resetAt?: Record<WindowName, number | null>;
	accountId?: string;
};

export type UsageSample = {
	observedAt: number;
	leftPercent: Record<WindowName, number | null>;
	resetAt: Record<WindowName, number | null>;
};

export type UsageForecast = {
	state: "warming" | "stable" | "exhaustion" | "after_reset" | "unknown";
	etaInSeconds: number | null;
	ratePercentPerHour: number | null;
};

export type UsageForecasts = Partial<Record<WindowName, UsageForecast>>;

export const SPARK_MODEL_ID = "gpt-5.3-codex-spark";

export const windows = {
	"7d": { label: "7d:", field: "secondary_window" },
	"5h": { label: "5h:", field: "primary_window" },
} as const;

export const windowNames = Object.keys(windows) as WindowName[];

export function asObject(value: unknown): JsonObject | undefined {
	return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
