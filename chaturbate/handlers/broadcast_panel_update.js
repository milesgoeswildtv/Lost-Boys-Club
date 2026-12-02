/*
 * AFTERDARK BROTHERHOOD — EVENT HANDLER RUNTIME BRIDGE
 * Chaturbate SDK access stays in event handlers, never Shared Code.
 */
LBC.setRuntime({
  kvGet: function (key, fallback) { return $kv.get(key, fallback); },
  kvSet: function (key, value, ttlSeconds) { try { if (typeof ttlSeconds === "number" && ttlSeconds > 0) return $kv.set(key, value, ttlSeconds); return $kv.set(key, value); } catch (err) { return false; } },
  sendNotice: function (message, options) { try { return $room.sendNotice(String(message), options || {}); } catch (err) { return false; } },
  setPanelTemplate: function (template) { try { return $room.setPanelTemplate(template); } catch (err) { return false; } },
  getSetting: function (name, fallback) { try { var value = $settings && $settings[name]; return value === undefined || value === null ? fallback : value; } catch (err) { return fallback; } }
});


// AFTERDARK BROTHERHOOD — Broadcast Panel Update
// Native below-camera panel for Chaturbate App V2.
// Uses the Shared Code runtime bridge injected above.

var panel = LBC.panelData();
var activity = LBC.gameLibrary.active();
var style = LBC.getSetting("broadcastPanelStyle", "Goal + Game");

if (style === "Game + Record" || !LBC.updateGoalPanel(activity, panel)) {
  var detail = activity ? (activity.howToPlay || "Type !game to join.") : "Type !ab for games and room help.";
  $room.setPanelTemplate({
    template: "3_rows_of_labels",
    row1_label: "AFTERDARK BROTHERHOOD",
    row1_value: activity ? activity.name : "BROTHERHOOD OPEN",
    row2_label: activity ? "HOW TO PLAY" : "ROOM HELP",
    row2_value: detail,
    row3_label: "CLUB RECORD",
    row3_value: panel.leader + " · " + panel.rounds + (panel.rounds === 1 ? " round" : " rounds")
  });
}
