import { readFile } from "node:fs/promises";
import { readNativeSource } from "./native-source.mjs";

export async function buildTourPage() {
  const content = name => readFile(new URL(name, import.meta.url), "utf8");
  const [page, css, image, card, renderer, room, scenes, app, native] = await Promise.all([
    content("tour.html"),
    content("tour.css"),
    readFile(new URL("tour-stage.webp", import.meta.url)),
    content("../chaturbate/overlays/couple-games.html"),
    content("../chaturbate/overlays/couple-games.js"),
    content("room.mjs"),
    content("tour-scenes.mjs"),
    content("tour.mjs"),
    readNativeSource()
  ]);
  const overlay = '<script>const $overlay = { on(event, show) { window.showTourOverlay = show; } };\n' + renderer + "\n</script>";
  const nativeModule = "const native = " + JSON.stringify(native).replace(/</g, "\\u003c") + ";";
  const modules = [nativeModule, room, scenes, app].join("\n").replace(/^import[^\n]+\n/gm, "");
  const styles = css.replace('url("/tour-stage.webp")', 'url("data:image/webp;base64,' + image.toString("base64") + '")');
  return page
    .replace('<link rel="stylesheet" href="/tour.css">', () => "<style>\n" + styles + "\n</style>")
    .replace("<!-- NATIVE_COUPLE_OVERLAY -->", () => card)
    .replace("<!-- TOUR_SCRIPTS -->", () => overlay + '\n<script type="module">\n' + modules + "\n</script>");
}
