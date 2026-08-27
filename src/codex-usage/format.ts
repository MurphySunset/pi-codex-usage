import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	SPARK_MODEL_ID,
	windowNames,
	windows,
	type Theme,
	type UsageForecast,
	type UsageForecasts,
	type UsageSnapshot,
} from "./domain";

function modelLabel(modelId: string | undefined): string {
	return modelId === SPARK_MODEL_ID ? "Cx Spark" : "Cx";
}

function formatRateValue(ratePercentPerHour: number): string {
	const rounded = ratePercentPerHour < 1
		? Math.round(ratePercentPerHour * 10) / 10
		: Math.round(ratePercentPerHour);
	return String(rounded);
}

function formatRate(theme: Theme, forecast: UsageForecast | undefined): string {
	if (!forecast || forecast.state === "warming") return theme.fg("muted", "--");
	if (forecast.ratePercentPerHour === null) {
		return forecast.state === "exhaustion" ? theme.fg("error", "--") : theme.fg("dim", "~0%/h");
	}

	const color = forecast.state === "exhaustion" ? "error" : "dim";
	return theme.fg(color, `~${formatRateValue(forecast.ratePercentPerHour)}%/h`);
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

export function formatStatus(
	ctx: ExtensionContext,
	usage: UsageSnapshot,
	modelId: string | undefined,
	forecasts: UsageForecasts = {},
): string {
	const theme = ctx.ui.theme;
	const title = theme.fg(usage.isLimited ? "error" : "dim", modelLabel(modelId));
	const usageText = windowNames
		.map(name => `${theme.fg("dim", `${windows[name].label} `)}${formatWindowValue(theme, usage.leftPercent[name], usage.resetInSeconds[name])}`)
		.join(" ");
	const rateText = windowNames
		.map(name => `${theme.fg("dim", `${windows[name].label} `)}${formatRate(theme, forecasts[name])}`)
		.join(" ");
	return `${title} ${usageText}${theme.fg("dim", " / Rate/6h ")}${rateText}`;
}

export function unavailableStatus(ctx: ExtensionContext, modelId: string | undefined): string {
	return ctx.ui.theme.fg("warning", `${modelLabel(modelId)} unavailable`);
}
