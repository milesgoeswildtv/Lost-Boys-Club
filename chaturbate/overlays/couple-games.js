(function () {
  "use strict";

  var card = document.getElementById("couple-card");
  var title = document.getElementById("couple-title");
  var prompt = document.getElementById("couple-prompt");
  var options = document.getElementById("couple-options");
  var upcoming = document.getElementById("couple-lineup");
  var instruction = document.getElementById("couple-instruction");
  var result = document.getElementById("couple-result");
  var clock = document.getElementById("couple-clock");
  var phaseLabel = document.getElementById("couple-phase");
  var track = document.getElementById("couple-time-track");
  var fill = document.getElementById("couple-time-fill");
  var flare = document.getElementById("couple-flare");
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var countdown;
  var hideTimer;
  var cardMotion;
  var flareMotion;
  var lastCue;
  var lastRound;
  var lastStep;
  var labels = {
    lineup: "Tonight’s lineup",
    vote: "Vote open",
    "await-reveal": "Votes locked",
    ready: "Host A next",
    "host-a": "Host A live",
    handoff: "Host B next",
    "host-b": "Host B live",
    "final-vote": "Final vote",
    result: "Final tally"
  };

  function labelFor(data) {
    if (data.phase === "clues") return "Clue " + (data.clueCount || 1) + " / 3";
    if (data.phase === "result" && data.game === "black-envelope") return "Envelope open";
    if (data.phase === "result" && data.game === "he-said") return "Answers revealed";
    return labels[data.phase] || "Live game";
  }

  function clearMotion() {
    if (cardMotion) cardMotion.cancel();
    if (flareMotion) flareMotion.cancel();
  }

  function animateCue(entering, data) {
    if (reducedMotion.matches || typeof card.animate !== "function") return;
    if (entering) {
      cardMotion = card.animate(
        [{ opacity: .2, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" }
      );
      return;
    }
    var opening = data.phase === "result" && data.game === "black-envelope";
    var answers = data.phase === "result" && data.game === "he-said";
    var start = opening ? "scaleX(.04)" : answers ? "scaleX(.5)" : "translateX(-85%)";
    var end = opening || answers ? "scaleX(1)" : "translateX(85%)";
    flareMotion = flare.animate(
      [{ opacity: 0, transform: start },
        { opacity: .16, offset: .46 },
        { opacity: 0, transform: end }],
      { duration: opening ? 640 : 460, easing: "ease-out" }
    );
  }

  function show(data) {
    if (!data) {
      clearInterval(countdown);
      clearTimeout(hideTimer);
      clearMotion();
      card.hidden = true;
      lastCue = lastRound = lastStep = undefined;
      return;
    }
    var hasSequence = Boolean(data.roundId) && Number.isInteger(data.step);
    if (hasSequence && data.roundId === lastRound && data.step < lastStep) return;
    var isLineup = data.phase === "lineup";
    var lineupTime = isLineup ? Number(data.dismissAt) - Date.now() : 0;
    if (isLineup && !(lineupTime > 0)) return;

    // A resend after reconnect should restore an empty source without replaying a cue on a visible source.
    var cue = hasSequence ? JSON.stringify([data.roundId, data.step, data.phase, data.clueCount]) :
      JSON.stringify([data.game, data.phase, data.clueCount, data.endsAt, data.prompt, data.result, data.dismissAt, data.upcoming]);
    if (cue === lastCue) return;
    var entering = card.hidden || (hasSequence && data.roundId !== lastRound);
    lastCue = cue;
    lastRound = data.roundId;
    lastStep = data.step;
    clearInterval(countdown);
    clearTimeout(hideTimer);
    clearMotion();

    if (data.phase === "cancelled") {
      card.hidden = true;
      return;
    }
    card.dataset.phase = data.phase;
    card.dataset.game = data.game || "";
    phaseLabel.textContent = labelFor(data);
    title.textContent = data.name || "";
    prompt.textContent = data.prompt || "";
    prompt.hidden = !data.prompt;
    options.hidden = !Array.isArray(data.options) || data.options.length !== 2;
    if (!options.hidden) {
      options.children[0].textContent = data.options[0];
      options.children[1].textContent = data.options[1];
    }
    upcoming.hidden = !isLineup;
    if (isLineup) {
      var titles = Array.isArray(data.upcoming) ? data.upcoming : [];
      for (var index = 0; index < upcoming.children.length; index++) {
        var row = upcoming.children[index];
        row.hidden = !titles[index];
        row.lastElementChild.textContent = titles[index] || "";
      }
    }
    instruction.textContent = data.howToPlay || "";
    instruction.hidden = !data.howToPlay;
    result.textContent = data.result || "";
    result.hidden = !data.result;

    var deadline = Number(data.endsAt) * 1000;
    var timed = deadline > 0;
    var duration = Number(data.durationSeconds) * 1000 || Math.max(deadline - Date.now(), 1);
    track.hidden = clock.hidden = !timed;
    card.toggleAttribute("data-urgent", false);
    card.hidden = false;

    function tick() {
      var remaining = Math.max(0, deadline - Date.now());
      var seconds = Math.ceil(remaining / 1000);
      clock.textContent = seconds + "s";
      fill.style.setProperty("--couple-time", Math.min(1, remaining / duration));
      card.toggleAttribute("data-urgent", seconds > 0 && seconds <= 5);
      if (!remaining) {
        clearInterval(countdown);
        hideTimer = setTimeout(function () { card.hidden = true; }, 5000);
      }
    }
    if (timed) {
      countdown = setInterval(tick, 250);
      tick();
    }

    animateCue(entering, data);
    var displayTime = isLineup ? lineupTime : data.phase === "result" ? 12000 : 0;
    if (displayTime) hideTimer = setTimeout(function () { card.hidden = true; }, displayTime);
  }

  $overlay.on("afterhours.couple", show);
}());
