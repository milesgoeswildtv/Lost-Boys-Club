import { readFile } from "node:fs/promises";

export async function buildBroadcastRehearsal() {
  const root = new URL("../chaturbate/overlays/", import.meta.url);
  const [markup, renderer] = await Promise.all(["couple-games.html", "couple-games.js"].map(name =>
    readFile(new URL(name, root), "utf8")
  ));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Afterhours — Broadcast Rehearsal</title>
<style>body{min-height:100vh;background:#100e13;color:#fff5fb;font:15px system-ui}
a{color:#ff55c7}main{padding:22px;max-width:490px}small{color:#a6ff35}</style></head>
<body><main><small>BROADCAST REHEARSAL</small><h1>Couple game overlay</h1>
<p>Keep this tab open and play in the <a href="/">AFTERHOURS room</a>. The card below follows your round.</p></main>
${markup}
<script>
const $overlay = { on(event, show) {
  const key = "afterhours-couple-overlay-v1";
  function update(raw) {
    try {
      const data = JSON.parse(raw);
      if (!data || (data.phase === "result" && Date.now() - data.localAt > 12000)) return;
      if (data.endsAt) data.endsAt += (data.localAt - data.at) / 1000;
      if (data.dismissAt) data.dismissAt += data.localAt - data.at;
      show(data);
    } catch {}
  }
  update(localStorage.getItem(key));
  window.addEventListener("storage", event => { if (event.key === key) update(event.newValue); });
} };
${renderer}
</script></body></html>`;
}
