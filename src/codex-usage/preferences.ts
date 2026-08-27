import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { asObject, type JsonObject } from "./domain";

const agentDir = process.env.PI_CODING_AGENT_DIR?.trim() || path.join(os.homedir(), ".pi", "agent");
export const AUTH_FILE = path.join(agentDir, "auth.json");
export const USAGE_HISTORY_FILE = path.join(agentDir, "codex-usage-history.json");

export async function readJsonObject(file: string): Promise<JsonObject> {
	try {
		return asObject(JSON.parse(await fs.readFile(file, "utf8"))) ?? {};
	} catch (error) {
		if (asObject(error)?.code === "ENOENT") return {};
		throw error;
	}
}

