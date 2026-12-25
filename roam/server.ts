import { defineFacet, PI_WORKSPACE, ThingsList, type Context, type KindName } from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, ServerRuntime, thingAs } from "@earendil-works/pi-roam/v1/server";
import { OpencodeGoUsage, Usage } from "./contract.ts";
import { OPENCODE_GO_USAGE_URL, parseOpenCodeUsage } from "./opencode-quota.js";
import { readUsage } from "./quota.js";

const CACHE_MS = 45000;
const OPENCODE_GO_KIND = "pi.providers.opencode-go" as KindName;

class QuotaProblem extends Error {}

export default defineFacet(host => {
  let cached: Promise<string> | undefined;
  let until = 0;
  host.serve(Usage, () => ({
    refresh: async () => {
      if (!cached || Date.now() >= until) {
        until = Date.now() + CACHE_MS;
        cached = readUsage();
      }
      return cached;
    }
  }), { admit: admitOwner });

  host.serve(OpencodeGoUsage, (_params, _principal, _admitted, self) => {
    const runtime = self.registry(ServerRuntime);
    const asProvider = thingAs(self, ModelProvider);
    let cached: Promise<string> | undefined;
    let until = 0;

    async function readOpenCodeGo(context: Context): Promise<string> {
      try {
        return await runtime.value.host.root(async root => {
          const listed = await root.get(ThingsList, { workspace: PI_WORKSPACE, kind: OPENCODE_GO_KIND, from: "" });
          let thing: ProviderId | undefined;
          try {
            const watch = await listed.list.watch(root);
            await watch.stop();
            const row = watch.value.rows.findLast(entry => !entry.hidden);
            thing = row?.thing as ProviderId | undefined;
          } finally {
            listed.release();
          }
          if (!thing) throw new QuotaProblem("OpenCode Go n'est pas configuré dans ce Pi.");

          const ref = await asProvider({ workspace: PI_WORKSPACE, thing }, root);
          if (ref.info.value.status !== "signedIn") throw new QuotaProblem("Reconnecte OpenCode Go dans les réglages.");
          const authorize = ref.authorize;
          if (!authorize) throw new QuotaProblem("Reconnecte OpenCode Go dans les réglages.");

          let key: string | undefined;
          try {
            const auth = await authorize({}, root);
            key = auth.auth.apiKey;
          } catch {
            throw new QuotaProblem("Reconnecte OpenCode Go dans les réglages.");
          }
          if (!key) throw new QuotaProblem("Reconnecte OpenCode Go dans les réglages.");

          const response = await fetch(OPENCODE_GO_USAGE_URL, {
            signal: AbortSignal.timeout(15000),
            headers: {
              accept: "application/json",
              authorization: `Bearer ${key}`,
            },
          });
          if (response.status === 401) throw new QuotaProblem("Reconnecte OpenCode Go dans les réglages (clé refusée).");
          if (response.status === 403) throw new QuotaProblem("Aucun abonnement OpenCode Go actif pour cette clé.");
          if (!response.ok) throw new QuotaProblem(`Quotas OpenCode Go indisponibles (HTTP ${response.status}).`);
          const data = await response.json().catch(() => undefined);
          return JSON.stringify(parseOpenCodeUsage(data));
        }, context);
      } catch (error) {
        if (error instanceof QuotaProblem) return JSON.stringify({ error: error.message });
        return JSON.stringify({ error: "Quotas OpenCode Go indisponibles. Nouvel essai dans une minute." });
      }
    }

    return {
      refresh: async (_args, context) => {
        if (!cached || Date.now() >= until) {
          until = Date.now() + CACHE_MS;
          cached = readOpenCodeGo(context);
        }
        return cached;
      }
    };
  }, { admit: admitOwner });
});
