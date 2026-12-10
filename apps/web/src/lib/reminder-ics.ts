// A repeating calendar entry for a medicine reminder the patient wrote. Floating local times (no zone), so the phone alerts at the wall-clock time typed.
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");
const compact = (s: string) => s.replace(/[-:]/g, "");

export function reminderIcs(r: { id: string; name: string; times: string[]; startsOn: string; endsOn: string | null }) {
  const until = r.endsOn ? `;UNTIL=${compact(r.endsOn)}T235959` : "";
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = r.times.flatMap((t, i) => ["BEGIN:VEVENT", `UID:${r.id}-${i}@kiorex.com`, `DTSTAMP:${stamp}`, `DTSTART:${compact(r.startsOn)}T${compact(t)}00`, "DURATION:PT5M",
    `RRULE:FREQ=DAILY${until}`, `SUMMARY:${esc(r.name)}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S", `DESCRIPTION:${esc(r.name)}`, "END:VALARM", "END:VEVENT"]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kiorex//Care//EN", ...events, "END:VCALENDAR"].join("\r\n");
}
