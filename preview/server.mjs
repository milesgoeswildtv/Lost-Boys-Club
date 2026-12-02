import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const files = new Map([
  ["/", ["index.html", "text/html;charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript;charset=utf-8"]],
  ["/room.mjs", ["room.mjs", "text/javascript;charset=utf-8"]],
  ["/style.css", ["style.css", "text/css;charset=utf-8"]],
  ["/doorway.webp", ["doorway.webp", "image/webp"]],
]);

const scriptNames = [
  "app_start", "app_stop", "broadcast_panel_update", "callback",
  "chat_message", "tip_received", "user_enter"
];
const nativeRoot = new URL("../chaturbate/", import.meta.url);
const shared = await readFile(new URL("shared_code.js", nativeRoot), "utf8");
const handlers = Object.fromEntries(await Promise.all(scriptNames.map(async name => [
  name, await readFile(new URL("handlers/" + name + ".js", nativeRoot), "utf8")
])));
const sourceModule = "export default " + JSON.stringify({ shared, handlers }) + ";";
const port = Number(process.env.PORT ?? 3000);

createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/native.mjs") {
    response.writeHead(200, { "Content-Type": "text/javascript;charset=utf-8", "Cache-Control": "no-store" });
    response.end(sourceModule);
    return;
  }
  const file = files.get(path);
  if (!file) {
    response.writeHead(404).end("Not found");
    return;
  }
  try {
    const bytes = await readFile(fileURLToPath(new URL(file[0], import.meta.url)));
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(bytes);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(port, "0.0.0.0", () => {
  console.log("AFTERHOURS preview listening on port " + port);
});
