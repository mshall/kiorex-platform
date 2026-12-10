import { Platform } from "react-native";

/** Hands an .ics file to the phone (share sheet → calendar) or downloads it on web. */
export async function saveIcs(fileName: string, ics: string): Promise<boolean> {
  try {
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
      const a = document.createElement("a"); a.href = url; a.download = fileName; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return true;
    }
    const FS = await import("expo-file-system");
    const Sharing = await import("expo-sharing");
    const file = new FS.File(FS.Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(ics);
    await Sharing.shareAsync(file.uri, { mimeType: "text/calendar", UTI: "com.apple.ical.ics" });
    file.delete(); // the medicine name does not stay in the app's cache
    return true;
  } catch { return false; }
}
