// eslint-disable-next-line @typescript-eslint/no-require-imports
const { add } = require("../../plugins/withPrivateRecents");

it("opts the activity out of the recent-apps snapshot once", () => {
  const out = add("class MainActivity {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(null)\n  }\n}\n");
  expect(out).toContain("super.onCreate(null)\n    if (android.os.Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)");
  expect(add(out)).toBe(out);
});
