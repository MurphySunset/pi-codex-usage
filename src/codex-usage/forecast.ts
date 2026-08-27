import {
	windowNames,
	type UsageForecast,
	type UsageForecasts,
	type UsageSample,
	type UsageSnapshot,
	type WindowName,
} from "./domain";

const FORECAST_LOOKBACK_MS = 6 * 60 * 60 * 1_000;
const MIN_SAMPLE_COUNT = 3;
const MIN_SAMPLE_SPAN_MS = 10 * 60 * 1_000;
const RESET_TOLERANCE_MS = 5 * 60 * 1_000;
const MIN_RELIABLE_RATE_PERCENT_PER_HOUR = 0.05;

type Point = {
	observedAt: number;
	usedPercent: number;
	resetAt: number | null;
};

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function usedPercent(leftPercent: number | null): number | null {
	return isFiniteNumber(leftPercent) ? Math.min(100, Math.max(0, 100 - leftPercent)) : null;
}

function resetAtFor(usage: UsageSnapshot, name: WindowName, observedAt: number): number | null {
	const resetAt = usage.resetAt?.[name];
	if (isFiniteNumber(resetAt)) return resetAt * 1_000;

	const resetInSeconds = usage.resetInSeconds[name];
	return isFiniteNumber(resetInSeconds) ? observedAt + resetInSeconds * 1_000 : null;
}

function toPoint(sample: UsageSample, name: WindowName): Point | null {
	const used = usedPercent(sample.leftPercent[name]);
	if (!isFiniteNumber(sample.observedAt) || used === null) return null;

	const resetAt = sample.resetAt[name];
	return {
		observedAt: sample.observedAt,
		usedPercent: used,
		resetAt: isFiniteNumber(resetAt) ? resetAt * 1_000 : null,
	};
}

function sameReset(point: Point, currentResetAt: number | null): boolean {
	if (currentResetAt === null || point.resetAt === null) return true;
	return Math.abs(point.resetAt - currentResetAt) <= RESET_TOLERANCE_MS;
}

function linearRatePercentPerHour(points: Point[]): number | null {
	if (points.length < MIN_SAMPLE_COUNT) return null;

	const firstAt = points[0]?.observedAt;
	const lastAt = points.at(-1)?.observedAt;
	if (!isFiniteNumber(firstAt) || !isFiniteNumber(lastAt) || lastAt - firstAt < MIN_SAMPLE_SPAN_MS) return null;

	const origin = firstAt;
	const xValues = points.map(point => (point.observedAt - origin) / 3_600_000);
	const yValues = points.map(point => point.usedPercent);
	const meanX = xValues.reduce((sum, value) => sum + value, 0) / xValues.length;
	const meanY = yValues.reduce((sum, value) => sum + value, 0) / yValues.length;
	const numerator = xValues.reduce((sum, value, index) => sum + (value - meanX) * (yValues[index] - meanY), 0);
	const denominator = xValues.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
	if (denominator === 0) return null;

	const rate = numerator / denominator;
	return Number.isFinite(rate) ? rate : null;
}

function forecastWindow(
	name: WindowName,
	samples: readonly UsageSample[],
	usage: UsageSnapshot,
	now: number,
): UsageForecast {
	const observedAt = isFiniteNumber(usage.observedAt) ? usage.observedAt : now;
	const currentUsed = usedPercent(usage.leftPercent[name]);
	if (currentUsed === null) return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
	if (currentUsed >= 100) return { state: "exhaustion", etaInSeconds: 0, ratePercentPerHour: null };

	const currentResetAt = resetAtFor(usage, name, observedAt);
	const currentPoint: Point = { observedAt, usedPercent: currentUsed, resetAt: currentResetAt };
	const points = [...samples.map(sample => toPoint(sample, name)).filter((point): point is Point => point !== null), currentPoint]
		.sort((a, b) => a.observedAt - b.observedAt)
		.filter(point => point.observedAt <= now + 1_000 && point.observedAt >= now - FORECAST_LOOKBACK_MS)
		.filter(point => sameReset(point, currentResetAt));

	const firstPoint = points[0];
	const lastPoint = points.at(-1);
	if (
		points.length < MIN_SAMPLE_COUNT
		|| !firstPoint
		|| !lastPoint
		|| lastPoint.observedAt - firstPoint.observedAt < MIN_SAMPLE_SPAN_MS
	) {
		return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
	}

	const ratePercentPerHour = linearRatePercentPerHour(points);
	if (ratePercentPerHour === null) return { state: "warming", etaInSeconds: null, ratePercentPerHour: null };
	if (ratePercentPerHour <= MIN_RELIABLE_RATE_PERCENT_PER_HOUR) {
		return {
			state: currentResetAt === null ? "stable" : "after_reset",
			etaInSeconds: null,
			ratePercentPerHour: ratePercentPerHour > 0 ? ratePercentPerHour : null,
		};
	}

	const etaInSeconds = ((100 - currentUsed) / ratePercentPerHour) * 3_600;
	const secondsUntilReset = currentResetAt === null ? null : Math.max(0, (currentResetAt - now) / 1_000);
	if (secondsUntilReset === null) return { state: "unknown", etaInSeconds, ratePercentPerHour };
	if (etaInSeconds >= secondsUntilReset) {
		return { state: "after_reset", etaInSeconds, ratePercentPerHour };
	}
	return { state: "exhaustion", etaInSeconds, ratePercentPerHour };
}

export function calculateForecasts(
	samples: readonly UsageSample[],
	usage: UsageSnapshot,
	now = Date.now(),
): UsageForecasts {
	const forecasts: UsageForecasts = {};
	for (const name of windowNames) forecasts[name] = forecastWindow(name, samples, usage, now);
	return forecasts;
}
