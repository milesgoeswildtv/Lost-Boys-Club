/*
 * AFTERDARK BROTHERHOOD — EVENT HANDLER RUNTIME BRIDGE
 * Chaturbate SDK access stays in event handlers, never Shared Code.
 */
LBC.setRuntime({
  roomOwner: $room.owner,
  kvGet: function (key, fallback) { return $kv.get(key, fallback); },
  kvSet: function (key, value, ttlSeconds) {
    return typeof ttlSeconds === "number" && ttlSeconds > 0 ? $kv.set(key, value, ttlSeconds) : $kv.set(key, value);
  },
  sendNotice: function (message, options) { return $room.sendNotice(message, options); },
  createCallback: function (label, seconds, repeat) {
    return typeof repeat === "boolean" ? $callback.create(label, seconds, repeat) : $callback.create(label, seconds);
  },
  cancelCallback: function (label) { return $callback.cancel(label); },
  reloadPanel: function () { return $room.reloadPanel(); },
  getSetting: function (name, fallback) {
    var value = typeof $settings === "undefined" ? undefined : $settings[name];
    return value === undefined || value === null ? fallback : value;
  }
});

LBC.tipSupport.receive($user.username, $tip);
