import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { calculateForecasts } from "../src/codex-usage/forecast";
import { UsageHistoryStore } from "../src/codex-usage/history";
import { formatStatus, unavailableStatus } from "../src/codex-usage/format";
import { SPARK_MODEL_ID, errorMessage } from "../src/codex-usage/domain";
import { getUsage, MISSING_AUTH_ERROR } from "../src/codex-usage/usage";

const EXTENSION_ID = "codex-usage";
const REFRESH_INTERVAL_MS = 60_000;

class CodexUsageStatus {
	private ctx?: ExtensionContext;
	private generation = 0;
	private timer?: ReturnType<typeof setInterval>;
	private inFlight = false;
	private queued?: { ctx: ExtensionContext; generation: number; modelId?: string };
	private readonly history = new UsageHistoryStore();

	public constructor(pi: ExtensionAPI) {
		pi.on("session_start", (_event, ctx) => this.start(ctx));
		pi.on("turn_end", (_event, ctx) => void this.refresh(ctx));
		pi.on("model_select", (event, ctx) => void this.refresh(ctx, event.model.id));
		pi.on("session_shutdown", (_event, ctx) => this.stop(ctx));
	}

	private isCurrent(generation: number): boolean {
		return this.ctx !== undefined && this.generation === generation;
	}

	private start(ctx: ExtensionContext): void {
		this.generation++;
		this.ctx = ctx;
		if (this.timer) clearInterval(this.timer);
		this.timer = setInterval(() => void this.refresh(), REFRESH_INTERVAL_MS);
		this.timer.unref?.();

		void this.refresh(ctx, ctx.model?.id, this.generation);
	}

	private stop(ctx: ExtensionContext): void {
		if (this.timer) clearInterval(this.timer);
		this.timer = undefined;
		this.queued = undefined;
		this.ctx = undefined;
		this.generation++;
		if (ctx.hasUI) ctx.ui.setStatus(EXTENSION_ID, undefined);
	}

	private usageScope(accountId: string | undefined, modelId: string | undefined): string | undefined {
		if (!accountId) return undefined;
		return `${accountId}:${modelId === SPARK_MODEL_ID ? "spark" : "codex"}`;
	}

	private async refresh(ctx = this.ctx, modelId = ctx?.model?.id, generation = this.generation): Promise<void> {
		if (!ctx?.hasUI || !this.isCurrent(generation)) return;

		if (this.inFlight) {
			this.queued = { ctx, generation, modelId };
			return;
		}

		this.inFlight = true;
		try {
			const usage = await getUsage(modelId);
			if (!this.isCurrent(generation)) return;
			const scope = this.usageScope(usage.accountId, modelId);
			const samples = scope ? await this.history.record(scope, usage) : [];
			if (!this.isCurrent(generation)) return;
			ctx.ui.setStatus(EXTENSION_ID, formatStatus(ctx, usage, modelId, calculateForecasts(samples, usage)));
		} catch (error) {
			if (!this.isCurrent(generation)) return;
			if (errorMessage(error).includes(MISSING_AUTH_ERROR)) {
				ctx.ui.setStatus(EXTENSION_ID, undefined);
			} else {
				ctx.ui.setStatus(EXTENSION_ID, unavailableStatus(ctx, modelId));
			}
		} finally {
			this.inFlight = false;
			const queued = this.queued;
			this.queued = undefined;
			if (queued && this.isCurrent(queued.generation)) void this.refresh(queued.ctx, queued.modelId, queued.generation);
		}
	}

}

export default function (pi: ExtensionAPI) {
	new CodexUsageStatus(pi);
}
