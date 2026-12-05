// AFTERDARK BROTHERHOOD — Tip Dialog Open
LBC.setRuntime({
  kvGet: function (key, fallback) { return $kv.get(key, fallback); },
  getSetting: function (name, fallback) {
    var value = typeof $settings === "undefined" ? undefined : $settings[name];
    return value === undefined || value === null ? fallback : value;
  }
});

var options = LBC.tipMenu.dialog();
if (options) $room.setTipOptions(options);
