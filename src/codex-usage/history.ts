import { promises as fs } from "node:fs";
import path from "node:path";
import { asObject, windowNames, type UsageSample, type UsageSnapshot, type WindowName } from "./domain";
import { USAGE_HISTORY_FILE, readJsonObject } from "./preferences";

const HISTORY_VERSION = 1;
const PERSIST_INTERVAL_MS = 5 * 60 * 1_000;
const MAX_SAMPLE_AGE_MS = 8 * 24 * 60 * 60 * 1_000;
const MAX_SAMPLES_PER_SCOPE = 4_096;
const RESET_TOLERANCE_SECONDS = 5 * 60;

type HistoryDocument = {
	version: number;
	scopes: Record<string, UsageSample[]>;
};

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function emptyWindowMap(): Record<WindowName, number | null> {
	return { "5h": null, "7d": null };
}

function parseWindowMap(value: unknown): Record<WindowName, number | null> {
	const record = asObject(value);
	const result = emptyWindowMap();
	for (const name of windowNames) {
		result[name] = isFiniteNumber(record?.[name]) ? record[name] as number : null;
	}
	return result;
}

function parseSample(value: unknown): UsageSample | null {
	const record = asObject(value);
	if (!isFiniteNumber(record?.observedAt)) return null;
	return {
		observedAt: record.observedAt,
		leftPercent: parseWindowMap(record.leftPercent),
		resetAt: parseWindowMap(record.resetAt),
	};
}

async function loadHistory(): Promise<Map<string, UsageSample[]>> {
	const result = new Map<string, UsageSample[]>();
	try {
		const document = await readJsonObject(USAGE_HISTORY_FILE);
		const scopes = asObject(document.scopes);
		if (!scopes) return result;

		for (const [scope, rawSamples] of Object.entries(scopes)) {
			if (!Array.isArray(rawSamples)) continue;
			const samples = rawSamples
				.map(parseSample)
				.filter((sample): sample is UsageSample => sample !== null)
				.sort((a, b) => a.observedAt - b.observedAt);
			if (samples.length) result.set(scope, samples);
		}
	} catch {
		// Forecasts are best-effort. A corrupt or unreadable history must not hide usage.
	}
	return result;
}

async function saveHistory(scopes: Map<string, UsageSample[]>): Promise<void> {
	const document: HistoryDocument = {
		version: HISTORY_VERSION,
		scopes: Object.fromEntries(scopes),
	};
	await fs.mkdir(path.dirname(USAGE_HISTORY_FILE), { recursive: true });
	await fs.writeFile(USAGE_HISTORY_FILE, `${JSON.stringify(document)}\n`, "utf8");
}

function sampleFromUsage(usage: UsageSnapshot): UsageSample {
	const observedAt = isFiniteNumber(usage.observedAt) ? usage.observedAt : Date.now();
	const leftPercent = emptyWindowMap();
	const resetAt = emptyWindowMap();

	for (const name of windowNames) {
		const left = usage.leftPercent[name];
		leftPercent[name] = isFiniteNumber(left) ? Math.min(100, Math.max(0, left)) : null;

		const absoluteReset = usage.resetAt?.[name];
		if (isFiniteNumber(absoluteReset)) {
			resetAt[name] = absoluteReset;
			continue;
		}

		const resetInSeconds = usage.resetInSeconds[name];
		resetAt[name] = isFiniteNumber(resetInSeconds) ? observedAt / 1_000 + resetInSeconds : null;
	}
	return { observedAt, leftPercent, resetAt };
}

function sampleChanged(previous: UsageSample, current: UsageSample): boolean {
	return windowNames.some(name => {
		if (previous.leftPercent[name] !== current.leftPercent[name]) return true;
		const previousReset = previous.resetAt[name];
		const currentReset = current.resetAt[name];
		if (previousReset === null || currentReset === null) return previousReset !== currentReset;
		return Math.abs(previousReset - currentReset) > RESET_TOLERANCE_SECONDS;
	});
}

function pruneSamples(samples: UsageSample[], now: number): void {
	const cutoff = now - MAX_SAMPLE_AGE_MS;
	const recent = samples.filter(sample => sample.observedAt >= cutoff);
	samples.splice(0, samples.length, ...recent.slice(-MAX_SAMPLES_PER_SCOPE));
}

export class UsageHistoryStore {
	private readonly samplesByScope = new Map<string, UsageSample[]>();
	private loaded = false;
	private writeQueue: Promise<void> = Promise.resolve();

	private async ensureLoaded(): Promise<void> {
		if (this.loaded) return;
		this.loaded = true;
		for (const [scope, samples] of await loadHistory()) this.samplesByScope.set(scope, samples);
	}

	private enqueueSave(): Promise<void> {
		const write = this.writeQueue.then(() => saveHistory(this.samplesByScope));
		this.writeQueue = write.catch(() => undefined);
		return write;
	}

	public async record(scope: string, usage: UsageSnapshot): Promise<readonly UsageSample[]> {
		await this.ensureLoaded();
		const sample = sampleFromUsage(usage);
		const samples = this.samplesByScope.get(scope) ?? [];
		const previous = samples.at(-1);
		const shouldPersist = previous === undefined
			|| sampleChanged(previous, sample)
			|| sample.observedAt - previous.observedAt >= PERSIST_INTERVAL_MS;

		if (!previous || sample.observedAt > previous.observedAt) samples.push(sample);
		else if (sample.observedAt === previous.observedAt) samples[samples.length - 1] = sample;
		else samples.push(sample);
		samples.sort((a, b) => a.observedAt - b.observedAt);
		pruneSamples(samples, sample.observedAt);
		this.samplesByScope.set(scope, samples);

		if (shouldPersist) {
			try {
				await this.enqueueSave();
			} catch {
				// A missing/unwritable history file only disables persistence.
			}
		}
		return samples.slice();
	}
}
