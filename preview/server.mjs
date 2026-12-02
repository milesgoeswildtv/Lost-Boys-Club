import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readNativeSource } from "./native-source.mjs";
import { buildBroadcastRehearsal } from "./broadcast-rehearsal.mjs";
import { buildTourPage } from "./build-tour.mjs";

const files = new Map([
  ["/", ["index.html", "text/html;charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript;charset=utf-8"]],
  ["/room.mjs", ["room.mjs", "text/javascript;charset=utf-8"]],
  ["/style.css", ["style.css", "text/css;charset=utf-8"]],
  ["/doorway.webp", ["doorway.webp", "image/webp"]],
  ["/stream/", ["../overlay/index.html", "text/html;charset=utf-8"]],
  ["/stream/index.html", ["../overlay/index.html", "text/html;charset=utf-8"]],
  ["/stream/styles.css", ["../overlay/styles.css", "text/css;charset=utf-8"]],
  ["/stream/effects.css", ["../overlay/effects.css", "text/css;charset=utf-8"]],
  ["/stream/overlay.js", ["../overlay/overlay.js", "text/javascript;charset=utf-8"]],
]);

const sourceModule = "export default " + JSON.stringify(await readNativeSource()) + ";";
const port = Number(process.env.PORT ?? 3000);

createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/tour.html") {
    response.writeHead(200, { "Content-Type": "text/html;charset=utf-8", "Cache-Control": "no-store" });
    response.end(await buildTourPage());
    return;
  }
  if (path === "/stream/couple.html") {
    response.writeHead(200, { "Content-Type": "text/html;charset=utf-8", "Cache-Control": "no-store" });
    response.end(await buildBroadcastRehearsal());
    return;
  }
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
    const bytes = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(bytes);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(port, "0.0.0.0", () => {
  console.log("AFTERHOURS preview listening on port " + port);
});
