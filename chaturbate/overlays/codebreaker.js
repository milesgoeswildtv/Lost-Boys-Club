(function () {
  "use strict";

  var card = document.getElementById("codebreaker-card");
  var title = document.getElementById("codebreaker-title");
  var detail = document.getElementById("codebreaker-detail");
  var clock = document.getElementById("codebreaker-clock");
  var countdown;
  var hideTimer;

  function show(data) {
    clearInterval(countdown);
    clearTimeout(hideTimer);

    if (data && data.phase === "live") {
      var end = Number(data.endsAt) * 1000;
      if (!Number.isFinite(end) || end <= Date.now()) {
        card.hidden = true;
        return;
      }
      title.textContent = "Codebreaker";
      detail.textContent = "Type !code and four unique digits in chat.";
      function updateClock() {
        var seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        clock.textContent = seconds ? seconds + "s" : "";
        if (!seconds) {
          clearInterval(countdown);
          detail.textContent = "Time is up. Waiting for the room result.";
          hideTimer = setTimeout(function () { card.hidden = true; }, 12000);
        }
      }
      card.hidden = false;
      updateClock();
      if (end > Date.now()) countdown = setInterval(updateClock, 500);
      return;
    }

    if (data && data.phase === "result") {
      title.textContent = "Codebreaker result";
      clock.textContent = "";
      detail.textContent = String(data.message || "Round ended.").slice(0, 80) +
        (/^\d{4}$/.test(data.answer) ? " Code: " + data.answer : "");
      card.hidden = false;
      hideTimer = setTimeout(function () { card.hidden = true; }, 8000);
    }
  }

  $overlay.on("afterhours.codebreaker", show);
}());
