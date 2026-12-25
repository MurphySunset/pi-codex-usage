import { Server, obj, method, str } from "@earendil-works/pi-roam/v1";
import { usagePlugin } from "./plugin.ts";

export const Usage = usagePlugin.remote("usage", {
  version: 1, params: {}, hostAddress: () => Server(),
  admission: obj({}), state: {},
  methods: { refresh: method(obj({}), str()) }
});

export const OpencodeGoUsage = usagePlugin.remote("opencode-go-usage", {
  version: 1, params: {}, hostAddress: () => Server(),
  admission: obj({}), state: {},
  methods: { refresh: method(obj({}), str()) }
});
