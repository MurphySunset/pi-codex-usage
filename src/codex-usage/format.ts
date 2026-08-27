import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { SPARK_MODEL_ID, windowNames, windows, type Theme, type UsageSnapshot } from "./domain";

function modelLabel(modelId: string | undefined): string {
	return modelId === SPARK_MODEL_ID ? "Cx Spark" : "Cx";
}

function formatWindowValue(theme: Theme, leftPercent: number | null, resetInSeconds: number | null): string {
	const reset = formatCountdown(resetInSeconds);
	if (leftPercent === null) return theme.fg("muted", reset ? `-- (${reset})` : "--");

	const color = leftPercent <= 25 ? "error" : leftPercent <= 50 ? "warning" : "success";
	const value = `${Math.round(leftPercent)}%${reset ? ` (${reset})` : ""}`;
	return theme.fg(color, value);
}

function formatCountdown(seconds: number | null): string | null {
	if (seconds === null || Number.isNaN(seconds)) return null;

	const total = Math.max(0, Math.round(seconds));
	const days = Math.floor(total / 86_400);
	const hours = Math.floor((total % 86_400) / 3_600);
	const minutes = Math.floor((total % 3_600) / 60);

	if (days) {
		const value = `${days}d${hours ? `${hours}h` : ""}${minutes ? `${minutes}m` : ""}`;
		return value;
	}
	if (hours) return `${hours}h${minutes}m`;
	return minutes ? `${minutes}m` : `${total % 60}s`;
}

export function formatStatus(ctx: ExtensionContext, usage: UsageSnapshot, modelId: string | undefined): string {
	const theme = ctx.ui.theme;
	const title = theme.fg(usage.isLimited ? "error" : "dim", modelLabel(modelId));
	const usageText = windowNames
		.map(name => `${theme.fg("dim", `${windows[name].label} `)}${formatWindowValue(theme, usage.leftPercent[name], usage.resetInSeconds[name])}`)
		.join(" ");
	return `${title} ${usageText}`;
}

export function unavailableStatus(ctx: ExtensionContext, modelId: string | undefined): string {
	return ctx.ui.theme.fg("warning", `${modelLabel(modelId)} unavailable`);
}
