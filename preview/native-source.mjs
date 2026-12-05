import { readFile } from "node:fs/promises";

const scriptNames = [
  "app_start", "app_stop", "broadcast_panel_update", "callback",
  "chat_message", "tip_received", "user_enter", "user_leave"
];

export async function readNativeSource() {
  const root = new URL("../chaturbate/", import.meta.url);
  const shared = await readFile(new URL("shared_code.js", root), "utf8");
  const handlers = Object.fromEntries(await Promise.all(scriptNames.map(async name => [
    name, await readFile(new URL("handlers/" + name + ".js", root), "utf8")
  ])));
  return { shared, handlers };
}
