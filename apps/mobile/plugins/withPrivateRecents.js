/**
 * Android takes the recent-apps thumbnail natively, so the in-app privacy cover cannot hide it. Android 13+ lets an activity opt out of that snapshot;
 * screenshots the person takes themselves still work. Older Android versions are unchanged.
 */
const { withMainActivity } = require("expo/config-plugins");

const MARK = "setRecentsScreenshotEnabled(false)";
const add = (source) => {
  if (source.includes(MARK)) return source;
  const next = source.replace(/(\n[ \t]*)(super\.onCreate\([^)]*\))/, `$1$2$1if (android.os.Build.VERSION.SDK_INT >= 33) ${MARK}`);
  if (next === source) throw new Error("withPrivateRecents: super.onCreate not found in MainActivity");
  return next;
};

module.exports = (config) => withMainActivity(config, (c) => { c.modResults.contents = add(c.modResults.contents); return c; });
module.exports.add = add;
