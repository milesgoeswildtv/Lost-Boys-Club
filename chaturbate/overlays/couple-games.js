(function () {
  "use strict";

  var card = document.getElementById("couple-card");
  var title = document.getElementById("couple-title");
  var prompt = document.getElementById("couple-prompt");
  var options = document.getElementById("couple-options");
  var instruction = document.getElementById("couple-instruction");
  var result = document.getElementById("couple-result");
  var clock = document.getElementById("couple-clock");
  var countdown;
  var hideTimer;

  function show(data) {
    clearInterval(countdown);
    clearTimeout(hideTimer);
    if (!data || data.phase === "cancelled") {
      card.hidden = true;
      return;
    }

    title.textContent = data.name || "";
    prompt.textContent = data.prompt || "";
    options.hidden = !Array.isArray(data.options) || data.options.length !== 2;
    if (!options.hidden) {
      options.children[0].textContent = data.options[0];
      options.children[1].textContent = data.options[1];
    }
    instruction.textContent = data.howToPlay || "";
    result.textContent = data.result || "";
    card.toggleAttribute("data-result", data.phase === "result");
    card.hidden = false;

    function tick() {
      var seconds = data.endsAt ? Math.ceil((data.endsAt * 1000 - Date.now()) / 1000) : 0;
      clock.textContent = seconds > 0 ? seconds + "s" : "";
      if (seconds < 1) clearInterval(countdown);
    }
    tick();
    if (Number(data.endsAt) * 1000 > Date.now()) countdown = setInterval(tick, 250);
    if (data.phase === "result") hideTimer = setTimeout(function () { card.hidden = true; }, 12000);
  }

  $overlay.on("afterhours.couple", show);
}());
