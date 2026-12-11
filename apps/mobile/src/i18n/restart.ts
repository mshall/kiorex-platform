import { Platform } from "react-native";
import { prefs } from "@/lib/storage";

/** A forced layout direction only applies after a JS reload (otherwise the first Arabic launch on Android stays left-to-right). Same rule as the business app. */
const LOOP_KEY = "kx-rtl-reload-at";
const LOOP_GUARD_MS = 60_000;

/** Never twice within a minute, so a device where RTL does not stick cannot loop. */
export const canAutoReload = (lastAt: number | null, now = Date.now()) => lastAt == null || Number.isNaN(lastAt) || now - lastAt > LOOP_GUARD_MS;

/** True when the app is reloading; false when the person has to close and reopen it. Never throws. */
export async function reloadForDirection(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  if (!canAutoReload(Number(await prefs.get(LOOP_KEY)) || null)) return false;
  await prefs.set(LOOP_KEY, String(Date.now()));
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: a missing native module must never crash startup
    const expo = require("expo") as { reloadAppAsync?: (reason?: string) => Promise<void> };
    if (!expo.reloadAppAsync) return false;
    await expo.reloadAppAsync("Layout direction changed");
    return true;
  } catch { return false; }
}
