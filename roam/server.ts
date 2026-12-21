import { defineFacet } from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { Usage } from "./contract.ts";
import { readUsage } from "./quota.js";

export default defineFacet(host => {
  let cached: Promise<string> | undefined;
  let until = 0;
  host.serve(Usage, () => ({
    refresh: async () => {
      if (!cached || Date.now() >= until) {
        until = Date.now() + 45000;
        cached = readUsage();
      }
      return cached;
    }
  }), { admit: admitOwner });
});
