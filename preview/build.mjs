import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readNativeSource } from "./native-source.mjs";
import { buildBroadcastRehearsal } from "./broadcast-rehearsal.mjs";
import { buildTourPage } from "./build-tour.mjs";

const output = resolve(process.argv[2] || "dist");
const content = name => readFile(new URL(name, import.meta.url), "utf8");
const image = (await readFile(new URL("doorway.webp", import.meta.url))).toString("base64");
const css = (await content("style.css")).replace('url("/doorway.webp")', 'url("data:image/webp;base64,' + image + '")');
const native = "const native = " + JSON.stringify(await readNativeSource()).replace(/</g, "\\u003c") + ";";
const app = (await content("app.mjs")).replace(/^import[^\n]+\n/gm, "");
const scripts = [native, await content("room.mjs"), app].join("\n");
const page = (await content("index.html"))
  .replace(/^[^\n]*<link[^\n]+fonts\.(?:googleapis|gstatic)\.com[^\n]*\n/gm, "")
  .replace('<link rel="stylesheet" href="/style.css">', () => "<style>\n" + css + "\n</style>")
  .replace('<script type="module" src="/app.mjs"></script>', () => '<script type="module">\n' + scripts + "\n</script>");

await mkdir(resolve(output, "stream"), { recursive: true });
await writeFile(resolve(output, "index.html"), page);
await writeFile(resolve(output, "tour.html"), await buildTourPage());
await writeFile(resolve(output, "stream/couple.html"), await buildBroadcastRehearsal());
await Promise.all(["index.html", "styles.css", "effects.css", "overlay.js"].map(file =>
  copyFile(new URL("../overlay/" + file, import.meta.url), resolve(output, "stream", file))
));
console.log("Room preview built at " + output);
